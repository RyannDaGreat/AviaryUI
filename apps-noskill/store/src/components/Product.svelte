<script>
  import Icon from './Icon.svelte';
  import Stars from './Stars.svelte';
  import ProductImage from './ProductImage.svelte';
  import Viewer3D from './Viewer3D.svelte';
  import Reviews from './Reviews.svelte';
  import ProductCard from './ProductCard.svelte';
  import { app, route, getProduct, ratingOf, stockOf, totalStock, addToCart, toggleWish, isWished, storePath, productPath, go, toast } from '../lib/state.svelte.js';
  import { priceOf, compareOf } from '../lib/search.js';
  import { shippingOptions } from '../lib/commerce.js';
  import { money, fmtDate, isTyping } from '../lib/util.js';
  import { webglSupported } from '../lib/render.js';

  const hit = $derived(getProduct(route.pid));
  const store = $derived(hit && hit.store);
  const product = $derived(hit && hit.product);

  const initialColour = () => {
    const c = route.query.c;
    const p = getProduct(route.pid);
    if (!p) return '';
    if (c && p.product.colours.some((x) => x.name === c)) return c;
    const inStock = p.product.colours.find((x) => p.product.sizes.length ? p.product.sizes.some((s) => stockOf(p.product, x.name, s) > 0) : stockOf(p.product, x.name, '') > 0);
    return (inStock || p.product.colours[0]).name;
  };
  let colour = $state(initialColour());
  let size = $state('');
  let qty = $state(1);
  let idx = $state(0); // gallery index; -1 = 3D
  let rotate = $state(true);
  let tab = $state('details');
  const gl = webglSupported();

  const sizes = $derived(product ? product.sizes : []);
  $effect(() => {
    // keep the size valid for the colour
    if (!product) return;
    if (sizes.length) {
      if (!sizes.includes(size) || stockOf(product, colour, size) <= 0) {
        const ok = sizes.find((s) => stockOf(product, colour, s) > 0);
        size = ok || (sizes.includes(size) ? size : sizes[0]);
      }
    } else size = '';
  });
  const avail = $derived(product ? stockOf(product, colour, size) : 0);
  $effect(() => {
    if (qty > Math.max(1, avail)) qty = Math.max(1, avail);
  });
  const stats = $derived(product ? ratingOf(product, store.id) : null);
  const price = $derived(product ? priceOf(product, size) : 0);
  const was = $derived(product ? compareOf(product, size) : null);
  const colObj = $derived(product ? product.colours.find((c) => c.name === colour) || product.colours[0] : null);
  const imgs = $derived(product ? product.images : []);
  const eta = $derived.by(() => {
    if (!product) return null;
    const o = shippingOptions(store, 'US', product.weightKg, price, false)[0];
    return o;
  });

  const related = $derived.by(() => {
    if (!product) return [];
    return store.products
      .filter((p) => p.id !== product.id)
      .map((p) => ({
        p,
        s: (p.category === product.category ? 4 : 0) + p.tags.filter((t) => product.tags.includes(t)).length * 1.5 + (p.brand === product.brand ? 1.5 : 0) - Math.abs(p.price - product.price) / Math.max(product.price, 50),
      }))
      .sort((a, b) => b.s - a.s)
      .slice(0, 4)
      .map((x) => x.p);
  });
  const recent = $derived(
    app.prefs.recent
      .map((id) => getProduct(id))
      .filter((h) => h && h.store.id === store.id && h.product.id !== product.id)
      .slice(0, 4)
      .map((h) => h.product),
  );

  function add() {
    if (addToCart(product.id, colour, size, qty)) qty = 1;
  }
  function step(d) {
    const n = imgs.length + (gl ? 1 : 0);
    // order: images 0..n-1 then 3D (idx = -1)
    const order = imgs.map((_, i) => i).concat(gl ? [-1] : []);
    const cur = order.indexOf(idx);
    idx = order[(cur + d + n) % n];
  }
  function key(e) {
    if (route.name !== 'product' || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || !product) return;
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === '3') {
      if (!gl) return toast('3D needs WebGL, which this browser does not provide.', { kind: 'warn' });
      idx = idx === -1 ? 0 : -1;
    } else if (e.key === 'r') {
      if (idx === -1) rotate = !rotate;
    } else if (e.key === 'b') add();
    else if (e.key === 'h') toggleWish(product.id);
    else if (e.key === 'e' && app.admin) app.ui.editor = product.id;
    else return;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={key} />

