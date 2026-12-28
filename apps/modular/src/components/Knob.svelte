<!--
  Knob: drag up/right to raise, down/left to lower; Shift for fine control; double-click resets; arrow keys step it.
  Fills its container (a panel cell below the label). The value arc starts at the minimum, or at the centre when bipolar.
-->
<script>
  import {toNorm, fromNorm, formatValue} from "../lib/params.js";

  const DRAG_PIXELS = 240;  // screen pixels of drag for the whole range: precise but still one gesture
  const FINE = 10;  // Shift divides the drag speed by this
  const KEY_STEP = 0.01;  // arrow-key step as a fraction of the range (Shift: a tenth of it)
  const PAGE_STEP = 0.1;  // PageUp/PageDown step
  const SWEEP = 270;  // degrees from minimum to maximum, gap at the bottom
  const CLICK_SLOP = 3;  // pixels of travel that turn a press into a drag (a drag never counts towards a double-click)
  const DOUBLE_PRESS_MS = 350;  // two presses this close make a double-click (detected on pointerdown: works for touch and pen too, and the browser's dblclick does not survive pointer capture)

  let {param, value, onchange, oncommit, onreadout} = $props();

  let dragging = $state(false);
  let raw = 0, lastX = 0, lastY = 0;  // unsnapped position while dragging, so stepped knobs move on slow drags
  let lastPress = 0, pressX = 0, pressY = 0;

  const norm = $derived(Math.min(1, Math.max(0, toNorm(param, value))));
  const angle = $derived(-SWEEP / 2 + SWEEP * norm);
  const zero = $derived(param.bipolar ? -SWEEP / 2 + SWEEP * Math.min(1, Math.max(0, toNorm(param, 0))) : -SWEEP / 2);

  /**
   * Pure function. SVG arc path on a circle from angle a0 to a1 (degrees, 0 = up, clockwise).
   *
   * @example arc(50, 50, 40, -90, 90) // "M10 50A40 40 0 0 1 90 50"
   */
  function arc(cx, cy, r, a0, a1) {
    const [s, e] = a0 <= a1 ? [a0, a1] : [a1, a0];
    const pt = a => [cx + r * Math.sin(a * Math.PI / 180), cy - r * Math.cos(a * Math.PI / 180)].map(v => Math.round(v * 100) / 100);
    const [x0, y0] = pt(s), [x1, y1] = pt(e);
    return `M${x0} ${y0}A${r} ${r} 0 ${e - s > 180 ? 1 : 0} 1 ${x1} ${y1}`;
  }

  /** Command. Show the readout bubble for this knob. */
  function readout(el, direction = 0) {
    const arrow = direction > 0 ? "▲ " : direction < 0 ? "▼ " : "";  // while dragging: which way the value just moved
    const hint = dragging ? "" : "  (drag up or down)";
    onreadout?.({text: `${arrow}${param.label} ${formatValue(param, value)}${hint}`, el});
  }

  /** Command. Start a drag. */
  function down(event) {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({preventScroll: true});
    if (event.timeStamp - lastPress < DOUBLE_PRESS_MS) { lastPress = 0; reset(event); return; }
    lastPress = event.timeStamp;
    dragging = true; raw = norm; lastX = pressX = event.clientX; lastY = pressY = event.clientY;
  }

  /** Command. Turn the knob by the pointer movement since the last event. */
  function move(event) {
    if (!dragging) return;
    const delta = (lastY - event.clientY + event.clientX - lastX) / DRAG_PIXELS / (event.shiftKey ? FINE : 1);
    if (Math.abs(event.clientX - pressX) + Math.abs(event.clientY - pressY) > CLICK_SLOP) lastPress = 0;
    lastX = event.clientX; lastY = event.clientY;
    raw = Math.min(1, Math.max(0, raw + delta));
    const next = fromNorm(param, raw);
    onchange(next);
    onreadout?.({text: `${delta >= 0 ? "▲" : "▼"} ${param.label} ${formatValue(param, next)}`, el: event.currentTarget});
  }

  /** Command. End a drag: one undo step. */
  function up() {
    if (!dragging) return;
    dragging = false;
    oncommit();
  }

  /** Command. Keyboard control. */
  function key(event) {
    const steps = {ArrowUp: KEY_STEP, ArrowRight: KEY_STEP, ArrowDown: -KEY_STEP, ArrowLeft: -KEY_STEP, PageUp: PAGE_STEP, PageDown: -PAGE_STEP};
    let next = null;
    if (event.key in steps) {
      const d = steps[event.key] / (event.shiftKey ? FINE : 1);
      next = param.step ? Math.min(param.max, Math.max(param.min, value + Math.sign(d) * param.step)) : fromNorm(param, norm + d);
    } else if (event.key === "Home") next = param.min;
    else if (event.key === "End") next = param.max;
    if (next === null) return;
    event.preventDefault(); event.stopPropagation();
    onchange(next); oncommit(); readout(event.currentTarget);
  }

  /** Command. Double-click: back to the default value. */
  function reset(event) { onchange(param.def); oncommit(); readout(event.currentTarget); }
</script>

<div class="knob" class:dragging role="slider" tabindex="0" aria-label={param.label} aria-valuemin={param.min} aria-valuemax={param.max}
  aria-valuenow={value} aria-valuetext={formatValue(param, value)}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={key}
  onpointerenter={event => readout(event.currentTarget)} onpointerleave={() => !dragging && onreadout?.(null)}
  onfocus={event => readout(event.currentTarget)} onblur={() => onreadout?.(null)}>
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <path class="track" d={arc(50, 50, 42, -SWEEP / 2, SWEEP / 2)} />
    {#if Math.abs(angle - zero) > 0.5}<path class="value" d={arc(50, 50, 42, zero, angle)} />{/if}
    <circle class="cap" cx="50" cy="50" r="31" />
    <line class="pointer" x1={50 + 12 * Math.sin(angle * Math.PI / 180)} y1={50 - 12 * Math.cos(angle * Math.PI / 180)}
      x2={50 + 28 * Math.sin(angle * Math.PI / 180)} y2={50 - 28 * Math.cos(angle * Math.PI / 180)} />
  </svg>
</div>

<style>
  .knob { width: var(--full); height: var(--full); display: flex; align-items: center; justify-content: center; cursor: ns-resize; outline: none; touch-action: none; }
  svg { width: var(--knob-fill); height: var(--knob-fill); overflow: visible; }
  .track, .value { fill: none; stroke-width: var(--knob-arc-width); stroke-linecap: butt; }
  .track { stroke: var(--line); }
  .value { stroke: var(--accent); }
  .cap { fill: var(--raised); stroke: var(--strong-line); stroke-width: var(--knob-cap-stroke); }
  .pointer { stroke: var(--text); stroke-width: var(--knob-pointer-width); stroke-linecap: round; }
  .knob:hover .cap, .knob:focus .cap, .dragging .cap { stroke: var(--accent); }
</style>
