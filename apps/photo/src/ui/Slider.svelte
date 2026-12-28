<!--
  Slider: a joined bar control of whole squares that shows a label and a value over a filled track. Drag to set, arrow keys
  step (Shift: ten steps), Home and End jump, double-click (or Enter) types an exact value. No inner box: the fill is the
  control's own background, so the seam stays one line.
  <Slider label="Size" bind:value min={1} max={500} step={1} class="sq-3" oninput={...} oncommit={...} />
-->
<script>
  let {label, value = $bindable(0), min = 0, max = 100, step = 1, unit = "", class: className = "sq-3", disabled = false, beyond = false, below = false, oninput = () => {}, oncommit = () => {}, title} = $props();  // beyond / below: a typed value may pass the track's top / bottom end
  const BIG_STEP = 10;  // Shift + arrow moves this many steps
  let root = $state(), editing = $state(false), draft = $state(""), dragging = false;
  let fraction = $derived(max === min ? 0 : Math.min(1, Math.max(0, (value - min) / (max - min))));
  let digits = $derived(Math.max(0, -Math.floor(Math.log10(step))));
  let shown = $derived(`${value.toFixed(digits)}${unit}`);

  /**
   * Pure function. A slider value from a pointer position: the fraction along the track, snapped to the step.
   *
   * @example valueAt(0.5, 0, 100, 1) // 50
   * @example valueAt(0.333, 0, 1, 0.1) // 0.3
   * @example valueAt(1.4, 0, 10, 1) // 10
   */
  function valueAt(f, lo, hi, by) {
    const raw = lo + Math.min(1, Math.max(0, f)) * (hi - lo);
    return Math.min(hi, Math.max(lo, Math.round((raw - lo) / by) * by + lo));
  }

  /** Command. Set the value, tell the owner. */
  function set(next) {
    const clean = Number(next.toFixed(6));
    if (clean === value) return;
    value = clean;
    oninput(clean);
  }

  /** Command. Press on the bar: start dragging the value. */
  function down(event) {
    if (disabled || editing || event.button !== 0) return;
    dragging = true;
    root.setPointerCapture(event.pointerId);
    root.focus();
    drag(event);
  }
  /** Command. Move the value with the pointer. */
  function drag(event) {
    if (!dragging) return;
    const box = root.getBoundingClientRect();
    set(valueAt((event.clientX - box.left) / box.width, min, max, step));
  }
  /** Command. Let go: commit the value. */
  function up() {
    if (!dragging) return;
    dragging = false;
    oncommit();
  }
  /** Command. Arrow keys step the value, Home and End jump to the ends, Enter types an exact value. */
  function key(event) {
    if (editing || disabled) return;
    const delta = {ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1}[event.key];
    if (delta) { event.preventDefault(); set(Math.min(max, Math.max(min, value + delta * step * (event.shiftKey ? BIG_STEP : 1)))); oncommit(); }
    else if (event.key === "Home") { event.preventDefault(); set(min); oncommit(); }
    else if (event.key === "End") { event.preventDefault(); set(max); oncommit(); }
    else if (event.key === "Enter") { event.preventDefault(); startEdit(); }
  }
  /** Command. Replace the bar by a text field to type an exact value. */
  function startEdit() {
    if (disabled) return;
    draft = String(value);
    editing = true;
  }
  const focusField = input => { input.focus(); input.select(); };
  /** Command. Accept the typed value; a value outside the range is kept as typed within min and max, not rejected silently: it shows clamped. */
  function finishEdit(accept) {
    if (!editing) return;
    editing = false;
    const typed = parseFloat(draft);
    if (accept && Number.isFinite(typed)) { set(Math.min(beyond ? Infinity : max, Math.max(below ? -Infinity : min, typed))); oncommit(); }
    root?.focus();
  }
</script>

<div class="slider joined-control {className}" class:disabled bind:this={root} role="slider" tabindex={disabled ? -1 : 0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
  aria-disabled={disabled} {title} style:--fill={`${fraction * 100}%`} onpointerdown={down} onpointermove={drag} onpointerup={up} onpointercancel={up} ondblclick={startEdit} onkeydown={key}>
  <span class="name">{label}</span>
  {#if editing}
    <input class="edit" bind:value={draft} aria-label={`${label} value`} use:focusField onblur={() => finishEdit(true)}
      onkeydown={event => { event.stopPropagation(); if (event.key === "Enter") finishEdit(true); if (event.key === "Escape") finishEdit(false); }} />
  {:else}
    <span class="value">{shown}</span>
  {/if}
</div>

<style>
  .slider { display: flex; align-items: center; justify-content: space-between; gap: var(--space-small); padding: var(--zero) var(--text-inset); cursor: ew-resize; user-select: none; touch-action: none; overflow: hidden;
    background: linear-gradient(to right, var(--selection) var(--fill), var(--panel) var(--fill)); font-size: var(--font-size-small); white-space: nowrap; }
  .slider:hover:not(.disabled) { background: linear-gradient(to right, var(--selection) var(--fill), var(--hover) var(--fill)); }
  .slider.disabled { cursor: default; color: var(--muted); }
  .name { color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); overflow: hidden; text-overflow: ellipsis; position: relative; }
  .value { font-family: var(--font-code); position: relative; }
  .edit { width: 50%; min-width: var(--zero); height: var(--full); border: var(--zero); outline: none; background: transparent; text-align: right; font-family: var(--font-code); font-size: inherit; color: var(--text); padding: var(--zero); position: relative; }
</style>
