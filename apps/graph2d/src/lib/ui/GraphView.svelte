<!--
  GraphView — the graph paper: pans and zooms (SvelteLib PanZoom: wheel, trackpad pinch, touch pinch, drag), draws
  every plot on one canvas, traces curves, shows points of interest on click, and drags draggable points.
-->
<script>
  import {onMount, untrack} from "svelte";
  import PanZoom from "./PanZoom.svelte";
  import {viewBounds, viewForBounds, screenToWorld, formatCoordinate} from "../view/viewport.js";
  import {gridScene, gridSteps} from "../render/grid.js";
  import {plotScene, toScreen} from "../render/plots.js";
  import {drawScene, sceneToSvg} from "../render/draw.js";
  import {GeometryCache} from "../render/geometry.js";
  import {graphColors} from "../render/theme.js";
  import {findPointsOfInterest, findIntersections} from "../plot/index.js";
  import {inkForMode} from "../state/palette.js";

  const SETTLE_MS = 200;  // idle time after the last coarse frame before geometry is refined
  const FRAME_BUDGET_MS = 24;  // geometry work per frame; past it, stale geometry shows and the rest finishes next frame
  const HIT_CURVE_PX = 8;  // a press this close to a curve traces it instead of panning
  const HIT_POINT_PX = 6;  // extra reach around a draggable point's marker
  const HIT_POI_PX = 9;
  const POI_RADIUS = 4.5;
  const POI_IDLE_MS = 120;  // points of interest are found once the view has rested this long (not during a pan)
  const SNAP_PX = 7;  // a dragged point snaps to a grid line within this distance
  const ZOOM_STEP = 2;  // the zoom buttons halve or double the scale
  const TRACE_RADIUS = 6;
  const LABEL_SIZE = 13;
  const LABEL_GAP = 12;  // px between a marked point and its coordinate label
  const EXPORT_SCALE = 2;  // PNG export at twice CSS resolution: crisp on high-density screens and in print

  let {analysis, items, settings, selectedId, themeKey, live = false, onselect, ondragpoint, ondragend, onpointer} = $props();

  let host;
  let canvas = $state();
  let panzoom;
  let width = $state(0), height = $state(0);
  let view = $state({zoom: 50, panX: 0, panY: 0, aspect: 1});
  let colors = $state(null);
  let pois = $state([]);  // points of interest of the selected item: [{x, y, kind}]
  let pinned = $state([]);  // POIs whose coordinate labels the user opened
  let trace = $state(null);  // {x, y, color} while tracing a curve
  let drag = null;  // {spec, index} while dragging a point
  let cursor = $state("default");
  const cache = new GeometryCache();
  let frame = 0, poiTimer = 0, settleTimer = 0, lastScene = [];

  const itemsById = $derived(new Map(items.map(item => [item.id, item])));
  const specs = $derived(analysis?.plots ?? []);

  onMount(() => {
    const observer = new ResizeObserver(() => {
      const box = host.getBoundingClientRect();
      const first = !width;
      width = box.width; height = box.height;
      if (first) fitBounds(settings.viewport ?? {xmin: -10, xmax: 10, ymin: -7, ymax: 7}, false);
      requestDraw();
    });
    observer.observe(host);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); clearTimeout(poiTimer); clearTimeout(settleTimer); };
  });

  $effect(() => { themeKey; colors = graphColors(); requestDraw(); });  // re-read the paper colours on a theme change
  $effect(() => { specs; live; settings.grid; settings.minorGrid; settings.axes; settings.axisNumbers; settings.piTicksX; settings.xLabel; settings.yLabel; selectedId; items; requestDraw(); schedulePois(); });

  /** Command. Applies a new pan/zoom from PanZoom and redraws. */
  function onviewport(next) {
    view = {...view, ...next};
    requestDraw();
    schedulePois();
  }

  /** Command. Schedules one redraw on the next animation frame. */
  export function requestDraw() {
    if (frame) return;
    frame = requestAnimationFrame(draw);
  }

  /** Query. The world bounds now on screen. */
  export function getBounds() {
    return viewBounds(view, width, height);
  }

  /**
   * Command. Shows the given world bounds (animated unless `animate` is false). The aspect follows settings.lockAspect.
   *
   * @param {{xmin: number, xmax: number, ymin: number, ymax: number}} bounds
   * @param {boolean} animate
   */
  export function fitBounds(bounds, animate = true) {
    if (!width || !panzoom) return;
    const next = viewForBounds(bounds, width, height, settings.lockAspect !== false);
    view = {...view, aspect: next.aspect};
    const actions = panzoom.getActions();
    const target = {zoom: next.zoom, panX: next.panX, panY: next.panY};
    if (animate) actions.animateViewport(target); else actions.setViewport(target);
  }

  /** Command. Zooms about the centre by ZOOM_STEP (in) or its inverse (out). */
  export function zoomBy(direction) {
    panzoom.getActions().zoomTo(view.zoom * ZOOM_STEP ** direction);
  }

  /** Command. Squares the graph paper (aspect 1) keeping the centre and the x scale. */
  export function squareAspect() {
    const b = getBounds();
    const cy = (b.ymin + b.ymax) / 2;
    view = {...view, aspect: 1};
    panzoom.getActions().setViewport({zoom: view.zoom, panX: view.panX, panY: height / 2 + cy * view.zoom});
  }

  /** Command. Paints one frame: grid, plots (with budgeted geometry), points of interest, trace. */
  function draw() {
    frame = 0;
    if (!canvas || !width || !colors) return;
    const dpr = devicePixelRatio || 1;
    const pixelWidth = Math.round(width * dpr), pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) { canvas.width = pixelWidth; canvas.height = pixelHeight; }
    const {scene, complete} = buildScene();
    lastScene = scene;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(ctx, scene);
    cache.sweep();
    if (!complete) requestDraw();
    else if (!live && cache.hasCoarse()) settleTimer = setTimeout(requestDraw, SETTLE_MS);  // refine after a slider drag stops
  }

  /**
   * Command (fills the geometry cache within the frame budget). The whole scene for the current view.
   *
   * @returns {{scene: object[], complete: boolean}}
   */
  function buildScene() {
    const b = getBounds();
    const geoms = new Map();
    let spent = 0, complete = true;
    for (const spec of [...specs].sort((a, c) => cache.costOf(a) - cache.costOf(c))) {  // cheap first: dear specs cannot starve them
      const {geom, fresh, ms} = cache.get(spec, b, spent < FRAME_BUDGET_MS, live);
      spent += ms;
      if (!fresh) complete = false;
      if (geom) geoms.set(spec.key, geom);
    }
    const formatPoint = (x, y) => `(${formatCoordinate(x, view.zoom)}, ${formatCoordinate(y, view.zoom * view.aspect)})`;
    const scene = [
      ...gridScene(view, width, height, settings, colors),
      ...plotScene(specs, geoms, itemsById, view, {dark: colors.dark, colors, selectedId, formatPoint}),
      ...poiScene(formatPoint),
    ];
    return {scene, complete};
  }

  /**
   * Query. Draw operations for points of interest, pinned labels and the trace point.
   *
   * @param {(x: number, y: number) => string} formatPoint
   * @returns {object[]}
   */
  function poiScene(formatPoint) {
    const ops = [];
    const label = (x, y, text, color) => ops.push({op: "text", x: x + LABEL_GAP, y: y - LABEL_GAP, text, sup: null, font: colors.font, size: LABEL_SIZE, color, halo: colors.paper, align: "left", baseline: "bottom"});
    for (const poi of pois) {
      const s = toScreen([new Float64Array([poi.x, poi.y])], view)[0];
      ops.push({op: "circle", x: s[0], y: s[1], r: POI_RADIUS, fill: colors.poi, stroke: colors.paper, width: 1});
    }
    for (const poi of pinned) {
      const s = toScreen([new Float64Array([poi.x, poi.y])], view)[0];
      ops.push({op: "circle", x: s[0], y: s[1], r: POI_RADIUS + 1, fill: colors.text, stroke: colors.paper, width: 1});
      label(s[0], s[1], (poi.kind === "intersection" || poi.kind === "point" ? "" : kindName(poi.kind) + " ") + formatPoint(poi.x, poi.y), colors.text);
    }
    if (trace) {
      const s = toScreen([new Float64Array([trace.x, trace.y])], view)[0];
      ops.push({op: "circle", x: s[0], y: s[1], r: TRACE_RADIUS, fill: trace.color, stroke: colors.paper, width: 2});
      label(s[0], s[1], formatPoint(trace.x, trace.y), trace.color);
    }
    return ops;
  }

  /**
   * Pure function. Short name of a point-of-interest kind for its label.
   *
   * @param {string} kind
   * @returns {string}
   * @example kindName('max') // 'max'
   */
  function kindName(kind) {
    return {root: "root", max: "max", min: "min", yintercept: "y-int", xintercept: "x-int"}[kind] ?? "";
  }

  /** Command. Recomputes points of interest once the view rests. */
  function schedulePois() {
    clearTimeout(poiTimer);
    poiTimer = setTimeout(computePois, POI_IDLE_MS);
  }

  /** Command. Finds roots, extrema, intercepts and intersections for the selected item's curves. */
  function computePois() {
    const selected = untrack(() => specs.filter(spec => spec.itemId === selectedId && spec.type !== "points" && spec.type !== "polygon"));
    if (!selected.length || !width) { pois = []; requestDraw(); return; }
    const b = getBounds();
    const geomOf = spec => cache.get(spec, b, true).geom;
    const found = [];
    for (const spec of selected) {
      found.push(...findPointsOfInterest(spec, b));
      for (const other of specs) {
        if (other.itemId === selectedId || other.type === "points" || other.type === "polygon") continue;
        found.push(...findIntersections(spec, other, b, geomOf(spec), geomOf(other)));
      }
    }
    pois = found.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
    pinned = pinned.filter(p => pois.some(q => q.x === p.x && q.y === p.y) || p.kind === "point");
    requestDraw();
  }

  /**
   * Query. Pointer position in canvas CSS pixels.
   *
   * @param {PointerEvent} event
   * @returns {{x: number, y: number}}
   */
  function local(event) {
    const box = canvas.getBoundingClientRect();
    return {x: event.clientX - box.left, y: event.clientY - box.top};
  }

  /**
   * Query. The draggable point under a screen position: {spec, index} or null. Later items win (they paint on top).
   *
   * @param {{x: number, y: number}} p
   * @returns {{spec: object, index: number}|null}
   */
  function hitPoint(p) {
    for (let s = specs.length - 1; s >= 0; s--) {
      const spec = specs[s];
      if (spec.type !== "points" || !spec.drag) continue;
      const size = (itemsById.get(spec.itemId)?.pointSize ?? 9) / 2 + HIT_POINT_PX;
      for (let i = spec.points.length - 1; i >= 0; i--) {
        const [x, y] = spec.points[i];
        const sx = view.panX + x * view.zoom, sy = view.panY - y * view.zoom * view.aspect;
        if (Math.hypot(sx - p.x, sy - p.y) <= size) return {spec, index: i};
      }
    }
    return null;
  }

  /**
   * Query. The point of interest under a screen position, or null.
   *
   * @param {{x: number, y: number}} p
   * @returns {object|null}
   */
  function hitPoi(p) {
    return pois.find(poi => Math.hypot(view.panX + poi.x * view.zoom - p.x, view.panY - poi.y * view.zoom * view.aspect - p.y) <= HIT_POI_PX) ?? null;
  }

  /**
   * Query. The curve nearest a screen position within HIT_CURVE_PX: {spec, x, y} (world point on it), or null.
   *
   * @param {{x: number, y: number}} p
   * @returns {{spec: object, x: number, y: number}|null}
   */
  function hitCurve(p) {
    const b = getBounds();
    let best = null, bestDistance = HIT_CURVE_PX;
    for (const spec of specs) {
      if (spec.type === "points" || spec.type === "polygon") continue;
      const geom = cache.get(spec, b, false).geom;
      if (!geom) continue;
      for (const line of toScreen(geom.lines, view)) {
        for (let i = 0; i + 3 < line.length; i += 2) {
          const hit = nearestOnSegment(p.x, p.y, line[i], line[i + 1], line[i + 2], line[i + 3]);
          if (hit.d < bestDistance) { bestDistance = hit.d; best = {spec, ...screenToWorld(view, hit.x, hit.y)}; }
        }
      }
    }
    return best;
  }

  /**
   * Pure function. Nearest point on segment AB to P, and its distance.
   *
   * @param {number} px @param {number} py @param {number} ax @param {number} ay @param {number} bx @param {number} by
   * @returns {{x: number, y: number, d: number}}
   * @example nearestOnSegment(1, 1, 0, 0, 2, 0) // {x: 1, y: 0, d: 1}
   */
  function nearestOnSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const length2 = dx * dx + dy * dy;
    const t = length2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length2)) : 0;
    const x = ax + t * dx, y = ay + t * dy;
    return {x, y, d: Math.hypot(px - x, py - y)};
  }

  /**
   * Query. The trace point on a curve for a pointer: explicit curves follow the pointer's x (or y), others the nearest point.
   *
   * @param {object} spec
   * @param {{x: number, y: number}} p - screen
   * @returns {{x: number, y: number}|null}
   */
  function tracePoint(spec, p) {
    const w = screenToWorld(view, p.x, p.y);
    if (spec.type === "explicit") {
      const value = spec.f(spec.axis === "y" ? w.y : w.x);
      if (!Number.isFinite(value)) return null;
      return spec.axis === "y" ? {x: value, y: w.y} : {x: w.x, y: value};
    }
    const b = getBounds();
    const geom = cache.get(spec, b, false).geom;
    let best = null, bestDistance = Infinity;
    for (const line of toScreen(geom?.lines ?? [], view)) {
      for (let i = 0; i + 3 < line.length; i += 2) {
        const hit = nearestOnSegment(p.x, p.y, line[i], line[i + 1], line[i + 2], line[i + 3]);
        if (hit.d < bestDistance) { bestDistance = hit.d; best = screenToWorld(view, hit.x, hit.y); }
      }
    }
    return best;
  }

  /**
   * Pure function. Snaps a world coordinate to the nearest grid line when within `tolerance` world units.
   *
   * @param {number} v
   * @param {number} step - grid step
   * @param {number} tolerance
   * @returns {number}
   * @example snap(2.03, 0.5, 0.1) // 2
   * @example snap(2.3, 0.5, 0.1) // 2.3
   */
  function snap(v, step, tolerance) {
    const nearest = Math.round(v / step) * step;
    return Math.abs(nearest - v) <= tolerance ? Number(nearest.toPrecision(12)) : v;
  }

  /**
   * Query. The world point for a drag position, snapped to grid lines nearby.
   *
   * @param {{x: number, y: number}} p
   * @returns {{x: number, y: number}}
   */
  function dragTarget(p) {
    const w = screenToWorld(view, p.x, p.y);
    const steps = gridSteps(view, settings);
    return {x: snap(w.x, steps.x.minor, SNAP_PX / view.zoom), y: snap(w.y, steps.y.minor, SNAP_PX / (view.zoom * view.aspect))};
  }

  /** Command. A press: drag a point, pin a POI, trace a curve, or (untouched) let PanZoom pan. */
  function pointerdown(event) {
    if (event.button !== 0) return;
    const p = local(event);
    const point = hitPoint(p);
    if (point) {
      event.preventDefault();
      drag = point;
      canvas.setPointerCapture(event.pointerId);
      cursor = "grabbing";
      onselect?.(point.spec.itemId);
      return;
    }
    const poi = hitPoi(p);
    if (poi) {
      event.preventDefault();
      pinned = pinned.includes(poi) ? pinned.filter(q => q !== poi) : [...pinned, poi];
      requestDraw();
      return;
    }
    const curve = hitCurve(p);
    if (curve) {
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      const style = itemsById.get(curve.spec.itemId);
      trace = {spec: curve.spec, x: curve.x, y: curve.y, color: inkForMode(curve.spec.color ?? style?.color ?? colors.text, colors.dark, colors.text)};
      const point = tracePoint(curve.spec, p);
      if (point) trace = {...trace, ...point};
      onselect?.(curve.spec.itemId);
      requestDraw();
    }
  }

  /** Command. Moves a dragged point or the trace; else updates the hover cursor and the coordinate readout. */
  function pointermove(event) {
    const p = local(event);
    const w = screenToWorld(view, p.x, p.y);
    onpointer?.(w);
    if (drag) {
      const target = dragTarget(p);
      // dropped values keep the digits the pixel grid can tell apart, not a double's noise
      ondragpoint?.(drag.spec, drag.index, Number(formatCoordinate(target.x, view.zoom)), Number(formatCoordinate(target.y, view.zoom * view.aspect)));
      return;
    }
    if (trace) {
      const point = tracePoint(trace.spec, p);
      if (point) { trace = {...trace, ...point}; requestDraw(); }
      return;
    }
    if (event.buttons) return;
    cursor = hitPoint(p) ? "grab" : hitPoi(p) || hitCurve(p) ? "pointer" : "default";
  }

  /** Command. Ends a drag or trace; a plain click on empty paper clears the selection. */
  function pointerup(event) {
    if (drag) { drag = null; cursor = "grab"; ondragend?.(); return; }
    if (trace) { trace = null; requestDraw(); return; }
    if (event.button === 0 && !panzoom.wasDragged() && !hitPoi(local(event))) { onselect?.(null); pinned = []; requestDraw(); }
  }

  /**
   * Command. Saves the current picture as PNG at EXPORT_SCALE × resolution.
   *
   * @returns {HTMLCanvasElement} an offscreen canvas holding the picture
   */
  export function renderPng() {
    const out = document.createElement("canvas");
    out.width = Math.round(width * EXPORT_SCALE); out.height = Math.round(height * EXPORT_SCALE);
    const ctx = out.getContext("2d");
    ctx.setTransform(EXPORT_SCALE, 0, 0, EXPORT_SCALE, 0, 0);
    drawScene(ctx, buildCompleteScene());
    return out;
  }

  /** Query. The current picture as an SVG document. */
  export function renderSvg() {
    return sceneToSvg(buildCompleteScene(), Math.round(width), Math.round(height));
  }

  /**
   * Command (fills the geometry cache without a budget). The scene with every geometry computed, for export.
   *
   * @returns {object[]}
   */
  function buildCompleteScene() {
    const b = getBounds();
    for (const spec of specs) cache.get(spec, b, true);
    return buildScene().scene;
  }
</script>

<div class="graph" bind:this={host}>
  <PanZoom bind:this={panzoom} {onviewport}>
    {#snippet children()}
      <canvas
        bind:this={canvas}
        class="paper"
        style:cursor={cursor}
        aria-label="Graph"
        onpointerdown={pointerdown}
        onpointermove={pointermove}
        onpointerup={pointerup}
        onpointerleave={() => onpointer?.(null)}
      ></canvas>
    {/snippet}
  </PanZoom>
</div>

<style>
  .graph { position: relative; width: var(--full); height: var(--full); overflow: hidden; }
  .paper { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; touch-action: none; }
</style>
