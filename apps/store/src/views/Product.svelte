<script>
  /**
   * A product page: media (photos with zoom, 3D view) beside the buying column (options, stock, quantity, add to cart,
   * delivery estimate), then details, specs, reviews and related products. The chosen options live in the URL query.
   */
  import {untrack} from "svelte";
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import {splitAxis} from "../lib/viewport.svelte.js";
  import {squares} from "../aviary/bar/squares.js";
  import MediaPane from "../components/MediaPane.svelte";
  import QtyStepper from "../components/QtyStepper.svelte";
  import Stars from "../components/Stars.svelte";
  import Price from "../components/Price.svelte";
  import ProductCard from "../components/ProductCard.svelte";
  import DeliveryEstimate from "../components/DeliveryEstimate.svelte";
  import Reviews from "../components/Reviews.svelte";
  import {store, app, wishlist, toggleWish, addToCart, cart, setting} from "../lib/state.svelte.js";
  import {route, go, href, replaceQuery} from "../lib/router.svelte.js";
  import {firstAvailableChoice, stockOf, unitPrice, ratingOf, variantKey} from "../lib/model.js";
  import {related} from "../lib/catalog.js";
  import {money} from "../lib/pricing.js";

  let {id} = $props();
  const LOW_STOCK = 5;  // at or below this many units the page says "only n left"
  const RELATED_COUNT = 4;  // one row of cards at the usual width
  const shop = $derived(store());
  const product = $derived(shop.products.find(p => p.id === id));
  const index = $derived(shop.products.findIndex(p => p.id === id));
  const choice = $derived(product ? resolveChoice(product, route.query) : {});
  const stock = $derived(product ? stockOf(product, choice) : 0);
  const inCart = $derived(product ? cart().filter(line => line.productId === product.id && variantKey(product, line.choice) === variantKey(product, choice)).reduce((sum, line) => sum + line.qty, 0) : 0);
  const available = $derived(Math.max(0, stock - inCart));
  const price = $derived(product ? unitPrice(product, choice) : 0);
  const rating = $derived(product ? ratingOf(product) : {average: 0, count: 0});
  const wished = $derived(product ? wishlist().includes(product.id) : false);
  let qty = $state(1), media = $state(), mediaIndex = $state(0), mediaMode = $state("photo");
  $effect(() => { if (qty > Math.max(1, available)) qty = Math.max(1, available); });
  const productId = $derived(id);  // a derived compares by value: the prop's getter re-fires whenever the route object is reassigned (every option click), which would reset the picture and quantity
  $effect(() => { productId; mediaIndex = 0; mediaMode = "photo"; qty = 1; });
  $effect(() => {  // remember the visit for "Recently viewed"
    if (!product) return;
    const storeId = untrack(() => app.storeId), seen = untrack(() => app.recent[storeId] ?? []);
    if (seen[0] !== id) setting(() => { app.recent[storeId] = [id, ...seen.filter(other => other !== id)]; });
  });
  const recent = $derived((app.recent[shop.id] ?? []).filter(other => other !== id).map(other => shop.products.find(p => p.id === other)).filter(Boolean).slice(0, RELATED_COUNT));  // one row of cards

  /**
   * Pure function. The choice named in a route query, completing missing or unknown values with the first in-stock choice.
   *
   * Examples:
   *     resolveChoice({options: [{name: "Size", values: [{id: "s"}, {id: "m"}]}], stock: {s: 1, m: 1}}, {Size: "m"})  // {Size: "m"}
   */
  function resolveChoice(item, query) {
    const fallback = firstAvailableChoice(item);
    return Object.fromEntries(item.options.map(option => [option.name, option.values.some(v => v.id === query[option.name]) ? query[option.name] : fallback[option.name]]));
  }
  /** Command. Pick one option value (kept in the URL). */
  const pick = (name, value) => replaceQuery({...choice, [name]: value});
  /** Pure function. Units of the variant reached by changing one option of the current choice. */
  const stockWith = (name, value) => stockOf(product, {...choice, [name]: value});
  /** Command. Add the chosen quantity to the cart. */
  function add() { if (available > 0) { addToCart(product, choice, qty); qty = 1; } }

  /** Command. Product-page shortcuts (see the Shortcuts dialog). */
  function onKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.("input, textarea, select") || document.querySelector("dialog[open]") || !product) return;
    const actions = {ArrowLeft: () => media.step(-1), ArrowRight: () => media.step(1), 3: () => { mediaMode = "3d"; }, "+": () => media.zoomBy(1.5), "=": () => media.zoomBy(1.5), "-": () => media.zoomBy(1 / 1.5), 0: () => media.fit(), h: () => toggleWish(product)};
    if (event.key === "Enter" && event.target === document.body) { event.preventDefault(); add(); return; }
    if (actions[event.key]) { event.preventDefault(); actions[event.key](); }
  }
</script>

<svelte:window onkeydown={onKey} />

