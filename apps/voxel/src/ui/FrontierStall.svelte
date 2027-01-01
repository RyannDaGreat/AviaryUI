<!-- Buying at a stall of the Frontier demo (right click on the seller, then Buy): the seller's stock and ask, your coins, what the sale would cost, the coins you would hand over and the change you get.
     The sale is between you and the seller: they must be at the stall and within reach (game/frontier/world/stallsale.js). The coins you hand over are the fewest that pay exactly, else one bigger coin with change (invented, not approved by the owner). -->
<script>
  import {onMount, onDestroy} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {coinWords, breakdown, valueOf} from "../game/frontier/world/stallsale.js";
  import {copperWords, tabNote} from "../game/frontier/world/tabdesk.js";

  /** `data` is the game event {id}: the seller's person id; `onclose` runs when the window closes. */
  let {game, data, onclose} = $props();
  let modal, timer, tick = $state(0), qty = $state(1), said = $state(""), tabPlan = $state(null), owed = $state(0), repay = $state(0), debtLine = $state("");
  /** Milliseconds between refreshes (the seller may walk away). */
  const REFRESH_MS = 500;
  const desk = game.ages.run.stalls;
  onMount(() => { modal.open(); desk.openDoor(data.id); timer = setInterval(() => tick++, REFRESH_MS); }); // a seller away from a stall lists their goods where they stand
  onDestroy(() => { clearInterval(timer); desk.closeDoor(data.id); });
  export const close = () => modal.close();

  const view = $derived((void tick, desk.view(data.id)));
  const keeper = $derived((void tick, desk.keeperOf(data.id)));
  const quote = $derived(keeper ? desk.quote(keeper, qty) : null);
  /** The seller's answer to buying on a tab (what you hand over now, what you would owe), and what you owe him already: asked of the sim, so they arrive a moment after the click on + or -. */
  $effect(() => {
    const k = keeper, n = qty; void tick;
    if (!desk.lends) { tabPlan = null; owed = 0; repay = 0; debtLine = ""; return; }
    let live = true;
    desk.owedTo(data.id).then(v => { if (live) owed = v; });
    desk.repayable(data.id).then(v => { if (live) repay = v; });
    desk.debtWords(data.id).then(v => { if (live) debtLine = v; });
    if (k) desk.tabQuote(k, n).then(p => { if (live) tabPlan = p; }); else tabPlan = null;
    return () => { live = false; };
  });
  const plan = $derived(desk.lends ? tabPlan : quote);
  /** After a purchase the note under the buttons is about the NEXT one of the same size: it says so. */
  const again = $derived(said ? "Buying again: " : "");
  /** Command. Buys the chosen quantity from the seller and shows the answer. */
  /** Command. Hands over the coppers of the debt the seller can be paid in now (all of them) and shows the answer. */
  async function payDebt() { said = await desk.payTab(data.id, repay); tick++; }
  async function buy() { said = await (desk.lends ? desk.buyKeeperOnTab(data.id, qty) : desk.buyKeeperLater(data.id, qty)); tick++; }
</script>

<Modal bind:this={modal} title={view?.name ?? "Stall"} cancel="Done" {onclose}>
  <div class="plain-body">
    {#if !view}
      <p class="note">{desk.doorSale(data.id) ? "Asking for the price..." : "Nobody sells here now."}</p>
    {:else}
      <p><strong>{view.name}</strong> sells {view.good} {#if view.door}where they are{:else}at the stall{/if}: {view.stock} {view.door ? "in their pack" : "on the stall"}, {view.price}.</p>
      <p>You carry {coinWords(breakdown(valueOf(view.purse)))}.</p>
      {#if debtLine}<p class="note">{debtLine}</p>{/if}
      {#if !view.here}
        <p><strong>Stand within {view.reach} blocks of {view.name}, in view of them, to buy.</strong> The counter does not block the view; a wall does.</p>
      {:else}
        <div class="stall-row">
          <span class="joined-controls">
            <button class="theme-control" type="button" use:squares={{min: 2}} disabled={qty <= 1} onclick={() => qty--}>-</button>
            <span class="stall-qty">{qty}</span>
            <button class="theme-control" type="button" use:squares={{min: 2}} disabled={qty >= view.stock} onclick={() => qty++}>+</button>
          </span>
          {#if view.lot > 1 && !desk.lends}<button class="theme-control" type="button" use:squares={{min: 3}} disabled={view.stock < view.lot} onclick={() => (qty = view.lot)}>A lot ({view.lot})</button>{/if}
          <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!!plan?.why} onclick={buy}>Buy {qty} {view.good}</button>
        </div>
        {#if plan?.why}<p class="note">{plan.why}</p>
        {:else if plan?.tab}<p class="note">{again}{tabNote(view.name, plan.tab, plan.price ? coinWords(plan.pay) : "no coin", valueOf(plan.change) ? coinWords(plan.change) : "")}</p>
        {:else if plan}{#if plan.refused}<p class="note">{plan.refused}</p>{/if}<p class="note">{again}It costs {coinWords(breakdown(plan.price))}. You hand over {coinWords(plan.pay)}{#if valueOf(plan.change)} and get {coinWords(plan.change)} back{/if}.</p>{/if}
        {#if repay > 0}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={payDebt}>Pay {repay} copper of it</button>{/if}
      {/if}
      {#if said}<p><strong>{said}</strong></p>{/if}
    {/if}
  </div>
</Modal>

<style>
  .note { color: var(--muted); font-size: var(--font-size-small); }
  .stall-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-medium); }
  .stall-qty { min-width: var(--space-large); text-align: center; }
</style>
