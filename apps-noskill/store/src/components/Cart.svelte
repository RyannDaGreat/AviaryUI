<script>
  import Icon from './Icon.svelte';
  import ProductImage from './ProductImage.svelte';
  import { route, getStore, cartFor, totalsFor, setQty, removeLine, clearCart, setPromo, setShip, storePath, productPath, toggleWish, isWished, toast, app } from '../lib/state.svelte.js';
  import { COUNTRIES } from '../lib/commerce.js';
  import { money, fmtDate } from '../lib/util.js';

  const store = $derived(getStore(route.store));
  const cart = $derived(store ? cartFor(store.id) : null);
  const t = $derived(store ? totalsFor(store.id) : null);
  let code = $state('');
  let promoMsg = $state('');
  let promoErr = $state(false);
  const blocked = $derived(t && t.lines.some((l) => l.problem));

  function applyCode(c = code) {
    const r = setPromo(store.id, c);
    promoErr = !r.ok;
    promoMsg = r.ok ? `Applied ${r.promo.code}: ${r.promo.label}` : r.error;
    if (r.ok) code = '';
  }
  function fixAll() {
    t.lines.forEach((l, i) => {
      if (l.problem === 'out') return;
      if (l.problem === 'short') setQty(store.id, i, l.avail);
    });
  }
  function moveToWish(i, l) {
    if (!isWished(l.pid)) toggleWish(l.pid);
    removeLine(store.id, i);
  }
  const rawIndex = (l) => cart.items.findIndex((it) => it.pid === l.pid && it.colour === l.colour && (it.size || '') === (l.size || ''));
</script>

