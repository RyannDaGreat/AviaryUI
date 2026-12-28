<!--
  NumberField — one grid cell holding a number: drag sideways to scrub (Shift fine, Ctrl coarse), click or Enter to type
  (Enter commits, Escape reverts, leaving the field commits), arrow keys step. Values are in display units; the caller
  converts. Typed text may be arithmetic ("1920/2"). `meter` ({from, to}, fractions of the width) shades a bar behind the
  number, for slider-like fields (the colour page masters).
-->
<script>
  import {scrub} from "./scrub.js";
  import {formatNumber, parseNumber, decimalsFor, scrubRate} from "./params.js";

  let {value, step = 0.01, decimals = decimalsFor(step), unit = "", prefix = "", floor = -Infinity, label, onpreview, oncommit, onfocus = undefined, extraClass = "", meter = null} = $props();
  let editing = $state(false), text = $state(""), invalid = $state(false);
  let input = $state(), cell = $state();

  const shown = $derived(Number.isFinite(value) || Math.abs(value) === Infinity ? formatNumber(value, decimals) : "—");

  /** Command. Switches to typing, the current text selected. */
  function startEdit(initial = null) {
    editing = true;
    invalid = false;
    text = initial ?? (Number.isFinite(value) ? formatNumber(value, decimals) : "");
    queueMicrotask(() => { input?.focus(); if (initial === null) input?.select(); });
    onfocus?.();
  }

  /** Command. Commits the typed text; text that is not a number stays in the field, marked, until fixed or reverted. */
  function finish() {
    if (!editing) return;
    const parsed = parseNumber(text);
    if (parsed === null) { invalid = true; return; }
    editing = false;
    const next = Math.max(floor, parsed);
    if (next !== value) oncommit(next);
  }

  /** Command. Leaves typing without a change. */
  function revert() {
    editing = false;
    invalid = false;
    cell?.focus({preventScroll: true});
  }

  /** Command. Keys while typing: Enter commits, Escape reverts. */
  function inputKey(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();  // else the same Enter bubbles to the resting field's handler (cellKey), which starts typing again
      finish();
      if (!editing) cell?.focus({preventScroll: true});
    }
    else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); revert(); }
  }

  /** Command. Keys on the resting field: Enter types, arrows step (Shift fine, Ctrl coarse), a digit starts typing it. */
  function cellKey(event) {
    if (editing) return;
    if (event.key === "Enter" || event.key === "F2") { event.preventDefault(); event.stopPropagation(); startEdit(); return; }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      const rate = scrubRate(step, event);
      oncommit(Math.max(floor, Number((value + (event.key === "ArrowUp" ? rate : -rate)).toFixed(decimals + 1))));
      return;
    }
    if (/^[-\d.]$/.test(event.key) && !event.ctrlKey && !event.metaKey) { event.preventDefault(); event.stopPropagation(); startEdit(event.key); }  // the app's digit shortcuts must not also see it
  }
</script>

<div bind:this={cell} class="pcell hot pvalue {extraClass}" class:editing class:invalid role="spinbutton" tabindex="0" aria-label={label} aria-valuenow={Number.isFinite(value) ? value : undefined}
  onkeydown={cellKey}
  use:scrub={{get: () => value, step, floor, onpreview, oncommit, onclick: () => startEdit()}}>
  {#if meter}<span class="meter" style:left="{Math.min(meter.from, meter.to) * 100}%" style:width="{Math.abs(meter.to - meter.from) * 100}%"></span>{/if}
  {#if prefix}<span class="prefix">{prefix}</span>{/if}
  {#if editing}
    <input bind:this={input} bind:value={text} aria-label={label} onkeydown={inputKey} onblur={finish} spellcheck="false" />
  {:else}
    <span class="number">{shown}</span>
  {/if}
  {#if unit}<span class="unit">{unit}</span>{/if}
</div>
