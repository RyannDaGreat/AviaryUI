<script>
  /**
   * A horizontal value slider that fills its bar slot: a one-pixel track, an accent fill from the zero point, and a
   * square handle. Drag, click, wheel, arrow keys (Shift: fine), Home/End, double-click resets. One undo step per drag:
   * `oninput` fires while dragging, `onchange` once at the end.
   */
  import {wheel as onWheel} from "./events.js";
  import {position, valueAt} from "./pure.js";
  /** @type {{value: number, min: number, max: number, step?: number, origin?: number, reset?: number, log?: boolean, label: string, oninput?: (v: number) => void, onchange?: (v: number) => void}} */
  let {value, min, max, step = 0.01, origin = min, reset = origin, log = false, label, oninput = () => {}, onchange = () => {}} = $props();
  let box;
  const FINE = 0.1;  // Shift + arrow moves a tenth of the usual key step
  const KEY_STEPS = 20;  // an arrow key moves a twentieth of the slider's length

  /**
   * Pure function. Snaps v to the step grid inside [min, max].
   *
   * @example snap(0.237, 0, 1, 0.05) // 0.25
   */
  const snap = (v, lo, hi, s) => Math.min(hi, Math.max(lo, Math.round((v - lo) / s) * s + lo));
  const fraction = v => Math.min(1, Math.max(0, position(v, min, max, log)));  // a value past the range (typed in) rests at the end

  /** Command. Value at the pointer. */
  function fromPointer(event) {
    const r = box.getBoundingClientRect();
    return snap(valueAt(Math.min(1, Math.max(0, (event.clientX - r.left) / r.width)), min, max, log), min, max, step);
  }
  /** Command. Starts a drag. */
  function down(event) {
    if (event.button !== 0) return;
    box.setPointerCapture(event.pointerId);
    oninput(fromPointer(event));
    const move = e => oninput(fromPointer(e));
    const up = e => { box.removeEventListener("pointermove", move); box.removeEventListener("pointerup", up); onchange(fromPointer(e)); };
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerup", up);
  }
  /** Command. Keyboard steps. */
  function key(event) {
    const delta = 1 / KEY_STEPS * (event.shiftKey ? FINE : 1), at = fraction(value);
    const next = {ArrowRight: at + delta, ArrowUp: at + delta, ArrowLeft: at - delta, ArrowDown: at - delta, Home: 0, End: 1}[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    onchange(snap(valueAt(Math.min(1, Math.max(0, next)), min, max, log), min, max, step));
  }
  /** Command. Wheel steps. */
  function wheel(event) {
    event.preventDefault();
    onchange(snap(valueAt(Math.min(1, Math.max(0, fraction(value) - Math.sign(event.deltaY) / KEY_STEPS)), min, max, log), min, max, step));
  }
</script>

<div class="slider" bind:this={box} role="slider" tabindex="0" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
  onpointerdown={down} onkeydown={key} use:onWheel={wheel} ondblclick={() => onchange(reset)}>
  <div class="track"></div>
  <div class="fill" style:left="{Math.min(fraction(value), fraction(origin)) * 100}%" style:width="{Math.abs(fraction(value) - fraction(origin)) * 100}%"></div>
  <div class="thumb" style:left="{fraction(value) * 100}%"></div>
</div>

<style>
  .slider { position: relative; flex: 1; min-width: var(--zero); height: var(--full); margin: var(--zero) var(--space-medium); cursor: ew-resize; outline: none; touch-action: none; }
  .track { position: absolute; left: var(--zero); right: var(--zero); top: 50%; height: var(--line-width); background: var(--strong-line); }
  .fill { position: absolute; top: calc(50% - var(--line-width)); height: calc(3 * var(--line-width)); background: var(--accent); }
  .thumb { position: absolute; top: 50%; width: var(--slider-thumb); height: calc(2 * var(--slider-thumb)); transform: translate(-50%, -50%); background: var(--panel); border: var(--line-width) solid var(--strong-line); }
  .slider:hover .thumb, .slider:focus .thumb { border-color: var(--accent); background: var(--accent); }
</style>
