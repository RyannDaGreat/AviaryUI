<!--
  FindBar: find and replace under the formula bar. Find shows the match count and steps through the matches (Enter, Shift+Enter);
  Replace has its own row. The search runs as you type (after a short pause) and again on every step, so edits never leave it stale.
-->
<script>
  import {onMount, tick} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {findMatches, nextMatch, replaceMatches} from "../lib/find.js";

  const TYPING_PAUSE_MS = 250;  // wait for a pause in typing: a search over 100,000 rows takes about a second
  const SCOPES = [{value: "sheet", label: "This sheet"}, {value: "workbook", label: "Workbook"}, {value: "selection", label: "Selection"}];

  let {app} = $props();
  let query = $state(""), replacement = $state("");
  let matchCase = $state(false), wholeCell = $state(false), inFormulas = $state(false), useRegex = $state(false), scope = $state("sheet");
  let matches = $state([]), index = $state(-1), problem = $state("");
  let replaceOpen = $state(false);  // the effect below opens it when Replace was what was asked for
  let findInput = $state(), replaceInput = $state(), timer = 0;

  const options = $derived({matchCase, wholeCell, inFormulas, useRegex, scope, ranges: app.selection.ranges.map(g => ({...g}))});
  const here = () => ({sheet: app.wb.active, r: app.selection.active.r, c: app.selection.active.c});
  const readout = $derived(problem || (!query ? "" : matches.length ? `${index >= 0 ? index + 1 : "–"} of ${matches.length}` : "No matches"));

  /** Command. Search again with the current query and options; a bad regular expression is shown in the readout. */
  function search() {
    problem = "";
    try { matches = findMatches(app.wb, query, options); } catch (error) { matches = []; problem = error.message; }
    index = -1;
    app.findCurrent = null;
  }

  /** Command. Go to the next or previous match from the active cell: select it, switch sheet if needed, and mark it. */
  function step(direction) {
    search();
    const found = nextMatch(matches, here(), direction);
    if (!found) return;
    index = found.index;
    const {sheet, r, c} = found.match;
    if (sheet !== app.wb.active) app.switchSheet(sheet);
    app.selectCell(r, c);
    app.findCurrent = found.match;
  }

  /** Command. Replace the current match (the one the active cell is on), then move to the next. */
  function replaceOne() {
    search();
    const current = matches.find(m => m.sheet === app.wb.active && m.r === app.selection.active.r && m.c === app.selection.active.c);
    if (!current) return step(1);
    app.guard(() => replaceMatches(app.wb, [current], query, replacement, options));
    step(1);
  }

  /** Command. Replace every match. */
  function replaceAll() {
    search();
    const count = app.guard(() => replaceMatches(app.wb, matches, query, replacement, options));
    count.then(n => { app.notify(n ? `Replaced ${n} ${n === 1 ? "cell" : "cells"}` : "Nothing to replace"); search(); });
  }

  /** Command. Close the bar and clear the match mark. */
  function close() {
    clearTimeout(timer);
    app.findCurrent = null;
    app.findOpen = false;
    app.grid?.focus();
  }

  /** Command. Keys in either field: Enter steps (Shift+Enter back), Escape closes. */
  function keys(event) {
    if (event.key === "Enter") { event.preventDefault(); step(event.shiftKey ? -1 : 1); }
    if (event.key === "Escape") { event.preventDefault(); close(); }
  }

  const retype = () => { clearTimeout(timer); timer = setTimeout(search, TYPING_PAUSE_MS); };

  $effect(() => {  // an option changed: search again
    void [matchCase, wholeCell, inFormulas, useRegex, scope];
    if (query) retype();
  });

  $effect(() => {  // Find or Replace was asked for again: take the keyboard
    const {replace} = app.findRequest;
    if (replace) replaceOpen = true;
    tick().then(() => { const field = replace && query ? replaceInput : findInput; field?.focus(); field?.select(); });  // the last query is selected: typing replaces it; Replace with nothing to find yet starts at the find field
  });

  onMount(() => () => { clearTimeout(timer); app.findCurrent = null; });
</script>

{#snippet toggle(label, icon, on, set)}
  <button class={["icon-button theme-control", {active: on}]} type="button" aria-label={label} aria-pressed={on} onclick={() => set(!on)}><iconify-icon {icon}></iconify-icon></button>
{/snippet}

<div class="theme-toolbar" aria-label="Find bar">
  <span class="bar-label joined-control sq-2">Find</span>
  <label class="joined-control bar-input bar-fill text-input"><input aria-label="Find" bind:this={findInput} bind:value={query} oninput={retype} onkeydown={keys} spellcheck="false" autocomplete="off" /></label>
  <span class={["bar-readout joined-control sq-3", {error: !!problem}]} role="status">{readout}</span>
  <button class="icon-button theme-control" type="button" aria-label="Previous match" disabled={!query} onclick={() => step(-1)}><iconify-icon icon="mdi:arrow-up"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Next match" disabled={!query} onclick={() => step(1)}><iconify-icon icon="mdi:arrow-down"></iconify-icon></button>
  {@render toggle("Match case", "mdi:format-letter-case", matchCase, on => matchCase = on)}
  {@render toggle("Whole cell", "mdi:select-compare", wholeCell, on => wholeCell = on)}
  {@render toggle("Search formulas", "mdi:function-variant", inFormulas, on => inFormulas = on)}
  {@render toggle("Regular expression", "mdi:regex", useRegex, on => useRegex = on)}
  <div class="bar-slot sq-3"><Dropdown items={SCOPES} value={scope} ariaLabel="Search in" onchange={value => scope = value} /></div>
  {@render toggle("Replace", "mdi:find-replace", replaceOpen, on => replaceOpen = on)}
  <button class="icon-button theme-control" type="button" aria-label="Close find" onclick={close}><iconify-icon icon="mdi:close"></iconify-icon></button>
</div>
{#if replaceOpen}
  <div class="theme-toolbar" aria-label="Replace bar">
    <span class="bar-label joined-control sq-2">With</span>
    <label class="joined-control bar-input bar-fill text-input"><input aria-label="Replace with" bind:this={replaceInput} bind:value={replacement} onkeydown={keys} spellcheck="false" autocomplete="off" /></label>
    <button class="theme-control sq-3" type="button" disabled={!matches.length} onclick={replaceOne}>Replace</button>
    <button class="theme-control sq-3" type="button" disabled={!matches.length} onclick={replaceAll}>Replace all</button>
  </div>
{/if}

<style>
  .text-input input { text-align: left; font-family: var(--font-interface); }
  .error { color: var(--color-error); }
  .bar-readout { font-family: var(--font-code); }
</style>
