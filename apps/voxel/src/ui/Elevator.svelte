<!-- The elevator floor panel (elevator/runtime.js openPanel): a button per floor of the shaft, highest at the top, labelled Ground, 1, 2 ... A click or the floor's number key sends the car; Escape closes. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {typedFloor, floorLabel} from "../game/elevator/logic.js";

  let {floors, pick, onclose} = $props();
  let modal;
  /** Digits typed so far; a number that a longer one could still extend (1 of 12 floors) waits this long for the next digit. */
  let typed = "", typedTimer = 0;
  const MORE_DIGITS_MS = 700;
  onMount(() => modal.open());
  export const close = () => modal.close();

  /** Command. Sends the car to a floor and closes the panel. */
  function go(floor) { pick(floor.y); modal.close(); }
  const byIndex = index => floors.find(f => f.label === floorLabel(index));
  /** Command. A number key: picks the floor those digits name (Ground is 0), at once or after a short wait for more digits. */
  function onkey(event) {
    if (event.ctrlKey || event.altKey || event.metaKey || !/^\d$/.test(event.key)) return;
    event.preventDefault();
    clearTimeout(typedTimer);
    typed += event.key;
    const hit = typedFloor(floors.length, typed);
    if (!hit) { typed = ""; return; }
    if (hit.final) { typed = ""; go(byIndex(hit.index)); return; }
    typedTimer = setTimeout(() => { const wait = typed; typed = ""; go(byIndex(typedFloor(floors.length, wait).index)); }, MORE_DIGITS_MS);
  }
</script>

<svelte:window onkeydown={onkey} />

<Modal bind:this={modal} title="Elevator" class="fit" cancel="Close" {onclose}>
  <div class="plain-body">
    <p class="note">Pick a floor, or press its number (0 is Ground).</p>
    <div class="floors">
      {#each floors as floor (floor.y)}
        <button class="theme-control floor" type="button" use:squares={{min: 2}} aria-label={`Floor ${floor.label}`} aria-current={floor.here} onclick={() => go(floor)}>
          <span class="label">{floor.label}</span>{#if floor.here}<span class="here">here</span>{/if}
        </button>
      {/each}
    </div>
  </div>
</Modal>

<style>
  .floors { display: flex; flex-direction: column; gap: var(--space-small); }
  .floor { display: flex; justify-content: space-between; gap: var(--space-large); }
  .floor[aria-current="true"] { border-color: var(--strong-line); }
  .here { color: var(--muted); }
</style>
