<script>
  /** The wishlist of the current store: saved products as cards, with "add all to cart" for the ones in stock. */
  import {squares} from "../aviary/bar/squares.js";
  import ProductCard from "../components/ProductCard.svelte";
  import {store, wishlist, app, commit, addToCart, notify} from "../lib/state.svelte.js";
  import {go} from "../lib/router.svelte.js";
  import {firstAvailableChoice, stockOf, totalStock} from "../lib/model.js";
  const shop = $derived(store());
  const products = $derived(wishlist().map(id => shop.products.find(p => p.id === id)).filter(Boolean));
  const buyable = $derived(products.filter(p => totalStock(p) > 0));

  /** Command. Put one of each in-stock saved product (its first available choice) in the cart. */
  function addAll() {
    for (const product of buyable) { const choice = firstAvailableChoice(product); if (stockOf(product, choice) > 0) addToCart(product, choice, 1); }
    notify(`Added ${buyable.length} saved ${buyable.length === 1 ? "item" : "items"} to the cart`);
  }
  /** Command. Empty the wishlist (undoable). */
  const clear = () => commit("Clear wishlist", [["wishlists", app.storeId]], () => { app.wishlists[app.storeId] = []; });
</script>

<section class="wishlist">
  <div class="theme-toolbar" aria-label="Wishlist bar">
    <span class="bar-label">Wishlist</span>
    <span class="bar-text">{shop.name}</span>
    <div class="bar-fill"></div>
    <span class="joined-control bar-readout sq-3" role="status">{products.length} saved</span>
    <button class="theme-control sq-3" type="button" disabled={!products.length} onclick={clear}>Clear</button>
    <button class="theme-control bar-primary" use:squares={{min: 4}} type="button" disabled={!buyable.length} onclick={addAll}><iconify-icon icon="mdi:cart-plus"></iconify-icon>Add all to cart</button>
  </div>
  <div class="scroll">
    {#if products.length}
      <div class="grid bento">{#each products as product (product.id)}<ProductCard {product} />{/each}</div>
    {:else}
      <div class="empty-state">
        <iconify-icon icon="mdi:heart-outline"></iconify-icon>
        <p>Nothing saved yet. Tap the heart on any product to keep it here.</p>
        <button class="theme-control solo" type="button" use:squares={{min: 4}} onclick={() => go(["s", shop.id])}>Browse the shop</button>
      </div>
    {/if}
  </div>
</section>

<style>
  .wishlist { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .scroll { flex: 1; min-height: var(--zero); overflow: auto; padding: var(--pane-gutter); }
  .grid { grid-template-columns: repeat(auto-fill, minmax(var(--card-min), 1fr)); }
  .solo { height: var(--toolbar-height); justify-content: center; border: var(--line-width) solid var(--line); }
</style>
