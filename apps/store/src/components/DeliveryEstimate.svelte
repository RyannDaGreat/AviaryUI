<script>
  /**
   * Shipping estimate for a weight and subtotal: a destination menu, then each delivery method with its price and the
   * dates it would arrive. The destination is a saved preference shared with the cart and checkout.
   */
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {ZONES, METHODS, shippingQuote, deliveryLabel, money} from "../lib/pricing.js";
  import {app, setting} from "../lib/state.svelte.js";
  let {weight, goods, freeOver, freePromo = false, selectable = false} = $props();  // selectable: the methods are a choice (cart), else a list (product page)
  const zone = $derived(ZONES.find(z => z.id === app.prefs.zone) ?? ZONES[0]);
  const quotes = $derived(METHODS.map(method => ({method, quote: shippingQuote(zone, method, weight, goods, freeOver, freePromo)})));
  const today = new Date();
</script>

<div class="estimate">
  <div class="theme-toolbar framed" aria-label="Destination">
    <span class="bar-label joined-control sq-3"><iconify-icon icon="mdi:map-marker-outline"></iconify-icon>Ship to</span>
    <div class="bar-slot bar-fill"><Dropdown items={ZONES.map(z => ({value: z.id, label: z.label}))} value={zone.id} ariaLabel="Ship to" onchange={id => setting(() => { app.prefs.zone = id; })} /></div>
  </div>
  <ul role={selectable ? "radiogroup" : undefined} aria-label="Delivery methods">
    {#each quotes as {method, quote}}
      {@const chosen = app.prefs.method === method.id}
      <li class:unavailable={!quote.available}>
        {#if selectable}
          <button class="method" type="button" role="radio" aria-checked={chosen} disabled={!quote.available} onclick={() => setting(() => { app.prefs.method = method.id; })}>
            <iconify-icon icon={chosen ? "mdi:radiobox-marked" : "mdi:radiobox-blank"}></iconify-icon>
            <span class="name">{method.label}</span>
            <span class="when">{quote.available ? deliveryLabel(today, quote.days) : "Not to this destination"}</span>
            <span class="cost mono">{quote.available ? (quote.free ? "Free" : money(quote.price)) : "—"}</span>
          </button>
        {:else}
          <span class="method">
            <iconify-icon icon={method.id === "standard" ? "mdi:truck-outline" : method.id === "express" ? "mdi:truck-fast-outline" : "mdi:airplane"}></iconify-icon>
            <span class="name">{method.label}</span>
            <span class="when">{quote.available ? deliveryLabel(today, quote.days) : "Not to this destination"}</span>
            <span class="cost mono">{quote.available ? (quote.free ? "Free" : money(quote.price)) : "—"}</span>
          </span>
        {/if}
      </li>
    {/each}
  </ul>
</div>

<style>
  .estimate { display: flex; flex-direction: column; }
  ul { list-style: none; margin: calc(-1 * var(--line-width)) var(--zero) var(--zero); padding: var(--zero); border: var(--line-width) solid var(--line); background: var(--panel); }
  li + li { border-top: var(--line-width) solid var(--line); }
  .method { display: grid; grid-template-columns: var(--icon-size) calc(3 * var(--toolbar-step)) 1fr auto; align-items: center; gap: var(--space-small); width: var(--full); min-height: var(--facet-row); padding: var(--zero) var(--text-inset); border: var(--zero); background: none; color: var(--text); text-align: left; }
  button.method { cursor: pointer; }
  button.method:hover:not(:disabled) { background: var(--hover); }
  button.method:focus { outline: none; background: var(--hover); }
  .method iconify-icon { color: var(--muted); }
  [aria-checked="true"] iconify-icon { color: var(--accent); }
  .when { color: var(--muted); font-size: var(--font-size-small); }
  .unavailable { color: var(--muted); }
  .bar-label iconify-icon { transform: none; }
</style>
