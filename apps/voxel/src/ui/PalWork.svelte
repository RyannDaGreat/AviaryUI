<!-- The job menu of a Buddy that is out (right click it with an empty hand): follow, stay, haul, guard, farm, fetch. A job that needs a spot
     (haul, guard, farm) works where the Buddy stands now; haul and farm carry to the nearest crate, or the one picked with "Choose crate". -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {JOBS, jobOf} from "../game/buddies/work.js";
  import {orderJob, startAim} from "../game/buddies/workorders.js";

  let {game, mob, onclose} = $props();
  let modal, status = $state("");
  onMount(() => modal.open());
  export const close = () => modal.close();
  const rec = $derived(mob.buddy);
  /** The menu's hint: where a job works, and how to make it wait quickly. */
  const HINT = "Haul, Guard and Farm work where your Buddy stands now. Sneak and right click on it makes it wait.";
  /** Pure function. A cell as "x y z". @example cellText([1, 64, -2]) // "1 64 -2" */
  const cellText = c => c.join(" ");
  /** Command. Gives the order: closes the menu and says what the Buddy will do, or says why not and stays open. */
  function pick(job) {
    const r = orderJob(game.buddies, job);
    if (!r.ok) { status = r.text; return; }
    game.say(r.text);
    modal.close();
  }
  /** Command. Waits for a right click on a crate (the menu closes so the click can reach it). */
  function aim() {
    const r = startAim(game.buddies);
    if (!r.ok) { status = r.text; return; }
    game.say(r.text);
    modal.close();
  }
</script>

<Modal bind:this={modal} title={`${rec.name}'s job`} class="wide" cancel="Close" {onclose}>
  <div class="plain-body pal-work">
    <strong>{rec.name}, level {rec.level}</strong>
    <p class="note">{HINT}</p>
    {#if status}<p class="note error-text" role="status">{status}</p>{/if}
    {#each Object.entries(JOBS) as [key, job] (key)}
      <div class="pal-row">
        <span class="joined-controls"><button class="theme-control" type="button" use:squares={{min: 4}} aria-pressed={jobOf(rec) === key} onclick={() => pick(key)}><iconify-icon icon={job.icon}></iconify-icon>{job.label}</button></span>
        <span class="note pal-blurb">{job.blurb}</span>
        {#if jobOf(rec) === key}<iconify-icon icon="mdi:check" aria-label="Current job"></iconify-icon>{/if}
      </div>
    {/each}
    {#if rec.work?.post}<p class="note">Post: {cellText(rec.work.post)}{rec.work.chest ? `. Crate: ${cellText(rec.work.chest)}` : ""}</p>{/if}
    {#if rec.work && JOBS[rec.work.job].chest}<span class="joined-controls"><button class="theme-control" type="button" use:squares={{min: 6}} onclick={aim}><iconify-icon icon="mdi:package-variant"></iconify-icon>Choose crate</button></span>{/if}
  </div>
</Modal>

<style>
  .pal-work { display: flex; flex-direction: column; gap: var(--space-medium); }
  .pal-row { display: flex; align-items: center; gap: var(--space-large); }
  .pal-blurb { flex: 1; min-width: var(--zero); }
</style>
