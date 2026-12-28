<script>
  import Icon from './Icon.svelte';
  import Logo from './Logo.svelte';
  import ProductImage from './ProductImage.svelte';
  import { app, storePath, resetCatalogue } from '../lib/state.svelte.js';
  import { loadCatalogueFromFile } from '../lib/actions.js';
  import { fileEnv } from '../lib/files.js';
  import { webglSupported } from '../lib/render.js';
  const env = fileEnv();
  const gl = webglSupported();
  const top = (s) => [...s.products].sort((a, b) => b.featured - a.featured).slice(0, 3);
  const features = [
    ['cube', 'Interactive 3D', 'Spin, zoom and recolour every product in real time, built with three.js.'],
    ['search', 'Search, facets, sort', 'Typo-tolerant search, live facet counts, price range and sort orders.'],
    ['cart', 'Cart and demo checkout', 'Quantities, promo codes, shipping estimates, and a receipt you can download.'],
    ['sliders', 'Admin mode', 'Edit products, prices, stock and images; save or load the catalogue as a file.'],
    ['undo', 'Undo / redo', 'Every cart, wishlist and admin edit is reversible (Ctrl+Z).'],
    ['keyboard', 'Keyboard friendly', 'Press ? for the shortcuts: search, cart, wishlist, admin and more.'],
  ];
</script>

<div class="start">
  <section class="hero">
    <div class="container hin">
      <div class="logo"><Logo size={64} /></div>
      <h1>Penguin Store</h1>
      <p class="lead">A polished storefront demo with three fictional shops, 3D product views, a working cart and an admin mode. Everything runs in your browser.</p>
      <div class="row wrap cta">
        <a class="btn primary lg" href={'#' + storePath(app.catalogue.stores[0].id)}>Start browsing</a>
        <button class="btn lg" onclick={loadCatalogueFromFile}><Icon name="folder" /> Load a catalogue file</button>
      </div>
      <p class="tiny">No payments, no sign-in: the demo checkout never asks for card details or passwords.</p>
    </div>
  </section>

  <div class="container">
    <h2 class="sect">Pick a demo store</h2>
    <div class="stores">
      {#each app.catalogue.stores as s (s.id)}
        <a class="scard card" href={'#' + storePath(s.id)} data-store={s.id} style:--accent={s.theme.accent} style:--deep={s.theme.deep}>
          <div class="shots" data-font={s.theme.font}>
            {#each top(s) as p, i (p.id)}
              <div class="shot s{i}">
                <ProductImage product={p} store={s} image={{ view: i === 1 ? 'scene' : 'hero' }} alt={p.name} priority={i === 0} />
              </div>
            {/each}
          </div>
          <div class="body" data-font={s.theme.font}>
            <h3>{s.name}</h3>
            <p class="muted">{s.tagline}</p>
            <p class="small">{s.blurb}</p>
            <div class="row wrap">
              <span class="badge">{s.products.length} products</span>
              <span class="badge">{new Set(s.products.map((p) => p.category)).size} categories</span>
              <span class="spacer"></span>
              <span class="go">Open store <Icon name="right" size={16} /></span>
            </div>
          </div>
        </a>
      {/each}
    </div>

    <h2 class="sect">What’s inside</h2>
    <div class="feats">
      {#each features as [ic, t, d]}
        <div class="feat card pad">
          <span class="fi"><Icon name={ic} size={22} /></span>
          <h3>{t}</h3>
          <p class="muted small">{d}</p>
        </div>
      {/each}
    </div>

    <div class="info">
      {#if !env.picker}
        <p class="notice info small"><b>Files on this connection:</b> {env.why}</p>
      {/if}
      {#if !gl}
        <p class="notice small"><b>No WebGL:</b> this browser can’t run WebGL, so product photos are shown as simple vector posters and the 3D view is disabled.</p>
      {/if}
      <p class="muted small">
        All brands, products, reviews and people are invented for this demo. Orders, carts and wishlists are stored only in this browser.
        {#if app.customised}<button class="btn sm ghost" onclick={resetCatalogue}>Reset catalogue to built-in demos</button>{/if}
      </p>
    </div>
  </div>
</div>

<style>
  .hero {
    background: radial-gradient(1200px 500px at 70% -10%, #1d4a6c 0%, transparent 60%), linear-gradient(180deg, #0c1e2d, #12304a);
    color: #eaf3f8;
    padding: 56px 0 64px;
    text-align: center;
  }
  .hin {
    display: grid;
    justify-items: center;
  }
  .logo {
    filter: drop-shadow(0 10px 24px rgba(0, 0, 0, 0.4));
    margin-bottom: 10px;
  }
  h1 {
    font-size: clamp(2.4rem, 6vw, 4rem);
    letter-spacing: -0.03em;
    margin-bottom: 10px;
  }
  .lead {
    max-width: 640px;
    font-size: 1.15rem;
    color: #bcd2e0;
  }
  .cta {
    justify-content: center;
    margin: 12px 0;
  }
  .cta :global(.btn:not(.primary)) {
    background: rgba(255, 255, 255, 0.08);
    color: #fff;
    border-color: rgba(255, 255, 255, 0.25);
  }
  .tiny {
    font-size: 0.85rem;
    color: #8fb0c6;
  }
  .sect {
    margin: 40px 0 16px;
    font-size: 1.5rem;
  }
  .stores {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 20px;
  }
  .scard {
    text-decoration: none;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    transition: transform 0.2s, box-shadow 0.2s;
  }
  .scard:hover {
    transform: translateY(-4px);
    box-shadow: var(--shadow-lg);
  }
  .shots {
    position: relative;
    height: 230px;
    background: var(--deep);
    overflow: hidden;
  }
  .shot {
    position: absolute;
    width: 52%;
    border-radius: 16px;
    overflow: hidden;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  }
  .s0 { left: 4%; top: 12%; z-index: 2; }
  .s1 { left: 30%; top: 24%; z-index: 3; width: 56%; }
  .s2 { right: 3%; top: 8%; z-index: 1; }
  .body {
    padding: 16px 18px 18px;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .body h3 {
    font-size: 1.35rem;
    margin: 0;
    color: var(--deep);
  }
  :global([data-theme='dark']) .body h3 { color: var(--ink); }
  .go {
    color: var(--accent);
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .feats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 16px;
  }
  .feat h3 {
    margin: 8px 0 4px;
    font-size: 1.05rem;
  }
  .fi {
    display: inline-grid;
    place-items: center;
    width: 42px;
    height: 42px;
    border-radius: 12px;
    background: #fff1e0;
    color: #c2570c;
  }
  .info {
    margin-top: 32px;
    padding-bottom: 40px;
  }
</style>
