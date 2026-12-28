<script>
  /** The money rows of an order: subtotal, promo, shipping, tax and total. */
  import {money} from "../lib/pricing.js";
  let {sums, promoCode = null, methodLabel, free = false} = $props();
</script>

<dl class="sums">
  <dt>Subtotal <span class="muted">· {sums.items} {sums.items === 1 ? "item" : "items"}</span></dt><dd>{money(sums.subtotal)}</dd>
  {#if sums.discount}<dt class="discount">Promo {promoCode}</dt><dd class="discount">−{money(sums.discount)}</dd>{/if}
  <dt>Shipping <span class="muted">· {methodLabel}</span></dt><dd>{free || !sums.shipping ? "Free" : money(sums.shipping)}</dd>
  <dt>Estimated tax</dt><dd>{money(sums.tax)}</dd>
  <dt class="total">Total</dt><dd class="total">{money(sums.total)}</dd>
</dl>

<style>
  .sums { display: grid; grid-template-columns: 1fr auto; margin: var(--zero); }
  dt, dd { margin: var(--zero); padding: var(--space-small) var(--zero); border-bottom: var(--line-width) solid var(--line); }
  dd { font-family: var(--font-code); text-align: right; letter-spacing: normal; }
  .discount { color: var(--ok); }
  .total { border-bottom: var(--zero); font-size: var(--price-size); padding-top: var(--space-medium); }
  dt.total { font-family: var(--font-label); }
</style>
