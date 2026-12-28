<!--
  RenameLayoutDialog — renames a layout of the master in master view. Opens while designDialogs.rename holds its id.
-->
<script>
  import {tick, untrack} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {renameLayout, viewedMaster} from "./design-commands.svelte.js";
  import {designDialogs} from "./dialogs.svelte.js";

  let modal = $state();
  let name = $state("");
  let target = null;

  $effect(() => {
    const id = designDialogs.rename;
    if (!id) return;
    untrack(() => {
      target = id;
      name = viewedMaster()?.layouts.find(l => l.id === id)?.name ?? "";
      tick().then(() => modal.open());
    });
  });

  /** Command. Rename and close. */
  function apply() {
    renameLayout(target, name);
    modal.close();
  }
</script>

<Modal bind:this={modal} title="Rename layout" class="fit" onclose={() => designDialogs.rename = null}>
  <form class="theme-toolbar framed name" onsubmit={event => { event.preventDefault(); apply(); }}>
    <label class="bar-field"><input type="text" aria-label="Layout name" bind:value={name} /></label>
  </form>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={apply}>Rename</button>{/snippet}
</Modal>

<style>
  .name { width: var(--rename-width); }
</style>
