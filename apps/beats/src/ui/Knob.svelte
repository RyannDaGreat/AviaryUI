<!--
  Knob [visual, general]: a rotary control for one numeric spec (specs.js), fitting one square.
  Drag up/down (Shift: fine), wheel, arrow keys, Home/End; double-click resets to the spec default.
  Props: spec, value, onchange(value) (every move), onbegin() / onend() (around a drag or a key/wheel step, for undo),
  label (accessible name; defaults to spec.label), tip (false: no hover tooltip, when the label and value are already on screen), bipolar (arc from the centre, e.g. pan).
-->
<script>
  import {toNormal, fromNormal, formatValue} from "../model/specs.js";

  let {spec, value, onchange, onbegin = () => {}, onend = () => {}, label = spec.label, bipolar = spec.min < 0 && spec.max > 0, disabled = false, tip = true} = $props();

  const DRAG_PIXELS = 160;  // a full turn per this many pixels of vertical drag
  const FINE = 0.1;  // Shift-drag speed
  const KEY_STEP = 0.01;  // knob travel per arrow press (Shift: ×10)
  const SWEEP = 270;  // degrees of travel, open at the bottom as on hardware

  let start = null;
  const t = $derived(toNormal(spec, value));

  /**
   * Pure function. SVG arc path on a unit circle (centre 0,0, radius r) between two angles in degrees, 0 = up, clockwise.
   *
   * @example arc(10, -135, 135) // "M -7.07 7.07 A 10 10 0 1 1 7.07 7.07"
   */
  function arc(r, from, to) {
    const point = a => [r * Math.sin(a * Math.PI / 180), -r * Math.cos(a * Math.PI / 180)].map(v => v.toFixed(2)).join(" ");
    return `M ${point(from)} A ${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${point(to)}`;
  }

  /** Command. Set travel t (clamped) through the spec. */
  function setT(next) { onchange(fromNormal(spec, Math.min(1, Math.max(0, next)))); }

  /** Command. Begin a vertical drag. */
  function down(event) {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    start = {y: event.clientY, t};
    onbegin();
  }
  /** Command. Follow the drag. */
  function move(event) {
    if (!start) return;
    setT(start.t + (start.y - event.clientY) / DRAG_PIXELS * (event.shiftKey ? FINE : 1));
  }
  /** Command. End the drag. */
  function up() { if (start) { start = null; onend(); } }
  /** Command. One undoable step: begin, change, end. */
  function step(next) { onbegin(); setT(next); onend(); }
  /** Command. Wheel turns the knob. */
  function wheel(event) { if (disabled) return; event.preventDefault(); step(t - Math.sign(event.deltaY) * KEY_STEP * (event.shiftKey ? 1 : 5)); }
  /** Command. Arrow keys, Home, End. */
  function key(event) {
    const delta = {ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1}[event.key];
    if (delta) { event.preventDefault(); step(t + delta * KEY_STEP * (event.shiftKey ? 10 : 1)); }
    else if (event.key === "Home") { event.preventDefault(); step(0); }
    else if (event.key === "End") { event.preventDefault(); step(1); }
  }

  const angle = $derived(-SWEEP / 2 + t * SWEEP);
  const origin = $derived(bipolar ? 0 : -SWEEP / 2);
</script>

<div class="knob" class:disabled role="slider" tabindex={disabled ? -1 : 0} aria-label={label} aria-valuemin={spec.min} aria-valuemax={spec.max} aria-valuenow={value}
  aria-valuetext={formatValue(spec, value)} title={tip ? `${label} ${formatValue(spec, value)}` : undefined} aria-disabled={disabled}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onwheel={wheel} onkeydown={key} ondblclick={() => step(toNormal(spec, spec.default))}>
  <svg viewBox="-12 -12 24 24" aria-hidden="true">
    <path class="track" d={arc(10, -SWEEP / 2, SWEEP / 2)} />
    {#if Math.abs(angle - origin) > 0.5}<path class="value" d={arc(10, Math.min(origin, angle), Math.max(origin, angle))} />{/if}
    <line class="pointer" x1="0" y1="0" x2={(7 * Math.sin(angle * Math.PI / 180)).toFixed(2)} y2={(-7 * Math.cos(angle * Math.PI / 180)).toFixed(2)} />
  </svg>
</div>

<style>
  .knob { width: var(--knob-size); height: var(--knob-size); flex: none; cursor: ns-resize; touch-action: none; outline: none; border-radius: var(--full); }
  .knob:focus .track { stroke: var(--strong-line); }
  .knob.disabled { cursor: default; opacity: var(--disabled-ink); }
  svg { width: var(--full); height: var(--full); display: block; overflow: visible; }
  path, line { fill: none; stroke-linecap: butt; vector-effect: non-scaling-stroke; }
  .track { stroke: var(--line); stroke-width: var(--knob-track); }
  .value { stroke: var(--accent); stroke-width: var(--knob-track); }
  .pointer { stroke: var(--text); stroke-width: calc(var(--knob-track) * 2 / 3); }
  .knob:hover .track { stroke: var(--strong-line); }
</style>
