<!--
  ParamRow — one parameter as a full-width row: a number is a drag slider (drag sideways, click to type, double-click
  for the default, arrows step), a switch toggles, a choice opens a menu, a colour opens the colour picker.
  Usage: <ParamRow spec={SPEC.vorticity} value={params.vorticity} onchange={(value, final) => ...} />
-->
<script>
  import BarDropdown from "./BarDropdown.svelte";
  import ColorPicker from "./ColorPicker.svelte";
  import {clampHard} from "../state/params.js";

  let {spec, value, onchange, palette = []} = $props();

  const DRAG_THRESHOLD = 3;  // px of travel before a press becomes a drag rather than a click to type
  const FINE = 0.1;  // Shift slows a drag or a step to a tenth
  const COARSE = 10;  // Shift with arrows takes ten steps

  let editing = $state(false);
  let text = $state("");
  let row = $state();

  const fraction = $derived(spec.kind ? 0 : toFraction(value));

  /**
   * Pure function of spec. Slider position of a value, 0..1 (a cubic curve gives small values room).
   *
   * @param {number} v
   * @returns {number}
   */
  function toFraction(v) {
    const f = Math.min(1, Math.max(0, (v - spec.lo) / (spec.hi - spec.lo)));
    return spec.curve === "log" ? Math.cbrt(f) : f;
  }

  /**
   * Pure function of spec. Value at a slider position, snapped to the step.
   *
   * @param {number} f - may pass 0..1 while dragging past the ends
   * @returns {number}
   */
  function fromFraction(f) {
    const t = spec.curve === "log" ? Math.sign(f) * Math.abs(f) ** 3 : f;
    return snap(spec.lo + t * (spec.hi - spec.lo));
  }

  /**
   * Pure function of spec. Round to the parameter's step.
   *
   * @param {number} v
   * @returns {number}
   */
  function snap(v) {
    const digits = decimals();
    return clampHard(spec, Number((Math.round(v / spec.step) * spec.step).toFixed(digits)));
  }

  /** Pure function of spec. Decimal places the step needs. */
  function decimals() {
    return Math.max(0, -Math.floor(Math.log10(spec.step) + 1e-9));
  }

  /**
   * Pure function of spec. The value as shown.
   *
   * @param {number} v
   * @returns {string}
   */
  function format(v) {
    return `${Number(v).toFixed(decimals())}${spec.unit ? ` ${spec.unit}` : ""}`;
  }

  /**
   * Command. Press on a number row: drag to change, or release without moving to type.
   *
   * @param {PointerEvent} e
   */
  function press(e) {
    if (editing || e.button !== 0) return;
    e.preventDefault();
    row.focus({preventScroll: true});
    row.setPointerCapture(e.pointerId);
    const width = row.getBoundingClientRect().width;
    let lastX = e.clientX, f = toFraction(value), dragged = false, travel = 0;
    const move = ev => {
      travel += Math.abs(ev.clientX - lastX);
      if (travel > DRAG_THRESHOLD) dragged = true;
      if (dragged) {
        f += (ev.clientX - lastX) / width * (ev.shiftKey ? FINE : 1);
        onchange(fromFraction(Math.min(1, Math.max(0, f))), false);
      }
      lastX = ev.clientX;
    };
    const up = () => {
      row.removeEventListener("pointermove", move);
      row.removeEventListener("pointerup", up);
      row.removeEventListener("pointercancel", up);
      if (dragged) onchange(value, true);
      else startEdit();
    };
    row.addEventListener("pointermove", move);
    row.addEventListener("pointerup", up);
    row.addEventListener("pointercancel", up);
  }

  /** Command. Show the type-in field. */
  function startEdit() {
    text = String(value);
    editing = true;
  }

  /**
   * Command. Apply or cancel the typed value.
   *
   * @param {boolean} apply
   */
  function endEdit(apply) {
    if (!editing) return;
    editing = false;
    const v = Number(text);
    if (apply && text.trim() !== "" && Number.isFinite(v)) onchange(clampHard(spec, v), true);
    row?.focus({preventScroll: true});
  }

  /**
   * Command. Keys on a number row: arrows step, Enter types, Delete resets.
   *
   * @param {KeyboardEvent} e
   */
  function key(e) {
    if (editing) return;
    const dir = {ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1}[e.key];
    if (dir) {
      e.preventDefault();
      onchange(snap(value + dir * spec.step * (e.shiftKey ? COARSE : 1)), true);
    } else if (e.key === "Enter") {
      e.preventDefault();
      startEdit();
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      onchange(spec.def, true);
    }
  }

  /** Svelte action. Focus and select the type-in field when it appears. */
  function focusSelect(node) { node.focus(); node.select(); }
