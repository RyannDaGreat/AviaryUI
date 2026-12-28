<!--
  Slider: one bar row with a label, a drag track and a typed value. The track is the filled part of a joined control.
  Drag or click the track; hold Shift to drag finely; arrow keys step (Shift ten steps, Alt a tenth); Home and End jump to
  the ends; double-click the track or press Enter to type. Typed values are not limited to the slider's travel.
  <Slider label="Power" bind:value={scene.pa.power} min={1} max={16} step={0.01} />
-->
<script>
  import {commit} from "../history.svelte.js";
  import {formatNumber, parseNumber, toPosition, fromPosition, stepLog} from "./format.js";

  let {label, value = $bindable(), min, max, step = 0.01, log = false, unit = "", def = undefined, hint = "", disabled = false} = $props();

  /** Fine-drag rate: Shift slows the drag to this share of the track width per pixel. */
  const FINE_RATE = 0.1;
  /** One arrow key moves a log slider by this fraction of the value. */
  const LOG_KEY_STEP = 0.02;
  /** Arrow-key multipliers: Shift is coarse, Alt is fine. */
  const COARSE = 10, FINE = 0.1;

  let track, input, invalid = $state(false), editing = $state(false), draft = $state("");
  let anchorX = 0, anchorPosition = 0, dragging = false;

  const position = $derived(Math.min(1, Math.max(0, toPosition(value, min, max, log))));
  const text = $derived(formatNumber(value, step) + unit);

  /** Command. Sets the value and keeps it a plain number. */
  function set(next) {
    value = next;
    invalid = false;
  }

  /** Command. Pointer is down on the track: jump there, then drag. */
  function down(event) {
    if (disabled || event.button !== 0) return;
    track.setPointerCapture(event.pointerId);
    dragging = true;
    const box = track.getBoundingClientRect();
    anchorX = event.clientX;
    anchorPosition = (event.clientX - box.left) / box.width;
    set(fromPosition(Math.min(1, Math.max(0, anchorPosition)), min, max, log, step));
    track.focus();
  }

  /** Command. Drags: absolute under the pointer, or relative and slow with Shift. */
  function move(event) {
    if (!dragging) return;
    const box = track.getBoundingClientRect();
    if (event.shiftKey !== fineNow) { fineNow = event.shiftKey; anchorX = event.clientX; anchorPosition = position; }
    const rate = fineNow ? FINE_RATE : 1;
    const raw = fineNow ? anchorPosition + (event.clientX - anchorX) / box.width * rate : (event.clientX - box.left) / box.width;
    set(fromPosition(Math.min(1, Math.max(0, raw)), min, max, log, step));
  }
  let fineNow = false;

  /** Command. Pointer released: one undo step. */
  function up() {
    if (!dragging) return;
    dragging = false;
    fineNow = false;
    commit();
  }

  /** Command. Arrow, Home, End and Enter keys on the track. */
  function key(event) {
    if (disabled) return;
    const mult = event.shiftKey ? COARSE : event.altKey ? FINE : 1;
    const direction = {ArrowRight: 1, ArrowUp: 1, PageUp: COARSE, ArrowLeft: -1, ArrowDown: -1, PageDown: -COARSE}[event.key];
    if (direction !== undefined) {
      event.preventDefault();
      set(log ? stepLog(value, Math.pow(1 + LOG_KEY_STEP * mult, direction), step) : Number((value + direction * step * mult).toFixed(8)));
      commit();
    } else if (event.key === "Home") { event.preventDefault(); set(min); commit(); }
    else if (event.key === "End") { event.preventDefault(); set(max); commit(); }
    else if (event.key === "Enter") { event.preventDefault(); input.focus(); }
    else if (event.key === "Delete" && def !== undefined) { event.preventDefault(); set(def); commit(); }
  }

  /** Command. The typed-value field takes the focus: it shows the exact value, selected. */
  function beginEdit() {
    if (editing) return;
    editing = true;
    draft = String(Number(value.toPrecision(8)));
    queueMicrotask(() => input.select());
  }

  /** Command. Accepts the typed value, or marks it invalid and keeps the old one. */
  function finishEdit() {
    if (!editing) return;
    editing = false;
    const parsed = parseNumber(draft);
    if (parsed === null) { invalid = true; return; }
    set(parsed);
    commit();
  }

  /** Command. Escape leaves the field without changing anything; Enter accepts. */
  function inputKey(event) {
    event.stopPropagation();
    if (event.key === "Enter") { event.preventDefault(); finishEdit(); track.focus(); }
    else if (event.key === "Escape") { event.preventDefault(); editing = false; invalid = false; track.focus(); }
  }
</script>

<div class="theme-toolbar slider-row" role="group" aria-label={label}>
  <span class="bar-label joined-control sq-4" title={hint || undefined}>{label}</span>
  <div class="joined-control slider bar-fill" class:disabled bind:this={track} role="slider" tabindex={disabled ? -1 : 0} aria-label={label}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text} aria-disabled={disabled}
    onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={key} ondblclick={() => input.focus()}>
    <span class="slider-fill" style:width="{position * 100}%"></span>
  </div>
  <label class="joined-control bar-input sq-2" class:invalid>
    <input bind:this={input} value={editing ? draft : invalid ? "?" : text} inputmode="decimal" aria-label="{label} value" aria-invalid={invalid}
      onfocus={beginEdit} oninput={event => { draft = event.target.value; }} onblur={finishEdit} onkeydown={inputKey} {disabled} />
  </label>
</div>
