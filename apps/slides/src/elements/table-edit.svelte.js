/**
 * Table editing: which cell of the selected table has the caret (or which range is selected), and every table command
 * (rows, columns, merge, split, fills, style). The canvas overlay (TableOverlay), the cell editor (CellEditor), the
 * Format pane's Table section and the Insert tab call these, so each action exists once.
 *
 * Typing in a cell uses the text editor (src/lib/text/TextBodyEditor.svelte) on the cell's text body. While a cell is
 * being typed into, app.editingTextId is the table's id: the canvas then treats the table like a shape being edited
 * (keys go to the text, a click elsewhere ends it) and the text formatting commands act on the cell.
 */
import {app, edit, selectedElements} from "../lib/state/app.svelte.js";
import {liveElement} from "../canvas/commands.svelte.js";
import {textSession} from "../lib/text/session.svelte.js";
import {insertRow, deleteRow, insertCol, deleteCol, mergeCells, splitCell, nextCell, expandRange, spanMap, edges, emptyBody} from "./table-model.js";
import {removeElements} from "../canvas/commands.svelte.js";

/**
 * - id: the table the cell state belongs to (null: none)
 * - cell: {r, c} the cell with the caret (or the last one clicked), or null
 * - range: {r0, c0, r1, c1} a selected block of cells (drag or Shift+click), or null
 * - start: where the click that opened the cell editor landed {clientX, clientY}, or null
 */
export const tableEdit = $state({id: null, cell: null, range: null, start: null});

/** Query. The one selected table (live element), or null. @returns {object|null} */
export function selectedTable() {
  const sel = selectedElements();
  return sel.length === 1 && sel[0].type === "table" ? sel[0] : null;
}

/** Query. Whether a cell of table `id` is being typed into. @param {string} id @returns {boolean} */
export function editingCellOf(id) {
  return app.editingTextId === id && tableEdit.id === id && Boolean(tableEdit.cell);
}

/**
 * Command. Put the caret in cell (r, c) of table `id`, selecting the table and opening the cell editor.
 *
 * @param {string} id
 * @param {number} r
 * @param {number} c
 * @param {{clientX: number, clientY: number}|"all"|null} [start] - where the caret goes (a click point, all text, or the end)
 */
export function editCell(id, r, c, start = null) {
  textSession.editor?.endTyping();
  app.selection = [id];
  Object.assign(tableEdit, {id, cell: {r, c}, range: null, start});
  app.editingTextId = id;
}

/** Command. Forget the cell state (the table was deselected). */
export function clearTableEdit() {
  Object.assign(tableEdit, {id: null, cell: null, range: null, start: null});
}

/**
 * Command. Tab / Shift+Tab: move the caret to the next or previous cell; Tab in the last cell adds a row first.
 *
 * @param {number} dir - 1 or -1
 */
export function moveCell(dir) {
  const live = selectedTable();
  if (!live || !tableEdit.cell) return;
  const el = $state.snapshot(live), {r, c} = tableEdit.cell;
  let next = nextCell(el, r, c, dir);
  if (!next && dir > 0) {
    edit("Add row", () => Object.assign(liveElement(el.id), insertRow(el, el.rows.length, el.rows.length - 1)));
    next = {r: el.rows.length, c: 0};
  }
  if (next) editCell(el.id, next.r, next.c, "all");
}

/**
 * Query. The block of cells a command acts on: the selected range, else the caret's cell (its whole merge), else null.
 *
 * @param {object} el - the table
 * @returns {{r0: number, c0: number, r1: number, c1: number}|null}
 */
export function targetRange(el) {
  if (tableEdit.id !== el.id) return null;
  if (tableEdit.range) return expandRange(el.rows, tableEdit.range);
  if (!tableEdit.cell) return null;
  const {r, c} = tableEdit.cell;
  return expandRange(el.rows, {r0: r, c0: c, r1: r, c1: c});
}

/**
 * Command. Apply a change to the selected table: patch(el) returns the keys to replace (one undo step).
 *
 * @param {string} label
 * @param {(el: object) => object} patch
 */
function change(label, patch) {
  const el = selectedTable();
  if (!el) return;
  edit(label, () => Object.assign(liveElement(el.id), patch($state.snapshot(el))));
}

/**
 * Command. Insert a row above or below the target (the last row when no cell is chosen).
 *
 * @param {"above"|"below"} where
 */
export function insertRowAt(where) {
  const el = selectedTable();
  if (!el) return;
  const range = targetRange(el) ?? {r0: el.rows.length - 1, r1: el.rows.length - 1};
  const at = where === "above" ? range.r0 : range.r1 + 1;
  change(where === "above" ? "Insert row above" : "Insert row below", t => insertRow(t, at, where === "above" ? range.r0 : range.r1));
  if (tableEdit.cell && where === "above") tableEdit.cell = {...tableEdit.cell, r: tableEdit.cell.r + 1};
  tableEdit.range = null;
}

/**
 * Command. Insert a column left or right of the target (the last column when no cell is chosen).
 *
 * @param {"left"|"right"} where
 */
export function insertColAt(where) {
  const el = selectedTable();
  if (!el) return;
  const range = targetRange(el) ?? {c0: el.cols.length - 1, c1: el.cols.length - 1};
  const at = where === "left" ? range.c0 : range.c1 + 1;
  change(where === "left" ? "Insert column left" : "Insert column right", t => insertCol(t, at, where === "left" ? range.c0 : range.c1));
  if (tableEdit.cell && where === "left") tableEdit.cell = {...tableEdit.cell, c: tableEdit.cell.c + 1};
  tableEdit.range = null;
}

