<!--
  The rack: a large pan/zoom world (SvelteLib PanZoom + MiniMap) of rack rows holding modules on whole squares, with the
  patch cables over them. Drag a module by its header; drag from a jack to patch; drag the empty rack to pan; Ctrl+wheel or
  pinch to zoom, wheel or two fingers to pan. Modules dragged in from the browser drop where they are released.
-->
<script>
  import {untrack} from "svelte";
  import PanZoom from "../aviary/svelte/PanZoom.svelte";
  import MiniMap from "../aviary/svelte/MiniMap.svelte";
  import ModulePanel from "./ModulePanel.svelte";
  import Cables from "./Cables.svelte";
  import {MODULES, ROWS} from "../engine/registry.js";
  import {unit} from "../lib/unit.svelte.js";
  import {moduleRect, jackCenter, rowPitch, boundsOf} from "../lib/geometry.js";
  import {patch, placeModule, removeModule, connect, removeCable, setParam, commit, addModule} from "../lib/patch.svelte.js";

  const RACK_COLS = 96;  // the empty rack is this many squares wide: room for a big patch before it has to grow
  const RACK_ROWS = 4;  // and this many rows tall
  const GROW_COLS = 24;  // free squares kept right of the right-most module
  const FIT_MARGIN = 0.94;  // zoom-to-fit leaves this fraction of the view to the patch, a thin margin all round
  const ZOOM_STEP = 1.25;  // one press of zoom in / out
  const MIN_ZOOM = Number.EPSILON;  // zoom 0 has no inverse; the top is PanZoom's default (1e6), far past where float32 compositor coordinates break up
  const MINIMAP_SIZE = 180;  // minimap's longer side in pixels: readable overview, small enough to stay out of the way
  export const MODULE_MIME = "application/x-penguin-module";

  let {frames = {}, cablesFaded = false, theme = "", keyBase = 48, onnote, onstatus} = $props();

  let vp = $state({zoom: 1, panX: 0, panY: 0});
  let size = $state({w: 0, h: 0});
  let container = $state();
  let panzoom = $state();  // the PanZoom instance
  const pz = $derived(panzoom?.actions);
  let cableDrag = $state(null);  // {fixed: {m, p, dir}, a, b, color, picked: cable id or null}
  let moduleDrag = null;  // {id, dx, dy}
  let panDrag = null;  // {x, y, panX, panY}
  let readout = $state(null);  // {text, x, y}
  let fixedZoom = null;  // a zoom the fit keeps (the ?zoom= URL parameter, for audits at 1:1), else null
  let autoFit = $state(false);  // after a fit, until the user pans or zooms: re-fit when the rack is resized (first layout, window, list)
  $effect(() => { if (size.w && size.h && pz && autoFit) untrack(() => fit(undefined, fixedZoom)); });

  const defs = $derived(patch.modules.map(m => MODULES[m.type]));
  const rects = $derived(patch.modules.map((m, i) => moduleRect(m, defs[i].w, unit)));
  const cols = $derived(Math.max(RACK_COLS, ...patch.modules.map((m, i) => m.x + defs[i].w + GROW_COLS)));
  const rows = $derived(Math.max(RACK_ROWS, ...patch.modules.map(m => m.y + 2)));
  const world = $derived({x: 0, y: 0, w: cols * unit.step + unit.line, h: rows * rowPitch(unit) + unit.line});
  const byId = $derived(new Map(patch.modules.map(m => [m.id, m])));
  const connected = $derived.by(() => {
    const map = new Map(patch.modules.map(m => [m.id, new Set()]));
    for (const c of patch.cables) { map.get(c.from.m)?.add(`out:${c.from.p}`); map.get(c.to.m)?.add(`in:${c.to.p}`); }
    return map;
  });
  const cableLines = $derived(patch.cables.map(c => ({id: c.id, color: c.color, a: jackOf(c.from.m, "out", c.from.p), b: jackOf(c.to.m, "in", c.to.p)})).filter(c => c.a && c.b));

  /** Query. World centre of a module's jack, or null if the module is gone. */
  function jackOf(id, dir, port) {
    const m = byId.get(id);
    if (!m) return null;
    const def = MODULES[m.type], at = (dir === "out" ? def.outputs : def.inputs).find(p => p.id === port)?.at;
    return at ? jackCenter(m, at, unit) : null;
  }

  /** Query. World point under a client (screen) point. */
  function toWorld(clientX, clientY) {
    const box = container.getBoundingClientRect();
    return {x: (clientX - box.left - Math.round(vp.panX)) / vp.zoom, y: (clientY - box.top - Math.round(vp.panY)) / vp.zoom};
  }

  /**
   * Command. Set the view so the patch (or a world rectangle) fits, at most 1:1 (so a small patch stays crisp), centred.
   * With `atZoom` (the ?zoom= URL parameter), use that zoom instead and put the patch's top-left one square inside the view.
   */
  export function fit(rect = boundsOf(rects) ?? world, atZoom = null) {
    autoFit = true; fixedZoom = atZoom;
    if (!size.w || !size.h || !pz) return;  // not laid out yet: the effect above fits as soon as it is
    if (atZoom) {
      pz.setViewport({zoom: atZoom, panX: Math.round(unit.square - rect.x * atZoom), panY: Math.round(unit.square - rect.y * atZoom)});
      return;
    }
    const zoom = Math.min(1, FIT_MARGIN * Math.min(size.w / rect.w, size.h / rect.h));
    pz.setViewport({zoom, panX: Math.round((size.w - rect.w * zoom) / 2 - rect.x * zoom), panY: Math.round((size.h - rect.h * zoom) / 2 - rect.y * zoom)});
  }

  /** Command. Zoom in (dir 1) or out (-1) about the view centre. */
  export function zoomBy(dir) { autoFit = false; pz?.zoomTo(vp.zoom * Math.pow(ZOOM_STEP, dir)); }

  /** Command. Back to 1:1 about the view centre. */
  export function actualSize() { autoFit = false; pz?.zoomTo(1); }

  /** Query. Current zoom. */
  export const zoom = () => vp.zoom;

  /** Query. The rack cell (column, row) at the centre of the view, for placing a new module. */
  export function viewCenterCell() {
    const box = container.getBoundingClientRect(), p = toWorld(box.left + box.width / 2, box.top + box.height / 3);
    return {x: Math.max(0, Math.floor(p.x / unit.step)), y: Math.max(0, Math.floor(p.y / rowPitch(unit)))};
  }

  /** Command. Scroll so a module is visible (after adding it). */
  export function reveal(id) {
    const i = patch.modules.findIndex(m => m.id === id);
    if (i < 0) return;
    const r = rects[i], left = r.x * vp.zoom + vp.panX, top = r.y * vp.zoom + vp.panY;
    if (left >= 0 && top >= 0 && left + r.w * vp.zoom <= size.w && top + r.h * vp.zoom <= size.h) return;
    pz?.setViewport({zoom: vp.zoom, panX: Math.round(size.w / 2 - (r.x + r.w / 2) * vp.zoom), panY: Math.round(size.h / 2 - (r.y + r.h / 2) * vp.zoom)});
  }

  /**
   * Command. Remove a module and say so. The title is passed in because `defs` is derived from the patch: after the
   * removal its entry at this index belongs to the next module, or is missing when the last module was removed.
   */
  function closeModule(id, title) {
    removeModule(id);
    onstatus?.(`Removed ${title} (Ctrl+Z brings it back)`);
  }

  // ---- module drag
  /** Command. Start dragging a module by its header. */
  function headerDown(event, m) {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = toWorld(event.clientX, event.clientY);
    moduleDrag = {id: m.id, dx: p.x - m.x * unit.step, dy: p.y - m.y * rowPitch(unit)};
    patch.selected = m.id;
  }

  // ---- cable drag
  /** Command. Start a cable from a jack; from a patched input, pick its cable up instead. */
  function jackDown(event, m, dir, port) {
    if (event.button !== 0) return;
    event.stopPropagation();
    container.setPointerCapture(event.pointerId);
    const p = toWorld(event.clientX, event.clientY);
    const existing = dir === "in" ? patch.cables.find(c => c.to.m === m.id && c.to.p === port) : null;
    if (existing) {
      removeCable(existing.id, false);
      cableDrag = {fixed: {m: existing.from.m, p: existing.from.p, dir: "out"}, a: jackOf(existing.from.m, "out", existing.from.p), b: p, color: existing.color, picked: existing.id};
    } else {
      cableDrag = {fixed: {m: m.id, p: port, dir}, a: jackOf(m.id, dir, port), b: p, color: patch.nextColor, picked: null};
    }
  }

  /** Query. The jack element under a client point, even below a cable passing over it. */
  const jackAt = (x, y) => document.elementsFromPoint(x, y).find(el => el.dataset?.jack);

  /** Command. A press on a cable: if a jack lies under it, the press is for the jack (patch from it); else select the cable. */
  function cablePress(id, event) {
    const jack = jackAt(event.clientX, event.clientY);
    if (jack) { jackDown(event, byId.get(jack.dataset.m), jack.dataset.jack, jack.dataset.p); return; }
    patch.selectedCable = id; patch.selected = null;
  }

  /** Command. Finish a cable on the jack under the pointer, or drop it (a picked-up cable is then removed). */
  function finishCable(event) {
    const el = jackAt(event.clientX, event.clientY);
    const {fixed, color, picked} = cableDrag;
    cableDrag = null;
    if (el && el.dataset.jack !== fixed.dir) {
      const other = {m: el.dataset.m, p: el.dataset.p};
      const [from, to] = fixed.dir === "out" ? [fixed, other] : [other, fixed];
      connect({m: from.m, p: from.p}, {m: to.m, p: to.p}, picked ? color : null);
      return;
    }
    if (picked) commit();
  }

  // ---- pointer routing on the container
  /** Command. A press on the empty rack: deselect and start panning. */
  function down(event) {
    if (event.button !== 0 && event.button !== 1) return;
    patch.selected = null; patch.selectedCable = null;
    container.setPointerCapture(event.pointerId);
    autoFit = false;
    panDrag = {x: event.clientX, y: event.clientY, panX: vp.panX, panY: vp.panY};
  }

  /** Command. Follow the pointer for the cable, pan or module drag in progress. */
  function move(event) {
    if (cableDrag) { cableDrag.b = toWorld(event.clientX, event.clientY); return; }
    if (panDrag) { pz?.setViewport({zoom: vp.zoom, panX: panDrag.panX + event.clientX - panDrag.x, panY: panDrag.panY + event.clientY - panDrag.y}); return; }
    if (moduleDrag) {
      const p = toWorld(event.clientX, event.clientY);
      placeModule(moduleDrag.id, (p.x - moduleDrag.dx) / unit.step, (p.y - moduleDrag.dy) / rowPitch(unit));
    }
  }

  /** Command. Finish the drag in progress (a module move is one undo step). */
  function up(event) {
    if (cableDrag) finishCable(event);
    if (moduleDrag) { moduleDrag = null; commit(); }
    panDrag = null;
  }

  // ---- drop from the module browser
  /** Command. Accept modules dragged from the browser. */
  function dragOver(event) {
    if (event.dataTransfer.types.includes(MODULE_MIME)) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; }
  }
  /** Command. Add the module dropped from the browser where it was released. */
  function drop(event) {
    const type = event.dataTransfer.getData(MODULE_MIME);
    if (!type) return;
    event.preventDefault();
    const p = toWorld(event.clientX, event.clientY);
    const id = addModule(type, p.x / unit.step - MODULES[type].w / 2, Math.floor(p.y / rowPitch(unit)));
    onstatus?.(`Added ${MODULES[type].title}`);
    reveal(id);
  }

  /** Command. Show or hide the value readout bubble above a control. */
  function showReadout(info) {
    if (!info) { readout = null; return; }
    const box = info.el.getBoundingClientRect(), host = container.getBoundingClientRect();
    readout = {text: info.text, x: box.left + box.width / 2 - host.left, y: box.top - host.top};
  }
