<!--
  The node canvas: full-bleed, infinite, panned and zoomed by PanZoom (mouse wheel zooms about the pointer, a trackpad's
  two-finger scroll pans, pinch zooms, Space or middle-drag or Alt-drag pans). Holds the frames, comments, cables and node
  cards in one transformed world layer, plus the one cluster docked in the bottom-left corner: minimap and zoom controls.

  Gestures (all through the pointer events of the surface, delegated by data attributes):
    drag a node, frame or comment ... move the selection (snaps to half squares); a frame carries what it contains
    drag from an output port ......... a cable; drop on an input to connect, on empty canvas to pick a node for it
    drag from a linked input port .... picks the cable up again (drop on another input to move it, elsewhere to remove)
    drag on empty canvas ............. marquee select (Shift adds); a plain click clears the selection
    click a cable .................... selects it (Delete removes it)
    double-click or right-click empty  opens the node picker there
-->
<script>
  import PanZoom from "../aviary/svelte/PanZoom.svelte";
  import MiniMap from "../aviary/svelte/MiniMap.svelte";
  import NodeCard from "./NodeCard.svelte";
  import {defOf} from "../engine/registry.js";
  import {resolveDocTypes} from "../engine/graph-math.js";
  import {doc, ui, commit, connect, disconnectInput} from "./doc.svelte.js";
  import {runtime} from "./runtime.svelte.js";
  import {nodeBox, portPosition, cablePath, snap, contentBounds, rectsOverlap, BOX_MIN_SQUARES} from "./layout.js";
  import {squareUnit, fitView} from "./unit.js";
  import {ask} from "../aviary/javascript/ask.svelte.js";
  import {prefs, overlays, cursor, persistPrefs} from "../state.svelte.js";

  const DRAG_THRESHOLD = 3;       // px the pointer must travel before a press becomes a drag (a click selects)
  const GRID_FADE_ZOOM = 0.35;    // below this zoom the square grid would be a moire, so it fades out
  const MIN_ZOOM = Number.EPSILON;  // zoom 0 has no inverse; the top is PanZoom's default (1e6), far past where float32 compositor coordinates break up
  const MINIMAP_SQUARES = {w: 6, h: 4};
  const FIT_MARGIN = 0.85;        // a fit fills this much of the canvas
  const ZOOM_STEP = 1.25;         // one zoom button press

  let {unit = squareUnit()} = $props();
  let pz = $state();
  let surface = $state();
  let width = $state(1), height = $state(1);
  let view = $state({zoom: 1, panX: 0, panY: 0});
  let drag = $state(null);        // the gesture in progress
  let marquee = $state(null);     // screen rectangle relative to the surface
  let linkPreview = $state(null); // {path, type} of a cable being dragged
  let editing = $state(null);     // {kind: "frame"|"comment", id}
  let spaceDown = $state(false);

  const grid = $derived(unit / 2);
  const selected = $derived(new Set(ui.selected));
  const types = $derived(resolveDocTypes(doc, defOf));
  const defs = $derived(new Map(doc.nodes.map(node => [node.id, defOf(node.type)])));
  const boxes = $derived(new Map(doc.nodes.map(node => [node.id, nodeBox(defs.get(node.id), unit)])));
  const cables = $derived(doc.links.flatMap(link => {
    const from = doc.nodes.find(n => n.id === link.from), to = doc.nodes.find(n => n.id === link.to);
    if (!from || !to) return [];
    const a = portPosition(from, defs.get(from.id), "out", link.fromPort, unit), b = portPosition(to, defs.get(to.id), "in", link.toPort, unit);
    return [{id: link.id, d: cablePath(a, b, unit), type: types.get(from.id)?.[link.fromPort] ?? "gray"}];
  }));
  const bounds = $derived(contentBounds(doc, defOf, unit) ?? {x: 0, y: 0, w: 10 * unit, h: 6 * unit});

  /** Query. The pointer's world position from a pointer event. */
  function worldAt(event) {
    const rect = surface.getBoundingClientRect();
    return {x: (event.clientX - rect.left - view.panX) / view.zoom, y: (event.clientY - rect.top - view.panY) / view.zoom};
  }

  /** Command. Applies a viewport instantly (and remembers it in the document, so a saved graph reopens framed the same). */
  function setView(next) {
    pz.getActions().setViewport(next);
  }

  /** Command. Remembers the viewport in the document and keeps the local copy the cables, grid and minimap read. */
  function onViewport(next) {
    view = next;
    doc.view = next;
  }

  /** Command. Fits the canvas to everything, or to the selection when there is one. */
  export function fit(selectionOnly = false) {
    const only = selectionOnly && ui.selected.length ? new Set(ui.selected) : null;
    const rect = contentBounds(doc, defOf, unit, only);
    const cover = prefs.drawer ? document.querySelector(".drawer")?.offsetWidth ?? 0 : 0;   // the drawer slides over the right edge
    const free = {width: width - cover, height: height - unit};                                // the corner bars cover the top square
    if (!rect) return setView({zoom: 1, panX: free.width / 2 - 5 * unit, panY: unit + free.height / 2 - 3 * unit});
    const next = fitView(rect, free.width, free.height, FIT_MARGIN);
    setView({...next, panY: next.panY + unit});
  }

  /** Command. Multiplies the zoom about the canvas centre. */
  export function zoomBy(factor) {
    const next = view.zoom * factor;
    const cx = width / 2, cy = height / 2;
    setView({zoom: next, panX: cx - (cx - view.panX) / view.zoom * next, panY: cy - (cy - view.panY) / view.zoom * next});
  }

  /** Command. Sets the zoom to a level about the canvas centre. */
  export function zoomTo(level) { zoomBy(level / view.zoom); }

  /** Query. The world position at the middle of the visible canvas. */
  export function viewCenter() {
    return {x: (width / 2 - view.panX) / view.zoom, y: (height / 2 - view.panY) / view.zoom};
  }

  /** Command. Centres the canvas on a node without changing the zoom. */
  export function reveal(id) {
    const node = doc.nodes.find(n => n.id === id);
    if (!node) return;
    const box = boxes.get(id);
    setView({zoom: view.zoom, panX: width / 2 - (node.x + box.width / 2) * view.zoom, panY: height / 2 - (node.y + box.height / 2) * view.zoom});
  }

  /** Command. Opens the node picker at a world position, optionally for a cable dropped there. */
  function openPicker(at, pending = null) {
    overlays.pickerAt = at;
    overlays.pickerLink = pending;
    overlays.picker = true;
  }

  // ---- pointer gestures ----------------------------------------------------------------------------------------------

  /** Query. The doc items (nodes, frames, comments) that move together with a set of ids: a frame also moves what lies inside it. */
  function movers(ids) {
    const chosen = new Set(ids);
    const all = [...doc.nodes, ...doc.frames, ...doc.comments];
    for (const frame of doc.frames) {
      if (!chosen.has(frame.id)) continue;
      for (const node of doc.nodes) { const box = boxes.get(node.id); if (inside({x: node.x, y: node.y, w: box.width, h: box.height}, frame)) chosen.add(node.id); }
      for (const comment of doc.comments) if (inside(comment, frame)) chosen.add(comment.id);
    }
    return all.filter(item => chosen.has(item.id)).map(item => ({item, x0: item.x, y0: item.y}));
  }

  /** Pure function. Whether rectangle a lies wholly inside rectangle b.  @example inside({x: 1, y: 1, w: 2, h: 2}, {x: 0, y: 0, w: 5, h: 5}) // true */
  function inside(a, b) { return a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h; }

  /** Command. Selects an item by a press: Shift toggles it, otherwise it replaces the selection unless it is already part of one. */
  function pressItem(id, shift) {
    if (shift) ui.selected = selected.has(id) ? ui.selected.filter(other => other !== id) : [...ui.selected, id];
    else if (!selected.has(id)) ui.selected = [id];
  }

  /** Command. Sets which node the viewers show. */
  function viewNode(id) {
    ui.viewed = id;
    ui.viewedPort = null;
    if (!prefs.drawer) { prefs.drawer = true; persistPrefs(); }
  }

  function onpointerdown(event) {
    if (event.target.closest("input, textarea")) return;  // editing a title or a note
    if (event.button === 2) return;
    if (event.button === 1 || (event.button === 0 && (spaceDown || event.altKey))) {
      drag = {kind: "pan", startX: event.clientX, startY: event.clientY, panX: view.panX, panY: view.panY};
    } else if (event.button === 0) {
      const target = event.target, world = worldAt(event);
      const base = {startX: event.clientX, startY: event.clientY, moved: false, shift: event.shiftKey};
      const eye = target.closest("[data-eye]"), port = target.closest("[data-port]"), resize = target.closest("[data-resize]");
      const node = target.closest("[data-node]"), head = target.closest("[data-frame-head]"), notehead = target.closest("[data-comment-head]"), link = target.closest("[data-link]");
      if (eye) { viewNode(eye.dataset.eye); ui.selected = [eye.dataset.eye]; return; }
      if (port) drag = {...base, kind: "link", from: {nodeId: port.dataset.nodeId, portId: port.dataset.portId, side: port.dataset.port}, pickedUp: false};
      else if (resize) drag = {...base, kind: "resize", id: resize.dataset.resize, item: [...doc.frames, ...doc.comments].find(i => i.id === resize.dataset.resize), w0: 0, h0: 0};
      else if (node || head || notehead) {
        const id = node?.dataset.node ?? head?.dataset.frameHead ?? notehead.dataset.commentHead;
        pressItem(id, event.shiftKey);
        drag = {...base, kind: "move", id, items: movers(ui.selected), wasSelected: selected.has(id)};
        if (node && !event.shiftKey) viewIfOutput(id);
      } else if (link) {
        const id = link.dataset.link;
        ui.selected = event.shiftKey ? [...ui.selected, id] : [id];
        return;
      } else {
        drag = {...base, kind: "marquee", initial: event.shiftKey ? [...ui.selected] : [], x: world.x, y: world.y};
        if (!event.shiftKey) ui.selected = [];
      }
      if (drag?.kind === "resize") { drag.w0 = drag.item.w; drag.h0 = drag.item.h; }
    } else return;
    event.preventDefault();
    surface.setPointerCapture(event.pointerId);
    surface.focus({preventScroll: true});
  }

  /** Command. A click on a node with outputs makes the viewers show it. */
  function viewIfOutput(id) {
    const def = defs.get(id);
    if (def.outputs.some(port => !port.hidden) || def.type === "material") { ui.viewed = id; ui.viewedPort = null; }
  }

  function onpointermove(event) {
    const world = worldAt(event);
    cursor.x = world.x; cursor.y = world.y;
    if (!drag) return;
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    if (drag.kind !== "pan" && !drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    if (drag.kind === "pan") setView({zoom: view.zoom, panX: drag.panX + dx, panY: drag.panY + dy});
    else if (drag.kind === "move") for (const {item, x0, y0} of drag.items) { item.x = snap(x0 + dx / view.zoom, grid); item.y = snap(y0 + dy / view.zoom, grid); }
    else if (drag.kind === "resize") { drag.item.w = Math.max(BOX_MIN_SQUARES * unit, snap(drag.w0 + dx / view.zoom, grid)); drag.item.h = Math.max(BOX_MIN_SQUARES * unit, snap(drag.h0 + dy / view.zoom, grid)); }
    else if (drag.kind === "marquee") dragMarquee(event, world);
    else if (drag.kind === "link") dragLink(world);
  }

  /** Command. Updates the marquee rectangle and the selection it covers. */
  function dragMarquee(event, world) {
    const rect = surface.getBoundingClientRect();
    const x0 = drag.startX - rect.left, y0 = drag.startY - rect.top, x1 = event.clientX - rect.left, y1 = event.clientY - rect.top;
    marquee = {x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0)};
    const box = {x: Math.min(drag.x, world.x), y: Math.min(drag.y, world.y), w: Math.abs(world.x - drag.x), h: Math.abs(world.y - drag.y)};
    const hits = [
      ...doc.nodes.filter(node => rectsOverlap(box, {x: node.x, y: node.y, w: boxes.get(node.id).width, h: boxes.get(node.id).height})),
      ...doc.comments.filter(comment => rectsOverlap(box, comment)),
      ...doc.frames.filter(frame => inside(frame, box)),
    ].map(item => item.id);
    ui.selected = [...new Set([...drag.initial, ...hits])];
  }

  /** Command. Updates the cable being dragged; the first move on a linked input picks its cable up. */
  function dragLink(world) {
    if (drag.from.side === "in" && !drag.pickedUp) {
      const link = disconnectInput(drag.from.nodeId, drag.from.portId);
      if (link) { drag.from = {nodeId: link.from, portId: link.fromPort, side: "out"}; drag.pickedUp = true; drag.cut = true; }
    }
    const node = doc.nodes.find(n => n.id === drag.from.nodeId), def = defs.get(node.id);
    const anchor = portPosition(node, def, drag.from.side, drag.from.portId, unit);
    const [a, b] = drag.from.side === "out" ? [anchor, world] : [world, anchor];
    linkPreview = {path: cablePath(a, b, unit), type: types.get(node.id)?.[drag.from.portId] ?? "gray"};
  }

  function onpointerup(event) {
    if (!drag) return;
    const finished = drag;
    drag = null; marquee = null; linkPreview = null;
    if (surface.hasPointerCapture(event.pointerId)) surface.releasePointerCapture(event.pointerId);
    if (finished.kind === "move") {
      if (finished.moved) commit("Move");
      else if (finished.shift && finished.wasSelected) { /* the shift press already toggled it off */ }
      else if (!finished.shift) ui.selected = ui.selected.length > 1 && finished.wasSelected ? [finished.id] : ui.selected;  // a click inside a multi-selection narrows to that item
    } else if (finished.kind === "resize" && finished.moved) commit("Resize");
    else if (finished.kind === "link") finishLink(event, finished);
  }

  /** Command. Ends a cable drag: connects to the port under the pointer, or opens the picker on empty canvas. */
  function finishLink(event, finished) {
    if (!finished.moved) return;
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const port = under?.closest("[data-port]");
    const {from} = finished;
    if (port && port.dataset.port !== from.side && port.dataset.nodeId !== from.nodeId) {
      const [out, input] = from.side === "out" ? [from, port.dataset] : [port.dataset, from];
      const ok = connect(out.nodeId, out.portId, input.nodeId, input.portId);
      if (!ok) ask("Cable not made", "That cable would make a loop: an output cannot feed a node that already depends on it.", [{value: "ok", label: "OK"}]);
      commit("Connect");
    } else if (finished.cut) commit("Disconnect");
    else if (!under?.closest("[data-node]")) openPicker(worldAt(event), from);
  }

  function ondblclick(event) {
    const target = document.elementFromPoint(event.clientX, event.clientY) ?? event.target;  // the surface holds the pointer capture of the first press, so event.target is always the surface
    if (target.closest("[data-node], [data-port], [data-frame-head], [data-comment-head], [data-link], input, textarea")) {
      const head = target.closest("[data-frame-head]"), note = target.closest("[data-comment-head]");
      if (head) editing = {kind: "frame", id: head.dataset.frameHead};
      else if (note) editing = {kind: "comment", id: note.dataset.commentHead};
      return;
    }
    openPicker(worldAt(event));
  }

  function oncontextmenu(event) {
    event.preventDefault();
    if (!event.target.closest("[data-node], [data-link], [data-frame-head]")) openPicker(worldAt(event));
  }

  /** Command. After a mouse click on a plain button (zoom, undo, play…) the focus goes back to the page, so Space still means "pan" and does not press that button again. Menu triggers keep focus. */
  function releaseButtonFocus(event) {
    const button = event.target.closest?.("button");
    if (event.detail > 0 && button && !button.hasAttribute("aria-haspopup") && !button.closest("dialog")) button.blur();
  }

  /** Command. Space held means the next drag pans. */
  function onkey(event) {
    if (event.code !== "Space" || event.target.closest?.("input, textarea, button, [contenteditable]")) return;
    spaceDown = event.type === "keydown";
    if (spaceDown) event.preventDefault();
  }

  /** Command. Ends an inline edit of a frame title or comment text, saving it as one undo step. */
  function endEdit(value) {
    const list = editing.kind === "frame" ? doc.frames : doc.comments;
    const item = list.find(i => i.id === editing.id);
    const key = editing.kind === "frame" ? "title" : "text";
    if (item && item[key] !== value) { item[key] = value; commit(editing.kind === "frame" ? "Rename group" : "Edit comment"); }
    editing = null;
  }

  /** Svelte action. Focuses and selects an inline editor as it appears. */
  function focusEditor(element) { element.focus(); element.select?.(); }

  /** Command. Moves the viewport so a minimap click lands at the centre of the canvas. */
  function minimapClick(event) {
    const svg = event.currentTarget.querySelector("svg");
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    setView({zoom: view.zoom, panX: width / 2 - point.x * view.zoom, panY: height / 2 - point.y * view.zoom});
  }

  $effect(() => { for (const frame of doc.frames) if (frame.color === undefined) frame.color = 0; });
  $effect(() => {
    // New comments (just added, empty) open in the editor at once.
    const last = doc.comments.at(-1);
    if (last && !last.text && ui.selected.length === 1 && ui.selected[0] === last.id && !editing) editing = {kind: "comment", id: last.id};
  });

  const percent = $derived(Math.round(view.zoom * 100));
