<!-- ItemInfo: name, numbers and description of the item under the pointer (or the selected recipe). A fixed-height block: it never resizes the panel. -->
<script>
  import {ITEM} from "../game/data/items.js";
  import {infoLines, RARITY_NAMES} from "./items.js";

  let {itemKey = null, empty = "Point at an item"} = $props();
  const def = $derived(itemKey ? ITEM[itemKey] : null);
</script>

<section class="info" aria-label="Item info" aria-live="polite">
  {#if def}
    <h3 class="name rarity-{def.rarity}">{def.name}</h3>
    <p class="meta">{RARITY_NAMES[def.rarity]} · {infoLines(def).join(" · ")}</p>
    <p class="desc">{def.desc}</p>
  {:else}
    <p class="meta">{empty}</p>
  {/if}
</section>

<style>
  .info { height: var(--info-height); overflow: hidden; padding: var(--space-medium); border-top: var(--line-width) solid var(--line); background: var(--panel); }
  .name { margin: var(--zero); font-size: var(--font-size-normal); font-weight: var(--weight-bold); }
  .meta, .desc { margin: var(--space-small) var(--zero) var(--zero); font-size: var(--font-size-small); color: var(--muted); }
  .desc { color: var(--text); }
</style>
