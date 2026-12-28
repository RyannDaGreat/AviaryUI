<!--
  A message box (os.alert): an icon, the message and a row of buttons. Enter presses the first button, Escape the
  cancel button. Resolves the alert's promise with the pressed button's index.
-->
<script>
  import {untrack} from "svelte";
  let {os, win} = $props();
  const {message, icon, buttons, resolve, cancelValue} = untrack(() => win.args);  // fixed for the life of the box
  let first = $state();

  /** Command. Answers the alert and closes the box. */
  function answer(i) {
    resolve(i);
    os.close(win.id);
  }

  $effect(() => { first?.focus(); });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (Escape answers the box; the buttons are the controls) -->
<div class="r-msgbox" onkeydown={event => { if (event.key === "Escape") { event.stopPropagation(); answer(cancelValue); } }}>
  <div class="r-msgbox-row">
    <img class="r-msgbox-icon" src={os.icon(`msg-${icon}`, 32)} alt={icon} />
    <div class="r-msgbox-text">{message}</div>
  </div>
  <div class="r-msgbox-buttons">
    {#each buttons as label, i}
      {#if i === 0}<button type="button" class="r-btn default" bind:this={first} onclick={() => answer(i)}>{label}</button>
      {:else}<button type="button" class="r-btn" onclick={() => answer(i)}>{label}</button>{/if}
    {/each}
  </div>
</div>

<style>
  /* Period message-box metrics (screen pixels), named once here. */
  .r-msgbox {
    --pad: 12px; --gap: 12px; --icon-gap: 14px; --icon: 32px; --text-drop: 2px; --button-gap: 6px; --button-min: 75px;
    --min-w: 220px; --max-w: 420px;
    display: flex; flex-direction: column; gap: var(--gap); padding: var(--pad); min-width: var(--min-w); max-width: var(--max-w);
  }
  .r-msgbox-row { display: flex; gap: var(--icon-gap); align-items: flex-start; }
  .r-msgbox-icon { width: var(--icon); height: var(--icon); flex: none; image-rendering: pixelated; }
  .r-msgbox-text { white-space: pre-wrap; padding-top: var(--text-drop); line-height: 1.35; }
  .r-msgbox-buttons { display: flex; gap: var(--button-gap); justify-content: center; }
  .r-msgbox-buttons .r-btn { min-width: var(--button-min); }
  :global([data-skin="pebble"]) .r-msgbox-buttons { flex-direction: row-reverse; justify-content: flex-start; }  /* default button bottom-right */
</style>
