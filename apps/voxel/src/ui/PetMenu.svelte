<!-- The pet menu (right click on a friend with an empty hand): its picture and name, how it is, and big picture buttons: Sit or Follow, Feed, Heal, Goodbye.
     A pet that is down shows a bandage and "Needs a vet" first. Goodbye asks once more, gently; no pet dies here (pets/). -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";

  let {game, mob, onclose} = $props();
  let modal, tick = $state(0), asking = $state(false);
  onMount(() => modal.open());
  export const close = () => modal.close();

  /** Icon of each kind of pet (Material Design Icons). */
  const KIND_ICON = {dog: "mdi:dog", wolf: "mdi:dog-side", cat: "mdi:cat", ocelot: "mdi:cat", lynx: "mdi:cat", k9: "mdi:robot"};
  const icon = $derived(KIND_ICON[mob.kind] ?? "mdi:paw");
  /** Hearts shown for health, and how many are full. */
  const HEARTS = 5;
  const full = $derived((void tick, Math.ceil(HEARTS * mob.health / mob.def.health)));
  const down = $derived((void tick, !!mob.injured));
  const sits = $derived((void tick, !!mob.sit));
  /** A robot pet (K9) is repaired with an ingot, not fed or bandaged: one button, Repair. */
  const robot = !!mob.def.robot;

  /** Command. Does a menu action, redraws, and closes for the ones that end the visit. */
  function act(action) {
    game.petAction(mob, action);
    tick++;
    if (action === "goodbye") modal.close();
  }
</script>

<Modal bind:this={modal} title={`${mob.name ?? "Pet"}`} cancel="Close" {onclose}>
  <div class="pet-top">
  <div class="pet-head">
    <span class="pet-pic"><iconify-icon {icon}></iconify-icon>{#if down}<iconify-icon class="bandage" icon="mdi:bandage"></iconify-icon>{/if}</span>
    <div class="pet-info">
      <strong>{mob.name ?? "Pet"}</strong>
      <span class="hearts" aria-label="Health">{#each Array(HEARTS) as _, i}<iconify-icon icon={i < full ? "mdi:heart" : "mdi:heart-outline"}></iconify-icon>{/each}</span>
    </div>
  </div>
  {#if down}
    <div class="needs-vet" role="status"><iconify-icon icon="mdi:hospital-box"></iconify-icon><iconify-icon icon="mdi:arrow-right"></iconify-icon><span>{robot ? "Needs repair" : "Needs a vet"}</span></div>
  {/if}
  </div>
  {#if asking}
    <p class="ask"><iconify-icon icon="mdi:home-heart"></iconify-icon> Say goodbye to {mob.name ?? "your pet"}?</p>
    <div class="pet-buttons">
      <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => act("goodbye")}><iconify-icon icon="mdi:check"></iconify-icon>Yes</button>
      <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => { asking = false; }}><iconify-icon icon="mdi:close"></iconify-icon>No</button>
    </div>
  {:else}
    <div class="pet-buttons">
      <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => act("sit")}><iconify-icon icon={sits ? "mdi:walk" : "mdi:seat"}></iconify-icon>{sits ? "Follow" : "Sit"}</button>
      <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => act("feed")}><iconify-icon icon={robot ? "mdi:wrench" : "mdi:bone"}></iconify-icon>{robot ? "Repair" : "Feed"}</button>
      {#if !robot}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => act("heal")}><iconify-icon icon="mdi:bandage"></iconify-icon>Heal</button>{/if}
      <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => { asking = true; }}><iconify-icon icon="mdi:hand-wave"></iconify-icon>Goodbye</button>
    </div>
  {/if}
</Modal>

<style>
  :global(:root) { --pet-icon-scale: 2; --pet-button-icon-scale: 1.5; }
  :global(.modal .body:has(.pet-top)) { overflow-y: auto; }  /* a short window scrolls the menu instead of cutting the buttons off */
  .pet-top { display: flex; align-items: center; justify-content: space-between; gap: var(--space-large); flex-wrap: wrap; }
  .pet-head { display: flex; align-items: center; gap: var(--space-large); }
  .pet-pic { position: relative; font-size: calc(var(--pet-icon-scale) * var(--icon-size)); display: inline-flex; }
  .pet-pic iconify-icon { width: calc(var(--pet-icon-scale) * var(--icon-size)); height: calc(var(--pet-icon-scale) * var(--icon-size)); font-size: calc(var(--pet-icon-scale) * var(--icon-size)); }
  .pet-pic .bandage { position: absolute; right: calc(-0.5 * var(--icon-size)); bottom: calc(-0.5 * var(--icon-size)); width: calc(1.5 * var(--icon-size)); height: calc(1.5 * var(--icon-size)); font-size: calc(1.5 * var(--icon-size)); color: var(--color-error); }
  .pet-info { display: flex; flex-direction: column; gap: var(--space-medium); }
  .hearts { color: var(--color-error); }
  .needs-vet { display: flex; align-items: center; gap: var(--space-medium); padding: var(--space-medium) var(--space-large); box-shadow: inset 0 0 0 var(--line-width) var(--color-error); color: var(--color-error); }
  .needs-vet iconify-icon { width: calc(2 * var(--icon-size)); height: calc(2 * var(--icon-size)); font-size: calc(2 * var(--icon-size)); }
  .ask { display: flex; align-items: center; gap: var(--space-medium); margin: var(--space-large) var(--zero); }
  .pet-buttons { display: flex; flex-wrap: wrap; gap: var(--space-medium); margin-top: var(--space-large); }
  .pet-buttons button { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-small); height: auto; padding: var(--space-medium) var(--space-large); }
  .pet-buttons iconify-icon { width: calc(var(--pet-button-icon-scale) * var(--icon-size)); height: calc(var(--pet-button-icon-scale) * var(--icon-size)); font-size: calc(var(--pet-button-icon-scale) * var(--icon-size)); }
</style>
