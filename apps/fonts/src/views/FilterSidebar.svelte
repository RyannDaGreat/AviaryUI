<!--
  FilterSidebar: the Library's filters. Category (toggle buttons), script, designer (searchable lists), number of styles, variable and favourites toggles.
  Each toggle shows how many families it would give. Props: filters (bindable object), counts ({cat: Map, total: number, shown: number}), scripts, designers.
-->
<script>
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import {CATEGORIES} from "../lib/catalogue.js";
  import {MIN_STYLES, EMPTY_FILTERS} from "../lib/filter.js";
  import {app} from "../state.svelte.js";

  let {filters = $bindable(), counts, scripts, designers} = $props();
  const ANY = "";
  const scriptItems = $derived([{value: ANY, label: "Any script"}, ...scripts.map(([value, count]) => ({value, label: `${value} (${count})`}))]);
  const designerItems = $derived([{value: ANY, label: "Any designer"}, ...designers.map(([value, count]) => ({value, label: `${value} (${count})`}))]);
  const active = $derived(filters.categories.length || filters.script || filters.designer || filters.minStyles || filters.variableOnly || filters.favouritesOnly);

  /** Command. Flips a category in the filter. */
  const toggleCategory = value => { filters.categories = filters.categories.includes(value) ? filters.categories.filter(each => each !== value) : [...filters.categories, value]; };
  /** Command. Clears every filter. */
  const reset = () => { Object.assign(filters, structuredClone(EMPTY_FILTERS)); };
</script>

<section class="sidebar" aria-label="Filters">
  <div class="theme-toolbar"><span class="bar-label">Filters</span><span class="bar-text">{counts.shown.toLocaleString()} of {counts.total.toLocaleString()}</span><div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Clear filters" disabled={!active} onclick={reset}><iconify-icon icon="mdi:filter-off-outline"></iconify-icon></button></div>

  <div class="theme-toolbar"><span class="bar-label">Category</span></div>
  {#each [[0, 1], [2, 3], [4, 5]] as pair}
    <div class="theme-toolbar">
      {#each pair as at}
        {#if CATEGORIES[at]}
          <button class="theme-control cell" class:active={filters.categories.includes(CATEGORIES[at].value)} type="button" aria-pressed={filters.categories.includes(CATEGORIES[at].value)} onclick={() => toggleCategory(CATEGORIES[at].value)}>
            <span>{CATEGORIES[at].label}</span><span class="count">{counts.cat.get(CATEGORIES[at].value) ?? 0}</span></button>
        {:else}
          <button class="theme-control cell" type="button" disabled={!filters.categories.length} onclick={() => { filters.categories = []; }}><span>All</span><span class="count">{counts.total}</span></button>
        {/if}
      {/each}
    </div>
  {/each}

  <div class="theme-toolbar"><span class="bar-label">Script</span></div>
  <div class="theme-toolbar"><div class="bar-slot bar-fill"><SearchableDropdown label="Script" items={scriptItems} value={filters.script} searchPlaceholder="Find script" onchange={value => { filters.script = value; }} /></div></div>

  <div class="theme-toolbar"><span class="bar-label">Designer</span></div>
  <div class="theme-toolbar"><div class="bar-slot bar-fill"><SearchableDropdown label="Designer" items={designerItems} value={filters.designer} searchPlaceholder="Find designer" onchange={value => { filters.designer = value; }} /></div></div>

  <div class="theme-toolbar"><span class="bar-label">Styles</span></div>
  <div class="theme-toolbar">
    {#each MIN_STYLES as option}
      <button class="theme-control theme-tab flex" class:active={filters.minStyles === option.value} type="button" aria-pressed={filters.minStyles === option.value} onclick={() => { filters.minStyles = option.value; }}>{option.label}</button>
    {/each}
  </div>

  <div class="theme-toolbar">
    <button class="theme-control flex" class:active={filters.variableOnly} type="button" aria-pressed={filters.variableOnly} onclick={() => { filters.variableOnly = !filters.variableOnly; }}><iconify-icon icon="mdi:tune-variant"></iconify-icon>Variable weight</button>
    <button class="theme-control flex" class:active={filters.favouritesOnly} type="button" aria-pressed={filters.favouritesOnly} onclick={() => { filters.favouritesOnly = !filters.favouritesOnly; }}><iconify-icon icon="mdi:star-outline"></iconify-icon>Favourites {app.favourites.length}</button>
  </div>
  <p class="note">Each family is bundled as a Latin subset, one file per style. Download it from the detail view; the complete family is at Google Fonts.</p>
</section>

<style>
  .note { margin: auto var(--zero) var(--zero); padding: var(--space-medium) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); border-top: var(--line-width) solid var(--line); }
  .sidebar { display: flex; flex-direction: column; height: var(--full); background: var(--panel); overflow: hidden; }
  .sidebar > :global(.theme-toolbar) { flex: none; }
  .cell { flex: 1; min-width: var(--zero); justify-content: space-between; }
  .count { color: var(--muted); font-family: var(--font-code); }
  .flex { flex: 1; min-width: var(--zero); justify-content: center; }
</style>
