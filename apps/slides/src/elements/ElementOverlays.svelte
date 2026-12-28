<!--
  ElementOverlays — the canvas's handles for element kinds (mounted by Canvas.svelte over the slide, in screen pixels):
  - the yellow adjustment diamond of a shape whose preset has an adjustment (rounded corners, arrow shaft, star depth…):
    drag it to change `adj`, one undo step;
  - for the one selected table: the caret's cell and the selected block of cells, and grab strips on the inner column and
    row borders (drag to resize). A click on the selected table puts the caret in the cell under the pointer; while a
    cell is being typed into, a press on another cell moves the caret there, a drag across cells (or Shift+click)
    selects a block for merging and filling; Delete then empties the block's cells, Escape drops it.
  Props: selected (drawn selection), active (handles may show: no tool, crop or drag in progress).
-->
<script>
  import {app, beginGesture, endGesture} from "../lib/state/app.svelte.js";
  import {viewport} from "../canvas/view.svelte.js";
  import {liveElement, afterGeometry} from "../canvas/commands.svelte.js";
  import {rotatePoint, centerOf} from "../lib/model/geometry.js";
  import {adjHandlePoint, adjFromPoint} from "../lib/model/shapes.js";
  import {edges, resizeCol, resizeRow, cellBoxes} from "./table-model.js";
  import {tableEdit, editCell, editingCellOf, endCellEditing, clearTableEdit, clearCells} from "./table-edit.svelte.js";
  import {isTyping} from "../aviary/javascript/commands.js";

  let {selected = [], active = true} = $props();
  let svg = $state();
  const ADJ = 5;  // px: half the adjustment diamond's diagonal, a little smaller than a resize handle so the two read apart
  const GRAB = 7;  // px: width of the invisible strip along a table border that grabs it
  const DRAG_PX = 3;  // pointer travel before a press is a drag, as on the canvas

  const single = $derived(selected.length === 1 ? selected[0] : null);
  const knob = $derived(active && single?.type === "shape" && !single.locked && app.editingTextId !== single.id ? adjHandlePoint(single) : null);
  const table = $derived(single?.type === "table" ? single : null);

  $effect(() => {  // the cell state belongs to the selected table only
    if (tableEdit.id && tableEdit.id !== table?.id) clearTableEdit();
  });

  /** Query (reads the viewport). A slide point in canvas pixels, on a pixel centre so one-pixel lines stay crisp. */
  function toScreen(p) {
    return {x: Math.round(p.x * viewport.zoom + viewport.panX) + 0.5, y: Math.round(p.y * viewport.zoom + viewport.panY) + 0.5};
  }

  /** Query. A pointer event's position in slide units. @param {PointerEvent} e */
  function toSlide(e) {
    const r = svg.getBoundingClientRect();
    return {x: (e.clientX - r.left - viewport.panX) / viewport.zoom, y: (e.clientY - r.top - viewport.panY) / viewport.zoom};
  }

  /** Pure function. A point of an element's unrotated box (from its top-left) in slide units. */
  function boxToSlide(el, x, y) {
    return rotatePoint({x: el.x + x, y: el.y + y}, centerOf(el), el.rot ?? 0);
  }

  /** Pure function. A slide point in an element's unrotated box (from its top-left). */
  function slideToBox(el, p) {
    const q = rotatePoint(p, centerOf(el), -(el.rot ?? 0));
    return {x: q.x - el.x, y: q.y - el.y};
  }

  /** Query (reads the viewport). A rectangle of the element's box as an SVG points list in canvas pixels. */
  function rectPoints(el, x, y, w, h) {
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([px, py]) => toScreen(boxToSlide(el, px, py))).map(p => `${p.x},${p.y}`).join(" ");
  }

  /**
   * Command. Follow one pointer until release: move(ev) after it travels past the drag threshold, up(ev, moved).
   */
  function track(e, move, up) {
    const id = e.pointerId, x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    const onMove = ev => {
      if (ev.pointerId !== id) return;
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_PX) return;
      moved = true;
      move(ev);
    };
    const onUp = ev => {
      if (ev.pointerId !== id) return;
      removeEventListener("pointermove", onMove); removeEventListener("pointerup", onUp); removeEventListener("pointercancel", onUp);
      up(ev, moved);
    };
    addEventListener("pointermove", onMove); addEventListener("pointerup", onUp); addEventListener("pointercancel", onUp);
  }

  /** Command. Drag the adjustment diamond. */
  function dragKnob(e) {
    e.stopPropagation();
    if (e.button !== 0) return;
    const el = $state.snapshot(single);
    beginGesture("Adjust shape");
    track(e, ev => { liveElement(el.id).adj = adjFromPoint(el, toSlide(ev)); }, () => endGesture());
  }

  /**
   * Command. Drag a table border: an inner column border trades width between its columns; a row's bottom border
   * changes that row's height (and the table's).
   *
   * @param {PointerEvent} e
   * @param {"col"|"row"} kind
   * @param {number} i - the column or row before the border
   */
  function dragBorder(e, kind, i) {
    e.stopPropagation();
    if (e.button !== 0) return;
    endCellEditing();
    const el = $state.snapshot(table), p0 = slideToBox(el, toSlide(e));
    beginGesture(kind === "col" ? "Resize column" : "Resize row");
    track(e, ev => {
      const p = slideToBox(el, toSlide(ev)), live = liveElement(el.id);
      if (kind === "col") live.cols = resizeCol(el, i, p.x - p0.x);
      else {
        const {heights, h} = resizeRow(el, i, p.y - p0.y);
        live.rows.forEach((row, k) => { row.h = heights[k]; });
        live.h = h;
        afterGeometry();
      }
    }, () => endGesture());
  }

  /** Query. The cell of the selected table drawn under a client point, or null. */
  function cellUnder(x, y) {
    const node = document.elementsFromPoint(x, y).find(n => n.matches?.(".world [data-cell]"));
    if (!node || node.closest("[data-id]")?.dataset.id !== table?.id) return null;
    const [r, c] = node.dataset.cell.split(",").map(Number);
    return {r, c};
  }

  /**
   * Command. Presses on the selected table's cells (window capture phase, before the canvas sees them). While a cell is
   * typed into, or with Shift and a caret cell, the press is the table's own: caret moves, drag or Shift selects a block.
   * Otherwise the canvas selects and moves as usual, and a release without movement puts the caret in the cell.
   *
   * @param {PointerEvent} e
   */
  function pressCapture(e) {
    if (!table || e.button !== 0) return;
    if (e.target.closest?.(".cell-editor") && editingCellOf(table.id)) {  // a drag that starts in the cell being typed in selects text, until it leaves the cell: then it selects cells
      const id = table.id, from = {...tableEdit.cell};
      track(e, ev => {
        const over = cellUnder(ev.clientX, ev.clientY);
        if (!over || (over.r === from.r && over.c === from.c && !tableEdit.range)) return;
        endCellEditing();
        window.getSelection()?.removeAllRanges();
        Object.assign(tableEdit, {id, cell: from, range: {r0: from.r, c0: from.c, r1: over.r, c1: over.c}});
      }, () => {});
      return;
    }
    if (e.target.closest?.(".text-edit-host")) return;
    const cell = cellUnder(e.clientX, e.clientY);
    if (!cell || !e.target.closest?.(".world")) return;
    const id = table.id;
    if (editingCellOf(id) || (e.shiftKey && tableEdit.id === id && tableEdit.cell)) {
      e.stopPropagation();
      e.preventDefault();
      if (e.shiftKey && tableEdit.cell) { endCellEditing(); tableEdit.range = {r0: tableEdit.cell.r, c0: tableEdit.cell.c, r1: cell.r, c1: cell.c}; return; }
      track(e, ev => {
        const over = cellUnder(ev.clientX, ev.clientY);
        if (!over || (over.r === cell.r && over.c === cell.c && !tableEdit.range)) return;
        endCellEditing();
        Object.assign(tableEdit, {id, cell, range: {r0: cell.r, c0: cell.c, r1: over.r, c1: over.c}});
      }, (ev, moved) => { if (!moved || !tableEdit.range) editCell(id, cell.r, cell.c, {clientX: ev.clientX, clientY: ev.clientY}); });
      return;
    }
    if (app.tool || app.selection.length !== 1) return;
    track(e, () => {}, (ev, moved) => {
      if (!moved && app.selection.length === 1 && app.selection[0] === id) editCell(id, cell.r, cell.c, {clientX: ev.clientX, clientY: ev.clientY});
    });
  }

  /**
   * Command. With a block of cells selected, Delete and Backspace empty those cells (window capture phase, before the
   * canvas's Delete, which would remove the whole table); Escape drops the block.
   *
   * @param {KeyboardEvent} e
   */
  function keyCapture(e) {
    if (!table || tableEdit.id !== table.id || !tableEdit.range || isTyping(e.target) || document.querySelector("dialog[open]")) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); clearCells(); }
    else if (e.key === "Escape") { e.preventDefault(); tableEdit.range = null; }
  }

  $effect(() => {
    if (!table) return;
    addEventListener("pointerdown", pressCapture, true);
    addEventListener("keydown", keyCapture, true);
    return () => { removeEventListener("pointerdown", pressCapture, true); removeEventListener("keydown", keyCapture, true); };
  });

  const xs = $derived(table ? edges(table.cols, table.w) : []);
  const ys = $derived(table ? edges(table.rows.map(r => r.h), table.h) : []);
  const caretBox = $derived(table && tableEdit.id === table.id && tableEdit.cell && !tableEdit.range ? cellBoxes(table).find(b => b.r === tableEdit.cell.r && b.c === tableEdit.cell.c) : null);
  const rangeBox = $derived.by(() => {
    if (!table || tableEdit.id !== table.id || !tableEdit.range) return null;
    const {r0, c0, r1, c1} = tableEdit.range;
    const [ra, rb, ca, cb] = [Math.min(r0, r1), Math.max(r0, r1), Math.min(c0, c1), Math.max(c0, c1)];
    return {x: xs[ca], y: ys[ra], w: xs[cb + 1] - xs[ca], h: ys[rb + 1] - ys[ra]};
  });
