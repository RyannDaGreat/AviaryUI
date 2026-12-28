<!--
  Library: the collection. A filter bar (search, genre, decade, sort, favourites, layout), shelves (recently played, favourites), then every game.
  Inside a collection (Demos menu) the featured game plays in a theatre above the filtered games.
  Filters live in the URL hash (#/?q=&genre=&decade=&sort=&fav=1) so a view can be linked.
-->
<script>
  import {untrack} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import GameCard from "../components/GameCard.svelte";
  import GameRow from "../components/GameRow.svelte";
  import Theatre from "../components/Theatre.svelte";
  import {GAMES, GENRES, DECADES} from "../data/catalog.js";
  import {COLLECTION_BY_ID, gamesIn, featuredOf} from "../data/demos.js";
  import {filterGames, sortGames, SORTS} from "../lib/query.js";
  import {library, setPref, recentIds} from "../lib/state.svelte.js";
  import {route, replaceParams, go, hashFor} from "../lib/router.svelte.js";
  import {viewport} from "../lib/viewport.svelte.js";

  const THEATRE_SPLIT = 0.6;  // the featured game takes this share of the height; the user drags the divider
  let {demo = null} = $props();
  const collection = $derived(demo ? COLLECTION_BY_ID[demo] : null);

  const initial = untrack(() => route.params);
  let q = $state(initial.get("q") ?? ""), genre = $state(initial.get("genre") ?? ""), decade = $state(initial.get("decade") ?? "");
  let sort = $state(initial.get("sort") ?? "title"), onlyFavourites = $state(initial.get("fav") === "1");
  let featured = $state(null), search;

  const base = $derived(collection ? gamesIn(collection) : GAMES);
  const filtered = $derived(sortGames(filterGames(base, {q, genre, decade, favourites: onlyFavourites ? library.favourites : null}), sort, library.history));
  const filtering = $derived(!!(q || genre || decade || onlyFavourites));
  const recents = $derived(recentIds().map(id => GAMES.find(game => game.id === id)).filter(Boolean));
  const favourites = $derived(library.favourites.map(id => GAMES.find(game => game.id === id)).filter(Boolean));

  const genreItems = $derived([{value: "", label: "All genres"}, ...GENRES.filter(name => base.some(game => game.genre === name)).map(name => ({value: name, label: `${name} (${base.filter(game => game.genre === name).length})`}))]);
  const decadeItems = $derived([{value: "", label: "All decades"}, ...DECADES.map(value => ({value, label: value}))]);

  $effect(() => { if (collection) featured = featuredOf(collection) ?? null; else featured = null; });  // a new collection plays its own featured game
  $effect(() => {  // keep the URL in step with the filters (no new history entry)
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (genre) params.set("genre", genre);
    if (decade) params.set("decade", decade);
    if (sort !== "title") params.set("sort", sort);
    if (onlyFavourites) params.set("fav", "1");
    untrack(() => replaceParams(params));
  });

  /** Command. Clears every filter. */
  function clear() { q = ""; genre = ""; decade = ""; onlyFavourites = false; }

  /** Command. "/" focuses the search field (called by the app's shortcut handler). */
  export function focusSearch() { search?.focus(); search?.select(); }
</script>

{#snippet filterBar()}
  <div class="theme-toolbar" aria-label="Library search">
    <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input bind:this={search} type="search" placeholder="Search title, author, portal, tag" aria-label="Search games" bind:value={q} onkeydown={event => event.key === "Escape" && (q = "")} /></label>
    <button class="icon-button theme-control" type="button" aria-label="Clear filters" disabled={!filtering} onclick={clear}><iconify-icon icon="mdi:filter-off-outline"></iconify-icon></button>
    {#if !viewport.narrow}{@render dropdowns()}{/if}
    <button class="icon-button theme-control" class:active={onlyFavourites} type="button" aria-pressed={onlyFavourites} aria-label="Favourites only" onclick={() => onlyFavourites = !onlyFavourites}><iconify-icon icon={onlyFavourites ? "mdi:star" : "mdi:star-outline"}></iconify-icon></button>
    <button class="icon-button theme-control" class:active={library.prefs.layout === "grid"} type="button" aria-pressed={library.prefs.layout === "grid"} aria-label="Grid layout" onclick={() => setPref("layout", "grid")}><iconify-icon icon="mdi:view-grid-outline"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={library.prefs.layout === "list"} type="button" aria-pressed={library.prefs.layout === "list"} aria-label="List layout" onclick={() => setPref("layout", "list")}><iconify-icon icon="mdi:view-list-outline"></iconify-icon></button>
  </div>
  {#if viewport.narrow}<div class="theme-toolbar" aria-label="Library filters">{@render dropdowns()}</div>{/if}
{/snippet}

{#snippet dropdowns()}
  {#if !viewport.narrow}<span class="joined-control bar-readout" role="status" use:squares={{min: 3}}>{filtered.length} of {base.length}</span>{/if}
  <div class="bar-slot" class:sq-5={!viewport.narrow} class:grow={viewport.narrow}><Dropdown items={genreItems} value={genre} ariaLabel="Genre" onchange={value => genre = value} /></div>
  <div class="bar-slot" class:sq-3={!viewport.narrow} class:grow={viewport.narrow}><Dropdown items={decadeItems} value={decade} ariaLabel="Decade" onchange={value => decade = value} /></div>
  <div class="bar-slot" class:sq-4={!viewport.narrow} class:grow={viewport.narrow}><Dropdown items={SORTS} value={sort} ariaLabel="Sort order" onchange={value => sort = value} /></div>
{/snippet}

{#snippet shelf(games, onopen)}
  {#if library.prefs.layout === "list"}
    <div class="list">{#each games as game (game.id)}<GameRow {game} {onopen} active={featured?.id === game.id} />{/each}</div>
  {:else}
    <div class="grid">{#each games as game (game.id)}<GameCard {game} {onopen} active={featured?.id === game.id} />{/each}</div>
  {/if}
{/snippet}

{#snippet body()}
  <div class="pane-body">
  {@render filterBar()}
  <div class="scroll-wrap"><div class="scroll">
    {#if !filtering && !collection}
      <p class="plaque">{GAMES.length} Flash games, each the original .swf its author published, played in your browser by Ruffle. Nothing is remade.<a href={hashFor("archive")}>Why this exists<iconify-icon icon="mdi:arrow-right"></iconify-icon></a></p>
    {/if}
    {#if !filtering && !collection && recents.length}
      <h2 class="label">Recently played</h2>
      <div class="grid one-row">{#each recents as game (game.id)}<GameCard {game} />{/each}</div>
    {/if}
    {#if !filtering && !collection && favourites.length}
      <h2 class="label">Favourites</h2>
      <div class="grid one-row">{#each favourites as game (game.id)}<GameCard {game} />{/each}</div>
    {/if}
    <h2 class="label">{collection ? collection.title : filtering ? "Results" : "Every game"}<span class="count">{filtered.length}</span></h2>
    {#if filtered.length}
      {@render shelf(filtered, collection ? game => featured = game : null)}
    {:else}
      <div class="empty" role="status">
        <iconify-icon icon="mdi:magnify-close"></iconify-icon>
        <p>No game matches{q ? ` "${q}"` : ""}{genre ? ` in ${genre}` : ""}{decade ? ` from the ${decade}` : ""}{onlyFavourites ? " among your favourites" : ""}.</p>
        <button class="theme-control" type="button" onclick={clear}>Clear filters</button>
      </div>
    {/if}
  </div></div>
  </div>
{/snippet}

<div class="library">
  {#if collection}
    <div class="theme-toolbar" aria-label="Collection">
      <span class="bar-label joined-control" use:squares={{min: 3}}><iconify-icon icon={collection.icon}></iconify-icon>Collection</span>
      <span class="bar-text name">{collection.title}</span>
      <span class="bar-text blurb">{collection.blurb}</span>
      <div class="bar-fill"></div>
      <button class="theme-control sq-4" type="button" onclick={() => go("library")}><iconify-icon icon="mdi:close"></iconify-icon>Leave</button>
    </div>
  {/if}
  <div class="main" class:attached={collection}>
    {#if collection && featured}
      <SplitPane orientation="vertical" splits={[THEATRE_SPLIT]}>
        {#snippet children(pane)}
          <div class="fill">{#if pane === 0}<Theatre game={featured} />{:else}{@render body()}{/if}</div>
        {/snippet}
      </SplitPane>
    {:else}
      {@render body()}
    {/if}
  </div>
</div>

<style>
  .library { position: absolute; inset: var(--zero); display: flex; flex-direction: column; }
  .main { flex: 1; min-height: var(--zero); position: relative; }
  .main.attached { margin-top: calc(-1 * var(--line-width)); }  /* shares the collection bar's bottom line */
  .fill { position: absolute; inset: var(--zero); }
  .pane-body { position: absolute; inset: var(--zero); display: flex; flex-direction: column; }
  .scroll-wrap { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }
  .scroll { position: absolute; inset: var(--zero); overflow: auto; padding: var(--space-large); background: var(--background); }
  .plaque { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-medium); margin: var(--zero) var(--zero) var(--space-large); font-size: var(--font-size-normal); color: var(--muted); line-height: 1.5; }
  .plaque a { color: var(--accent); text-decoration: none; display: inline-flex; align-items: center; gap: var(--space-small); }
  .plaque a:hover { text-decoration: underline; }
  .label { display: flex; align-items: center; gap: var(--space-medium); margin: var(--space-large) var(--zero) var(--space-medium); font: inherit; font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); }
  .label:first-child { margin-top: var(--zero); }
  .count { font-family: var(--font-code); color: var(--text); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--card-min-width), 1fr)); padding: var(--zero) var(--line-width) var(--line-width) var(--zero); }  /* cards overlap their neighbours by one line (GameCard) */
  .grid.one-row { grid-template-rows: auto; grid-auto-rows: var(--zero); overflow: hidden; }  /* a shelf is one row: the games that do not fit are not drawn */
  .list { display: flex; flex-direction: column; padding: var(--zero) var(--zero) var(--line-width) var(--zero); }
  .grow { flex: 1; min-width: var(--zero); }
  .name { color: var(--text); font-family: var(--font-label); font-size: var(--font-size-normal); }
  .empty { display: flex; flex-direction: column; align-items: center; gap: var(--space-medium); padding: calc(3 * var(--toolbar-height)) var(--space-large); color: var(--muted); text-align: center; }
  .empty iconify-icon { width: calc(2 * var(--toolbar-height)); height: calc(2 * var(--toolbar-height)); font-size: calc(2 * var(--toolbar-height)); }
  .empty p { margin: var(--zero); }
</style>
