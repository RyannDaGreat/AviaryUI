<!-- CreativePanel: every item, searchable. Click takes a stack of the item to your cursor; shift-click puts a stack in the pack. Only in creative games. -->
<script>
  import {app, live} from "./app.svelte.js";
  import {ITEMS} from "../game/data/items.js";
  import {itemIconURL} from "../game/art/icons.js";
  import {stackSize} from "../game/core/inventory.js";
  import ItemInfo from "./ItemInfo.svelte";

  const q = $derived(app.creativeSearch.trim().toLowerCase());
  const shown = $derived(ITEMS.filter(i => !q || i.name.toLowerCase().includes(q) || i.kind.includes(q)));

  /** Command. Take a full stack of an item: onto the cursor, or straight into the pack with shift. */
  function take(e, key) {
    const n = stackSize(key);
    if (e.shiftKey) { live.game.player.inv.add(key, n); live.game.player.discovered.add(key); app.rev++; return; }
    app.held = {id: key, n, from: {list: "trash", index: 0}};
    live.game.player.discovered.add(key);
  }
</script>

<div class="theme-toolbar" aria-label="Creative bar">
  <span class="bar-label joined-control sq-3">Items</span>
  <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input placeholder="Find an item" aria-label="Find an item" bind:value={app.creativeSearch} /></label>
  <button class="icon-button theme-control" type="button" aria-label="Close" onclick={() => { app.panel = null; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
</div>
<div class="grid joined-controls">
  {#each shown as it (it.key)}
    <button class="theme-control icon-button slot" type="button" aria-label={it.name} onclick={e => take(e, it.key)} onpointerenter={() => { app.hover = it.key; }} onpointerleave={() => { app.hover = null; }}>
      <img src={itemIconURL(it.key)} alt="" />
    </button>
  {/each}
</div>
<ItemInfo itemKey={app.hover} empty="Click takes a stack. Shift-click adds it to the pack." />

<style>
  .grid { display: flex; flex-wrap: wrap; align-content: flex-start; flex: 1; min-height: var(--zero); overflow-y: auto; padding: var(--line-width) var(--zero) var(--zero) var(--line-width); }
  .grid > .slot { margin-left: calc(-1 * var(--line-width)); margin-top: calc(-1 * var(--line-width)); }
  .slot img { width: var(--slot-icon); height: var(--slot-icon); image-rendering: pixelated; }
</style>
