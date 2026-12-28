<script>
  /**
   * A product tile for bento grids: image (the angle view on hover), badges, wishlist heart, brand, name, rating, price
   * and colour dots. The grid draws the shared lines; a hovered card raises a four-edge outline.
   */
  import ProductImage from "./ProductImage.svelte";
  import Stars from "./Stars.svelte";
  import Price from "./Price.svelte";
  import {ratingOf, totalStock, firstAvailableChoice} from "../lib/model.js";
  import {wishlist, toggleWish, app} from "../lib/state.svelte.js";
  import {href} from "../lib/router.svelte.js";
  let {product, storeId = app.storeId, layout = "grid"} = $props();  // layout: "grid" (tile) or "list" (image beside the text)
  const rating = $derived(ratingOf(product));
  const choice = $derived(firstAvailableChoice(product));
  const colours = $derived(product.options.find(option => option.name === "Colour")?.values ?? []);
  const soldOut = $derived(totalStock(product) === 0);
  const wished = $derived(wishlist().includes(product.id));
  const media = $derived(product.images.length ? [{image: product.images[0]}, {image: product.images[1] ?? product.images[0]}] : [{view: 0}, {view: 1}]);
</script>

<article class="card" class:sold-out={soldOut} class:list={layout === "list"}>
  <a class="link" href={href(["s", storeId, "p", product.id])} aria-label={product.name}>
    <div class="media">
      <span class="shot front"><ProductImage {product} {choice} media={media[0]} {storeId} alt="" /></span>
      <span class="shot back"><ProductImage {product} {choice} media={media[1]} {storeId} alt="" /></span>
      <span class="badges">
        {#if soldOut}<span class="badge out">Sold out</span>{/if}
        {#if product.compareAt !== null && product.compareAt > product.price}<span class="badge sale-badge">Sale</span>{/if}
        {#each product.badges as badge}<span class="badge">{badge}</span>{/each}
      </span>
    </div>
    <div class="text">
      <span class="brand">{product.brand}</span>
      <span class="name">{product.name}</span>
      <span class="row"><Price price={product.price} compareAt={product.compareAt} />{#if rating.count}<Stars value={rating.average} count={rating.count} size="var(--font-size-small)" />{/if}</span>
      {#if layout === "list"}<span class="summary">{product.summary}</span>{/if}
      <span class="dots" aria-label="{colours.length} colours">{#each colours as colour}<span class="dot" style:background={colour.swatch} title={colour.label}></span>{/each}</span>
    </div>
  </a>
  <button class="heart" class:on={wished} type="button" aria-pressed={wished} aria-label={wished ? "Remove from wishlist" : "Save to wishlist"} onclick={() => toggleWish(product)}>
    <iconify-icon icon={wished ? "mdi:heart" : "mdi:heart-outline"}></iconify-icon>
  </button>
</article>

<style>
  .card { position: relative; background: var(--panel); min-width: var(--zero); }
  .card:hover { z-index: var(--sticky-layer); }
  .card:hover::after { content: ""; position: absolute; inset: calc(-1 * var(--line-width)); border: var(--line-width) solid var(--strong-line); pointer-events: none; }  /* the card draws only its right and bottom lines (inside it); its top and left lines are the neighbours' or the grid's, one line outside: the frame covers all four */
  .link { display: flex; flex-direction: column; color: inherit; text-decoration: none; height: var(--full); outline: none; }
  .link:focus { box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); }
  .media { position: relative; aspect-ratio: 1; overflow: hidden; background: var(--raised); border-bottom: var(--line-width) solid var(--line); }
  .shot { position: absolute; inset: var(--zero); transition: opacity var(--card-fade); }
  .back { opacity: 0; }
  .card:hover .back { opacity: 1; }
  .sold-out .shot { filter: grayscale(0.7); }
  .badges { position: absolute; left: var(--space-small); top: var(--space-small); display: flex; flex-wrap: wrap; gap: var(--space-small); }
  .badge { padding: var(--zero) var(--space-small); line-height: calc(var(--toolbar-height) / 2); background: var(--panel); color: var(--text); border: var(--line-width) solid var(--line); font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .sale-badge { background: var(--sale); border-color: var(--sale); color: var(--hero-ink); }
  .out { background: var(--text); color: var(--panel); border-color: var(--text); }
  .list .link { flex-direction: row; }
  .list .media { width: calc(5 * var(--toolbar-step)); flex: none; border-bottom: var(--zero); border-right: var(--line-width) solid var(--line); }
  .list .text { flex: 1; justify-content: center; padding: var(--space-medium) var(--pane-gutter); }
  .list .row { justify-content: flex-start; gap: var(--space-large); }
  .summary { color: var(--muted); line-height: 1.5; max-width: var(--reading-width); }
  .text { display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-medium); }
  .brand { font-family: var(--font-label); font-size: var(--font-size-small); color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .name { font-size: var(--font-size-normal); line-height: 1.3; letter-spacing: normal; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-small); flex-wrap: wrap; }
  .dots { display: flex; flex-wrap: wrap; gap: var(--space-small); min-height: var(--swatch-small); }
  .dot { width: var(--swatch-small); height: var(--swatch-small); border-radius: var(--full); box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) rgb(0 0 0 / 20%); }
  .heart { position: absolute; top: var(--zero); right: var(--zero); width: var(--toolbar-height); height: var(--toolbar-height); display: grid; place-items: center; padding: var(--zero);
    background: var(--panel); color: var(--muted); border: var(--zero); border-left: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line); cursor: pointer; opacity: 0; }  /* a square in the image's top-right corner, sharing the card's top and right lines */
  .card:hover .heart, .heart.on, .heart:focus { opacity: 1; }
  .heart:hover { color: var(--accent); }
  .heart:is(:hover, :focus)::after { content: ""; position: absolute; inset: calc(-1 * var(--line-width)); border: var(--line-width) solid var(--strong-line); pointer-events: none; }  /* its own left and bottom lines, the card's right line and the line above the card: all four */
  .heart.on { color: var(--sale); }
  .heart iconify-icon { transform: scale(var(--button-icon-scale)); }
</style>
