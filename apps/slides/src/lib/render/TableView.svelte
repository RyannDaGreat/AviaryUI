<!--
  TableView — a table element: each drawn cell (merged cells span their columns and rows) is a text body on its fill,
  under one SVG of grid lines styled by the table's style preset (src/elements/table-model.js). Header row, banded rows
  and first column take their fill, text colour and weight from the preset; a cell's own fill wins. Fills are drawn
  first (each reaching one unit under its neighbours, so no seam shows), then the cells' text. Cells carry
  data-cell="r,c" so the editor can tell which one was clicked.
-->
<script>
  import {getContext} from "svelte";
  import {cssFill} from "./paint.js";
  import {resolveColor} from "../model/themes.js";
  import {app} from "../state/app.svelte.js";
  import {cellBoxes, cellLook, tableLines, styledBody} from "../../elements/table-model.js";
  import {tableEdit} from "../../elements/table-edit.svelte.js";
  import TextBody from "./TextBody.svelte";

  let {el} = $props();
  const ctx = getContext("slide");
  const boxes = $derived(cellBoxes(el));
  const lines = $derived(tableLines(el));
  const SEAM = 1;  // slide units each fill reaches under its right and lower neighbours, so no background shows through the anti-aliased seam between cells
  const editingCell = $derived(ctx.mode === "edit" && app.editingTextId === el.id && tableEdit.id === el.id ? tableEdit.cell : null);  // its text is drawn by the cell editor meanwhile
</script>

<div class="table">
  {#each boxes as b (`${b.r},${b.c}`)}
    {@const cell = el.rows[b.r].cells[b.c]}
    {@const look = cellLook(el, b.r, b.c)}
    {#if cell.fill || look.fill}
      <div class="fill" style:left="{b.x}px" style:top="{b.y}px" style:width="{b.w + (b.c1 < el.cols.length - 1 ? SEAM : 0)}px" style:height="{b.h + (b.r1 < el.rows.length - 1 ? SEAM : 0)}px"
        style:background={cell.fill ? cssFill(cell.fill, ctx.theme, ctx.assets) : resolveColor(look.fill, ctx.theme)}></div>
    {/if}
  {/each}
  {#each boxes as b (`${b.r},${b.c}`)}
    {@const cell = el.rows[b.r].cells[b.c]}
    {@const look = cellLook(el, b.r, b.c)}
    <div class="cell" data-cell="{b.r},{b.c}" style:left="{b.x}px" style:top="{b.y}px" style:width="{b.w}px" style:height="{b.h}px">
      {#if cell.text}<TextBody el={{w: b.w, h: b.h, id: editingCell?.r === b.r && editingCell?.c === b.c ? el.id : undefined}} body={styledBody(cell.text, look)} />{/if}
    </div>
  {/each}
  <svg class="lines" width={el.w} height={el.h} aria-hidden="true">
    {#each lines as l}<line x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={resolveColor(l.color, ctx.theme)} stroke-width={l.width} stroke-linecap="square" />{/each}
  </svg>
</div>

<style>
  .table { position: absolute; inset: var(--zero); }
  .cell, .fill { position: absolute; }
  .cell { overflow: hidden; }
  .lines { position: absolute; inset: var(--zero); overflow: visible; pointer-events: none; }
</style>