</script>

<svg class="element-overlays" bind:this={svg} aria-hidden="true">
  {#if table && active}
    {#if rangeBox}<polygon class="range" points={rectPoints(table, rangeBox.x, rangeBox.y, rangeBox.w, rangeBox.h)} />{/if}
    {#if caretBox && !editingCellOf(table.id)}<polygon class="caret-cell" points={rectPoints(table, caretBox.x, caretBox.y, caretBox.w, caretBox.h)} />{/if}
    {#if !table.locked}
      {#each xs.slice(1, -1) as x, i}
        {@const a = toScreen(boxToSlide(table, x, 0))}
        {@const b = toScreen(boxToSlide(table, x, table.h))}
        <line class="grab col" role="presentation" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke-width={GRAB} onpointerdown={e => dragBorder(e, "col", i)} />
      {/each}
      {#each ys.slice(1, -1) as y, i}
        {@const a = toScreen(boxToSlide(table, 0, y))}
        {@const b = toScreen(boxToSlide(table, table.w, y))}
        <line class="grab row" role="presentation" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke-width={GRAB} onpointerdown={e => dragBorder(e, "row", i)} />
      {/each}
    {/if}
  {/if}
  {#if knob}
    {@const p = toScreen(knob)}
    <rect class="knob" role="presentation" x={-ADJ} y={-ADJ} width={2 * ADJ} height={2 * ADJ} transform="translate({p.x} {p.y}) rotate(45)" onpointerdown={dragKnob} />
  {/if}
</svg>

<style>
  .element-overlays { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); pointer-events: none; overflow: visible; }
  .knob { fill: var(--adjust-handle); stroke: var(--adjust-handle-line); stroke-width: var(--line-width); pointer-events: all; cursor: pointer; vector-effect: non-scaling-stroke; }
  .grab { stroke: transparent; pointer-events: stroke; }
  .grab.col { cursor: col-resize; }
  .grab.row { cursor: row-resize; }
  .grab:hover { stroke: var(--table-grab); }
  .caret-cell { fill: none; stroke: var(--accent); stroke-width: calc(2 * var(--line-width)); }
  .range { fill: var(--marquee-fill); stroke: var(--accent); stroke-width: calc(2 * var(--line-width)); }
</style>
