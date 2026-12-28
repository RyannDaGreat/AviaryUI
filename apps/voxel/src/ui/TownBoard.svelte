<!-- The Town Board of a settlement: what the town thinks of you (standing and what it gives), the treasury and tax, notices, the jobs on the board (fetch, parcel, bounty) and the jobs you carry. Numbers come from game.shops.civic (shops/civic.js). -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";

  let {game, boardId, onclose} = $props();
  let modal;
  let tick = $state(0);
  /** The last thing the board told the player ("Taken.", "Done."). */
  let said = $state("");
  onMount(() => modal.open());
  export const close = () => modal.close();

  const civic = game.shops.civic;
  const view = $derived((void tick, civic.view(boardId)));
  /** Command. Runs one action of the board and refreshes the panel. @param {Function} action - returns the line to show */
  function act(action) { said = action(); tick++; }
  /** Gift sizes (coins) offered on the board. */
  const GIFTS = [1, 5, 20];
</script>

<Modal bind:this={modal} title={view?.name ?? "Town Board"} cancel="Done" {onclose}>
  <div class="plain-body">
    {#if view}
      <p><strong>{view.level}</strong> ({view.points} points{#if view.next}, {view.toNext} more for {view.next}{/if}).</p>
      <p class="note">{view.perk}</p>
      <p>The treasury holds {view.treasury} coins. You have {view.coins}.</p>
      <div class="trade-row">
        <span class="note">Give to the treasury</span><span class="grow"></span>
        <span class="joined-controls">{#each GIFTS as n}<button class="theme-control" type="button" use:squares={{min: 2}} disabled={view.coins < n} onclick={() => act(() => civic.donate(boardId, n))}>{n}</button>{/each}</span>
      </div>
      {#each view.notices as line}<p class="note">{line}</p>{/each}
      {#if said}<p><strong>{said}</strong></p>{/if}

      <p><strong>On the board</strong></p>
      {#each view.jobs as job (job.id)}
        <div class="trade-row">
          <span>{job.text}</span><span class="grow"></span>
          <span class="note">{job.reward} coins</span>
          {#if job.problem}<span class="note error-text">{job.problem}</span>{/if}
          <span class="joined-controls"><button class="theme-control" type="button" use:squares={{min: 2}} disabled={job.state === "taken" || !!job.problem} onclick={() => act(() => civic.accept(boardId, job.id))}>{job.state === "taken" ? "Taken" : "Take"}</button></span>
        </div>
      {:else}
        <p class="note">Nothing is posted.</p>
      {/each}

      {#if view.mine.length}
        <p><strong>Your jobs</strong></p>
        {#each view.mine as job (job.id)}
          <div class="trade-row">
            <span>{job.text}</span><span class="grow"></span>
            <span class="note">{job.progress}, {job.reward} coins</span>
            {#if job.problem}<span class="note error-text">{job.problem}</span>{/if}
            <span class="joined-controls">
              <button class="theme-control" type="button" use:squares={{min: 2}} disabled={!job.ready} onclick={() => act(() => civic.handIn(boardId, job.id))}>Hand in</button>
              <button class="theme-control" type="button" use:squares={{min: 2}} onclick={() => act(() => civic.drop(job.id))}>Give back</button>
            </span>
          </div>
        {/each}
      {/if}
    {:else}
      <p class="note">The board is blank.</p>
    {/if}
  </div>
</Modal>
