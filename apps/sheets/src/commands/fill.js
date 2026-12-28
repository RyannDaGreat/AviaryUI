/**
 * The fill handle and Ctrl+D / Ctrl+R: continue a series (numbers, dates, names with numbers, month and weekday names,
 * formulas with shifted references) from the selected cells into the cells dragged over, copying formats along.
 */
import {fillSeries} from "../lib/series.js";
import {formatKind} from "../lib/numfmt.js";
import {cellKey} from "../lib/addr.js";

/**
 * Pure function. The new cells a drag adds around a source range, or null when the target adds nothing. The drag runs along
 * one axis: the one it moved further on.
 *
 * @param {{r1, c1, r2, c2}} source
 * @param {{r: number, c: number}} to - the cell under the pointer
 * @returns {{dir: 'down'|'up'|'right'|'left', range: {r1, c1, r2, c2}}|null}
 *
 * @example fillTarget({r1: 1, c1: 1, r2: 2, c2: 1}, {r: 6, c: 1}) // {dir: "down", range: {r1: 3, c1: 1, r2: 6, c2: 1}}
 * @example fillTarget({r1: 1, c1: 1, r2: 2, c2: 1}, {r: 2, c: 1}) // null
 */
export function fillTarget(source, to) {
  const dRow = to.r > source.r2 ? to.r - source.r2 : to.r < source.r1 ? to.r - source.r1 : 0;
  const dCol = to.c > source.c2 ? to.c - source.c2 : to.c < source.c1 ? to.c - source.c1 : 0;
  if (!dRow && !dCol) return null;
  if (Math.abs(dRow) >= Math.abs(dCol)) {
    return dRow > 0 ? {dir: "down", range: {r1: source.r2 + 1, c1: source.c1, r2: to.r, c2: source.c2}}
      : {dir: "up", range: {r1: to.r, c1: source.c1, r2: source.r1 - 1, c2: source.c2}};
  }
  return dCol > 0 ? {dir: "right", range: {r1: source.r1, c1: source.c2 + 1, r2: source.r2, c2: to.c}}
    : {dir: "left", range: {r1: source.r1, c1: to.c, r2: source.r2, c2: source.c1 - 1}};
}

/**
 * Command. Fill from `source` over `target` (see fillTarget). `copy` repeats the source instead of continuing a series.
 * One undo step; selects source and target together.
 *
 * @param {object} app
 * @param {{r1, c1, r2, c2}} source
 * @param {{dir: string, range: {r1, c1, r2, c2}}} target
 * @param {boolean} [ctrl] - Ctrl held: copy numbers / continue a series of anything else
 */
export function fillOver(app, source, {dir, range}, ctrl = false) {
  const {wb, sheet} = app;
  const vertical = dir === "down" || dir === "up", reverse = dir === "up" || dir === "left";
  const lines = vertical ? source.c2 - source.c1 + 1 : source.r2 - source.r1 + 1;  // columns (vertical fill) or rows (horizontal)
  const count = vertical ? range.r2 - range.r1 + 1 : range.c2 - range.c1 + 1;
  const length = vertical ? source.r2 - source.r1 + 1 : source.c2 - source.c1 + 1;
  // Everything is read before the step starts: the engine refuses reads while a step has its evaluation suspended.
  const styles = new Map();
  const block = Array.from({length: vertical ? count : lines}, () => Array(vertical ? lines : count).fill(null));
  for (let line = 0; line < lines; line++) {
    const cells = Array.from({length: length}, (_, k) => vertical ? {r: source.r1 + k, c: source.c1 + line} : {r: source.r1 + line, c: source.c1 + k});
    const values = cells.map(({r, c}) => wb.raw(sheet, r, c));
    const isDate = ["date", "datetime"].includes(formatKind(wb.numFmt(sheet, cells[0].r, cells[0].c, undefined, typeof values[0] === "number" ? values[0] : 0)));
    const filled = fillSeries(values, count, {ctrl, isDate, reverse, step: vertical ? {dRow: 1, dCol: 0} : {dRow: 0, dCol: 1}});
    filled.forEach((value, i) => {  // i counts away from the source
      const at = reverse ? count - 1 - i : i;  // position inside the target block
      if (vertical) block[at][line] = value; else block[line][at] = value;
      const from = cells[reverse ? length - 1 - (i % length) : i % length];
      const to = vertical ? {r: reverse ? range.r2 - i : range.r1 + i, c: from.c} : {r: from.r, c: reverse ? range.c2 - i : range.c1 + i};
      styles.set(cellKey(to.r, to.c), sheet.styles.get(cellKey(from.r, from.c)));
    });
  }
  wb.transact("Fill", () => {
    wb.setContents(sheet, range.r1, range.c1, block);
    wb.setStyles(sheet, styles);
  });
  const all = {r1: Math.min(source.r1, range.r1), c1: Math.min(source.c1, range.c1), r2: Math.max(source.r2, range.r2), c2: Math.max(source.c2, range.c2)};
  app.selectRanges([all], {r: source.r1, c: source.c1});
}

/** Command. Ctrl+D (down) or Ctrl+R (right): copy the first row or column of every selected range over the rest. */
export function fillCopy(app, dir) {
  for (const g of app.selection.ranges) {
    const down = dir === "down", source = down ? {...g, r2: g.r1} : {...g, c2: g.c1};
    const range = down ? {...g, r1: g.r1 + 1} : {...g, c1: g.c1 + 1};
    if (range.r1 > range.r2 || range.c1 > range.c2) continue;
    const first = app.wb.raw(app.sheet, g.r1, g.c1);
    fillOver(app, source, {dir, range}, !(source.r1 === source.r2 && source.c1 === source.c2 && typeof first === "number"));  // always a copy
  }
}

/**
 * Query. How far a double-click on the fill handle fills down: as long as the neighbouring column (left, else right) has
 * contents below the source.
 *
 * @returns {{dir: 'down', range: {r1, c1, r2, c2}}|null}
 */
export function autoFillDown(app, source) {
  const {wb, sheet} = app, rows = wb.contentExtent(sheet).rows;
  for (const c of [source.c1 - 1, source.c2 + 1]) {
    if (c < 0 || wb.isEmpty(sheet, source.r2, c)) continue;
    let r = source.r2;
    while (r + 1 < rows && !wb.isEmpty(sheet, r + 1, c)) r++;
    return r > source.r2 ? {dir: "down", range: {r1: source.r2 + 1, c1: source.c1, r2: r, c2: source.c2}} : null;
  }
  return null;
}
