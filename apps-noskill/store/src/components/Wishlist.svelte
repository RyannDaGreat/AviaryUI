<script>
  import ProductCard from './ProductCard.svelte';
  import { app, getProduct } from '../lib/state.svelte.js';

  const groups = $derived.by(() => {
    const m = new Map();
    for (const id of app.wishlist) {
      const h = getProduct(id);
      if (!h) continue;
      if (!m.has(h.store.id)) m.set(h.store.id, { store: h.store, items: [] });
      m.get(h.store.id).items.push(h.product);
    }
    return [...m.values()];
  });
</script>

<div class="container page">
  <h1 class="page-title">Wishlist</h1>
  <p class="muted">Saved in this browser. Undo with Ctrl+Z if you remove something by accident.</p>
  {#if !groups.length}
    <div class="card empty"><h3>Nothing saved yet</h3><p>Tap the heart on any product to keep it here.</p><a class="btn primary" href="#/">Pick a demo store</a></div>
  {:else}
    {#each groups as g (g.store.id)}
      <h2 class="gh">{g.store.name}</h2>
      <div class="grid">
        {#each g.items as p (p.id)}<ProductCard product={p} store={g.store} />{/each}
      </div>
    {/each}
  {/if}
</div>

<style>
  .gh {
    margin: 26px 0 12px;
    font-size: 1.25rem;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 18px;
  }
</style>