</script>

<svelte:window onkeydown={onkey} onkeyup={onkey} onclick={releaseButtonFocus} />

<div class="canvas" bind:clientWidth={width} bind:clientHeight={height}>
  <PanZoom bind:this={pz} wheelZoom minZoom={MIN_ZOOM} onviewport={onViewport}>
    {#snippet children(vp)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="surface" class:panning={drag?.kind === "pan"} class:pan-ready={spaceDown} role="application" aria-label="Node graph" tabindex="-1" bind:this={surface}
        style:background-size="{unit * vp.zoom}px {unit * vp.zoom}px" style:background-position="{vp.panX}px {vp.panY}px" style:--grid-opacity={vp.zoom < GRID_FADE_ZOOM ? 0 : 1}
        {onpointerdown} {onpointermove} {onpointerup} onpointercancel={onpointerup} {ondblclick} {oncontextmenu}>
        <div class="world" style:transform="translate({vp.panX}px, {vp.panY}px) scale({vp.zoom})">
          {#each doc.frames as frame (frame.id)}
            <div class="frame" class:selected={selected.has(frame.id)} data-frame={frame.id} style:left="{frame.x}px" style:top="{frame.y}px" style:width="{frame.w}px" style:height="{frame.h}px" style:--frame-color="var(--frame-{frame.color ?? 0})">
              <div class="frame-head" data-frame-head={frame.id} style:height="{grid}px">
                {#if editing?.kind === "frame" && editing.id === frame.id}
                  <input class="inline" value={frame.title} aria-label="Group name" use:focusEditor onblur={event => endEdit(event.currentTarget.value)} onkeydown={event => { if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur(); }} />
                {:else}<span>{frame.title}</span>{/if}
              </div>
              <span class="resize" data-resize={frame.id}></span>
            </div>
          {/each}
          {#each doc.comments as comment (comment.id)}
            <div class="comment" class:selected={selected.has(comment.id)} data-comment={comment.id} style:left="{comment.x}px" style:top="{comment.y}px" style:width="{comment.w}px" style:height="{comment.h}px">
              <div class="comment-head" data-comment-head={comment.id} style:height="{grid}px"><iconify-icon icon="mdi:comment-text-outline"></iconify-icon>Note</div>
              {#if editing?.kind === "comment" && editing.id === comment.id}
                <textarea class="note-edit" aria-label="Comment text" value={comment.text} use:focusEditor onblur={event => endEdit(event.currentTarget.value)} onkeydown={event => { if (event.key === "Escape") event.currentTarget.blur(); }}></textarea>
              {:else}<p class="note-text" data-comment-head={comment.id}>{comment.text || "Double-click to write"}</p>{/if}
              <span class="resize" data-resize={comment.id}></span>
            </div>
          {/each}
          <svg class="cables" width="1" height="1" aria-hidden="true">
            {#each cables as cable (cable.id)}
              <path class="cable {cable.type}" class:selected={selected.has(cable.id)} d={cable.d} />
              <path class="cable-hit" data-link={cable.id} d={cable.d} />
            {/each}
            {#if linkPreview}<path class="cable preview {linkPreview.type}" d={linkPreview.path} />{/if}
          </svg>
          {#each doc.nodes as node (node.id)}
            <NodeCard {node} def={defs.get(node.id)} box={boxes.get(node.id)} selected={selected.has(node.id)} viewed={ui.viewed === node.id} error={runtime.errors[node.id]} outTypes={types.get(node.id)} />
          {/each}
        </div>
        {#if marquee}<div class="marquee" style:left="{marquee.x}px" style:top="{marquee.y}px" style:width="{marquee.w}px" style:height="{marquee.h}px"></div>{/if}
      </div>
    {/snippet}
  </PanZoom>

  <div class="cluster" style:width="calc({MINIMAP_SQUARES.w} * var(--toolbar-step) + var(--line-width))">
    {#if prefs.minimap}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="minimap" style:height="calc({MINIMAP_SQUARES.h} * var(--toolbar-step) + var(--line-width))" onpointerdown={minimapClick} title="Overview">
        <MiniMap viewport={view} containerWidth={width} containerHeight={height} worldBounds={bounds} maxSize={MINIMAP_SQUARES.h * unit}>
          {#snippet children()}
            {#each doc.nodes as node (node.id)}<rect class="mini-node" class:selected={selected.has(node.id)} x={node.x} y={node.y} width={boxes.get(node.id).width} height={boxes.get(node.id).height} />{/each}
          {/snippet}
        </MiniMap>
      </div>
    {/if}
    <div class="theme-toolbar framed attached" aria-label="Zoom">
      <button class="icon-button theme-control" type="button" aria-label="Zoom out" onclick={() => zoomBy(1 / ZOOM_STEP)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
      <button class="theme-control sq-2 readout" type="button" aria-label="Reset zoom to 100%" title="100%" onclick={() => zoomTo(1)}>{percent}%</button>
      <button class="icon-button theme-control" type="button" aria-label="Zoom in" onclick={() => zoomBy(ZOOM_STEP)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Fit all" title="Fit all" onclick={() => fit()}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
      <button class="icon-button theme-control" class:active={prefs.minimap} type="button" aria-label="Overview" aria-pressed={prefs.minimap} onclick={() => { prefs.minimap = !prefs.minimap; persistPrefs(); }}><iconify-icon icon="mdi:map-outline"></iconify-icon></button>
    </div>
  </div>
</div>

<style>
  .canvas { position: absolute; inset: var(--zero); overflow: hidden; background: var(--canvas); }
  .surface { position: absolute; inset: var(--zero); outline: none; user-select: none; touch-action: none; cursor: default;
    background-image: linear-gradient(to right, var(--grid-ink) var(--line-width), transparent var(--line-width)), linear-gradient(to bottom, var(--grid-ink) var(--line-width), transparent var(--line-width)); }
  .surface { --grid-ink: color-mix(in srgb, var(--grid-line) calc(var(--grid-opacity) * 100%), transparent); }
  .surface.pan-ready { cursor: grab; }
  .surface.panning { cursor: grabbing; }
  .world { position: absolute; left: var(--zero); top: var(--zero); transform-origin: var(--zero) var(--zero); will-change: transform; }
  .cables { position: absolute; left: var(--zero); top: var(--zero); overflow: visible; pointer-events: none; }
  .cable { fill: none; stroke-width: var(--cable-width); vector-effect: non-scaling-stroke; stroke: var(--port-gray); stroke-linecap: round; }
  .cable.color { stroke: var(--port-color); }
  .cable.selected { stroke: var(--accent); stroke-width: var(--cable-width-selected); }
  .cable.preview { stroke-dasharray: var(--cable-dash); }
  .cable-hit { fill: none; stroke: transparent; stroke-width: var(--cable-hit); vector-effect: non-scaling-stroke; pointer-events: stroke; cursor: pointer; }
  .frame { position: absolute; border: var(--line-width) solid var(--frame-color); background: color-mix(in srgb, var(--frame-color) var(--frame-tint), transparent); }
  .frame.selected { box-shadow: var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); border-color: var(--accent); }
  .frame-head { display: flex; align-items: center; padding: var(--zero) var(--space-small); border-bottom: var(--line-width) solid var(--frame-color); color: var(--text); cursor: grab; font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); background: color-mix(in srgb, var(--frame-color) calc(2 * var(--frame-tint)), var(--panel)); }
  .inline { flex: 1; min-width: var(--zero); height: var(--full); border: var(--zero); outline: none; background: transparent; padding: var(--zero); text-transform: uppercase; font-family: inherit; font-size: inherit; letter-spacing: inherit; }
  .comment { position: absolute; display: flex; flex-direction: column; border: var(--line-width) solid var(--strong-line); background: var(--raised); }
  .comment.selected { border-color: var(--accent); box-shadow: var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); }
  .comment-head { display: flex; align-items: center; gap: var(--space-small); padding: var(--zero) var(--space-small); border-bottom: var(--line-width) solid var(--line); color: var(--muted); cursor: grab; flex: none; font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .note-text, .note-edit { flex: 1; margin: var(--zero); padding: var(--space-small); min-height: var(--zero); overflow: hidden; white-space: pre-wrap; font-size: var(--font-size-normal); color: var(--text); }
  .note-text:empty, .note-edit { background: transparent; border: var(--zero); outline: none; resize: none; font-family: inherit; }
  .resize { position: absolute; right: calc(-1 * var(--line-width)); bottom: calc(-1 * var(--line-width)); width: calc(var(--toolbar-height) / 2); height: calc(var(--toolbar-height) / 2); cursor: nwse-resize; background: linear-gradient(135deg, transparent 50%, var(--strong-line) 50%, var(--strong-line) calc(50% + var(--line-width)), transparent calc(50% + var(--line-width))); opacity: 0; }
  .frame:hover > .resize, .comment:hover > .resize, .selected > .resize { opacity: 1; }
  .marquee { position: absolute; border: var(--line-width) solid var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); pointer-events: none; }
  .cluster { position: absolute; left: var(--zero); bottom: var(--line-width); display: flex; flex-direction: column; background: var(--panel); z-index: var(--sticky-layer); }  /* the bottom bar shares its bottom line with the shortcut bar's top line, so it sits one line up; above the shortcut bar so a hovered zoom button keeps that edge */
  .minimap { position: relative; display: grid; place-items: center; overflow: hidden; background: var(--canvas); border: var(--line-width) solid var(--line); border-bottom: var(--zero); border-left: var(--zero); border-top-right-radius: var(--zero); cursor: crosshair; box-sizing: border-box; --minimap-bg: transparent; --minimap-world-fill: color-mix(in srgb, var(--text) 4%, transparent); --minimap-world-stroke: var(--line); --minimap-viewport-fill: color-mix(in srgb, var(--accent) 14%, transparent); --minimap-viewport-stroke: var(--accent); }
  .minimap :global(.mini-node) { fill: var(--strong-line); }
  .minimap :global(.mini-node.selected) { fill: var(--accent); }
  .readout { font-family: var(--font-code); }
</style>
