<!--
  The glyph canvas: the big editing surface in the middle. An SVG drawn from the store's contours with guides, nodes, handles,
  the pen's work in progress, and two grips that drag the side bearings. Pan/zoom is the kit's PanZoom (a mouse wheel zooms
  about the pointer, two-finger scroll pans, pinch zooms); a MiniMap shows the visible part. Pointer gestures edit `editor.live`
  while the pointer is down and commit one history step on release.
-->
<script>
  import {untrack} from "svelte";
  import PanZoom from "../aviary/svelte/PanZoom.svelte";
  import MiniMap from "../aviary/svelte/MiniMap.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {editor, PEN_DRAG_THRESHOLD_PX} from "./store.svelte.js";
  import * as P from "./pathmodel.js";
  import {glyphMetrics} from "./fontdoc.js";
  import {fitViewport, glyphFitRect, fontToScreen, screenToFont, zoomAbout} from "./viewport.js";
  import {tokenPx} from "./tokens.js";

  let {active} = $props();

  const HIT_RADIUS_PX = 8;            // a point is hit within this screen distance of the pointer
  const SEGMENT_HIT_PX = 6;           // a segment is hit within this distance
  const SNAP_PX = 8;                  // dragged points snap to guides and other points within this screen distance
  const GRIP_HIT_PX = 12;             // the side bearing grips are hit within this distance of their tab
  const GRIP_EDGE_PX = 2 * GRIP_HIT_PX;  // grips sit on the descender line, but never lower than this above the bottom edge (a fitted glyph may not show the descender)
  const ZOOM_STEP = 1.25;             // the zoom buttons change zoom by this factor
  const MIN_GRID_PX = 6;              // grid lines closer than this on screen are not drawn (thousands of lines would only be a grey wash)
  const GUIDE_LABEL_GAP_PX = 6;       // gap between the window's left edge and a guide's label
  const GRID_STEPS = [0, 10, 20, 25, 50, 100];
  const FIT_PADDING_EM = 0.15;        // fit view: free space beside the glyph, as a fraction of the em
  const MIN_ZOOM = 1e-6, MAX_ZOOM = 1e6;  // no editor limit on zoom: these are only the range in which the SVG matrix stays exact
  const CURSOR_PRECISION = 1;         // the pointer position readout shows whole font units

  /** @type {HTMLDivElement} */
  let stage = $state();
  let size = $state({width: 0, height: 0});
  let view = $state({zoom: 1, panX: 0, panY: 0});  // PanZoom starts at the identity; `fit` moves it
  let panzoom = $state();
  let cursor = $state(null);          // font-space pointer position, or null when it left the canvas
  let hover = $state(null);           // {ci, pi} of the point under the pointer
  let hoverGrip = $state(null);       // "lsb" | "advance"
  let marquee = $state(null);         // {x1, y1, x2, y2} in screen px
  let spaceHeld = $state(false);
  let panning = $state(false);
  let minimapSize = $state(0);
  let gesture = $state.raw(null);                 // the pointer gesture in progress (not reactive: nothing renders from it)
  const touches = new Set();
  let fitDone = 0;                    // the last `editor.fitRequest` the canvas has answered

  const meta = $derived(editor.doc.meta);
  /** Pure function. Screen point of a font point under the current view. @example toScreen({x: 0, y: 0}) // {x: panX, y: panY} */
  const toScreen = point => fontToScreen(view, point);
  /** Pure function. Font point under a screen point of the current view. @example toFont({x: panX, y: panY}) // {x: 0, y: 0} */
  const toFont = point => screenToFont(view, point);
  const glyph = $derived(editor.glyph);

  // ---- derived drawing data -----------------------------------------------------------------------------------------

  const outlinePath = $derived(P.commandsToSvg(P.contoursToCommands(editor.contours, false)));
  const matrix = $derived(`matrix(${view.zoom} 0 0 ${-view.zoom} ${view.panX} ${view.panY})`);
  const box = $derived(P.boundsOf(editor.contours));
  const hasOutline = $derived(Boolean(box));
  const bearings = $derived(box ? {lsb: Math.round(box.xMin), rsb: Math.round(editor.advance - box.xMax)} : null);
  const worldBounds = $derived({x: -meta.unitsPerEm * FIT_PADDING_EM, y: -meta.ascender, w: editor.advance + 2 * meta.unitsPerEm * FIT_PADDING_EM, h: meta.ascender - meta.descender});

  /** Pure function. Whole-pixel line position that draws one crisp pixel line. */
  const crisp = value => Math.round(value) + 0.5;

  const hGuides = $derived([
    {id: "ascender", y: meta.ascender, label: "ascender", strong: false}, {id: "cap", y: meta.capHeight, label: "cap height", strong: false},
    {id: "x", y: meta.xHeight, label: "x-height", strong: false}, {id: "baseline", y: 0, label: "baseline", strong: true},
    {id: "descender", y: meta.descender, label: "descender", strong: false},
  ].map(guide => ({...guide, sy: crisp(toScreen({x: 0, y: guide.y}).y)})));
  const originX = $derived(crisp(toScreen({x: 0, y: 0}).x));
  const advanceX = $derived(crisp(toScreen({x: editor.advance, y: 0}).x));
  const gripY = $derived(Math.min(toScreen({x: 0, y: meta.descender}).y, size.height - GRIP_EDGE_PX));
  const lsbX = $derived(box ? crisp(toScreen({x: box.xMin, y: 0}).x) : null);

  const gridLines = $derived.by(() => {
    const step = editor.grid;
    if (!step || step * view.zoom < MIN_GRID_PX || !size.width) return {xs: [], ys: []};
    const left = toFont({x: 0, y: 0}), right = toFont({x: size.width, y: size.height});
    const xs = [], ys = [];
    for (let x = Math.ceil(left.x / step) * step; x <= right.x; x += step) xs.push(crisp(toScreen({x, y: 0}).x));
    for (let y = Math.ceil(right.y / step) * step; y <= left.y; y += step) ys.push(crisp(toScreen({x: 0, y}).y));
    return {xs, ys};
  });

  /** Pure function. The control points to show: all of them, or only those of selected points. Keys "contour:point". */
  const visibleControls = $derived.by(() => {
    if (editor.showHandles) return null;
    const shown = P.effectiveSelection(editor.shownContours, editor.selection);
    return shown ?? new Set();
  });
  /** Pure function. Is the control point `pi` of contour `ci` drawn? (All are, or only those beside selected points.) */
  const controlShown = (ci, pi) => visibleControls === null || visibleControls.has(P.nodeKey(ci, pi));

  const nodes = $derived(editor.shownContours.flatMap((contour, ci) => contour.pts.map((point, pi) => {
    const screen = toScreen(point), key = P.nodeKey(ci, pi);
    return {key, ci, pi, x: screen.x, y: screen.y, on: point.t === P.ON, smooth: Boolean(point.smooth), selected: editor.selection.has(key), shown: point.t === P.ON || controlShown(ci, pi), pen: ci >= editor.contours.length};
  })));
  const handleLines = $derived(editor.shownContours.flatMap((contour, ci) => P.segmentsOf(contour).flatMap(segment => {
    const pts = P.segmentPoints(contour, segment);
    if (pts.length === 2) return [];
    const pairs = pts.length === 3 ? [[0, 1], [1, 2]] : [[0, 1], [2, 3]];
    return pairs.map(([a, b]) => ({key: `${ci}:${segment.start}:${a}`, a: toScreen(pts[a]), b: toScreen(pts[b]), shown: controlShown(ci, segment.offs[(pts.length === 3 ? 0 : a === 0 ? 0 : 1)])}));
  })).filter(line => line.shown));

  const arrows = $derived(editor.contours.map((contour, ci) => {
    const first = P.segmentsOf(contour)[0];
    if (!first) return null;
    const points = P.segmentPoints(contour, first), mid = P.evalCurve(points, 0.5);
    const ahead = P.evalCurve(points, 0.52), behind = P.evalCurve(points, 0.48);
    const a = toScreen(behind), b = toScreen(ahead), centre = toScreen(mid);
    return {key: ci, x: centre.x, y: centre.y, angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI};
  }).filter(Boolean));

  const penPreview = $derived.by(() => {
    if (!editor.pen || !cursor) return "";
    const last = editor.pen.pts.at(-1), from = toScreen(last), to = toScreen(cursor), out = editor.pen.out ? toScreen(editor.pen.out) : null;
    if (!out) return `M${from.x} ${from.y}L${to.x} ${to.y}`;
    return editor.penMode === "quad" ? `M${from.x} ${from.y}Q${out.x} ${out.y} ${to.x} ${to.y}` : `M${from.x} ${from.y}C${out.x} ${out.y} ${to.x} ${to.y} ${to.x} ${to.y}`;
  });
  const penPath = $derived(editor.pen && editor.pen.pts.length > 1 ? P.commandsToSvg(P.contoursToCommands([{closed: false, pts: editor.pen.pts}], false)) : "");  // the segments placed so far
  const closeHint = $derived(editor.pen && editor.pen.pts.length > 1 && hover && hover.ci === editor.contours.length && hover.pi === 0);

  // ---- viewport -----------------------------------------------------------------------------------------------------

  /** Command. Zooms to show the whole em box of the glyph. */
  function fit() { if (size.width && size.height) panzoom?.setViewport(fitViewport(size, glyphFitRect(meta, box, editor.advance))); }
  /** Command. Zooms by `factor` about the centre of the canvas. */
  function zoomBy(factor) { panzoom?.setViewport(zoomAbout(view, size.width / 2, size.height / 2, factor)); }

  // a fit is asked for by bumping editor.fitRequest (new glyph, the F key); it waits here until the canvas has a size
  $effect(() => {
    const request = editor.fitRequest;
    if (request === fitDone || !size.width || !size.height || !panzoom || !untrack(() => editor.glyph)) return;
    fitDone = request;
    untrack(fit);
  });
  $effect(() => { if (stage) minimapSize = tokenPx("--editor-minimap-size"); });

  // ---- pointer gestures ---------------------------------------------------------------------------------------------

  /** Query. Pointer position in screen px relative to the canvas. */
  function localPoint(event) { const rect = stage.getBoundingClientRect(); return {x: event.clientX - rect.left, y: event.clientY - rect.top}; }

  /** Query. Snap targets from the guides, the origin and advance lines, and the on-curve points not being moved. */
  function snapTargets(exclude = new Set()) {
    const xs = [0, editor.advance], ys = [0, meta.xHeight, meta.capHeight, meta.ascender, meta.descender];
    editor.contours.forEach((contour, ci) => contour.pts.forEach((point, pi) => { if (point.t === P.ON && !exclude.has(P.nodeKey(ci, pi))) { xs.push(point.x); ys.push(point.y); } }));
    return {xs, ys};
  }

  /** Query. A font-space position rounded to whole units, on the grid, and snapped to targets within SNAP_PX when snapping is on. */
  function snapped(point, exclude) {
    let {x, y} = point;
    if (editor.grid > 0) { x = Math.round(x / editor.grid) * editor.grid; y = Math.round(y / editor.grid) * editor.grid; }
    if (editor.snap) {
      const tolerance = SNAP_PX / view.zoom, targets = snapTargets(exclude);
      x = P.snapValue(x, targets.xs, tolerance); y = P.snapValue(y, targets.ys, tolerance);
    }
    return {x: Math.round(x), y: Math.round(y)};
  }

  /** Query. Which grip (lsb or advance) is under a screen point, or null. */
  function gripAt(point) {
    if (!hasOutline) return editor.glyph ? (Math.hypot(point.x - advanceX, point.y - gripY) <= GRIP_HIT_PX ? "advance" : null) : null;
    for (const [name, x] of [["advance", advanceX], ["lsb", lsbX]]) if (Math.abs(point.x - x) <= GRIP_HIT_PX && Math.abs(point.y - gripY) <= GRIP_HIT_PX) return name;
    return null;
  }

  /** Query. The point under a screen position: controls only where they are shown. */
  function pointAt(screen) {
    const found = P.hitNode(editor.shownContours, screen, toScreen, HIT_RADIUS_PX, true);
    if (!found) return null;
    const point = editor.shownContours[found.ci].pts[found.pi];
    return point.t === P.ON || controlShown(found.ci, found.pi) ? found : null;
  }

  /** Command. Pointer down on the canvas: starts the gesture of the current tool (pan, grip drag, pen point, add or delete point, node drag, marquee). */
  function onDown(event) {
    if (!editor.glyph) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();  // a field being edited commits, and the canvas gets the keys
    if (event.pointerType === "touch") { touches.add(event.pointerId); if (touches.size > 1) { gesture = null; return; } }
    stage.setPointerCapture(event.pointerId);
    const screen = localPoint(event), font = toFont(screen);
    const wantsPan = event.button === 1 || editor.tool === "hand" || spaceHeld;
    if (wantsPan && (event.button === 0 || event.button === 1)) { gesture = {type: "pan", start: screen, view: {...view}}; panning = true; event.preventDefault(); return; }
    if (event.button !== 0) return;
    const grip = gripAt(screen);
    if (grip && (editor.tool === "select" || editor.tool === "move")) { gesture = {type: grip, startX: font.x, base: editor.contours, advance: editor.glyph.advance}; return; }
    const tool = editor.tool;
    if (tool === "pen") return penDown(screen, font);
    if (tool === "add") {
      const hit = P.hitSegment(editor.contours, screen, toScreen, SEGMENT_HIT_PX);
      if (hit) editor.insertPoint(hit.ci, hit.start, hit.t);
      return;
    }
    if (tool === "delete" || tool === "convert") {
      const hit = pointAt(screen);
      if (!hit) return;
      editor.select([P.nodeKey(hit.ci, hit.pi)]);
      if (tool === "delete") editor.deleteSelection(); else editor.toggleSmooth();
      return;
    }
    if (tool === "move") { gesture = {type: "moveall", start: font, base: editor.contours, advance: editor.glyph.advance, moved: false}; return; }
    selectDown(event, screen, font);
  }

  /** Command. Select tool: press on a point (select, start dragging), a segment (double click inserts), or empty space (marquee). */
  function selectDown(event, screen, font) {
    const hit = pointAt(screen);
    if (hit) {
      const key = P.nodeKey(hit.ci, hit.pi);
      if (event.detail === 2 && editor.shownContours[hit.ci].pts[hit.pi].t === P.ON) { editor.select([key]); editor.toggleSmooth(); gesture = null; return; }
      let toggledOff = false;
      if (event.shiftKey) {
        const next = new Set(editor.selection);
        if (next.has(key)) { next.delete(key); toggledOff = true; } else next.add(key);
        editor.select(next);
      } else if (!editor.selection.has(key)) editor.select([key]);
      if (!toggledOff) gesture = {type: "drag", start: font, base: editor.contours, advance: editor.glyph.advance, anchor: editor.contours[hit.ci].pts[hit.pi], moved: false, selection: new Set(editor.selection), keyUnder: key, shift: event.shiftKey};
      return;
    }
    const segment = event.detail === 2 ? P.hitSegment(editor.contours, screen, toScreen, SEGMENT_HIT_PX) : null;
    if (segment) { editor.insertPoint(segment.ci, segment.start, segment.t); gesture = null; return; }
    gesture = {type: "marquee", start: screen, shift: event.shiftKey, previous: new Set(editor.selection)};
    if (!event.shiftKey) editor.clearSelection();
  }

  /** Command. Pen tool: a press places a point (a drag pulls out its handle); a press on the first point closes the contour. */
  function penDown(screen, font) {
    const pen = editor.pen;
    if (pen && pen.pts.length > 1 && hover && hover.ci === editor.contours.length && hover.pi === 0) { editor.finishPen(true); gesture = null; return; }
    const point = snapped(font);
    gesture = {type: "pen", base: pen, point, startScreen: screen};
    editor.penPress(point, null);
  }

  /** Command. Pointer move: updates the hover state and the gesture in progress; a drag writes `editor.live`. */
  function onMove(event) {
    const screen = localPoint(event), font = toFont(screen);
    cursor = {x: Math.round(font.x / CURSOR_PRECISION) * CURSOR_PRECISION, y: Math.round(font.y / CURSOR_PRECISION) * CURSOR_PRECISION};
    if (!gesture) {
      hover = pointAt(screen); hoverGrip = gripAt(screen);
      return;
    }
    if (gesture.type === "pan") { panzoom.setViewport({zoom: view.zoom, panX: gesture.view.panX + screen.x - gesture.start.x, panY: gesture.view.panY + screen.y - gesture.start.y}); return; }
    if (gesture.type === "marquee") { marquee = {x1: gesture.start.x, y1: gesture.start.y, x2: screen.x, y2: screen.y}; return; }
    if (gesture.type === "pen") {
      const moved = Math.hypot(screen.x - gesture.startScreen.x, screen.y - gesture.startScreen.y) > PEN_DRAG_THRESHOLD_PX;
      if (moved) editor.penDrag(gesture.base, gesture.point, {x: Math.round(font.x), y: Math.round(font.y)});
      return;
    }
    if (gesture.type === "lsb" || gesture.type === "advance") {
      const dx = Math.round(font.x - gesture.startX);
      editor.live = gesture.type === "lsb" ? {contours: P.translateContours(gesture.base, dx, 0), advance: Math.max(0, gesture.advance + dx)} : {contours: gesture.base, advance: Math.max(0, gesture.advance + dx)};
      return;
    }
    if (gesture.type === "moveall") {
      const dx = Math.round(font.x - gesture.start.x), dy = Math.round(font.y - gesture.start.y);
      gesture.moved = gesture.moved || dx !== 0 || dy !== 0;
      editor.live = {contours: P.translateContours(gesture.base, dx, dy), advance: gesture.advance};
      return;
    }
    if (gesture.type === "drag") {
      let dx = font.x - gesture.start.x, dy = font.y - gesture.start.y;
      if (event.shiftKey && !gesture.shift) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }  // Shift while dragging holds the axis
      const target = snapped({x: gesture.anchor.x + dx, y: gesture.anchor.y + dy}, gesture.selection);
      dx = target.x - gesture.anchor.x; dy = target.y - gesture.anchor.y;
      if (!gesture.moved && !dx && !dy) return;
      gesture.moved = true;
      editor.live = {contours: P.moveSelected(gesture.base, gesture.selection, dx, dy), advance: gesture.advance};
    }
  }

  /** Command. Pointer up: ends the gesture; a finished drag is committed as one undo step. */
  function onUp(event) {
    touches.delete(event.pointerId);
    if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
    const done = gesture;
    gesture = null; panning = false;
    if (!done) return;
    if (done.type === "marquee") {
      const screen = localPoint(event), rect = {x1: Math.min(done.start.x, screen.x), x2: Math.max(done.start.x, screen.x), y1: Math.min(done.start.y, screen.y), y2: Math.max(done.start.y, screen.y)};
      marquee = null;
      const inside = new Set(nodes.filter(node => node.shown && node.x >= rect.x1 && node.x <= rect.x2 && node.y >= rect.y1 && node.y <= rect.y2 && !node.pen).map(node => node.key));
      editor.select(done.shift ? new Set([...done.previous, ...inside]) : inside);
    } else if (done.type === "lsb") editor.commitLive("Set left side bearing");
    else if (done.type === "advance") editor.commitLive("Set advance width");
    else if (done.type === "moveall") editor.commitLive("Move glyph");
    else if (done.type === "drag") {
      if (done.moved) editor.commitLive(done.selection.size > 1 ? "Move points" : "Move point");
      else if (!done.shift && done.selection.size > 1) editor.select([done.keyUnder]);  // a click on one of many selected points selects just it
    }
  }

  /** Command. The browser cancelled the pointer (for example a touch turned into a scroll): drops the gesture and any live drag. */
  function onCancel(event) { touches.delete(event.pointerId); gesture = null; panning = false; marquee = null; editor.live = null; }
  /** Command. The pointer left the canvas: clears the readout and hover state unless a gesture holds the pointer. */
  function onLeave() { if (!gesture) { cursor = null; hover = null; hoverGrip = null; } }

  // ---- keys that belong to the canvas ---------------------------------------------------------------------------------

  /** Command. Space held turns any tool into the hand. Ignored while typing in a field. */
  function onKey(event) {
    if (event.code !== "Space" || !active || event.target.closest?.("input, textarea, select, [contenteditable]")) return;
    spaceHeld = event.type === "keydown";
    event.preventDefault();
  }

  const cursorClass = $derived(panning ? "grabbing" : spaceHeld || editor.tool === "hand" ? "grab" : hoverGrip ? "resize" : editor.tool === "pen" ? "pen" : editor.tool === "move" ? "move" : hover ? "point" : "");

  const TOOLS = [
    {id: "select", icon: "mdi:cursor-default-outline", name: "Select and node tool (V)"}, {id: "pen", icon: "mdi:pen", name: "Pen (P)"},
    {id: "add", icon: "mdi:vector-point-plus", name: "Add point (A)"}, {id: "delete", icon: "mdi:vector-point-minus", name: "Delete point (D)"},
    {id: "convert", icon: "mdi:vector-radius", name: "Smooth or corner (C)"}, {id: "move", icon: "mdi:cursor-move", name: "Move glyph (M)"},
    {id: "hand", icon: "mdi:hand-back-left-outline", name: "Hand (H or Space)"},
  ];

  const selectionLabel = $derived(editor.selection.size ? `${editor.selection.size} selected` : `${editor.contours.length} contour${editor.contours.length === 1 ? "" : "s"}`);
  const gridLabel = $derived(editor.grid ? `Grid ${editor.grid}` : "Grid off");
