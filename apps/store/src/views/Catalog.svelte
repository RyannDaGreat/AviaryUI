<script module>
  import {viewport, NARROW} from "../lib/viewport.svelte.js";
  /** Whether the filter pane shows; kept while the shopper moves around the shop. Starts closed on narrow windows. */
  const pane = $state({open: viewport.width >= NARROW});
</script>

<script>
  /**
   * The catalogue: filter pane (facets with counts, price, rating, stock) beside the results (category tabs, count, sort,
   * layout) over the store banner and a bento grid of product cards. Filters live in the URL query, so back/forward and
   * links keep them.
   */
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";
  import ProductCard from "../components/ProductCard.svelte";
  import FacetPane from "../components/FacetPane.svelte";
  import {store, app, setting} from "../lib/state.svelte.js";
  import {route, replaceQuery} from "../lib/router.svelte.js";
  import {SORTS, filterProducts, sortProducts, filtersFromQuery, queryFromFilters, activeCount} from "../lib/catalog.js";
  import {heroSvg, svgUrl} from "../art/render.js";
  import {money} from "../lib/pricing.js";

  const shop = $derived(store());
  const filters = $derived(filtersFromQuery(route.query));
  const results = $derived(sortProducts(filterProducts(shop.products, filters), filters.sort));
  const chosenCategories = $derived(filters.facets.category ?? []);
  const showHero = $derived(!filters.q && activeCount(filters) === 0);

  /** Command. Replace the filters in the URL. */
  const setFilters = next => replaceQuery(queryFromFilters(next));
  /** Command. Show one category (or all, for null). */
  const pickCategory = category => setFilters({...filters, facets: {...filters.facets, category: category ? [category] : []}});
</script>

