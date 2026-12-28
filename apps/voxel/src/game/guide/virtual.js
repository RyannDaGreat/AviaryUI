/**
 * Windowing maths for the guide's picture grid: with thousands of entries, only the rows in view are drawn, so opening the 1531-block page or the 363 spawn eggs costs the same as a short list.
 */

/**
 * Pure function. The tiles to draw: which rows of a grid are in view (plus `over` rows each side) as an index range, and the height of the whole grid.
 *
 * @param {number} count - entries in the grid
 * @param {number} columns - tiles per row (at least 1)
 * @param {number} rowHeight - px
 * @param {number} scrollTop - px
 * @param {number} viewHeight - px
 * @param {number} over - extra rows drawn above and below the view, so a fast scroll shows no blank
 * @returns {{first: number, end: number, top: number, height: number}} draw entries first..end-1, put them `top` px down, the grid is `height` px tall
 *
 * @example windowOf(1000, 5, 100, 0, 300, 1) // {first: 0, end: 20, top: 0, height: 20000}
 * @example windowOf(1000, 5, 100, 5000, 300, 1) // {first: 245, end: 270, top: 4900, height: 20000}
 * @example windowOf(3, 5, 100, 0, 300, 1) // {first: 0, end: 3, top: 0, height: 100}
 * @example windowOf(0, 5, 100, 0, 300, 1) // {first: 0, end: 0, top: 0, height: 0}
 */
export function windowOf(count, columns, rowHeight, scrollTop, viewHeight, over) {
  const rows = Math.ceil(count / columns), firstRow = Math.max(0, Math.floor(scrollTop / rowHeight) - over), endRow = Math.min(rows, Math.ceil((scrollTop + viewHeight) / rowHeight) + over);
  return {first: Math.min(count, firstRow * columns), end: Math.min(count, endRow * columns), top: firstRow * rowHeight, height: rows * rowHeight};
}

/**
 * Pure function. Tiles per row for a width.
 *
 * @example columnsFor(500, 100, 0) // 5
 * @example columnsFor(520, 100, 10) // 4
 * @example columnsFor(50, 100, 0) // 1
 */
export const columnsFor = (width, tile, gap) => Math.max(1, Math.floor((width + gap) / (tile + gap)));
