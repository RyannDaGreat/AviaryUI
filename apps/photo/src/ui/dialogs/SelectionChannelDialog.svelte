<!--
  SelectionChannelDialog: save the current selection under a name, or load a saved one and combine it with the current
  selection (replace, add, subtract, intersect). One component for both: `mode` is "save" or "load".
-->
<script>
  import {untrack} from "svelte";
  import Dialog from "./Dialog.svelte";
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import {activeEditor} from "../../state/app.svelte.js";
  import {SELECTION_MODES, combineMasks} from "../../engine/selection.js";
  import {loadSelection, saveSelection} from "../../commands/select.js";

  let {mode} = $props();
  const editor = activeEditor();
  let dialog;
  let name = $state(`Selection ${editor.doc.channels.length + 1}`), channelId = $state(editor.doc.channels.at(-1)?.id), combine = $state("new");
  let saving = untrack(() => mode === "save");
  let valid = $derived(saving ? name.trim().length > 0 : Boolean(channelId));

  /** Command. Save or load the named selection and close. */
  function apply() {
    if (saving) saveSelection(editor, name.trim());
    else loadSelection(editor, channelId, (current, saved) => combineMasks(current, saved, combine));
    dialog.done();
  }
</script>

<Dialog bind:this={dialog} title={saving ? "Save selection" : "Load selection"}>
  <div class="fields">
    {#if saving}
      <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Name</span><label class="joined-control bar-input bar-fill"><input type="text" bind:value={name} aria-label="Name" onkeydown={event => event.key === "Enter" && valid && apply()} /></label></div>
    {:else}
      <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Saved</span><div class="bar-slot bar-fill"><Dropdown items={editor.doc.channels.map(c => ({value: c.id, label: c.name}))} bind:value={channelId} ariaLabel="Saved selection" /></div></div>
      <div class="theme-toolbar framed">
        {#each SELECTION_MODES as option (option.value)}<button class="theme-control bar-fill" class:active={combine === option.value} type="button" aria-pressed={combine === option.value} title={option.label} onclick={() => { combine = option.value; }}><iconify-icon icon={option.icon}></iconify-icon></button>{/each}
      </div>
    {/if}
  </div>
  <p class="note">{saving ? "Saved selections stay in the project file." : SELECTION_MODES.find(o => o.value === combine).label}</p>
  {#snippet actions()}<button class="theme-control primary" type="button" disabled={!valid} onclick={apply}>{saving ? "Save" : "Load"}</button>{/snippet}
</Dialog>
