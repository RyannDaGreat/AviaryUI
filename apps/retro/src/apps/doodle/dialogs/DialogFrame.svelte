<!--
  The body of a Doodle dialog: its fields on the left and the OK / Cancel column on the right, as the period dialogs
  were laid out. Enter answers OK, Escape cancels.
  Props: os, win (the dialog window; win.args.resolve answers it), value (() => answer for OK), children (snippet),
  extra (optional snippet: more buttons under Cancel)
-->
<script>
  let {os, win, value, children, extra} = $props();
  let ok = $state();
  $effect(() => { ok?.focus(); });  // Enter answers OK at once; a dialog that focuses its first field runs after this and wins

  /** Command. Answers the dialog and closes it. */
  function answer(result) {
    win.args.resolve(result);
    os.close(win.id);
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (Escape cancels the dialog; the buttons are the controls) -->
<!-- tabindex -1: a click on a non-focusable part (the colour field) focuses the form, so Enter and Escape still reach it -->
<form class="dlg" tabindex="-1" onsubmit={event => { event.preventDefault(); answer(value()); }}
  onkeydown={event => {
    if (event.key === "Escape") { event.stopPropagation(); answer(null); }
    if (event.key === "Enter" && event.target === event.currentTarget) { event.preventDefault(); answer(value()); }
  }}>
  <div class="fields">{@render children()}</div>
  <div class="buttons">
    <button type="submit" class="r-btn default" bind:this={ok}>OK</button>
    <button type="button" class="r-btn" onclick={() => answer(null)}>Cancel</button>
    {@render extra?.()}
  </div>
</form>

<style>
  .dlg { --pad: 10px; --gap: 12px; --button-w: 75px; --button-gap: 6px;
    display: flex; gap: var(--gap); padding: var(--pad); background: var(--r-face); outline: none; }
  .fields { display: flex; flex-direction: column; gap: var(--button-gap); }
  .buttons { display: flex; flex-direction: column; gap: var(--button-gap); }
  .buttons :global(.r-btn) { width: var(--button-w); }
</style>
