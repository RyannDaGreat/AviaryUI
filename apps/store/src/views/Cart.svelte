<script>
  /**
   * The cart: lines with quantity and removal beside the summary (promo code, delivery estimate, totals, checkout).
   * Every change is undoable.
   */
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import {splitAxis} from "../lib/viewport.svelte.js";
  import {squares} from "../aviary/bar/squares.js";
  import ProductImage from "../components/ProductImage.svelte";
  import QtyStepper from "../components/QtyStepper.svelte";
  import DeliveryEstimate from "../components/DeliveryEstimate.svelte";
  import OrderSummary from "../components/OrderSummary.svelte";
  import {store, cart, app, setQty, setPromo, commit} from "../lib/state.svelte.js";
  import {go, href} from "../lib/router.svelte.js";
  import {money} from "../lib/pricing.js";
  import {quoteCart} from "../lib/orders.js";

  const shop = $derived(store());
  const q = $derived(quoteCart(shop, cart(), app.promos[app.storeId] ?? null, app.prefs.zone, app.prefs.method));
  const problems = $derived(q.lines.filter(l => !l.product || l.stock < l.line.qty));
  let code = $state(app.promos[app.storeId] ?? "");

  /** Command. Apply the typed promo code (it stays applied even when it does not qualify yet, with the reason shown). */
  function apply() { setPromo(code.trim().toUpperCase() || null); code = code.trim().toUpperCase(); }
  /** Command. Empty the cart (undoable). */
  const clear = () => commit("Clear cart", [["carts", app.storeId]], () => { app.carts[app.storeId] = []; });
  /** Pure function. Query that reopens a line's product with its choice. */
  const linkOf = l => href(["s", shop.id, "p", l.line.productId], l.line.choice);
</script>

