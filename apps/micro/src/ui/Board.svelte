<!--
  Board: the interactive breadboard canvas. A parts palette on the left, the pan/zoom canvas (SvelteLib PanZoom) on the right.
  Pointer rules (no tool modes): drag from a hole or pin = new wire; drag a part's body = move it; click a part = select it;
  a push button is pressed while the pointer is down on it; drag a potentiometer's knob (or any empty spot of it) up/down to turn it;
  drag empty canvas = pan; wheel = zoom; R rotates the selected part; Delete removes the selection.
-->
<script>
  import PanZoom from "../lib/PanZoom.svelte";
  import MiniMap from "../lib/MiniMap.svelte";
  import BoardSvg from "./BoardSvg.svelte";
  import {project, checkpoint} from "../state/project.svelte.js";
  import {buildNets, worldPins, worldBounds, partDef, fullProps, pointKey, nextId, PART_TYPES, PALETTE_ORDER, WIRE_COLORS} from "../parts/catalog.js";
  import {distanceToWire, inRect, unionRects} from "./geometry.js";

  let {states = {}, mcu = null, serialActivity = {tx: false, rx: false}, selection = $bindable(null), placing = $bindable(null), onprop = () => {}, wireColor = $bindable(WIRE_COLORS[0])} = $props();

  const UNIT_PX = 12;  // pixels per grid unit at zoom 1
  const MIN_ZOOM = Number.EPSILON;  // zoom 0 has no inverse; the top is PanZoom's default (1e6), far past where float32 SVG coordinates break up
  const TERMINAL_RADIUS = 0.42;  // grid units: how close to a hole or pin the pointer must be to grab it
  const WIRE_HIT = 0.4;  // grid units
  const END_HIT = 0.7;  // grid units: grab radius of a selected wire's end
  const DRAG_START_PX = 4;  // pointer travel before a press becomes a drag
  const KNOB_DRAG_PX = 160;  // vertical pointer travel for a full turn of a potentiometer
  const FIT_PAD = 2;  // grid units of margin when fitting the view
  const MINIMAP_SIZE = 120;  // longest side of the overview, px
  const MINIMAP_CANVAS_SHARE = 0.3;  // the overview never takes more than this share of the shorter canvas side
  const ICONS = {led: "mdi:led-on", rgb_led: "mdi:led-variant-on", resistor: "mdi:resistor", button: "mdi:gesture-tap-button", pot: "mdi:knob", buzzer: "mdi:volume-high",
    seg7: "mdi:numeric-8-box-outline", lcd16x2: "mdi:monitor", servo: "mdi:rotate-3d-variant", neopixel: "mdi:led-strip-variant", tmp36: "mdi:thermometer", hcsr04: "mdi:ruler"};

  let pz = $state(), surface = $state(), width = $state(0), height = $state(0), viewport = $state({zoom: 1, panX: 0, panY: 0});
  let drawing = $state(null), ghostAt = $state(null), hover = $state(null);
  let drag = null, paletteDrag = false, pressedButton = null;

  const circuit = $derived(project.circuit);
  const terminals = $derived.by(() => {
    const map = new Map();
    for (const part of circuit.parts) for (const pin of worldPins(part)) {
      const key = pointKey(pin.x, pin.y);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push({part, pin: pin.name});
    }
    for (const wire of circuit.wires) for (const point of [wire.a, wire.b]) if (!map.has(pointKey(...point))) map.set(pointKey(...point), []);
    return map;
  });
  const nets = $derived(buildNets(circuit));
  const netPoints = $derived.by(() => {
    if (!hover || drag) return [];
    const net = nets.netAtPoint(hover.point[0], hover.point[1]);
    return net < 0 ? [] : nets.nets[net].points.map(key => key.split(",").map(Number));
  });
  const ghost = $derived(placing && ghostAt ? {type: placing, x: ghostAt[0], y: ghostAt[1], rot: 0, props: {}} : null);
  const transform = $derived(`translate(${viewport.panX} ${viewport.panY}) scale(${viewport.zoom * UNIT_PX})`);
  const worldBox = $derived.by(() => {
    const rects = circuit.parts.map(worldBounds);
    return rects.length ? unionRects(rects) : {x: 0, y: 0, w: 1, h: 1};
  });

  /** Query. Grid position (fractional) under a pointer event. */
  function worldAt(event) {
    const rect = surface.getBoundingClientRect();
    const w = pz.actions.screenToWorld(event.clientX - rect.left, event.clientY - rect.top);
    return [w.x / UNIT_PX, w.y / UNIT_PX];
  }

  /** Query. The grid point of a terminal (hole, pin or wire end) near world position p, or null. */
  function terminalAt(p) {
    const gx = Math.round(p[0]), gy = Math.round(p[1]);
    return Math.hypot(p[0] - gx, p[1] - gy) <= TERMINAL_RADIUS && terminals.has(pointKey(gx, gy)) ? [gx, gy] : null;
  }

  /** Query. A readable name of the terminal at a grid point, e.g. "Uno board D13", "Breadboard e12". */
  function terminalLabel(point) {
    const owners = terminals.get(pointKey(...point)) ?? [];
    const names = owners.map(({part, pin}) => `${partDef(part.type).name} ${pin}`);
    return names.length ? names.join(" + ") : "wire end";
  }

  /** Query. The top-most part whose box contains p. Boards count only with `boards` (and only when no other part matches). */
  function partAt(p, {boards = true} = {}) {
    const isBoard = part => PART_TYPES[part.type].category === "Board";
    const hits = circuit.parts.filter(part => inRect(p, worldBounds(part)));
    return hits.findLast(part => !isBoard(part)) ?? (boards ? hits.find(isBoard) : undefined);
  }

  /** Query. The wire nearest p within WIRE_HIT, or undefined. */
  function wireAt(p) {
    return circuit.wires.find(wire => distanceToWire(p, wire.a, wire.b) <= WIRE_HIT);
  }

  /** Command. Adds a part of `type` at grid point (x, y) and selects it. */
  function addPart(type, x, y) {
    checkpoint();
    const id = nextId(circuit.parts, type);
    circuit.parts.push({id, type, x, y, rot: 0, props: {}});
    selection = {kind: "part", id};
  }

  /** Command. Adds a wire between two grid points with the current wire colour. */
  function addWire(a, b) {
    checkpoint();
    const id = nextId(circuit.wires, "w");
    circuit.wires.push({id, a: [...a], b: [...b], color: wireColor});
    selection = {kind: "wire", id};
  }

  /** Command. Wire ends that sit on pins of `part` (so they follow it when it moves): [{wire, end: "a" | "b"}]. */
  function wireEndsOnPart(part) {
    const keys = new Set(worldPins(part).map(pin => pointKey(pin.x, pin.y)));
    return circuit.wires.flatMap(wire => ["a", "b"].filter(end => keys.has(pointKey(...wire[end]))).map(end => ({wire, end})));
  }

  /** Command. Press on the surface: decides what the gesture is (see the header comment). */
  function pointerDown(event) {
    if (event.button === 1 || event.button === 2) return startPan(event);
    if (event.button !== 0) return;
    surface.setPointerCapture(event.pointerId);
    const p = worldAt(event);
    const start = {x: event.clientX, y: event.clientY};
    if (placing) {
      const at = ghostAt ?? [Math.round(p[0]), Math.round(p[1])];
      addPart(placing, at[0], at[1]);
      if (!event.shiftKey) placing = null;
      return;
    }
    const selectedWire = selection?.kind === "wire" ? circuit.wires.find(w => w.id === selection.id) : null;
    if (selectedWire) {
      for (const end of ["a", "b"]) {
        if (Math.hypot(p[0] - selectedWire[end][0], p[1] - selectedWire[end][1]) <= END_HIT) { checkpoint(); drag = {kind: "wire-end", wire: selectedWire, end}; return; }
      }
    }
    const terminal = terminalAt(p);
    if (terminal) {
      drawing = {a: terminal, b: terminal, color: wireColor, snap: null};
      drag = {kind: "draw", start, under: partAt(p, {boards: false})};  // a click without a drag selects the part that covers this hole
      return;
    }
    const part = partAt(p, {boards: false});
    if (part) return pressPart(part, p, start);
    const wire = wireAt(p);  // wires are drawn over the boards, so they win against a board under them
    if (wire) { selection = {kind: "wire", id: wire.id}; return; }
    const board = partAt(p);
    if (board) return pressPart(board, p, start);
    selection = null;
    startPan(event);
  }

  /** Command. Press on a part: a button closes, a potentiometer turns, anything else is selected and may be moved. */
  function pressPart(part, p, start) {
    selection = {kind: "part", id: part.id};
    if (part.type === "button") {
      part.props.pressed = true;
      pressedButton = part;
      onprop(part.id, "pressed", true);
      drag = {kind: "press"};
      return;
    }
    if (part.type === "pot") {
      drag = {kind: "knob", part, y: start.y, from: fullProps(part).position};
      return;
    }
    drag = {kind: "move", part, from: p, orig: {x: part.x, y: part.y}, ends: wireEndsOnPart(part), start, moved: false};
  }

  /** Command. Starts panning the view with the pointer. */
  function startPan(event) {
    surface.setPointerCapture(event.pointerId);
    drag = {kind: "pan", x: event.clientX, y: event.clientY, view: {...viewport}};
  }

  /** Command. Pointer move: continues the gesture, or updates hover and the placement ghost. */
  function pointerMove(event) {
    const p = worldAt(event);
    if (!drag) {
      const point = terminalAt(p);
      hover = point ? {point, label: terminalLabel(point), x: event.clientX, y: event.clientY} : null;
      if (placing) ghostAt = [Math.round(p[0]), Math.round(p[1])];
      return;
    }
    if (drag.kind === "pan") {
      pz.actions.setViewport({zoom: drag.view.zoom, panX: drag.view.panX + event.clientX - drag.x, panY: drag.view.panY + event.clientY - drag.y});
    } else if (drag.kind === "draw") {
      const snap = terminalAt(p);
      drawing = {...drawing, b: snap ?? [p[0], p[1]], snap};
    } else if (drag.kind === "wire-end") {
      const snap = terminalAt(p);
      drag.wire[drag.end] = snap ?? [Math.round(p[0]), Math.round(p[1])];
    } else if (drag.kind === "knob") {
      const position = Math.min(1, Math.max(0, drag.from - (event.clientY - drag.y) / KNOB_DRAG_PX));
      drag.part.props.position = +position.toFixed(3);
      onprop(drag.part.id, "position", drag.part.props.position);
    } else if (drag.kind === "move") {
      if (!drag.moved && Math.hypot(event.clientX - drag.start.x, event.clientY - drag.start.y) < DRAG_START_PX) return;
      if (!drag.moved) { checkpoint(); drag.moved = true; }
      const dx = Math.round(p[0] - drag.from[0]), dy = Math.round(p[1] - drag.from[1]);
      const x = drag.orig.x + dx, y = drag.orig.y + dy;
      for (const {wire, end} of drag.ends) wire[end] = [wire[end][0] + (x - drag.part.x), wire[end][1] + (y - drag.part.y)];
      drag.part.x = x; drag.part.y = y;
    }
  }

  /** Command. Pointer up: finishes a wire, releases a button, ends any drag. */
  function pointerUp(event) {
    if (!drag) return;
    if (drag.kind === "draw") {
      const end = terminalAt(worldAt(event));
      const a = drawing.a;
      const clicked = Math.hypot(event.clientX - drag.start.x, event.clientY - drag.start.y) < DRAG_START_PX;
      if (end && (end[0] !== a[0] || end[1] !== a[1])) addWire(a, end);
      else if (clicked && drag.under) selection = {kind: "part", id: drag.under.id};
      drawing = null;
    } else if (drag.kind === "press" && pressedButton) {
      pressedButton.props.pressed = false;
      onprop(pressedButton.id, "pressed", false);
      pressedButton = null;
    }
    drag = null;
  }

  /** Command. Deletes the selection. */
  export function deleteSelection() {
    if (!selection) return;
    checkpoint();
    if (selection.kind === "wire") project.circuit.wires = circuit.wires.filter(w => w.id !== selection.id);
    else project.circuit.parts = circuit.parts.filter(part => part.id !== selection.id);
    selection = null;
  }

  /** Command. Rotates the selected part by 90 degrees clockwise about its first pin. */
  export function rotateSelection() {
    const part = selection?.kind === "part" ? circuit.parts.find(p => p.id === selection.id) : null;
    if (!part || partDef(part.type).single) return;
    checkpoint();
    const ends = wireEndsOnPart(part);
    const before = worldPins(part).map(pin => pointKey(pin.x, pin.y));
    part.rot = ((part.rot ?? 0) + 90) % 360;
    const after = worldPins(part);
    for (const {wire, end} of ends) {
      const index = before.indexOf(pointKey(...wire[end]));
      if (index >= 0) wire[end] = [after[index].x, after[index].y];
    }
  }

  /** Command. Fits every part into the view (animated). */
  export function fit() {
    pz?.actions.zoomToFit({x: (worldBox.x - FIT_PAD) * UNIT_PX, y: (worldBox.y - FIT_PAD) * UNIT_PX, w: (worldBox.w + 2 * FIT_PAD) * UNIT_PX, h: (worldBox.h + 2 * FIT_PAD) * UNIT_PX});
  }
  /** Command. Zooms by a factor about the view centre. */
  export function zoomBy(factor) {
    pz?.actions.zoomTo(viewport.zoom * factor);
  }
  /** Command. Cancels placing. */
  export function cancelPlacing() { placing = null; ghostAt = null; }

  /** Command. A palette press: starts placing; a drag onto the canvas places on release, a click keeps placing until the next canvas click. */
  function paletteDown(type, event) {
    event.preventDefault();
    placing = type;
    ghostAt = null;
    paletteDrag = true;
    const origin = {x: event.clientX, y: event.clientY};
    const overCanvas = e => { const r = surface.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
    const move = e => {
      if (!overCanvas(e)) { ghostAt = null; return; }
      const p = worldAt(e);
      ghostAt = [Math.round(p[0]), Math.round(p[1])];
    };
    const up = e => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      paletteDrag = false;
      const dragged = Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > DRAG_START_PX;
      if (dragged && overCanvas(e) && ghostAt) { addPart(type, ghostAt[0], ghostAt[1]); placing = null; ghostAt = null; }
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  }

  let fitted = false;
  $effect(() => { if (width && height && pz && !fitted) { fitted = true; fit(); } });  // fit once, when the canvas has a size
</script>

<div class="board" aria-label="Breadboard">
  <div class="palette joined-controls" role="toolbar" aria-label="Parts" aria-orientation="vertical">
    {#each PALETTE_ORDER as type}
      <button class="theme-control icon-button" class:active={placing === type} type="button" aria-label={PART_TYPES[type].name} title={PART_TYPES[type].name} aria-pressed={placing === type} onpointerdown={event => paletteDown(type, event)}><iconify-icon icon={ICONS[type]}></iconify-icon></button>
    {/each}
  </div>
  <div class="canvas" bind:clientWidth={width} bind:clientHeight={height}>
    <PanZoom bind:this={pz} minZoom={MIN_ZOOM} onviewport={vp => (viewport = vp)}>
      {#snippet children()}
        <!-- svelte-ignore a11y_no_static_element_interactions (the canvas is pointer-driven; the same actions have keyboard shortcuts in the app) -->
        <div class="surface" class:placing bind:this={surface} onpointerdown={pointerDown} onpointermove={pointerMove} onpointerup={pointerUp} onpointercancel={pointerUp} onpointerleave={() => { hover = null; if (!paletteDrag) ghostAt = null; }} oncontextmenu={event => event.preventDefault()}>
          <BoardSvg {circuit} {states} {mcu} {serialActivity} {selection} {netPoints} {ghost} {drawing} {transform} />
        </div>
      {/snippet}
    </PanZoom>
    {#if hover}<div class="pin-label" style:left="{hover.x - (surface?.getBoundingClientRect().left ?? 0)}px" style:top="{hover.y - (surface?.getBoundingClientRect().top ?? 0)}px">{hover.label}</div>{/if}
    <div class="minimap"><MiniMap {viewport} containerWidth={width} containerHeight={height} worldBounds={{x: worldBox.x * UNIT_PX, y: worldBox.y * UNIT_PX, w: worldBox.w * UNIT_PX, h: worldBox.h * UNIT_PX}} maxSize={width && height ? Math.min(MINIMAP_SIZE, MINIMAP_CANVAS_SHARE * Math.min(width, height)) : MINIMAP_SIZE}>
        {#snippet children()}{#each circuit.parts as part (part.id)}{@const box = worldBounds(part)}<rect class="mini-part" x={box.x * UNIT_PX} y={box.y * UNIT_PX} width={box.w * UNIT_PX} height={box.h * UNIT_PX} />{/each}{/snippet}
      </MiniMap></div>
  </div>
</div>

<style>
  .board { display: flex; height: var(--full); min-height: var(--zero); }
  .palette { display: flex; flex-direction: column; flex: none; width: var(--palette-width); overflow-y: auto; overflow-x: hidden; background: var(--panel); }
  .palette.joined-controls button.theme-control { margin-left: var(--zero); margin-top: calc(-1 * var(--line-width)); flex: none; height: var(--toolbar-height); }
  .palette.joined-controls button.theme-control:first-child { margin-top: var(--zero); }
  .canvas { position: relative; flex: 1; min-width: var(--zero); background: var(--canvas); overflow: hidden; }
  .surface { position: absolute; inset: var(--zero); cursor: default; touch-action: none; }
  .surface.placing { cursor: copy; }
  .pin-label { position: absolute; transform: translate(var(--space-medium), calc(-1 * var(--toolbar-height) / 2)); padding: var(--zero) var(--space-small); background: var(--raised); color: var(--text); border: var(--line-width) solid var(--strong-line); font-size: var(--font-size-small); font-family: var(--font-code); pointer-events: none; white-space: nowrap; }
  .minimap :global(.mini-part) { fill: var(--strong-line); }
  .minimap { position: absolute; right: var(--space-medium); bottom: var(--space-medium); border: var(--line-width) solid var(--strong-line); pointer-events: none; }
</style>
