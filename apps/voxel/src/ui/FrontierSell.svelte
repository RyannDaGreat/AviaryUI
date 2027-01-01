<!-- Selling to a villager of the Frontier demo (right click on a villager whose household wants food, then Sell): what they want, the goods you carry that feed them, how many and the price you ask in copper.
     The villager answers in their own words (game/frontier/world/stallsell.js, v9 shopsync.js appraise): nothing moves on a no. You must stand next to them. -->
<script>
  import {onMount, onDestroy} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {coinWords, breakdown, valueOf} from "../game/frontier/world/stallsale.js";
  import {centiOf} from "../game/frontier/world/tabdesk.js";

  /** `data` is the game event {id}: the villager's person id; `onclose` runs when the window closes. */
  let {game, data, onclose} = $props();
  let modal, timer, tick = $state(0), qty = $state(1), ask = $state(1), choice = $state(0), said = $state("");
  /** Milliseconds between refreshes (the villager may walk away). */
  const REFRESH_MS = 500;
  onMount(() => { modal.open(); timer = setInterval(() => tick++, REFRESH_MS); });
  onDestroy(() => clearInterval(timer));
  export const close = () => modal.close();

  const desk = game.ages.run.sells;
  const view = $derived((void tick, desk.view(data.id)));
  const offer = $derived(view?.offers[Math.min(choice, (view?.offers.length ?? 1) - 1)] ?? null);
  /** Command. Offers the chosen goods at the asking price and shows the villager's answer. */
  async function sell() { said = await desk.sell(data.id, offer.good, qty, ask); tick++; }
</script>

<Modal bind:this={modal} title={view?.name ?? "Villager"} cancel="Done" {onclose}>
  <div class="plain-body">
    {#if !view}
      <p class="note">Nobody here wants to buy now.</p>
    {:else if !view.offers.length}
      <p><strong>{view.name}</strong> wants about {view.meals.toFixed(1)} meals of food{#each Object.entries(view.others) as [good, units]}, {units} {good}{/each}. You carry nothing they want.</p>
    {:else}
      <p><strong>{view.name}</strong> wants about {view.meals.toFixed(1)} meals of food{#each Object.entries(view.others) as [good, units]}, {units} {good}{/each}. You carry {coinWords(breakdown(valueOf(view.purse)))}.</p>
      {#if !view.here}
        <p><strong>Stand next to {view.name} to sell.</strong></p>
      {:else}
        <div class="sell-row">
          {#each view.offers as o, i}
            <button class="theme-control" type="button" use:squares={{min: 3}} disabled={i === choice} onclick={() => (choice = i)}>{o.good} ({o.have})</button>
          {/each}
        </div>
        <div class="sell-row">
          <span class="joined-controls">
            <button class="theme-control" type="button" use:squares={{min: 2}} disabled={qty <= 1} onclick={() => qty--}>-</button>
            <span class="sell-qty">{qty}</span>
            <button class="theme-control" type="button" use:squares={{min: 2}} disabled={qty >= offer.have} onclick={() => qty++}>+</button>
          </span>
          <label>for <input class="theme-control sell-ask" type="number" min="0" step={view.tabs ? 0.01 : 1} bind:value={ask} /> copper</label>
          <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!offer || centiOf(ask) === null || (!view.tabs && !Number.isInteger(ask))} onclick={sell}>Sell {qty} {offer?.good}</button>
        </div>
        {#if view.tabs}
          <p class="note">The smallest coin is 1 copper. When you ask less than a copper (0.3 for a stone), they pay nothing now: it is written on their tab. Once the tab reaches a whole copper they pay that in coin and the rest stays on the tab.</p>
        {:else}
          <p class="note">You ask {coinWords(breakdown(Number.isInteger(ask) ? ask : 0))} in all. The smallest coin is 1 copper, so something worth less than a copper is sold in a lot: several units for a copper (the villager's answer says how many).</p>
        {/if}
        {#if view.tab}<p class="note">{view.tab}</p>{/if}
      {/if}
      {#if said}<p><strong>{said}</strong></p>{/if}
    {/if}
  </div>
</Modal>

<style>
  .note { color: var(--muted); font-size: var(--font-size-small); }
  .sell-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-medium); }
  .sell-qty { min-width: var(--space-large); text-align: center; }
  .sell-ask { width: calc(var(--space-large) * 4); }
</style>
