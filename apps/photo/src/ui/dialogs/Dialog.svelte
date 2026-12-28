<!--
  Dialog: the one wrapper every Penguin Photo dialog uses. It shows the kit's Modal as soon as it is mounted and removes
  itself (app.dialog = null) when the modal closes, by Escape, a click outside, Cancel or a finished action.
  <Dialog title="Feather" {actions}>…fields…</Dialog> — `done()` from the snippet closes it.
-->
<script>
  import {onMount} from "svelte";
  import Modal from "../../aviary/svelte/Modal.svelte";
  import {closeDialog} from "../../state/app.svelte.js";
  import "./dialogs.css";

  let {title, class: kind = "fit", cancel = "Cancel", onclose = () => {}, children, actions, start} = $props();
  let modal;
  onMount(() => modal.open());

  /** Command. Close the modal (its close event then runs `onclose` and removes the dialog). */
  export const done = () => modal.close();
</script>

<Modal bind:this={modal} {title} class={kind} {cancel} {start} {actions} {children} onclose={() => { onclose(); closeDialog(); }} />
