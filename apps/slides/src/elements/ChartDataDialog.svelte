<!--
  ChartDataDialog — edits a chart's data in a spreadsheet-like grid (categories down, series across; the first row
  names the series, the first column the categories), with a live preview and the chart type. Paste tab-separated
  cells from a spreadsheet into any cell: the block lands there and the grid grows to hold it. Add or remove rows and
  series. Apply writes it to the chart as one undo step; Cancel or Escape leaves the chart as it was.
  Opens while elementDialogs.chart holds a chart's id.
-->
<script>
  import {tick, untrack} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app, edit} from "../lib/state/app.svelte.js";
  import {CHART_TYPES, gridFromData, dataFromGrid, pasteGrid} from "../lib/model/chart.js";
  import {drawnElement, liveElement} from "../canvas/commands.svelte.js";
  import ChartPreview from "./ChartPreview.svelte";
  import {elementDialogs} from "./insert.svelte.js";

  let modal = $state();
  let grid = $state([[""]]);
  let chartType = $state("column");
  let source = $state(null);  // the chart as it was when the dialog opened
  let previewWidth = $state(0);
  let previewHost = $state();

  $effect(() => {
    const id = elementDialogs.chart;
    if (!id) return;
    untrack(() => {  // opens once per request: later deck changes (Apply) must not reload the grid
      const el = drawnElement(id);
      if (!el || el.type !== "chart") { elementDialogs.chart = null; throw new Error("The chart to edit is not on this slide"); }
      source = $state.snapshot(el);
      grid = gridFromData(source.data);
      chartType = source.chartType;
      tick().then(() => modal.open());
    });
  });

  $effect(() => {  // the preview fills its column
    if (!previewHost) return;
    const observer = new ResizeObserver(() => requestAnimationFrame(() => {  // next frame: the preview it sizes changes this box's height, which would re-enter the observer in the same frame
      if (previewHost && previewHost.clientWidth !== previewWidth) previewWidth = previewHost.clientWidth;
    }));
    observer.observe(previewHost);
    return () => observer.disconnect();
  });

  const data = $derived(source ? dataFromGrid(grid, source.data.series) : null);
  const preview = $derived(source ? {...source, chartType, data} : null);

  /** Command. Paste a block of cells (tab-separated, one row per line) at a cell; plain text pastes as usual. */
  function paste(e, r, c) {
    const text = e.clipboardData.getData("text/plain");
    if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    grid = pasteGrid(grid, r, c, text);
  }

  /** Command. Add a category row at the end. */
  function addRow() {
    grid = [...grid, [`Category ${grid.length}`, ...grid[0].slice(1).map(() => "")]];
  }

  /** Command. Add a series column at the end. */
  function addSeries() {
    grid = grid.map((row, r) => [...row, r === 0 ? `Series ${row.length}` : ""]);
  }

  /** Command. Remove category row r (grid row r, 1-based under the header). @param {number} r */
  function removeRow(r) {
    grid = grid.filter((_, i) => i !== r);
  }

  /** Command. Remove series column c (grid column c, 1-based after the categories). @param {number} c */
  function removeSeries(c) {
    grid = grid.map(row => row.filter((_, j) => j !== c));
  }

  /** Command. Write the data and type to the chart (one undo step) and close. */
  function apply() {
    const id = source.id;
    edit("Edit chart data", () => { const live = liveElement(id); live.data = data; live.chartType = chartType; });
    modal.close();
  }

  /** Command. Arrow keys and Enter move between cells like a spreadsheet. @param {KeyboardEvent} e @param {number} r @param {number} c */
  function keydown(e, r, c) {
    const moves = {ArrowUp: [-1, 0], ArrowDown: [1, 0], Enter: [e.shiftKey ? -1 : 1, 0]};
    const move = moves[e.key];
    if (!move) return;
    const next = e.currentTarget.closest(".sheet").querySelector(`[data-rc="${r + move[0]},${c + move[1]}"]`);
    if (!next) return;
    e.preventDefault();
    next.focus();
    next.select();
  }
</script>

