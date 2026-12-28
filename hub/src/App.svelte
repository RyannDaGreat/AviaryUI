<!--
  The Penguin Suite hub: a card for every app in apps.json (preview, name, tagline, category), with search, category
  filters and keyboard navigation. Each built app's card links to ./<id>/.
-->
<script>
  import Dropdown from './aviary/svelte/Dropdown.svelte';
  import {fromAction} from 'svelte/attachments';
  import {squares} from './aviary/bar/squares.js';
  import {scrollEdges} from './aviary/javascript/scroll-edges.js';
  import Card from './Card.svelte';
  import About from './About.svelte';
  import APPS from './apps.json';
  import {categoriesOf, filterApps} from './lib/catalog.js';
  import {columnCount, gridMove} from './lib/gridnav.js';
  import {loadPreviewManifest, previewOf} from './lib/previews.js';
  import {loadNoskillIds} from './lib/noskill.js';
  import {FAMILIES, theme, applyTheme} from './lib/theme.svelte.js';

  const CATEGORIES = categoriesOf(APPS);
  const FAMILY_ITEMS = FAMILIES.map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));
  const NARROW_QUERY = '(max-width: 60rem)';  // below this the search and the categories no longer fit one bar: each gets its own

  const START = new URLSearchParams(location.search);  // ?q= and ?category= open the hub filtered (links, and the checks' states)
  let query = $state(START.get('q') ?? '');
  let category = $state(CATEGORIES.some(entry => entry.name === START.get('category')) ? START.get('category') : null);  // null: all categories
  let manifest = $state(undefined);  // undefined while loading, null when no preview run has happened yet
  let noskill = $state(new Set());  // apps that also have a build made with no style guidance (./noskill/<id>/)
  let narrow = $state(matchMedia(NARROW_QUERY).matches);
  let searchInput = $state();
  let grid = $state();
  let about = $state();

  const results = $derived(filterApps(APPS, query, category));
  const cards = $derived(results.map(result => ({...result, preview: manifest === undefined ? null : previewOf(result.app.id, manifest)})));
  const builtCount = $derived(manifest ? APPS.filter(app => manifest.apps[app.id]?.built).length : null);

  $effect(applyTheme);
  $effect(() => {
    const media = matchMedia(NARROW_QUERY);
    const update = () => narrow = media.matches;
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  });
  loadPreviewManifest().then(result => manifest = result);
  loadNoskillIds().then(ids => noskill = ids);

  /** Command. Show every app again (clear the search and the category) and go back to the top. */
  function reset() {
    query = '';
    category = null;
    grid?.closest('.content').scrollTo({top: 0, behavior: 'smooth'});
  }

  /**
   * Command. Select the category `step` places after the current one, wrapping through All.
   * @param {number} step - +1 next, -1 previous
   */
  function cycleCategory(step) {
    const order = [null, ...CATEGORIES.map(entry => entry.name)];
    category = order[(order.indexOf(category) + step + order.length) % order.length];
  }

  /** Query. The focusable cards in the grid, in reading order. */
  function cardElements() {
    return [...grid.querySelectorAll('.card')];
  }

  /** Command. Keys while a card has focus: arrows, Home and End move between cards; Up from the top row goes to the search. */
  function gridKeydown(event) {
    const elements = cardElements();
    const index = elements.indexOf(document.activeElement);
    if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const target = gridMove(event.key, index, elements.length, columnCount(elements.map(element => element.offsetTop)));
    if (target === null) searchInput.focus();
    else elements[target].focus();
  }

  /** Command. Keys in the search field: Enter opens the best match, Down moves to the first card, Escape clears. */
  function searchKeydown(event) {
    const first = cardElements()[0];
    if (event.key === 'Enter' && first?.href) location.href = first.href;
    else if (event.key === 'ArrowDown' && first) { event.preventDefault(); first.focus(); }
    else if (event.key === 'Escape' && query) { event.preventDefault(); event.stopPropagation(); query = ''; }
  }

  /** Command. Page-wide keys: / searches, [ and ] change category, and typing anywhere starts a search. */
  function windowKeydown(event) {
    const typing = event.target.closest?.('input, textarea, [contenteditable], .dd');
    if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '/') { event.preventDefault(); searchInput.focus(); searchInput.select(); }
    else if (event.key === '[' || event.key === ']') { event.preventDefault(); cycleCategory(event.key === ']' ? 1 : -1); }
    else if (event.key.length === 1 && event.key !== ' ') searchInput.focus();  // the key's character then lands in the field
  }

  /** Command. Scroll the About section into view and move focus to it. */
  function showAbout() {
    about.scrollIntoView({behavior: 'smooth', block: 'start'});
    about.focus({preventScroll: true});
  }
