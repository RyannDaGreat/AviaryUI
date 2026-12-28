<script>
  import ProductImage from './ProductImage.svelte';
  import Stars from './Stars.svelte';
  import Icon from './Icon.svelte';
  import { app, isWished, toggleWish, addToCart, ratingOf, totalStock, productPath, stockOf } from '../lib/state.svelte.js';
  import { fromPrice, compareOf, highlight } from '../lib/search.js';
  import { money } from '../lib/util.js';

  let { product, store, view = 'grid', tokens = [], index = 0 } = $props();
  let hover = $state(false);
  let colour = $state(null);
  const stats = $derived(ratingOf(product, store.id));
  const stock = $derived(totalStock(product));
  const sale = $derived(product.compareAt && product.compareAt > product.price);
  const isNew = $derived(product.created >= '2026-09-01');
  const single = $derived(product.colours.length === 1 && product.sizes.length <= 1);
  const lo = $derived(fromPrice(product));
  const secondImage = $derived(product.images[1] || product.images[0]);
  const parts = $derived(highlight(product.name, tokens));
  const href = $derived('#' + productPath(store.id, product.id));
  function quick(e) {
    e.preventDefault();
    e.stopPropagation();
    const c = product.colours.find((x) => stockOf(product, x.name, product.sizes[0] || '') > 0) || product.colours[0];
    addToCart(product.id, c.name, product.sizes[0] || '', 1);
  }
</script>

<article class={["pc card", { "list": view === 'list' }]} onpointerenter={() => (hover = true)} onpointerleave={() => (hover = false)} data-pid={product.id}>
  <a class="media" {href} tabindex="-1" aria-hidden="true">
    <ProductImage {product} {store} {colour} image={product.images[0]} alt="" priority={index < 6} />
    {#if hover && secondImage && secondImage !== product.images[0]}
      <div class="second"><ProductImage {product} {store} {colour} image={secondImage} lazy={false} /></div>
    {/if}
    <div class="badges">
      {#if stock <= 0}<span class="badge out">Sold out</span>
      {:else}
        {#if sale}<span class="badge sale">-{Math.round((1 - product.price / product.compareAt) * 100)}%</span>{/if}
        {#if stock <= 5}<span class="badge low">Low stock</span>{/if}
        {#if isNew && !sale}<span class="badge new">New</span>{/if}
      {/if}
    </div>
  </a>
  <button class={["heart", { "on": isWished(product.id) }]} onclick={() => toggleWish(product.id)} aria-pressed={isWished(product.id)} aria-label={isWished(product.id) ? 'Remove from wishlist' : 'Save to wishlist'}>
    <Icon name="heart" size={18} fill={isWished(product.id) ? 'currentColor' : 'none'} />
  </button>
  {#if app.admin}
    <button class="edit btn sm" onclick={() => (app.ui.editor = product.id)}><Icon name="edit" size={14} /> Edit</button>
  {/if}
  <div class="info">
    <div class="brand">{product.brand} · {product.category}</div>
    <h3 class="name">
      <a {href}>{#each parts as x}{#if x.hit}<mark>{x.t}</mark>{:else}{x.t}{/if}{/each}</a>
    </h3>
    {#if view === 'list'}<p class="desc muted small">{product.description}</p>{/if}
    <div class="rate"><Stars value={stats.avg} size={14} /><small class="muted">{stats.avg.toFixed(1)} ({stats.count})</small></div>
    <div class="dots" aria-label="Colours">
      {#each product.colours as c (c.name)}
        <button class={["dot", { "sel": colour === c.name }]} style:background={c.hex} title={c.name} aria-label={c.name} onmouseenter={() => (colour = c.name)} onfocus={() => (colour = c.name)} onclick={() => (location.hash = href.slice(1) + '?c=' + encodeURIComponent(c.name))}></button>
      {/each}
    </div>
    <div class="buy">
      <div class="price">
        {#if product.sizes.length > 1 && product.sizeMult && Object.keys(product.sizeMult).length}<small>from</small>{/if}
        <b>{money(lo)}</b>
        {#if sale}<s>{money(compareOf(product))}</s>{/if}
      </div>
      {#if stock <= 0}
        <a class="btn sm" {href}>Details</a>
      {:else if single}
        <button class="btn sm primary" onclick={quick}><Icon name="plus" size={15} /> Add</button>
      {:else}
        <a class="btn sm" {href}>Options</a>
      {/if}
    </div>
  </div>
</article>

<style>
  .pc {
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    transition: transform 0.2s, box-shadow 0.2s;
  }
  .pc:hover {
    transform: translateY(-3px);
    box-shadow: var(--shadow-lg);
  }
  .pc.list {
    flex-direction: row;
  }
  .pc.list .media {
    width: 240px;
    flex: none;
  }
  .media {
    display: block;
    position: relative;
  }
  .second {
    position: absolute;
    inset: 0;
    animation: f 0.25s ease both;
  }
  @keyframes f { from { opacity: 0; } }
  .badges {
    position: absolute;
    top: 10px;
    left: 10px;
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
    z-index: 3;
  }
  .heart {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: 0;
    background: rgba(255, 255, 255, 0.9);
    color: #44586a;
    display: grid;
    place-items: center;
    cursor: pointer;
    z-index: 4;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    transition: transform 0.15s;
  }
  .heart:hover {
    transform: scale(1.1);
  }
  .heart.on {
    color: #e0245e;
  }
  .edit {
    position: absolute;
    top: 48px;
    right: 8px;
    z-index: 4;
    background: var(--beak);
    border-color: var(--beak);
    color: #1c1200;
  }
  .info {
    padding: 12px 14px 14px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    flex: 1;
  }
  .brand {
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    font-weight: 600;
  }
  .name {
    font-size: 1.02rem;
    margin: 0;
  }
  .name a {
    text-decoration: none;
  }
  .name a:hover {
    color: var(--accent);
  }
  mark {
    background: color-mix(in srgb, var(--accent) 25%, transparent);
    color: inherit;
    border-radius: 3px;
  }
  .rate {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .dots {
    display: flex;
    gap: 6px;
    margin: 4px 0;
  }
  .dot {
    width: 17px;
    height: 17px;
    border-radius: 50%;
    border: 2px solid var(--card);
    box-shadow: 0 0 0 1.5px var(--line);
    cursor: pointer;
    padding: 0;
  }
  .dot.sel, .dot:hover {
    box-shadow: 0 0 0 2px var(--accent);
  }
  .buy {
    margin-top: auto;
    padding-top: 8px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px 8px;
    flex-wrap: wrap;
  }
  .price b {
    font-size: 1.1rem;
  }
  .price s {
    color: var(--muted);
    margin-left: 6px;
    font-size: 0.9rem;
  }
  .price small {
    color: var(--muted);
    margin-right: 3px;
  }
  .desc {
    margin: 4px 0;
  }
</style>