<Modal bind:this={modal} title="Chart data" class="wide" onclose={() => { elementDialogs.chart = null; source = null; }}>
  {#if source}
    <div class="layout">
      <div class="sheet-column">
        <div class="sheet" role="grid" aria-label="Chart data" style:--series={grid[0].length - 1}>
          <div class="sheet-row" role="row">
            <span class="corner" role="columnheader">Category</span>
            {#each grid[0].slice(1) as _, j}
              <span class="series-head" role="columnheader">
                <input class="cell head" data-rc="0,{j + 1}" aria-label="Series {j + 1} name" bind:value={grid[0][j + 1]} onpaste={e => paste(e, 0, j + 1)} onkeydown={e => keydown(e, 0, j + 1)} />
                <button class="remove" type="button" aria-label="Remove series {j + 1}" disabled={grid[0].length <= 2} onclick={() => removeSeries(j + 1)}><iconify-icon icon="mdi:close"></iconify-icon></button>
              </span>
            {/each}
          </div>
          {#each grid.slice(1) as row, i}
            <div class="sheet-row" role="row">
              {#each row as _, j}
                <span class="cell-wrap" role="gridcell">
                  <input class="cell" class:category={j === 0} data-rc="{i + 1},{j}" aria-label={j === 0 ? `Category ${i + 1}` : `${grid[0][j] || `Series ${j}`}, ${row[0] || `category ${i + 1}`}`}
                    inputmode={j === 0 ? "text" : "decimal"} onfocus={e => e.currentTarget.select()} bind:value={grid[i + 1][j]} onpaste={e => paste(e, i + 1, j)} onkeydown={e => keydown(e, i + 1, j)} />
                </span>
              {/each}
              <button class="remove row-remove" type="button" aria-label="Remove category {i + 1}" disabled={grid.length <= 2} onclick={() => removeRow(i + 1)}><iconify-icon icon="mdi:close"></iconify-icon></button>
            </div>
          {/each}
        </div>
        <p class="hint">Paste cells from a spreadsheet into any cell. The first row names the series, the first column the categories.</p>
      </div>
      <div class="side">
        <div class="types" role="radiogroup" aria-label="Chart type">
          {#each CHART_TYPES as t}
            <button type="button" class="type-tile" class:on={chartType === t.value} role="radio" aria-checked={chartType === t.value} onclick={() => chartType = t.value}>
              <iconify-icon icon={t.icon}></iconify-icon><span>{t.label}</span>
            </button>
          {/each}
        </div>
        <div class="preview-host" bind:this={previewHost}>{#if previewWidth}<ChartPreview el={preview} deck={app.deck} width={previewWidth} />{/if}</div>
      </div>
    </div>
  {/if}
  {#snippet start()}
    <button class="theme-control" type="button" use:squares={{min: 3}} onclick={addRow}><iconify-icon icon="mdi:table-row-plus-after"></iconify-icon>Add row</button>
    <button class="theme-control" type="button" use:squares={{min: 3}} onclick={addSeries}><iconify-icon icon="mdi:table-column-plus-after"></iconify-icon>Add series</button>
  {/snippet}
  {#snippet actions()}<button class="theme-control bar-primary" type="button" use:squares={{min: 2}} onclick={apply}>Apply</button>{/snippet}
</Modal>

<style>
  .layout { display: flex; gap: var(--space-large); height: var(--dialog-tall); min-height: var(--zero); }
  .sheet-column { flex: 1; min-width: var(--zero); display: flex; flex-direction: column; gap: var(--space-small); }
  .sheet { overflow: auto; flex: 0 1 auto; min-height: var(--zero); align-self: flex-start; max-width: var(--full); }
  .sheet-row { display: flex; }
  .sheet-row + .sheet-row { margin-top: calc(-1 * var(--line-width)); }
  .corner, .series-head, .cell-wrap { position: relative; display: flex; width: var(--data-cell-width); height: calc(var(--toolbar-height) * 3 / 4); flex: none; border: var(--line-width) solid var(--line); margin-left: calc(-1 * var(--line-width)); background: var(--raised); }
  .corner, .series-head { background: var(--panel); }
  .corner { align-items: center; padding: var(--zero) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .sheet-row > :first-child { margin-left: var(--zero); }
  .cell { flex: 1; min-width: var(--zero); border: var(--zero); outline: none; background: transparent; color: var(--text); padding: var(--zero) var(--text-inset); font: inherit; font-family: var(--font-code); text-align: right; }
  .cell.category, .cell.head { font-family: var(--font-interface); text-align: left; }
  .cell.head { font-weight: 600; }
  .cell-wrap:focus-within, .series-head:focus-within { z-index: var(--sticky-layer); border-color: var(--accent); }
  .remove { display: grid; place-items: center; width: calc(var(--toolbar-height) * 3 / 4); min-height: var(--zero); padding: var(--zero); border: var(--zero); background: transparent; color: var(--muted); cursor: pointer; flex: none; }
  .remove:hover:not(:disabled) { color: var(--color-error); }
  .remove:disabled { visibility: hidden; }
  .series-head .remove { width: calc(var(--toolbar-height) / 2); }
  .hint { margin: var(--zero); color: var(--muted); font-size: var(--font-size-small); }
  .side { width: var(--preview-width); display: flex; flex-direction: column; gap: var(--space-medium); flex: none; }
  .types { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-small); }
  .type-tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-small); height: calc(2 * var(--toolbar-height)); border: var(--line-width) solid var(--line); background: var(--raised); color: var(--text); cursor: pointer; }
  .type-tile:hover { border-color: var(--strong-line); background: var(--hover); }
  .type-tile.on { border-color: var(--accent); color: var(--accent); box-shadow: inset 0 0 0 var(--line-width) var(--accent); }
  .type-tile iconify-icon { width: var(--icon-glyph); height: var(--icon-glyph); font-size: var(--icon-glyph); }
  .preview-host { width: var(--full); }
</style>
