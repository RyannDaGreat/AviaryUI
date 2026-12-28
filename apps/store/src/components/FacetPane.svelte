<script>
  /**
   * The filter pane: one collapsible group per store facet (options with live counts), then price (histogram and
   * min/max), rating and stock. Reports a whole new filters object through onchange.
   */
  import {facetOptions, filterProducts, activeCount} from "../lib/catalog.js";
  import {money} from "../lib/pricing.js";
  import Stars from "./Stars.svelte";
  let {shop, filters, onchange} = $props();

  const PRICE_BINS = 12;  // histogram columns: enough to show the price spread, each still several pixels wide
  const RATINGS = [4, 3, 2];  // "n stars & up" rows
  let closed = $state({});  // group key -> true when collapsed
  const active = $derived(activeCount(filters));
  const swatches = $derived(Object.fromEntries(shop.products.flatMap(p => p.options.filter(o => o.name === "Colour").flatMap(o => o.values.map(v => [v.label, v.swatch])))));
  const groups = $derived(shop.facets.map(facet => ({...facet, options: facetOptions(shop.products, filters, facet.key, facet.key === "category" ? shop.categories : null)})).filter(group => group.options.length > 1));
  const prices = $derived(shop.products.map(p => p.price));
  const low = $derived(Math.floor(Math.min(...prices))), high = $derived(Math.ceil(Math.max(...prices)));
  const pricePool = $derived(filterProducts(shop.products, {...filters, min: null, max: null}));
  const bins = $derived(Array.from({length: PRICE_BINS}, (_, i) => {
    const from = low + (high - low) * i / PRICE_BINS, to = low + (high - low) * (i + 1) / PRICE_BINS;
    return {from, to, all: shop.products.filter(p => p.price >= from && (p.price < to || i === PRICE_BINS - 1)).length, live: pricePool.filter(p => p.price >= from && (p.price < to || i === PRICE_BINS - 1)).length};
  }));
  const tallest = $derived(Math.max(1, ...bins.map(bin => bin.all)));

  /** Command. Toggle one option of a facet. */
  function toggle(key, value) {
    const chosen = filters.facets[key] ?? [];
    onchange({...filters, facets: {...filters.facets, [key]: chosen.includes(value) ? chosen.filter(v => v !== value) : [...chosen, value]}});
  }
  /** Command. Set the price bounds from a histogram column (clicking it again clears). */
  function pickBin(bin) {
    const same = filters.min === Math.floor(bin.from) && filters.max === Math.ceil(bin.to);
    onchange({...filters, min: same ? null : Math.floor(bin.from), max: same ? null : Math.ceil(bin.to)});
  }
  /** Pure function. A number from a price field, or null when empty. Examples: parsePrice("") // null; parsePrice("40") // 40 */
  const parsePrice = text => text.trim() === "" || Number.isNaN(Number(text)) ? null : Number(text);
  const clearAll = () => onchange({...filters, facets: {}, min: null, max: null, rating: 0, inStock: false});
</script>

