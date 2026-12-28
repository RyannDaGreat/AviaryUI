<script>
  import Icon from './Icon.svelte';
  import Filters from './Filters.svelte';
  import ProductCard from './ProductCard.svelte';
  import { app, route, getStore, filtersFor, ratingOf, toast, go, storePath } from '../lib/state.svelte.js';
  import { runQuery, SORTS, defaultFilters, tokenize } from '../lib/search.js';
  import { backdropURL } from '../lib/art.js';
  import { money, moneyShort, isTyping } from '../lib/util.js';

  const store = $derived(getStore(route.store));
  const f = $derived(store ? filtersFor(store.id) : null);
  let limit = $state(24);

  const result = $derived.by(() => (store && f ? runQuery(store.products, f, (p) => ratingOf(p, store.id).avg) : null));
  const tokens = $derived(f ? tokenize(f.q) : []);
  const bounds = $derived.by(() => {
    const ps = store.products.map((p) => p.price).sort((a, b) => a - b);
    const min = ps[0] || 0, max = ps[ps.length - 1] || 100;
    const r = (n) => Math.round(n / 5) * 5;
    const a = r(ps[Math.floor(ps.length / 3)] || 50), b = r(ps[Math.floor((ps.length * 2) / 3)] || 100);
    return { min, max, presets: [[null, a, 'Under ' + moneyShort(a)], [a, b, moneyShort(a) + '–' + moneyShort(b)], [b, null, moneyShort(b) + '+']] };
  });
  const sorts = $derived(SORTS.filter((s) => !s.onlySearch || tokens.length));

  const chips = $derived.by(() => {
    if (!f) return [];
    const c = [];
    if (f.q.trim()) c.push({ label: `“${f.q.trim()}”`, clear: () => (f.q = '') });
    f.cats.forEach((v) => c.push({ label: v, clear: () => f.cats.splice(f.cats.indexOf(v), 1) }));
    f.brands.forEach((v) => c.push({ label: v, clear: () => f.brands.splice(f.brands.indexOf(v), 1) }));
    f.colours.forEach((v) => c.push({ label: v, clear: () => f.colours.splice(f.colours.indexOf(v), 1) }));
    f.sizes.forEach((v) => c.push({ label: 'Size ' + v, clear: () => f.sizes.splice(f.sizes.indexOf(v), 1) }));
    if (f.min != null || f.max != null)
      c.push({ label: `${f.min != null ? money(f.min) : 'Any'} – ${f.max != null ? money(f.max) : 'Any'}`, clear: () => ((f.min = null), (f.max = null)) });
    if (f.rating) c.push({ label: f.rating + '★ & up', clear: () => (f.rating = 0) });
    if (f.inStock) c.push({ label: 'In stock', clear: () => (f.inStock = false) });
    if (f.onSale) c.push({ label: 'On sale', clear: () => (f.onSale = false) });
    return c;
  });

  function clearAll() {
    const sort = f.sort, view = f.view;
    Object.assign(f, defaultFilters(), { sort: sort === 'relevance' ? 'featured' : sort, view });
    if (location.hash.includes('?')) history.replaceState(null, '', location.pathname + location.search + '#' + storePath(store.id));
  }
  function cycleSort(d) {
    const ids = sorts.map((s) => s.id);
    const i = (ids.indexOf(f.sort) + d + ids.length) % ids.length;
    f.sort = ids[i];
    toast('Sorted by: ' + sorts[i].label);
  }
  function key(e) {
    if (route.name !== 'catalogue' || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'f') app.ui.filters = !app.ui.filters;
    else if (e.key === 'g') f.view = f.view === 'grid' ? 'list' : 'grid';
    else if (e.key === '[') cycleSort(-1);
    else if (e.key === ']') cycleSort(1);
    else if (e.key === 'x') clearAll();
    else return;
    e.preventDefault();
  }
  $effect(() => {
    // reset paging when filters change
    f && result && (limit = 24);
  });
  const hero = $derived(store ? backdropURL(store.motif, [store.theme.deep, store.theme.deep], 'scene', 'hero-' + store.id, store.theme.accent, '#000') : '');
</script>

<svelte:window onkeydown={key} />

