<!-- The trash slot: a garbage can. Click it with a stack on the cursor to delete the stack. It then shows the last deleted stack, dimmed with an undo mark: click it (or press Ctrl+Z) to get the stack back. -->
<script>
  import ItemIcon from "./ItemIcon.svelte";
  import {items} from "../game/items.js";
  let {sheet, last = null, onclick} = $props();
  const label = $derived(last ? `Trash: put back ${items[last.id].name}${last.n > 1 ? ` x${last.n}` : ""}` : "Trash: drop a stack here to delete it");
  const hint = $derived(`${label}. Delete over a slot also deletes its stack. Ctrl+Z puts the last one back.`);
</script>

<button class="slot trash-slot" class:holding={!!last} type="button" aria-label={label} title={hint} onclick={e => onclick?.(e)}>
  {#if last}
    <span class="trashed"><ItemIcon {sheet} id={last.id} /></span>
    {#if last.n > 1}<span class="count">{last.n}</span>{/if}
    <iconify-icon class="undo-mark" icon="mdi:undo"></iconify-icon>
  {:else}
    <iconify-icon class="can" icon="mdi:trash-can-outline"></iconify-icon>
  {/if}
</button>

<style>
  .trash-slot .can { font-size: var(--icon-size); color: var(--muted); }
  .trash-slot:hover .can { color: var(--accent); }
  .trashed { display: flex; opacity: 0.45; }  /* what was deleted: shown faded, it is not in the pack */
  .undo-mark { position: absolute; left: var(--space-small); top: var(--space-small); font-size: var(--icon-size); color: var(--accent); }
</style>
