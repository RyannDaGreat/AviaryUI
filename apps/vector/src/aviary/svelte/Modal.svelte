<script>
  /** A modal form: a native dialog with the body, then the footer: Cancel at the far left, the actions at the right, the main one last. */
  let {title, class: kind = "", cancel = "Cancel", onclose = () => {}, children, actions, start} = $props();  // title names it for AI agents; kind: extra classes, e.g. wide; cancel: the closing button's label, or null; start: buttons at the footer's left
  import {squares} from "../bar/squares.js";  // footer buttons are whole squares wide (Aviary rule #1)
  import {modals} from "../javascript/modal-state.svelte.js";
  let dialog, counted = false;  // counted: this dialog is in modals.open
  /** Command. Shows the dialog above everything (if it is not showing), focused on its first text field, else its main action, so Enter picks it. */
  export function open() {
    if (!counted) { counted = true; modals.open += 1; }
    if (!dialog.open) { dialog.style.setProperty('--modal-viewport-height', `${innerHeight}px`); dialog.showModal(); }  // px for content that sizes from the window: Chrome does not paint styled scroll bars on vh-sized scrollers
    (dialog.querySelector(".body :is(input, textarea)") ?? dialog.querySelector("footer button:last-of-type"))?.focus();
  }
  /** Command. The dialog closed (Escape, a button or an outside click): it leaves the open count, then onclose runs. */
  function closed(event) { if (counted) { counted = false; modals.open -= 1; } onclose(event); }
  /** Command. Closes the dialog; onclose runs as for Escape or the close button. */
  export const close = () => dialog.close();
  /** Command. Escape always closes the dialog: caught here, before an element inside (Monaco, a field) can keep it. */
  function escape(event) { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } }
  /** Command. A pointer click outside the dialog's box closes it, as on the backdrop; keyboard clicks carry no position. */
  function outside(event) {
    const box = dialog.getBoundingClientRect();
    if (event.detail && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)) close();
  }
</script>

<dialog class="modal theme-dialog {kind}" bind:this={dialog} aria-label={title} onclose={closed} onclick={outside} onkeydowncapture={escape}>
  <div class="body">{@render children()}</div>
  {#if actions || cancel}<footer class="joined-controls">{#if cancel}<button class="theme-control" type="button" use:squares={{min: 2}} onclick={close}>{cancel}</button>{/if}{@render start?.()}<span class="gap"></span>{@render actions?.()}</footer>{/if}
</dialog>

<style>
  .modal { width: min(var(--modal-width), calc(var(--full) - 2 * var(--space-large))); padding: var(--zero); color: var(--text); background: var(--panel); border: var(--line-width) solid var(--strong-line); }
  .modal.fit { width: fit-content; max-width: min(var(--modal-width), calc(var(--full) - 2 * var(--space-large))); }  /* as wide as its content, up to the form width; auto would fill between the dialog's left and right anchors */
  .modal.wide { width: min(var(--modal-wide-width), calc(var(--full) - 2 * var(--space-large))); }
  .body { padding: var(--space-large); }
  .gap { flex: 1; }  /* Cancel and the start buttons left, the actions right */
  footer { display: flex; justify-content: flex-end; padding: var(--zero) var(--space-large) var(--space-large); }
</style>