{#if !store}
  <div class="container page empty"><h3>That store doesn’t exist</h3><p>It may have been removed from the catalogue.</p><a class="btn primary" href="#/">Back to the start</a></div>
{:else}
  <section class="banner" style:--hero={hero}>
    <div class="container bin">
      <p class="eyebrow">{store.tagline}</p>
      <h1>{store.heroTitle}</h1>
      <p class="sub">{store.heroSub}</p>
      <div class="row wrap">
        {#each store.promos.slice(0, 1) as pr}<span class="promo">Demo code <b>{pr.code}</b>: {pr.label}</span>{/each}
        <span class="promo">Free standard shipping over {money(store.freeShipOver)}</span>
      </div>
    </div>
  </section>

  <div class="container page cat">
    <div class={["side card pad", { "open": app.ui.filters }]}>
      <button class="btn sm close" onclick={() => (app.ui.filters = false)}><Icon name="close" size={15} /> Close</button>
      <Filters {store} {f} facets={result.facets} {bounds} onclear={clearAll} />
    </div>
    {#if app.ui.filters}<button class="scrim" aria-label="Close filters" onclick={() => (app.ui.filters = false)}></button>{/if}

    <div class="main">
      <div class="toolbar">
        <button class="btn sm fbtn" onclick={() => (app.ui.filters = true)}><Icon name="sliders" size={16} /> Filters {chips.length ? `(${chips.length})` : ''}</button>
        <div class="count" aria-live="polite"><b>{result.items.length}</b> of {store.products.length} products</div>
        <span class="spacer"></span>
        <label class="sortlbl">Sort
          <select bind:value={f.sort} aria-label="Sort products">
            {#each sorts as s (s.id)}<option value={s.id}>{s.label}</option>{/each}
          </select>
        </label>
        <div class="seg" role="group" aria-label="View">
          <button class={[{ "on": f.view === 'grid' }]} onclick={() => (f.view = 'grid')} aria-label="Grid view" aria-pressed={f.view === 'grid'}><Icon name="grid" size={17} /></button>
          <button class={[{ "on": f.view === 'list' }]} onclick={() => (f.view = 'list')} aria-label="List view" aria-pressed={f.view === 'list'}><Icon name="list" size={17} /></button>
        </div>
      </div>

      {#if chips.length}
        <div class="chips" aria-label="Active filters">
          {#each chips as c}
            <button class="fchip" onclick={c.clear}>{c.label} <Icon name="close" size={13} /></button>
          {/each}
          <button class="btn sm ghost" onclick={clearAll}>Clear all</button>
        </div>
      {/if}

      {#if result.items.length === 0}
        <div class="empty card">
          <h3>No products match</h3>
          <p>Try removing a filter{tokens.length ? ' or checking the spelling of your search' : ''}.</p>
          <button class="btn primary" onclick={clearAll}>Clear filters</button>
        </div>
      {:else}
        <div class={["grid", { "list": f.view === 'list' }]}>
          {#each result.items.slice(0, limit) as p, i (p.id)}
            <ProductCard product={p} {store} view={f.view} {tokens} index={i} />
          {/each}
        </div>
        {#if result.items.length > limit}
          <div class="more"><button class="btn" onclick={() => (limit += 24)}>Show more ({result.items.length - limit} left)</button></div>
        {/if}
      {/if}
    </div>
  </div>
{/if}

<style>
  .banner {
    background-color: var(--deep);
    background-image: linear-gradient(90deg, color-mix(in srgb, var(--deep) 92%, transparent) 20%, transparent 90%), var(--hero);
    background-size: cover;
    background-position: center;
    color: #fff;
    padding: 46px 0 40px;
  }
  .bin {
    max-width: 1280px;
  }
  .eyebrow {
    text-transform: uppercase;
    letter-spacing: 0.14em;
    font-size: 0.78rem;
    color: color-mix(in srgb, var(--accent) 40%, #fff);
    font-weight: 700;
    margin-bottom: 6px;
  }
  .banner h1 {
    font-size: clamp(2rem, 4.5vw, 3.2rem);
    max-width: 720px;
    margin-bottom: 8px;
  }
  .sub {
    max-width: 560px;
    color: #d3e3ee;
    font-size: 1.05rem;
  }
  .promo {
    background: rgba(255, 255, 255, 0.12);
    border: 1px solid rgba(255, 255, 255, 0.22);
    padding: 5px 13px;
    border-radius: 999px;
    font-size: 0.85rem;
  }
  .promo b {
    letter-spacing: 0.06em;
    color: color-mix(in srgb, var(--accent) 35%, #fff);
  }
  .cat {
    display: grid;
    grid-template-columns: 250px 1fr;
    gap: 24px;
    align-items: start;
    padding-top: 22px;
  }
  .side {
    position: sticky;
    top: 130px;
    max-height: calc(100vh - 150px);
    overflow: auto;
  }
  .close, .fbtn, .scrim {
    display: none;
  }
  .toolbar {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }
  .sortlbl {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.85rem;
    color: var(--muted);
    font-weight: 600;
  }
  .sortlbl select {
    width: auto;
    padding: 0.4em 0.7em;
  }
  .seg {
    display: inline-flex;
    border: 1.5px solid var(--line);
    border-radius: 10px;
    overflow: hidden;
    background: var(--card);
  }
  .seg button {
    border: 0;
    background: none;
    padding: 6px 10px;
    cursor: pointer;
    display: grid;
    place-items: center;
  }
  .seg button.on {
    background: var(--deep);
    color: #fff;
  }
  .chips {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 14px;
    align-items: center;
  }
  .fchip {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    border: 0;
    background: color-mix(in srgb, var(--accent) 14%, var(--card));
    color: var(--ink);
    padding: 5px 11px;
    border-radius: 999px;
    cursor: pointer;
    font-size: 0.85rem;
    font-weight: 600;
  }
  .fchip:hover {
    background: color-mix(in srgb, var(--accent) 28%, var(--card));
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 18px;
  }
  .grid.list {
    grid-template-columns: 1fr;
  }
  .more {
    text-align: center;
    margin: 24px 0;
  }
  @media (max-width: 900px) {
    .cat {
      grid-template-columns: 1fr;
    }
    .side {
      position: fixed;
      inset: 0 auto 0 0;
      width: min(340px, 90vw);
      max-height: none;
      z-index: 90;
      border-radius: 0 var(--radius) var(--radius) 0;
      transform: translateX(-105%);
      transition: transform 0.25s;
    }
    .side.open {
      transform: none;
    }
    .close, .fbtn {
      display: inline-flex;
    }
    .close {
      margin-bottom: 10px;
    }
    .scrim {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 80;
      background: rgba(8, 20, 30, 0.5);
      border: 0;
    }
  }
  @media (max-width: 520px) {
    .grid {
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
    }
    :global(.pc.list) {
      flex-direction: column;
    }
    :global(.pc.list .media) {
      width: 100% !important;
    }
  }
</style>
