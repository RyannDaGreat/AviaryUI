<!-- Name an animal with a Name Tag: one line of text; Enter or Done gives the name and uses the tag up. -->
<script>
  import {onMount, untrack} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";

  let {game, mob, onclose} = $props();
  let modal, field = $state(), text = $state(untrack(() => mob.name ?? "")); // the dialog edits a copy of the name the animal had when it opened
  onMount(() => { modal.open(); field?.focus(); });
  export const close = () => modal.close();

  /** Command. Gives the animal the name and closes the dialog. */
  function done() {
    game.farm.setName(mob, text);
    modal.close();
  }
</script>

<Modal bind:this={modal} title={`Name this ${mob.def.name}`} cancel="Cancel" {onclose}>
  <label class="bar-field"><input aria-label="Name" placeholder="Name" bind:this={field} bind:value={text} spellcheck="false" autocomplete="off"
    onkeydown={e => { if (e.key === "Enter") { e.preventDefault(); done(); } }} /></label>
  {#snippet actions()}
    <button class="theme-control bar-primary" type="button" use:squares={{min: 3}} onclick={done}>Done</button>
  {/snippet}
</Modal>
