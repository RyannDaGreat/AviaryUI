<script>
  import Icon from './Icon.svelte';
  import { route, app, storePath, reorder } from '../lib/state.svelte.js';
  import { downloadReceipt } from '../lib/actions.js';
  import { money, fmtDate, fmtDateTime } from '../lib/util.js';

  const order = $derived(app.orders.find((o) => o.id === route.oid));
  const fresh = $derived(order && Date.now() - new Date(order.createdAt).getTime() < 120000);
</script>

{#if !order}
  <div class="container page empty card">
    <h3>Order not found</h3>
    <p>Orders are kept only in the browser that placed them.</p>
    <a class="btn primary" href="#/orders">Order history</a>
  </div>
{:else}
  <div class="container page conf">
    <div class="hero card pad">
      <div class="tick"><Icon name="check" size={34} /></div>
      <div class="grow">
        <h1>{fresh ? 'Thanks! Your demo order is confirmed.' : 'Demo order ' + order.id}</h1>
        <p class="muted">Order <b id="order-id">{order.id}</b> · {fmtDateTime(order.createdAt)} · {order.storeName}</p>
        <p class="notice small"><b>Reminder:</b> this was a demo. No payment was taken and nothing will be shipped. Download the receipt for your records of the demo.</p>
        <div class="row wrap">
          <button class="btn primary" onclick={() => downloadReceipt(order, 'txt')} id="dl-txt"><Icon name="download" size={18} /> Download receipt (.txt)</button>
          <button class="btn" onclick={() => downloadReceipt(order, 'html')} id="dl-html"><Icon name="download" size={18} /> Receipt as web page (.html)</button>
          <button class="btn" onclick={() => window.print()}><Icon name="receipt" size={18} /> Print</button>
        </div>
      </div>
    </div>

    <div class="cols">
      <section class="card pad">
        <h2>Items</h2>
        {#each order.items as it}
          <div class="it">
            <span class="dot" style:background={it.hex}></span>
            <span class="grow"><b>{it.name}</b><br /><small class="muted">{it.brand} · {it.colour}{it.size ? ' · ' + it.size : ''} · {it.qty} × {money(it.unit)}</small></span>
            <b>{money(it.qty * it.unit)}</b>
          </div>
        {/each}
        <hr />
        <div class="t"><span>Subtotal</span><span>{money(order.totals.subtotal)}</span></div>
        {#if order.totals.discount}<div class="t ok"><span>Discount ({order.promo})</span><span>−{money(order.totals.discount)}</span></div>{/if}
        <div class="t"><span>Shipping ({order.method.label})</span><span>{order.totals.shipping ? money(order.totals.shipping) : 'Free'}</span></div>
        <div class="t"><span>Estimated tax (demo)</span><span>{money(order.totals.tax)}</span></div>
        <div class="t grand"><span>Total (imaginary)</span><span>{money(order.totals.total)}</span></div>
      </section>
      <section class="card pad">
        <h2>Delivery (imaginary)</h2>
        <p>{order.contact.name}<br />{order.address.line1}<br />{order.address.city} {order.address.zip}<br />{order.address.countryName}</p>
        <p><b>{order.method.label}</b><br />Estimated {fmtDate(order.method.from, { month: 'short', day: 'numeric' })} – {fmtDate(order.method.to, { month: 'short', day: 'numeric' })}</p>
        <div class="row wrap">
          <button class="btn" onclick={() => reorder(order.id)}>Buy again</button>
          <a class="btn" href={'#' + storePath(order.storeId)}>Keep shopping</a>
          <a class="btn ghost" href="#/orders">Order history</a>
        </div>
      </section>
    </div>
  </div>
{/if}

<style>
  .hero {
    display: flex;
    gap: 20px;
    align-items: flex-start;
    margin-bottom: 20px;
  }
  .tick {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: var(--ok);
    color: #fff;
    display: grid;
    place-items: center;
    flex: none;
    animation: pop 0.5s cubic-bezier(0.2, 1.6, 0.4, 1) both;
  }
  @keyframes pop { from { transform: scale(0); } }
  h1 {
    font-size: clamp(1.4rem, 3vw, 2rem);
    margin-bottom: 6px;
  }
  .cols {
    display: grid;
    grid-template-columns: 1.4fr 1fr;
    gap: 20px;
    align-items: start;
  }
  h2 {
    font-size: 1.15rem;
  }
  .it {
    display: flex;
    gap: 12px;
    align-items: center;
    padding: 8px 0;
  }
  .dot {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    box-shadow: 0 0 0 1.5px var(--line);
    flex: none;
  }
  .t {
    display: flex;
    justify-content: space-between;
    padding: 3px 0;
  }
  .t.ok { color: var(--ok); }
  .t.grand {
    font-weight: 800;
    font-size: 1.2rem;
    border-top: 1px solid var(--line);
    margin-top: 6px;
    padding-top: 8px;
  }
  @media (max-width: 800px) {
    .cols { grid-template-columns: 1fr; }
    .hero { flex-direction: column; }
  }
  @media print {
    :global(.hdr), :global(.demo-bar), .row { display: none !important; }
  }
</style>