<div class="cart">
  {#key splitAxis()}
  <SplitPane orientation={splitAxis()} splits={splitAxis() === "horizontal" ? [0.62] : [0.5]} minPanePx={splitAxis() === "horizontal" ? 360 : 160}>
    {#snippet children(pane)}
      {#if pane === 0}
        <section class="lines" aria-label="Cart items">
          <div class="theme-toolbar" aria-label="Cart bar">
            <span class="bar-label">Cart</span>
            <span class="bar-text">{shop.name}</span>
            <div class="bar-fill"></div>
            <span class="joined-control bar-readout sq-3" role="status">{q.sums.items} {q.sums.items === 1 ? "item" : "items"}</span>
            <button class="theme-control sq-3" type="button" disabled={!q.lines.length} onclick={clear}>Clear</button>
          </div>
          <div class="scroll">
            {#if q.lines.length}
              <ul class="list">
                {#each q.lines as l (l.line.id)}
                  <li class="line" class:problem={!l.product || l.stock < l.line.qty}>
                    <a class="thumb" href={l.product ? linkOf(l) : undefined} aria-label={l.product?.name ?? "Unavailable item"}>
                      {#if l.product}<ProductImage product={l.product} choice={l.line.choice} alt="" />{/if}
                    </a>
                    <div class="what">
                      {#if l.product}
                        <span class="brand">{l.product.brand}</span>
                        <a class="name" href={linkOf(l)}>{l.product.name}</a>
                        <span class="muted">{l.label}{l.label ? " · " : ""}{money(l.unit)} each</span>
                        {#if l.stock === 0}<span class="sale">Sold out: remove it to check out</span>
                        {:else if l.stock < l.line.qty}<span class="sale">Only {l.stock} left: lower the quantity</span>{/if}
                      {:else}
                        <span class="name">No longer in the catalogue</span>
                      {/if}
                    </div>
                    <div class="controls joined-controls">
                      <QtyStepper value={l.line.qty} max={l.product ? Math.max(l.stock, 1) : 1} onchange={qty => setQty(l.line.id, qty)} />
                      <button class="theme-control icon-button" type="button" aria-label="Remove" onclick={() => setQty(l.line.id, 0)}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
                    </div>
                    <span class="total mono">{money(l.total)}</span>
                  </li>
                {/each}
              </ul>
            {:else}
              <div class="empty-state">
                <iconify-icon icon="mdi:cart-outline"></iconify-icon>
                <p>Your {shop.short} cart is empty.</p>
                <button class="theme-control solo" type="button" use:squares={{min: 4}} onclick={() => go(["s", shop.id])}>Browse the shop</button>
              </div>
            {/if}
          </div>
        </section>
      {:else}
        <aside class="summary" aria-label="Summary">
          <div class="theme-toolbar" aria-label="Summary bar"><span class="bar-label">Summary</span></div>
          <div class="scroll pad">
            <form class="theme-toolbar framed promo" aria-label="Promo code" onsubmit={event => { event.preventDefault(); apply(); }}>
              <label class="bar-field"><iconify-icon icon="mdi:ticket-percent-outline"></iconify-icon><input bind:value={code} placeholder="Promo code" aria-label="Promo code" autocomplete="off" spellcheck="false" /></label>
              <button class="theme-control sq-3" type="button" disabled={!app.promos[app.storeId]} onclick={() => { code = ""; setPromo(null); }}>Remove</button>
              <button class="theme-control sq-3" type="submit">Apply</button>
            </form>
            <p class="hint" class:error={q.promo.error} class:ok={q.promo.promo && !q.promo.error} role="status">
              {#if q.promo.error}{q.promo.error}{:else if q.promo.promo}{q.promo.promo.code}: {q.promo.promo.description}{:else}Try {shop.promos.map(p => p.code).join(", ")}{/if}
            </p>
            <DeliveryEstimate weight={q.sums.weight} goods={q.sums.subtotal - q.sums.discount} freeOver={shop.freeShippingOver} freePromo={q.promo.freeShipping} selectable />
            {#if q.zone.id === "us" && q.sums.subtotal - q.sums.discount < shop.freeShippingOver && !q.promo.freeShipping && q.lines.length}
              <p class="hint">Add {money(shop.freeShippingOver - (q.sums.subtotal - q.sums.discount))} more for free standard shipping.</p>
            {/if}
            <OrderSummary sums={q.sums} promoCode={q.promo.promo?.code} methodLabel={q.method.label} free={q.quote.free} />
            <div class="theme-toolbar framed">
              <button class="theme-control bar-primary bar-fill checkout" type="button" disabled={!q.lines.length || problems.length > 0} onclick={() => go(["s", shop.id, "checkout"])}>
                <iconify-icon icon="mdi:lock-outline"></iconify-icon>Demo checkout
              </button>
            </div>
            <p class="hint">A demo: checkout asks for no payment details and charges nothing.</p>
          </div>
        </aside>
      {/if}
    {/snippet}
  </SplitPane>
  {/key}
</div>

<style>
  .cart { position: absolute; inset: var(--zero); }
  .lines, .summary { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .summary { background: var(--panel); }
  .scroll { flex: 1; min-height: var(--zero); overflow: auto; }
  .pad { padding: var(--pane-gutter); display: flex; flex-direction: column; gap: var(--space-medium); }
  .list { list-style: none; margin: var(--zero); padding: var(--zero); }
  .line { display: grid; grid-template-columns: var(--thumb) 1fr auto calc(3 * var(--toolbar-step)); align-items: center; gap: var(--pane-gutter); padding-right: var(--pane-gutter); border-bottom: var(--line-width) solid var(--line); background: var(--panel); }
  .line.problem { background: color-mix(in srgb, var(--sale) 8%, var(--panel)); }
  .thumb { display: block; width: var(--thumb); height: var(--thumb); border-right: var(--line-width) solid var(--line); background: var(--raised); }
  .what { display: flex; flex-direction: column; gap: var(--star-gap); min-width: var(--zero); padding: var(--space-small) var(--zero); }
  .brand { font-family: var(--font-label); font-size: var(--font-size-small); color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .name { color: var(--text); text-decoration: none; letter-spacing: normal; }
  a.name:hover { color: var(--accent); text-decoration: underline; }
  .what .muted, .what .sale { font-size: var(--font-size-small); }
  .controls { display: flex; height: var(--toolbar-height); }
  .controls > :global(*) { height: var(--full); }
  .total { text-align: right; }
  .solo { height: var(--toolbar-height); justify-content: center; border: var(--line-width) solid var(--line); }
  .hint { margin: var(--zero); min-height: var(--font-size-small); font-size: var(--font-size-small); color: var(--muted); }
  .hint.error { color: var(--color-error); }
  .hint.ok { color: var(--ok); }
  .promo .bar-field { gap: var(--space-small); padding-left: var(--text-inset); color: var(--muted); }
  .promo input { font-family: var(--font-code); text-transform: uppercase; padding-left: var(--zero); }
  .checkout { justify-content: center; font-size: var(--font-size-normal); }
</style>
