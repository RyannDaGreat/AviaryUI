<!--
  Crevasse > Custom...: the height, width and crevasse count of a custom glacier. Answers {cols, rows, mines}
  (made playable by the game with fitCustom).
  Inputs (win.args): cols, rows, mines
-->
<script>
  import {untrack} from "svelte";
  import GameDialog from "./GameDialog.svelte";

  let {os, win} = $props();
  const uid = $props.id();
  let rows = $state(untrack(() => win.args.rows)), cols = $state(untrack(() => win.args.cols)), mines = $state(untrack(() => win.args.mines));
  let first = $state();
  $effect(() => { first?.select(); });
</script>

<GameDialog {os} {win} value={() => ({cols, rows, mines})}>
  <div class="grid">
    <label for="{uid}-rows">Height:</label><input id="{uid}-rows" class="r-field num" inputmode="numeric" bind:value={rows} bind:this={first} />
    <label for="{uid}-cols">Width:</label><input id="{uid}-cols" class="r-field num" inputmode="numeric" bind:value={cols} />
    <label for="{uid}-mines">Crevasses:</label><input id="{uid}-mines" class="r-field num" inputmode="numeric" bind:value={mines} />
  </div>
</GameDialog>

<style>
  .grid { --label-gap: 8px; --num-w: 56px; display: grid; grid-template-columns: auto var(--num-w); gap: var(--label-gap); align-items: center; }
  .num { width: var(--num-w); }
</style>
