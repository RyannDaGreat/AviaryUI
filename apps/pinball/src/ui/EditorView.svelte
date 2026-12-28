<!--
  EditorView: the table editor. A tool column on the left, the pan/zoom canvas in the middle (the table drawn by the game's own
  renderer, plus the editing overlay), and an inspector on the right (part properties, table properties, rules).
  Props: table (bindable, a normalised table), state (bindable summary for the app: tool, drawing, count, canUndo, canRedo),
  settings, onchange(snapshotFn) (called after each finished edit).
  Instance methods: register(commands) (adds the editor's keys and palette rows, returns the remover), undo(), redo().
  Gestures: select tool: click or box-select parts, drag to move, drag handles to reshape; point tools: click; two-point tools:
  drag (or click for a default length); path tools: click points, Enter or double-click to finish, Escape cancels.
  Space + drag, middle or right drag pans; the wheel zooms.
-->
<script module>
  const histories = new WeakMap();  // table object -> its undo history, so Test play and coming back keeps Undo
</script>

<script>
  import {onMount, untrack} from "svelte";
  import PanZoom from "../lib/PanZoom.svelte";
  import MiniMap from "../lib/MiniMap.svelte";
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import Inspector from "./Inspector.svelte";
  import {World} from "../game/physics.js";
  import {TableRenderer} from "../game/render.js";
  import {validateTable, mirrorPart, clone} from "../game/table.js";
  import {checkRules} from "../game/rules.js";
  import {ask} from "../aviary/javascript/ask.svelte.js";
  import {isTyping} from "../aviary/javascript/commands.js";
  import {TOOLS, toolById, makePart, twoPoints} from "./editor/tools.js";
  import {snapPoint, partHandles, dragHandle, pickPart, translatePart, partBounds, insertPoint, removePoint, nextId, boxFrom, boxesOverlap, fitViewport, zoomAbout, near} from "./editor/geometry.js";
  import {createHistory} from "./editor/history.js";
  import {drawOverlay} from "./editor/overlay.js";

  let {table = $bindable(), state: editState = $bindable(), settings, onchange = () => {}} = $props();

  const PICK_PX = 6;                // a click this close to a part (screen pixels) picks it
  const HANDLE_HIT_PX = 9;          // a click this close to a handle grabs it
  const CLICK_SLOP_PX = 5;          // a drag shorter than this is a click
  const FIT_MARGIN_PX = 28;
  const ZOOM_STEP = 1.25;           // the zoom buttons
  /* No zoom limits of our own (it used to stop at 5% and 2000%). The one bound: a zoom of 0 has no inverse, so pointer
     positions could not be turned back into table units. */
  const MIN_ZOOM = Number.EPSILON, MAX_ZOOM = Infinity;
  const NUDGE = 1, NUDGE_BIG = 10;  // arrow key moves, in table units
  const DUPLICATE_OFFSET = 24;      // a copy sits this far from its original, so it can be seen
  const INSPECTOR_SQUARES = 11;     // the inspector's starting width
  const MIN_CANVAS_SHARE = 0.5;     // on a narrow window the inspector starts at half the width at most: eleven squares would push the canvas off a phone screen
  const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;  // ids are used as names inside rule text and expressions
  const MINIMAP_PX = 96;            // the overview's longest side
  const EMPTY_LIGHTS = new Map();

  let tool = $state("select");
  let spaceDown = $state(false);   // Space held: the next drag pans
  let selection = $state([]);       // ids of the selected parts
  let draft = $state([]);           // points of the path being drawn
  let cursor = $state(null);        // [x, y] of the pointer in table units (snapped), or null
  let vp = $state({zoom: 1, panX: 0, panY: 0});
  let size = $state({w: 0, h: 0});
  let snapOn = $state(true);
  let colliders = $state(false);
  let problems = $state([]);
  let tab = $state("part");
  let version = $state(0);          // bumped whenever the history changes, so the buttons re-read it
  let splits = $state([0.72]);
  let panzoom = $state(), canvas = $state(), area = $state();

  let world, renderer, history, gesture = null, hovered = null, queued = false, known = null, wantFit = false;

  const selected = $derived(selection.map(id => table.parts.find(part => part.id === id)).filter(Boolean));
  const activeTool = $derived(toolById(tool));
  const tolerance = $derived(PICK_PX / vp.zoom);

  // ---- Small helpers ------------------------------------------------------------------------------------------

  const partIndex = id => table.parts.findIndex(part => part.id === id);
  const plain = () => $state.snapshot(table);
  /** Query. The pointer in table units. */
  function worldPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return [(event.clientX - rect.left - vp.panX) / vp.zoom, (event.clientY - rect.top - vp.panY) / vp.zoom];
  }
  /** Pure function. A point snapped to the grid, unless snapping is off or Alt is held. */
  const placed = (point, event) => (snapOn && !event.altKey ? snapPoint(point) : point);
  /** Query. The line the mirror command reflects across. */
  const mirrorAxis = () => (Number.isFinite(table.mirrorAxis) ? table.mirrorAxis : table.width / 2);

  // ---- Drawing --------------------------------------------------------------------------------------------------

  /** Command. Asks for a repaint on the next animation frame (many changes in one frame paint once). */
  function invalidate() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; paint(); });
  }

  /** Command. Rebuilds the world (colliders) from the table after a change, and re-checks the table. */
  function rebuild() {
    try {
      world = new World(plain());
      if (renderer) renderer.setWorld(world); else renderer = new TableRenderer(world, {live: true});
      const rule = checkRules(world.table).filter(problem => problem.level === "error");
      problems = [...validateTable(world.table), ...(rule.length ? [`${rule.length} rule ${rule.length === 1 ? "error" : "errors"}: see the Rules tab`] : [])];
    } catch (error) {
      problems = [error.message];  // shown over the canvas; the last good picture stays
    }
    invalidate();
  }

  /** Command. The ghost part for the current tool and pointer, or null. */
  function ghost() {
    if (!cursor || gesture?.kind === "pan") return null;
    const t = activeTool;
    if (t.mode === "point") return makePart(t, [cursor], table);
    if (t.mode === "two" && gesture?.kind === "two") return makePart(t, twoPoints(gesture.down, cursor, CLICK_SLOP_PX / vp.zoom), table);
    if (t.mode === "path" && draft.length) return makePart(t, [...draft, cursor], table);
    return null;
  }

  /** Command. Draws the table and the overlay. */
  function paint() {
    if (!canvas || !renderer || size.w === 0) return;
    const dpr = devicePixelRatio || 1;
    const [w, h] = [Math.round(size.w * dpr), Math.round(size.h * dpr)];
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ctx = canvas.getContext("2d");
    const style = getComputedStyle(canvas);
    const color = name => style.getPropertyValue(name).trim();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = color("--canvas"); ctx.fillRect(0, 0, w, h);
    const scale = dpr * vp.zoom;
    ctx.setTransform(scale, 0, 0, scale, dpr * vp.panX, dpr * vp.panY);
    renderer.draw(ctx, {lights: EMPTY_LIGHTS, time: 0, scale, lightOverride: () => "on"});
    const marquee = gesture?.kind === "marquee" ? boxFrom(gesture.start, gesture.at ?? gesture.start) : null;
    drawOverlay(ctx, {zoom: vp.zoom, table: world.table, world, colors: {accent: color("--accent"), line: color("--strong-line"), panel: color("--panel")}, snap: snapOn, colliders,
      selected, hovered: hovered && partById(hovered), ghost: ghost(), draft, marquee});
  }

  // ---- View -----------------------------------------------------------------------------------------------------

  /** Command. Fits the whole table in the canvas. */
  function fit() {
    if (size.w === 0) { wantFit = true; return; }
    wantFit = false;
    panzoom.api.setViewport(fitViewport(size.w, size.h, table.width, table.height, FIT_MARGIN_PX));
  }
  /** Command. Zooms about the middle of the canvas. */
  const zoomBy = factor => panzoom.api.setViewport(zoomAbout(vp, factor, size.w / 2, size.h / 2));

  // ---- Editing --------------------------------------------------------------------------------------------------

  /** Command. A change is under way (a drag, typing): redraw and rebuild, but make no undo step yet. */
  function touch() { rebuild(); }

  /** Command. A change is finished: one undo step, and the app autosaves. */
  function commit() {
    if (history.push(JSON.stringify(plain()))) { version++; onchange(plain); }
  }

  /** Command. Adds a part and selects it. */
  function addPart(part) {
    table.parts.push(part);
    selection = [part.id];
    tab = "part";
    touch(); commit();
  }

  /** Command. Replaces a part by id with a new version. */
  function setPart(id, part) { table.parts[partIndex(id)] = part; }

  /** Command. Switches tool; an unfinished path with two or more points is finished first, a shorter one dropped. */
  function setTool(id) {
    if (draft.length >= 2) finishPath(); else draft = [];
    tool = id;
    gesture = null;
    invalidate();
  }

  /** Command. Finishes the path being drawn (Enter, double click, or closing the loop). */
  function finishPath(closed = false) {
    if (draft.length < 2) { draft = []; invalidate(); return; }
    const part = makePart(activeTool, draft, table);
    if (closed && part.type === "wall") part.closed = true;
    draft = [];
    addPart(part);
  }

  /** Command. A click with a path tool. */
  function pathClick(point, raw) {
    if (draft.length >= 3 && activeTool.type === "wall" && near(raw, draft[0], HANDLE_HIT_PX / vp.zoom)) { finishPath(true); return; }
    if (draft.length && near(point, draft.at(-1), CLICK_SLOP_PX / vp.zoom)) return;  // the second click of a double click
    draft = [...draft, point];
    invalidate();
  }

  /** Command. A click with a point tool. The table has one plunger: placing another moves it. */
  function placePoint(point) {
    const t = activeTool;
    const existing = t.type === "plunger" && table.parts.find(part => part.type === "plunger");
    if (existing) { setPart(existing.id, translatePart(existing, point[0] - existing.x, point[1] - existing.y)); selection = [existing.id]; touch(); commit(); return; }
    addPart(makePart(t, [point], table));
  }

  /** Command. Grabs a handle of the one selected part (a plus handle first inserts a point). */
  function grabHandle(part, handle, point, event) {
    let key = handle.key;
    if (key.startsWith("mid:")) {
      const i = Number(key.slice(4));
      setPart(part.id, insertPoint(part, i, [handle.x, handle.y]));
      key = `pt:${i + 1}`;
      touch();
    }
    gesture = {kind: "handle", id: part.id, key, original: clone(partById(part.id)), changed: key !== handle.key};
  }
  const partById = id => table.parts.find(part => part.id === id);

  /** Command. A press with the select tool. */
  function selectDown(event, raw, point) {
    if (selection.length === 1) {
      const part = partById(selection[0]);
      const reach = HANDLE_HIT_PX / vp.zoom;
      const handle = partHandles(part).find(each => Math.hypot(each.x - raw[0], each.y - raw[1]) <= reach);
      if (handle) { grabHandle(part, handle, point, event); return; }
    }
    const hit = pickPart(table.parts, raw[0], raw[1], tolerance);
    if (hit) {
      if (event.shiftKey) selection = selection.includes(hit.id) ? selection.filter(id => id !== hit.id) : [...selection, hit.id];
      else if (!selection.includes(hit.id)) selection = [hit.id];
      tab = "part";
      gesture = {kind: "move", start: raw, originals: selection.map(id => clone(partById(id))), moved: false};
    } else {
      const base = event.shiftKey ? [...selection] : [];
      selection = base;
      gesture = {kind: "marquee", start: raw, base};
    }
    invalidate();
  }

  /** Command. Pointer pressed on the canvas. */
  function pointerDown(event) {
    if (!event.isPrimary) { gesture = null; return; }  // a second finger: the pinch belongs to the zoom
    canvas.setPointerCapture(event.pointerId);
    if (event.button === 1 || event.button === 2 || spaceDown) { gesture = {kind: "pan", sx: event.clientX, sy: event.clientY, from: {...vp}}; return; }
    if (event.button !== 0) return;
    const raw = worldPoint(event), point = placed(raw, event);
    if (activeTool.mode === "select") selectDown(event, raw, point);
    else if (activeTool.mode === "point") placePoint(point);
    else if (activeTool.mode === "two") gesture = {kind: "two", down: point};
    else pathClick(point, raw);
  }

  /** Command. The pointer moved over the canvas. */
  function pointerMove(event) {
    const raw = worldPoint(event), point = placed(raw, event);
    cursor = point;
    const g = gesture;
    if (!g) {
      hovered = activeTool.mode === "select" ? (pickPart(table.parts, raw[0], raw[1], tolerance)?.id ?? null) : null;
    } else if (g.kind === "pan") {
      panzoom.api.setViewport({zoom: g.from.zoom, panX: g.from.panX + event.clientX - g.sx, panY: g.from.panY + event.clientY - g.sy});
    } else if (g.kind === "handle") {
      const angular = ["tip", "dir", "up"].includes(g.key);  // an angle handle follows the pointer exactly; the grid would make angles jump
      const target = angular ? raw : point;
      setPart(g.id, dragHandle(g.original, g.key, target[0], target[1]));
      g.changed = true;
      touch();
    } else if (g.kind === "move") {
      const anchor = partHandles(g.originals[0])[0] ?? {x: g.start[0], y: g.start[1]};
      const target = placed([anchor.x + raw[0] - g.start[0], anchor.y + raw[1] - g.start[1]], event);
      const [dx, dy] = [target[0] - anchor.x, target[1] - anchor.y];
      if (dx || dy) g.moved = true;
      for (const original of g.originals) setPart(original.id, translatePart(original, dx, dy));
      touch();
    } else if (g.kind === "marquee") {
      g.at = raw;
      const box = boxFrom(g.start, raw);
      selection = [...new Set([...g.base, ...table.parts.filter(part => boxesOverlap(partBounds(part), box)).map(part => part.id)])];
    }
    invalidate();
  }

  /** Command. Pointer released. */
  function pointerUp(event) {
    const g = gesture;
    gesture = null;
    if (!g) return;
    if ((g.kind === "handle" && g.changed) || (g.kind === "move" && g.moved)) commit();
    if (g.kind === "two") {
      const point = placed(worldPoint(event), event);
      addPart(makePart(activeTool, twoPoints(g.down, point, CLICK_SLOP_PX / vp.zoom), table));
    }
    invalidate();
  }

  /**
   * Command. Double click: finishes a path being drawn, or removes the point of the selected wall or ramp that is under the pointer.
   * (A pointer event always reports detail 0, so the count cannot be read at the press; the browser's own double click event is used.)
   */
  function doubleClick(event) {
    if (activeTool.mode === "path") { finishPath(); return; }
    if (selection.length !== 1) return;
    const part = partById(selection[0]);
    const raw = worldPoint(event);
    const handle = partHandles(part).find(each => each.key.startsWith("pt:") && Math.hypot(each.x - raw[0], each.y - raw[1]) <= HANDLE_HIT_PX / vp.zoom);
    if (!handle) return;
    setPart(part.id, removePoint(part, Number(handle.key.slice(3))));
    touch(); commit();
  }

  // ---- Commands on the selection --------------------------------------------------------------------------------

  /** Command. Deletes the selected parts. */
  function deleteSelected() {
    table.parts = table.parts.filter(part => !selection.includes(part.id));
    selection = [];
    touch(); commit();
  }

  /** Command. Adds copies of the selected parts, built by `make(part)`, and selects the copies. */
  function addCopies(make) {
    const ids = [];
    for (const part of selected.map(each => clone(each))) {
      const copy = make(part);
      copy.id = nextId(table.parts, copy.type);
      table.parts.push(copy);
      ids.push(copy.id);
    }
    selection = ids;
    touch(); commit();
  }
  const duplicate = () => addCopies(part => translatePart(part, DUPLICATE_OFFSET, DUPLICATE_OFFSET));
  const mirror = () => addCopies(part => mirrorPart(part, mirrorAxis()));

  /** Command. Moves the selected parts by whole units (arrow keys). */
  function nudge(dx, dy) {
    for (const part of selected.map(each => clone(each))) setPart(part.id, translatePart(part, dx, dy));
    touch(); commit();
  }

  /** Command. A live change of one field of the selected part (typing, a colour drag). */
  function liveField(key, value) {
    const part = selected[0];
    const next = {...clone(part), [key]: value};
    if (part.type === "flipper" && key === "side") { next.rest = 180 - part.rest; next.up = 180 - part.up; }  // the other side's flipper swings the mirrored way
    setPart(part.id, next);
    touch();
  }

  /** Command. Renames the selected part's id (it must be a name, and unique). A refused id is explained and the old one stays. */
  async function rename(id) {
    const part = selected[0];
    if (id === part.id) return;
    const reason = !ID_PATTERN.test(id) ? "An id starts with a letter and then has only letters, digits and the _ sign (rules use ids as names)." : partById(id) ? `Another part already has the id "${id}".` : "";
    if (reason) { await ask("Id not changed", reason, [{value: "ok", label: "OK"}]); touch(); return; }
    setPart(part.id, {...clone(part), id});
    selection = [id];
    touch(); commit();
  }

  /** Command. Sets a table field by a path such as "theme.bg.0" (the inspector's TABLE tab). */
  function setTable(path, value) {
    const keys = path.split(".");
    const last = keys.pop();
    keys.reduce((node, key) => node[key], table)[last] = value;
    touch();
  }

  /** Command. The rule editor produced a new rules object. */
  function setRules(rules) {
    table.rules = rules;
    touch(); commit();
  }

  /** Command. An inspector button. */
  function partAction(name) { ({duplicate, mirror, delete: deleteSelected})[name](); }

  // ---- History --------------------------------------------------------------------------------------------------

  /** Command. Shows a snapshot from the history. */
  function restore(snapshot) {
    table = JSON.parse(snapshot);
    known = table;
    histories.set(table, history);
    selection = selection.filter(id => partById(id));
    draft = [];
    version++;
    rebuild();
    onchange(plain);
  }
  export function undo() { const snapshot = history.undo(); if (snapshot) restore(snapshot); }
  export function redo() { const snapshot = history.redo(); if (snapshot) restore(snapshot); }

  // ---- Keys and commands ----------------------------------------------------------------------------------------

  /** Command. Adds the editor's commands (tool keys, undo, delete, ...) to the app's registry. Returns the remover. */
  export function register(registry) {
    const editing = context => context.view === "edit";
    const hasSelection = context => editing(context) && context.edit.count > 0 && !context.edit.drawing;
    const drawing = context => editing(context) && context.edit.drawing;
    return registry.register(
      ...TOOLS.map(each => ({id: `tool-${each.id}`, label: each.label, group: "Tool", icon: each.icon, keys: [each.key], hint: false, when: editing, state: context => context.edit.tool === each.id, run: () => setTool(each.id)})),
      {id: "undo", label: "Undo", group: "Edit", icon: "mdi:undo", keys: ["Mod", "Z"], hint: "Undo", when: editing, enabled: context => context.edit.canUndo, run: undo},
      {id: "redo", label: "Redo", group: "Edit", icon: "mdi:redo", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], hint: false, when: editing, enabled: context => context.edit.canRedo, run: redo},
      {id: "delete", label: "Delete selection", group: "Edit", icon: "mdi:delete-outline", keys: ["Delete"], aliases: [["Backspace"]], hint: "Delete", when: hasSelection, run: deleteSelected},
      {id: "duplicate", label: "Duplicate selection", group: "Edit", icon: "mdi:content-duplicate", keys: ["Mod", "D"], hint: "Copy", when: hasSelection, run: duplicate},
      {id: "mirror", label: "Mirror selection left-right", group: "Edit", icon: "mdi:flip-horizontal", keys: ["H"], hint: "Mirror", when: hasSelection, run: mirror},
      {id: "selectAll", label: "Select all parts", group: "Edit", icon: "mdi:select-all", keys: ["Mod", "A"], hint: false, when: editing, run: () => { selection = table.parts.map(part => part.id); invalidate(); }},
      ...[["Left", -1, 0], ["Right", 1, 0], ["Up", 0, -1], ["Down", 0, 1]].map(([name, dx, dy]) => ({id: `nudge${name}`, label: `Move ${name.toLowerCase()}`, group: "Edit", keys: [`Arrow${name}`], hint: false, palette: false, when: hasSelection,
        run: () => nudge(dx * NUDGE, dy * NUDGE)})),
      ...[["Left", -1, 0], ["Right", 1, 0], ["Up", 0, -1], ["Down", 0, 1]].map(([name, dx, dy]) => ({id: `nudgeBig${name}`, label: `Move ${name.toLowerCase()} by ten`, group: "Edit", keys: ["Shift", `Arrow${name}`], hint: false, palette: false, when: hasSelection, run: () => nudge(dx * NUDGE_BIG, dy * NUDGE_BIG)})),
      {id: "finishPath", label: "Finish the path", group: "Draw", icon: "mdi:check", keys: ["Enter"], hint: "Finish", when: drawing, run: () => finishPath()},
      {id: "backPoint", label: "Remove the last point", group: "Draw", keys: ["Backspace"], hint: "Back", when: drawing, run: () => { draft = draft.slice(0, -1); invalidate(); }},
      {id: "cancel", label: "Cancel, or deselect", group: "Draw", keys: ["Escape"], hint: context => (context.edit.drawing ? "Cancel" : context.edit.count ? "Deselect" : "Select tool"),
        when: context => editing(context) && (context.edit.drawing || context.edit.count > 0 || context.edit.tool !== "select"),
        run: context => { if (context.edit.drawing) draft = []; else if (context.edit.count) selection = []; else tool = "select"; gesture = null; invalidate(); }},
      {id: "fit", label: "Fit the table in the view", group: "View", icon: "mdi:fit-to-screen-outline", keys: ["0"], hint: "Fit", when: editing, run: fit},
      {id: "snap", label: "Snap to grid", group: "View", icon: "mdi:grid", keys: ["Shift", "G"], hint: false, when: editing, state: () => snapOn, run: () => { snapOn = !snapOn; invalidate(); }},
      {id: "colliders", label: "Show colliders", group: "View", icon: "mdi:cube-scan", keys: ["Shift", "C"], hint: false, when: editing, state: () => colliders, run: () => { colliders = !colliders; invalidate(); }},
    );
  }

  // ---- Wiring ---------------------------------------------------------------------------------------------------

  $effect(() => {  // a different table was handed in: its own history, no selection, fit to the view
    const current = table;
    untrack(() => {
      if (current === known) return;
      known = current;
      history = histories.get(current) ?? createHistory(JSON.stringify($state.snapshot(current)));
      histories.set(current, history);
      selection = []; draft = []; gesture = null;
      version++;
      rebuild();
      fit();
    });
  });

  $effect(() => {  // the summary the app's bars and shortcut bar read
    version;
    editState = {tool, drawing: draft.length > 0, count: selection.length, canUndo: history?.canUndo() ?? false, canRedo: history?.canRedo() ?? false};
  });

  $effect(() => { settings.mode; settings.family; untrack(invalidate); });  // colours changed
  $effect(() => { snapOn; colliders; selection; draft; tool; vp; untrack(invalidate); });

  onMount(() => {
    const observer = new ResizeObserver(([entry]) => {
      size = {w: Math.floor(entry.contentRect.width), h: Math.floor(entry.contentRect.height)};
      if (wantFit) queueMicrotask(fit);
      invalidate();
    });
    observer.observe(area);
    const step = parseFloat(getComputedStyle(area).getPropertyValue("--toolbar-height")) - 1;
    splits = [Math.max(MIN_CANVAS_SHARE, 1 - (INSPECTOR_SQUARES * step) / area.closest(".split").clientWidth)];
    const keydown = event => { if (event.code === "Space" && !isTyping(event.target) && !event.target.closest?.("button, a")) { spaceDown = true; event.preventDefault(); } };
    const keyup = event => { if (event.code === "Space") spaceDown = false; };
    addEventListener("keydown", keydown); addEventListener("keyup", keyup);
    return () => { observer.disconnect(); removeEventListener("keydown", keydown); removeEventListener("keyup", keyup); };
  });