</script>

{#if spec.kind === "bool"}
  <button class="param switch" type="button" role="switch" aria-checked={value} onclick={() => onchange(!value, true)}>
    <span class="name">{spec.label}</span>
    <span class="state" class:on={value}><iconify-icon icon={value ? "mdi:checkbox-marked" : "mdi:checkbox-blank-outline"} aria-hidden="true"></iconify-icon>{value ? "On" : "Off"}</span>
  </button>
{:else if spec.kind === "choice"}
  <div class="param-choice">
    <BarDropdown items={spec.choices.map(c => ({value: c, label: String(c)}))} {value} ariaLabel={spec.label} onchange={v => onchange(v, true)}>
      {#snippet trigger(current)}<span class="name">{spec.label}</span><span class="value">{current?.label ?? value}</span>{/snippet}
    </BarDropdown>
  </div>
{:else if spec.kind === "color"}
  <ColorPicker class="param color" text={spec.label} label={spec.label} {value} {palette} onchange={(hex, final) => onchange(hex, final)} placement="bottom-end" />
{:else}
  <div bind:this={row} class="param slider" class:editing role="slider" tabindex="0" aria-label={spec.label} aria-valuemin={spec.lo} aria-valuemax={spec.hi} aria-valuenow={value}
    aria-valuetext={format(value)} onpointerdown={press} onkeydown={key} ondblclick={() => onchange(spec.def, true)}>
    <span class="fill" style:width={`${fraction * 100}%`}></span>
    <span class="name">{spec.label}</span>
    {#if editing}
      <input class="type-in" bind:value={text} aria-label={`${spec.label} value`} use:focusSelect onblur={() => endEdit(true)}
        onkeydown={e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); endEdit(true); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); endEdit(false); } }}
        onpointerdown={e => e.stopPropagation()} ondblclick={e => e.stopPropagation()} />
    {:else}
      <span class="value">{format(value)}</span>
    {/if}
  </div>
{/if}

<style>
  .param-choice :global(.dd) { display: block; width: var(--full); }
  .param-choice :global(.dd:has(.dd-open)) { --dd-border: var(--strong-line); }  /* the open row and its menu read as one shape with one outline colour */
  .slider { cursor: ew-resize; touch-action: none; }
  .slider.editing { cursor: text; }
  .fill { position: absolute; left: var(--zero); top: var(--zero); bottom: var(--zero); background: color-mix(in srgb, var(--accent) 18%, transparent); pointer-events: none; }
  .name { position: relative; flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
  .value, .type-in, :global(.param.color .trigger-value) { position: relative; font-family: var(--font-code); font-size: var(--font-size-small); color: var(--text); white-space: nowrap; }
  :global(.param.color .trigger-text) { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
  :global(.param.color .chip) { flex: none; width: var(--icon-size); height: var(--icon-size); }
  .type-in { width: 40%; height: var(--full); border: var(--zero); background: transparent; outline: none; text-align: right; box-shadow: inset 0 calc(-1 * var(--line-width)) var(--accent); }
  .state { display: inline-flex; align-items: center; gap: var(--space-small); font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); }
  .state.on { color: var(--accent); }
  .state iconify-icon { transform: none; }
</style>