{#snippet head(key, label, count)}
  <button class="head" type="button" aria-expanded={!closed[key]} onclick={() => { closed[key] = !closed[key]; }}>
    <span>{label}</span>{#if count}<span class="badge mono">{count}</span>{/if}<iconify-icon icon={closed[key] ? "mdi:chevron-down" : "mdi:chevron-up"}></iconify-icon>
  </button>
{/snippet}

<aside class="facets" aria-label="Filters">
  <div class="theme-toolbar" aria-label="Filter bar">
    <span class="bar-label">Filters</span>
    <div class="bar-fill"></div>
    <button class="theme-control sq-3" type="button" disabled={!active} onclick={clearAll}>Clear</button>
  </div>
  <div class="scroll">
    {#each groups as group (group.key)}
      <section>
        {@render head(group.key, group.label, (filters.facets[group.key] ?? []).length)}
        {#if !closed[group.key]}
          <ul role="group" aria-label={group.label}>
            {#each group.options as option (option.value)}
              {@const on = (filters.facets[group.key] ?? []).includes(option.value)}
              <li><button class="row" class:dim={!option.count && !on} type="button" role="checkbox" aria-checked={on} onclick={() => toggle(group.key, option.value)}>
                <iconify-icon icon={on ? "mdi:checkbox-marked" : "mdi:checkbox-blank-outline"}></iconify-icon>
                {#if group.key === "option:Colour" && swatches[option.value]}<span class="swatch" style:background={swatches[option.value]}></span>{/if}
                <span class="label">{option.value}</span><span class="n mono">{option.count}</span>
              </button></li>
            {/each}
          </ul>
        {/if}
      </section>
    {/each}

    <section>
      {@render head("price", "Price", (filters.min !== null) + (filters.max !== null))}
      {#if !closed.price}
        <div class="price">
          <div class="histogram" role="group" aria-label="Price ranges">
            {#each bins as bin}
              {@const on = filters.min !== null && filters.max !== null && bin.from >= filters.min - 1 && bin.to <= filters.max + 1}
              <button type="button" class="bin" class:on aria-label="{money(Math.floor(bin.from))} to {money(Math.ceil(bin.to))}, {bin.live} items" onclick={() => pickBin(bin)}>
                <span class="all" style:height="{bin.all / tallest * 100}%"></span><span class="live" style:height="{bin.live / tallest * 100}%"></span>
              </button>
            {/each}
          </div>
          <div class="range">
            <label class="field"><span>Min</span><input type="number" min="0" placeholder={String(low)} value={filters.min ?? ""} onchange={event => onchange({...filters, min: parsePrice(event.currentTarget.value)})} /></label>
            <label class="field"><span>Max</span><input type="number" min="0" placeholder={String(high)} value={filters.max ?? ""} onchange={event => onchange({...filters, max: parsePrice(event.currentTarget.value)})} /></label>
          </div>
        </div>
      {/if}
    </section>

    <section>
      {@render head("rating", "Rating", filters.rating ? 1 : 0)}
      {#if !closed.rating}
        <ul role="radiogroup" aria-label="Rating">
          {#each RATINGS as stars}
            <li><button class="row" type="button" role="radio" aria-checked={filters.rating === stars} onclick={() => onchange({...filters, rating: filters.rating === stars ? 0 : stars})}>
              <iconify-icon icon={filters.rating === stars ? "mdi:radiobox-marked" : "mdi:radiobox-blank"}></iconify-icon><Stars value={stars} size="var(--font-size-small)" /><span class="label">& up</span>
            </button></li>
          {/each}
        </ul>
      {/if}
    </section>

    <section>
      {@render head("stock", "Availability", filters.inStock ? 1 : 0)}
      {#if !closed.stock}
        <ul><li><button class="row" type="button" role="checkbox" aria-checked={filters.inStock} onclick={() => onchange({...filters, inStock: !filters.inStock})}>
          <iconify-icon icon={filters.inStock ? "mdi:checkbox-marked" : "mdi:checkbox-blank-outline"}></iconify-icon><span class="label">In stock only</span>
        </button></li></ul>
      {/if}
    </section>
  </div>
</aside>

<style>
  .facets { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); }
  .scroll { flex: 1; min-height: var(--zero); overflow: auto; }
  section { border-top: var(--line-width) solid var(--line); }
  section:first-child { border-top: var(--zero); }  /* the bar above draws that line */
  section:last-child { border-bottom: var(--line-width) solid var(--line); }
  .head { display: flex; align-items: center; gap: var(--space-small); width: var(--full); height: var(--toolbar-height); padding: var(--zero) var(--text-inset) var(--zero) var(--pane-gutter); border: var(--zero); background: none; cursor: pointer;
    font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--text); text-align: left; }
  .head > span:first-child { flex: 1; }
  .head:hover { background: var(--hover); }
  .head iconify-icon { color: var(--muted); }
  .badge { min-width: var(--icon-size); padding: var(--zero) var(--space-small); background: var(--accent); color: var(--accent-contrast); text-align: center; letter-spacing: normal; }
  ul { list-style: none; margin: var(--zero); padding: var(--zero) var(--zero) var(--space-small); }
  .row { display: flex; align-items: center; gap: var(--space-small); width: var(--full); height: var(--facet-row); padding: var(--zero) var(--pane-gutter); border: var(--zero); background: none; cursor: pointer; text-align: left; color: var(--text); }
  .row:hover { background: var(--hover); }
  .row:focus { outline: none; background: var(--hover); }
  .row iconify-icon { color: var(--muted); flex: none; }
  .row[aria-checked="true"] iconify-icon { color: var(--accent); }
  .row.dim { color: var(--muted); }
  .label { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .n { color: var(--muted); font-size: var(--font-size-small); letter-spacing: normal; }
  .swatch { width: var(--swatch-small); height: var(--swatch-small); border-radius: var(--full); flex: none; box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) rgb(0 0 0 / 20%); }
  .price { padding: var(--zero) var(--pane-gutter) var(--pane-gutter); display: flex; flex-direction: column; gap: var(--space-medium); }
  .histogram { display: flex; align-items: flex-end; height: calc(2 * var(--toolbar-height)); gap: var(--star-gap); border-bottom: var(--line-width) solid var(--line); }
  .bin { position: relative; flex: 1; height: var(--full); padding: var(--zero); border: var(--zero); background: none; cursor: pointer; }
  .bin span { position: absolute; left: var(--zero); right: var(--zero); bottom: var(--zero); }
  .bin .all { background: var(--line); }
  .bin .live { background: color-mix(in srgb, var(--accent) 55%, var(--line)); }
  .bin.on .live, .bin:hover .live { background: var(--accent); }
  .range { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-medium); }
</style>