</script>

<div class="editor">
  <div class="tools joined-controls" role="toolbar" aria-label="Tools" aria-orientation="vertical">
    {#each TOOLS as each}
      <button class="theme-control tool" class:chosen={tool === each.id} type="button" aria-label={each.label} aria-pressed={tool === each.id} title="{each.label} ({each.key})" onclick={() => setTool(each.id)}><iconify-icon icon={each.icon}></iconify-icon></button>
    {/each}
  </div>

  <div class="split">
    <SplitPane orientation="horizontal" bind:splits snapFrom="end">
      {#snippet children(index)}
        {#if index === 0}
          <div class="canvas-column">
            <div class="theme-toolbar" aria-label="View tools">
              <button class="icon-button theme-control" type="button" aria-label="Fit the table" onclick={fit}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Zoom in" onclick={() => zoomBy(ZOOM_STEP)}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Zoom out" onclick={() => zoomBy(1 / ZOOM_STEP)}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Snap to grid" aria-pressed={snapOn} class:chosen={snapOn} onclick={() => { snapOn = !snapOn; }}><iconify-icon icon="mdi:grid"></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Show colliders" aria-pressed={colliders} class:chosen={colliders} onclick={() => { colliders = !colliders; }}><iconify-icon icon="mdi:cube-scan"></iconify-icon></button>
              <span class="bar-readout sq-3">{cursor ? `${Math.round(cursor[0])}, ${Math.round(cursor[1])}` : ""}</span>
              <span class="bar-readout sq-2">{Math.round(vp.zoom * 100)}%</span>
              <span class="bar-text bar-fill problems" class:bad={problems.length > 0} role="status">{problems.join(". ")}</span>
            </div>
            <div class="canvas-area" bind:this={area}>
              <PanZoom bind:this={panzoom} notchZoom minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} onviewport={next => { vp = next; }}>
                {#snippet children()}
                  <div class="surface" role="application" aria-label="Table canvas" tabindex="-1" style:cursor={spaceDown ? "grab" : activeTool.mode === "select" ? "default" : "crosshair"}
                    onpointerdown={pointerDown} onpointermove={pointerMove} onpointerup={pointerUp} onpointercancel={pointerUp} ondblclick={doubleClick} oncontextmenu={event => event.preventDefault()}
                    onpointerleave={() => { cursor = null; hovered = null; invalidate(); }}>
                    <canvas bind:this={canvas} aria-hidden="true" style:width="{size.w}px" style:height="{size.h}px"></canvas>
                  </div>
                {/snippet}
              </PanZoom>
              <div class="minimap"><MiniMap viewport={vp} containerWidth={size.w} containerHeight={size.h} maxSize={MINIMAP_PX} worldBounds={{x: 0, y: 0, w: table.width, h: table.height}} /></div>
            </div>
          </div>
        {:else}
          <Inspector {table} {selected} bind:tab onlive={liveField} oncommit={commit} onaction={partAction} onrename={rename} ontable={setTable} onrules={setRules} />
        {/if}
      {/snippet}
    </SplitPane>
  </div>
</div>

<style>
  .editor { flex: 1; min-width: var(--zero); display: flex; background: var(--panel); }
  .split { flex: 1; min-width: var(--zero); position: relative; }
  .canvas-column { display: flex; flex-direction: column; height: var(--full); min-width: var(--zero); }
  .canvas-area { flex: 1; min-height: var(--zero); position: relative; background: var(--canvas); margin-top: calc(-1 * var(--line-width)); }
  .surface { width: var(--full); height: var(--full); touch-action: none; }
  canvas { display: block; pointer-events: none; }
  .minimap { position: absolute; right: var(--space-medium); bottom: var(--space-medium); pointer-events: none; border: var(--line-width) solid var(--strong-line);
    --minimap-bg: var(--panel); --minimap-world-fill: var(--background); --minimap-world-stroke: var(--line);
    --minimap-viewport-fill: color-mix(in srgb, var(--accent) 14%, transparent); --minimap-viewport-stroke: var(--accent); }
  .problems.bad { color: var(--color-error); }

  /* The tool column: two squares wide, buttons share single one-pixel strokes (it is not a bar, so the theme's bar joins do not apply). */
  .tools { flex: none; width: calc(2 * var(--toolbar-step) + var(--line-width)); display: flex; flex-wrap: wrap; align-content: flex-start; background: var(--panel); box-shadow: inset calc(-1 * var(--line-width)) var(--zero) var(--line); }
  .tools :global(.tool) { width: var(--toolbar-height); height: var(--toolbar-height); flex: none; display: flex; align-items: center; justify-content: center; padding: var(--zero); }
  .tools :global(.tool:nth-child(n + 3)) { margin-top: calc(-1 * var(--line-width)); }
  :global(:root body) .tools :global(.tool:nth-child(odd)) { margin-left: var(--zero); }
  :global(:root body) .tools :global(.tool:nth-child(even)) { margin-left: calc(-1 * var(--line-width)); }
  .tools :global(.tool.chosen), :global(.theme-toolbar .chosen) { background: var(--accent); color: var(--accent-contrast); }
</style>
