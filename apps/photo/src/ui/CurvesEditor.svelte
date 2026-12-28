<!--
  CurvesEditor: a tone curve on a square graph. Input runs left to right, output bottom to top, both 0..255. Press on the
  graph to add a point or grab one; drag to move it; double-click a point to remove it (two points always stay).
-->
<script>
  import {curveTable} from "../engine/adjustments.js";

  let {points, channel = "rgb", onchange, oncommit} = $props();
  const RANGE = 255;  // inputs and outputs are 8-bit
  const GRAB = 12;  // a press this close (in curve units) to a point grabs it
  const GRID_STEPS = 4;
  const CHANNEL_COLORS = {rgb: "var(--text)", r: "#ff5c5c", g: "#5cd65c", b: "#5c9cff"};  // the red, green and blue curves keep their colour in every theme
  let graph = $state(), dragging = -1;
  let line = $derived([...curveTable(points)].map((y, x) => `${x},${RANGE - y}`).join(" "));

  /**
   * Pure function. The points after moving point `at` to (x, y): sorted, no two inputs equal, both inside 0..255.
   *
   * @example movePoint([[0, 0], [128, 128], [255, 255]], 1, 130, 200) // [[0, 0], [130, 200], [255, 255]]
   * @example movePoint([[0, 0], [128, 128], [255, 255]], 1, 300, -5) // [[0, 0], [254, 0], [255, 255]]
   */
  function movePoint(points, at, x, y) {
    const lower = at > 0 ? points[at - 1][0] + 1 : 0, upper = at < points.length - 1 ? points[at + 1][0] - 1 : RANGE;
    const next = [...points];
    next[at] = [Math.round(Math.min(upper, Math.max(lower, x))), Math.round(Math.min(RANGE, Math.max(0, y)))];
    return next;
  }

  /** Query. A pointer position in curve units: [input, output]. */
  function toCurve(event) {
    const box = graph.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width * RANGE, (1 - (event.clientY - box.top) / box.height) * RANGE];
  }

  /** Command. Press on the curve: grab the nearest point, or add one where there is none. */
  function down(event) {
    const [x, y] = toCurve(event);
    let at = points.findIndex(p => Math.hypot(p[0] - x, p[1] - y) < GRAB);
    if (at < 0) {
      const sorted = [...points, [Math.round(x), Math.round(y)]].sort((a, b) => a[0] - b[0]);
      at = sorted.findIndex(p => p[0] === Math.round(x) && p[1] === Math.round(y));
      onchange(sorted);
    }
    dragging = at;
    graph.setPointerCapture(event.pointerId);
  }
  /** Command. Drag the grabbed point (movePoint keeps the points in order). */
  function move(event) {
    if (dragging < 0) return;
    const [x, y] = toCurve(event);
    onchange(movePoint(points, dragging, x, y));
  }
  /** Command. Let go of the grabbed point. */
  function up() {
    if (dragging < 0) return;
    dragging = -1;
    oncommit();
  }
  /** Command. Double-click a point to remove it (the two end points stay). */
  function remove(event) {
    const [x, y] = toCurve(event);
    const at = points.findIndex(p => Math.hypot(p[0] - x, p[1] - y) < GRAB);
    if (at < 0 || points.length <= 2) return;
    onchange(points.filter((_, i) => i !== at));
    oncommit();
  }
</script>

<svg bind:this={graph} class="graph" viewBox="0 0 {RANGE} {RANGE}" role="application" aria-label="Curve of {channel}" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} ondblclick={remove}>
  {#each {length: GRID_STEPS - 1} as _, i}
    <line class="grid" x1={(i + 1) * RANGE / GRID_STEPS} y1="0" x2={(i + 1) * RANGE / GRID_STEPS} y2={RANGE} />
    <line class="grid" x1="0" y1={(i + 1) * RANGE / GRID_STEPS} x2={RANGE} y2={(i + 1) * RANGE / GRID_STEPS} />
  {/each}
  <line class="grid" x1="0" y1={RANGE} x2={RANGE} y2="0" />
  <polyline class="curve" points={line} style:stroke={CHANNEL_COLORS[channel]} />
  {#each points as point, i (i)}<circle class="point" cx={point[0]} cy={RANGE - point[1]} />{/each}
</svg>

<style>
  .graph { display: block; width: var(--full); aspect-ratio: 1; background: var(--canvas); border: var(--line-width) solid var(--line); border-top: var(--zero); cursor: crosshair; touch-action: none; user-select: none; }
  .grid { stroke: var(--line); stroke-width: var(--line-width); vector-effect: non-scaling-stroke; }
  .curve { fill: none; stroke-width: var(--line-width); vector-effect: non-scaling-stroke; }
  .point { r: var(--overlay-handle-radius); fill: var(--panel); stroke: var(--accent); stroke-width: var(--line-width); vector-effect: non-scaling-stroke; }
</style>