</script>

<svelte:window onkeydown={windowKeydown} />

{#snippet search()}
  <label class={["joined-control hub-search", narrow ? "bar-fill" : "sq-8"]}>
    <iconify-icon icon="mdi:magnify" aria-hidden="true"></iconify-icon>
    <input bind:this={searchInput} bind:value={query} onkeydown={searchKeydown} type="search" placeholder="Search apps" aria-label="Search apps" title="Search (/)" spellcheck="false" autocomplete="off" />
  </label>
  <button class="icon-button theme-control" type="button" aria-label="Clear search" title="Clear (Esc)" disabled={!query} onclick={() => { query = ''; searchInput.focus(); }}><iconify-icon icon="mdi:close"></iconify-icon></button>
{/snippet}

{#snippet categoryTabs()}
  <div class="hub-tabs scroll-edges" role="group" aria-label="Categories" title="Category ([ ])" {@attach fromAction(scrollEdges)}>
    <button class={["theme-control theme-tab", {active: category === null}]} type="button" aria-pressed={category === null} onclick={() => category = null} {@attach fromAction(squares, () => ({min: 2}))}>All<span class="count">{APPS.length}</span></button>
    {#each CATEGORIES as entry (entry.name)}
      <button class={["theme-control theme-tab", {active: category === entry.name}]} type="button" aria-pressed={category === entry.name} onclick={() => category = entry.name} {@attach fromAction(squares, () => ({min: 2}))}>{entry.name}<span class="count">{entry.count}</span></button>
    {/each}
  </div>
{/snippet}

<main class="hub">
  <header class="theme-toolbar" aria-label="Suite bar">
    <button class="icon-button theme-control" type="button" aria-label="Penguin Suite" title="Show all" onclick={reset}><iconify-icon icon="mdi:penguin"></iconify-icon></button>
    <h1 class="bar-label joined-control hub-name" {@attach fromAction(squares, () => ({min: 3}))}>Penguin Suite</h1>
    <div class="bar-fill"></div>
    <button class={["theme-control", narrow ? "icon-button" : "sq-3"]} type="button" aria-label="About" onclick={showAbout}><iconify-icon icon="mdi:information-outline"></iconify-icon>{#if !narrow}About{/if}</button>
    <div class={["bar-slot", narrow ? "sq-3" : "sq-4"]}><Dropdown items={FAMILY_ITEMS} bind:value={theme.family} ariaLabel="Colour family" /></div>
    <button class="icon-button theme-control" type="button" aria-label={theme.mode === 'dark' ? 'Light mode' : 'Dark mode'} onclick={() => theme.mode = theme.mode === 'dark' ? 'light' : 'dark'}><iconify-icon icon={theme.mode === 'dark' ? 'mdi:weather-sunny' : 'mdi:weather-night'}></iconify-icon></button>
  </header>

  {#if narrow}
    <div class="theme-toolbar" aria-label="Search bar">{@render search()}</div>
    <div class="theme-toolbar" aria-label="Category bar">{@render categoryTabs()}</div>
  {:else}
    <div class="theme-toolbar" aria-label="Filter bar">
      {@render search()}
      {@render categoryTabs()}
      <div class="bar-fill"></div>
      <span class="joined-control bar-readout sq-3" role="status" aria-label="Apps shown">{results.length} / {APPS.length}</span>
    </div>
  {/if}

  <div class="content">
    {#if cards.length}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions (arrow keys move between the cards it lists) -->
      <ul class="grid" bind:this={grid} aria-label="Apps" onkeydown={gridKeydown}>
        {#each cards as card (card.app.id)}<li><Card app={card.app} runs={card.runs} preview={card.preview} noskill={noskill.has(card.app.id)} /></li>{/each}
      </ul>
    {:else}
      <div class="empty" bind:this={grid}>
        <iconify-icon icon="mdi:magnify" aria-hidden="true"></iconify-icon>
        <p>No app matches <q>{query}</q>{category ? ` in ${category}` : ''}.</p>
        <button class="theme-control" type="button" {@attach fromAction(squares, () => ({min: 3}))} onclick={reset}>Show all</button>
      </div>
    {/if}
    <About bind:element={about} appCount={APPS.length} categoryCount={CATEGORIES.length} {builtCount} />
  </div>
</main>

<style>
  .hub {
    --card-min-width: calc(9 * var(--toolbar-step));  /* nine squares: four cards across a 1600 px window, one on a phone */
    --search-icon-gap: var(--space-small);
    position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background);
  }
  .hub-name { margin: var(--zero); color: var(--text); font-family: var(--font-label); font-weight: normal; letter-spacing: var(--brand-tracking); }  /* the page heading: the text colour, unlike muted bar labels */
  .hub-search { display: flex; align-items: center; gap: var(--search-icon-gap); padding: var(--zero) var(--text-inset); color: var(--muted); background: var(--panel); }
  .hub-search input { flex: 1; min-width: var(--zero); height: var(--full); border: var(--zero); outline: none; background: transparent; color: var(--text); }
  .hub-search input::-webkit-search-cancel-button { display: none; }  /* the bar's own Clear button clears */
  :global(:root body .theme-toolbar .hub-search:focus-within) { z-index: var(--sticky-layer); border-color: var(--strong-line); }  /* the field raises like a focused button, all four edges */
  :global(:root body .theme-toolbar:has(.hub-search:focus-within)) { z-index: var(--raised-bar-layer); }
  .hub-tabs { display: flex; min-width: var(--zero); margin-left: calc(-1 * var(--line-width)); }  /* shares its first tab's left line with the control before it */
  :global(:root body .theme-toolbar > .hub-tabs:first-child) { margin-left: var(--zero); }
  :global(:root body .theme-toolbar .hub-tabs > button.theme-control:first-of-type) { margin-left: var(--zero); }  /* the strip already overlaps; its first tab keeps its left line inside the scroller */
  .hub-tabs button { flex: none; justify-content: center; }
  .count { font-family: var(--font-code); color: var(--muted); }  /* a number, not a word: the code face, muted beside its name */
  .content { flex: 1; min-height: var(--zero); overflow: auto; margin-top: calc(-1 * var(--line-width)); border-top: var(--line-width) solid var(--line); padding: var(--space-large); }
  .grid { list-style: none; margin: var(--zero); padding: var(--zero) var(--line-width) var(--line-width) var(--zero); display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--card-min-width), 1fr)); }  /* the padding holds the last column's and row's overlapping line */
  .grid li { display: flex; margin: var(--zero) calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) var(--zero); min-width: var(--zero); }  /* neighbouring cards share one line */
  .empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-medium); min-height: calc(6 * var(--toolbar-step)); border: var(--line-width) solid var(--line); background: var(--panel); color: var(--muted); }
  .empty p { margin: var(--zero); }
  .empty iconify-icon { transform: scale(calc(2 * var(--button-icon-scale))); }
  .empty button { border: var(--line-width) solid var(--line); justify-content: center; }
  .empty button:hover { border-color: var(--strong-line); }
</style>
