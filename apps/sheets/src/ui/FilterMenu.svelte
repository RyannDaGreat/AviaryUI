<!--
  FilterMenu: the menu a filter button opens, hanging from the column's header cell. Sort the table by the column, tick the values
  to show (with search), or give a text or number condition; Apply sets the column's filter, Clear removes it.
  The list of values is virtual: only the rows in view exist, so a column of 100,000 distinct values opens at once.
-->
<script>
  import {onMount, tick, untrack} from "svelte";
  import {computePosition, flip, offset} from "@floating-ui/dom";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";

  const LIST_ROWS = 8;  // rows of values in view
  const OVERSCAN_ROWS = 2;  // rows drawn beyond the view, so a fast scroll never shows a gap
  const CONDITIONS = [
    {value: "contains", label: "Contains"}, {value: "notContains", label: "Does not contain"}, {value: "begins", label: "Begins with"}, {value: "ends", label: "Ends with"},
    {value: "eq", label: "Equals"}, {value: "neq", label: "Does not equal"}, {value: "gt", label: "Greater than"}, {value: "gte", label: "At least"}, {value: "lt", label: "Less than"}, {value: "lte", label: "At most"},
  ];
  const BLANKS = "(Blanks)";

  /** r, c: the header cell; anchor: {getBoundingClientRect} of that cell on screen; onclose(): the menu is gone. */
  let {app, r, c, anchor, onclose} = $props();
  let menu, list, searchInput, listTop = $state(0);
  let query = $state(""), condition = $state({op: "contains", value: ""});
  let rowHeight = $state(0);

  const wb = $derived(app.wb), sheet = $derived(app.sheet), filter = $derived(sheet.filter), offsetInFilter = $derived(c - filter.range.c1);

  /** Query. The distinct displayed values of the column below the header, with how many rows show each, in natural order. */
  function distinctValues() {
    const counts = new Map();
    for (let row = filter.range.r1 + 1; row <= filter.range.r2; row++) {
      const text = wb.display(sheet, row, c).text;
      counts.set(text, (counts.get(text) ?? 0) + 1);
    }
    return [...counts].map(([text, count]) => ({text, count})).sort((a, b) => (a.text === "" ? 1 : b.text === "" ? -1 : a.text.localeCompare(b.text, undefined, {numeric: true, sensitivity: "base"})));
  }

  const all = $derived.by(distinctValues);
  const saved = $derived(filter.criteria?.[offsetInFilter]);
  // The menu opens on the column's current filter: the values it hides start unticked, its condition starts in the fields. (Read once: the menu is rebuilt for each opening.)
  let unticked = $state(untrack(() => new Set(saved?.values ? all.filter(v => !saved.values.includes(v.text)).map(v => v.text) : [])));  // the values hidden; none is the default
  untrack(() => { if (saved?.condition) condition = {...saved.condition}; });

  const shown = $derived(query ? all.filter(v => (v.text || BLANKS).toLowerCase().includes(query.toLowerCase())) : all);
  const allTicked = $derived(shown.every(v => !unticked.has(v.text)));
  const first = $derived(Math.max(0, Math.floor(listTop / (rowHeight || 1)) - OVERSCAN_ROWS));
  const visible = $derived(shown.slice(first, first + LIST_ROWS + 2 * OVERSCAN_ROWS + 1));
  const hasCondition = $derived(condition.value !== "");
  const active = $derived(Boolean(saved));

  /** Command. Tick or untick every value the search shows. */
  function toggleAll() {
    const next = new Set(unticked);
    for (const v of shown) if (allTicked) next.add(v.text); else next.delete(v.text);
    unticked = next;
  }

  /** Command. Tick or untick one value. */
  function toggle(text) {
    const next = new Set(unticked);
    if (next.has(text)) next.delete(text); else next.add(text);
    unticked = next;
  }

  /** Command. Sort the table's rows by this column. */
  function sort(desc) {
    app.guard(() => wb.sortRange(sheet, {r1: filter.range.r1 + 1, c1: filter.range.c1, r2: filter.range.r2, c2: filter.range.c2}, [{col: c, desc}]));
    onclose();
  }

  /**
   * Command. Set this column's filter: from the condition if one is typed, else from the ticked values. With a search typed,
   * the values the search shows (and that are ticked) are what stays; every value ticked means no filter.
   */
  function apply() {
    const pool = query ? shown : all, kept = pool.filter(v => !unticked.has(v.text)).map(v => v.text);
    if (hasCondition) wb.setFilterCriteria(sheet, offsetInFilter, {condition: {op: condition.op, value: condition.value}});
    else if (kept.length < all.length) wb.setFilterCriteria(sheet, offsetInFilter, {values: kept});
    else wb.setFilterCriteria(sheet, offsetInFilter, null);
    wb.applyFilter(sheet);
    onclose();
  }

  /** Command. Remove this column's filter. */
  function clear() {
    wb.setFilterCriteria(sheet, offsetInFilter, null);
    wb.applyFilter(sheet);
    onclose();
  }

  /** Command. Keys: Enter applies, Escape closes. */
  function keys(event) {
    if (event.key === "Enter") { event.preventDefault(); apply(); }
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onclose(); }
  }

  /** Command. Hang the menu from the cell: its edges on the cell's, flipped to the other side when it does not fit. */
  async function place() {
    await tick();
    const line = parseFloat(getComputedStyle(menu).getPropertyValue("--line-width"));
    const position = await computePosition(anchor, menu, {placement: "bottom-start", strategy: "fixed", middleware: [offset(-line), flip({fallbackPlacements: ["top-start", "bottom-end", "top-end"]})]});  // no shift: it stays on the cell's edges
    Object.assign(menu.style, {left: `${position.x}px`, top: `${position.y}px`, visibility: "visible"});
    rowHeight = list.querySelector(".value")?.getBoundingClientRect().height || menu.querySelector(".all").getBoundingClientRect().height;
    searchInput.focus();
  }

  onMount(() => {
    place();
    const outside = event => { if (!menu.contains(event.target)) onclose(); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (keys reach the menu from the fields inside it) -->
<div class="filter-menu theme-dialog theme-menu" role="dialog" tabindex="-1" aria-label="Filter" bind:this={menu} onkeydown={keys}>
  <div class="theme-toolbar">
    <button class="theme-control sq-4" type="button" onclick={() => sort(false)}><iconify-icon icon="mdi:sort-ascending"></iconify-icon>A to Z</button>
    <button class="theme-control sq-4" type="button" onclick={() => sort(true)}><iconify-icon icon="mdi:sort-descending"></iconify-icon>Z to A</button>
  </div>
  <div class="theme-toolbar">
    <label class="joined-control bar-input bar-fill text-input"><iconify-icon icon="mdi:magnify"></iconify-icon><input aria-label="Search values" placeholder="Search values" bind:this={searchInput} bind:value={query} spellcheck="false" autocomplete="off" /></label>
  </div>
  <div class="values" bind:this={list} style:--list-rows={LIST_ROWS} onscroll={event => listTop = event.currentTarget.scrollTop}>
    <div class="all value-row"><button type="button" class="check" aria-pressed={allTicked} onclick={toggleAll}><iconify-icon icon={allTicked ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon><span class="text">{query ? "Select all results" : "Select all"}</span><span class="count">{shown.length}</span></button></div>
    <div class="spacer" style:height="calc({shown.length} * var(--list-row))">
      {#each visible as v, i (v.text)}
        <div class="value value-row" style:top="calc({first + i} * var(--list-row))">
          <button type="button" class="check" aria-pressed={!unticked.has(v.text)} onclick={() => toggle(v.text)}><iconify-icon icon={unticked.has(v.text) ? "mdi:checkbox-blank-outline" : "mdi:checkbox-marked-outline"}></iconify-icon><span class="text">{v.text || BLANKS}</span><span class="count">{v.count}</span></button>
        </div>
      {/each}
    </div>
  </div>
  <div class="theme-toolbar">
    <div class="bar-slot sq-4"><Dropdown items={CONDITIONS} value={condition.op} ariaLabel="Condition" onchange={op => condition = {...condition, op}} /></div>
    <label class="joined-control bar-input bar-fill text-input"><input aria-label="Condition value" placeholder="Value" bind:value={condition.value} spellcheck="false" autocomplete="off" /></label>
  </div>
  <div class="theme-toolbar">
    <button class="theme-control sq-2" type="button" disabled={!active} onclick={clear}>Clear</button>
    <div class="bar-fill"></div>
    <button class="theme-control bar-primary sq-2" type="button" onclick={apply}>Apply</button>
  </div>
</div>

<style>
  .filter-menu {
    --list-row: calc(var(--toolbar-height) / 2);  /* a value row: half a square, as in every menu */
    position: fixed; visibility: hidden; z-index: var(--overlay-z-index); width: calc(8 * var(--toolbar-step) + var(--line-width));
    background: var(--panel); color: var(--text); border: var(--line-width) solid var(--strong-line); font-size: var(--font-size-normal);
  }
  .filter-menu :global(.theme-toolbar) { margin-top: calc(-1 * var(--line-width)); }
  .filter-menu :global(.theme-toolbar:first-child) { margin-top: var(--zero); }
  .text-input input { text-align: left; font-family: var(--font-interface); }
  .values { height: calc(var(--list-rows) * var(--list-row)); overflow-y: auto; position: relative; background: var(--raised); }
  .spacer { position: relative; }
  .value-row { height: var(--list-row); }
  .value { position: absolute; left: var(--zero); right: var(--zero); }
  .all { position: sticky; top: var(--zero); z-index: var(--sticky-layer); background: var(--raised); box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--line); }
  .check { display: flex; align-items: center; gap: var(--space-small); width: var(--full); height: var(--full); padding: var(--zero) var(--text-inset); border: var(--zero); background: transparent; color: inherit; cursor: pointer; text-align: left; }
  .check:hover { background: var(--hover); }
  .check iconify-icon { flex: none; color: var(--accent); }
  .text { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .count { color: var(--muted); font-size: var(--font-size-small); font-family: var(--font-code); }
</style>
