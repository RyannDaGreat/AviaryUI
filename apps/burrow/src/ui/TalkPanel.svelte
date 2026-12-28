<!--
  TalkPanel: a townsperson's line, their shop (buy rows, and selling from your pack), the Nurse's heal, and what the houses need.
  Rows are bars of whole squares: item square, name, price, Buy. Selling: press a pack stack under "Sell".
-->
<script>
  import {untrack} from "svelte";
  import {app, live, hud, coinText} from "./app.svelte.js";
  import Slot from "./Slot.svelte";
  import {slotItem} from "./drag.js";
  import {squares} from "../aviary/bar/squares.js";
  import {shopStock, buy, sell, heal, healCost} from "../game/core/shop.js";
  import {SHOPS} from "../game/data/shops.js";
  import {HOTBAR_SLOTS, SLOT_COUNT} from "../game/core/inventory.js";

  const ROW = HOTBAR_SLOTS;
  const packRows = Array.from({length: SLOT_COUNT / ROW}, (_, r) => Array.from({length: ROW}, (_, c) => r * ROW + c));

  const npc = $derived(app.npc);
  const game = $derived(live.game);
  const sells = $derived(Boolean(npc && SHOPS[npc.key]));
  const nurse = $derived(npc?.npcDef?.service === "heal");
  const stock = $derived((app.rev, hud.coins, sells ? shopStock(game, npc) : []));
  const missing = $derived(Math.max(0, hud.maxHp - hud.hp));
  const homes = $derived((app.rev, hud.day, game.npcManager.housing()));
  const validHomes = $derived(homes.filter(h => h.valid).length);
  const firstProblem = $derived(homes.find(h => !h.valid)?.reason ?? "");

  let mode = $state("buy");
  let line = $state("");
  let result = $state("");
  // untrack: talk() reads and writes fields of the NPC, which would loop this effect (the NPC entity is wrapped by the reactive `app` state)
  $effect(() => { if (npc) line = untrack(() => game.npcManager.talk(npc).text); });

  /** Command. Show the outcome of a shop action: the NPC's reply (when it has one) and a short result message. */
  function show(r) {
    result = r.message;
    if (r.line) line = r.line;
    app.rev++;
  }
  /** Command. Buy one of a stock row. */
  const buyRow = row => show(buy(game, npc, row.item, 1));
  /** Command. Sell one item from the pack slot that was pressed (the item at that slot). */
  function sellSlot(index) {
    const s = game.player.inv.slots[index];
    if (s) show(sell(game, s.id, index));
  }
  /** Command. Heal at the Nurse. */
  const healMe = () => show(heal(game, npc));
  /** Command. Close the panel. */
  function close() { app.panel = null; app.npc = null; }
</script>

<div class="theme-toolbar" aria-label="Talk bar">
  <span class="bar-label joined-control sq-4" use:squares={{min: 4}}>{npc?.name ?? npc?.title ?? "Talk"}</span>
  <span class="bar-text">{npc?.title ?? ""}</span>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Close" onclick={close}><iconify-icon icon="mdi:close"></iconify-icon></button>
</div>
<p class="line" aria-live="polite">{line}</p>
<div class="theme-toolbar" aria-label="Result bar"><span class="bar-text">{result || "Coins: " + coinText(hud.coins)}</span></div>

{#if nurse}
  <div class="theme-toolbar" aria-label="Heal bar">
    <span class="bar-text">{missing ? `Heal ${missing} hit points: ${coinText(healCost(missing))}` : "You are at full health"}</span>
    <div class="bar-fill"></div>
    <button class="theme-control bar-primary sq-3" type="button" disabled={!missing} onclick={healMe} use:squares={{min: 3}}>Heal</button>
  </div>
{/if}

{#if sells}
  <div class="theme-toolbar" aria-label="Shop mode">
    <button class="theme-control sq-3" class:active={mode === "buy"} aria-pressed={mode === "buy"} type="button" onclick={() => { mode = "buy"; }} use:squares={{min: 3}}>Buy</button>
    <button class="theme-control sq-3" class:active={mode === "sell"} aria-pressed={mode === "sell"} type="button" onclick={() => { mode = "sell"; }} use:squares={{min: 3}}>Sell</button>
    <span class="bar-text">{mode === "sell" ? "Press a stack to sell one" : ""}</span>
    <div class="bar-fill"></div>
  </div>
  {#if mode === "buy"}
    <div class="stock">
      {#each stock as row (row.item)}
        <div class="theme-toolbar" aria-label={row.name}>
          <Slot list="shop" index={0} item={{id: row.item, n: 1}} readonly />
          <span class="bar-text name" class:locked={row.locked}>{row.name}</span>
          <span class="bar-readout joined-control" use:squares={{min: 3}}>{row.locked ?? coinText(row.price)}</span>
          <button class="theme-control sq-2" type="button" disabled={Boolean(row.locked)} onclick={() => buyRow(row)} use:squares={{min: 2}}>Buy</button>
        </div>
      {/each}
    </div>
  {:else}
    <div class="stock">
      {#each packRows as row, r}
        <div class="theme-toolbar" aria-label={r === 0 ? "Hotbar row" : `Pack row ${r}`}>
          {#each row as i}<Slot list="pack" index={i} item={(app.rev, slotItem("pack", i))} readonly onpick={() => sellSlot(i)} />{/each}
        </div>
      {/each}
    </div>
  {/if}
{:else}
  <div class="stock"></div>
{/if}

<div class="theme-toolbar" aria-label="Homes bar">
  <span class="bar-label joined-control sq-3">Homes</span>
  <span class="bar-text">{validHomes} of {homes.length} valid</span>
</div>
{#if firstProblem}<p class="problem">{firstProblem}</p>{/if}

<style>
  .line { margin: var(--zero); padding: var(--space-large); font-size: var(--font-size-normal); min-height: calc(2 * var(--toolbar-height)); }
  .stock { flex: 1; min-height: var(--zero); overflow-y: auto; }
  .problem { margin: var(--zero); padding: var(--space-medium) var(--space-large); font-size: var(--font-size-small); color: var(--muted); }
  .name { flex: 1; }
  .locked { color: var(--muted); }
</style>
