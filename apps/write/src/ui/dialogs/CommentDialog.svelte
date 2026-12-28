<!-- CommentDialog — the text of a new comment on the selection. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../../aviary/svelte/Modal.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import {ui, getEditor, notify} from "../../lib/state.svelte.js";
  import {addComment} from "../../lib/editor/review.js";
  import {closeDialog} from "./dialog.js";

  let modal;
  let text = $state("");

  onMount(() => modal.open());

  /** Command. Adds the comment on the current selection and opens the review pane on it. */
  function add() {
    const id = addComment(getEditor(), text.trim(), ui.author);
    if (!id) { notify("Select some text first", "error"); modal.close(); return; }
    ui.review = true;
    ui.activeComment = id;
    modal.close();
  }
</script>

<Modal bind:this={modal} title="Comment" class="fit" onclose={closeDialog}>
  <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Comment</span><label class="bar-field"><input bind:value={text} aria-label="Comment text" placeholder="What do you want to say?"
    onkeydown={event => { if (event.key === "Enter" && text.trim()) { event.preventDefault(); add(); } }} /></label></div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={!text.trim()} onclick={add}>Add</button>{/snippet}
</Modal>
