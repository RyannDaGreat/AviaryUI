<!--
  Size dialog: the height of the selected rows or the width of the selected columns, in pixels at 100% zoom.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {fromAction} from "svelte/attachments";
  import {squares} from "../aviary/bar/squares.js";
  import {setSize} from "../commands/structure.js";

  let {app} = $props();
  let modal;
  let axis = $state("row"), text = $state("");

  const label = $derived(axis === "row" ? "Row height" : "Column width");
  const size = $derived(Number(text));
  const valid = $derived(text.trim() !== "" && Number.isFinite(size) && size >= 0);

  /** Command. Open for rows or columns (payload {axis}), showing the size of the active one. */
  export function open(payload) {
    axis = payload?.axis ?? "row";
    const {r, c} = app.selection.active;
    text = String(Math.round(axis === "row" ? app.sheet.rows.size(r) : app.sheet.cols.size(c)));
    modal.open();
  }

  /** Command. Set the size and close. */
  function apply(event) {
    event?.preventDefault();
    if (!valid) return;
    app.guard(() => setSize(app, axis, size));
    modal.close();
  }
</script>

<Modal bind:this={modal} title={label} class="fit" onclose={() => app.grid?.focus()}>
  <form class="size-dialog" onsubmit={apply}>
    <div class="theme-toolbar framed">
      <span class="bar-label joined-control sq-4">{label}</span>
      <label class="joined-control bar-input bar-fill"><input aria-label={label} bind:value={text} inputmode="decimal" spellcheck="false" autocomplete="off" /></label>
      <span class="bar-label joined-control sq-2">px</span>
    </div>
  </form>
  {#snippet actions()}
    <button class="theme-control primary" type="button" {@attach fromAction(squares, () => ({min: 2}))} disabled={!valid} onclick={apply}>Apply</button>
  {/snippet}
</Modal>

<style>
  .size-dialog { width: calc(8 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); }
</style>
