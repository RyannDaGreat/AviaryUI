<!--
  LibraryView: filters on the left; search, sort and preview controls over a virtualised grid of live specimens on the right.
  Keys: "/" focuses the search field.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import FilterSidebar from "./FilterSidebar.svelte";
  import FontGrid from "./FontGrid.svelte";
  import BarSlider from "../controls/BarSlider.svelte";
  import {app, preview, library, PREVIEW_SIZE, PREVIEW_WEIGHT, PREVIEW_LEADING} from "../state.svelte.js";
  import {SORTS, passes, sorted, makeSearch, countBy} from "../lib/filter.js";
  import {PRESETS, specimenText} from "../lib/specimen.js";

  const catalogue = app.catalogue;
  const search = makeSearch(catalogue.families);
  const SIDEBAR_SPLIT = 0.22;
  const DEFAULT_PREVIEW = {size: 40, weight: 400, lineHeight: 1.2, italic: false, text: ""};
  let searchField = $state(), grid = $state();

  const favourites = $derived(new Set(app.favourites));
  const filtered = $derived((library.query.trim() ? search(library.query) : sorted(catalogue.families, library.sort)).filter(entry => passes(entry, library.filters, favourites)));
  const categoryCounts = $derived(countBy(catalogue.families.filter(entry => passes(entry, {...library.filters, categories: []}, favourites)), entry => [entry.cat]));
  const scriptList = catalogue.scripts.map(name => [name, catalogue.families.filter(entry => entry.subsets.includes(name)).length]);
  const designerList = catalogue.designers.map(name => [name, catalogue.families.filter(entry => entry.designers.includes(name)).length]);
  const counts = $derived({cat: categoryCounts, total: catalogue.families.length, shown: filtered.length});

  $effect(() => { void [library.query, library.sort, library.filters.categories, library.filters.script, library.filters.designer, library.filters.minStyles, library.filters.variableOnly, library.filters.favouritesOnly]; grid?.toTop(); });

  /** Command. "/" focuses the search field unless the user is already typing somewhere. */
  function onkeydown(event) {
    if (event.key === "/" && !event.target.closest("input, textarea, select, [contenteditable]")) { event.preventDefault(); searchField.focus(); }
  }
  /** Command. Restores the default preview settings. */
  const resetPreview = () => Object.assign(preview, DEFAULT_PREVIEW);
</script>

<svelte:window {onkeydown} />

<div class="library">
  <SplitPane orientation="horizontal" splits={[SIDEBAR_SPLIT]} minPanePx={320}>
    {#snippet children(pane)}
      {#if pane === 0}
        <FilterSidebar bind:filters={library.filters} {counts} scripts={scriptList} designers={designerList} />
      {:else}
        <section class="main" aria-label="Specimens">
          <div class="theme-toolbar" aria-label="Search bar">
            <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input bind:this={searchField} bind:value={library.query} placeholder="Search by family or designer   ( / )" aria-label="Search families" autocomplete="off" /></label>
            {#if library.query}<button class="icon-button theme-control" type="button" aria-label="Clear search" onclick={() => { library.query = ""; }}><iconify-icon icon="mdi:close"></iconify-icon></button>{/if}
            <div class="bar-slot sq-4"><Dropdown items={SORTS} bind:value={library.sort} ariaLabel="Sort" /></div>
            <button class="icon-button theme-control" class:active={library.layout === "grid"} type="button" aria-pressed={library.layout === "grid"} aria-label="Grid" onclick={() => { library.layout = "grid"; }}><iconify-icon icon="mdi:view-grid-outline"></iconify-icon></button>
            <button class="icon-button theme-control" class:active={library.layout === "list"} type="button" aria-pressed={library.layout === "list"} aria-label="List" onclick={() => { library.layout = "list"; }}><iconify-icon icon="mdi:view-agenda-outline"></iconify-icon></button>
          </div>
          <div class="theme-toolbar" aria-label="Preview text bar">
            <div class="bar-slot sq-4"><Dropdown items={PRESETS} bind:value={library.preset} ariaLabel="Sample text" /></div>
            <label class="bar-field"><iconify-icon icon="mdi:format-text"></iconify-icon><input bind:value={preview.text} placeholder="Type your own text to preview" aria-label="Preview text" autocomplete="off" /></label>
          </div>
          <div class="theme-toolbar" aria-label="Preview settings bar">
            <BarSlider class="slider" label="Size" bind:value={preview.size} {...PREVIEW_SIZE} />
            <BarSlider class="slider" label="Weight" bind:value={preview.weight} {...PREVIEW_WEIGHT} />
            <BarSlider class="slider" label="Leading" bind:value={preview.lineHeight} {...PREVIEW_LEADING} format={number => number.toFixed(2)} />
            <button class="icon-button theme-control" class:active={preview.italic} type="button" aria-pressed={preview.italic} aria-label="Italic" onclick={() => { preview.italic = !preview.italic; }}><iconify-icon icon="mdi:format-italic"></iconify-icon></button>
            <button class="icon-button theme-control" type="button" aria-label="Reset preview" onclick={resetPreview}><iconify-icon icon="mdi:restore"></iconify-icon></button>
          </div>
          <div class="grid"><FontGrid bind:this={grid} items={filtered} layout={library.layout} presetText={entry => specimenText(entry, library.preset, preview.text)} /></div>
        </section>
      {/if}
    {/snippet}
  </SplitPane>
</div>

<style>
  .library { position: relative; height: var(--full); }
  .main { display: flex; flex-direction: column; height: var(--full); background: var(--background); }
  .grid { flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }
  .main :global(.slider) { flex: 1 1 calc(4 * var(--toolbar-step)); }
</style>
