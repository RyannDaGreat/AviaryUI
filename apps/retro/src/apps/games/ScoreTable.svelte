<!--
  A best-scores box: a table of rows in aligned columns and a row of buttons (Enter = the first, Escape = the last
  answer `cancelValue`). Answers the index of the pressed button.
  Inputs (win.args): rows (string[][]), buttons (string[])
-->
<script>
  import {untrack} from "svelte";

  let {os, win} = $props();
  const {rows, buttons, resolve, cancelValue} = untrack(() => win.args);
  let first = $state();
  $effect(() => { first?.focus(); });

  /** Command. Answers with a button index and closes the box. */
  function answer(i) {
    resolve(i);
    os.close(win.id);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (Escape answers the box; the buttons are the controls) -->
<div class="box" onkeydown={event => { if (event.key === "Escape") { event.stopPropagation(); answer(cancelValue); } }}>
  <div class="table r-group" role="table" style="grid-template-columns: repeat({rows[0].length}, auto)">
    {#each rows as row}
      <div class="row" role="row">{#each row as cell}<span role="cell">{cell}</span>{/each}</div>
    {/each}
  </div>
  <div class="buttons">
    {#each buttons as label, i}
      {#if i === 0}<button type="button" class="r-btn default" bind:this={first} onclick={() => answer(i)}>{label}</button>
      {:else}<button type="button" class="r-btn" onclick={() => answer(i)}>{label}</button>{/if}
    {/each}
  </div>
</div>

<style>
  .box { --pad: 12px; --gap: 12px; --col-gap: 18px; --row-gap: 4px; --button-gap: 6px; --button-min: 75px;
    display: flex; flex-direction: column; gap: var(--gap); padding: var(--pad); background: var(--r-face); }
  .table { display: grid; column-gap: var(--col-gap); row-gap: var(--row-gap); padding: var(--pad); }
  .row { display: contents; }
  .row span { white-space: nowrap; }
  .buttons { display: flex; gap: var(--button-gap); justify-content: center; }
  .buttons :global(.r-btn) { min-width: var(--button-min); }
  :global([data-skin="pebble"]) .buttons { justify-content: flex-end; }
</style>
