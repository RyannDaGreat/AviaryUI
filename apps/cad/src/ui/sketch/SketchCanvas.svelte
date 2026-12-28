<!--
  SketchCanvas: the 2D sketch editor surface. A transparent full-size SVG (grid and geometry only) over the 3D viewport,
  which shows through. It owns pointer input: select / box select / drag with live solving, the drawing tools with
  snapping and auto-constraints, smart dimensions with an inline value field, constraint badges, pan and zoom.
  The shell owns the document: every edit is handed up through onchange(nextSketch, {commit}) with solved coordinates,
  and the new sketch comes back down as the `sketch` prop. The view (zoom, pan) is local and is reported through onview.
  Maths lives in ./view.js, snap.js, tools.js, draw.js, edit.js, pick.js, dimension.js, badges.js, scene.js (all pure).
-->
<script>
  import {tick, untrack} from "svelte";
  import {evalExpr, formatNumber, isPlainNumber} from "../../cad/params.js";
  import {initSolver, solveSketch, measure} from "../../cad/sketch/solver.js";
  import {loopPolyline} from "../../cad/sketch/regions.js";
  import {BUILTINS, curvePath, isCurve, pointTable, sketchBounds, ORIGIN} from "./scene.js";
  import {fitView, gridPaths, isMouseWheel, toScreen, toSketch, wheelZoomFactor, zoomAbout} from "./view.js";
  import {SNAP_PIXELS, findSnap} from "./snap.js";
  import {TOOL_STEPS, buildSpline, idAllocator, withIds} from "./tools.js";
  import {shapeFor, trackSweep} from "./draw.js";
  import {DIMENSION_TYPES, addItems, constraintsFor, deleteItems, hasDuplicate, toggleConstructionOf, constraintRefs} from "./edit.js";
  import {DRAG_START_PX, boxSelect, dragTargets, hitTest, planDrag, selectableIds} from "./pick.js";
  import {BADGE_PX, GLYPHS, badgeAnchors, placeBadges} from "./badges.js";
  import {arrowPath, defaultLabel, dimensionFor, dimensionLayout, dimensionScreen, dimensionText, labelFor} from "./dimension.js";

  const noop = () => {};  // default for every callback prop
  let {
    sketch, scope = {}, tool = "select", frameLabel = "", regions = null,
    onchange = noop, onselection = noop, onstatus = noop, onview = noop, ontool = noop,
  } = $props();

  const GRID_MIN_PX = 14;  // the minor grid never packs tighter than this on screen
  const FIT_FILL = 0.6;  // fit leaves 40% of the smaller screen side free around the sketch
  const EMPTY_REGION = {minX: -50, minY: -50, maxX: 50, maxY: 50};  // an empty sketch shows 100 mm round the origin
  const POINT_PX = 6;  // point squares: side on screen
  const ORIGIN_RADIUS_PX = 3.5;  // the origin dot
  const FRAME_INSET_PX = 12;  // the frame label's distance from the canvas corner
  const SNAP_MARK_PX = 5;  // half the side of the snap marker square
  const SNAP_TEXT_OFFSET = {x: 12, y: -12};  // snap text sits up and right of the pointer
  const PINCH_ZOOM_PER_PIXEL = 0.01;  // ctrl+wheel (trackpad pinch) zoom: 2^(0.01 * delta), Chrome's pinch convention
  const DOUBLE_CLICK_MS = 400, DOUBLE_CLICK_PX = 5;  // two presses this close in time and place are a double click (draw tools end a chain on it)
  const TEXT_CHAR_PX = 7, TEXT_PAD_PX = 6, TEXT_HEIGHT_PX = 16;  // dimension text box for hit tests and its halo: monospace advance of the small code size, padding, line height
  const EDITOR_GAP_PX = 10;  // the value field opens this far below its dimension text
  const SNAP_LABELS = {coincident: "coincident", midpoint: "midpoint", pointOnLine: "on line", pointOnCircle: "on circle", horizontal: "horizontal", vertical: "vertical"};
  const DRAW_TOOLS = new Set(["line", "rect", "rectCenter", "circle", "arc", "arcCenter", "spline", "point"]);
  const EDITOR_HINT = "Enter applies · Shift+Enter reference · Esc cancels";
  const PATH_PRECISION = 100;  // path coordinates are rounded to 1/100 px: shorter path text, no visible change

  // ---------------------------------------------------------------------------------------------- state
  let root = $state();  // the container div
  let svgEl = $state();
  let width = $state(0), height = $state(0);
  let view = $state.raw({zoom: 1, panX: 0, panY: 0});
  let solverReady = $state(false);
  let initError = $state(null);
  let selection = $state.raw([]);  // ids, in selection order (entities and constraints share one id space)
  let hoverId = $state(null);
  let pointer = $state.raw(null);  // {x, y, alt} in canvas pixels, null when the pointer is outside
  let draft = $state.raw(null);  // the shape being drawn: {clicks, ccw, sweep, lastAngle, chain}
  let picks = $state.raw([]);  // dimension tool: items picked so far
  let notice = $state(null);  // a message for the status hint (a refused command, a degenerate shape)
  let box = $state.raw(null);  // selection box being dragged: {x0, y0, x1, y1, crossing}
  let labelDrag = $state.raw(null);  // a dimension label being dragged: {id, label}
  let spaceDown = $state(false);
  let panning = $state(false);
  let editor = $state.raw(null);  // the dimension value field: {constraint, editing, label, at, prefill, measured}
  let editorText = $state("");
  let editorInput = $state();
  let editorWidth = $state(0), editorHeight = $state(0);
  let press = null;  // the select-tool press in progress (not reactive: only the handlers read it)
  let panStart = null;  // the pan in progress
  let lastDown = null;  // time and place of the last draw-tool press, for double clicks
  let override = null;  // {sketch, scope, result}: the sketch we last emitted and its solve, so the echoed prop is not solved twice
  let lastFit = null;  // the view the last fit produced; a different view means the user has moved it

  // ---------------------------------------------------------------------------------------------- solving
  /**
   * Query. Solves a sketch; a solver exception is logged and returned in `thrown` (the status then reads "error"), never hidden.
   *
   * @param {{entities: Object[], constraints: Object[]}} target
   * @param {Object[]} [drag] - solveSketch drag targets
   * @returns {Object} the SolveResult, or {thrown, entities, status: "error", ...} when the solver threw
   */
  function trySolve(target, drag = []) {
    try {
      return solveSketch(target, scope, {drag});
    } catch (error) {
      console.error("SketchCanvas: the solver threw", error);
      return {thrown: error, entities: target.entities, status: "error", dof: null, free: new Set(), conflicting: [], redundant: [], errors: []};
    }
  }

  const result = $derived.by(() => {
    if (!solverReady) return null;
    if (override && override.sketch === sketch && override.scope === scope) return override.result;
    return trySolve(sketch);
  });
  const entities = $derived(result?.entities ?? sketch.entities);
  const solvedSketch = $derived({...sketch, entities});
  const points = $derived(pointTable(entities));
  const byId = $derived(new Map(entities.map(e => [e.id, e])));
  const freeSet = $derived(result?.free ?? new Set());
  const conflicting = $derived(new Set(result?.conflicting ?? []));
  const badIds = $derived(new Set([...conflicting, ...sketch.constraints.filter(c => conflicting.has(c.id)).flatMap(constraintRefs)]));
  const selectedSet = $derived(new Set(selection));
  const px = $derived(1 / view.zoom);  // sketch units per screen pixel
  const curves = $derived(entities.filter(isCurve));
  const pointEntities = $derived(entities.filter(e => e.type === "point"));

  /**
   * Command. Applies an edit: solves the new sketch (with optional temporary drag pulls), and hands the solved sketch up.
   *
   * @param {{entities: Object[], constraints: Object[]}} base - the edited sketch, entity positions as they stand
   * @param {{commit: boolean, drag?: Object[]}} options - commit false while a drag is in progress
   * @returns {{entities: Object[]}} the sketch that was emitted
   */
  function emit(base, {commit, drag = []}) {
    const out = trySolve(base, drag);
    const next = {...base, entities: out.entities};
    override = {sketch: next, scope, result: out};
    onchange(next, {commit});
    return next;
  }

  // ---------------------------------------------------------------------------------------------- derived scene
  const grid = $derived(width > 0 && height > 0 ? gridPaths(view, width, height, GRID_MIN_PX) : null);
  const origin = $derived(toScreen(view, 0, 0));
  const regionLoops = $derived((regions ?? []).map(region => [region.outer, ...region.holes].map(loop => loopPolyline(loop))));
  const regionPaths = $derived(regionLoops.map(loops => loops.map(loop => polyPath(loop.map(([x, y]) => toScreen(view, x, y)), true)).join("")));
  const dimCtx = $derived({points, entity: byId});

  const dimItems = $derived.by(() => {
    const items = [];
    const placed = [];  // text boxes already on the canvas: stored labels first, then default placements in turn
    const boxOf = item => ({x0: item.text.x - item.textWidth / 2, x1: item.text.x + item.textWidth / 2, y0: item.text.y - item.textHeight / 2, y1: item.text.y + item.textHeight / 2});
    const clashes = item => placed.some(box => { const b = boxOf(item); return b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1; });
    const dims = sketch.constraints.filter(c => DIMENSION_TYPES.has(c.type));
    const stored = c => (labelDrag?.id === c.id ? labelDrag.label : c.label);
    for (const c of dims.filter(stored)) { const item = dimItem(c.id, {...c, label: stored(c)}, c); placed.push(boxOf(item)); items.push(item); }
    for (const c of dims.filter(d => !stored(d))) {
      const base = defaultLabel(c, dimCtx, px);
      let item = dimItem(c.id, {...c, label: undefined}, c);
      // Lane k puts the default label (k + 1) times as far out. Each earlier box blocks at most one lane, so dims.length + 1 lanes always suffice.
      for (let lane = 2; clashes(item) && lane <= dims.length + 1; lane++) item = dimItem(c.id, {...c, label: base.map(v => v * lane)}, c);
      placed.push(boxOf(item));
      items.push(item);
    }
    if (editor && editor.editing === null) {
      const c = {...editor.constraint, value: isPlainNumber(editorText) ? Number(editorText) : editorText.trim(), label: editor.label};
      items.push({...dimItem("~editor", c, c), draft: true});
    }
    return items;
  });

  /**
   * Query. A dimension ready to draw: screen geometry, text and its box.
   *
   * @param {string} id
   * @param {Object} shown - the constraint with the label to draw it at
   * @param {Object} source - the stored constraint (value, driving)
   * @returns {Object} {id, c, polylines, arrows, text, label, error, textWidth, textHeight}
   */
  function dimItem(id, shown, source) {
    const screen = dimensionScreen(dimensionLayout(shown, dimCtx, px), view);
    const {text, error} = dimensionText(source, scope, () => measure(solvedSketch, source));
    return {id, c: source, ...screen, label: text, error, textWidth: text.length * TEXT_CHAR_PX + 2 * TEXT_PAD_PX, textHeight: TEXT_HEIGHT_PX};
  }

  const badges = $derived.by(() => {
    const anchors = [];
    for (const c of sketch.constraints) {
      if (DIMENSION_TYPES.has(c.type)) continue;
      for (const anchor of badgeAnchors(c, points, byId, view)) anchors.push({id: c.id, type: c.type, ...anchor});
    }
    return placeBadges(anchors, view).map((placed, i) => ({...placed, type: anchors[i].type}));
  });

  const draftExclude = $derived(draft?.chain ? new Set([draft.chain.last]) : undefined);
  const draftAnchor = $derived(tool === "line" && draft ? draft.clicks[0] : null);
  const liveSnap = $derived(pointer && DRAW_TOOLS.has(tool) ? snapAt(pointer, pointer.alt) : null);

  const preview = $derived.by(() => {
    if (!draft || !liveSnap) return null;
    let n = 0;
    const shape = shapeFor(tool, kind => `~${kind}${n++}`, [...draft.clicks, liveSnap], draft.ccw);
    if (!shape || shape.error) return null;
    return {...shape, points: pointTable(shape.entities)};
  });

  const hint = $derived.by(() => {
    if (initError) return `The sketch solver failed to load: ${initError.message}`;
    if (notice) return notice;
    const steps = TOOL_STEPS[tool];
    const step = tool === "dimension" ? Math.min(picks.length, 1) : draft?.clicks.length ?? 0;
    return steps[Math.min(step, steps.length - 1)];
  });

  const editorEval = $derived.by(() => {
    if (!editor) return null;
    try { return {number: evalExpr(editorText, scope)}; } catch (error) { return {error: error.message}; }
  });

  // ---------------------------------------------------------------------------------------------- effects
  $effect(() => {
    initSolver().then(() => { solverReady = true; }).catch(error => { initError = error; console.error("SketchCanvas: the solver failed to load", error); });
  });

  $effect(() => {
    const r = result, h = hint, err = initError, drafting = draft !== null, picking = picks.length > 0;
    untrack(() => onstatus({
      dof: r?.dof ?? null,
      status: err || r?.thrown ? "error" : r?.status ?? "loading",
      free: r?.free ?? new Set(),
      conflicting: r?.conflicting ?? [],
      redundant: r?.redundant ?? [],
      errors: r?.errors ?? [],
      message: err?.message ?? r?.thrown?.message ?? r?.errors?.[0]?.message ?? null,
      hint: h,
      drafting,
      picking,
    }));
  });

  $effect(() => {
    const {zoom, panX, panY} = view, w = width, h = height;
    if (w > 0 && h > 0) untrack(() => onview({zoom, panX, panY, width: w, height: h}));
  });

  $effect(() => {  // the canvas is laid out in steps, so refit on every resize until the user has panned or zoomed
    if (width === 0 || height === 0) return;
    untrack(() => { if (!lastFit || view === lastFit) fit(); });
  });

  $effect(() => {  // a new tool abandons what the old one was doing
    tool;
    untrack(() => { draft = null; picks = []; notice = null; editor = null; hoverId = null; });
  });

  $effect(() => {  // selected items that no longer exist drop out of the selection
    const alive = new Set([...entities.map(e => e.id), ...sketch.constraints.map(c => c.id), ...BUILTINS]);
    const current = untrack(() => selection);
    const kept = current.filter(id => alive.has(id));
    if (kept.length !== current.length) untrack(() => setSelection(kept));
  });

  $effect(() => {  // wheel needs preventDefault, so it is a non-passive listener rather than an onwheel attribute
    const el = svgEl;
    if (!el) return;
    el.addEventListener("wheel", wheel, {passive: false});
    return () => el.removeEventListener("wheel", wheel);
  });

  $effect(() => {  // Space held = pan with the left button (the other keys are commands: ui/commandlist.js)
    const idle = target => target === document.body || target === svgEl;  // Space on a focused button must still click it
    const down = event => { if (event.code === "Space" && idle(event.target)) { spaceDown = true; event.preventDefault(); } };
    const up = event => { if (event.code === "Space") spaceDown = false; };
    const reset = () => { spaceDown = false; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", reset); };
  });

  // ---------------------------------------------------------------------------------------------- small helpers
  /**
   * Pure function. SVG path data through screen points.
   *
   * @param {{x: number, y: number}[]} line
   * @param {boolean} [close]
   * @returns {string}
   *
   * @example polyPath([{x: 0, y: 0}, {x: 10, y: 5}]) // "M0 0L10 5"
   */
  function polyPath(line, close = false) {
    return line.map((p, i) => `${i ? "L" : "M"}${Math.round(p.x * PATH_PRECISION) / PATH_PRECISION} ${Math.round(p.y * PATH_PRECISION) / PATH_PRECISION}`).join("") + (close ? "Z" : "");
  }

  /**
   * Query. Pointer position in canvas pixels.
   *
   * @param {{clientX: number, clientY: number}} event
   * @returns {{x: number, y: number}}
   */
  function local(event) {
    const rect = svgEl.getBoundingClientRect();
    return {x: event.clientX - rect.left, y: event.clientY - rect.top};
  }

  /**
   * Query. The item under a canvas pixel.
   *
   * @param {{x: number, y: number}} p
   * @returns {import("./pick.js").Hit|null}
   */
  function hitAt(p) {
    return hitTest(p, {entities, points, view, badges, badgeSize: BADGE_PX, dimensions: dimItems.filter(d => !d.draft)});
  }

  /**
   * Query. The snapped sketch position for a canvas pixel in a drawing tool (Alt: no snapping).
   *
   * @param {{x: number, y: number}} p
   * @param {boolean} alt
   * @returns {import("./snap.js").Snap}
   */
  function snapAt(p, alt) {
    const q = toSketch(view, p.x, p.y);
    if (alt) return {x: q.x, y: q.y, relations: [], target: null};
    return findSnap(q, {entities, points, view, exclude: draftExclude, anchor: draftAnchor});
  }

  /**
   * Query. Text of a snap's relations for the cursor label, e.g. "midpoint" or "on line + horizontal".
   *
   * @param {import("./snap.js").Snap} snap
   * @returns {string}
   */
  function snapText(snap) {
    const labels = snap.relations.map(r => (r.type === "coincident" && r.ref === ORIGIN ? "origin" : SNAP_LABELS[r.type]));
    return [...new Set(labels)].join(" + ");
  }

  /**
   * Query. Classes of a curve, point or axis: construction, fully constrained, conflicting, hovered, selected.
   *
   * @param {string} id
   * @param {boolean} [construction]
   * @returns {string[]}
   */
  function itemClasses(id, construction = false) {
    return [
      construction && "construction",
      result && !freeSet.has(id) && !BUILTINS.has(id) && "constrained",
      badIds.has(id) && "bad",
      hoverId === id && "hover",
      selectedSet.has(id) && "selected",
    ];
  }

  /**
   * Command. Sets the selection and tells the shell.
   *
   * @param {string[]} ids
   */
  function setSelection(ids) {
    selection = ids;
    onselection(ids);
  }

  /**
   * Query. A constraint's stored object by id.
   *
   * @param {string} id
   * @returns {Object|undefined}
   */
  function constraintById(id) {
    return sketch.constraints.find(c => c.id === id);
  }

  // ---------------------------------------------------------------------------------------------- view
  /**
   * Command. Zooms and pans with the wheel: a mouse wheel zooms about the pointer, ctrl+wheel (a trackpad pinch)
   * zooms about the pointer, a trackpad two-finger scroll pans. The mouse wheel is told apart by isMouseWheel
   * because browsers report both devices as wheel events.
   *
   * @param {WheelEvent} event
   */
  function wheel(event) {
    event.preventDefault();
    const p = local(event);
    if (isMouseWheel(event, window.devicePixelRatio)) view = zoomAbout(view, p.x, p.y, wheelZoomFactor(event));
    else if (event.ctrlKey) view = zoomAbout(view, p.x, p.y, Math.pow(2, -event.deltaY * PINCH_ZOOM_PER_PIXEL));
    else view = {...view, panX: view.panX - event.deltaX, panY: view.panY - event.deltaY};
  }

  /**
   * Query. The box to fit: the sketch bounds, or a 100 mm region when the sketch is empty or a single point.
   *
   * @returns {{minX: number, minY: number, maxX: number, maxY: number}}
   */
  function fitBox() {
    const bounds = sketchBounds(entities);
    if (!bounds) return EMPTY_REGION;
    if (bounds.minX === bounds.maxX && bounds.minY === bounds.maxY) {
      const half = (EMPTY_REGION.maxX - EMPTY_REGION.minX) / 2;
      return {minX: bounds.minX - half, maxX: bounds.maxX + half, minY: bounds.minY - half, maxY: bounds.maxY + half};
    }
    return bounds;
  }

  /** Command. Fits the view to the sketch. */
  export function fit() {
    if (width > 0 && height > 0) view = lastFit = fitView(fitBox(), width, height, FIT_FILL);
  }

  /**
   * Command. Sets the view.
   *
   * @param {{zoom: number, panX: number, panY: number}} viewport
   */
  export function setView({zoom, panX, panY}) {
    view = {zoom, panX, panY};
  }

  // ---------------------------------------------------------------------------------------------- commands
  /**
   * Command. Makes constraints from the selection (types: horizontal vertical coincident parallel perpendicular tangent
   * equal symmetric midpoint fix pointOnLine pointOnCircle, or "dimension" / any dimension type for a smart dimension).
   *
   * @param {string} type
   * @returns {string|null} null on success, else the reason (also shown in the status hint)
   */
  export function applyConstraint(type) {
    if (type === "dimension" || DIMENSION_TYPES.has(type)) return applyDimension();
    if (!solverReady) return fail("The solver is still loading");
    const made = constraintsFor(type, solvedSketch, selection);
    if (made.error) return fail(made.error);
    const fresh = made.constraints.filter(c => !hasDuplicate(solvedSketch.constraints, c));
    if (fresh.length === 0) return fail("That constraint already exists");
    const alloc = idAllocator(solvedSketch);
    emit({...solvedSketch, constraints: [...solvedSketch.constraints, ...withIds(fresh, alloc)]}, {commit: true});
    notice = null;
    return null;
  }

  /**
   * Command. Sets the status notice and returns it, for commands that refuse.
   *
   * @param {string} message
   * @returns {string} the same message
   */
  function fail(message) {
    notice = message;
    return message;
  }

  /**
   * Command. Smart dimension of the current selection: opens the value field. One line → length, circle → diameter,
   * arc → radius, two points → distance, point and line → distance, two lines → angle.
   *
   * @returns {string|null} null when the field opened, else why not
   */
  export function applyDimension() {
    if (!solverReady) return fail("The solver is still loading");
    const made = dimensionFor(solvedSketch, selection);
    if (made.error) return fail(made.error);
    openEditor(made.constraint, defaultLabel(made.constraint, dimCtx, px));
    return null;
  }

  /** Command. Deletes the selected items (and what depends on them). */
  export function deleteSelection() {
    if (selection.length === 0) return;
    emit(deleteItems(solvedSketch, selection), {commit: true});
    setSelection([]);
  }

  /** Command. Toggles construction on the selected geometry. */
  export function toggleConstruction() {
    const next = toggleConstructionOf(solvedSketch, selection);
    if (next === solvedSketch) { fail("Select geometry to make construction"); return; }
    emit(next, {commit: true});
  }

  /** Command. Selects every curve and every free point. */
  export function selectAll() {
    setSelection(selectableIds(entities));
  }

  /**
   * Command. Escape: closes the value field, else ends or abandons what is being drawn, else leaves the tool,
   * else clears the selection.
   */
  export function cancel() {
    if (editor) { closeEditor(); return; }
    if (draft) { finishDraft(); return; }
    if (picks.length) { picks = []; setSelection([]); return; }
    if (tool !== "select") { ontool("select"); return; }
    if (selection.length) setSelection([]);
  }

  /** Command. Backspace: takes back the last point of the shape being drawn, else deletes the selection. */
  export function back() {
    if (draft) undoDraftPoint();
    else deleteSelection();
  }

  /** Command. Enter with the dimension tool: the picked items are enough, so the value field opens. */
  export function confirmDimension() {
    if (tool === "dimension" && picks.length) finishDimension(null);
  }

  // ---------------------------------------------------------------------------------------------- drawing
  /**
   * Command. Ends the shape in progress: a spline is built from its points, a line chain just stops (its segments are
   * already in the sketch), anything else is dropped.
   */
  function finishDraft() {
    if (tool === "spline" && draft && draft.clicks.length >= 2) finishSpline(false);
    draft = null;
  }

  /**
   * Command. Builds the spline through the clicked points and hands it up.
   *
   * @param {boolean} closed
   */
  function finishSpline(closed) {
    const alloc = idAllocator(solvedSketch);
    const shape = buildSpline(alloc, draft.clicks, closed);
    emit(addItems(solvedSketch, shape.entities, withIds(shape.constraints, alloc)), {commit: true});
    draft = null;
  }

  /**
   * Command. Backspace while drawing: a line chain loses its last segment, a spline its last point, a first click is dropped.
   */
  function undoDraftPoint() {
    if (tool === "spline" && draft.clicks.length > 1) { draft = {...draft, clicks: draft.clicks.slice(0, -1)}; return; }
    const chain = draft.chain;
    if (!chain) { draft = null; return; }
    const undone = chain.history.at(-1);
    emit(undone.before, {commit: true});
    const history = chain.history.slice(0, -1);
    draft = {clicks: undone.clicks, ccw: true, chain: history.length ? {first: chain.first, last: history.at(-1).end, history} : null};
  }

  /**
   * Command. One click of a drawing tool at a snap: adds a point to the draft, or finishes the shape.
   *
   * @param {import("./snap.js").Snap} snap
   * @param {{x: number, y: number}} p - the click in canvas pixels
   */
  function drawClick(snap, p) {
    const clicks = [...(draft?.clicks ?? []), snap];
    if (tool === "spline") return splineClick(clicks, snap, p);
    const alloc = idAllocator(solvedSketch);
    const shape = shapeFor(tool, alloc, clicks, draft?.ccw ?? true);
    if (shape === null || (!shape.error && !shape.complete)) {
      const startAngle = clicks.length === 2 ? Math.atan2(snap.y - clicks[0].y, snap.x - clicks[0].x) : 0;  // arcCenter: the sweep is counted from the start point's angle
      draft = {...(draft ?? {chain: null, ccw: true}), clicks, sweep: 0, lastAngle: startAngle};
      notice = null;
      return;
    }
    if (shape.error) { fail(shape.error); return; }
    notice = null;
    const before = solvedSketch;
    emit(addItems(before, shape.entities, withIds(shape.constraints, alloc)), {commit: true});
    if (tool === "line") continueChain(shape, snap, before);
    else draft = null;
  }

  /**
   * Command. After a line segment: the next segment starts at its end (coincident), unless the segment closed the chain.
   *
   * @param {Object} shape - the segment, from shapeFor
   * @param {import("./snap.js").Snap} snap - where it ended
   * @param {Object} before - the sketch before the segment (for Backspace)
   */
  function continueChain(shape, snap, before) {
    const chain = draft?.chain ?? {first: shape.startPoint, last: null, history: []};
    const closes = snap.relations.some(r => r.type === "coincident" && r.ref === chain.first);
    if (closes) { draft = null; return; }
    const entry = {before, clicks: draft?.clicks ?? [], end: shape.endPoint};
    const next = {first: chain.first, last: shape.endPoint, history: [...chain.history, entry]};
    draft = {clicks: [{x: snap.x, y: snap.y, relations: [{type: "coincident", ref: shape.endPoint}]}], ccw: true, chain: next};
  }

  /**
   * Command. One click of the spline tool: a click on the first point (three or more points) closes the spline, a click
   * on the previous point is ignored (it is the second press of a double click).
   *
   * @param {import("./snap.js").Snap[]} clicks - the clicks including this one
   * @param {import("./snap.js").Snap} snap
   * @param {{x: number, y: number}} p
   */
  function splineClick(clicks, snap, p) {
    const earlier = clicks.slice(0, -1);
    const last = earlier.at(-1);
    if (last && last.x === snap.x && last.y === snap.y) return;  // a repeated point makes a zero-length span the spline cannot use
    const first = earlier[0] && toScreen(view, earlier[0].x, earlier[0].y);
    if (earlier.length >= 3 && Math.hypot(first.x - p.x, first.y - p.y) <= SNAP_PIXELS) {
      draft = {...draft, clicks: earlier};
      finishSpline(true);
      return;
    }
    notice = null;
    draft = {...(draft ?? {chain: null, ccw: true}), clicks};
  }

  // ---------------------------------------------------------------------------------------------- dimensions
  /**
   * Command. Opens the value field for a new dimension, prefilled with the measured value.
   *
   * @param {Object} constraint - without id and value
   * @param {number[]} label - [dx, dy] label offset
   */
  function openEditor(constraint, label) {
    const measured = measure(solvedSketch, constraint);
    const at = dimensionScreen(dimensionLayout({...constraint, label}, dimCtx, px), view).text;
    editor = {constraint, editing: null, label, at, prefill: formatNumber(measured), measured};
    editorText = editor.prefill;
    focusEditor();
  }

  /**
   * Command. Opens the value field on an existing dimension (double-click).
   *
   * @param {string} id
   */
  function startEdit(id) {
    const c = constraintById(id);
    const at = dimItems.find(d => d.id === id).text;
    const text = c.driving === false ? formatNumber(measure(solvedSketch, c)) : String(c.value);
    editor = {constraint: c, editing: id, label: c.label, at, prefill: text, measured: undefined};
    editorText = text;
    focusEditor();
  }

  /** Command. Moves the keyboard to the value field and selects its text. */
  async function focusEditor() {
    await tick();
    editorInput?.focus();
    editorInput?.select();
  }

  /** Command. Closes the value field without applying. Safe to call twice. */
  function closeEditor() {
    if (!editor) return;
    editor = null;
    picks = [];
  }

  /**
   * Command. Applies the value field: a driving dimension (an expression stays an expression), or a reference
   * dimension (Shift+Enter). Does nothing while the text does not evaluate; the field shows why.
   *
   * @param {boolean} reference
   */
  function applyEditor(reference) {
    if (!editorEval || editorEval.error !== undefined) return;
    const e = editor;
    const text = editorText.trim();
    const value = text === e.prefill && e.measured !== undefined ? e.measured : isPlainNumber(text) ? Number(text) : text;
    let constraints;
    if (e.editing) {
      constraints = solvedSketch.constraints.map(c => {
        if (c.id !== e.editing) return c;
        const {driving, ...rest} = c;  // typing a value into a reference dimension makes it drive
        return {...rest, value};
      });
    } else {
      const made = {id: idAllocator(solvedSketch)("constraint"), ...e.constraint, value: reference ? e.measured : value, label: e.label};
      if (reference) made.driving = false;
      constraints = [...solvedSketch.constraints, made];
    }
    closeEditor();
    emit({...solvedSketch, constraints}, {commit: true});
    setSelection([]);
  }

  /**
   * Command. The dimension tool's picks are enough: opens the value field, with the label where the user clicked
   * (or at its default place).
   *
   * @param {{x: number, y: number}|null} position - sketch position of the placing click
   */
  function finishDimension(position) {
    const made = dimensionFor(solvedSketch, picks);
    if (made.error) {
      fail(made.error);
      if (picks.length > 1) { picks = []; setSelection([]); }
      return;
    }
    notice = null;
    openEditor(made.constraint, position ? labelFor(made.constraint, dimCtx, position, px) : defaultLabel(made.constraint, dimCtx, px));
  }

  /**
   * Command. A click of the dimension tool: picks an item, or (empty space) places the dimension of what is picked.
   *
   * @param {{x: number, y: number}} p
   */
  function dimensionClick(p) {
    const hit = hitAt(p);
    const pickable = hit && (hit.kind === "point" || hit.kind === "curve" || hit.kind === "axis");
    if (!pickable) {
      if (picks.length) finishDimension(toSketch(view, p.x, p.y));
      return;
    }
    if (picks.includes(hit.id)) return;
    picks = [...picks, hit.id];
    setSelection(picks);
    if (picks.length === 2) finishDimension(null);
  }

  // ---------------------------------------------------------------------------------------------- pointer
  /**
   * Command. Pointer down: starts a pan (middle button, or Space held), or acts for the current tool.
   *
   * @param {PointerEvent} event
   */
  function pointerdown(event) {
    const p = local(event);
    svgEl.focus({preventScroll: true});
    if (event.button === 1 || (event.button === 0 && spaceDown)) {
      event.preventDefault();
      panStart = {x: event.clientX, y: event.clientY, panX: view.panX, panY: view.panY};
      panning = true;
      svgEl.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0) return;
    closeEditor();
    notice = null;
    if (tool === "select") selectDown(p, event);
    else if (tool === "dimension") dimensionClick(p);
    else if (DRAW_TOOLS.has(tool)) {
      const now = performance.now();
      const doubled = lastDown && now - lastDown.time < DOUBLE_CLICK_MS && Math.hypot(lastDown.x - p.x, lastDown.y - p.y) <= DOUBLE_CLICK_PX;
      lastDown = {time: now, x: p.x, y: p.y};
      if (doubled && (tool === "line" || tool === "spline")) { finishDraft(); lastDown = null; return; }
      if (!solverReady) { fail("The solver is still loading"); return; }
      drawClick(snapAt(p, event.altKey), p);
    }
  }

  /**
   * Command. Pointer move: pans, drags or box-selects, tracks hover, and follows an arc's sweep.
   *
   * @param {PointerEvent} event
   */
  function pointermove(event) {
    const p = local(event);
    pointer = {x: p.x, y: p.y, alt: event.altKey};
    if (panStart) {
      view = {...view, panX: panStart.panX + event.clientX - panStart.x, panY: panStart.panY + event.clientY - panStart.y};
      return;
    }
    if (press) { selectMove(p); return; }
    hoverId = tool === "select" || tool === "dimension" ? hitAt(p)?.id ?? null : null;
    if (tool === "arcCenter" && draft?.clicks.length === 2) {
      const [c] = draft.clicks;
      const angle = Math.atan2(liveSnap.y - c.y, liveSnap.x - c.x);
      const sweep = trackSweep(draft.sweep, draft.lastAngle, angle);
      draft = {...draft, sweep, lastAngle: angle, ccw: sweep >= 0};
    }
  }

  /**
   * Command. Pointer up: ends a pan, a drag (commit), a label drag (commit) or a box.
   *
   * @param {PointerEvent} event
   */
  function pointerup(event) {
    if (panStart) { panStart = null; panning = false; return; }
    if (!press) return;
    const {mode, hit, shift, wasSelected, emitted} = press;
    press = null;
    if (mode === "drag") { if (emitted) onchange(override.sketch, {commit: true}); }
    else if (mode === "label") {
      const c = constraintById(labelDrag.id), label = labelDrag.label;
      labelDrag = null;
      emit({...solvedSketch, constraints: solvedSketch.constraints.map(k => (k.id === c.id ? {...k, label} : k))}, {commit: true});
    } else if (mode === "box") {
      const rect = box;
      box = null;
      const ids = boxSelect(entities, points, view, rect, rect.crossing);
      setSelection(shift ? [...selection, ...ids.filter(id => !selectedSet.has(id))] : ids);
    } else if (hit && !shift && wasSelected && selection.length > 1) setSelection([hit.id]);
  }

  /**
   * Command. Pointer left the canvas.
   */
  function pointerleave() {
    if (press || panStart) return;
    pointer = null;
    hoverId = null;
  }

  /**
   * Command. Select tool press: selects what is under the pointer (shift toggles) and remembers it for a drag or box.
   *
   * @param {{x: number, y: number}} p
   * @param {PointerEvent} event
   */
  function selectDown(p, event) {
    const hit = hitAt(p);
    const wasSelected = hit ? selectedSet.has(hit.id) : false;
    press = {start: p, startQ: toSketch(view, p.x, p.y), hit, shift: event.shiftKey, wasSelected, mode: null, plan: null, labelBase: null, emitted: false};
    svgEl.setPointerCapture(event.pointerId);
    if (hit && event.shiftKey) setSelection(wasSelected ? selection.filter(id => id !== hit.id) : [...selection, hit.id]);
    else if (hit && !wasSelected) setSelection([hit.id]);
    else if (!hit && !event.shiftKey) setSelection([]);
  }

  /**
   * Command. Select tool move with the button down: after DRAG_START_PX it becomes a drag of the grabbed geometry (live
   * solve), a label drag, or a selection box.
   *
   * @param {{x: number, y: number}} p
   */
  function selectMove(p) {
    if (!press.mode) {
      if (Math.hypot(p.x - press.start.x, p.y - press.start.y) < DRAG_START_PX) return;
      press.mode = chooseMode();
    }
    const q = toSketch(view, p.x, p.y);
    if (press.mode === "drag") {
      const targets = dragTargets(press.plan, press.startQ, q, points).filter(t => t.r === undefined || t.r > 0);  // a zero radius is degenerate: the solver cannot use it
      if (targets.length) { emit(solvedSketch, {commit: false, drag: targets}); press.emitted = true; }
    } else if (press.mode === "label") {
      const [bx, by] = press.labelBase;
      labelDrag = {id: press.hit.id, label: [bx + q.x - press.startQ.x, by + q.y - press.startQ.y]};
    } else if (press.mode === "box") {
      box = {x0: Math.min(p.x, press.start.x), y0: Math.min(p.y, press.start.y), x1: Math.max(p.x, press.start.x), y1: Math.max(p.y, press.start.y), crossing: p.x < press.start.x};
    }
  }

  /**
   * Command. Decides what a press that started moving does, from what it grabbed.
   *
   * @returns {"drag"|"label"|"box"|"none"}
   */
  function chooseMode() {
    const hit = press.hit;
    if (!hit) return "box";
    if (hit.kind === "dimensionLabel") {
      const c = constraintById(hit.id);
      press.labelBase = c.label ?? defaultLabel(c, dimCtx, px);
      return "label";
    }
    if (hit.kind === "point" || hit.kind === "curve") {
      press.plan = planDrag(hit.id, selection, entities);
      return press.plan ? "drag" : "none";
    }
    return "none";
  }

  /**
   * Command. Double-click in the select tool on a dimension edits its value.
   *
   * @param {MouseEvent} event
   */
  function dblclick(event) {
    if (tool !== "select" || !solverReady) return;
    const hit = hitAt(local(event));
    if (hit && (hit.kind === "dimension" || hit.kind === "dimensionLabel")) startEdit(hit.id);
  }

  /**
   * Command. Right click ends the shape being drawn (and shows no browser menu over the canvas).
   *
   * @param {MouseEvent} event
   */
  function contextmenu(event) {
    event.preventDefault();
    if (draft) finishDraft();
  }

  /**
   * Command. Keys in the value field: Enter applies (Shift: reference), Escape cancels. They never reach the shell.
   *
   * @param {KeyboardEvent} event
   */
  function editorKey(event) {
    event.stopPropagation();
    if (event.key === "Enter") { event.preventDefault(); applyEditor(event.shiftKey); }
    else if (event.key === "Escape") { event.preventDefault(); closeEditor(); svgEl.focus({preventScroll: true}); }
  }

  const editorLeft = $derived(editor ? Math.min(Math.max(editor.at.x - editorWidth / 2, 0), Math.max(width - editorWidth, 0)) : 0);  // keep the field inside the canvas
  const editorTop = $derived(editor ? Math.min(editor.at.y + EDITOR_GAP_PX, Math.max(height - editorHeight, 0)) : 0);
  const cursorClass = $derived(panning ? "panning" : spaceDown ? "pan-ready" : tool === "select" ? "select" : "draw");
</script>

<div class="sketch" bind:this={root} bind:clientWidth={width} bind:clientHeight={height}>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions (the canvas is a drawing surface: pointer-driven; keys are commands: ui/commandlist.js) -->
  <svg bind:this={svgEl} class={cursorClass} role="application" aria-label="Sketch canvas" tabindex="-1"
    onmousedown={event => event.preventDefault()} onpointerdown={pointerdown} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup} onpointerleave={pointerleave}
    ondblclick={dblclick} oncontextmenu={contextmenu}>
    {#if grid}
      <path class="grid minor" d={grid.minor} />
      <path class="grid major" d={grid.major} />
    {/if}
    {#each regionPaths as d, i (i)}<path class="region" fill-rule="evenodd" {d} />{/each}
    <line class={["axis", "x", hoverId === "X" && "hover", selectedSet.has("X") && "selected"]} x1="0" x2={width} y1={origin.y} y2={origin.y} />
    <line class={["axis", "y", hoverId === "Y" && "hover", selectedSet.has("Y") && "selected"]} y1="0" y2={height} x1={origin.x} x2={origin.x} />

    {#each curves as e (e.id)}
      <path class={["curve", ...itemClasses(e.id, e.construction)]} d={curvePath(e, points, view)} />
    {/each}

    {#each dimItems as dim (dim.id)}
      <g class={["dim", dim.c.driving === false && "reference", dim.draft && "draft", dim.error && "invalid", hoverId === dim.id && "hover", selectedSet.has(dim.id) && "selected", badIds.has(dim.id) && "bad"]}>
        {#each dim.polylines as line, i (i)}<path class="dim-line" d={polyPath(line)} />{/each}
        {#each dim.arrows as arrow, i (i)}<path class="dim-arrow" d={arrowPath(arrow.tip, arrow.dir)} />{/each}
        <rect class="dim-plate" x={dim.text.x - dim.textWidth / 2} y={dim.text.y - TEXT_HEIGHT_PX / 2} width={dim.textWidth} height={TEXT_HEIGHT_PX} />
        <text class="dim-text" x={dim.text.x} y={dim.text.y}>{dim.label}{#if dim.error}<title>{dim.error}</title>{/if}</text>
      </g>
    {/each}

    {#each badges as badge, i (badge.id + ":" + i)}
      {@const glyph = GLYPHS[badge.type]}
      <g class={["badge", badIds.has(badge.id) && "bad", hoverId === badge.id && "hover", selectedSet.has(badge.id) && "selected"]} transform={`translate(${badge.sx} ${badge.sy})`}>
        <rect class="badge-box" x={-BADGE_PX / 2} y={-BADGE_PX / 2} width={BADGE_PX} height={BADGE_PX} />
        <path class="badge-glyph" d={glyph.d} />
        {#each glyph.dots ?? [] as [cx, cy, r] (cx + "," + cy)}<circle class="badge-dot" {cx} {cy} {r} />{/each}
      </g>
    {/each}

    {#each pointEntities as p (p.id)}
      {@const s = toScreen(view, p.x, p.y)}
      <rect class={["point", ...itemClasses(p.id, p.construction)]} x={s.x - POINT_PX / 2} y={s.y - POINT_PX / 2} width={POINT_PX} height={POINT_PX} />
    {/each}
    <circle class={["origin", hoverId === ORIGIN && "hover", selectedSet.has(ORIGIN) && "selected"]} cx={origin.x} cy={origin.y} r={ORIGIN_RADIUS_PX} />

    {#if preview}
      {#each preview.entities.filter(isCurve) as e (e.id)}<path class="preview" d={curvePath(e, preview.points, view)} />{/each}
      {#if preview.guide}<path class="preview guide" d={polyPath(preview.guide.map(s => toScreen(view, s.x, s.y)))} />{/if}
      {#each preview.entities.filter(e => e.type === "point") as p (p.id)}
        {@const s = toScreen(view, p.x, p.y)}
        <rect class="point preview-point" x={s.x - POINT_PX / 2} y={s.y - POINT_PX / 2} width={POINT_PX} height={POINT_PX} />
      {/each}
    {/if}

    {#if liveSnap}
      {@const s = toScreen(view, liveSnap.x, liveSnap.y)}
      {@const text = snapText(liveSnap)}
      <rect class={["snap-mark", text && "caught"]} x={s.x - SNAP_MARK_PX} y={s.y - SNAP_MARK_PX} width={2 * SNAP_MARK_PX} height={2 * SNAP_MARK_PX} />
      {#if text}<text class="snap-text" x={s.x + SNAP_TEXT_OFFSET.x} y={s.y + SNAP_TEXT_OFFSET.y}>{text}</text>{/if}
    {/if}

    {#if box}<rect class={["box", box.crossing && "crossing"]} x={box.x0} y={box.y0} width={box.x1 - box.x0} height={box.y1 - box.y0} />{/if}
    {#if frameLabel}<text class="frame-label" x={FRAME_INSET_PX} y={height - FRAME_INSET_PX}>{frameLabel}</text>{/if}
  </svg>

  {#if editor}
    <div class="editor" style:left="{editorLeft}px" style:top="{editorTop}px" bind:clientWidth={editorWidth} bind:clientHeight={editorHeight}>
      <input bind:this={editorInput} bind:value={editorText} class={{invalid: editorEval?.error !== undefined}} aria-label="Dimension value" spellcheck="false" autocomplete="off"
        onkeydown={editorKey} onblur={closeEditor} />
      <div class={["editor-note", editorEval?.error !== undefined && "invalid"]} role="status" title={editorEval?.error}>
        {#if editorEval?.error !== undefined}{editorEval.error}{:else if !isPlainNumber(editorText)}= {formatNumber(editorEval.number)}{:else}{EDITOR_HINT}{/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .sketch {
    position: absolute; inset: var(--zero); overflow: hidden; user-select: none;
    /* Sketch tokens. Colours come from the theme; the two axis colours repeat the viewport's (Viewport.svelte) so the sketch
       axes match the 3D axes they lie on. Widths are screen pixels: every path here is already in screen space. */
    --sk-axis-x: #e0605a; --sk-axis-y: #62b86a;
    --sk-geometry: var(--text);
    --sk-constrained: color-mix(in srgb, var(--sk-axis-y) 70%, var(--text));  /* fully constrained geometry: calm green, the CAD convention */
    --sk-construction: var(--muted);
    --sk-active: var(--accent);
    --sk-bad: var(--color-error);
    --sk-dim: color-mix(in srgb, var(--text) 82%, var(--accent));
    --sk-plate: color-mix(in srgb, var(--background) 88%, transparent);
    --sk-halo: var(--background);  /* behind text: keeps it readable over the model */
    --sk-grid-minor: color-mix(in srgb, var(--line) 45%, transparent);
    --sk-grid-major: color-mix(in srgb, var(--strong-line) 55%, transparent);
    --sk-region: color-mix(in srgb, var(--accent) 14%, transparent);
    --sk-box: color-mix(in srgb, var(--accent) 10%, transparent);
    --sk-stroke: 1.5px; --sk-stroke-active: 2.5px; --sk-hair: 1px; --sk-halo-width: 3px;
    --sk-dash: 6 4;
    --sk-axis-opacity: 0.75;
    --sk-editor-width: calc(10 * var(--toolbar-step) + var(--line-width));  /* the value field: whole squares wide */
  }
  :global(:root[data-theme='light']) .sketch { --sk-axis-x: #c9423b; --sk-axis-y: #3d9446; }  /* deeper axis colours read on a light grid */

  svg { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; outline: none; touch-action: none; }
  svg.select { cursor: default; }
  svg.draw { cursor: crosshair; }
  svg.pan-ready { cursor: grab; }
  svg.panning { cursor: grabbing; }
  svg * { pointer-events: none; }  /* the svg itself takes every event; hit testing is ours */
  svg :is(path, line, rect, circle) { vector-effect: non-scaling-stroke; }  /* widths stay screen pixels even if a layer is ever scaled (today every path is already in screen space) */

  .grid { fill: none; }
  .grid.minor { stroke: var(--sk-grid-minor); stroke-width: var(--sk-hair); }
  .grid.major { stroke: var(--sk-grid-major); stroke-width: var(--sk-hair); }
  .region { fill: var(--sk-region); stroke: none; }
  .axis { stroke-width: var(--sk-hair); opacity: var(--sk-axis-opacity); }
  .axis.x { stroke: var(--sk-axis-x); }
  .axis.y { stroke: var(--sk-axis-y); }
  .axis.hover, .axis.selected { stroke: var(--sk-active); stroke-width: var(--sk-stroke); opacity: 1; }

  .curve { fill: none; stroke: var(--sk-geometry); stroke-width: var(--sk-stroke); stroke-linecap: round; stroke-linejoin: round; }
  .curve.constrained { stroke: var(--sk-constrained); }
  .curve.construction { stroke: var(--sk-construction); stroke-dasharray: var(--sk-dash); }
  .curve.bad { stroke: var(--sk-bad); }
  .curve.hover, .curve.selected { stroke: var(--sk-active); stroke-width: var(--sk-stroke-active); }

  .point { fill: var(--sk-geometry); stroke: var(--sk-halo); stroke-width: var(--sk-hair); }
  .point.constrained { fill: var(--sk-constrained); }
  .point.construction { fill: var(--sk-construction); }
  .point.bad { fill: var(--sk-bad); }
  .point.hover, .point.selected { fill: var(--sk-active); }
  .origin { fill: var(--sk-halo); stroke: var(--sk-geometry); stroke-width: var(--sk-stroke); }
  .origin.hover, .origin.selected { stroke: var(--sk-active); fill: var(--sk-active); }

  .preview { fill: none; stroke: var(--sk-active); stroke-width: var(--sk-stroke); stroke-dasharray: var(--sk-dash); stroke-linecap: round; }
  .preview-point { fill: var(--sk-active); }
  .snap-mark { fill: none; stroke: var(--sk-active); stroke-width: var(--sk-hair); }
  .snap-mark.caught { stroke-width: var(--sk-stroke-active); }
  .snap-text, .dim-text, .frame-label {
    font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: var(--zero);
    paint-order: stroke; stroke: var(--sk-halo); stroke-width: var(--sk-halo-width); stroke-linejoin: round;
  }
  .snap-text { fill: var(--sk-active); }
  .frame-label { fill: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .box { fill: var(--sk-box); stroke: var(--sk-active); stroke-width: var(--sk-hair); }
  .box.crossing { stroke-dasharray: var(--sk-dash); }

  .dim { color: var(--sk-dim); }
  .dim-line { fill: none; stroke: currentColor; stroke-width: var(--sk-hair); }
  .dim-arrow { fill: currentColor; stroke: none; }
  .dim-plate { fill: var(--sk-plate); stroke: none; }  /* breaks the dimension line (and the grid) behind the text */
  .dim-text { fill: currentColor; text-anchor: middle; dominant-baseline: central; }
  .dim.reference { color: var(--muted); }
  .dim.draft .dim-line { stroke-dasharray: var(--sk-dash); }
  .dim.hover, .dim.selected { color: var(--sk-active); }
  .dim.hover .dim-line, .dim.selected .dim-line { stroke-width: var(--sk-stroke); }
  .dim.invalid, .dim.bad { color: var(--sk-bad); }

  .badge-box { fill: var(--panel); stroke: var(--strong-line); stroke-width: var(--sk-hair); }
  .badge-glyph { fill: none; stroke: var(--muted); stroke-width: var(--sk-stroke); stroke-linecap: round; stroke-linejoin: round; }
  .badge-dot { fill: var(--muted); }
  .badge.hover .badge-box, .badge.selected .badge-box { stroke: var(--sk-active); }
  .badge.hover .badge-glyph, .badge.selected .badge-glyph { stroke: var(--sk-active); }
  .badge.hover .badge-dot, .badge.selected .badge-dot { fill: var(--sk-active); }
  .badge.bad .badge-box { stroke: var(--sk-bad); }
  .badge.bad .badge-glyph { stroke: var(--sk-bad); }
  .badge.bad .badge-dot { fill: var(--sk-bad); }

  .editor { position: absolute; width: var(--sk-editor-width); background: var(--panel); border: var(--line-width) solid var(--strong-line); z-index: var(--overlay-z-index); }
  .editor input { display: block; width: var(--full); height: var(--toolbar-step); border: var(--zero); background: transparent; padding: var(--zero) var(--text-inset); font-family: var(--font-code); font-size: var(--font-size-normal); color: var(--text); outline: none; }
  .editor input.invalid { color: var(--color-error); }
  .editor-note { height: var(--row-height); display: flex; align-items: center; padding: var(--zero) var(--text-inset); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-top: var(--line-width) solid var(--line); color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: var(--zero); }
  .editor-note.invalid { color: var(--color-error); }
</style>
