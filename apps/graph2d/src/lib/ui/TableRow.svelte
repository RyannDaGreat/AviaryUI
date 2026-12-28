<!--
  TableRow — a table of values. The first column is x; every other column is a series of points that can be dragged on the
  graph. A header can be a name (x_1) or an expression over other columns (y_1^2). Cells hold numbers or expressions. A new
  empty row is always at the bottom: typing in it adds the next one.
-->
<script>
  import {graph, makeTable} from "../state/doc.svelte.js";
  import {nextColor, inkForMode} from "../state/palette.js";
  import {prefs} from "../state/prefs.svelte.js";
  import {reorder} from "../../aviary/javascript/reorder.js";

  let {item, info, index, selected, onselect, onremove, onstyle, grip} = $props();
  const rowCount = $derived(item.columns[0].values.length);
  const dark = $derived(prefs.mode === "dark");

  /** Command. Sets one cell; typing in the last row adds a fresh empty row (one undo step per burst). */
  function setCell(column, row, text) {
    graph.record(`cell:${item.id}`);
    item.columns[column].values[row] = text;
    if (row === rowCount - 1 && text.trim()) for (const c of item.columns) c.values.push("");
  }
  /** Command. Sets a column header (its name or expression). */
  function setHeader(column, latex) {
    graph.record(`header:${item.id}`);
    item.columns[column].latex = latex;
  }
  /** Command. Adds a column named after its position. */
  function addColumn() {
    graph.record();
    const made = makeTable(nextColor(graph.colorCount()), [{latex: "z", values: []}, {latex: `y_${item.columns.length}`, values: Array(rowCount).fill("")}]);
    item.columns.push(made.columns[1]);
  }
  /** Command. Removes a column (the x column and one series stay). */
  function removeColumn(column) {
    graph.record();
    item.columns.splice(column, 1);
  }
  /** Command. Removes a row from every column. */
  function removeRow(row) {
    graph.record();
    for (const c of item.columns) c.values.splice(row, 1);
    if (!item.columns[0].values.length) for (const c of item.columns) c.values.push("");
  }
  /** Command. Shows or hides a series. */
  function toggle(column) {
    graph.record();
    item.columns[column].hidden = !item.columns[column].hidden;
  }
</script>

<article class="row" class:selected data-row={item.id} aria-label="Table {index + 1}">
  <div class="gutter" use:reorder={grip}><iconify-icon icon="mdi:table"></iconify-icon></div>
  <div class="body">
    <div class="grid" style:--columns={item.columns.length}>
      {#each item.columns as column, c (column.id)}
        <div class="head" class:first={c === 0}>
          {#if c > 0}
            <button class="dot" type="button" style:--ink={inkForMode(column.color, dark, "var(--text)")} aria-pressed={!column.hidden} aria-label={column.hidden ? "Show points" : "Hide points"} onclick={() => toggle(c)}></button>
          {/if}
          <input class="plain" value={column.latex} aria-label="Column {c + 1} name" onfocus={onselect} oninput={event => setHeader(c, event.currentTarget.value)} />
          {#if c > 0}
            <button class="tool" type="button" aria-label="Style of column {c + 1}" onclick={() => onstyle(column.id)}><iconify-icon icon="mdi:palette-outline"></iconify-icon></button>
          {/if}
          {#if item.columns.length > 2 && c > 0}
            <button class="tool" type="button" aria-label="Delete column {c + 1}" onclick={() => removeColumn(c)}><iconify-icon icon="mdi:close"></iconify-icon></button>
          {/if}
        </div>
      {/each}
      {#each item.columns[0].values as _, r}
        {#each item.columns as column, c (column.id)}
          <div class="cell"><input class="plain" value={column.values[r]} aria-label="Row {r + 1}, column {c + 1}" onfocus={onselect} oninput={event => setCell(c, r, event.currentTarget.value)} /></div>
        {/each}
      {/each}
    </div>
    <div class="actions">
      <button class="offer" type="button" onclick={addColumn}><iconify-icon icon="mdi:table-column-plus-after"></iconify-icon>Column</button>
      <button class="offer" type="button" onclick={() => removeRow(rowCount - 2 >= 0 ? rowCount - 2 : 0)}><iconify-icon icon="mdi:table-row-remove"></iconify-icon>Last row</button>
    </div>
    {#if info.error}<p class="info error" role="alert">{info.error}</p>{/if}
  </div>
  <button class="tool corner" type="button" aria-label="Delete row" onclick={onremove}><iconify-icon icon="mdi:close"></iconify-icon></button>
</article>

<style>
  .row { display: flex; background: var(--panel); border-bottom: var(--line-width) solid var(--line); }
  .row.selected { background: var(--selection); }
  .gutter { width: var(--gutter-width); flex: none; display: grid; place-items: start center; padding-top: calc((var(--row-height) - var(--icon-size)) / 2); color: var(--muted); }
  .body { flex: 1; min-width: var(--zero); }
  .grid { display: grid; grid-template-columns: repeat(var(--columns), minmax(var(--zero), 1fr)); border-top: var(--line-width) solid var(--line); border-left: var(--line-width) solid var(--line); margin-right: var(--space-small); margin-top: var(--space-small); }
  .head, .cell { height: var(--row-height); border-right: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line); display: flex; align-items: center; min-width: var(--zero); }
  .head { background: color-mix(in srgb, var(--text) 5%, transparent); }
  .head input { font-weight: 600; }
  .cell input { text-align: right; }
  .dot { flex: none; width: calc(var(--dot-size) * 0.8); height: calc(var(--dot-size) * 0.8); margin-left: var(--space-small); border-radius: var(--full); border: var(--dot-ring) solid var(--ink); background: var(--ink); padding: var(--zero); cursor: pointer; }
  .dot[aria-pressed="false"] { background: transparent; }
  .tool { width: var(--row-tool-size); height: var(--row-tool-size); flex: none; display: grid; place-items: center; background: transparent; border: var(--zero); color: var(--muted); cursor: pointer; opacity: var(--opacity-idle); }
  .tool:hover { background: var(--hover); color: var(--text); opacity: 1; }
  .tool iconify-icon { transform: none; width: var(--icon-size); height: var(--icon-size); }
  .corner { margin-top: calc((var(--math-min-height) - var(--row-tool-size)) / 2); }
  .actions { display: flex; gap: var(--space-small); padding: var(--space-small) var(--zero); }
  .offer { display: inline-flex; align-items: center; gap: var(--space-small); background: transparent; border: var(--line-width) solid var(--line); color: var(--muted); cursor: pointer; padding: var(--poi-pill-padding); height: var(--row-tool-size); font-size: var(--font-size-small); }
  .offer:hover { background: var(--hover); border-color: var(--strong-line); color: var(--text); }
  .info { margin: var(--zero); padding: var(--zero) var(--space-medium) var(--space-small) var(--zero); font-size: var(--row-note-size); }
  .info.error { color: var(--color-error); }
</style>