{#snippet resultsPane()}
<section class="results" aria-label="Products">
  <div class="theme-toolbar" aria-label="Results bar">
    <button class="theme-control icon-button filter-toggle" class:active={pane.open} aria-pressed={pane.open} type="button" aria-label={pane.open ? "Hide filters" : "Show filters"} onclick={() => { pane.open = !pane.open; }}>
      <iconify-icon icon="mdi:filter-variant"></iconify-icon>{#if activeCount(filters)}<span class="badge mono">{activeCount(filters)}</span>{/if}
    </button>
    <div class="cats scroll-edges" use:scrollEdges role="group" aria-label="Categories">
      <button class="theme-control theme-tab" use:squares={{min: 2}} class:active={!chosenCategories.length} aria-pressed={!chosenCategories.length} type="button" onclick={() => pickCategory(null)}>All</button>
      {#each shop.categories as category}
        {@const on = chosenCategories.length === 1 && chosenCategories[0] === category}
        <button class="theme-control theme-tab" use:squares={{min: 2}} class:active={on} aria-pressed={on} type="button" onclick={() => pickCategory(category)}>{category}</button>
      {/each}
    </div>
    <div class="bar-fill"></div>
    <span class="joined-control bar-readout sq-3" role="status">{results.length} {results.length === 1 ? "item" : "items"}</span>
    <div class="bar-slot sq-5"><Dropdown items={SORTS} value={filters.sort} ariaLabel="Sort" onchange={sort => setFilters({...filters, sort})} /></div>
    <button class="theme-control icon-button" class:active={app.prefs.density === "grid"} aria-pressed={app.prefs.density === "grid"} type="button" aria-label="Grid" onclick={() => setting(() => { app.prefs.density = "grid"; })}><iconify-icon icon="mdi:view-grid-outline"></iconify-icon></button>
    <button class="theme-control icon-button" class:active={app.prefs.density === "list"} aria-pressed={app.prefs.density === "list"} type="button" aria-label="List" onclick={() => setting(() => { app.prefs.density = "list"; })}><iconify-icon icon="mdi:view-agenda-outline"></iconify-icon></button>
  </div>
  <div class="scroller">
    {#if showHero}
      <header class="hero">
        <img src={svgUrl(heroSvg(shop.id))} alt="" />
        <div class="hero-text">
          <p class="kicker">{shop.name}</p>
          <h1>{shop.hero.title}</h1>
          <p class="sub">{shop.hero.subtitle}</p>
          <button class="theme-control hero-cta" type="button" use:squares={{min: 4}} onclick={() => pickCategory(shop.hero.category)}>{shop.hero.cta}<iconify-icon icon="mdi:arrow-right"></iconify-icon></button>
        </div>
      </header>
      <div class="perks bento" aria-label="Shop perks">
        <span><iconify-icon icon="mdi:truck-fast-outline"></iconify-icon>Free US standard shipping over {money(shop.freeShippingOver)}</span>
        {#each shop.promos as promo}<span><iconify-icon icon="mdi:ticket-percent-outline"></iconify-icon><b class="mono">{promo.code}</b>{promo.description}</span>{/each}
      </div>
    {/if}
    {#if results.length}
      <div class="grid bento" class:list={app.prefs.density === "list"}>
        {#each results as product (product.id)}<ProductCard {product} layout={app.prefs.density} />{/each}
      </div>
    {:else}
      <div class="empty-state">
        <iconify-icon icon="mdi:magnify-close"></iconify-icon>
        <p>Nothing matches{filters.q ? ` "${filters.q}"` : ""} with these filters.</p>
        <button class="theme-control solo" type="button" use:squares={{min: 3}} onclick={() => setFilters({q: "", sort: filters.sort, facets: {}, min: null, max: null, rating: 0, inStock: false})}>Clear all</button>
      </div>
    {/if}
  </div>
</section>
{/snippet}

<div class="catalog">
  {#if pane.open}
  <SplitPane orientation="horizontal" splits={[0.18]} minPanePx={240}>
    {#snippet children(index)}
      {#if index === 0}
        <FacetPane {shop} {filters} onchange={setFilters} />
      {:else}
        {@render resultsPane()}
      {/if}
    {/snippet}
  </SplitPane>
  {:else}
    {@render resultsPane()}
  {/if}
</div>

<style>
  .catalog { position: absolute; inset: var(--zero); }
  .results { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .filter-toggle { position: relative; }
  .badge { position: absolute; top: var(--space-small); right: var(--space-small); min-width: var(--icon-size); line-height: var(--icon-size); padding: var(--zero) var(--star-gap); background: var(--accent); color: var(--accent-contrast); font-size: var(--font-size-small); letter-spacing: normal; border-radius: var(--full); }
  .cats { display: flex; height: var(--full); min-width: var(--zero); flex: 0 1 auto; margin-left: calc(-1 * var(--line-width)); isolation: isolate; }  /* overlaps the filter button like a tab strip; isolated, so its edge shadows never paint over the readout beside it */
  :global(:root body) .theme-toolbar .cats > :global(button:first-child) { margin-left: var(--zero); }  /* the row, not its first tab, overlaps: the scroller would clip that tab's left edge */
  .scroller { flex: 1; min-height: var(--zero); overflow: auto; padding-bottom: var(--pane-gutter); }
  .hero { position: relative; height: var(--hero-height); overflow: hidden; border-bottom: var(--line-width) solid var(--line); }
  .hero img { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); object-fit: cover; object-position: 60% 50%; }
  .hero::after { content: ""; position: absolute; inset: var(--zero); background: var(--scrim-hero); }
  .hero-text { position: relative; z-index: 1; height: var(--full); display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: var(--space-medium);
    padding: var(--zero) calc(2 * var(--pane-gutter)); color: var(--hero-ink); max-width: min(var(--reading-width), var(--hero-text-share)); }
  .kicker { margin: var(--zero); font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); opacity: 0.85; }
  h1 { margin: var(--zero); font-family: var(--font-label); font-weight: 400; font-size: var(--hero-title-size); line-height: 1.05; letter-spacing: normal; }
  .sub { margin: var(--zero); font-size: var(--font-size-normal); line-height: 1.5; opacity: 0.92; }
  .hero-cta { height: var(--toolbar-height); justify-content: center; background: var(--accent); color: var(--accent-contrast); border: var(--line-width) solid var(--accent); }
  .hero-cta:hover { outline: var(--line-width) solid var(--hero-ink); outline-offset: var(--zero); }
  .hero-cta iconify-icon { transform: none; }
  .perks { grid-template-columns: repeat(auto-fit, minmax(calc(7 * var(--toolbar-step)), 1fr)); border-top: var(--zero); border-left: var(--zero); }
  .perks > span { display: flex; align-items: center; gap: var(--space-small); min-height: var(--toolbar-height); padding: var(--zero) var(--pane-gutter); background: var(--panel); color: var(--muted); font-size: var(--font-size-small); }
  .perks > span:last-child { border-right: var(--zero); }
  .perks b { color: var(--text); font-weight: 400; }
  .grid { margin: var(--pane-gutter) var(--pane-gutter) var(--zero); grid-template-columns: repeat(auto-fill, minmax(var(--card-min), 1fr)); }
  .grid.list { grid-template-columns: 1fr; }
  .solo { height: var(--toolbar-height); justify-content: center; border: var(--line-width) solid var(--line); }
</style>
