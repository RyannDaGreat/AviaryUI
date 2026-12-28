<!--
  The pattern box (the Pebble look; View > Pattern Box elsewhere): the current colours and the one-bit fill patterns
  that the fill, brush, airbrush and shape fills paint with (foreground colour on the background colour).
  Props: fg, bg ("#rrggbb"), selected (index into PATTERNS), onpick(index), onswap()
-->
<script>
  import Swatches from "./Swatches.svelte";
  import {PATTERNS, patternUrl} from "./colors.js";

  let {fg, bg, selected, onpick, onswap} = $props();
  const ROWS = 2;
</script>

<div class="patternbox">
  <Swatches {fg} {bg} {onswap} />
  <span class="current" style="background-image:{patternUrl(PATTERNS[selected].bits, fg, bg)}" aria-hidden="true"></span>
  <div class="patterns" style="--cols:{Math.ceil(PATTERNS.length / ROWS)}" role="listbox" aria-label="Patterns">
    {#each PATTERNS as pattern, i}
      <button type="button" class={["cell", {sel: i === selected}]} style="background-image:{patternUrl(pattern.bits, fg, bg)}"
        aria-label="{pattern.name} pattern" data-tip={pattern.name} role="option" aria-selected={i === selected} onclick={() => onpick(i)}></button>
    {/each}
  </div>
</div>

<style>
  .patternbox { --cell-w: 22px; --cell-h: 14px; --current: 30px; --gap: 4px; --pad: 3px; --tile: 8px;
    display: flex; align-items: center; gap: var(--gap); padding: var(--pad); flex: none; }
  .current { width: var(--current); height: var(--current); flex: none; border: 1px solid var(--r-dark); background-size: var(--tile); image-rendering: pixelated; }
  .patterns { display: grid; grid-template-columns: repeat(var(--cols), var(--cell-w)); grid-auto-rows: var(--cell-h); gap: 1px; background: var(--r-dark); border: 1px solid var(--r-dark); }
  .cell { border: 0; padding: 0; background-size: var(--tile); image-rendering: pixelated; }
  .cell.sel { outline: 2px solid var(--r-dark); outline-offset: -3px; box-shadow: inset 0 0 0 1px var(--r-light); }
</style>
