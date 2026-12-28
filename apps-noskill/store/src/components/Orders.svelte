<script>
  import { app, deleteOrder, reorder, storePath } from '../lib/state.svelte.js';
  import { downloadReceipt } from '../lib/actions.js';
  import { money, fmtDateTime } from '../lib/util.js';
  import Icon from './Icon.svelte';
  let open = $state(null);
</script>

<div class="container page">
  <h1 class="page-title">Order history</h1>
  <p class="muted">Demo orders you have placed in this browser. They are stored locally, with no account, and never leave your device.</p>

  {#if !app.orders.length}
    <div class="card empty"><h3>No orders yet</h3><p>Place a demo order from any store and it will appear here.</p><a class="btn primary" href="#/">Pick a demo store</a></div>
  {:else}
    <div class="list">
      {#each app.orders as o (o.id)}
        <article class="card pad" data-order={o.id}>
          <div class="row wrap head">
            <div class="grow">
              <b class="oid">{o.id}</b> <span class="badge demo">Demo</span><br />
              <small class="muted">{fmtDateTime(o.createdAt)} · {o.storeName} · {o.items.reduce((a, i) => a + i.qty, 0)} items</small>
            </div>
            <b class="tot">{money(o.totals.total)}</b>
            <button class="btn sm" onclick={() => (open = open === o.id ? null : o.id)} aria-expanded={open === o.id}>{open === o.id ? 'Hide' : 'Details'}</button>
          </div>
          {#if open === o.id}
            <div class="det">
              {#each o.items as it}
                <div class="it"><span class="dot" style:background={it.hex}></span><span class="grow">{it.qty} × {it.name} <small class="muted">({it.colour}{it.size ? ', ' + it.size : ''})</small></span><span>{money(it.qty * it.unit)}</span></div>
              {/each}
              <p class="muted small">Shipped (imaginary) to {o.address.city}, {o.address.countryName} via {o.method.label}.</p>
              <div class="row wrap">
                <a class="btn sm" href={'#' + storePath(o.storeId, '/order/' + o.id)}>Open confirmation</a>
                <button class="btn sm" onclick={() => downloadReceipt(o, 'txt')}><Icon name="download" size={15} /> Receipt .txt</button>
                <button class="btn sm" onclick={() => downloadReceipt(o, 'html')}><Icon name="download" size={15} /> Receipt .html</button>
                <button class="btn sm" onclick={() => reorder(o.id)}>Buy again</button>
                <button class="btn sm danger" onclick={() => deleteOrder(o.id)}><Icon name="trash" size={15} /> Remove</button>
              </div>
            </div>
          {/if}
        </article>
      {/each}
    </div>
  {/if}
</div>

<style>
  .list {
    display: grid;
    gap: 12px;
    margin-top: 16px;
  }
  .oid {
    font-family: ui-monospace, Menlo, Consolas, monospace;
  }
  .tot {
    font-size: 1.15rem;
  }
  .det {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  .it {
    display: flex;
    gap: 10px;
    align-items: center;
    padding: 4px 0;
  }
  .dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    box-shadow: 0 0 0 1.5px var(--line);
  }
</style>
