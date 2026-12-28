/**
 * Keyboard navigation over a sheet: single steps that skip hidden rows and columns and jump over merges, Ctrl+Arrow
 * jumps along runs of data, the current region around a cell, and the used-range corner. The functions read the sheet
 * and the workbook (hidden axes, merges, which cells are empty); none changes anything.
 */
import {MAX_ROWS, MAX_COLS} from "../lib/addr.js";

/**
 * Query. The cell one step from `pos` by (dr, dc), skipping hidden rows and columns and moving past a merge as one
 * cell; the cell is returned as the merge's top-left. A step that would leave the sheet or run into only hidden
 * cells stays where it is.
 *
 * @param {import('../lib/workbook.svelte.js').Sheet} sheet
 * @param {{r: number, c: number}} pos
 * @param {number} dr - -1, 0 or 1
 * @param {number} dc - -1, 0 or 1
 * @returns {{r: number, c: number}}
 *
 * @example stepFrom(sheet, {r: 0, c: 0}, 1, 0) // {r: 1, c: 0}
 * @example stepFrom(sheet, {r: 0, c: 0}, -1, 0) // {r: 0, c: 0}  (the top edge)
 */
export function stepFrom(sheet, pos, dr, dc) {
  const m = sheet.mergeAt(pos.r, pos.c);
  let r = m ? (dr > 0 ? m.r2 : dr < 0 ? m.r1 : pos.r) : pos.r, c = m ? (dc > 0 ? m.c2 : dc < 0 ? m.c1 : pos.c) : pos.c;
  r = dr ? sheet.rows.visible(r + dr, dr) : r;
  c = dc ? sheet.cols.visible(c + dc, dc) : c;
  if (r < 0 || r >= MAX_ROWS || c < 0 || c >= MAX_COLS) return {r: pos.r, c: pos.c};
  const to = sheet.mergeAt(r, c);
  return to ? {r: to.r1, c: to.c1} : {r, c};
}

/**
 * Query. Excel's Ctrl+Arrow: from the cell, move to the edge of the run of filled cells in that direction; from an empty
 * cell or the end of a run, to the next filled cell; with none, to the edge of the sheet.
 *
 * @param {import('../lib/workbook.svelte.js').Workbook} wb
 * @param {import('../lib/workbook.svelte.js').Sheet} sheet
 * @param {{r: number, c: number}} pos
 * @param {number} dr
 * @param {number} dc
 * @returns {{r: number, c: number}}
 *
 * @example ctrlJump(wb, sheet, {r: 0, c: 0}, 1, 0) // {r: 99, c: 0} when A1:A100 is filled
 */
export function ctrlJump(wb, sheet, pos, dr, dc) {
  const ext = wb.contentExtent(sheet);
  const filled = (r, c) => !wb.isEmpty(sheet, r, c);
  const limit = dr ? (dr > 0 ? MAX_ROWS - 1 : 0) : (dc > 0 ? MAX_COLS - 1 : 0);
  const lastData = dr ? ext.rows - 1 : ext.cols - 1;  // past this, everything is empty on this axis
  let {r, c} = pos;
  const at = i => dr ? filled(i, c) : filled(r, i);
  let i = dr ? r : c;
  const next = () => i + (dr || dc);
  if (next() < 0 || next() > (dr ? MAX_ROWS - 1 : MAX_COLS - 1)) return pos;
  const startFilled = at(i);
  if (startFilled && at(next())) { while (i !== limit && at(next())) i = next(); }
  else {
    i = next();
    while (i !== limit && !at(i)) {
      if ((dr || dc) > 0 && i > lastData) { i = limit; break; }
      i = next();
    }
  }
  const out = dr ? {r: i, c} : {r, c: i};
  const m = sheet.mergeAt(out.r, out.c);
  return m ? {r: m.r1, c: m.c1} : out;
}

/**
 * Query. The current region of a cell (Ctrl+A on data, the sort and filter default): the block of non-empty cells
 * around it, grown until a bordering row and column are empty. A cell in an empty area gives itself.
 *
 * @example currentRegion(wb, sheet, {r: 3, c: 1}) // {r1: 0, c1: 0, r2: 40, c2: 5} for a table in A1:F41
 */
export function currentRegion(wb, sheet, {r, c}) {
  const ext = wb.contentExtent(sheet);
  const filled = (rr, cc) => rr >= 0 && cc >= 0 && rr < ext.rows && cc < ext.cols && !wb.isEmpty(sheet, rr, cc);
  let g = {r1: r, c1: c, r2: r, c2: c};
  if (!filled(r, c)) {  // an empty cell next to data still picks that data, as Excel does
    if (![[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].some(([rr, cc]) => filled(rr, cc))) return g;
  }
  const rowHas = (rr, c1, c2) => { for (let cc = c1; cc <= c2; cc++) if (filled(rr, cc)) return true; return false; };
  const colHas = (cc, r1, r2) => { for (let rr = r1; rr <= r2; rr++) if (filled(rr, cc)) return true; return false; };
  for (let grew = true; grew;) {
    grew = false;
    if (g.r1 > 0 && rowHas(g.r1 - 1, Math.max(0, g.c1 - 1), g.c2 + 1)) { g.r1--; grew = true; }
    if (g.r2 < ext.rows - 1 && rowHas(g.r2 + 1, Math.max(0, g.c1 - 1), g.c2 + 1)) { g.r2++; grew = true; }
    if (g.c1 > 0 && colHas(g.c1 - 1, Math.max(0, g.r1 - 1), g.r2 + 1)) { g.c1--; grew = true; }
    if (g.c2 < ext.cols - 1 && colHas(g.c2 + 1, Math.max(0, g.r1 - 1), g.r2 + 1)) { g.c2++; grew = true; }
  }
  return g;
}

/**
 * Pure function. Whether a selection range is a whole-column or whole-row (or all) selection.
 *
 * @example wholeAxes({r1: 0, c1: 2, r2: 1048575, c2: 2}) // {cols: true, rows: false}
 */
export const wholeAxes = g => ({cols: g.r1 === 0 && g.r2 === MAX_ROWS - 1, rows: g.c1 === 0 && g.c2 === MAX_COLS - 1});
