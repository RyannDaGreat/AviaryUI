<script>
  /** A price, with the previous price struck through when on sale. */
  import {money} from "../lib/pricing.js";
  let {price, compareAt = null, large = false} = $props();
</script>

<span class="price" class:large>
  <span class:sale={compareAt !== null && compareAt > price}>{money(price)}</span>
  {#if compareAt !== null && compareAt > price}<s class="was">{money(compareAt)}</s>{/if}
</span>

<style>
  .price { display: inline-flex; align-items: baseline; gap: var(--space-small); font-family: var(--font-code); letter-spacing: normal; }
  .large { font-size: var(--price-size); }
  .was { color: var(--muted); font-size: var(--font-size-small); }
  .sale { color: var(--sale); }
</style>
