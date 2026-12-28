<script>
  import Icon from './Icon.svelte';
  import { route, getStore, totalsFor, cartFor, setShip, placeOrder, go, storePath, toastError, toast } from '../lib/state.svelte.js';
  import { COUNTRIES } from '../lib/commerce.js';
  import { money, fmtDate } from '../lib/util.js';

  const store = $derived(getStore(route.store));
  const t = $derived(store ? totalsFor(store.id) : null);
  const cart = $derived(store ? cartFor(store.id) : null);
  let step = $state(1);
  let form = $state({ name: '', email: '', line1: '', city: '', zip: '' });
  let errors = $state({});
  let agree = $state(false);
  let placing = $state(false);

  $effect(() => {
    if (cart && !form.zip && cart.ship.zip) form.zip = cart.ship.zip;
  });

  function validate1() {
    const e = {};
    if (!form.name.trim()) e.name = 'Please enter a name (a made-up one is fine).';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Please enter an email-looking address, e.g. pip@example.test.';
    if (!form.line1.trim()) e.line1 = 'Please enter an address line (made up is fine).';
    if (!form.city.trim()) e.city = 'Please enter a city.';
    errors = e;
    return !Object.keys(e).length;
  }
  function next() {
    if (step === 1 && !validate1()) return toastError('Please fix the highlighted fields.');
    step = Math.min(3, step + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function place() {
    if (!agree) return toastError('Please tick the box to confirm you understand this is a demo.');
    placing = true;
    const o = placeOrder(store.id, form);
    placing = false;
    if (o) go(storePath(store.id, '/order/' + o.id));
  }
</script>

{#if !store}
  <div class="container page empty"><h3>Store not found</h3></div>
{:else if !t.lines.length}
  <div class="container page empty card"><h3>Your cart is empty</h3><p>There is nothing to check out.</p><a class="btn primary" href={'#' + storePath(store.id)}>Browse {store.name}</a></div>
{:else}
  <div class="container page">
    <div class="demo-banner" role="note">
      <Icon name="shield" size={22} />
      <div>
        <b>This is a demo checkout.</b> No payment is taken, nothing is shipped, and we will <u>never</u> ask for card numbers, bank details or passwords. Use made-up details: they stay in this browser.
      </div>
    </div>
    <h1 class="page-title">Checkout <small class="muted">· {store.name}</small></h1>

    <ol class="steps" aria-label="Checkout steps">
      {#each ['Details', 'Delivery', 'Review & place demo order'] as s, i}
        <li class={[{ "on": step === i + 1, "done": step > i + 1 }]}><span>{step > i + 1 ? '✓' : i + 1}</span>{s}</li>
      {/each}
    </ol>

    <div class="layout">
      <section class="card pad main">
        {#if step === 1}
          <h2>Who is this for?</h2>
          <div class="grid2">
            <div class="field"><label for="c-name">Full name</label><input id="c-name" type="text" autocomplete="off" bind:value={form.name} placeholder="Pip Example" />{#if errors.name}<small class="err">{errors.name}</small>{/if}</div>
            <div class="field"><label for="c-email">Email</label><input id="c-email" type="email" autocomplete="off" bind:value={form.email} placeholder="pip@example.test" />{#if errors.email}<small class="err">{errors.email}</small>{/if}</div>
          </div>
          <div class="field"><label for="c-a1">Address</label><input id="c-a1" type="text" autocomplete="off" bind:value={form.line1} placeholder="1 Imaginary Road" />{#if errors.line1}<small class="err">{errors.line1}</small>{/if}</div>
          <div class="grid2">
            <div class="field"><label for="c-city">City</label><input id="c-city" type="text" autocomplete="off" bind:value={form.city} placeholder="Makebelieve" />{#if errors.city}<small class="err">{errors.city}</small>{/if}</div>
            <div class="field"><label for="c-zip">Postcode</label><input id="c-zip" type="text" autocomplete="off" bind:value={form.zip} placeholder="00000" /></div>
          </div>
          <div class="field">
            <label for="c-country">Country</label>
            <select id="c-country" value={cart.ship.country} onchange={(e) => setShip(store.id, { country: e.currentTarget.value })}>
              {#each COUNTRIES as c}<option value={c.code}>{c.name}</option>{/each}
            </select>
          </div>
          <p class="notice info small">Don’t enter real personal details. This information is saved only in your browser’s storage if you place the demo order, so you can see it in your order history.</p>
          <div class="row"><a class="btn" href={'#' + storePath(store.id, '/cart')}>Back to cart</a><span class="spacer"></span><button class="btn primary" onclick={next}>Continue to delivery</button></div>
        {:else if step === 2}
          <h2>Delivery method</h2>
          <div class="opts" role="radiogroup">
            {#each t.options as o (o.id)}
              <label class={["so", { "on": t.method.id === o.id }]}>
                <input type="radio" name="ship" checked={t.method.id === o.id} onchange={() => setShip(store.id, { method: o.id })} />
                <span class="grow"><b>{o.label}</b><small>Estimated arrival {fmtDate(o.from, { weekday: 'short', month: 'short', day: 'numeric' })} to {fmtDate(o.to, { weekday: 'short', month: 'short', day: 'numeric' })} (imaginary)</small></span>
                <b>{o.price ? money(o.price) : 'Free'}</b>
              </label>
            {/each}
          </div>
          <div class="row"><button class="btn" onclick={() => (step = 1)}>Back</button><span class="spacer"></span><button class="btn primary" onclick={next}>Continue to review</button></div>
        {:else}
          <h2>Review your demo order</h2>
          <div class="rev">
            <div><b>Contact</b><br />{form.name} · {form.email}</div>
            <div><b>Ship to</b><br />{form.line1}, {form.city} {form.zip}, {t.country.name}</div>
            <div><b>Delivery</b><br />{t.method.label}: {fmtDate(t.method.from, { month: 'short', day: 'numeric' })} – {fmtDate(t.method.to, { month: 'short', day: 'numeric' })}</div>
            <div><b>Payment</b><br /><span class="badge demo">Demo</span> No payment: you’ll pay in imaginary penguin-coins (free).</div>
          </div>
          <label class="agree"><input type="checkbox" bind:checked={agree} id="agree" /> I understand this is a demo: no money changes hands and nothing will arrive.</label>
          <div class="row"><button class="btn" onclick={() => (step = 2)}>Back</button><span class="spacer"></span>
            <button class="btn primary lg" onclick={place} disabled={placing} id="place">Place demo order · {money(t.total)}</button></div>
        {/if}
      </section>

      <aside class="card pad sum">
        <h3>In your order</h3>
        {#each t.lines as l (l.key + l.pid)}
          <div class="li"><span class="q">{l.qty}×</span><span class="grow">{l.product.name}<small class="muted"> {l.colour}{l.size ? ', ' + l.size : ''}</small></span><span>{money(l.total)}</span></div>
        {/each}
        <hr />
        <div class="li"><span class="grow">Subtotal</span><span>{money(t.subtotal)}</span></div>
        {#if t.discount}<div class="li ok"><span class="grow">Discount ({t.promo.code})</span><span>−{money(t.discount)}</span></div>{/if}
        <div class="li"><span class="grow">Shipping</span><span>{t.shipping ? money(t.shipping) : 'Free'}</span></div>
        <div class="li"><span class="grow">Est. tax (demo)</span><span>{money(t.tax)}</span></div>
        <div class="li grand"><span class="grow">Total (imaginary)</span><span>{money(t.total)}</span></div>
      </aside>
    </div>
  </div>
{/if}

<style>
  .demo-banner {
    display: flex;
    gap: 14px;
    align-items: center;
    background: #fff3cd;
    color: #5c4100;
    border: 2px dashed #c98a00;
    border-radius: 14px;
    padding: 12px 16px;
    margin-bottom: 14px;
  }
  .steps {
    display: flex;
    gap: 8px;
    list-style: none;
    padding: 0;
    margin: 14px 0 20px;
    flex-wrap: wrap;
  }
  .steps li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px 6px 6px;
    border-radius: 999px;
    background: var(--card);
    border: 1.5px solid var(--line);
    font-weight: 600;
    font-size: 0.9rem;
    color: var(--muted);
  }
  .steps li span {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--line);
    font-size: 0.8rem;
  }
  .steps li.on {
    color: var(--ink);
    border-color: var(--accent);
  }
  .steps li.on span, .steps li.done span {
    background: var(--accent);
    color: var(--accent-ink);
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    gap: 22px;
    align-items: start;
  }
  .main h2 {
    font-size: 1.3rem;
  }
  .grid2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
  }
  .err {
    color: var(--bad);
  }
  .opts {
    display: grid;
    gap: 10px;
    margin-bottom: 18px;
  }
  .so {
    display: flex;
    gap: 12px;
    align-items: center;
    border: 1.5px solid var(--line);
    padding: 14px;
    border-radius: 12px;
    cursor: pointer;
  }
  .so small {
    display: block;
    color: var(--muted);
  }
  .so.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 7%, var(--card));
  }
  .rev {
    display: grid;
    gap: 12px;
    margin-bottom: 14px;
    line-height: 1.45;
  }
  .rev > div {
    padding: 12px 14px;
    background: var(--soft);
    border-radius: 12px;
  }
  .agree {
    display: flex;
    gap: 10px;
    align-items: center;
    margin: 16px 0;
    font-weight: 600;
  }
  .sum {
    position: sticky;
    top: 130px;
  }
  .sum h3 {
    font-size: 1.05rem;
  }
  .li {
    display: flex;
    gap: 8px;
    padding: 4px 0;
    font-size: 0.92rem;
  }
  .li .q {
    color: var(--muted);
    min-width: 26px;
  }
  .li.ok {
    color: var(--ok);
  }
  .li.grand {
    font-weight: 800;
    font-size: 1.15rem;
    border-top: 1px solid var(--line);
    margin-top: 6px;
    padding-top: 10px;
  }
  @media (max-width: 900px) {
    .layout {
      grid-template-columns: 1fr;
    }
    .sum {
      position: static;
    }
    .grid2 {
      grid-template-columns: 1fr;
    }
  }
</style>
