/**
 * Rows, columns and panes: insert, delete, hide, size, autofit and freeze.
 */
import {MAX_ROWS, MAX_COLS} from "../lib/addr.js";
import {DEFAULT_COL_WIDTH, DEFAULT_ROW_HEIGHT} from "../lib/workbook.svelte.js";
import {fontString, PX_PER_PT, DEFAULT_SIZE} from "../lib/styles.js";
import {wrapText} from "../grid/render.js";

const AUTOFIT_PAD = 10;  // px added to the widest text of an autofitted column: its side padding and a little air
const WRAP_LINE = 1.22;  // wrapped-text line height as a multiple of the font size (render.js's LINE_GAP)
const ROW_PAD = 4;  // px above and below the text of an autofitted row

/** Query. The rows (axis "row") or columns spanned by the last selected range as [first, last]. */
const span = (app, axis) => { const g = app.range; return axis === "row" ? [g.r1, g.r2] : [g.c1, g.c2]; };

/** Command. Insert as many rows above the selection as it has rows. */
export function insertRows(app) { const [a, b] = span(app, "row"); app.wb.shift(app.sheet, "row", a, b - a + 1); }
/** Command. Insert as many columns left of the selection as it has columns. */
export function insertCols(app) { const [a, b] = span(app, "col"); app.wb.shift(app.sheet, "col", a, b - a + 1); }
/** Command. Delete the rows of the selection. */
export function deleteRows(app) { const [a, b] = span(app, "row"); app.wb.shift(app.sheet, "row", a, -(b - a + 1)); app.selectCell(Math.min(a, MAX_ROWS - 1), app.selection.active.c); }
/** Command. Delete the columns of the selection. */
export function deleteCols(app) { const [a, b] = span(app, "col"); app.wb.shift(app.sheet, "col", a, -(b - a + 1)); app.selectCell(app.selection.active.r, Math.min(a, MAX_COLS - 1)); }

/** Query. [first, last] indexes along an axis including one neighbour each side (so a selection beside hidden ones unhides them). */
const around = (lo, hi, max) => Array.from({length: Math.min(hi + 1, max - 1) - Math.max(lo - 1, 0) + 1}, (_, i) => Math.max(lo - 1, 0) + i);

/** Command. Hide the rows or columns of the selection. */
export function hide(app, axis) {
  const [a, b] = span(app, axis);
  app.wb.setHidden(app.sheet, axis, Array.from({length: b - a + 1}, (_, i) => a + i), true);
}

/** Command. Show hidden rows or columns inside or next to the selection. */
export function unhide(app, axis) {
  const [a, b] = span(app, axis);
  app.wb.setHidden(app.sheet, axis, around(a, b, axis === "row" ? MAX_ROWS : MAX_COLS), false);
}

/** Command. Set the size (px at 100%) of the selected rows or columns. */
export function setSize(app, axis, px) {
  const [a, b] = span(app, axis);
  app.wb.setSizes(app.sheet, axis, Array.from({length: b - a + 1}, (_, i) => a + i), px, axis === "row" ? "Row height" : "Column width");
}

/**
 * Query. Width in px (at 100%) that fits the widest displayed text of a column, over the used rows.
 *
 * @param {object} app
 * @param {number} c
 * @param {CanvasRenderingContext2D} ctx - any 2D context (fonts are set on it)
 * @returns {number}
 */
export function fitWidth(app, c, ctx) {
  const {wb, sheet} = app, rows = wb.contentExtent(sheet).rows;
  let widest = 0, last = "";
  for (let r = 0; r < rows; r++) {
    if (wb.isEmpty(sheet, r, c)) continue;
    const style = wb.style(sheet, r, c);
    const font = fontString(style, 1);
    if (font !== last) { ctx.font = font; last = font; }
    widest = Math.max(widest, ctx.measureText(wb.display(sheet, r, c).text).width + (style.indent ?? 0) * 9);
  }
  return widest ? Math.ceil(widest + AUTOFIT_PAD) : DEFAULT_COL_WIDTH;
}

/**
 * Query. Height in px (at 100%) that fits a row's tallest cell, wrapped text included.
 */
export function fitHeight(app, r, ctx) {
  const {wb, sheet} = app, cols = wb.contentExtent(sheet).cols;
  let tallest = DEFAULT_ROW_HEIGHT;
  for (let c = 0; c < cols; c++) {
    if (wb.isEmpty(sheet, r, c)) continue;
    const style = wb.style(sheet, r, c), size = (style.size ?? DEFAULT_SIZE) * PX_PER_PT;
    let lines = 1;
    if (style.wrap) {
      ctx.font = fontString(style, 1);
      const width = (sheet.cols.size(c) || DEFAULT_COL_WIDTH) - 8;
      lines = wrapText(wb.display(sheet, r, c).text, width, t => ctx.measureText(t).width).length;
    }
    tallest = Math.max(tallest, Math.ceil(lines * size * WRAP_LINE + ROW_PAD));
  }
  return tallest;
}

/** Command. Fit the selected columns (axis "col") or rows to their contents. */
export function autofit(app, axis, ctx) {
  const [a, b] = span(app, axis);
  const {wb, sheet} = app;
  wb.transact(axis === "col" ? "Autofit column width" : "Autofit row height", () => {
    for (let i = a; i <= Math.min(b, axis === "col" ? wb.contentExtent(sheet).cols - 1 : wb.contentExtent(sheet).rows - 1); i++) {
      wb.setEntry(sheet, axis === "col" ? "colWidths" : "rowHeights", i, axis === "col" ? fitWidth(app, i, ctx) : fitHeight(app, i, ctx));
    }
  });
}

/**
 * Command. Freeze panes: "top" the first row, "left" the first column, "both" the rows above and columns left of the
 * active cell, "none" to release them.
 */
export function freeze(app, mode) {
  const {r, c} = app.selection.active;
  const rows = mode === "top" ? 1 : mode === "both" ? r : 0, cols = mode === "left" ? 1 : mode === "both" ? c : 0;
  app.wb.setFreeze(app.sheet, rows, cols);
}