{#if !product}
  <div class="empty-state"><iconify-icon icon="mdi:package-variant-remove"></iconify-icon><p>This product is not in {shop.name}.</p><a href={href(["s", shop.id])}>Back to the shop</a></div>
{:else}
<div class="product">
  {#key splitAxis()}
  <SplitPane orientation={splitAxis()} splits={splitAxis() === "horizontal" ? [0.55] : [0.45]} minPanePx={splitAxis() === "horizontal" ? 320 : 160}>
    {#snippet children(pane)}
      {#if pane === 0}
        <MediaPane bind:this={media} storeId={shop.id} {product} {choice} bind:index={mediaIndex} bind:mode={mediaMode} />
      {:else}
        <section class="info" aria-label="Product details">
          <div class="theme-toolbar" aria-label="Product bar">
            <button class="theme-control icon-button" type="button" aria-label="Back to the shop" onclick={() => go(["s", shop.id])}><iconify-icon icon="mdi:arrow-left"></iconify-icon></button>
            <nav class="bar-text crumbs" aria-label="Breadcrumb"><a href={href(["s", shop.id])}>{shop.short}</a><span>/</span><a href={href(["s", shop.id], {"f.category": product.category})}>{product.category}</a></nav>
            <div class="bar-fill"></div>
            <span class="joined-control bar-readout sq-2">{index + 1}/{shop.products.length}</span>
            <button class="theme-control icon-button" type="button" aria-label="Previous product" onclick={() => go(["s", shop.id, "p", shop.products[(index - 1 + shop.products.length) % shop.products.length].id])}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
            <button class="theme-control icon-button" type="button" aria-label="Next product" onclick={() => go(["s", shop.id, "p", shop.products[(index + 1) % shop.products.length].id])}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
            <button class="theme-control icon-button" type="button" aria-label="Edit in admin" onclick={() => go(["s", shop.id, "admin"], {p: product.id})}><iconify-icon icon="mdi:pencil-outline"></iconify-icon></button>
          </div>
          <div class="scroll">
            <div class="buy">
              <p class="brand">{product.brand}</p>
              <h1 class="page-title">{product.name}</h1>
              <div class="line">
                <Price price={price} compareAt={product.compareAt === null ? null : product.compareAt + price - product.price} large />
                {#if rating.count}<a class="rating" href="#reviews" onclick={event => { event.preventDefault(); document.getElementById("reviews").scrollIntoView({behavior: "smooth"}); }}><Stars value={rating.average} count={rating.count} /></a>{/if}
              </div>
              <p class="summary">{product.summary}</p>

              {#each product.options as option (option.name)}
                {@const chosen = option.values.find(v => v.id === choice[option.name])}
                <div class="option">
                  <div class="option-label"><span class="section-label">{option.name}</span><span>{chosen?.label}{#if chosen?.priceDelta}<span class="muted mono delta">{chosen.priceDelta > 0 ? "+" : "−"}{money(Math.abs(chosen.priceDelta))}</span>{/if}</span></div>
                  <div class="values joined-controls" role="radiogroup" aria-label={option.name}>
                    {#each option.values as value (value.id)}
                      {@const out = stockWith(option.name, value.id) === 0}
                      {#if value.swatch}
                        <button class="theme-control icon-button swatch" class:active={value.id === choice[option.name]} class:out role="radio" aria-checked={value.id === choice[option.name]} type="button" title="{value.label}{out ? ' (sold out)' : ''}" onclick={() => pick(option.name, value.id)}>
                          <span class="dot" style:background={value.swatch}></span>
                        </button>
                      {:else}
                        <button class="theme-control text-value" use:squares={{min: 1}} class:active={value.id === choice[option.name]} class:out role="radio" aria-checked={value.id === choice[option.name]} type="button" title={out ? "Sold out" : undefined} onclick={() => pick(option.name, value.id)}>{value.label}</button>
                      {/if}
                    {/each}
                  </div>
                </div>
              {/each}

              <p class="stock" class:low={stock > 0 && stock <= LOW_STOCK} class:none={stock === 0} role="status">
                <iconify-icon icon={stock === 0 ? "mdi:close-circle-outline" : stock <= LOW_STOCK ? "mdi:alert-circle-outline" : "mdi:check-circle-outline"}></iconify-icon>
                {stock === 0 ? "Sold out in this choice" : stock <= LOW_STOCK ? `Only ${stock} left` : `In stock · ${stock} available`}{#if inCart} · {inCart} in your cart{/if}
              </p>

              <div class="theme-toolbar framed" aria-label="Buy">
                <div class="bar-slot sq-4"><QtyStepper value={qty} max={Math.max(1, available)} onchange={value => { qty = value; }} /></div>
                <button class="theme-control bar-primary bar-fill add" type="button" disabled={available === 0} onclick={add}><iconify-icon icon="mdi:cart-plus"></iconify-icon>{available === 0 ? (stock === 0 ? "Sold out" : "All in your cart") : "Add to cart"}</button>
                <button class="theme-control icon-button" class:active={wished} aria-pressed={wished} type="button" aria-label={wished ? "Remove from wishlist (H)" : "Save to wishlist (H)"} onclick={() => toggleWish(product)}>
                  <iconify-icon icon={wished ? "mdi:heart" : "mdi:heart-outline"}></iconify-icon>
                </button>
              </div>

              <DeliveryEstimate weight={product.weight * qty} goods={price * qty} freeOver={shop.freeShippingOver} />
            </div>

            <div class="details">
              <section class="about">
                <h2 class="section-label">About</h2>
                {#each product.description.split(/\n\s*\n/) as paragraph}<p>{paragraph}</p>{/each}
                <ul class="features">{#each product.features as feature}<li><iconify-icon icon="mdi:check"></iconify-icon><span>{feature}</span></li>{/each}</ul>
              </section>
              <section>
                <h2 class="section-label">Specifications</h2>
                <dl class="specs">{#each product.specs as [label, value]}<dt>{label}</dt><dd>{value}</dd>{/each}<dt>Shipping weight</dt><dd>{product.weight} kg</dd></dl>
              </section>
            </div>

            <div class="wide"><Reviews {product} /></div>

            <section class="wide">
              <h2 class="section-label">You may also like</h2>
              <div class="related bento">{#each related(shop.products, product, RELATED_COUNT) as other (other.id)}<ProductCard product={other} />{/each}</div>
            </section>
            {#if recent.length}
              <section class="wide">
                <h2 class="section-label">Recently viewed</h2>
                <div class="related bento">{#each recent as other (other.id)}<ProductCard product={other} />{/each}</div>
              </section>
            {/if}
          </div>
        </section>
      {/if}
    {/snippet}
  </SplitPane>
  {/key}
</div>
{/if}

<style>
  .product { position: absolute; inset: var(--zero); }
  .info { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .scroll { flex: 1; min-height: var(--zero); overflow: auto; padding: var(--pane-gutter); display: flex; flex-direction: column; gap: calc(2 * var(--pane-gutter)); }
  .crumbs { gap: var(--space-small); }
  .crumbs a { color: var(--muted); text-decoration: none; }
  .crumbs a:hover { color: var(--accent); text-decoration: underline; }
  .buy { display: flex; flex-direction: column; gap: var(--space-medium); max-width: var(--reading-width); }
  .brand { margin: var(--zero); font-family: var(--font-label); font-size: var(--font-size-small); color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .line { display: flex; align-items: center; gap: var(--space-large); flex-wrap: wrap; }
  .rating { color: inherit; text-decoration: none; }
  .summary { margin: var(--zero); line-height: 1.55; color: var(--muted); letter-spacing: normal; }
  .option { display: flex; flex-direction: column; gap: var(--space-small); }
  .option-label { display: flex; align-items: baseline; gap: var(--space-medium); }
  .delta { margin-left: var(--space-small); }
  .values { display: flex; flex-wrap: wrap; }
  .values > :global(button) { height: var(--toolbar-height); margin-bottom: calc(-1 * var(--line-width)); }  /* wrapped rows share one line too */
  .values > :global(button:first-child) { margin-left: var(--zero); }
  .values { padding-bottom: var(--line-width); }  /* room for the last row's shared-line overlap */
  .text-value { justify-content: center; font-family: var(--font-code); text-transform: none; letter-spacing: normal; }
  .swatch { display: grid; place-items: center; }
  .dot { width: var(--swatch); height: var(--swatch); border-radius: var(--full); box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) rgb(0 0 0 / 25%); }
  .values :global(.active) { box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); color: var(--accent); }
  .values :global(.active)::before { display: none; }
  .out { color: var(--muted); }
  .out .dot, .out.text-value { opacity: 0.45; }
  .text-value.out { text-decoration: line-through; }
  .stock { display: flex; align-items: center; gap: var(--space-small); margin: var(--zero); color: var(--ok); }
  .stock.low { color: var(--warn); }
  .stock.none { color: var(--sale); }
  .add { justify-content: center; font-size: var(--font-size-normal); }
  .details { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: calc(2 * var(--pane-gutter)); }
  h2 { margin: var(--zero) var(--zero) var(--space-medium); font-weight: 400; }
  .about p { line-height: 1.6; margin: var(--zero) var(--zero) var(--space-medium); letter-spacing: normal; }
  .features { list-style: none; padding: var(--zero); margin: var(--zero); display: flex; flex-direction: column; gap: var(--space-small); }
  .features li { display: flex; gap: var(--space-small); line-height: 1.5; letter-spacing: normal; }
  .features iconify-icon { color: var(--accent); flex: none; }
  .specs { display: grid; grid-template-columns: auto 1fr; margin: var(--zero); border-top: var(--line-width) solid var(--line); }
  .specs :is(dt, dd) { margin: var(--zero); padding: var(--space-small) var(--zero); border-bottom: var(--line-width) solid var(--line); line-height: 1.4; }
  .specs dt { color: var(--muted); padding-right: var(--space-large); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-family: var(--font-label); }
  .specs dd { font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: normal; }
  .related { grid-template-columns: repeat(auto-fill, minmax(var(--card-min), 1fr)); }
  @media (max-width: 1200px) { .details { grid-template-columns: 1fr; } }
</style>