{#if !product}
  <div class="container page empty"><h3>Product not found</h3><p>It may have been removed in Admin mode.</p><a class="btn primary" href="#/">Back to start</a></div>
{:else}
  <div class="container page">
    <nav class="crumbs small muted" aria-label="Breadcrumb">
      <a href={'#' + storePath(store.id)}>{store.name}</a> ›
      <a href={'#' + storePath(store.id) + '?cat=' + encodeURIComponent(product.category)}>{product.category}</a> ›
      <span>{product.name}</span>
    </nav>

    <div class="pdp">
      <div class="gal">
        <div class="stage card">
          {#if idx === -1 && gl}
            <Viewer3D {product} {store} {colour} bind:rotate />
          {:else}
            {#key idx + colour}
              <ProductImage {product} {store} {colour} image={imgs[Math.max(0, idx)] || imgs[0]} lazy={false} priority alt={product.name} />
            {/key}
          {/if}
          <button class="nav l" onclick={() => step(-1)} aria-label="Previous image"><Icon name="left" /></button>
          <button class="nav r" onclick={() => step(1)} aria-label="Next image"><Icon name="right" /></button>
          {#if idx !== -1 && gl}
            <button class="to3d btn sm dark" onclick={() => (idx = -1)}><Icon name="cube" size={16} /> View in 3D</button>
          {/if}
        </div>
        <div class="thumbs" role="tablist" aria-label="Product images">
          {#each imgs as im, i}
            <button class={["th", { "on": idx === i }]} role="tab" aria-selected={idx === i} onclick={() => (idx = i)} aria-label="Image {i + 1}">
              <ProductImage {product} {store} {colour} image={im} />
            </button>
          {/each}
          {#if gl}
            <button class={["th t3d", { "on": idx === -1 }]} role="tab" aria-selected={idx === -1} onclick={() => (idx = -1)} aria-label="Interactive 3D view">
              <Icon name="cube" size={26} /><span>3D</span>
            </button>
          {/if}
        </div>
      </div>

      <div class="info">
        <div class="brand">{product.brand}</div>
        <h1>{product.name}</h1>
        <a class="rate" href="#reviews" onclick={(e) => { e.preventDefault(); tab = 'reviews'; document.getElementById('tabs')?.scrollIntoView({ behavior: 'smooth' }); }}>
          <Stars value={stats.avg} size={17} /> <span>{stats.avg.toFixed(1)}</span> <span class="muted">({stats.count} sample reviews)</span>
        </a>
        <div class="price">
          <b>{money(price)}</b>
          {#if was}<s>{money(was)}</s><span class="badge sale">Save {money(was - price)}</span>{/if}
        </div>
        <p class="desc">{product.description}</p>

        <div class="opt">
          <div class="olabel"><b>Colour:</b> {colour}</div>
          <div class="swatches" role="radiogroup" aria-label="Colour">
            {#each product.colours as c (c.name)}
              {const left = $derived(sizes.length ? sizes.reduce((a, s) => a + stockOf(product, c.name, s), 0) : stockOf(product, c.name, ''))}
              <button class={["sw", { "on": colour === c.name, "dim": left <= 0 }]} style:--c={c.hex} role="radio" aria-checked={colour === c.name} aria-label="{c.name}{left <= 0 ? ' (sold out)' : ''}" title="{c.name}{left <= 0 ? ' (sold out)' : ''}" onclick={() => (colour = c.name)}></button>
            {/each}
          </div>
        </div>
        {#if sizes.length}
          <div class="opt">
            <div class="olabel"><b>Size:</b> {size}</div>
            <div class="row wrap" role="radiogroup" aria-label="Size">
              {#each sizes as s}
                {const n = $derived(stockOf(product, colour, s))}
                <button class={["size", { "on": size === s, "out": n <= 0 }]} role="radio" aria-checked={size === s} onclick={() => (size = s)} title={n <= 0 ? 'Sold out in this colour' : ''}>
                  {s}
                  {#if product.sizeMult && product.sizeMult[s]}<small>{money(priceOf(product, s))}</small>{/if}
                </button>
              {/each}
            </div>
          </div>
        {/if}

        <div class={["stock", { "bad": avail <= 0, "low": avail > 0 && avail <= 5 }]} aria-live="polite">
          {#if avail <= 0}<Icon name="alert" size={16} /> Sold out in {colour}{size ? ' / ' + size : ''}
            {#if totalStock(product) > 0}<span class="muted">· other options are available</span>{/if}
          {:else if avail <= 5}<Icon name="alert" size={16} /> Only {avail} left in {colour}{size ? ' / ' + size : ''}
          {:else}<Icon name="check" size={16} /> In stock ({avail} available){/if}
        </div>

        <div class="buyrow">
          <div class="qty" role="group" aria-label="Quantity">
            <button onclick={() => (qty = Math.max(1, qty - 1))} aria-label="Decrease quantity" disabled={qty <= 1}><Icon name="minus" size={16} /></button>
            <input type="number" min="1" max={Math.max(1, avail)} bind:value={qty} aria-label="Quantity" onchange={() => (qty = Math.max(1, Math.min(Math.floor(qty) || 1, Math.max(1, avail))))} />
            <button onclick={() => (qty = Math.min(Math.max(1, avail), qty + 1))} aria-label="Increase quantity" disabled={qty >= avail}><Icon name="plus" size={16} /></button>
          </div>
          <button class="btn primary lg grow" onclick={add} disabled={avail <= 0} id="addtocart"><Icon name="cart" /> {avail <= 0 ? 'Sold out' : 'Add to cart'}</button>
          <button class={["btn lg heart", { "on": isWished(product.id) }]} onclick={() => toggleWish(product.id)} aria-pressed={isWished(product.id)} aria-label={isWished(product.id) ? 'Remove from wishlist' : 'Save to wishlist'} title="Wishlist (H)">
            <Icon name="heart" fill={isWished(product.id) ? 'currentColor' : 'none'} />
          </button>
        </div>
        {#if app.admin}
          <button class="btn sm adminbtn" onclick={() => (app.ui.editor = product.id)}><Icon name="edit" size={15} /> Edit this product (E)</button>
        {/if}

        <ul class="perks">
          <li><Icon name="truck" size={18} /> {eta.free ? 'Free standard shipping' : `Free standard shipping over ${money(store.freeShipOver)}`} · est. delivery {fmtDate(eta.from, { month: 'short', day: 'numeric' })}–{fmtDate(eta.to, { month: 'short', day: 'numeric' })}</li>
          <li><Icon name="shield" size={18} /> Demo store: nothing is really shipped or charged</li>
          <li><Icon name="tag" size={18} /> SKU {product.id.toUpperCase()}</li>
        </ul>
      </div>
    </div>

    <section id="tabs" class="tabs card">
      <div class="tabbar" role="tablist">
        {#each [['details', 'Details'], ['specs', 'Specifications'], ['reviews', `Reviews (${stats.count})`], ['shipping', 'Shipping & returns']] as [id, label]}
          <button role="tab" aria-selected={tab === id} class={[{ "on": tab === id }]} onclick={() => (tab = id)}>{label}</button>
        {/each}
      </div>
      <div class="tabbody">
        {#if tab === 'details'}
          <ul class="bul">{#each product.details as d}<li>{d}</li>{/each}</ul>
          <div class="row wrap">{#each product.tags as t}<span class="badge">#{t}</span>{/each}</div>
        {:else if tab === 'specs'}
          <table class="specs"><tbody>{#each Object.entries(product.specs) as [k, v]}<tr><th>{k}</th><td>{v}</td></tr>{/each}
            <tr><th>Weight (shipping)</th><td>{product.weightKg} kg</td></tr></tbody></table>
        {:else if tab === 'reviews'}
          <Reviews {product} {store} />
        {:else}
          <p>This is a demonstration shop: <b>nothing is shipped and nothing is charged</b>. The numbers below show how the estimate would work.</p>
          <ul class="bul">
            <li>Standard shipping is free over {money(store.freeShipOver)} (outside far-zone countries); otherwise it is based on weight and destination.</li>
            <li>Express shipping is available for every destination at a higher rate.</li>
            <li>Dispatch from {store.shipFrom} (imaginary). Use the cart to estimate shipping to your country.</li>
            <li>Pretend 30-day returns on unused items. There is no real returns desk.</li>
          </ul>
        {/if}
      </div>
    </section>

    {#if related.length}
      <h2 class="sect">You might also like</h2>
      <div class="rgrid">{#each related as p (p.id)}<ProductCard product={p} {store} />{/each}</div>
    {/if}
    {#if recent.length}
      <h2 class="sect">Recently viewed</h2>
      <div class="rgrid">{#each recent as p (p.id)}<ProductCard product={p} {store} />{/each}</div>
    {/if}
  </div>
{/if}

<style>
  .crumbs {
    margin-bottom: 14px;
  }
  .crumbs a {
    text-decoration: none;
  }
  .crumbs a:hover {
    text-decoration: underline;
  }
  .pdp {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 36px;
    align-items: start;
  }
  .gal {
    position: sticky;
    top: 130px;
  }
  .stage {
    position: relative;
    overflow: hidden;
  }
  .nav {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    width: 40px;
    height: 40px;
    border-radius: 50%;
    border: 0;
    background: rgba(255, 255, 255, 0.85);
    color: #14222e;
    cursor: pointer;
    display: grid;
    place-items: center;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
    opacity: 0;
    transition: opacity 0.2s;
    z-index: 5;
  }
  .stage:hover .nav, .nav:focus-visible {
    opacity: 1;
  }
  .nav.l { left: 10px; }
  .nav.r { right: 10px; }
  .to3d {
    position: absolute;
    right: 12px;
    bottom: 12px;
    z-index: 5;
  }
  .thumbs {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
    gap: 10px;
    margin-top: 12px;
  }
  .th {
    padding: 0;
    border: 2px solid var(--line);
    background: var(--card);
    border-radius: 12px;
    overflow: hidden;
    cursor: pointer;
    aspect-ratio: 1;
  }
  .th.on {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent);
  }
  .t3d {
    display: grid;
    place-items: center;
    align-content: center;
    background: var(--deep);
    color: #fff;
    font-weight: 800;
    gap: 2px;
  }
  .brand {
    text-transform: uppercase;
    letter-spacing: 0.1em;
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--accent);
  }
  h1 {
    font-size: clamp(1.7rem, 3.2vw, 2.4rem);
    margin: 4px 0 8px;
  }
  .rate {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    text-decoration: none;
    font-size: 0.92rem;
  }
  .price {
    display: flex;
    align-items: baseline;
    gap: 12px;
    margin: 12px 0;
  }
  .price b {
    font-size: 2rem;
    font-family: var(--font-display);
  }
  .price s {
    color: var(--muted);
    font-size: 1.1rem;
  }
  .desc {
    font-size: 1.02rem;
    color: color-mix(in srgb, var(--ink) 85%, transparent);
  }
  .opt {
    margin: 16px 0;
  }
  .olabel {
    margin-bottom: 8px;
    font-size: 0.92rem;
  }
  .swatches {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
  .sw {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: var(--c);
    border: 3px solid var(--card);
    box-shadow: 0 0 0 1.5px var(--line);
    cursor: pointer;
    position: relative;
  }
  .sw.on {
    box-shadow: 0 0 0 2.5px var(--accent);
  }
  .sw.dim {
    opacity: 0.45;
  }
  .sw.dim::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(to top right, transparent 46%, rgba(255, 255, 255, 0.95) 47%, rgba(255, 255, 255, 0.95) 53%, transparent 54%);
    border-radius: 50%;
  }
  .size {
    min-width: 54px;
    padding: 8px 14px;
    border-radius: 10px;
    border: 1.5px solid var(--line);
    background: var(--card);
    cursor: pointer;
    font-weight: 600;
    display: grid;
    justify-items: center;
  }
  .size small {
    font-weight: 500;
    color: var(--muted);
  }
  .size.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 10%, var(--card));
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 30%, transparent);
  }
  .size.out {
    color: var(--muted);
    text-decoration: line-through;
    background: repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, var(--line) 60%, transparent) 6px 7px);
  }
  .stock {
    display: flex;
    gap: 6px;
    align-items: center;
    color: var(--ok);
    font-weight: 600;
    font-size: 0.92rem;
    margin: 12px 0;
  }
  .stock.low { color: var(--warn); }
  .stock.bad { color: var(--bad); }
  .buyrow {
    display: flex;
    gap: 10px;
    align-items: stretch;
  }
  .qty {
    display: inline-flex;
    align-items: center;
    border: 1.5px solid var(--line);
    border-radius: 999px;
    background: var(--card);
    overflow: hidden;
  }
  .qty button {
    border: 0;
    background: none;
    width: 38px;
    align-self: stretch;
    cursor: pointer;
    display: grid;
    place-items: center;
  }
  .qty button:hover:not(:disabled) {
    background: var(--soft);
  }
  .qty button:disabled {
    opacity: 0.35;
  }
  .qty input {
    width: 44px;
    border: 0;
    text-align: center;
    padding: 0;
    background: transparent;
    -moz-appearance: textfield;
    appearance: textfield;
  }
  .qty input:focus {
    box-shadow: none;
  }
  .heart.on {
    color: #e0245e;
    border-color: #e0245e;
  }
  .adminbtn {
    margin-top: 10px;
    background: var(--beak);
    border-color: var(--beak);
    color: #1c1200;
  }
  .perks {
    list-style: none;
    padding: 14px 0 0;
    margin: 16px 0 0;
    border-top: 1px solid var(--line);
    display: grid;
    gap: 8px;
    font-size: 0.9rem;
    color: var(--muted);
  }
  .perks li {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .tabs {
    margin-top: 40px;
  }
  .tabbar {
    display: flex;
    gap: 4px;
    border-bottom: 1px solid var(--line);
    padding: 0 10px;
    overflow-x: auto;
  }
  .tabbar button {
    background: none;
    border: 0;
    padding: 14px 16px;
    cursor: pointer;
    font-weight: 700;
    color: var(--muted);
    border-bottom: 3px solid transparent;
    white-space: nowrap;
  }
  .tabbar button.on {
    color: var(--ink);
    border-bottom-color: var(--accent);
  }
  .tabbody {
    padding: 20px 24px 26px;
  }
  .bul {
    padding-left: 1.2em;
    margin: 0 0 14px;
    display: grid;
    gap: 6px;
  }
  .specs {
    border-collapse: collapse;
    width: min(640px, 100%);
  }
  .specs th, .specs td {
    text-align: left;
    padding: 9px 10px;
    border-bottom: 1px solid var(--line);
  }
  .specs th {
    width: 40%;
    color: var(--muted);
    font-weight: 600;
  }
  .sect {
    margin: 40px 0 14px;
    font-size: 1.4rem;
  }
  .rgrid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 16px;
  }
  @media (max-width: 900px) {
    .pdp {
      grid-template-columns: 1fr;
    }
    .gal {
      position: static;
    }
  }
</style>
