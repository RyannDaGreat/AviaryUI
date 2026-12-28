<script>
  import Icon from './Icon.svelte';
  let { store, f, facets, bounds, onclear } = $props();

  const cats = $derived(allKeys(store.products.map((p) => p.category), facets.cats, f.cats));
  const brands = $derived(allKeys(store.products.map((p) => p.brand), facets.brands, f.brands));
  const colours = $derived.by(() => {
    const m = new Map();
    for (const p of store.products) for (const c of p.colours) if (!m.has(c.name)) m.set(c.name, c.hex);
    return [...m].map(([name, hex]) => ({ name, hex, n: facets.colours.get(name) || 0 }));
  });
  const sizes = $derived(allKeys(store.products.flatMap((p) => p.sizes || []), facets.sizes, f.sizes));

  function allKeys(list, counts, selected) {
    return [...new Set(list)].sort().map((k) => ({ k, n: counts.get(k) || 0 })).filter((x) => x.n > 0 || selected.includes(x.k));
  }
  function toggle(arr, v) {
    const i = arr.indexOf(v);
    if (i >= 0) arr.splice(i, 1);
    else arr.push(v);
  }
  function num(v) {
    const n = parseFloat(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  const active = $derived(f.cats.length + f.brands.length + f.colours.length + f.sizes.length + (f.min != null) + (f.max != null) + (f.rating > 0) + f.inStock + f.onSale);
</script>

<aside class="filters" aria-label="Filters">
  <div class="fh">
    <h2>Filters</h2>
    {#if active}<button class="btn sm ghost" onclick={onclear}>Clear all ({active})</button>{/if}
  </div>

  <details open>
    <summary>Category</summary>
    {#each cats as { k, n } (k)}
      <label class={["opt", { "dim": n === 0 }]}><input type="checkbox" checked={f.cats.includes(k)} onchange={() => toggle(f.cats, k)} /><span class="grow">{k}</span><small>{n}</small></label>
    {/each}
  </details>

  <details open>
    <summary>Brand</summary>
    {#each brands as { k, n } (k)}
      <label class={["opt", { "dim": n === 0 }]}><input type="checkbox" checked={f.brands.includes(k)} onchange={() => toggle(f.brands, k)} /><span class="grow">{k}</span><small>{n}</small></label>
    {/each}
  </details>

  <details open>
    <summary>Price</summary>
    <div class="row price">
      <input type="number" min="0" inputmode="decimal" placeholder={'$' + Math.floor(bounds.min)} aria-label="Minimum price" value={f.min ?? ''} onchange={(e) => (f.min = num(e.currentTarget.value))} />
      <span>to</span>
      <input type="number" min="0" inputmode="decimal" placeholder={'$' + Math.ceil(bounds.max)} aria-label="Maximum price" value={f.max ?? ''} onchange={(e) => (f.max = num(e.currentTarget.value))} />
    </div>
    <div class="row wrap presets">
      {#each bounds.presets as [a, b, label]}
        <button class={["chip", { "on": f.min === a && f.max === b }]} onclick={() => { f.min = a; f.max = b; }}>{label}</button>
      {/each}
    </div>
  </details>

  <details open>
    <summary>Colour</summary>
    <div class="swatches">
      {#each colours as c (c.name)}
        <button class={["sw", { "on": f.colours.includes(c.name), "dim": c.n === 0 }]} style:--c={c.hex} title="{c.name} ({c.n})" aria-label="{c.name}, {c.n} products" aria-pressed={f.colours.includes(c.name)} onclick={() => toggle(f.colours, c.name)}>
          {#if f.colours.includes(c.name)}<Icon name="check" size={14} />{/if}
        </button>
      {/each}
    </div>
  </details>

  {#if sizes.length}
    <details open>
      <summary>Size</summary>
      <div class="row wrap">
        {#each sizes as { k, n } (k)}
          <button class={["chip", { "on": f.sizes.includes(k), "dim": n === 0 }]} onclick={() => toggle(f.sizes, k)}>{k} <small>{n}</small></button>
        {/each}
      </div>
    </details>
  {/if}

  <details open>
    <summary>Rating</summary>
    {#each [4, 3, 0] as r}
      <label class="opt"><input type="radio" name="rating" checked={f.rating === r} onchange={() => (f.rating = r)} /><span class="grow">{r ? r + '★ and up' : 'Any rating'}</span></label>
    {/each}
  </details>

  <details open>
    <summary>Availability</summary>
    <label class="opt"><input type="checkbox" bind:checked={f.inStock} /><span class="grow">In stock only</span></label>
    <label class="opt"><input type="checkbox" bind:checked={f.onSale} /><span class="grow">On sale</span></label>
  </details>
</aside>

<style>
  .filters {
    font-size: 0.92rem;
  }
  .fh {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 4px;
  }
  .fh h2 {
    font-size: 1.1rem;
    margin: 0;
  }
  details {
    border-top: 1px solid var(--line);
    padding: 10px 0;
  }
  summary {
    font-weight: 700;
    cursor: pointer;
    padding: 2px 0 6px;
  }
  .opt {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 4px 2px;
    cursor: pointer;
  }
  .opt small, .chip small {
    color: var(--muted);
  }
  .dim {
    opacity: 0.45;
  }
  .price input {
    padding: 0.45em 0.6em;
  }
  .presets {
    margin-top: 8px;
    gap: 6px;
  }
  .chip {
    border: 1.5px solid var(--line);
    background: var(--card);
    padding: 4px 11px;
    border-radius: 999px;
    cursor: pointer;
    font-size: 0.82rem;
    font-weight: 600;
  }
  .chip.on {
    background: var(--deep);
    color: #fff;
    border-color: var(--deep);
  }
  .chip.on small {
    color: #bcd;
  }
  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .sw {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--c);
    border: 2px solid var(--card);
    box-shadow: 0 0 0 1.5px var(--line);
    cursor: pointer;
    display: grid;
    place-items: center;
    color: #fff;
    mix-blend-mode: normal;
  }
  .sw.on {
    box-shadow: 0 0 0 2.5px var(--accent);
  }
  .sw :global(svg) {
    filter: drop-shadow(0 0 2px rgba(0, 0, 0, 0.7));
  }
</style>
