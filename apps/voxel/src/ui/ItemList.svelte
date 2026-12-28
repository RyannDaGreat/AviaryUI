<!-- The item list (I): every item and block of the game in one searchable grid, docked at the bottom left. Click an item for how it is made,
     right-click for what it is used in (the recipe lookup opens over the list; nothing is hidden). In creative, a click puts a full stack in the pack.
     An item the pack can make (by one craft, or through a chain of crafts) has a small mark in its corner: click it for the plan. "Can make" shows only those. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Slot from "./Slot.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {items} from "../game/items.js";
  import {listedItems, filterItems} from "../game/itemindex.js";
  import {reachable, chipOf} from "../game/craftplanrun.js";
  import {openLookup} from "./itemtip.svelte.js";
  import {planView, openPlan} from "./planview.svelte.js";

  let {game, sheet, onclose} = $props();
  let modal;
  let query = $state("");
  let canMake = $state(false);
  let tick = $state(0);  // goes up when this list changes the pack (a creative pick); the plan window's crafts bump planView.version
  const all = listedItems(items);
  const reach = $derived((void tick, void planView.version, reachable(game)));
  const shown = $derived(filterItems(all, query).filter(d => !canMake || reach.has(d.key)));
  const isCreative = () => game.player.mode === "creative"; // read on each click: the mode is not reactive state and can change while the list is open
  const creative = isCreative();

  onMount(() => modal.open());
  export const close = () => modal.close();

  /** Command. A click on an item: in creative a full stack goes into the pack (shift-click shows the recipe instead), else its recipe opens. */
  function pick(d, e) {
    if (!isCreative() || e.shiftKey) { openLookup(d.id, "make"); return; }
    const left = game.inventory.add(d.id, d.stack);
    tick++;
    game.sound("ui_click", undefined, undefined, undefined, {volume: 0.4});
    game.say(left === d.stack ? "The pack is full" : `Took ${d.stack - left} ${d.name}`);
  }
</script>

<Modal bind:this={modal} title="Item list" class="items-panel" cancel="Close" {onclose}>
  <div class="search-row">
    <input placeholder="Search every item and block" aria-label="Search items" bind:value={query} />
    <button class="theme-control" class:active={canMake} aria-pressed={canMake} type="button" use:squares={{min: 3}} onclick={() => { canMake = !canMake; }}>Can make</button>
  </div>
  <span class="section-title">{shown.length === all.length ? `${all.length} items and blocks` : `${shown.length} of ${all.length}`}</span>
  <div class="slot-grid item-grid" role="group" aria-label="Items">
    {#each shown as d (d.id)}
      {@const entry = reach.get(d.key)}
      <div class="cell">
        <Slot {sheet} stack={{id: d.id, n: 1}} label="Item" onclick={e => pick(d, e)} oncontext={() => openLookup(d.id, "use")} />
        {#if entry}
          {@const chip = chipOf(entry.best)}
          <button class="plan-mark" class:bad={chip.bad} type="button" aria-label={`Plan for ${d.name}: ${chip.short}`} title={chip.short} onclick={() => openPlan(d.key)}>
            <iconify-icon icon={entry.status === "direct" ? "mdi:hammer" : "mdi:file-tree"}></iconify-icon>
          </button>
        {/if}
      </div>
    {/each}
  </div>
  {#if !shown.length}<p class="note">{canMake && !query ? "The pack cannot make anything yet." : "Nothing matches. Try a shorter word."}</p>{/if}
  <p class="note">{creative ? "Click: take a stack. Shift-click: how it is made. Right-click: what it is used in." : "Click: how it is made. Right-click: what it is used in."} The mark in a corner opens the plan to make it from your pack.</p>
</Modal>

<style>
  /* docked at the bottom left, above the shortcut bar; as tall as the window allows */
  :global(dialog.modal.items-panel) { --item-list-columns: 10; width: fit-content; margin: auto auto calc(var(--toolbar-height) + var(--space-medium)) var(--space-large); }
  .item-grid { grid-template-columns: repeat(var(--item-list-columns), var(--slot-size)); }
  .cell { position: relative; width: var(--slot-size); height: var(--slot-size); }
  /* the plan mark: a small tab in the top right corner of the slot (the count of a stack is bottom right and the wear bar at the bottom, so this corner is free).
     Two fifths of a slot: the largest that still leaves the sprite readable; a one-pixel line on its two inner edges (single stroke); the glyph sits inside that line */
  .cell { --plan-mark-size: calc(var(--slot-size) * 2 / 5); }
  .plan-mark { position: absolute; top: var(--zero); right: var(--zero); width: var(--plan-mark-size); height: var(--plan-mark-size); padding: var(--zero); border: var(--zero); border-left: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line); background: var(--panel); color: var(--accent); display: flex; align-items: center; justify-content: center; }
  .plan-mark.bad { color: var(--color-error); }
  .plan-mark:hover { outline: var(--line-width) solid var(--accent); z-index: 1; }
  .plan-mark iconify-icon { --plan-glyph-size: calc(var(--plan-mark-size) - 2 * var(--line-width)); width: var(--plan-glyph-size); height: var(--plan-glyph-size); font-size: var(--plan-glyph-size); }
</style>
