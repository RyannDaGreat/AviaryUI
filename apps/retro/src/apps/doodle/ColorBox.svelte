<!--
  The colour box under the picture: the current colours and the palette (two rows). Left click picks the foreground,
  right click the background, double click edits that palette colour.
  Props: fg, bg ("#rrggbb"), palette ("#rrggbb"[]), onpick(index, button), onedit(index), onswap()
-->
<script>
  import Swatches from "./Swatches.svelte";

  let {fg, bg, palette, onpick, onedit, onswap} = $props();
  const ROWS = 2;
</script>

<div class="colorbox">
  <Swatches {fg} {bg} {onswap} />
  <div class="palette" style="--cols:{Math.ceil(palette.length / ROWS)}" role="listbox" aria-label="Colors">
    {#each palette as colour, i}
      <button type="button" class="cell" style="background:{colour}" aria-label="Color {colour}" role="option" aria-selected={colour === fg}
        onclick={() => onpick(i, 0)} oncontextmenu={event => { event.preventDefault(); onpick(i, 2); }} ondblclick={() => onedit(i)}></button>
    {/each}
  </div>
</div>

<style>
  .colorbox { --cell: 16px; --gap: 4px; --pad: 3px; display: flex; align-items: center; gap: var(--gap); padding: var(--pad); flex: none; }
  .palette { display: grid; grid-template-columns: repeat(var(--cols), var(--cell)); grid-auto-rows: var(--cell); }
  .cell { border: 0; padding: 0; box-shadow: var(--r-bevel-in); }
</style>
