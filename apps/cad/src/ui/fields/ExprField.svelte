<!--
  ExprField: one inspector row (a bar) with a label and an expression input. Accepts a number or an expression over the
  document parameters ("t * 2"); shows the evaluated value when the text is not a plain number, and the error when it
  does not evaluate. Valid text applies live (onchange); ↑/↓ step a plain number (Shift ×10, Alt ×0.1).
-->
<script>
  import {untrack} from "svelte";
  import {evalExpr, formatNumber, isPlainNumber} from "../../cad/params.js";
  import {cad} from "../store.svelte.js";

  let {label, value, scope = {}, unit = "", min = -Infinity, onchange, title = undefined} = $props();
  const STEP = 1, STEP_COARSE = 10, STEP_FINE = 0.1;  // arrow-key steps: plain, Shift, Alt
  let text = $state(untrack(() => String(value)));  // the first text; the effect below follows later changes
  let focused = $state(false);
  let start = untrack(() => String(value));  // the value when the field got focus: what Escape and an invalid text go back to
  $effect(() => { const next = String(value); if (!focused) text = next; });  // follow outside changes (undo) unless typing

  const evaluated = $derived.by(() => {
    try {
      const number = evalExpr(text, scope);
      if (number < min) return {error: `Must be at least ${min}`};
      return {number};
    } catch (error) { return {error: error.message}; }
  });

  /** Command. Applies the text when it evaluates. */
  function apply() {
    if (evaluated.error === undefined && text.trim() !== String(value)) onchange(isPlainNumber(text) ? Number(text) : text.trim());
  }

  /** Command. Puts the field, and the feature, back to the value the field had when it got focus (live typing applied the valid prefixes). */
  function revert() {
    if (String(value) !== start) onchange(isPlainNumber(start) ? Number(start) : start);
    text = start;
  }

  /** Command. Leaves the field: valid text stays, invalid text is reported and the old value comes back. */
  function leave() {
    focused = false;
    if (evaluated.error === undefined) { apply(); text = String(value); return; }
    cad.notice = `${label}: ${evaluated.error}. Kept ${start}.`;
    revert();
  }

  /** Command. Arrow keys step a plain number; Enter applies; Escape restores. */
  function keydown(event) {
    if ((event.key === "ArrowUp" || event.key === "ArrowDown") && isPlainNumber(text)) {
      event.preventDefault();
      const step = event.shiftKey ? STEP_COARSE : event.altKey ? STEP_FINE : STEP;
      const next = Number(text) + (event.key === "ArrowUp" ? step : -step);
      text = formatNumber(Math.max(min, next));
      apply();
    } else if (event.key === "Enter") { event.currentTarget.blur(); }
    else if (event.key === "Escape") { revert(); event.currentTarget.blur(); event.stopPropagation(); }
  }
</script>

<div class="theme-toolbar framed field-row">
  <span class="bar-label joined-control sq-4" {title}>{label}</span>
  <label class="joined-control bar-input expr" class:invalid={evaluated.error !== undefined}>
    <input aria-label={label} bind:value={text} spellcheck="false" autocomplete="off"
      onfocus={() => { focused = true; start = String(value); }} onblur={leave}
      oninput={apply} onkeydown={keydown} />
    <span class="hint" title={evaluated.error}>{#if evaluated.error !== undefined}<iconify-icon icon="mdi:alert-circle-outline"></iconify-icon>{:else if !isPlainNumber(text)}= {formatNumber(evaluated.number)}{/if}</span>
    {#if unit}<span class="unit">{unit}</span>{/if}
  </label>
</div>

<style>
  .field-row .expr { flex: 1; min-width: var(--zero); }
  .expr input { text-align: left; }
  .hint { flex: none; color: var(--muted); font-family: var(--font-code); text-transform: none; display: inline-flex; align-items: center; }
  .invalid .hint { color: var(--color-error); }
  .invalid input { color: var(--color-error); }
  .unit { flex: none; width: var(--field-unit-width); color: var(--muted); text-transform: none; }
  .field-row { --field-unit-width: 1.6em; }  /* "mm" and "°" share one column so values line up */
</style>
