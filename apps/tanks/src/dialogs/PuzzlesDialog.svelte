<!-- The puzzle chooser: each puzzle is a tile with its number and name; solved ones are marked. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {PUZZLES} from "../game/puzzles.js";

  let {ctl} = $props();
  let modal;
  onMount(() => modal.open());
</script>

<Modal bind:this={modal} title="Puzzles" cancel="Close" onclose={() => { if (ctl.dialog === "puzzles") ctl.closeDialog(); }}>
  <p class="dialog-lead">Each puzzle has a fixed ground, wind and weapon list, and a few shots. Destroy every target.</p>
  <div class="tiles start-tiles">
    {#each PUZZLES as pz, i}
      <button class="tile" class:selected={ctl.settings.solved[pz.id]} type="button" onclick={() => ctl.startPuzzle(i)}>
        <iconify-icon icon={ctl.settings.solved[pz.id] ? "mdi:check-circle" : pz.icon}></iconify-icon><span>{i + 1}. {pz.title}</span>
      </button>
    {/each}
  </div>
</Modal>
