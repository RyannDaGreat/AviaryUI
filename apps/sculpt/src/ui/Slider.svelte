<!--
  Slider: a bar control that is a number you drag. The label sits left, the value right, and a quiet fill behind them shows
  where the value lies between min and max. Drag or click to set it, arrow keys step it (Shift: ten steps), double-click or Enter
  to type a value. Typing may go past min and max (the fill just stops at the end); only `hardMin` / `hardMax` refuse values.
  Give it a width in squares with a class (sq-4) or let it fill a bar (class="bar-fill").
  <Slider label="Radius" bind:value min={4} max={200} step={1} />
-->
<script>
  import {tick} from "svelte";

  let {label, value = $bindable(), min = 0, max = 1, step = 0.01, scale = 1, decimals = 0, suffix = "", hardMin = -Infinity, hardMax = Infinity, class: className = "", onchange = () => {}} = $props();
  const BIG_STEP = 10;  // Shift + arrow moves this many steps
  let editing = $state(false), draft = $state(""), input = $state(), el = $state(), dragging = false;

  let fraction = $derived(Math.min(1, Math.max(0, (value - min) / (max - min))));
  let text = $derived(`${(value * scale).toFixed(decimals)}${suffix}`);

  /**
   * Pure function (reads the step and the hard limits). Value after rounding to `step`, within the hard limits.
   *
   * @param {number} v - Raw value
   * @returns {number}
   *
   * @example // step 0.05: snap(0.512) gives 0.5; with hardMax 1: snap(1.4) gives 1
   */
  function snap(v) {
    const stepped = Math.round(v / step) * step;
    return Math.min(hardMax, Math.max(hardMin, Number(stepped.toFixed(8))));
  }

  /** Command. Set the value from a pointer x position over the control. */
  function setFromPointer(event) {
    const box = el.getBoundingClientRect();
    value = snap(min + Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * (max - min));
    onchange(value);
  }
  /** Command. Pointer press: start a drag and set the value under the pointer. */
  function down(event) {
    if (editing || event.button !== 0) return;
    dragging = true;
    el.setPointerCapture(event.pointerId);
    setFromPointer(event);
  }
  /** Command. Pointer move: follow the drag. */
  function move(event) { if (dragging) setFromPointer(event); }
  /** Command. Pointer release: end the drag. */
  function up() { dragging = false; }
  /** Command. Arrow keys step the value (Shift: ten steps); Enter starts typing. */
  function key(event) {
    if (editing) return;
    const direction = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1}[event.key];
    if (direction) { event.preventDefault(); value = snap(value + direction * step * (event.shiftKey ? BIG_STEP : 1)); onchange(value); }
    else if (event.key === "Enter") { event.preventDefault(); edit(); }
  }
  /** Command. Swap the readout for a text field holding the value. */
  async function edit() {
    draft = (value * scale).toFixed(decimals);
    editing = true;
    await tick();
    input.focus();
    input.select();
  }
  /** Command. Leave typing; apply the draft unless cancelled or not a number. */
  function finish(apply) {
    if (!editing) return;
    editing = false;
    const typed = Number(draft);
    if (apply && draft.trim() !== "" && Number.isFinite(typed)) { value = snap(typed / scale); onchange(value); }
    el?.focus();
  }
  /** Command. Keys inside the value field: Enter applies, Escape cancels; the rest stay out of the app's shortcuts. */
  function inputKey(event) {
    event.stopPropagation();
    if (event.key === "Enter") finish(true);
    else if (event.key === "Escape") finish(false);
  }
</script>

<div class="joined-control slider {className}" role="slider" tabindex="0" aria-label={label} aria-valuemin={min * scale} aria-valuemax={max * scale} aria-valuenow={value * scale}
  aria-valuetext={text} bind:this={el} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={key} ondblclick={edit}>
  <span class="fill" style:width="{fraction * 100}%"></span>
  <span class="name">{label}</span>
  {#if editing}
    <input class="edit" bind:this={input} bind:value={draft} onkeydown={inputKey} onblur={() => finish(true)} aria-label="{label} value" inputmode="decimal" />
  {:else}
    <span class="value">{text}</span>
  {/if}
</div>

<style>
  .slider { position: relative; display: flex; align-items: center; justify-content: space-between; gap: var(--space-small); padding: var(--zero) var(--text-inset); overflow: hidden;
    background: var(--panel); cursor: ew-resize; touch-action: none; user-select: none; min-width: var(--zero); }
  .slider:hover { background: var(--hover); }
  .fill { position: absolute; inset: var(--zero) auto var(--zero) var(--zero); background: color-mix(in srgb, var(--accent) 32%, transparent); pointer-events: none; }  /* the share of the range, behind the text */
  .name, .value, .edit { position: relative; font-size: var(--font-size-small); white-space: nowrap; }
  .name { color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); overflow: hidden; text-overflow: ellipsis; min-width: var(--zero); }
  .value, .edit { font-family: var(--font-code); color: var(--text); }
  .edit { width: 5em; border: var(--zero); background: transparent; text-align: right; outline: none; padding: var(--zero); }
</style>
