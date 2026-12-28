<!--
  CurveEditor: a tone curve through control points, drawn with the same monotone interpolation the GPU uses
  (compile.js sampleCurve). Drag a point to move it, double-click empty space to add a point, double-click a point (or press
  Delete on it) to remove it. The curve always keeps its two end points' x within 0..1 and at least two points.
  Coordinates: x is input 0..1 (left to right), y is output 0..1 (bottom to top).
-->
<script>
  import {sampleCurve} from "../engine/compile.js";

  let {points, onchange, oncommit} = $props();  // points: [[x, y], ...]

  const SAMPLES = 64;          // polyline segments of the drawn curve
  const HIT = 9;               // pick radius in px
  const DOT = 5;               // drawn point radius in px
  const MIN_POINTS = 2;        // a curve needs two points to be a curve (a technical minimum)
  const GRID = 4;              // grid divisions
  const PAD = HIT;             // the plot is inset by this many px so the end points can be grabbed whole
  let svg = $state();
  let width = $state(1), height = $state(1);
  let active = $state(-1);
  const plotW = $derived(Math.max(1, width - 2 * PAD)), plotH = $derived(Math.max(1, height - 2 * PAD));

  /** Pure function. The x pixel of a curve x in 0..1 inside the inset plot. */
  const px = x => PAD + x * plotW;
  /** Pure function. The y pixel of a curve y in 0..1 (up is larger) inside the inset plot. */
  const py = y => PAD + (1 - y) * plotH;

  const path = $derived.by(() => {
    const samples = sampleCurve(points, SAMPLES + 1);
    return Array.from(samples, (y, i) => `${i ? "L" : "M"} ${px(i / SAMPLES)} ${py(clamp01(y))}`).join(" ");
  });

  /** Pure function. A number held inside 0..1.  @example clamp01(1.4) // 1 */
  function clamp01(v) { return Math.min(1, Math.max(0, v)); }

  /** Query. A pointer position as curve coordinates [x, y] in 0..1. */
  function toCurve(event) {
    const box = svg.getBoundingClientRect();
    return [clamp01((event.clientX - box.left - PAD) / plotW), clamp01(1 - (event.clientY - box.top - PAD) / plotH)];
  }

  /** Query. The index of the point under the pointer, or -1. */
  function pick(event) {
    const box = svg.getBoundingClientRect();
    const pointerX = event.clientX - box.left, pointerY = event.clientY - box.top;
    return points.findIndex(([x, y]) => Math.hypot(px(x) - pointerX, py(y) - pointerY) <= HIT);
  }

  function pointerdown(event) {
    const hit = pick(event);
    if (hit < 0) return;
    active = hit;
    svg.setPointerCapture(event.pointerId);
  }
  function pointermove(event) {
    if (active < 0) return;
    const next = points.map(point => [...point]);
    next[active] = toCurve(event);
    onchange(next);
  }
  function pointerup(event) {
    if (active < 0) return;
    active = -1;
    if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
    oncommit();
  }
  function dblclick(event) {
    const hit = pick(event);
    if (hit >= 0) { remove(hit); return; }
    onchange([...points.map(point => [...point]), toCurve(event)]);
    oncommit();
  }
  /** Command. Removes a point unless only the minimum is left. */
  function remove(index) {
    if (points.length <= MIN_POINTS) return;
    onchange(points.filter((_, i) => i !== index));
    oncommit();
  }
</script>

<div class="box" title="Double-click empty space to add a point. Double-click a point to remove it." bind:clientWidth={width} bind:clientHeight={height}>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
  <svg class="curve" viewBox="0 0 {width} {height}" role="img" aria-label="Tone curve, {points.length} points" tabindex="0" bind:this={svg}
    onpointerdown={pointerdown} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup} ondblclick={dblclick}>
    <rect class="grid plot" x={PAD} y={PAD} width={plotW} height={plotH} />
    {#each {length: GRID - 1} as _, i}
      <line class="grid" x1={px((i + 1) / GRID)} y1={PAD} x2={px((i + 1) / GRID)} y2={PAD + plotH} />
      <line class="grid" x1={PAD} y1={py((i + 1) / GRID)} x2={PAD + plotW} y2={py((i + 1) / GRID)} />
    {/each}
    <line class="diagonal" x1={px(0)} y1={py(0)} x2={px(1)} y2={py(1)} />
    <path class="line" d={path} />
    {#each points as [x, y], i}
      <circle class="point" class:active={i === active} cx={px(x)} cy={py(y)} r={DOT} />
    {/each}
  </svg>
</div>

<style>
  .box { width: var(--full); height: var(--full); }
  .curve { display: block; width: var(--full); height: var(--full); background: var(--canvas); touch-action: none; cursor: crosshair; outline: none; }
  .plot { fill: none; }
  .grid { stroke: var(--line); stroke-width: var(--line-width); }
  .diagonal { stroke: var(--strong-line); stroke-width: var(--line-width); stroke-dasharray: var(--cable-dash); }
  .line { fill: none; stroke: var(--accent); stroke-width: var(--cable-width); }
  .point { fill: var(--panel); stroke: var(--accent); stroke-width: var(--cable-width); cursor: grab; }
  .point.active { fill: var(--accent); }
</style>
