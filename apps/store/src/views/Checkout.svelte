<script>
  /**
   * Demo checkout in three steps: address, delivery, review. It asks for no payment details and no password, says so on
   * every step, and ends on the order's confirmation page with its receipt.
   */
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import {splitAxis} from "../lib/viewport.svelte.js";
  import {squares} from "../aviary/bar/squares.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import ProductImage from "../components/ProductImage.svelte";
  import DeliveryEstimate from "../components/DeliveryEstimate.svelte";
  import OrderSummary from "../components/OrderSummary.svelte";
  import {store, cart, app, setting, notify} from "../lib/state.svelte.js";
  import {go} from "../lib/router.svelte.js";
  import {money, ZONES, deliveryLabel} from "../lib/pricing.js";
  import {quoteCart, placeOrder} from "../lib/orders.js";
  import {checkout} from "../lib/checkout-draft.svelte.js";

  const STEPS = ["Address", "Delivery", "Review"];
  const SAMPLE = {name: "Robin Penguin", email: "robin@example.com", address: "12 Iceberg Lane", city: "Glacier Bay", postcode: "99826", note: ""};  // example.com: a reserved domain, never a real inbox
  const shop = $derived(store());
  const q = $derived(quoteCart(shop, cart(), app.promos[app.storeId] ?? null, app.prefs.zone, app.prefs.method));
  const draft = checkout.contact;
  let tried = $state(false), placing = $state(false);
  const problems = $derived({
    name: draft.name.trim() ? "" : "Enter a name (any name)", address: draft.address.trim() ? "" : "Enter a street address", city: draft.city.trim() ? "" : "Enter a town or city",
    email: !draft.email.trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(draft.email.trim()) ? "" : "That does not look like an email address",
  });
  const addressOk = $derived(Object.values(problems).every(problem => !problem));

  /** Command. Go to a step; leaving the address step needs a complete address. */
  function toStep(next) {
    if (next > 0 && !addressOk) { tried = true; checkout.step = 0; return; }
    checkout.step = next;
  }
  /** Command. Place the demo order and open its confirmation. */
  function place() {
    placing = true;
    try {
      const order = placeOrder($state.snapshot(draft));
      checkout.step = 0; tried = false;
      notify(`Order ${order.id} placed (demo, nothing charged)`);
      go(["orders", order.id], {placed: "1"});
    } catch (error) { notify(error.message, "error"); }  // stock changed since the cart was checked: the message says what to fix
    finally { placing = false; }
  }
</script>

