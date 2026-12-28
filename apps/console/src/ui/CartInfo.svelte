<!--
  CartInfo: the cart's title, author and description (cart.meta) in a dialog. Save writes all three as one undoable edit;
  Cancel, Escape or a click outside leaves the cart as it was. Call open() on it.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {fromAction} from "svelte/attachments";
  import {getCart, touch} from "../state.svelte.js";
  import {checkpoint} from "../history.js";

  let modal;
  let draft = $state({title: "", author: "", description: ""});
  let lines = $state(0);  // the code size, read when the dialog opens (the cart object is not reactive)

  /** Command. Opens the dialog with the cart's current info. */
  export function open() {
    const {title = "", author = "", description = ""} = getCart().meta;
    draft = {title, author, description};
    lines = getCart().code.split("\n").length;
    modal.open();
  }

  /** Command. Writes the draft to the cart (one undo step) and closes. */
  function save(event) {
    event?.preventDefault();
    const meta = getCart().meta;
    const next = {title: draft.title.trim() || "untitled", author: draft.author.trim(), description: draft.description.trim()};
    if (Object.keys(next).some(key => next[key] !== (meta[key] ?? ""))) {
      checkpoint("meta");
      Object.assign(meta, next);
      touch("meta");
    }
    modal.close();
  }
</script>

<Modal bind:this={modal} title="Cart info" class="fit">
  <form class="info" onsubmit={save}>
    <div class="theme-toolbar framed" aria-label="Title row"><span class="joined-control bar-label sq-3">Title</span><label class="bar-field"><input aria-label="Title" bind:value={draft.title} placeholder="untitled" /></label></div>
    <div class="theme-toolbar framed" aria-label="Author row"><span class="joined-control bar-label sq-3">Author</span><label class="bar-field"><input aria-label="Author" bind:value={draft.author} placeholder="your name" /></label></div>
    <div class="theme-toolbar framed attached" aria-label="Description row"><span class="joined-control bar-label sq-3">About</span><div class="bar-fill"></div><span class="bar-text">{lines} line{lines === 1 ? "" : "s"} of code</span></div>
    <textarea aria-label="Description" bind:value={draft.description} placeholder="What the cart is, how to play"></textarea>
    <button type="submit" hidden aria-hidden="true" tabindex="-1"></button>
  </form>
  {#snippet actions()}<button class="theme-control primary" type="button" {@attach fromAction(squares, () => ({min: 2}))} onclick={() => save()}>Save</button>{/snippet}
</Modal>

<style>
  .info { display: flex; flex-direction: column; width: var(--cart-info-width); }
  .bar-field input { font-family: var(--font-interface); letter-spacing: normal; }
  textarea { height: var(--cart-info-text-height); padding: var(--space-small) var(--text-inset); border: var(--line-width) solid var(--line); background: var(--panel); color: var(--text); resize: vertical; outline: none; letter-spacing: normal; }
  textarea:focus { border-color: var(--strong-line); }
  :global(:root) {
    --cart-info-width: calc(12 * var(--toolbar-step) + var(--line-width));  /* twelve squares: room for a title and a one-line pitch */
    --cart-info-text-height: calc(3 * var(--toolbar-height));  /* about five lines of description */
  }
</style>
