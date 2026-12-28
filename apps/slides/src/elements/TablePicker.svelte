<!--
  TablePicker — the Insert tab's table menu: hover a grid to choose columns x rows and click to insert; the grid is only
  a quick picker, any size goes through the Rows / Columns fields below it. Put it in a kit Dropdown's header snippet.
  Props: onpick(rows, cols).
-->
<script>
  import NumberField from "../components/ui/NumberField.svelte";
  import {squares} from "../aviary/bar/squares.js";

  let {onpick} = $props();
  const GRID_COLS = 10, GRID_ROWS = 8;  // the quick picker's grid, as presentation programs show it; bigger tables use the fields
  let hover = $state(null);  // {r, c} under the pointer (1-based counts)
  let rows = $state(4), cols = $state(3);
</script>

<div class="picker">
  <div class="caption">{hover ? `${hover.c} × ${hover.r} table` : "Insert table"}</div>
  <div class="grid" role="grid" aria-label="Table size" style:--cols={GRID_COLS} tabindex="-1" onpointerleave={() => hover = null}>
    {#each Array(GRID_ROWS) as _, r}
      <div class="row" role="row">
        {#each Array(GRID_COLS) as _, c}
          <button type="button" role="gridcell" class="cell" class:on={hover && r < hover.r && c < hover.c} aria-label="{c + 1} by {r + 1} table"
            onpointerenter={() => hover = {r: r + 1, c: c + 1}} onfocus={() => hover = {r: r + 1, c: c + 1}} onclick={() => onpick(r + 1, c + 1)}></button>
        {/each}
      </div>
    {/each}
  </div>
  <div class="caption">Custom size</div>
  <div class="joined-controls custom">
    <!-- min 1: a table needs at least one row and one column to hold a cell -->
    <NumberField class="sq-2" label="R" name="Rows" value={rows} min={1} onchange={v => rows = Math.round(v)} />
    <NumberField class="sq-2" label="C" name="Columns" value={cols} min={1} onchange={v => cols = Math.round(v)} />
    <button class="theme-control insert" type="button" use:squares={{min: 2}} onclick={() => onpick(rows, cols)}>Insert</button>
  </div>
</div>

<style>
  .picker { display: flex; flex-direction: column; gap: var(--space-small); }
  .caption { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .grid { display: flex; flex-direction: column; outline: none; }
  .row { display: grid; grid-template-columns: repeat(var(--cols), var(--picker-cell)); }
  .cell { height: var(--picker-cell); padding: var(--zero); min-height: var(--zero); border: var(--line-width) solid var(--line); margin: var(--zero) var(--zero) calc(-1 * var(--line-width)) calc(-1 * var(--line-width)); background: var(--raised); cursor: pointer; }
  .cell:first-child { margin-left: var(--zero); }
  .cell.on { background: color-mix(in srgb, var(--accent) 35%, var(--raised)); border-color: var(--accent); position: relative; z-index: 1; }
  .custom { display: flex; height: var(--toolbar-height); margin-top: var(--line-width); }
  .custom > :global(:first-child) { margin-left: var(--zero); }
</style>