{#if !store}
  <div class="container page empty"><h3>Store not found</h3><a class="btn primary" href="#/">Back to start</a></div>
{:else}
  <div class="container page">
    <h1 class="page-title">Your cart <small class="muted">· {store.name}</small></h1>
    <p class="muted">Each demo store has its own cart. Nothing here is real: no payment will be taken.</p>

    {#if !t.lines.length}
      <div class="card empty">
        <h3>Your cart is empty</h3>
        <p>Add something you like, or try the wishlist.</p>
        <a class="btn primary" href={'#' + storePath(store.id)}>Browse {store.name}</a>
      </div>
    {:else}
      <div class="layout">
        <section class="lines card">
          {#each t.lines as l (l.key + l.pid)}
            {const i = $derived(rawIndex(l))}
            <div class={["line", { "prob": l.problem }]} data-line={l.pid}>
              <a class="thumb" href={'#' + productPath(store.id, l.pid)}>
                <ProductImage product={l.product} {store} colour={l.colour} image={l.product.images[0]} lazy={false} />
              </a>
              <div class="grow">
                <a class="nm" href={'#' + productPath(store.id, l.pid)}>{l.product.name}</a>
                <div class="muted small">{l.product.brand} · <span class="dot" style:background={l.colourHex}></span>{l.colour}{l.size ? ' · ' + l.size : ''}</div>
                {#if l.problem === 'out'}<div class="warn small">Sold out. Please remove it to continue.</div>
                {:else if l.problem === 'short'}<div class="warn small">Only {l.avail} left, so please lower the quantity.</div>{/if}
                <div class="acts small">
                  <button class="lnk" onclick={() => moveToWish(i, l)}>Save for later</button>
                  <button class="lnk" onclick={() => removeLine(store.id, i)}>Remove</button>
                </div>
              </div>
              <div class="qty" role="group" aria-label="Quantity for {l.product.name}">
                <button onclick={() => setQty(store.id, i, l.qty - 1)} disabled={l.qty <= 1} aria-label="Decrease quantity"><Icon name="minus" size={15} /></button>
                <input type="number" min="1" value={l.qty} aria-label="Quantity" onchange={(e) => setQty(store.id, i, +e.currentTarget.value)} />
                <button onclick={() => setQty(store.id, i, l.qty + 1)} disabled={l.qty >= l.avail} aria-label="Increase quantity"><Icon name="plus" size={15} /></button>
              </div>
              <div class="lt"><b>{money(l.total)}</b>{#if l.qty > 1}<small class="muted">{money(l.unit)} each</small>{/if}</div>
            </div>
          {/each}
          <div class="lfoot row wrap">
            <button class="btn sm ghost" onclick={() => clearCart(store.id)}><Icon name="trash" size={15} /> Empty cart</button>
            {#if t.lines.some((l) => l.problem === 'short')}<button class="btn sm" onclick={fixAll}>Fix quantities</button>{/if}
            <span class="spacer"></span>
            <a class="btn sm" href={'#' + storePath(store.id)}>Continue shopping</a>
          </div>
        </section>

        <aside class="sum card pad">
          <h2>Order summary</h2>

          {#if t.toFree !== null}
            <div class="free">
              {#if t.toFree > 0 && !t.freeShipPromo}
                <small>Add <b>{money(t.toFree)}</b> more for free standard shipping</small>
              {:else}
                <small class="ok"><Icon name="check" size={14} /> You’ve got free standard shipping</small>
              {/if}
              <div class="bar"><i style:width="{Math.min(100, (t.afterDiscount / store.freeShipOver) * 100)}%"></i></div>
            </div>
          {/if}

          <div class="promo">
            <form onsubmit={(e) => { e.preventDefault(); applyCode(); }} class="row">
              <input type="text" bind:value={code} placeholder="Promo code" aria-label="Promo code" autocapitalize="characters" spellcheck="false" />
              <button class="btn" type="submit">Apply</button>
            </form>
            {#if promoMsg}<div class={["small", { "err": promoErr, "good": !promoErr }]} role="status">{promoMsg}</div>{/if}
            {#if cart.promo}
              <div class="applied small"><Icon name="tag" size={14} /> {cart.promo} applied <button class="lnk" onclick={() => { setPromo(store.id, ''); promoMsg = ''; }}>Remove</button></div>
            {/if}
            <div class="sugg small muted">Try:
              {#each store.promos as p}<button class="chip" title={p.label} onclick={() => applyCode(p.code)}>{p.code}</button>{/each}
            </div>
          </div>

          <div class="ship">
            <h3>Estimate shipping</h3>
            <div class="row">
              <select value={cart.ship.country} onchange={(e) => setShip(store.id, { country: e.currentTarget.value })} aria-label="Destination country">
                {#each COUNTRIES as c}<option value={c.code}>{c.name}</option>{/each}
              </select>
              <input type="text" placeholder="Postcode" value={cart.ship.zip} oninput={(e) => setShip(store.id, { zip: e.currentTarget.value })} aria-label="Postcode (optional)" style="max-width:110px" />
            </div>
            <div class="opts" role="radiogroup" aria-label="Shipping method">
              {#each t.options as o (o.id)}
                <label class={["so", { "on": t.method.id === o.id }]}>
                  <input type="radio" name="ship" checked={t.method.id === o.id} onchange={() => setShip(store.id, { method: o.id })} />
                  <span class="grow"><b>{o.label}</b><small>Est. {fmtDate(o.from, { month: 'short', day: 'numeric' })} – {fmtDate(o.to, { month: 'short', day: 'numeric' })}</small></span>
                  <b>{o.price ? money(o.price) : 'Free'}</b>
                </label>
              {/each}
            </div>
          </div>

          <dl class="tot">
            <div><dt>Subtotal ({t.count} item{t.count === 1 ? '' : 's'})</dt><dd>{money(t.subtotal)}</dd></div>
            {#if t.discount}<div class="disc"><dt>Discount ({t.promo.code})</dt><dd>−{money(t.discount)}</dd></div>{/if}
            <div><dt>Shipping</dt><dd>{t.shipping ? money(t.shipping) : 'Free'}</dd></div>
            <div><dt>Estimated tax ({Math.round(t.taxRate * 100)}%, demo)</dt><dd>{money(t.tax)}</dd></div>
            <div class="grand"><dt>Total</dt><dd>{money(t.total)}</dd></div>
          </dl>
          <p class="muted small">Totals are imaginary. Taxes and shipping use invented demo rates.</p>
          {#if blocked}<p class="notice bad small">Fix the highlighted items to continue.</p>{/if}
          <a class={["btn primary lg block", { "disabled": blocked }]} aria-disabled={blocked} href={blocked ? undefined : '#' + storePath(store.id, '/checkout')} id="tocheckout">Go to demo checkout</a>
        </aside>
      </div>
    {/if}
  </div>
{/if}

<style>
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 390px;
    gap: 24px;
    align-items: start;
    margin-top: 18px;
  }
  .line {
    display: grid;
    grid-template-columns: 96px 1fr auto 100px;
    gap: 16px;
    align-items: center;
    padding: 16px;
    border-bottom: 1px solid var(--line);
  }
  .line.prob {
    background: color-mix(in srgb, var(--bad) 7%, transparent);
  }
  .thumb {
    border-radius: 12px;
    overflow: hidden;
    display: block;
  }
  .nm {
    font-weight: 700;
    text-decoration: none;
    font-size: 1.02rem;
  }
  .nm:hover {
    color: var(--accent);
  }
  .dot {
    display: inline-block;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    margin-right: 5px;
    vertical-align: -1px;
    box-shadow: 0 0 0 1.5px var(--line);
  }
  .warn {
    color: var(--bad);
    font-weight: 600;
    margin-top: 4px;
  }
  .acts {
    display: flex;
    gap: 14px;
    margin-top: 6px;
  }
  .lnk {
    background: none;
    border: 0;
    padding: 0;
    color: var(--muted);
    text-decoration: underline;
    cursor: pointer;
  }
  .lnk:hover {
    color: var(--accent);
  }
  .qty {
    display: inline-flex;
    align-items: center;
    border: 1.5px solid var(--line);
    border-radius: 999px;
    overflow: hidden;
    background: var(--card);
  }
  .qty button {
    border: 0;
    background: none;
    width: 32px;
    height: 34px;
    cursor: pointer;
    display: grid;
    place-items: center;
  }
  .qty button:disabled {
    opacity: 0.3;
  }
  .qty input {
    width: 40px;
    padding: 0;
    border: 0;
    text-align: center;
    background: transparent;
    -moz-appearance: textfield;
    appearance: textfield;
  }
  .lt {
    text-align: right;
    display: grid;
  }
  .lfoot {
    padding: 12px 16px;
  }
  .sum {
    position: sticky;
    top: 130px;
  }
  .sum h2 {
    font-size: 1.2rem;
  }
  .sum h3 {
    font-size: 0.95rem;
    margin: 0 0 8px;
  }
  .free {
    margin-bottom: 14px;
  }
  .free .ok {
    color: var(--ok);
    font-weight: 600;
  }
  .bar {
    height: 7px;
    border-radius: 4px;
    background: var(--line);
    overflow: hidden;
    margin-top: 5px;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 0.4s;
  }
  .promo {
    padding: 12px 0;
    border-top: 1px solid var(--line);
  }
  .err {
    color: var(--bad);
    margin-top: 6px;
  }
  .good {
    color: var(--ok);
    margin-top: 6px;
  }
  .applied {
    margin-top: 6px;
    display: flex;
    gap: 6px;
    align-items: center;
    font-weight: 600;
  }
  .sugg {
    margin-top: 8px;
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    align-items: center;
  }
  .chip {
    border: 1.5px dashed var(--accent);
    background: none;
    padding: 2px 9px;
    border-radius: 999px;
    cursor: pointer;
    font-weight: 700;
    font-size: 0.78rem;
    letter-spacing: 0.04em;
    color: var(--accent);
  }
  .chip:hover {
    background: color-mix(in srgb, var(--accent) 12%, transparent);
  }
  .ship {
    padding: 12px 0;
    border-top: 1px solid var(--line);
  }
  .opts {
    display: grid;
    gap: 6px;
    margin-top: 10px;
  }
  .so {
    display: flex;
    gap: 10px;
    align-items: center;
    border: 1.5px solid var(--line);
    padding: 9px 12px;
    border-radius: 12px;
    cursor: pointer;
    font-size: 0.9rem;
  }
  .so small {
    display: block;
    color: var(--muted);
  }
  .so.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 7%, var(--card));
  }
  .tot {
    margin: 8px 0;
    padding-top: 10px;
    border-top: 1px solid var(--line);
  }
  .tot div {
    display: flex;
    justify-content: space-between;
    padding: 4px 0;
  }
  .tot dt, .tot dd {
    margin: 0;
  }
  .tot .disc dd {
    color: var(--ok);
    font-weight: 600;
  }
  .tot .grand {
    font-size: 1.3rem;
    font-weight: 800;
    border-top: 1px solid var(--line);
    margin-top: 6px;
    padding-top: 10px;
  }
  .disabled {
    opacity: 0.5;
    pointer-events: none;
  }
  @media (max-width: 960px) {
    .layout {
      grid-template-columns: 1fr;
    }
    .sum {
      position: static;
    }
  }
  @media (max-width: 600px) {
    .line {
      grid-template-columns: 72px 1fr;
    }
    .qty, .lt {
      grid-column: 2;
      justify-self: start;
      text-align: left;
    }
  }
</style>
