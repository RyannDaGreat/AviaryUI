<!-- The Buddy places in the Pack: design A's one Buddy slot, or design B's three team places, and the Buddy Box when one is in reach. A click
     puts the full ball on the cursor in, or takes the ball there out (buddies/runtime.js clickPlace, clickBox). -->
<script>
  import Slot from "./Slot.svelte";
  import {ITEM} from "../game/items.js";
  import {FULL_BALL} from "../game/buddies/rules.js";
  let {game, sheet, tick, onchange} = $props();
  /** Columns of the Buddy Box grid (it sits in the narrow Worn column). */
  const BOX_COLUMNS = 3;
  const roster = $derived((void tick, game.inventory.buddies));
  const mode = $derived((void tick, game.buddies.controls));
  const boxNear = $derived((void tick, game.stations().has("buddy_box")));
  const boxed = $derived((void tick, boxNear ? game.buddies.boxed() : []));
  /** Query. The stack a place shows: the full ball of the Buddy there, or nothing. */
  const ballOf = id => id ? {id: ITEM[FULL_BALL], n: 1, dur: id} : null;
  const click = place => { game.buddies.clickPlace(place); onchange(); };
  const clickBox = id => { game.buddies.clickBox(id); onchange(); };
</script>

{#if mode === "slot"}
  <span class="section-title">Buddy</span>
  <div class="slot-grid" style:grid-template-columns="repeat(1, var(--slot-size))">
    <Slot {sheet} stack={ballOf(roster.slot)} label="Buddy" onclick={() => click("slot")} oncontext={() => click("slot")} />
  </div>
{:else if mode === "team"}
  <span class="section-title">Team</span>
  <div class="slot-grid" style:grid-template-columns="repeat(1, var(--slot-size))">
    {#each roster.team as id, i}<Slot {sheet} stack={ballOf(id)} selected={i === roster.pick} label={`Team ${i + 1}`} onclick={() => click(i)} oncontext={() => click(i)} />{/each}
  </div>
{/if}
{#if boxNear}
  <span class="section-title">Buddy Box</span>
  <div class="slot-grid" style:grid-template-columns="repeat({BOX_COLUMNS}, var(--slot-size))">
    {#each boxed as id (id)}<Slot {sheet} stack={ballOf(id)} label="Buddy Box" onclick={() => clickBox(id)} oncontext={() => clickBox(id)} />{/each}
    <Slot {sheet} stack={null} label="Buddy Box: put a ball here" onclick={() => clickBox(null)} oncontext={() => clickBox(null)} />
  </div>
{/if}
