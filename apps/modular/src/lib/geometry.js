/**
 * Rack geometry in world pixels (zoom 1). Everything is measured in squares: `unit.step` is one square minus one line
 * (joined squares share their edge), `unit.line` the line width. A module sits at whole squares (x) in a rack row (y);
 * stacked and side-by-side modules overlap by one line, so their borders are single strokes.
 */
import {ROWS} from "../engine/registry.js";

export const LABEL_FRACTION = 0.3;  // the label strip at the top of a panel cell, as a fraction of a square (CSS: --cell-label)
export const SAG_PER_PIXEL = 0.18;  // cable droop per pixel of span: a gentle catenary-like curve
export const SAG_MIN = 24;  // even short cables droop a little, so they read as cables, not lines

/**
 * Pure function. Height of one rack row: a one-square header plus ROWS body squares, sharing lines.
 *
 * @example rowPitch({step: 39, line: 1}) // 312 (8 squares of 39)
 */
export function rowPitch(unit) {
  return (ROWS + 1) * unit.step;
}

/**
 * Pure function. World rectangle of a module.
 *
 * Args:
 *     m ({x: number, y: number}): column and rack row
 *     w (number): width in squares
 *     unit ({step: number, line: number})
 *
 * Returns:
 *     {x, y, w, h} in world pixels
 *
 * Examples:
 *     >>> moduleRect({x: 2, y: 1}, 4, {step: 39, line: 1})
 *     {x: 78, y: 312, w: 157, h: 313}
 */
export function moduleRect(m, w, unit) {
  return {x: m.x * unit.step, y: m.y * rowPitch(unit), w: w * unit.step + unit.line, h: rowPitch(unit) + unit.line};
}

/**
 * Pure function. World centre of a jack (the cell at `at`, below the cell's label strip).
 *
 * Args:
 *     m ({x, y}): the module's column and row
 *     at ([number, number]): the jack's [col, row] in the panel body
 *     unit ({step, line})
 *
 * Returns:
 *     {x, y}
 *
 * Examples:
 *     >>> jackCenter({x: 0, y: 0}, [0, 0], {step: 39, line: 1})
 *     {x: 20, y: 64.85}
 */
export function jackCenter(m, at, unit) {
  const cell = unit.step + unit.line, label = unit.step * LABEL_FRACTION;
  return {
    x: m.x * unit.step + at[0] * unit.step + cell / 2,
    y: m.y * rowPitch(unit) + unit.step + at[1] * unit.step + label + (cell - label) / 2,
  };
}

/**
 * Pure function. SVG path of a hanging cable between two points: a cubic Bézier whose control points droop by a sag
 * that grows with the span, like a real patch cable.
 *
 * Examples:
 *     >>> cablePath({x: 0, y: 0}, {x: 100, y: 0})
 *     "M0 0C33.3 42,66.7 42,100 0"
 */
export function cablePath(a, b) {
  const span = Math.hypot(b.x - a.x, b.y - a.y), sag = SAG_MIN + span * SAG_PER_PIXEL;
  const r = v => Math.round(v * 10) / 10;
  const c1 = {x: a.x + (b.x - a.x) / 3, y: Math.max(a.y, b.y) * 0.25 + a.y * 0.75 + sag};
  const c2 = {x: a.x + 2 * (b.x - a.x) / 3, y: Math.max(a.y, b.y) * 0.25 + b.y * 0.75 + sag};
  return `M${r(a.x)} ${r(a.y)}C${r(c1.x)} ${r(c1.y)},${r(c2.x)} ${r(c2.y)},${r(b.x)} ${r(b.y)}`;
}

/**
 * Pure function. Whether two modules ([x, x + w) columns in the same row) overlap.
 *
 * @example overlaps({x: 0, y: 0, w: 4}, {x: 3, y: 0, w: 2}) // true
 * @example overlaps({x: 0, y: 0, w: 4}, {x: 4, y: 0, w: 2}) // false (they share one line)
 * @example overlaps({x: 0, y: 0, w: 4}, {x: 0, y: 1, w: 4}) // false (different rows)
 */
export function overlaps(a, b) {
  return a.y === b.y && a.x < b.x + b.w && b.x < a.x + a.w;
}

/**
 * Pure function. The free column nearest to `x` in row `y` for a module `w` squares wide, given the other modules
 * ({x, y, w}); never left of column 0.
 *
 * Examples:
 *     >>> nearestFreeColumn(2, 0, 3, [{x: 0, y: 0, w: 4}])
 *     4
 *     >>> nearestFreeColumn(9, 0, 3, [{x: 0, y: 0, w: 4}])
 *     9
 */
export function nearestFreeColumn(x, y, w, others) {
  const free = col => col >= 0 && !others.some(o => overlaps({x: col, y, w}, o));
  for (let d = 0; ; d++) {
    if (free(x - d)) return x - d;
    if (free(x + d)) return x + d;
  }
}

/**
 * Pure function. Bounding box (world pixels) of a list of rectangles, or null for none.
 *
 * @example boundsOf([{x: 0, y: 0, w: 10, h: 10}, {x: 20, y: 5, w: 10, h: 10}]) // {x: 0, y: 0, w: 30, h: 15}
 */
export function boundsOf(rects) {
  if (!rects.length) return null;
  const x0 = Math.min(...rects.map(r => r.x)), y0 = Math.min(...rects.map(r => r.y));
  const x1 = Math.max(...rects.map(r => r.x + r.w)), y1 = Math.max(...rects.map(r => r.y + r.h));
  return {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
}