</script>

<svelte:window onkeydown={onKey} onkeyup={onKey} />

<div class="canvas-pane">
  <div class="theme-toolbar" aria-label="Drawing tools">
    {#each TOOLS as tool}
      <button class="icon-button theme-control" class:active={editor.tool === tool.id} type="button" title={tool.name} aria-label={tool.name} aria-pressed={editor.tool === tool.id} onclick={() => editor.setTool(tool.id)}><iconify-icon icon={tool.icon}></iconify-icon></button>
    {/each}
    <span class="bar-label joined-control" use:squares={{min: 2}}>Curve</span>
    <button class="theme-control" class:active={editor.penMode === "quad"} type="button" title="New segments are quadratic (Q)" aria-pressed={editor.penMode === "quad"} use:squares={{min: 2}} onclick={() => editor.penMode = "quad"}>Quad</button>
    <button class="theme-control" class:active={editor.penMode === "cubic"} type="button" title="New segments are cubic (Q)" aria-pressed={editor.penMode === "cubic"} use:squares={{min: 2}} onclick={() => editor.penMode = "cubic"}>Cubic</button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" class:active={editor.snap} type="button" title="Snap to guides and points" aria-label="Snap" aria-pressed={editor.snap} onclick={() => editor.snap = !editor.snap}><iconify-icon icon="mdi:magnet"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={editor.showHandles} type="button" title="Show all handles" aria-label="Show all handles" aria-pressed={editor.showHandles} onclick={() => editor.showHandles = !editor.showHandles}><iconify-icon icon="mdi:eye-outline"></iconify-icon></button>
  </div>

  <div class="stage {cursorClass}" bind:this={stage} bind:clientWidth={size.width} bind:clientHeight={size.height}
    onpointerdown={onDown} onpointermove={onMove} onpointerup={onUp} onpointercancel={onCancel} onpointerleave={onLeave} role="presentation">
    <PanZoom wheelZooms active={Boolean(editor.glyph)} bind:api={panzoom} onviewport={vp => { view = vp; }} minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM}>
      {#snippet children()}
        <svg class="drawing" width={size.width} height={size.height} role="img" aria-label="Glyph {glyph?.name ?? ''}">
          <g class="grid-lines">
            {#each gridLines.xs as x (x)}<line x1={x} x2={x} y1="0" y2={size.height} />{/each}
            {#each gridLines.ys as y (y)}<line x1="0" x2={size.width} y1={y} y2={y} />{/each}
          </g>
          <g class="guides">
            {#each hGuides as guide (guide.id)}
              <line class:strong={guide.strong} x1="0" x2={size.width} y1={guide.sy} y2={guide.sy} />
              <text x={GUIDE_LABEL_GAP_PX} y={guide.sy - GUIDE_LABEL_GAP_PX}>{guide.label} {guide.y}</text>
            {/each}
            <line class="strong" x1={originX} x2={originX} y1="0" y2={size.height} />
            <line class="strong" x1={advanceX} x2={advanceX} y1="0" y2={size.height} />
            {#if lsbX !== null}<line class="bearing" x1={lsbX} x2={lsbX} y1="0" y2={size.height} />{/if}
          </g>
          <g transform={matrix}><path class="fill" d={outlinePath} fill-rule="nonzero" /></g>
          <g transform={matrix}><path class="line" d={outlinePath} vector-effect="non-scaling-stroke" /></g>
          {#if bearings}
            <text class="bearing-label" x={lsbX} y={gripY - GRIP_HIT_PX} text-anchor="end">{bearings.lsb}</text>
            <text class="bearing-label" x={advanceX} y={gripY - GRIP_HIT_PX} text-anchor="start">{bearings.rsb}</text>
          {/if}
          {#each arrows as arrow (arrow.key)}<path class="arrow" transform="translate({arrow.x} {arrow.y}) rotate({arrow.angle})" d="M0 0L-1 -0.6L-1 0.6Z" />{/each}
          {#each handleLines as line (line.key)}<line class="handle-line" x1={line.a.x} y1={line.a.y} x2={line.b.x} y2={line.b.y} />{/each}
          {#if penPath}<g transform={matrix}><path class="pen-preview" d={penPath} vector-effect="non-scaling-stroke" /></g>{/if}
          {#if penPreview}<path class="pen-preview" d={penPreview} />{/if}
          {#each nodes as node (node.key + (node.pen ? "p" : ""))}
            {#if node.shown}
              {#if node.on}
                <rect class="node" class:smooth={node.smooth} class:selected={node.selected} class:hovered={hover && hover.ci === node.ci && hover.pi === node.pi} class:close-hint={closeHint && node.pen && node.pi === 0}
                  transform="translate({node.x} {node.y})" x="0" y="0" />
              {:else}
                <circle class="control" class:selected={node.selected} class:hovered={hover && hover.ci === node.ci && hover.pi === node.pi} cx={node.x} cy={node.y} />
              {/if}
            {/if}
          {/each}
          {#if marquee}<rect class="marquee" x={Math.min(marquee.x1, marquee.x2)} y={Math.min(marquee.y1, marquee.y2)} width={Math.abs(marquee.x2 - marquee.x1)} height={Math.abs(marquee.y2 - marquee.y1)} />{/if}
          {#if editor.glyph}
            <rect class="grip" class:hot={hoverGrip === "advance" || gesture?.type === "advance"} transform="translate({advanceX} {gripY})" x="0" y="0" />
            {#if lsbX !== null}<rect class="grip" class:hot={hoverGrip === "lsb" || gesture?.type === "lsb"} transform="translate({lsbX} {gripY})" x="0" y="0" />{/if}
          {/if}
        </svg>
      {/snippet}
    </PanZoom>
    {#if editor.glyph && minimapSize}
      <div class="minimap" aria-hidden="true">
        <MiniMap viewport={view} containerWidth={size.width} containerHeight={size.height} {worldBounds} maxSize={minimapSize}>
          {#snippet children()}<g transform="scale(1 -1)"><path class="mini-glyph" d={outlinePath} /></g>{/snippet}
        </MiniMap>
      </div>
    {/if}
  </div>

  <div class="theme-toolbar" aria-label="Canvas status">
    <button class="icon-button theme-control" type="button" title="Zoom to fit (F)" aria-label="Zoom to fit" onclick={fit}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" title="Zoom out" aria-label="Zoom out" onclick={() => zoomBy(1 / ZOOM_STEP)}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" title="Zoom in" aria-label="Zoom in" onclick={() => zoomBy(ZOOM_STEP)}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
    <span class="bar-readout sq-2 joined-control" aria-label="Zoom">{Math.round(view.zoom * 100)}%</span>
    <span class="bar-readout sq-4 joined-control" aria-label="Pointer position">{cursor ? `x ${cursor.x}  y ${cursor.y}` : "x –  y –"}</span>
    <span class="bar-readout sq-3 joined-control" aria-label="Selection">{selectionLabel}</span>
    <div class="bar-fill"></div>
    <div class="bar-slot sq-3 bar-dropdown">
      <Dropdown items={GRID_STEPS.map(step => ({value: step, label: step ? `Grid ${step}` : "Grid off"}))} value={editor.grid} ariaLabel="Grid" onchange={step => editor.grid = step}>
        {#snippet trigger()}<span class="dropdown-value">{gridLabel}</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
      </Dropdown>
    </div>
  </div>
</div>

<style>
  .canvas-pane { display: flex; flex-direction: column; height: var(--full); min-width: var(--zero); }
  .stage { flex: 1; min-height: var(--zero); position: relative; background: var(--canvas); margin: calc(-1 * var(--line-width)) var(--zero); overflow: hidden; user-select: none; touch-action: none; }
  .stage :global(.panzoom-container) { position: absolute; inset: var(--zero); }
  .stage.pen { cursor: crosshair; }
  .stage.point { cursor: pointer; }
  .stage.grab { cursor: grab; }
  .stage.grabbing { cursor: grabbing; }
  .stage.resize { cursor: ew-resize; }
  .stage.move { cursor: move; }
  .drawing { display: block; position: absolute; inset: var(--zero); }
  .grid-lines line { stroke: var(--editor-grid-line); stroke-width: var(--line-width); }
  .guides line { stroke: var(--editor-guide); stroke-width: var(--line-width); }
  .guides line.strong { stroke: var(--editor-guide-strong); }
  .guides line.bearing { stroke: var(--editor-bearing-line); }
  .guides text, .bearing-label { fill: var(--editor-guide-label); font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: normal; }
  .bearing-label { fill: var(--editor-bearing); }
  .fill { fill: var(--editor-glyph-fill); }
  .line { fill: none; stroke: var(--editor-glyph-line); stroke-width: var(--line-width); }
  .arrow { fill: var(--editor-handle-line); stroke: none; scale: var(--editor-arrow-scale); }
  .handle-line { stroke: var(--editor-handle-line); stroke-width: var(--line-width); }
  .pen-preview { fill: none; stroke: var(--editor-pen-line); stroke-width: var(--line-width); }
  .node { width: var(--editor-node-size); height: var(--editor-node-size); x: calc(var(--editor-node-size) / -2); y: calc(var(--editor-node-size) / -2); fill: var(--editor-node-fill); stroke: var(--editor-node-line); stroke-width: var(--line-width); }
  .node.smooth { fill: var(--editor-node-line); }
  .node.hovered, .control.hovered { stroke: var(--editor-selected); }
  .node.selected, .control.selected { fill: var(--editor-selected); stroke: var(--editor-selected); }
  .node.close-hint { stroke: var(--editor-pen-line); stroke-width: calc(2 * var(--line-width)); }
  .control { r: var(--editor-control-radius); fill: var(--editor-node-fill); stroke: var(--editor-handle-line); stroke-width: var(--line-width); }
  .marquee { fill: var(--editor-marquee-fill); stroke: var(--editor-selected); stroke-width: var(--line-width); }
  .grip { width: var(--editor-grip-width); height: var(--editor-grip-height); x: calc(var(--editor-grip-width) / -2); y: calc(var(--editor-grip-height) / -2); fill: var(--editor-node-fill); stroke: var(--editor-bearing); stroke-width: var(--line-width); }
  .grip.hot { fill: var(--editor-bearing); }
  .minimap { position: absolute; right: var(--space-medium); bottom: var(--space-medium); pointer-events: none; --minimap-viewport-fill: color-mix(in srgb, var(--accent) var(--editor-minimap-tint), transparent); }
  .mini-glyph { fill: var(--editor-glyph-fill); }
  .dropdown-value { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
</style>
