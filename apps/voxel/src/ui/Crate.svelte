<!-- A crate, chest or urn: its slots on top, your pack and hotbar below. Shift-click moves a stack across, Take all empties it. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Slot from "./Slot.svelte";
  import ItemIcon from "./ItemIcon.svelte";
  import CursorStack from "./CursorStack.svelte";
  import {HOTBAR_SLOTS, PACK_SLOTS} from "../game/inventory.js";
  import {blocks} from "../game/blocks.js";
  import {squares} from "../aviary/bar/squares.js";
  import {resolveShortcut, shortcutContext} from "../game/shortcuts.js";
  import {bindingLabel, chordOf} from "../game/input.js";
  import {shifted} from "./touchmods.svelte.js";
  import TouchMods from "./TouchMods.svelte";

  let {game, sheet, crate, onclose} = $props();
  let modal;
  let tick = $state(0);
  let mouse = $state({x: 0, y: 0});
  const inv = $derived(game.inventory);
  const name = $derived(crate.title ?? blocks[game.world.getBlock(crate.x, crate.y, crate.z)]?.name ?? "Crate");
  const full = $derived((void tick, crate.slots.every(s => !s)));

  const takeAllKey = $derived(bindingLabel(game.input.bindings.sprint));
  onMount(() => { modal.open(); shortcutContext.container = true; shortcutContext.takeAllCode = game.input.bindings.sprint; });
  export const close = () => modal.close();
  const refresh = () => { tick++; };
  const click = (kind, i, e) => { if (shifted(e)) game.quickMove(kind, i); else game.clickSlot(kind, i, false); refresh(); };
  const rclick = (kind, i) => { game.clickSlot(kind, i, true); refresh(); };
  /** Command. Moves every stack that fits from the crate into the pack. */
  function takeAll(e) {
    const dialog = e.currentTarget.closest("dialog");
    game.takeAllCrate();
    refresh();
    dialog.querySelector("footer button")?.focus();  // Take all turns off when the crate is empty: keep the keyboard focus inside the window
  }
  /** Command. The contextual key (R by default, the Sprint key; shortcuts.js) takes everything while this window is open. Shift+R stays the recipe lookup. */
  function onkey(e) {
    if (e.repeat || chordOf(e) !== "" || ["INPUT", "TEXTAREA"].includes(e.target.tagName) || e.code !== game.input.bindings.sprint) return;
    if (resolveShortcut("sprint", {container: true}) !== "takeAll") return;
    e.preventDefault(); game.takeAllCrate(); refresh();
  }
  /** Command. Closing drops the cursor stack back into the pack and forgets the open crate (so later quick-moves stay in the pack). */
  function finish() { shortcutContext.container = false; shortcutContext.takeAllCode = null; game.returnCursor(); game.openCrate = null; onclose(); }
  const cursor = $derived((void tick, game.cursor));
  const slotIndexes = Array.from({length: PACK_SLOTS}, (_, i) => HOTBAR_SLOTS + i);
  const hotbarIndexes = Array.from({length: HOTBAR_SLOTS}, (_, i) => i);
</script>

<svelte:window onmousemove={e => { mouse = {x: e.clientX, y: e.clientY}; }} onkeydown={onkey} />

<Modal bind:this={modal} title={name} class="fit crate" cancel="Close" onclose={finish}>
  <div class="crate-body">
    <span class="section-title">{name}</span>
    <div class="slot-grid" style:grid-template-columns="repeat(9, var(--slot-size))">
      {#each crate.slots as _, i}<Slot {sheet} stack={(void tick, crate.slots[i])} label={`${name} ${i + 1}`} onclick={e => click("crate", i, e)} oncontext={() => rclick("crate", i)} />{/each}
    </div>
    <TouchMods />
    <span class="note">{full ? "Empty. Shift-click an item in your pack to store it." : `Shift-click an item to take it. ${takeAllKey}: take all.`}</span>
    <span class="section-title">Pack</span>
    <div class="slot-grid" style:grid-template-columns="repeat(9, var(--slot-size))">
      {#each slotIndexes as i}<Slot {sheet} stack={(void tick, inv.slots[i])} label={`Pack ${i - HOTBAR_SLOTS + 1}`} onclick={e => click("pack", i, e)} oncontext={() => rclick("pack", i)} />{/each}
    </div>
    <span class="section-title">Hotbar</span>
    <div class="slot-grid" style:grid-template-columns="repeat(9, var(--slot-size))">
      {#each hotbarIndexes as i}<Slot {sheet} stack={(void tick, inv.slots[i])} selected={i === inv.selected} label={`Hotbar ${i + 1}`} onclick={e => click("pack", i, e)} oncontext={() => rclick("pack", i)} />{/each}
    </div>
  </div>
  {#snippet actions()}
    <button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={full} title={`Take all (${takeAllKey})`} onclick={takeAll}>Take all</button>
  {/snippet}
</Modal>

{#if cursor}<CursorStack {sheet} stack={cursor} x={mouse.x} y={mouse.y} />{/if}
