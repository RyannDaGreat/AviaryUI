<!--
  NumberField: a scrub field. Drag sideways to change the value, click to type one, arrow keys step it.
  With a slider range (sliderMin..sliderMax) it shows a fill bar; typed values may go past the slider range,
  but never past min/max, which only exist where a value outside them is physically meaningless.
  onchange(value, final): final is false while dragging, true when the edit is done (an undo step).
-->
<script>
  let {value, onchange, label, min = -Infinity, max = Infinity, sliderMin = null, sliderMax = null, step = 0.01, digits = 2, unit = "", dragScale = null} = $props();
  let editing = $state(false);
  let text = $state("");
  let input = $state();
  let drag = null;

  const DRAG_THRESHOLD_PX = 3;  // smaller movements are a click (start typing), not a drag
  const hasSlider = $derived(sliderMin !== null && sliderMax !== null);
  const fill = $derived(hasSlider ? Math.min(1, Math.max(0, (value - sliderMin) / (sliderMax - sliderMin))) : 0);

  /**
   * Pure function. Clamps to the hard range and rounds to the field's step.
   *
   * Examples:
   *   >>> // limit(1.234, 0, 1, 0.01) -> 1
   */
  function limit(next, low, high, quantum) {
    const rounded = Math.round(next / quantum) * quantum;
    return Math.min(high, Math.max(low, Number(rounded.toFixed(10))));
  }

  /** Command. Starts a drag or a click on pointer down. */
  function down(event) {
    if (editing || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const width = event.currentTarget.getBoundingClientRect().width;
    const perPixel = dragScale ?? (hasSlider ? (sliderMax - sliderMin) / width : step);  // with a slider, a full-width drag sweeps the slider range
    drag = {x: event.clientX, start: value, perPixel, moved: false};
  }

  /** Command. Scrubs while dragging; Shift drags ten times finer. */
  function move(event) {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < DRAG_THRESHOLD_PX) return;
    drag.moved = true;
    onchange(limit(drag.start + dx * drag.perPixel * (event.shiftKey ? 0.1 : 1), min, max, step), false);
  }

  /** Command. Ends a drag (an undo step) or turns a click into typing. */
  function up() {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    if (moved) onchange(value, true);
    else startEditing();
  }

  /** Command. Shows the text input with the current value, selected. */
  function startEditing() {
    text = String(Number(value.toFixed(digits)));
    editing = true;
    queueMicrotask(() => { input?.focus(); input?.select(); });
  }

  /** Command. Applies the typed value (if it is a number) and leaves typing. */
  function commitText() {
    if (!editing) return;
    editing = false;
    const parsed = Number(text);
    if (text.trim() !== "" && Number.isFinite(parsed)) onchange(limit(parsed, min, max, step), true);
  }

  /** Command. Arrow keys step the value; Enter types; Escape cancels typing. */
  function key(event) {
    if (editing) {
      if (event.key === "Enter") { event.preventDefault(); commitText(); event.currentTarget.closest(".number-field")?.focus(); }
      else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); editing = false; }
      return;
    }
    const direction = {ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1}[event.key];
    if (direction) { event.preventDefault(); onchange(limit(value + direction * step * (event.shiftKey ? 10 : 1), min, max, step), true); }
    else if (event.key === "Enter") { event.preventDefault(); startEditing(); }
  }
</script>

<div class="number-field joined-control" class:editing role="slider" tabindex="0" aria-label={label} aria-valuenow={value}
  aria-valuemin={Number.isFinite(min) ? min : undefined} aria-valuemax={Number.isFinite(max) ? max : undefined}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={key}>
  {#if hasSlider}<span class="fill" style:width="{fill * 100}%"></span>{/if}
  {#if editing}
    <input bind:this={input} bind:value={text} onblur={commitText} aria-label={label} spellcheck="false" />
  {:else}
    <span class="value">{Number(value.toFixed(digits))}{unit}</span>
  {/if}
</div>

<style>
  .number-field { flex: 1; min-width: var(--zero); display: flex; align-items: center; justify-content: flex-end; padding: var(--zero) var(--text-inset); cursor: ew-resize; background: var(--panel); font-family: var(--font-code); font-size: var(--font-size-small); color: var(--text); touch-action: none; user-select: none; overflow: hidden; }
  .number-field.editing { cursor: text; }
  .fill { position: absolute; left: var(--zero); top: var(--zero); bottom: var(--zero); background: color-mix(in srgb, var(--accent) var(--field-fill-ink), transparent); pointer-events: none; }  /* how far along the slider range */
  .value { position: relative; white-space: nowrap; }
  input { position: relative; width: var(--full); height: var(--full); border: var(--zero); outline: none; background: transparent; color: var(--text); font: inherit; text-align: right; padding: var(--zero); }
</style>
