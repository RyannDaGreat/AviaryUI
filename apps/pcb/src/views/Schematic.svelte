<!--
  Schematic view: draw the circuit. Place parts from the library, wire pins, add net labels and power symbols, check with ERC.
  Pan with the middle button, right button or Space + drag; the wheel zooms about the pointer.
-->
<script>
  import {onMount, untrack} from "svelte";
  import Workspace from "../components/Workspace.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import PanZoom from "../aviary/svelte/PanZoom.svelte";
  import MiniMap from "../aviary/svelte/MiniMap.svelte";
  import SchInspector from "../components/SchInspector.svelte";
  import SymbolLibrary from "../components/SymbolLibrary.svelte";
  import {app, commit, beginChange, notify, runErcNow} from "../state/store.svelte.js";
  import {calc} from "../state/derived.svelte.js";
  import {commands} from "../state/commands.js";
  import {annotateParts} from "../state/actions.js";
  import {renderSchematicSvg, sheetBox} from "../core/schematicSvg.js";
  import {symbolById, powerNets} from "../core/symbols.js";
  import {cloneJson} from "../core/model.js";
  import {snap, newId} from "../core/geom.js";
  import {fitViewport, toWorld, centerOn} from "../lib/viewport.js";
  import {SCH_GRID, hitTest, boxSelect, moveSelection, moveSchematic, deleteSelection, routeOrthogonal, normalizeWire, newPart, wireTarget, samePoint, turned} from "../editor/schematicOps.js";

  const MINIMAP_SIZE = 150;  // px, longest side of the overview
  const MIN_ZOOM = Number.EPSILON;  // zoom 0 has no inverse; the top is PanZoom's default (1e6), far past where float32 SVG coordinates break up
  const DOT_MIN_PX = 6;  // grid dots closer than this on screen are not drawn (they would be a grey wash)
  const START_ZOOM = 2;  // screen px per schematic unit: a 100 mil grid square is 20 px
  const MM_PER_UNIT = 0.254;  // 10 units = 100 mil = 2.54 mm
  const DRAG_START_PX = 3;  // pointer travel before a press becomes a drag
  const GHOST_OPACITY = 0.6;
  const LABEL_STEP = /^(.*?)(\d+)$/;

  let viewport = $state({zoom: START_ZOOM, panX: 0, panY: 0});
  let actions = $state(null), container = $state(null);
  let width = $state(0), height = $state(0);
  let cursor = $state([0, 0]);  // snapped world position
  let rawCursor = [0, 0];
  let wire = $state(null);  // {pts: committed points}
  let drag = $state.raw(null);  // {kind: 'move'|'box'|'pan', ...}
  let box = $state(null);  // rubber-band selection {x1, y1, x2, y2}
  let spaceDown = false;
  let autoFit = true, fitting = false;  // while autoFit, a new canvas size or a new project fits the sheet again; the first pan or zoom by the user turns it off
  let panning = $state(false);
  let hoverHit = $state(null);
  let labelName = $state("NET1");
  let powerNet = $state("GND");
  let highlightNet = $state(null);

  const grid = $derived(app.sch.grid);
  const selected = $derived(new Set(app.selection));
  const schematic = $derived($state.snapshot(app.project.schematic));
  const sheet = $derived(renderSchematicSvg(schematic, {selected, highlightNet, netlist: calc.netlist, erc: app.erc}));
  const world = $derived.by(() => { const b = sheetBox(schematic); return {x: b.x1 - 40, y: b.y1 - 40, w: b.x2 - b.x1 + 80, h: b.y2 - b.y1 + 80}; });
  const ghost = $derived(app.sch.tool === "place" && app.sch.armed ? renderSchematicSvg({parts: [{uid: "ghost", symbol: app.sch.armed.symbol, ref: "", value: "", x: cursor[0], y: cursor[1], rot: app.sch.armed.rot, mirror: app.sch.armed.mirror}], wires: [], labels: [], powers: [], noconnects: [], texts: []}, {}).body : "");
  const preview = $derived.by(() => {
    if (!wire) return [];
    const last = wire.pts.at(-1), dx = Math.abs(cursor[0] - last[0]), dy = Math.abs(cursor[1] - last[1]);
    return [...wire.pts.slice(0, -1), ...routeOrthogonal(last, cursor, dx >= dy)];
  });
  const gridPx = $derived(grid * viewport.zoom);

  /** Pure function. Round a world coordinate to the grid. @example snapPoint([13, 7], 10) // [10, 10] */
  const snapPoint = (p, g = grid) => [snap(p[0], g), snap(p[1], g)];

  /** Command. Switch tool; leaving a tool drops its unfinished work. */
  function setTool(tool) {
    wire = null; drag = null; box = null;
    app.sch.tool = tool;
    if (tool !== "place") app.sch.armed = null;
  }

  /** Command. Zoom the view to show the whole sheet. */
  function fit() {
    if (!actions || !width) return;
    const b = sheetBox(schematic), empty = !schematic.parts.length && !schematic.wires.length;
    fitting = true;
    actions.setViewport(empty ? {zoom: START_ZOOM, panX: width / 2, panY: height / 2} : fitViewport(b, width, height));
    fitting = false;
    autoFit = true;
  }

  /** Query. The world position under a pointer event. */
  function worldAt(event) {
    const rect = container.getBoundingClientRect();
    return toWorld(viewport, event.clientX - rect.left, event.clientY - rect.top);
  }

  /** Command. Start a part placement from the library. */
  export function armSymbol(symbol) {
    app.sch.armed = {symbol, rot: 0, mirror: false};
    app.sch.tool = "place";
    wire = null;
  }

  /** Command. Put the armed part on the sheet. */
  function placeArmed() {
    const {symbol, rot, mirror} = app.sch.armed;
    commit("Place part", project => { const part = newPart(symbol, cursor[0], cursor[1], project.schematic.parts, rot, mirror); project.schematic.parts.push(part); app.selection = [part.uid]; });
  }

  /** Command. Finish the wire being drawn: keep it if it has length. */
  function finishWire() {
    if (!wire) return;
    const pts = normalizeWire(wire.pts);
    wire = null;
    if (pts.length < 2) return;
    commit("Draw wire", project => project.schematic.wires.push({uid: newId("w"), pts}));
  }

  /** Command. A click with the wire tool: start, extend, or finish at a pin or wire. */
  function wireClick() {
    if (!wire) { wire = {pts: [cursor]}; return; }
    const last = wire.pts.at(-1);
    if (samePoint(last, cursor)) return finishWire();
    const dx = Math.abs(cursor[0] - last[0]), dy = Math.abs(cursor[1] - last[1]);
    wire = {pts: [...wire.pts.slice(0, -1), ...routeOrthogonal(last, cursor, dx >= dy)]};
    if (wireTarget(schematic, cursor)) finishWire();
  }

  /** Command. Place a net label (the name counts up: NET1, NET2 ...). */
  function placeLabel() {
    const name = labelName.trim() || "NET";
    commit("Place label", project => { const uid = newId("l"); project.schematic.labels.push({uid, name, x: cursor[0], y: cursor[1], rot: 0}); app.selection = [uid]; });
    const m = LABEL_STEP.exec(name);
    if (m) labelName = `${m[1]}${Number(m[2]) + 1}`;
  }

  /** Command. Place a power symbol. */
  function placePower() {
    commit("Place power symbol", project => { const uid = newId("v"); project.schematic.powers.push({uid, net: powerNet, x: cursor[0], y: cursor[1], rot: 0}); app.selection = [uid]; });
  }

  /** Command. Mark a pin as deliberately unconnected. */
  function placeNoConnect() {
    commit("Place no-connect", project => { const uid = newId("n"); project.schematic.noconnects.push({uid, x: cursor[0], y: cursor[1]}); app.selection = [uid]; });
  }

  /** Command. Place a text note. */
  function placeText() {
    commit("Place text", project => { const uid = newId("t"); project.schematic.texts.push({uid, text: "Note", x: cursor[0], y: cursor[1], size: 8}); app.selection = [uid]; });
  }

  /** Command. Pointer down on the sheet. */
  function down(event) {
    container.focus({preventScroll: true});
    const [wx, wy] = worldAt(event);
    if (event.button === 1 || event.button === 2 || (event.button === 0 && spaceDown)) {
      drag = {kind: "pan", sx: event.clientX, sy: event.clientY, vp: {...viewport}};
      panning = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0) return;
    cursor = snapPoint([wx, wy]);
    const tool = app.sch.tool;
    if (tool === "wire") return wireClick();
    if (tool === "place") return app.sch.armed && placeArmed();
    if (tool === "label") return placeLabel();
    if (tool === "power") return placePower();
    if (tool === "noconnect") return placeNoConnect();
    if (tool === "text") return placeText();
    const hit = hitTest(schematic, wx, wy, 1 / viewport.zoom);
    if (hit) {
      const uid = hit.uid;
      if (event.shiftKey) app.selection = selected.has(uid) ? app.selection.filter(u => u !== uid) : [...app.selection, uid];
      else if (!selected.has(uid)) app.selection = [uid];
      drag = {kind: "move", start: [wx, wy], base: null, moved: false, sx: event.clientX, sy: event.clientY};
    } else {
      if (!event.shiftKey) app.selection = [];
      drag = {kind: "box", start: [wx, wy]};
      box = {x1: wx, y1: wy, x2: wx, y2: wy};
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  /** Command. Pointer move: cursor, drags and previews. */
  function move(event) {
    if (!container) return;
    const [wx, wy] = worldAt(event);
    rawCursor = [wx, wy];
    cursor = snapPoint(rawCursor);
    if (!drag) { hoverHit = hitTest(schematic, wx, wy, 1 / viewport.zoom); return; }
    if (drag.kind === "pan") {
      actions.setViewport({zoom: drag.vp.zoom, panX: drag.vp.panX + event.clientX - drag.sx, panY: drag.vp.panY + event.clientY - drag.sy});
    } else if (drag.kind === "box") {
      box = {x1: Math.min(drag.start[0], wx), y1: Math.min(drag.start[1], wy), x2: Math.max(drag.start[0], wx), y2: Math.max(drag.start[1], wy)};
    } else if (drag.kind === "move") {
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.sx, event.clientY - drag.sy) < DRAG_START_PX) return;
        beginChange();
        drag.base = cloneJson(app.project.schematic);
        drag.moved = true;
      }
      const dx = snap(wx - drag.start[0], grid), dy = snap(wy - drag.start[1], grid);
      app.project.schematic = moveSelection(drag.base, selected, dx, dy);
    }
  }

  /** Command. Pointer up ends a drag. */
  function up(event) {
    if (drag?.kind === "box" && box) {
      const picked = boxSelect(schematic, box);
      app.selection = event.shiftKey ? [...new Set([...app.selection, ...picked])] : [...picked];
      box = null;
    }
    if (drag?.kind === "pan") panning = false;
    drag = null;
  }

  /** Command. A double click finishes a wire. */
  function doubleClick() { if (app.sch.tool === "wire") finishWire(); }

  /** Command. Rotate the selection (or the part being placed) a quarter turn. */
  function rotate() {
    if (app.sch.tool === "place" && app.sch.armed) { app.sch.armed = {...app.sch.armed, rot: (app.sch.armed.rot + 90) % 360}; return; }
    if (!app.selection.length) return notify("Select a part first");
    commit("Rotate", project => {
      const changes = new Map(project.schematic.parts.filter(p => selected.has(p.uid)).map(p => [p.uid, turned(p)]));
      const next = moveSchematic(cloneJson(project.schematic), changes);
      for (const key of ["labels", "powers"]) next[key] = next[key].map(item => (selected.has(item.uid) ? {...item, rot: (((item.rot ?? 0) + 90) % 360)} : item));
      project.schematic = next;
    });
  }

  /** Command. Mirror the selection left to right. */
  function mirror() {
    if (app.sch.tool === "place" && app.sch.armed) { app.sch.armed = {...app.sch.armed, mirror: !app.sch.armed.mirror}; return; }
    if (!app.selection.length) return notify("Select a part first");
    commit("Mirror", project => {
      const changes = new Map(project.schematic.parts.filter(p => selected.has(p.uid)).map(p => [p.uid, {mirror: !p.mirror}]));
      project.schematic = moveSchematic(cloneJson(project.schematic), changes);
    });
  }

  /** Command. Delete the selection. */
  function remove() {
    if (!app.selection.length) return;
    commit("Delete", project => { project.schematic = deleteSelection(cloneJson(project.schematic), selected); });
    app.selection = [];
  }

  /** Command. Escape: cancel what is in progress, else clear the selection. */
  function escape() {
    if (wire) { wire = null; return; }
    if (app.sch.tool !== "select") { setTool("select"); return; }
    app.selection = [];
  }

  /** Command. Highlight the net under the selection (or clear). */
  function toggleHighlight(name) {
    if (typeof name === "string") { highlightNet = highlightNet === name ? null : name; return; }
    if (highlightNet) { highlightNet = null; return; }
    const uid = app.selection[0], sch = schematic;
    const wireItem = sch.wires.find(w => w.uid === uid);
    const point = wireItem ? wireItem.pts[0] : (sch.labels.find(l => l.uid === uid) ?? sch.powers.find(p => p.uid === uid));
    const key = point ? (Array.isArray(point) ? point : [point.x, point.y]) : null;
    highlightNet = key ? calc.netlist.pointNet.get(`${Math.round(key[0] * 100) / 100},${Math.round(key[1] * 100) / 100}`) ?? null : null;
    if (!highlightNet) notify("Select a wire, label or power symbol to highlight its net");
  }

  /** Command. Zoom to an ERC result. */
  function jump(item) {
    if (item.x === undefined || !actions) return;
    actions.setViewport(centerOn(viewport, [item.x, item.y], width, height));
  }

  onMount(() => {
    const inView = context => context.view === "schematic";
    const tool = (id, label, key, icon, name) => ({id: `sch.${id}`, label, group: "Schematic", icon, keys: key ? [key] : undefined, when: inView, state: ctx => ctx.tool === name, run: () => setTool(name)});
    const remove1 = commands.register(
      tool("select", "Select tool", "V", "mdi:cursor-default-outline", "select"),
      tool("wire", "Wire tool", "W", "mdi:vector-polyline", "wire"),
      tool("label", "Net label tool", "L", "mdi:tag-outline", "label"),
      tool("power", "Power symbol tool", "P", "mdi:flash-outline", "power"),
      tool("noconnect", "No-connect tool", "Q", "mdi:close-box-outline", "noconnect"),
      tool("text", "Text tool", "T", "mdi:format-text", "text"),
      {id: "sch.rotate", label: "Rotate", group: "Schematic", icon: "mdi:rotate-left", keys: ["R"], when: inView, run: rotate},
      {id: "sch.mirror", label: "Mirror", group: "Schematic", icon: "mdi:flip-horizontal", keys: ["X"], when: inView, run: mirror},
      {id: "sch.delete", label: "Delete", group: "Schematic", icon: "mdi:delete-outline", keys: ["Delete"], aliases: [["Backspace"]], when: inView, enabled: ctx => ctx.selection > 0, run: remove},
      {id: "sch.escape", label: "Cancel", group: "Schematic", keys: ["Escape"], when: inView, palette: false, run: escape},
      {id: "sch.fit", label: "Zoom to fit", group: "Schematic", icon: "mdi:fit-to-screen-outline", keys: ["Home"], when: inView, run: fit},
      {id: "sch.highlight", label: "Highlight net", group: "Schematic", icon: "mdi:flashlight", keys: ["H"], when: inView, state: () => Boolean(highlightNet), run: () => toggleHighlight()},
      {id: "sch.selectall", label: "Select all", group: "Schematic", keys: ["Mod", "A"], when: inView, run: () => { const s = schematic; app.selection = [...s.parts, ...s.wires, ...s.labels, ...s.powers, ...s.noconnects, ...s.texts].map(i => i.uid); }},
      {id: "sch.grid", label: "Switch grid 50 / 100 mil", group: "Schematic", icon: "mdi:grid", keys: ["G"], when: inView, state: () => (grid === SCH_GRID ? "100 mil" : "50 mil"), run: () => { app.sch.grid = grid === SCH_GRID ? SCH_GRID / 2 : SCH_GRID; }},
    );
    const keyDown = event => { if (event.code === "Space" && !(event.target instanceof HTMLInputElement) && app.view === "schematic") { spaceDown = true; if (event.target === container) event.preventDefault(); } };
    const keyUp = event => { if (event.code === "Space") spaceDown = false; };
    addEventListener("keydown", keyDown); addEventListener("keyup", keyUp);
    return () => { remove1(); removeEventListener("keydown", keyDown); removeEventListener("keyup", keyUp); };
  });

  $effect(() => { void app.epoch; if (width && height) autoFit = true; });
  $effect(() => { void app.epoch; void width; void height; if (actions && autoFit) untrack(fit); });
  $effect(() => { void app.fileName; void app.project.name; });
  export function refit() { fit(); }