{#snippet field(key, label, hint = "", type = "text", autocomplete = "off")}
  <label class="field"><span>{label}</span>
    <input {type} bind:value={draft[key]} autocomplete={autocomplete} aria-invalid={tried && Boolean(problems[key])} />
    <span class="hint" class:error={tried && problems[key]}>{tried && problems[key] ? problems[key] : hint}</span>
  </label>
{/snippet}

<div class="checkout">
  {#key splitAxis()}
  <SplitPane orientation={splitAxis()} splits={splitAxis() === "horizontal" ? [0.6] : [0.62]} minPanePx={splitAxis() === "horizontal" ? 360 : 160}>
    {#snippet children(pane)}
      {#if pane === 0}
        <section class="steps" aria-label="Checkout">
          <div class="theme-toolbar" aria-label="Checkout steps">
            {#each STEPS as name, i}
              <button class="theme-control theme-tab sq-4" class:active={checkout.step === i} aria-current={checkout.step === i ? "step" : undefined} type="button" disabled={!q.lines.length} onclick={() => toStep(i)}>
                <span class="num mono">{i + 1}</span>{name}
              </button>
            {/each}
            <div class="bar-fill"></div>
            <button class="theme-control sq-4" type="button" onclick={() => go(["s", shop.id, "cart"])}><iconify-icon icon="mdi:arrow-left"></iconify-icon>Cart</button>
          </div>
          <div class="scroll">
            <p class="notice" role="note"><iconify-icon icon="mdi:shield-check-outline"></iconify-icon><span><b>Demo checkout.</b> Penguin Store is a demo with fictional products. It never asks for card or bank details or a password, and nothing is charged or shipped. Any name and address will do.</span></p>
            {#if !q.lines.length}
              <div class="empty-state"><iconify-icon icon="mdi:cart-off"></iconify-icon><p>The cart is empty.</p><button class="theme-control solo" type="button" use:squares={{min: 4}} onclick={() => go(["s", shop.id])}>Browse the shop</button></div>
            {:else if checkout.step === 0}
              <form class="form" onsubmit={event => { event.preventDefault(); toStep(1); }}>
                <div class="row2">{@render field("name", "Full name", "", "text", "name")}{@render field("email", "Email (optional)", "For the receipt only; nothing is sent", "email", "email")}</div>
                {@render field("address", "Street address", "", "text", "street-address")}
                <div class="row3">
                  {@render field("city", "Town or city", "", "text", "address-level2")}
                  {@render field("postcode", "Postcode (optional)", "", "text", "postal-code")}
                  <div class="field"><span>Region</span><div class="theme-toolbar framed region"><div class="bar-slot bar-fill"><Dropdown items={ZONES.map(z => ({value: z.id, label: z.label}))} value={app.prefs.zone} ariaLabel="Region" onchange={id => setting(() => { app.prefs.zone = id; })} /></div></div><span class="hint">Sets shipping and tax</span></div>
                </div>
                <div class="theme-toolbar framed sample">
                  <button class="theme-control" use:squares={{min: 5}} type="button" onclick={() => Object.assign(draft, SAMPLE, {note: draft.note})}><iconify-icon icon="mdi:auto-fix"></iconify-icon>Fill a sample address</button>
                  <span class="bar-text">Quick way to try the flow</span>
                </div>
                <button type="submit" hidden>Continue</button>
              </form>
            {:else if checkout.step === 1}
              <div class="form">
                <DeliveryEstimate weight={q.sums.weight} goods={q.sums.subtotal - q.sums.discount} freeOver={shop.freeShippingOver} freePromo={q.promo.freeShipping} selectable />
                <label class="field"><span>Delivery note (optional)</span><textarea bind:value={draft.note} placeholder="Leave by the igloo door"></textarea><span class="hint">Printed on the receipt</span></label>
              </div>
            {:else}
              <div class="review">
                <section><h2 class="section-label">Ship to</h2><p>{draft.name}<br />{draft.address}<br />{draft.city} {draft.postcode}<br />{q.zone.label}{#if draft.email}<br /><span class="muted">{draft.email}</span>{/if}</p><button class="link" type="button" onclick={() => toStep(0)}>Change</button></section>
                <section><h2 class="section-label">Delivery</h2><p>{q.method.label} · {q.quote.free ? "Free" : money(q.quote.price)}<br /><span class="muted">Arrives {deliveryLabel(new Date(), q.quote.days)}</span>{#if draft.note}<br /><span class="muted">“{draft.note}”</span>{/if}</p><button class="link" type="button" onclick={() => toStep(1)}>Change</button></section>
                <section><h2 class="section-label">Payment</h2><p>None. This is a demo: no payment is asked for or taken.</p></section>
              </div>
            {/if}
          </div>
          {#if q.lines.length}
            <div class="theme-toolbar" aria-label="Checkout actions">
              <button class="theme-control sq-3" type="button" disabled={checkout.step === 0} onclick={() => toStep(checkout.step - 1)}>Back</button>
              <div class="bar-fill"></div>
              {#if checkout.step < 2}
                <button class="theme-control bar-primary sq-6" type="button" onclick={() => toStep(checkout.step + 1)}>Continue to {STEPS[checkout.step + 1].toLowerCase()}<iconify-icon icon="mdi:arrow-right"></iconify-icon></button>
              {:else}
                <button class="theme-control bar-primary sq-6" type="button" disabled={placing} onclick={place}><iconify-icon icon="mdi:check"></iconify-icon>Place demo order</button>
              {/if}
            </div>
          {/if}
        </section>
      {:else}
        <aside class="side" aria-label="Order summary">
          <div class="theme-toolbar"><span class="bar-label">Your order</span><div class="bar-fill"></div><span class="joined-control bar-readout sq-3">{q.sums.items} {q.sums.items === 1 ? "item" : "items"}</span></div>
          <div class="scroll pad">
            <ul class="mini">
              {#each q.lines.filter(l => l.product) as l (l.line.id)}
                <li><span class="thumb"><ProductImage product={l.product} choice={l.line.choice} alt="" /><span class="qty mono">{l.line.qty}</span></span>
                  <span class="what"><span>{l.product.name}</span><span class="muted">{l.label}</span></span><span class="mono">{money(l.total)}</span></li>
              {/each}
            </ul>
            <OrderSummary sums={q.sums} promoCode={q.promo.promo?.code} methodLabel={q.method.label} free={q.quote.free} />
          </div>
        </aside>
      {/if}
    {/snippet}
  </SplitPane>
  {/key}
</div>

<style>
  .checkout { position: absolute; inset: var(--zero); }
  .steps, .side { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .side { background: var(--panel); }
  .scroll { flex: 1; min-height: var(--zero); overflow: auto; padding: var(--pane-gutter); }
  .steps > .theme-toolbar:last-child { margin-top: var(--zero); }
  .num { display: inline-grid; place-items: center; width: var(--icon-size); height: var(--icon-size); border: var(--line-width) solid currentColor; border-radius: var(--full); font-size: var(--font-size-small); }
  .notice { display: flex; gap: var(--space-medium); align-items: flex-start; margin: var(--zero) var(--zero) var(--pane-gutter); padding: var(--space-medium) var(--pane-gutter); border: var(--line-width) solid var(--line); border-left: var(--space-small) solid var(--ok); background: var(--panel); line-height: 1.5; max-width: var(--reading-width); letter-spacing: normal; }
  .notice iconify-icon { color: var(--ok); flex: none; transform: scale(var(--button-icon-scale)); margin-top: var(--space-small); }
  .form { display: flex; flex-direction: column; gap: var(--space-medium); max-width: var(--reading-width); }
  .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-medium); }
  .row3 { display: grid; grid-template-columns: 2fr 1fr 2fr; gap: var(--space-medium); }
  .region { height: var(--toolbar-height); }
  .review { display: grid; grid-template-columns: repeat(auto-fit, minmax(calc(7 * var(--toolbar-step)), 1fr)); max-width: var(--reading-width); border: var(--line-width) solid var(--line); background: var(--panel); }
  .review section { padding: var(--pane-gutter); border-right: var(--line-width) solid var(--line); }
  .review section:last-child { border-right: var(--zero); }
  .review h2 { margin: var(--zero) var(--zero) var(--space-small); font-weight: 400; }
  .review p { margin: var(--zero) var(--zero) var(--space-small); line-height: 1.5; letter-spacing: normal; }
  .link { border: var(--zero); background: none; padding: var(--zero); color: var(--accent); cursor: pointer; text-decoration: underline; }
  .pad { display: flex; flex-direction: column; gap: var(--pane-gutter); }
  .mini { list-style: none; margin: var(--zero); padding: var(--zero); display: flex; flex-direction: column; gap: var(--space-small); }
  .mini li { display: grid; grid-template-columns: var(--thumb) 1fr auto; gap: var(--space-medium); align-items: center; }
  .thumb { position: relative; width: var(--thumb); height: var(--thumb); border: var(--line-width) solid var(--line); }
  .qty { position: absolute; top: calc(-1 * var(--line-width)); right: calc(-1 * var(--line-width)); min-width: calc(var(--toolbar-height) / 2); line-height: calc(var(--toolbar-height) / 2); text-align: center; background: var(--text); color: var(--panel); font-size: var(--font-size-small); }
  .what { display: flex; flex-direction: column; min-width: var(--zero); }
  .what .muted { font-size: var(--font-size-small); }
  .solo { height: var(--toolbar-height); justify-content: center; border: var(--line-width) solid var(--line); }
  @media (max-width: 1100px) { .row2, .row3 { grid-template-columns: 1fr; } }
</style>