</script>

<div class="rack" bind:this={container} bind:clientWidth={size.w} bind:clientHeight={size.h} class:cabling={cableDrag}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onwheelcapture={() => autoFit = false} ondragover={dragOver} ondrop={drop} role="presentation">
  <PanZoom bind:this={panzoom} minZoom={MIN_ZOOM} onviewport={v => vp = v}>
    {#snippet children(viewport)}
      <div class="world" style:transform="translate({Math.round(viewport.panX)}px, {Math.round(viewport.panY)}px) scale({viewport.zoom})"
        style:width="{world.w}px" style:height="{world.h}px" style:--rows-unit={ROWS}>
        <div class="rails" aria-hidden="true"></div>
        {#each patch.modules as m, i (m.id)}
          <div class="slot" class:selected={patch.selected === m.id} style:left="{rects[i].x}px" style:top="{rects[i].y}px">
            <ModulePanel part="body" {m} def={defs[i]} frame={frames[m.id]} selected={patch.selected === m.id} connected={connected.get(m.id)}
              dragFrom={cableDrag?.fixed.dir ?? null} zoom={viewport.zoom} {theme} {keyBase}
              onselect={() => { patch.selected = m.id; patch.selectedCable = null; }}
              onheaderdown={event => headerDown(event, m)}
              onjackdown={(event, dir, port) => jackDown(event, m, dir, port)}
              onclose={() => closeModule(m.id, defs[i].title)}
              onparam={(key, value) => setParam(m.id, key, value)} oncommit={commit} onreadout={showReadout}
              onnote={(note, on) => onnote(m.id, note, on)} />
          </div>
        {/each}
        <Cables cables={cableLines} drag={cableDrag} selected={patch.selectedCable} faded={cablesFaded}
          onselect={cablePress} onremove={id => { removeCable(id); onstatus?.("Cable removed"); }} />
        {#each patch.modules as m, i (m.id)}
          <div class="slot head-slot" class:selected={patch.selected === m.id} style:left="{rects[i].x}px" style:top="{rects[i].y}px">
            <ModulePanel part="head" {m} def={defs[i]} frame={frames[m.id]} selected={patch.selected === m.id} connected={connected.get(m.id)}
              dragFrom={cableDrag?.fixed.dir ?? null} zoom={viewport.zoom} {theme} {keyBase}
              onselect={() => { patch.selected = m.id; patch.selectedCable = null; }}
              onheaderdown={event => headerDown(event, m)}
              onjackdown={(event, dir, port) => jackDown(event, m, dir, port)}
              onclose={() => closeModule(m.id, defs[i].title)}
              onparam={(key, value) => setParam(m.id, key, value)} oncommit={commit} onreadout={showReadout}
              onnote={(note, on) => onnote(m.id, note, on)} />
          </div>
        {/each}
      </div>
    {/snippet}
  </PanZoom>
  {#if !patch.modules.length}
    <div class="empty" role="status">Empty rack. Add modules from the list, or open a demo.</div>
  {/if}
  <div class="minimap">
    <MiniMap viewport={vp} containerWidth={size.w} containerHeight={size.h} worldBounds={world} maxSize={MINIMAP_SIZE}
      onnavigate={(x, y) => (autoFit = false, pz?.setViewport({zoom: vp.zoom, panX: Math.round(size.w / 2 - x * vp.zoom), panY: Math.round(size.h / 2 - y * vp.zoom)}))}>
      {#snippet children()}
        {#each rects as r}<rect class="mini-module" x={r.x} y={r.y} width={r.w} height={r.h} />{/each}
      {/snippet}
    </MiniMap>
  </div>
  {#if readout}<div class="readout" style:left="{readout.x}px" style:top="{readout.y}px" role="status">{readout.text}</div>{/if}
</div>

<style>
  .rack { position: relative; width: var(--full); height: var(--full); overflow: hidden; background: var(--rack-bg); user-select: none; -webkit-user-select: none; }  /* drags never select panel text */
  .rack.cabling { cursor: crosshair; }
  .world { position: absolute; left: var(--zero); top: var(--zero); transform-origin: 0 0; }
  .rails { position: absolute; inset: var(--zero); background-color: var(--canvas);
    background-image: radial-gradient(circle, var(--rack-dot) var(--rack-dot-size), transparent var(--rack-dot-size)),
      linear-gradient(to bottom, var(--line) var(--line-width), transparent var(--line-width));
    background-size: var(--toolbar-step) var(--toolbar-step), var(--full) calc((var(--rows-unit) + 1) * var(--toolbar-step));
    background-position: calc(var(--line-width) / 2 - var(--toolbar-step) / 2) calc(var(--line-width) / 2 - var(--toolbar-step) / 2), 0 0;
    background-origin: border-box; border: var(--line-width) solid var(--line); }  /* rows and dots counted from the outer edge, where modules start */
  /* Neighbouring modules share their edge column; the module under the pointer or holding focus paints on top, so its
     hovered control's whole outline shows (the selected one stays above the rest). */
  .slot { position: absolute; z-index: 1; }
  .slot.selected { z-index: 2; }
  .slot:hover, .slot:focus-within { z-index: 3; }
  .head-slot { z-index: calc(var(--cable-layer) + 1); }  /* title bars over the cables */
  .head-slot.selected { z-index: calc(var(--cable-layer) + 2); }
  .head-slot:hover, .head-slot:focus-within { z-index: calc(var(--cable-layer) + 3); }
  .empty { position: absolute; left: 50%; top: 40%; transform: translate(-50%, -50%); color: var(--muted); font-size: var(--font-size-normal); pointer-events: none; }
  .minimap { position: absolute; right: var(--space-large); bottom: var(--space-large); border: var(--line-width) solid var(--strong-line); line-height: 0; cursor: pointer; z-index: var(--cable-layer);
    --minimap-bg: var(--panel); --minimap-world-fill: var(--canvas); --minimap-world-stroke: var(--line); --minimap-viewport-fill: color-mix(in srgb, var(--accent) 12%, transparent); --minimap-viewport-stroke: var(--accent); }
  .minimap :global(.mini-module) { fill: var(--raised); stroke: var(--strong-line); stroke-width: var(--minimap-module-stroke); vector-effect: non-scaling-stroke; }
  .readout { position: absolute; transform: translate(-50%, calc(-100% - var(--tooltip-gap))); padding: var(--tooltip-padding); background: var(--tooltip-background); color: var(--tooltip-text);
    border: var(--tooltip-border); font-family: var(--font-code); font-size: var(--tooltip-font-size); white-space: nowrap; pointer-events: none; z-index: var(--overlay-z-index); }
</style>
