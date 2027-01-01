<!-- The pack dialog: worn, pack and hotbar slots on the left, the crafting list on the right (what you can make now, or everything), creative item list, the Field Guide. -->
<script>
  import {onMount, untrack} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Slot from "./Slot.svelte";
  import TrashSlot from "./TrashSlot.svelte";
  import ItemIcon from "./ItemIcon.svelte";
  import CursorStack from "./CursorStack.svelte";
  import FieldGuide from "./FieldGuide.svelte";
  import {nav} from "./guidenav.svelte.js";
  import SpawnTab from "./SpawnTab.svelte";
  import BuddyDex from "./BuddyDex.svelte";
  import SpellMenu from "./SpellMenu.svelte";
  import BuddyPlaces from "./BuddyPlaces.svelte";
  import {items, ITEM, recipes} from "../game/items.js";
  import {HOTBAR_SLOTS, PACK_SLOTS, ARMOR_SLOTS} from "../game/inventory.js";
  import {wornLines} from "../game/armor/catalog.js";
  import {craftRows, ingredientNeeds} from "../game/craftlist.js";
  import {stationLabel} from "../game/describe.js";
  import {reachable, chipOf, itemName} from "../game/craftplanrun.js";
  import {planView, openPlan} from "./planview.svelte.js";
  import {itemtip, openLookup} from "./itemtip.svelte.js";
  import {squares} from "../aviary/bar/squares.js";
  import {chordOf} from "../game/input.js";
  import {longpress, wasLongPress} from "./longpress.js";
  import {shifted} from "./touchmods.svelte.js";
  import TouchMods from "./TouchMods.svelte";
  import {copperWords} from "../game/frontier/world/tabdesk.js";

  let {game, sheet, onclose, startTab = "pack"} = $props();
  let modal;
  let tab = $state("pack");
  let tick = $state(0);
  let query = $state("");
  let showAll = $state(false);
  // $state.raw, not $state: a plain $state wraps the recipe object in a proxy, and the proxy is never === the raw recipe in `rows` (the old Craft tab never selected a row because of that)
  let picked = $state.raw(null);   // the recipe last clicked
  let hovered = $state.raw(null);  // the recipe under the pointer
  let mouse = $state({x: 0, y: 0});
  const inv = $derived(game.inventory);
  const creative = $derived(game.player.mode === "creative");
  /** Names of the worn slots, for the slot labels. */
  const SLOT_NAMES = {head: "Head", chest: "Chest", legs: "Legs", feet: "Feet"};
  const worn = $derived((void tick, inv.worn));

  onMount(() => { tab = startTab; modal.open(); document.activeElement?.blur(); });  // the dialog focuses the search field; blur it so E still closes the pack
  export const close = () => modal.close();
  $effect(() => { if (nav.pending) tab = "guide"; });  // the U key asked for a guide entry (guidenav.svelte.js): show the Field Guide page
  const refresh = () => { tick++; };
  /** On a screen too narrow for the inventory and the crafting list side by side (voxel.css, the media query on .pack), which of the two shows. */
  let narrow = $state("items");
  $effect(() => { void planView.version; untrack(refresh); });  // the plan window crafted something: look at the pack again
  const click = (kind, i, e) => { if (shifted(e)) game.quickMove(kind, i); else game.clickSlot(kind, i, false); refresh(); };
  const rclick = (kind, i) => { game.clickSlot(kind, i, true); refresh(); };

  /** What the player owes villagers on a tab (the Frontier demo's stall desk; none elsewhere): [{id, name, centi}]. */
  let debts = $state([]);
  $effect(() => {
    void tick;
    const stalls = game.ages?.run?.stalls;
    if (!stalls?.lends) { debts = []; return; }
    let live = true;
    stalls.debts().then(rows => { if (live) debts = rows; });
    return () => { live = false; };
  });
  const stations = $derived((void tick, game.stations()));
  const needle = $derived(query.trim().toLowerCase());
  const reach = $derived((void tick, reachable(game)));  // what the pack reaches through chains of crafts (game/craftplan.js)
  const rows = $derived((void tick, craftRows(recipes, inv, game.stations(), {showAll, needle, reach})));
  const focus = $derived.by(() => rows.find(x => x.r === (hovered ?? picked))?.r ?? rows[0]?.r ?? null);
  const focusRow = $derived(focus ? rows.find(x => x.r === focus) : null);
  const needs = $derived(focus ? (void tick, ingredientNeeds(focus, inv)) : []);
  const creativeRows = $derived(items.slice(1).filter(it => !it.replacedBy && (!needle || it.name.toLowerCase().includes(needle)))); // replacedBy: an old item that loads as another

  /** Command. Crafts a recipe: one click makes one batch, shift-click makes as many as the pack allows. */
  function craft(r, all) { picked = r; game.craft(r, all); refresh(); }
  /** Organising buttons of the pack: [mode, label, key code, key letter, what it does]. The keys work while the Pack tab is up and no text field has the focus. */
  const ORGANIZE = [["sort", "Sort", "KeyS", "S", "Merge partial stacks and list the pack by name"], ["group", "Group", "KeyG", "G", "Merge partial stacks and group the pack by type, a type to a row"],
    ["merge", "Merge", "KeyM", "M", "Top up partial stacks, hotbar included, and move nothing else"]];
  /** Command. Merges, sorts or groups the pack. */
  function arrange(mode) { game.arrangePack(mode); refresh(); }
  /** The slot under the pointer ({kind, index} from its data attributes), for the Delete key. */
  let overSlot = null;
  const hoverSlot = e => { const el = e.target.closest?.("[data-kind]"); overSlot = el ? {kind: el.dataset.kind, index: Number(el.dataset.index)} : null; };
  /** Command. The trash slot: a click with a stack on the cursor deletes it, a click with an empty cursor puts the last deleted stack back in the pack. */
  function trashClick() { if (!game.trashCursor()) game.untrash(); refresh(); }
  /** Command. Keys while the pack is up and no text field has the focus. S, G and M (no modifier) organise the pack (Pack tab). Delete or Backspace (no modifier) deletes the stack under the pointer. Ctrl+Z (Cmd+Z) puts the last deleted stack back (Ctrl+Shift+Z is not undo, so it does nothing). */
  function onkey(e) {
    if (e.repeat || ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
    const chord = chordOf(e);
    if (e.code === "KeyZ" && (chord === "Ctrl" || chord === "Meta")) { e.preventDefault(); game.untrash(); refresh(); return; }
    if (chord !== "") return;
    if ((e.code === "Delete" || e.code === "Backspace") && overSlot) { e.preventDefault(); if (game.trashSlot(overSlot.kind, overSlot.index)) refresh(); return; }
    if (tab !== "pack") return;
    const row = ORGANIZE.find(([, , code]) => code === e.code);
    if (!row) return;
    e.preventDefault(); arrange(row[0]);
  }
  function takeCreative(id) { game.takeCreative(id); refresh(); }
  function finish() { game.returnCursor(); onclose(); }
  const cursor = $derived((void tick, game.cursor));
  const slotIndexes = Array.from({length: PACK_SLOTS}, (_, i) => HOTBAR_SLOTS + i);
  const craftingStations = new Set(recipes.map(r => r.station));  // a cot or a shop board is a station block too, but nothing is crafted there
  const nearStations = $derived([...stations].filter(s => craftingStations.has(s)).map(stationLabel));
  const stationText = $derived(nearStations.length ? `at: ${nearStations.join(", ")}` : "by hand only");
</script>

<svelte:window onmousemove={e => { mouse = {x: e.clientX, y: e.clientY}; }} onpointerover={hoverSlot} onkeydown={onkey} />

<Modal bind:this={modal} title="Pack and crafting" class="wide pack-window" cancel="Close" onclose={finish}>
  <div class="tabs theme-toolbar framed" role="tablist" aria-label="Pack sections">
    <button class="theme-control theme-tab sq-3" class:active={tab === "pack"} role="tab" aria-selected={tab === "pack"} type="button" onclick={() => tab = "pack"}>Pack</button>
    <button class="theme-control theme-tab" use:squares={{min: 3}} class:active={tab === "guide"} role="tab" aria-selected={tab === "guide"} type="button" onclick={() => tab = "guide"}>Field Guide</button>
    {#if game.buddies}<button class="theme-control theme-tab" use:squares={{min: 3}} class:active={tab === "dex"} role="tab" aria-selected={tab === "dex"} type="button" onclick={() => tab = "dex"}>Buddy Dex</button>{/if}
    {#if game.magic.knownIds().length}<button class="theme-control theme-tab" use:squares={{min: 3}} class:active={tab === "spells"} role="tab" aria-selected={tab === "spells"} type="button" onclick={() => tab = "spells"}>Spells</button>{/if}
    {#if creative}<button class="theme-control theme-tab sq-3" class:active={tab === "creative"} role="tab" aria-selected={tab === "creative"} type="button" onclick={() => tab = "creative"}>Creative</button>{/if}
    {#if creative}<button class="theme-control theme-tab" use:squares={{min: 3}} class:active={tab === "spawn"} role="tab" aria-selected={tab === "spawn"} type="button" onclick={() => tab = "spawn"}>Spawn</button>{/if}
    <div class="bar-fill"></div>
  </div>

  <div class="pack-body">
  {#if tab === "pack"}
    <div class="narrow-switch joined-controls" role="group" aria-label="Pack view"><button class="theme-control" class:active={narrow === "items"} aria-pressed={narrow === "items"} type="button" use:squares={{min: 3}} onclick={() => narrow = "items"}>Items</button><button class="theme-control" class:active={narrow === "craft"} aria-pressed={narrow === "craft"} type="button" use:squares={{min: 3}} onclick={() => narrow = "craft"}>Craft</button></div>
    <div class="pack" data-narrow={narrow}>
      <div class="pack-col worn">
        <span class="section-title">Worn</span>
        <div class="slot-grid" style:grid-template-columns="repeat(1, var(--slot-size))">
          {#each ARMOR_SLOTS as slot}
            <Slot {sheet} data-kind={slot} data-index="0" stack={(void tick, inv.armor[slot])} label={SLOT_NAMES[slot]} onclick={e => click(slot, 0, e)} oncontext={() => rclick(slot, 0)} />
          {/each}
        </div>
        <span class="note worn-points" title={wornLines(worn).join(" ")} aria-label={wornLines(worn).join(" ")}><iconify-icon icon="mdi:shield-half-full"></iconify-icon>{worn.points}</span>
        <span class="section-title">Trash</span>
        <div class="slot-grid" style:grid-template-columns="repeat(1, var(--slot-size))"><TrashSlot {sheet} last={(void tick, game.trash.last)} onclick={trashClick} /></div>
        {#if game.buddies}<BuddyPlaces {game} {sheet} {tick} onchange={refresh} />{/if}
      </div>
      <div class="pack-col">
        <div class="pack-head"><span class="section-title">Pack</span>
          <div class="joined-controls" role="group" aria-label="Organise the pack">
            {#each ORGANIZE as [mode, label, , key, hint]}<button class="theme-control" type="button" use:squares={{min: 2}} title={`${hint} (${key})`} onclick={() => arrange(mode)}>{label}</button>{/each}
          </div>
        </div>
        {#each debts as d (d.id)}<p class="note">You owe {d.name} {copperWords(d.centi)}.</p>{/each}
        <div class="slot-grid" style:grid-template-columns="repeat(9, var(--slot-size))">
          {#each slotIndexes as i}<Slot {sheet} data-kind="pack" data-index={i} stack={(void tick, inv.slots[i])} label={`Pack ${i - HOTBAR_SLOTS + 1}`} onclick={e => click("pack", i, e)} oncontext={() => rclick("pack", i)} />{/each}
        </div>
        <span class="section-title">Hotbar</span>
        <div class="slot-grid" style:grid-template-columns="repeat(9, var(--slot-size))">
          {#each Array.from({length: HOTBAR_SLOTS}, (_, i) => i) as i}<Slot {sheet} data-kind="pack" data-index={i} stack={(void tick, inv.slots[i])} selected={i === inv.selected} label={`Hotbar ${i + 1}`} onclick={e => click("pack", i, e)} oncontext={() => rclick("pack", i)} />{/each}
        </div>
        <TouchMods />
        <p class="note">Point at any item: R shows how it is made, U shows what it is used in. Shift-click moves a stack. S sorts the pack by name, G groups it by type, M merges partial stacks.</p>
      </div>

      <div class="pack-col make-now">
        <span class="section-title">Craft {stationText}</span>
        <div class="search-row">
          <input placeholder="Search all recipes" aria-label="Search recipes" bind:value={query} />
          <button class="theme-control sq-4" class:active={showAll} aria-pressed={showAll} type="button" onclick={() => showAll = !showAll}>Show all</button>
        </div>
        <div class="craft">
          <div class="craft-list" role="group" aria-label="Recipes" onpointerleave={() => hovered = null}>
            {#each rows as x (x.r)}
              <button class="recipe-row" class:locked={!x.can && !x.chain} class:chain={!!x.chain} class:selected={x.r === focus} type="button" use:itemtip={ITEM[x.r.out]}
                onpointerenter={() => hovered = x.r} onfocus={() => hovered = x.r}
                use:longpress={() => openLookup(ITEM[x.r.out], "make")} onclick={e => { if (x.can) craft(x.r, shifted(e)); else picked = x.r; }} oncontextmenu={e => { e.preventDefault(); if (!wasLongPress(e.currentTarget)) openLookup(ITEM[x.r.out], "make"); }}>
                <ItemIcon {sheet} id={ITEM[x.r.out]} /><span class="name">{x.label}</span>
                {#if x.chain}
                  {@const chip = chipOf(x.chain.best)}
                  <span class="chips"><span class="chip plan" class:bad={chip.bad}><iconify-icon icon="mdi:file-tree"></iconify-icon>{chip.text}</span></span>
                {:else if !x.can}
                  <span class="chips">{#each x.missing as m}<span class="chip">{m.name} {Math.min(m.have, 999)}/{m.n}</span>{/each}</span>
                {:else if x.r.n > 1}<span class="note">x{x.r.n}</span>{/if}
              </button>
            {:else}<p class="note empty">{needle ? "No recipe matches." : "Nothing yet. Gather logs and stone, or tap Show all."}</p>{/each}
          </div>
          <div class="recipe-detail" aria-live="polite">
            {#if focus}
              <div class="ingredient"><ItemIcon {sheet} id={ITEM[focus.out]} /><strong>{items[ITEM[focus.out]].name}</strong><span class="need">{focus.n > 1 ? `makes ${focus.n}` : ""}</span></div>
              <span class="section-title" class:missing-text={focusRow && !focusRow.stationOk}>{focus.station === "hand" ? "By hand" : `At the ${stationLabel(focus.station)}${focusRow?.stationOk ? "" : " (not near)"}`}</span>
              {#each needs as d}
                <div class="ingredient" class:missing={d.have < d.n}><ItemIcon {sheet} id={d.icon} /><span class="name">{d.name}</span><span class="need">{Math.min(d.have, 999)} / {d.n}</span></div>
              {/each}
              {#if focusRow?.chain}
                <span class="note">{chipOf(focusRow.chain.best).short}: {focusRow.chain.best.steps.map(step => itemName(step.out)).join(", then ")}.</span>
                <div class="joined-controls">
                  <button class="theme-control primary" type="button" use:squares={{min: 3}} onclick={() => openPlan(focus.out)}>Plan</button>
                </div>
                <span class="note">The plan lists every step. Nothing is used until you confirm.</span>
              {:else}
                <div class="joined-controls">
                  <button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={!focusRow?.can} onclick={() => craft(focus, false)}>Craft</button>
                  <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!focusRow?.can} onclick={() => craft(focus, true)}>Craft all</button>
                </div>
                <span class="note">Click to craft, shift-click for all. Right-click for the recipe.</span>
              {/if}
            {:else}<p class="note">Pick a recipe to see what it needs.</p>{/if}
          </div>
        </div>
      </div>
    </div>
  {:else if tab === "guide"}
    <FieldGuide {game} {sheet} onclose={() => modal.close()} />
  {:else if tab === "dex"}
    <BuddyDex {game} {tick} />
  {:else if tab === "spells"}
    <SpellMenu {game} />
  {:else if tab === "spawn"}
    <SpawnTab {game} {sheet} ontake={takeCreative} />
  {:else}
    <div class="creative-bar">
      <div class="search-row"><input placeholder="Find an item" aria-label="Find an item" bind:value={query} /></div>
      <div class="slot-grid"><TrashSlot {sheet} last={(void tick, game.trash.last)} onclick={trashClick} /></div>
    </div>
    <div class="slot-grid creative-grid" style:grid-template-columns="repeat(var(--creative-columns), var(--slot-size))">
      {#each creativeRows as it (it.id)}<Slot {sheet} stack={{id: it.id, n: 1}} label="Item" onclick={() => takeCreative(it.id)} />{/each}
    </div>
    <p>Click an item to pick up a full stack, then click a slot to put it there. Click the garbage can to delete the stack you carry; click it again or press Ctrl+Z to get it back.</p>
  {/if}
  </div>
</Modal>

{#if cursor}<CursorStack {sheet} stack={cursor} x={mouse.x} y={mouse.y} />{/if}

<style>
  /* a row that the pack reaches through a chain of crafts (it is not locked): a tree mark and its step count, or the station it lacks */
  .chip.plan { display: inline-flex; align-items: center; gap: var(--space-small); color: var(--muted); }
  .chip.plan.bad { color: var(--color-error); }
</style>
