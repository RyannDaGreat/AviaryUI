<script>
  /**
   * Order history (kept in this browser, from every store): the list beside one order's details, status timeline and
   * receipt download. Right after checkout it opens as the order confirmation. The history saves to and loads from a file.
   */
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import {splitAxis} from "../lib/viewport.svelte.js";
  import {squares} from "../aviary/bar/squares.js";
  import OrderSummary from "../components/OrderSummary.svelte";
  import {app, setting, notify, addToCart} from "../lib/state.svelte.js";
  import {route, go, href} from "../lib/router.svelte.js";
  import {money, deliveryLabel} from "../lib/pricing.js";
  import {orderStage, deleteOrder, ordersFile, parseOrdersFile} from "../lib/orders.js";
  import {receiptHtml, receiptName} from "../lib/receipt.js";
  import {productUrl, logoSvg, svgUrl} from "../art/render.js";
  import {saveFile, openFile} from "../lib/files.js";
  import {ask} from "../aviary/javascript/ask.svelte.js";
  import {stockOf} from "../lib/model.js";

  let {id = null} = $props();
  const order = $derived(id ? app.orders.find(o => o.id === id) ?? null : app.orders[0] ?? null);  // no order named: show the newest
  const stage = $derived(order ? orderStage(order, new Date()) : null);
  const justPlaced = $derived(route.query.placed === "1");

  /** Pure function. A stand-in product for drawing an order line's picture (the art is saved with the order). */
  const lineProduct = line => ({id: line.productId, name: line.name, brand: line.brand, category: "", attrs: line.attrs, art: line.art, options: line.options});
  /** Query. The picture URL of an order line (its store's art module draws it). */
  const lineUrl = (o, line) => productUrl(o.storeId, lineProduct(line), line.choice, 0);
  /** Pure function. "21 Dec 2026, 14:05" from an ISO time. */
  const when = iso => new Date(iso).toLocaleString("en-GB", {day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"});

  /** Command. Save an order's receipt as an HTML file. */
  async function receipt(o) {
    const name = await saveFile(receiptName(o), receiptHtml(o, o.lines.map(line => lineUrl(o, line))), "text/html", "Receipt");
    if (name) notify(`Saved receipt ${name}`);
  }
  /** Command. Put an order's items (still in stock) back in that store's cart and open it. */
  function buyAgain(o) {
    const shop = app.stores[o.storeId];
    if (!shop) return notify(`Store "${o.storeName}" is not loaded`, "error");
    setting(() => { app.storeId = o.storeId; });
    let added = 0;
    for (const line of o.lines) {
      const product = shop.products.find(p => p.id === line.productId);
      if (product && stockOf(product, line.choice) > 0) { addToCart(product, line.choice, Math.min(line.qty, stockOf(product, line.choice))); added++; }
    }
    notify(added === o.lines.length ? `Added ${added} items to the cart` : `Added ${added} of ${o.lines.length} items; the rest are sold out or gone`);
    go(["s", o.storeId, "cart"]);
  }
  /** Command. Delete an order after asking. */
  async function remove(o) {
    if (await ask("Delete order", `Delete order ${o.id} from this browser's history?`, [{value: "cancel", label: "Keep"}, {value: "delete", label: "Delete"}]) !== "delete") return;
    deleteOrder(o.id);
    go(["orders"]);
  }
  /** Command. Save the whole history as a JSON file. */
  async function exportAll() {
    const name = await saveFile(`penguin-store-orders-${new Date().toISOString().slice(0, 10)}.json`, ordersFile($state.snapshot(app.orders)), "application/json", "Order history");
    if (name) notify(`Saved ${app.orders.length} orders to ${name}`);
  }
  /** Command. Load orders from a history file, merging by order number. */
  async function importAll() {
    const file = await openFile({"application/json": [".json"]}, "Order history");
    if (!file) return;
    let orders;
    try { orders = parseOrdersFile(await file.text()); }
    catch (error) { notify(`Could not load ${file.name}: ${error.message}`, "error"); return; }  // a wrong or damaged file: say why and keep the history as it is
    const known = new Set(app.orders.map(o => o.id)), fresh = orders.filter(o => !known.has(o.id));
    setting(() => { app.orders = [...fresh, ...app.orders].sort((a, b) => b.placed.localeCompare(a.placed)); });
    notify(`Loaded ${fresh.length} new orders from ${file.name}${orders.length > fresh.length ? ` (${orders.length - fresh.length} already here)` : ""}`);
  }
</script>

<div class="orders">
  {#key splitAxis()}
  <SplitPane orientation={splitAxis()} splits={splitAxis() === "horizontal" ? [0.3] : [0.35]} minPanePx={splitAxis() === "horizontal" ? 300 : 160}>
    {#snippet children(pane)}
      {#if pane === 0}
        <section class="list-pane" aria-label="Order history">
          <div class="theme-toolbar" aria-label="Orders bar">
            <span class="bar-label">Orders</span>
            <div class="bar-fill"></div>
            <span class="joined-control bar-readout sq-2" role="status">{app.orders.length}</span>
            <button class="theme-control icon-button" type="button" aria-label="Load order history file" onclick={importAll}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon></button>
            <button class="theme-control icon-button" type="button" aria-label="Save order history file" disabled={!app.orders.length} onclick={exportAll}><iconify-icon icon="mdi:content-save-outline"></iconify-icon></button>
          </div>
          <div class="scroll">
            {#if app.orders.length}
              <ul role="listbox" aria-label="Orders">
                {#each app.orders as o (o.id)}
                  {@const s = orderStage(o, new Date())}
                  <li><a class="row" class:on={o.id === order?.id} role="option" aria-selected={o.id === order?.id} href={href(["orders", o.id])}>
                    <img class="logo" src={svgUrl(logoSvg(o.storeId))} alt="" />
                    <span class="what"><span class="mono">{o.id}</span><span class="muted">{o.storeName} · {when(o.placed)}</span></span>
                    <span class="right"><span class="mono">{money(o.sums.total)}</span><span class="stage s{s.step}">{s.label}</span></span>
                  </a></li>
                {/each}
              </ul>
            {:else}
              <div class="empty-state"><iconify-icon icon="mdi:receipt-text-outline"></iconify-icon><p>No orders yet. Orders you place in any demo store show up here.</p></div>
            {/if}
          </div>
        </section>
      {:else}
        <section class="detail" aria-label="Order">
          <div class="theme-toolbar" aria-label="Order bar">
            <span class="bar-label">{order ? `Order ${order.id}` : "Order"}</span>
            <div class="bar-fill"></div>
            <button class="theme-control sq-4" type="button" disabled={!order} onclick={() => receipt(order)}><iconify-icon icon="mdi:download"></iconify-icon>Receipt</button>
            <button class="theme-control sq-4" type="button" disabled={!order} onclick={() => buyAgain(order)}><iconify-icon icon="mdi:cart-arrow-down"></iconify-icon>Buy again</button>
            <button class="theme-control icon-button" type="button" aria-label="Delete order" disabled={!order} onclick={() => remove(order)}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
          </div>
          <div class="scroll pad">
            {#if !order}
              <div class="empty-state"><iconify-icon icon="mdi:receipt-text-outline"></iconify-icon><p>{id ? `No order ${id} in this browser.` : "Pick an order to see it."}</p></div>
            {:else}
              {#if justPlaced}
                <div class="thanks" role="status">
                  <iconify-icon icon="mdi:check-decagram"></iconify-icon>
                  <div><h1 class="page-title">Thank you{order.contact.name ? `, ${order.contact.name.split(" ")[0]}` : ""}!</h1>
                    <p>Your demo order <b class="mono">{order.id}</b> from {order.storeName} is placed. Nothing was charged and nothing will ship: it is a demo. Keep the receipt as a souvenir.</p>
                    <button class="theme-control primary-solo" type="button" use:squares={{min: 5}} onclick={() => receipt(order)}><iconify-icon icon="mdi:download"></iconify-icon>Download receipt</button></div>
                </div>
              {/if}
              <ol class="timeline" aria-label="Status">
                {#each ["Placed", "Packed", "Shipped", "Delivered"] as label, i}
                  <li class:done={i <= stage.step}><span class="dotline"><span class="dot"></span></span><span class="label">{label}</span><span class="muted mono">{stage.dates[i].toLocaleDateString("en-GB", {day: "numeric", month: "short"})}</span></li>
                {/each}
              </ol>
              <div class="cols">
                <section><h2 class="section-label">Items</h2>
                  <ul class="items">
                    {#each order.lines as line}
                      {@const url = lineUrl(order, line)}
                      <li>{#if url}<img src={url} alt="" />{:else}<span class="noimg"></span>{/if}
                        <span class="what"><span>{line.name}</span><span class="muted">{line.brand}{line.label ? ` · ${line.label}` : ""} · {line.qty} × {money(line.unit)}</span></span>
                        <span class="mono">{money(line.total)}</span></li>
                    {/each}
                  </ul>
                  <OrderSummary sums={order.sums} promoCode={order.promo?.code} methodLabel={order.method.label} />
                </section>
                <section class="facts">
                  <h2 class="section-label">Ship to</h2>
                  <p>{order.contact.name}<br />{order.contact.address}<br />{order.contact.city} {order.contact.postcode}<br />{order.zone.label}</p>
                  <h2 class="section-label">Delivery</h2>
                  <p>{order.method.label}<br /><span class="muted">Estimated {deliveryLabel(new Date(order.placed), order.days)}</span>{#if order.contact.note}<br /><span class="muted">“{order.contact.note}”</span>{/if}</p>
                  <h2 class="section-label">Placed</h2>
                  <p>{when(order.placed)}<br /><span class="muted">Demo order: no payment taken</span></p>
                </section>
              </div>
            {/if}
          </div>
        </section>
      {/if}
    {/snippet}
  </SplitPane>
  {/key}
</div>

<style>
  .orders { position: absolute; inset: var(--zero); }
  .list-pane, .detail { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .list-pane { background: var(--panel); }
  .scroll { flex: 1; min-height: var(--zero); overflow: auto; }
  .pad { padding: var(--pane-gutter); display: flex; flex-direction: column; gap: var(--pane-gutter); }
  ul { list-style: none; margin: var(--zero); padding: var(--zero); }
  .row { display: grid; grid-template-columns: var(--icon-size) 1fr auto; gap: var(--space-medium); align-items: center; padding: var(--space-small) var(--pane-gutter); border-bottom: var(--line-width) solid var(--line); color: var(--text); text-decoration: none; }
  .row:hover { background: var(--hover); }
  .row.on { background: var(--selection); box-shadow: inset var(--space-small) var(--zero) var(--zero) var(--accent); }
  .logo { width: var(--icon-size); height: var(--icon-size); }
  .what { display: flex; flex-direction: column; min-width: var(--zero); }
  .what .muted { font-size: var(--font-size-small); }
  .right { display: flex; flex-direction: column; align-items: flex-end; }
  .stage { font-size: var(--font-size-small); color: var(--muted); }
  .stage.s3 { color: var(--ok); }
  .thanks { display: flex; gap: var(--pane-gutter); padding: var(--pane-gutter); border: var(--line-width) solid var(--line); border-left: var(--space-small) solid var(--ok); background: var(--panel); }
  .thanks > iconify-icon { color: var(--ok); width: calc(2 * var(--icon-size)); height: calc(2 * var(--icon-size)); font-size: calc(2 * var(--font-size-normal)); flex: none; }
  .thanks p { line-height: 1.55; max-width: var(--reading-width); letter-spacing: normal; }
  .primary-solo { height: var(--toolbar-height); justify-content: center; background: var(--accent); color: var(--accent-contrast); border: var(--line-width) solid var(--accent); }
  .timeline { list-style: none; margin: var(--zero); padding: var(--zero); display: grid; grid-template-columns: repeat(4, 1fr); }
  .timeline li { display: flex; flex-direction: column; gap: var(--star-gap); }
  .dotline { position: relative; height: var(--swatch); display: flex; align-items: center; }
  .dotline::before { content: ""; position: absolute; left: var(--zero); right: var(--zero); height: var(--space-small); background: var(--raised); }
  .done .dotline::before { background: var(--accent); }
  .dot { position: relative; width: var(--swatch); height: var(--swatch); border-radius: var(--full); background: var(--raised); border: var(--line-width) solid var(--line); }
  .done .dot { background: var(--accent); border-color: var(--accent); }
  .timeline li:last-child .dotline::before { right: auto; width: var(--swatch); }  /* the track ends at the last stop */
  .label { font-family: var(--font-label); }
  .cols { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: calc(2 * var(--pane-gutter)); }
  h2 { margin: var(--zero) var(--zero) var(--space-small); font-weight: 400; }
  .items li { display: grid; grid-template-columns: var(--thumb) 1fr auto; gap: var(--space-medium); align-items: center; padding: var(--space-small) var(--zero); border-bottom: var(--line-width) solid var(--line); }
  .items img, .noimg { width: var(--thumb); height: var(--thumb); border: var(--line-width) solid var(--line); display: block; background: var(--raised); }
  .facts p { margin: var(--zero) var(--zero) var(--pane-gutter); line-height: 1.55; letter-spacing: normal; }
  @media (max-width: 1100px) { .cols { grid-template-columns: 1fr; } }
</style>
