<!-- ChestPanel: the chest's forty slots above the player's pack. Shift-click moves a stack across; Take all empties the chest. -->
<script>
  import {app, live, hud} from "./app.svelte.js";
  import Slot from "./Slot.svelte";
  import ItemInfo from "./ItemInfo.svelte";
  import {slotItem, addTo} from "./drag.js";
  import {HOTBAR_SLOTS, SLOT_COUNT} from "../game/core/inventory.js";
  import {squares} from "../aviary/bar/squares.js";

  const ROW = HOTBAR_SLOTS;
  const chestRows = $derived(Array.from({length: live.chestItems.length / ROW}, (_, r) => Array.from({length: ROW}, (_, c) => r * ROW + c)));
  const packRows = Array.from({length: SLOT_COUNT / ROW}, (_, r) => Array.from({length: ROW}, (_, c) => r * ROW + c));

  /** Command. Move everything in the chest to the pack as far as it fits. */
  function takeAll() {
    const p = live.game.player;
    live.chestItems.forEach((s, i) => { if (s) { const left = p.inv.add(s.id, s.n); live.chestItems[i] = left ? {id: s.id, n: left} : null; } });
    app.rev++;
  }
  /** Command. Move every non-hotbar stack of the pack into the chest. */
  function putAll() {
    const p = live.game.player;
    for (let i = HOTBAR_SLOTS; i < p.inv.slots.length; i++) { const s = p.inv.slots[i]; if (s) { const left = addTo(live.chestItems, s.id, s.n); p.inv.slots[i] = left ? {id: s.id, n: left} : null; } }
    app.rev++;
  }
  /** Command. Close the panel and the chest. */
  function close() { app.panel = null; app.chest = null; }
</script>

<div class="theme-toolbar" aria-label="Chest bar">
  <span class="bar-label joined-control sq-3">Chest</span>
  <button class="theme-control sq-3" type="button" onclick={takeAll} use:squares={{min: 3}}>Take all</button>
  <button class="theme-control sq-3" type="button" onclick={putAll} use:squares={{min: 3}}>Put pack</button>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Close" onclick={close}><iconify-icon icon="mdi:close"></iconify-icon></button>
</div>
{#each chestRows as row, r}
  <div class="theme-toolbar" aria-label={`Chest row ${r + 1}`}>{#each row as i}<Slot list="chest" index={i} item={(app.rev, slotItem("chest", i))} />{/each}</div>
{/each}
<div class="theme-toolbar" aria-label="Pack bar"><span class="bar-label joined-control sq-3">Pack</span><div class="bar-fill"></div></div>
{#each packRows as row, r}
  <div class="theme-toolbar" aria-label={r === 0 ? "Hotbar row" : `Pack row ${r}`}>{#each row as i}<Slot list="pack" index={i} item={(app.rev, slotItem("pack", i))} selected={r === 0 && hud.selected === i} />{/each}</div>
{/each}
<ItemInfo itemKey={app.hover} empty="Shift-click moves a stack across" />
