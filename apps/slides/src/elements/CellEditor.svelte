<!--
  CellEditor — types into one table cell in place: the text agent's TextBodyEditor on the cell's text body, sitting on
  the cell's box inside the table (rotation included). The canvas mounts it in its world layer (slide units) beside the
  shape text editor; it shows while a cell of the selected table is being typed into (table-edit.svelte.js).
  Tab / Shift+Tab move to the next / previous cell (Tab in the last cell adds a row). A row grows to fit its text.
-->
<script>
  import {app, editableElements, edit} from "../lib/state/app.svelte.js";
  import {findElement} from "../lib/model/deck.js";
  import {drawnElement} from "../canvas/commands.svelte.js";
  import {measureHeight} from "../lib/text/richtext.js";
  import TextBodyEditor from "../lib/text/TextBodyEditor.svelte";
  import {cellBoxes, cellLook, styledBody, resizeRow, emptyBody} from "./table-model.js";
  import {tableEdit, editingCellOf, moveCell, endCellEditing} from "./table-edit.svelte.js";

  const shown = $derived(tableEdit.id && editingCellOf(tableEdit.id) ? drawnElement(tableEdit.id) : null);
  const live = $derived(shown ? findElement(editableElements(), shown.id) : null);
  const box = $derived(shown ? cellBoxes(shown).find(b => b.r === tableEdit.cell.r && b.c === tableEdit.cell.c) : null);
  const cell = $derived(box ? live?.rows[box.r]?.cells[box.c] : null);
  const view = $derived(cell?.text ? {...styledBody(cell.text, cellLook(shown, box.r, box.c)), autofit: "resize"} : null);  // "resize": the editor asks refit() to grow the row

  /** Command (inside an edit). Grow the cell's last row so its text fits (rows never shrink while typing). */
  function refit() {
    const needed = measureHeight(view, box.w, app.deck.theme);
    if (needed > box.h + 0.5) {
      const {heights, h} = resizeRow(live, box.r1, needed - box.h);
      live.rows.forEach((row, k) => { row.h = heights[k]; });
      live.h = h;
    }
  }

  /** Command. Tab and Shift+Tab move between cells (caught before the text editor's own Tab, which indents). @param {KeyboardEvent} e */
  function keydown(e) {
    if (e.key !== "Tab" || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    moveCell(e.shiftKey ? -1 : 1);
  }

  /** Command. Make sure an empty cell has a text body to type into. */
  $effect(() => {
    if (shown && box && live && !live.rows[box.r].cells[box.c].text) edit("Add text", () => { live.rows[box.r].cells[box.c].text = emptyBody(null); });
  });
</script>

{#if shown && box && view}
  <div class="cell-editor" style:left="{shown.x}px" style:top="{shown.y}px" style:width="{shown.w}px" style:height="{shown.h}px" style:transform={shown.rot ? `rotate(${shown.rot}deg)` : null}>
    <!-- svelte-ignore a11y_no_static_element_interactions (Only catches Tab on its way to the text box inside, which is the interactive element.) -->
    <div class="cell-box" style:left="{box.x}px" style:top="{box.y}px" style:width="{box.w}px" style:height="{box.h}px" onkeydowncapture={keydown}>
      {#key `${box.r},${box.c}`}
        <TextBodyEditor body={cell.text} {view} theme={app.deck.theme} {refit} onexit={endCellEditing} start={tableEdit.start} label="Cell text, row {box.r + 1}, column {box.c + 1}" />
      {/key}
    </div>
  </div>
{/if}

<style>
  .cell-editor { position: absolute; transform-origin: 50% 50%; z-index: var(--sticky-layer); pointer-events: none; }
  .cell-box { position: absolute; pointer-events: auto; }
</style>
