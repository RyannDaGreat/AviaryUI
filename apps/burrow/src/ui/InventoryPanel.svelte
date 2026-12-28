<!-- InventoryPanel: the 50-slot pack as rows of ten (row one is the hotbar), worn armour and accessories, trash, sort, stats, and the info block. -->
<script>
  import {app, live, hud} from "./app.svelte.js";
  import Slot from "./Slot.svelte";
  import ItemInfo from "./ItemInfo.svelte";
  import {slotItem, sortPack} from "./drag.js";
  import {HOTBAR_SLOTS, SLOT_COUNT} from "../game/core/inventory.js";

  const ROW = HOTBAR_SLOTS;
  const rows = Array.from({length: SLOT_COUNT / ROW}, (_, r) => Array.from({length: ROW}, (_, c) => r * ROW + c));
  const ARMOR = ["Head", "Body", "Legs"];
  const percent = v => `${Math.round(v * 100)}%`;
  /** Query. Re-reads whenever items changed (app.rev) or the hud refreshed. */
  const stats = $derived((app.rev, hud.hp, live.game.player.stats));
  const accessorySlots = $derived(live.game.player.accessories.length);
</script>

<div class="theme-toolbar" aria-label="Inventory bar">
  <span class="bar-label joined-control sq-3">Inventory</span>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Close" onclick={() => { app.panel = null; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
</div>
{#each rows as row, r}
  <div class="theme-toolbar" aria-label={r === 0 ? "Hotbar row" : `Pack row ${r}`}>
    {#each row as i}<Slot list="pack" index={i} item={(app.rev, slotItem("pack", i))} selected={r === 0 && hud.selected === i} />{/each}
  </div>
{/each}
<div class="theme-toolbar" aria-label="Equipment bar">
  {#each ARMOR as name, i}<Slot list="armor" index={i} item={(app.rev, slotItem("armor", i))} label={`${name} armour`} />{/each}
  {#each {length: accessorySlots} as _, i}<Slot list="accessories" index={i} item={(app.rev, slotItem("accessories", i))} label={`Accessory ${i + 1}`} />{/each}
  <Slot list="trash" index={0} item={(app.rev, slotItem("trash", 0))} label="Trash" />
  <button class="icon-button theme-control" type="button" aria-label="Sort pack" onclick={sortPack}><iconify-icon icon="mdi:sort-variant"></iconify-icon></button>
</div>
<div class="theme-toolbar" aria-label="Stats bar">
  <span class="bar-text">Defense {stats.defense}</span>
  <span class="bar-text">Crit {Math.round(stats.crit)}%</span>
  <span class="bar-text">Speed {percent(1 + stats.moveSpeed)}</span>
  <span class="bar-text">Summons {hud.minions}/{1 + stats.minions}</span>
</div>
<ItemInfo itemKey={app.hover} empty="Point at an item. Shift-click equips or moves it." />
