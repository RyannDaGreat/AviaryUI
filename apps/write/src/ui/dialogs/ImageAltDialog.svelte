<!-- ImageAltDialog — the description of a picture (for screen readers and for when it does not load). -->
<script>
  import {onMount} from "svelte";
  import Modal from "../../aviary/svelte/Modal.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import {ui, getEditor} from "../../lib/state.svelte.js";
  import {closeDialog} from "./dialog.js";

  let modal;
  let alt = $state(ui.dialogProps.alt);

  onMount(() => modal.open());

  /** Command. Stores the description on the selected picture. */
  function apply() {
    getEditor().chain().focus().updateAttributes("image", {alt}).run();
    modal.close();
  }
</script>

<Modal bind:this={modal} title="Picture description" class="fit" onclose={closeDialog}>
  <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Describe</span><label class="bar-field"><input bind:value={alt} aria-label="Picture description" placeholder="What the picture shows"
    onkeydown={event => { if (event.key === "Enter") { event.preventDefault(); apply(); } }} /></label></div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={apply}>Apply</button>{/snippet}
</Modal>