/** Command. Delete the target's rows (the whole table when they are all of it). */
export function deleteRows() {
  const el = selectedTable();
  const range = el && targetRange(el);
  if (!range) return;
  if (range.r1 - range.r0 + 1 >= el.rows.length) { deleteTable(); return; }
  endCellEditing();
  change("Delete rows", t => { let out = t; for (let r = range.r1; r >= range.r0; r--) out = {...out, ...deleteRow(out, r)}; return {rows: out.rows, h: out.h}; });
  tableEdit.cell = {r: Math.min(range.r0, selectedTable().rows.length - 1), c: range.c0};
  tableEdit.range = null;
}

/** Command. Delete the target's columns (the whole table when they are all of it). */
export function deleteCols() {
  const el = selectedTable();
  const range = el && targetRange(el);
  if (!range) return;
  if (range.c1 - range.c0 + 1 >= el.cols.length) { deleteTable(); return; }
  endCellEditing();
  change("Delete columns", t => { let out = t; for (let c = range.c1; c >= range.c0; c--) out = {...out, ...deleteCol(out, c)}; return {rows: out.rows, cols: out.cols, w: out.w}; });
  tableEdit.cell = {r: range.r0, c: Math.min(range.c0, selectedTable().cols.length - 1)};
  tableEdit.range = null;
}

/** Command. Delete the selected table. */
export function deleteTable() {
  const el = selectedTable();
  if (!el) return;
  app.editingTextId = null;
  edit("Delete table", () => removeElements([el.id]));
  app.selection = [];
  clearTableEdit();
}

/** Query. Whether the target block can be merged (more than one cell). @returns {boolean} */
export function canMerge() {
  const el = selectedTable(), range = el && targetRange(el);
  return Boolean(range && (range.r1 > range.r0 || range.c1 > range.c0) && tableEdit.range);
}

/** Query. Whether the caret's cell is a merged one that can be split. @returns {boolean} */
export function canSplit() {
  const el = selectedTable();
  if (!el || tableEdit.id !== el.id || !tableEdit.cell) return false;
  const [r, c] = spanMap(el.rows)[tableEdit.cell.r]?.[tableEdit.cell.c] ?? [];
  const cell = el.rows[r]?.cells[c];
  return Boolean(cell && ((cell.colSpan ?? 1) > 1 || (cell.rowSpan ?? 1) > 1));
}

/** Command. Empty the texts of the selected block of cells (Delete with a block selected), one undo step. */
export function clearCells() {
  const el = selectedTable(), range = el && targetRange(el);
  if (!range) return;
  change("Clear cells", t => ({rows: t.rows.map((row, r) => ({...row, cells: row.cells.map((cell, c) => (r >= range.r0 && r <= range.r1 && c >= range.c0 && c <= range.c1 ? {...cell, text: emptyBody(cell.text)} : cell))}))}));
}

/** Command. Merge the selected block of cells into one. */
export function mergeSelection() {
  const el = selectedTable();
  if (!canMerge()) return;
  const range = targetRange(el);
  endCellEditing();
  change("Merge cells", t => ({rows: mergeCells(t, range)}));
  Object.assign(tableEdit, {cell: {r: range.r0, c: range.c0}, range: null});
}

/** Command. Split the caret's merged cell back into single cells. */
export function splitSelection() {
  const el = selectedTable();
  if (!canSplit()) return;
  const [r, c] = spanMap(el.rows)[tableEdit.cell.r][tableEdit.cell.c];
  change("Split cell", t => ({rows: splitCell(t, r, c)}));
  tableEdit.cell = {r, c};
}

/**
 * Command. Fill the target cells (every cell when none is chosen): a fill object, or null for the style's own.
 *
 * @param {object|null} fill
 */
export function setCellFill(fill) {
  const el = selectedTable();
  if (!el) return;
  const range = targetRange(el) ?? {r0: 0, c0: 0, r1: el.rows.length - 1, c1: el.cols.length - 1};
  change("Cell fill", t => ({rows: t.rows.map((row, r) => ({...row, cells: row.cells.map((cell, c) => (r >= range.r0 && r <= range.r1 && c >= range.c0 && c <= range.c1 ? {...cell, fill} : cell))}))}));
}

/**
 * Command. Set one key of the selected table's style (preset, header, banded, firstCol, accent, border).
 *
 * @param {string} label
 * @param {string} key
 * @param {any} value
 */
export function setTableStyle(label, key, value) {
  change(label, t => ({style: {...t.style, [key]: value}}));
}

/** Command. Give every column the same width (or, with "rows", every row the same height). @param {"cols"|"rows"} what */
export function distribute(what) {
  if (what === "cols") change("Distribute columns", t => ({cols: t.cols.map(() => t.w / t.cols.length)}));
  else change("Distribute rows", t => ({rows: t.rows.map(row => ({...row, h: t.h / t.rows.length}))}));
}

/** Command. Stop typing in a cell (the table stays selected). */
export function endCellEditing() {
  if (app.editingTextId && app.editingTextId === tableEdit.id) app.editingTextId = null;
}

/**
 * Query. The cell under a slide point of table `el` (unrotated box coordinates), as its drawn anchor, or null.
 *
 * @param {object} el
 * @param {{x: number, y: number}} p - point in the table's own box
 * @returns {{r: number, c: number}|null}
 */
export function cellAt(el, p) {
  const xs = edges(el.cols, el.w), ys = edges(el.rows.map(r => r.h), el.h);
  const c = xs.findIndex((x, i) => i < el.cols.length && p.x >= x && p.x < xs[i + 1]);
  const r = ys.findIndex((y, i) => i < el.rows.length && p.y >= y && p.y < ys[i + 1]);
  if (r < 0 || c < 0) return null;
  const [ar, ac] = spanMap(el.rows)[r][c];
  return {r: ar, c: ac};
}
