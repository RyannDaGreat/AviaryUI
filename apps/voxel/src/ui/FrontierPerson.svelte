<!-- The menu of a resident of the Frontier demo (right click, or the use button on touch): their name and what they do right now, and the ways to know them:
     Story (their life), What are they doing (the click card), Follow (the camera stays with them), See through their eyes, Family (the family part of their story), Talk (their line).
     Reads game.ages.run.story (game/frontier/world/storydesk.js); Follow and eyes are game/frontier/world/follow.js. -->
<script>
  import {onMount, onDestroy} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {copperWords} from "../game/frontier/world/tabdesk.js";

  /** `onstory(id)` opens the story window on a person; `data` is the game event {id, mob}; `onclose` runs when the menu closes. */
  let {game, data, onclose, onstory, onbuy, onsell} = $props();
  let modal, tick = $state(0), timer, after = null;
  /** Milliseconds between refreshes of what they do. */
  const REFRESH_MS = 500;
  onMount(() => { modal.open(); timer = setInterval(() => tick++, REFRESH_MS); });
  onDestroy(() => clearInterval(timer));
  export const close = () => modal.close();

  const rt = game.ages.run, desk = rt.story;
  const view = $derived((void tick, desk.personView(data.id)));
  /** What the person sells (stallsale.js offer), or null: at a stall, at their door or at work, wherever they have goods listed and are awake, so the menu offers Buy. */
  const stall = $derived((void tick, rt.stalls.offer(data.id)));
  /** What the villager wants of the player's goods (stallsell.js), or null: a villager whose household wants food and who the player has goods for is offered Sell. */
  const wanted = $derived((void tick, rt.sells.view(data.id)?.offers.length ? true : null));
  /** What the player owes this villager (the tab, asked of the sim), in words, or "". */
  let owedLine = $state("");
  $effect(() => {
    void tick;
    if (!rt.stalls.lends) return;
    let live = true;
    rt.stalls.owedTo(data.id).then(owed => { if (live) owedLine = owed > 0 ? `You owe them ${copperWords(owed)}.` : ""; });
    return () => { live = false; };
  });
  /** Command. Closes the menu, and only then runs the entry (an entry that opens a window must not be closed with the menu). @param {() => void} act */
  function pick(act) { after = act; modal.close(); }
  /** Command. The menu closed (any way): the app closes it, then the chosen entry runs. */
  function closed(event) { onclose(event); const act = after; after = null; act?.(); }
  const ENTRIES = [
    ["story", "mdi:book-open-variant", "Story", () => onstory(data.id)],
    ["doing", "mdi:format-list-bulleted", "What are they doing", () => { desk.selected = data.id; }],
    ["follow", "mdi:walk", "Follow", () => desk.follow.start(data.id, "orbit")],
    ["eyes", "mdi:eye", "See through their eyes", () => desk.follow.start(data.id, "eye")],
    ["family", "mdi:account-group", "Family", () => onstory(data.id)],
    ["talk", "mdi:chat", "Talk", () => rt.speakTo(data.mob)],
  ];
</script>

<Modal bind:this={modal} title={view?.name ?? "Resident"} cancel="Close" onclose={closed}>
  <div class="person-top plain-body">
    {#if view}
      <p><strong>{view.who}</strong></p>
      <p>Now: {view.now}{#if view.going}, heading to {view.going}{/if}.{#if view.why}{" "}<span class="note">{view.why}.</span>{/if}</p>
      {#if owedLine}<p class="note">{owedLine}</p>{/if}
    {:else}<p class="note">They are not in a town any more.</p>{/if}
  </div>
  <div class="person-buttons">
    {#if wanted}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => pick(() => onsell(data.id))}><iconify-icon icon="mdi:cash"></iconify-icon>Sell goods</button>{/if}
    {#if stall}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => pick(() => onbuy(data.id))}><iconify-icon icon="mdi:cart"></iconify-icon>Buy {stall.good}</button>{/if}
    {#each ENTRIES as [id, icon, label, act]}
      <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!view && id !== "story" && id !== "family"} onclick={() => pick(act)}><iconify-icon {icon}></iconify-icon>{label}</button>
    {/each}
  </div>
</Modal>

<style>
  :global(.modal .body:has(.person-top)) { overflow-y: auto; }  /* a short window scrolls the menu instead of cutting the buttons off */
  .note { color: var(--muted); font-size: var(--font-size-small); }
  .person-buttons { display: flex; flex-wrap: wrap; gap: var(--space-medium); margin-top: var(--space-large); }
  .person-buttons button { display: inline-flex; align-items: center; gap: var(--space-medium); }
</style>
