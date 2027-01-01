<!-- A town of the Frontier demo: what is wrong with it (plain words), the player's standing, the jobs on its board and the jobs they carry, and its store (buy and sell at the price shown). Numbers come from game.ages.run.player (game/frontier/world/player.js); every action goes through the sim. -->
<script>
  import {onMount, onDestroy} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";

  let {game, townId, tab: firstTab = "board", onclose} = $props();
  let modal;
  let tick = $state(0);
  /** The last thing the town told the player ("Taken.", "Done."). */
  let said = $state("");
  /** The section shown: the board (jobs), the store, or the town's own facts. A phone screen is too short for all three at once. */
  let tab = $state(firstTab);
  const TABS = $derived([["board", "Jobs"], ["store", view?.stalls ? "Stalls" : "Store"], ["town", "Town"]]);
  /** Quantities on the old store's buttons (units; sims without stalls). Few, so a row fits one line on a phone (844 px wide); "All" sells the rest. */
  const BUY_STEPS = [1, 5], SELL_STEPS = [1];
  /** Milliseconds between refreshes of the panel (the sim moves under it). */
  const REFRESH_MS = 500;
  let timer;
  onMount(() => { modal.open(); timer = setInterval(() => tick++, REFRESH_MS); });
  onDestroy(() => clearInterval(timer));
  export const close = () => modal.close();

  const player = game.ages.run.player;
  const view = $derived((void tick, player.view(townId)));
  /** Command. Runs one action of the panel, shows its answer and refreshes. @param {Promise<string>} promise */
  async function act(promise) { said = await promise; tick++; }
  /** Pure function. A price for the panel. @example coin(1.5) // "1.50"; coin(12) // "12" */
  const coin = v => (Number.isInteger(v) ? String(v) : v.toFixed(2));
</script>

<Modal bind:this={modal} class="wide" title={view?.name ?? "Town"} cancel="Done" {onclose}>
  {#snippet start()}
    {#each TABS as [id, label]}<button class="theme-control" class:active={tab === id} aria-pressed={tab === id} type="button" use:squares={{min: 3}} onclick={() => { tab = id; }}>{label}{id === "board" && view?.mine.length ? ` (${view.mine.length})` : ""}</button>{/each}
  {/snippet}
  <div class="plain-body town-body">
    {#if view}
      <p><strong>{view.name}</strong>: you carry {view.coins} coin. <strong>{view.standing.level}</strong>{#if view.standing.next} ({view.standing.toNext} to {view.standing.next}){/if}</p>
      {#if said}<p><strong>{said}</strong></p>{/if}

      {#if tab === "town"}
        <p>{view.stage}, {view.pop} people.{#if view.standing.bonus > 0} Jobs pay you {Math.round(view.standing.bonus * 100)}% more.{/if}</p>
        {#if view.treasury != null}<p>The town treasury holds {Math.floor(view.treasury)} coin.</p>{/if}
        {#each view.diagnosis as line}<p class="note">{line}</p>{/each}
      {/if}

      {#if tab === "board"}
      {#each view.offers as job (job.id)}
        <div class="frontier-row">
          <span>{job.text}</span><span class="grow"></span>
          <span class="note">{job.reward} coin{job.kind === "deliver" ? " on top of the price" : ""}</span>
          <span class="joined-controls"><button class="theme-control" type="button" use:squares={{min: 2}} onclick={() => act(player.accept(townId, job.id))}>Take</button></span>
        </div>
        {#if job.hint}<p class="note">{job.hint}</p>{/if}
      {:else}
        <p class="note">Nothing is posted.</p>
      {/each}

      {#if view.works.length}
        <p><strong>Building here</strong></p>
        {#each view.works as w}<p class="note">{w.words} {w.builders} {w.builders === 1 ? "builder is" : "builders are"} on it.</p>{/each}
      {/if}

      {#if view.mine.length}
        <p><strong>Your jobs here</strong></p>
        {#each view.mine as job (job.id)}
          <div class="frontier-row">
            <span>{job.text}</span><span class="grow"></span>
            <span class="note">{job.progress}, {job.reward} coin</span>
            {#if job.dead}<span class="note error-text">{job.dead}</span>{/if}
            <span class="joined-controls">
              {#if job.kind !== "guard"}<button class="theme-control" type="button" use:squares={{min: 2}} disabled={!job.ready && !job.dead} onclick={() => act(player.handIn(job.id))}>Hand in</button>{/if}
              <button class="theme-control" type="button" use:squares={{min: 2}} onclick={() => act(player.drop(job.id))}>Give back</button>
            </span>
          </div>
        {/each}
      {/if}
      {/if}

      {#if tab === "store"}
      {#if view.stalls}<p class="note">There is no town store. People sell their goods themselves at their stalls in the market square, in market hours. Walk up to the seller, right click them and choose Buy: you pay them in coin and they hand you the goods. Nobody there, no sale.</p>{/if}
      {#each view.store as row (row.good)}
        <div class="frontier-row">
          <span>{row.good} <span class="note">{coin(row.price)}{row.ratio >= 1.5 ? " dear" : row.ratio <= 0.5 ? " cheap" : ""}</span></span><span class="grow"></span>
          {#if view.stalls}
          <span class="note">{row.stock} for sale{row.seller ? ": " + row.seller : ""}</span>
          {:else}
          <span class="note">{row.stock} left</span>
          <span class="joined-controls">
            {#each BUY_STEPS as n}<button class="theme-control" type="button" use:squares={{min: 2}} disabled={row.stock < n} title="Buy {n} {row.good}" onclick={() => act(player.buy(townId, row.good, n))}>+{n}</button>{/each}
            {#each SELL_STEPS as n}<button class="theme-control" type="button" use:squares={{min: 2}} disabled={row.have < n} title="Sell {n} {row.good}" onclick={() => act(player.sell(townId, row.good, n))}>-{n}</button>{/each}
            <button class="theme-control" type="button" use:squares={{min: 2}} disabled={row.have < 1} title="Sell all {row.have} {row.good} you carry" onclick={() => act(player.sell(townId, row.good, row.have))}>All {row.have}</button>
          </span>
          {/if}
        </div>
        {#if row.why}<p class="note price-why">{row.why}</p>{/if}
      {/each}
      {/if}
    {:else}
      <p class="note">The town is not ready yet.</p>
    {/if}
  </div>
</Modal>

<style>
  :global(:root body .modal[open]:has(.town-body)) { height: calc(var(--modal-viewport-height, 100vh) - 2 * var(--bar-clearance)); } /* as tall as the space allows on every tab: the tab buttons stay where they are */
  /* one line per good or job (the buttons beside the text), wrapping only when the text is long */
  .frontier-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-medium); }
</style>
