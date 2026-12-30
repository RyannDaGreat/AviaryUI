<!-- Asks before the penguin logo leaves the game for the Suite home (the page changes and the world in play is lost). Stay is the default (Enter, Escape). -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";

  let {href, onclose} = $props();
  let modal;
  onMount(() => modal.open());
</script>

<Modal bind:this={modal} class="fit" title="Leave Penguin Voxel?" cancel="Stay" {onclose}>
  {#snippet actions()}
    <button class="theme-control bar-primary" type="button" use:squares={{min: 3}} onclick={() => { location.href = href; }}>Leave</button>
  {/snippet}
  <div class="plain-body"><p>Leaving goes back to the Penguin Suite home. The world you are playing is not kept unless you saved it.</p></div>
</Modal>
