<script>
  /**
   * The 3D breadboard editor: shows project.breadboard and turns pointer actions into edit events. It never edits the project itself.
   * Tools: "select" (click selects, drag moves a part), "place" (click puts down the armed part), "wire" (click a hole, then a second hole).
   * Props: breadboard (plain snapshot), selected (uids), tool, armed ({symbol, rot, span}), wireColor, analysis (analyzeBreadboard result), pinned (strip ids kept lit).
   * Events: onplace(symbol, placement), onmove(uid, placement), onwire(a, b), onselect(uid|null), onnotice(text).
   * Exposes: setView('top'|'angled'), getScene().
   */
  import {onMount} from "svelte";
  import {BreadboardScene} from "./bbScene.js";
  import {placeLegs, checkPlacement} from "./bbCatalogue.js";
  import {netHoleSets, holePosition, cellPosition, stripOf, usedHoles, DEFAULT_COLUMNS} from "./bbGeometry.js";
  import {describeHole, describePart, describeWire} from "./bbDescribe.js";

  let {breadboard, selected = [], tool = "select", armed = null, wireColor = "yellow", analysis, pinned = [], onplace, onmove, onwire, onselect, onnotice} = $props();

  const CLICK_PX = 4;  // pointer travel below which a press and release is a click, not the start of a drag or an orbit
  const TIP_GAP_PX = 16;  // distance of the hover card from the pointer
  const TIP_WIDTH_PX = 340;  // room kept at the right edge for a hover card (its widest is 14 squares, wrapped text is usually narrower)
  const SELECT_BUTTON = 0;
  const THEME_DELAY_MS = 80;  // the page applies a new colour family a moment after the property changes

  let host = $state(null), scene = $state.raw(null), failure = $state("");
  let tip = $state(null);  // {title, text, x, y}
  let wireFrom = $state(null);  // hole id of the first end of a wire being drawn
  let drag = null;  // {uid, grab: {gx, gz}, part, moved, down: {x, y}} while a part is being dragged
  let press = null;  // {x, y, hit} between pointer down and up
  let last = null;  // last pointer position {x, y} in client pixels
  let moveResult = null;  // the placement a drag would make right now: {ok, placement, message}

  const columns = $derived(breadboard.columns ?? DEFAULT_COLUMNS);
  const taken = $derived(usedHoles(breadboard));

  /** Query. The net a strip is on, by name, or null when nothing is plugged into it. */
  const netNameOfHole = hole => analysis.nets.find(n => n.strips.includes(stripOf(hole)))?.name ?? null;

  /**
   * Query. What placing a part with one leg on a cell would do: the placement, whether it is legal, and a plain-words message.
   * @returns {{ok: boolean, placement: object, message: string, legs: object[]}}
   */
  function tryPlace(symbol, cell, {rot, span}, ignoreUid = null) {
    const placement = placeLegs(symbol, cell, {rot, span, columns});
    const legs = placement.cells.map(c => { const [x, z] = cellPosition(c.gx, c.gz); return {pin: c.pin, x, z}; });
    if (!placement.ok) return {ok: false, placement, message: placement.error, legs};
    const problems = checkPlacement(breadboard, placement.legs, ignoreUid);
    return {ok: problems.length === 0, placement, message: problems[0] ?? "", legs};
  }

  /** Command. Redraw the ghost and the hole highlights for the pointer at its last position. */
  function refresh() {
    if (!scene || !last) return;
    const board = scene.pickBoard(last.x, last.y);
    if (drag?.moved) return showMove(board);
    if (tool === "place" && armed) return showPlace(board);
    if (tool === "wire") return showWire(board);
    return showHover(board);
  }

  /** Command. Place tool: ghost of the armed part, tip with the reason when it does not fit. */
  function showPlace(board) {
    scene.setHover(null);
    if (!board) { scene.setGhost(null); scene.setHighlight(pinned, []); tip = null; return; }
    const result = tryPlace(armed.symbol, board.cell, armed);
    const part = {symbol: armed.symbol, value: "", pose: {rot: result.ok ? result.placement.pose.rot : armed.rot ?? 0, span: result.ok ? result.placement.pose.span : armed.span}, legs: result.legs};
    part.value = armed.value ?? "";
    scene.setGhost({kind: "part", part, ok: result.ok});
    const holes = result.ok ? result.placement.legs.map(l => l.hole) : [];
    scene.setHighlight(holes.flatMap(h => netHoleSets(breadboard, h).strip), []);
    tip = result.ok ? {title: "Click to place", text: "R turns it, Esc stops.", x: last.x, y: last.y} : {title: "Cannot place here", text: result.message, x: last.x, y: last.y};
    moveResult = result;
  }

  /** Command. Drag of a placed part: ghost at the target. */
  function showMove(board) {
    if (!board) return;
    const {part, grab} = drag, pose = part.pose;
    const target = {gx: pose.gx + board.cell.gx - grab.gx, gz: pose.gz + board.cell.gz - grab.gz};
    const result = tryPlace(part.symbol, target, {rot: pose.rot, span: pose.span}, part.uid);
    moveResult = result;
    scene.setGhost({kind: "part", part: {symbol: part.symbol, value: part.value, pose: {rot: result.ok ? result.placement.pose.rot : pose.rot, span: result.ok ? result.placement.pose.span : pose.span}, legs: result.legs}, ok: result.ok});
    tip = result.ok ? null : {title: "Cannot move here", text: result.message, x: last.x, y: last.y};
  }

  /** Command. Wire tool: ghost wire from the first hole to the pointer. */
  function showWire(board) {
    scene.setHover(null);
    const hole = board?.hole ?? null;
    if (wireFrom) {
      const to = hole ? holePosition(hole) : board?.mm;
      const problem = hole ? wireProblem(wireFrom, hole) : "";
      scene.setGhost(to ? {kind: "wire", a: wireFrom, to, color: wireColor, ok: !problem && Boolean(hole)} : {kind: "wire", a: wireFrom, to: null, color: wireColor, ok: true});
      tip = hole && problem ? {title: "Cannot join these holes", text: problem, x: last.x, y: last.y} : {title: "Click the second hole", text: "The wire joins the two strips.", x: last.x, y: last.y};
    } else {
      scene.setGhost(null);
      tip = hole ? {title: `Click hole ${hole} to start a wire`, text: taken.has(hole) ? `That hole already holds ${taken.get(hole).what}: pick an empty one.` : "Then click a second hole.", x: last.x, y: last.y} : null;
    }
    const sets = hole ? netHoleSets(breadboard, hole) : {strip: [], net: []};
    scene.setHighlight(sets.strip, sets.net);
  }

  /** Query. Why a wire cannot go from a to b, in plain words ("" when it can). */
  function wireProblem(a, b) {
    if (a === b) return "Pick a different hole for the second end.";
    if (taken.has(b)) return `Hole ${b} already holds ${taken.get(b).what}.`;
    return "";
  }

  /** Command. Select tool: tint what is under the pointer, show its card, light up its strips. */
  function showHover(board) {
    scene.setGhost(null);
    const hit = scene.pickObject(last.x, last.y);
    if (hit) {
      scene.setHover(hit);
      const part = breadboard.parts.find(p => p.uid === hit.uid), wire = breadboard.wires.find(w => w.uid === hit.uid);
      const holes = (part ? part.legs.map(l => l.hole) : [wire.a, wire.b]);
      scene.setHighlight(holes.flatMap(h => netHoleSets(breadboard, h).strip), []);
      tip = {...(part ? describePart(part) : describeWire(wire)), x: last.x, y: last.y};
      return;
    }
    scene.setHover(null);
    const hole = board?.hole;
    if (!hole) { scene.setHighlight(pinned, []); tip = null; return; }
    const sets = netHoleSets(breadboard, hole);
    scene.setHighlight(sets.strip, sets.net);
    tip = {...describeHole(breadboard, hole, netNameOfHole(hole)), x: last.x, y: last.y};
  }

  /** Command. Pointer down: remember where, and start a part drag when the select tool presses a part. */
  function down(event) {
    last = {x: event.clientX, y: event.clientY};
    if (event.button !== SELECT_BUTTON) return;
    const hit = tool === "select" ? scene.pickObject(event.clientX, event.clientY) : null;
    press = {x: event.clientX, y: event.clientY, hit};
    if (hit?.kind === "part") {
      const part = breadboard.parts.find(p => p.uid === hit.uid), board = scene.pickBoard(event.clientX, event.clientY);
      scene.controls.enabled = false;  // the press belongs to the part, not to the camera
      scene.canvas.setPointerCapture(event.pointerId);  // so the release is seen even outside the canvas
      drag = {part, grab: board?.cell ?? {gx: part.pose.gx, gz: part.pose.gz}, moved: false};
      onselect?.(hit.uid);
    }
  }

  /** Command. Pointer move: update drags and the hover. */
  function move(event) {
    last = {x: event.clientX, y: event.clientY};
    if (drag && !drag.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) > CLICK_PX) drag.moved = true;
    if (event.buttons && !drag) { tip = null; scene.setHover(null); return; }  // orbiting or panning: no cards
    refresh();
  }

  /** Command. Pointer up: finish a drag, or treat a short press as a click. */
  function up(event) {
    last = {x: event.clientX, y: event.clientY};
    scene.controls.enabled = true;
    const wasClick = press && Math.hypot(event.clientX - press.x, event.clientY - press.y) <= CLICK_PX && event.button === SELECT_BUTTON;
    const finished = drag;
    drag = null;
    if (finished?.moved) {
      scene.setGhost(null);
      if (moveResult?.ok) onmove?.(finished.part.uid, moveResult.placement); else if (moveResult) onnotice?.(moveResult.message);
    } else if (wasClick) click(event, press.hit);
    press = null;
    refresh();
  }

  /** Command. A click: select, place or wire depending on the tool. */
  function click(event, hit) {
    const board = scene.pickBoard(event.clientX, event.clientY);
    if (tool === "select") { if (!hit) onselect?.(null); return; }
    if (tool === "place" && armed && board) {
      const result = tryPlace(armed.symbol, board.cell, armed);
      if (result.ok) onplace?.(armed.symbol, result.placement); else onnotice?.(result.message);
    } else if (tool === "wire" && board?.hole) {
      if (!wireFrom) { if (taken.has(board.hole)) onnotice?.(`Hole ${board.hole} already holds ${taken.get(board.hole).what}. Pick an empty hole.`); else wireFrom = board.hole; return; }
      const problem = wireProblem(wireFrom, board.hole);
      if (problem) { onnotice?.(problem); return; }
      const a = wireFrom;
      wireFrom = null;
      onwire?.(a, board.hole);
    }
  }

  /** Command. Pointer left the canvas: no hover. */
  function leave() { last = null; tip = null; scene?.setHover(null); scene?.setHighlight(pinned, []); if (!wireFrom) scene?.setGhost(null); }

  export const setView = name => scene?.setView(name);
  export const getScene = () => scene;
  /** Command. Forget the wire being drawn (Escape). */
  export const cancelWire = () => { wireFrom = null; scene?.setGhost(null); };

  onMount(() => {
    try { scene = new BreadboardScene(host); } catch (error) { failure = error.message; return undefined; }
    const resizer = new ResizeObserver(() => scene.resize());
    resizer.observe(host);
    const canvas = scene.canvas;
    canvas.addEventListener("pointerdown", down, true);  // capture: runs before the orbit controls see the press
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("contextmenu", e => e.preventDefault());
    if (new URLSearchParams(location.search).has("bbdebug")) window.__bbScene = scene;  // test hook: puppeteer reads hole positions from it
    return () => {
      resizer.disconnect();
      canvas.removeEventListener("pointerdown", down, true);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointerleave", leave);
      if (window.__bbScene === scene) delete window.__bbScene;
      scene.dispose();
      scene = null;
    };
  });

  $effect(() => { if (scene) { scene.setBreadboard(breadboard); scene.setSelection(selected); } });
  $effect(() => { if (scene && !last) scene.setHighlight(pinned, []); });
  $effect(() => { void tool; void armed; void wireColor; void breadboard; if (tool !== "wire") wireFrom = null; refresh(); });
  $effect(() => {
    void document.documentElement.dataset.theme; void document.documentElement.dataset.family;
    const timer = setTimeout(() => scene?.refreshTheme(), THEME_DELAY_MS);
    return () => clearTimeout(timer);
  });

  /**
   * Pure function. Where the hover card sits inside the host: beside the pointer, kept inside the right edge.
   * @example cardStyle({x: 100, y: 50}, {left: 10, top: 10, width: 800, height: 600}) // 'left: 106px; top: 56px'
   */
  function cardStyle(at, rect) {
    return `left: ${Math.min(at.x - rect.left + TIP_GAP_PX, rect.width - TIP_WIDTH_PX)}px; top: ${Math.max(0, at.y - rect.top + TIP_GAP_PX)}px`;
  }
</script>

<div class="bb3d" bind:this={host} role="application" aria-label="Breadboard">
  {#if failure}<p class="failure" role="alert">{failure}</p>{/if}
  {#if tip && host}
    <div class="tooltip-3d" role="status" style={cardStyle(tip, host.getBoundingClientRect())}><b>{tip.title}</b>{tip.text}</div>
  {/if}
</div>

<style>
  .bb3d { position: absolute; inset: var(--zero); background: var(--canvas); overflow: hidden; }
  .failure { position: absolute; inset: var(--zero); display: flex; align-items: center; justify-content: center; margin: var(--zero); padding: var(--space-large); text-align: center; color: var(--color-error); }
</style>