</script>

{#snippet tools()}
  {@const tool = app.sch.tool}
  <button class="icon-button theme-control" class:toggled={tool === "select"} type="button" aria-label="Select (V)" aria-pressed={tool === "select"} onclick={() => setTool("select")}><iconify-icon icon="mdi:cursor-default-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "wire"} type="button" aria-label="Wire (W)" aria-pressed={tool === "wire"} onclick={() => setTool("wire")}><iconify-icon icon="mdi:vector-polyline"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "label"} type="button" aria-label="Net label (L)" aria-pressed={tool === "label"} onclick={() => setTool("label")}><iconify-icon icon="mdi:tag-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "power"} type="button" aria-label="Power symbol (P)" aria-pressed={tool === "power"} onclick={() => setTool("power")}><iconify-icon icon="mdi:flash-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "noconnect"} type="button" aria-label="No-connect (Q)" aria-pressed={tool === "noconnect"} onclick={() => setTool("noconnect")}><iconify-icon icon="mdi:close-box-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "text"} type="button" aria-label="Text (T)" aria-pressed={tool === "text"} onclick={() => setTool("text")}><iconify-icon icon="mdi:format-text"></iconify-icon></button>
  {#if tool === "label"}
    <label class="joined-control bar-input sq-4"><span>Name</span><input aria-label="Next label name" bind:value={labelName} /></label>
  {:else if tool === "power"}
    <div class="bar-slot sq-3"><Dropdown items={powerNets().map(value => ({value, label: value}))} bind:value={powerNet} ariaLabel="Power net" /></div>
  {/if}
  <button class="icon-button theme-control" type="button" aria-label="Rotate (R)" onclick={rotate}><iconify-icon icon="mdi:rotate-left"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Mirror (X)" onclick={mirror}><iconify-icon icon="mdi:flip-horizontal"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete (Del)" disabled={!app.selection.length} onclick={remove}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
  <div class="bar-fill"></div>
  <span class="joined-control bar-readout sq-5" role="status">{(cursor[0] * MM_PER_UNIT).toFixed(2)}, {(cursor[1] * MM_PER_UNIT).toFixed(2)} mm</span>
  <button class="icon-button theme-control" class:toggled={Boolean(highlightNet)} type="button" aria-label="Highlight net (H)" aria-pressed={Boolean(highlightNet)} onclick={() => toggleHighlight()}><iconify-icon icon="mdi:flashlight"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Zoom to fit (Home)" onclick={fit}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
  <button class="theme-control sq-3" type="button" onclick={() => annotateParts(false)}>Number</button>
  <button class="theme-control bar-primary sq-3" type="button" onclick={runErcNow}><iconify-icon icon="mdi:play"></iconify-icon>ERC</button>
{/snippet}

{#snippet left()}<SymbolLibrary onarm={armSymbol} armed={app.sch.armed?.symbol} />{/snippet}

{#snippet center()}
  <PanZoom wheelMode="zoom" minZoom={MIN_ZOOM} onviewport={vp => { viewport = vp; if (!fitting) autoFit = false; }} oncontainer={el => { container = el; }} onactions={a => { actions = a; }}>
    {#snippet children()}
      <div class="canvas-wrap sch-sheet" class:dots={gridPx >= DOT_MIN_PX} class:crosshair={app.sch.tool !== "select"} class:grabbing-pan={panning} bind:clientWidth={width} bind:clientHeight={height}
        style:background-size="{gridPx}px {gridPx}px" style:background-position="{viewport.panX}px {viewport.panY}px">
        <!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
        <svg class="stage" role="application" aria-label="Schematic sheet" tabindex="0" onpointerdown={down} onpointermove={move} onpointerup={up} ondblclick={doubleClick} oncontextmenu={e => e.preventDefault()}>
          <g transform="translate({viewport.panX} {viewport.panY}) scale({viewport.zoom})">
            {@html sheet.body}
            {#if ghost}<g opacity={GHOST_OPACITY} pointer-events="none">{@html ghost}</g>{/if}
            {#if wire}<polyline class="w" points={preview.map(p => p.join(",")).join(" ")} opacity={GHOST_OPACITY} />{/if}
            {#if hoverHit?.kind === "pin" && !drag}<circle cx={hoverHit.pin.x} cy={hoverHit.pin.y} r="3.2" fill="none" stroke="var(--accent)" stroke-width="1" />{/if}
            {#if app.sch.tool === "wire" || app.sch.tool === "label" || app.sch.tool === "power" || app.sch.tool === "noconnect"}<circle cx={cursor[0]} cy={cursor[1]} r="2" fill="var(--accent)" pointer-events="none" />{/if}
            {#if box}<rect x={box.x1} y={box.y1} width={box.x2 - box.x1} height={box.y2 - box.y1} fill="var(--accent)" fill-opacity="0.12" stroke="var(--accent)" stroke-width={1 / viewport.zoom} />{/if}
          </g>
        </svg>
        {#if hoverHit && !drag && hoverHit.kind === "pin"}<div class="readout-card">{hoverHit.pin.ref} pin {hoverHit.pin.num} {hoverHit.pin.name} · {hoverHit.pin.type.replace("_", " ")} · {calc.netlist.pinNet.get(`${hoverHit.pin.uid}:${hoverHit.pin.num}`) ?? ""}</div>{/if}
        <div class="minimap-slot"><MiniMap {viewport} containerWidth={width} containerHeight={height} worldBounds={world} maxSize={MINIMAP_SIZE}>{#snippet children()}<g class="sch-sheet">{@html sheet.body}</g>{/snippet}</MiniMap></div>
      </div>
    {/snippet}
  </PanZoom>
{/snippet}

{#snippet inspector()}<SchInspector {highlightNet} onhighlight={toggleHighlight} />{/snippet}

<Workspace {tools} {left} {center} {inspector} onjump={jump} checks="sch" leftLabel="Parts" />
