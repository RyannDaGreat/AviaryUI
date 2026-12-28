<!--
  SliderField: a number as one bar-sized control. Drag anywhere in it to set the value across the slider range; a click
  without a drag, or Enter, turns it into a text field where any number can be typed (the range limits the slider only,
  not the value). Arrow keys step, Shift steps ten times as far. `onchange(value)` fires live while dragging;
  `oncommit()` once when the gesture ends (one undo step).
-->
<script>
  import {keepTyping} from "./typing.js";
  let {value, min, max, step = 0, integer = false, label = "", onchange, oncommit, unit = ""} = $props();

  const DRAG_THRESHOLD = 3;       // px before a press becomes a drag; below it a click edits the number
  const SLIDER_STEPS = 200;       // default step: the slider range in this many steps
  const SHIFT_STEPS = 10;         // Shift + arrow moves this many steps

  /**
   * Pure function. The slider's step: given, 1 for integers, else a power of ten so the range has about 100 to 1000 steps.
   *
   * @example stepFor(0, 0, 1, false) // 0.001
   * @example stepFor(0, 1, 64, true) // 1
   * @example stepFor(0.5, 0, 1, false) // 0.5
   */
  function stepFor(given, low, high, whole) {
    if (given) return given;
    if (whole) return 1;
    return 10 ** Math.floor(Math.log10(Math.max(high - low, Number.EPSILON) / SLIDER_STEPS));
  }

  /**
   * Pure function. A value written with as many decimals as the step needs.
   *
   * @example formatValue(0.5, 0.01) // "0.50"
   * @example formatValue(8, 1) // "8"
   * @example formatValue(0.123456, 0.001) // "0.123"
   */
  function formatValue(number, stepSize) {
    const decimals = Math.min(Math.max(0, -Math.floor(Math.log10(stepSize) + 1e-9)), 6);
    return Number(number).toFixed(decimals);
  }

  const stepSize = $derived(stepFor(step, min, max, integer));
  const fraction = $derived(Math.min(1, Math.max(0, (value - min) / (max - min || 1))));
  let element = $state(), input = $state();
  let press = null;
  let editing = $state(false);
  let invalid = $state(false);
  let draft = $state("");

  /** Command. Turns the bar into a text field holding the current value. */
  function beginEdit() {
    draft = formatValue(value, stepSize);
    invalid = false;
    editing = true;
    queueMicrotask(() => { input?.focus(); input?.select(); });
  }

  /** Command. Accepts the typed number, or marks the field invalid and keeps it open. */
  function finishEdit() {
    const typed = Number(draft.trim());
    if (draft.trim() === "" || !Number.isFinite(typed)) { invalid = true; return false; }
    editing = false;
    onchange(integer ? Math.round(typed) : typed);
    oncommit?.();
    return true;
  }

  /** Query. The value for a pointer x position across the bar, snapped to the step. */
  function valueAt(clientX) {
    const rect = element.getBoundingClientRect();
    const raw = min + Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * (max - min);
    return Math.round(raw / stepSize) * stepSize;
  }

  function pointerdown(event) {
    if (editing || event.button !== 0) return;
    press = {x: event.clientX, moved: false};
    element.setPointerCapture(event.pointerId);
  }
  function pointermove(event) {
    if (!press) return;
    if (!press.moved && Math.abs(event.clientX - press.x) < DRAG_THRESHOLD) return;
    press.moved = true;
    onchange(Number(valueAt(event.clientX).toFixed(6)));
  }
  function pointerup(event) {
    if (!press) return;
    const {moved} = press;
    press = null;
    if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    if (moved) oncommit?.(); else beginEdit();
  }
  function keydown(event) {
    if (editing) return;
    const direction = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1}[event.key];
    if (direction) {
      event.preventDefault();
      onchange(Number((value + direction * stepSize * (event.shiftKey ? SHIFT_STEPS : 1)).toFixed(6)));
      oncommit?.();
    } else if (event.key === "Enter") { event.preventDefault(); beginEdit(); }
  }
  function inputKeydown(event) {
    keepTyping(event);  // typing must not reach the app's shortcuts
    if (event.key === "Enter") { event.preventDefault(); finishEdit(); }
    else if (event.key === "Escape") { event.preventDefault(); editing = false; element.focus(); }
  }
</script>

<div class="slider joined-control" class:editing role="slider" tabindex="0" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
  bind:this={element} onpointerdown={pointerdown} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup} onkeydown={keydown}>
  <span class="fill" style:width="{fraction * 100}%"></span>
  {#if editing}
    <input class="typed" class:invalid bind:this={input} bind:value={draft} aria-label="{label} value" aria-invalid={invalid} inputmode="decimal" onkeydown={inputKeydown} onblur={() => { if (!finishEdit()) editing = false; }} />
  {:else}
    <span class="text">{formatValue(value, stepSize)}{unit}</span>
  {/if}
</div>

<style>
  .slider { position: relative; flex: 1; min-width: var(--zero); display: flex; align-items: center; justify-content: flex-end; background: var(--panel); cursor: ew-resize; user-select: none; touch-action: none; overflow: hidden; }
  .fill { position: absolute; left: var(--zero); top: var(--zero); bottom: var(--zero); background: color-mix(in srgb, var(--accent) 26%, var(--panel)); pointer-events: none; }
  .text { position: relative; padding: var(--zero) var(--text-inset); font-family: var(--font-code); font-size: var(--font-size-small); pointer-events: none; }
  .typed { position: relative; width: var(--full); height: var(--full); border: var(--zero); outline: none; background: var(--panel); color: var(--text); text-align: right; padding: var(--zero) var(--text-inset); font-family: var(--font-code); font-size: var(--font-size-small); }
  .typed.invalid { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--color-error); }
</style>
