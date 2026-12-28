/**
 * Pure function. How many items share the first row of a wrapped grid, from the items' top edges in order.
 *
 * @param {number[]} tops - Each item's top coordinate, in reading order
 * @returns {number} Columns (0 for no items)
 *
 * @example columnCount([0, 0, 0, 0, 260, 260])  // 4
 * @example columnCount([0])  // 1
 * @example columnCount([])  // 0
 */
export function columnCount(tops) {
  return tops.filter(top => Math.abs(top - tops[0]) < 1).length;
}

/**
 * Pure function. The index a key moves to in a wrapped grid of `count` items with `columns` per row, or null when the
 * key leaves the grid (Up from the first row) or is not a grid key. Left and Right run in reading order across rows;
 * Up and Down keep the column and stop at the last item.
 *
 * @param {string} key - KeyboardEvent.key
 * @param {number} index - Current item
 * @param {number} count - Items in the grid
 * @param {number} columns - Items per full row
 * @returns {number|null}
 *
 * @example gridMove('ArrowDown', 1, 10, 4)  // 5
 * @example gridMove('ArrowDown', 7, 10, 4)  // 9 (the last row is short: the last item)
 * @example gridMove('ArrowRight', 3, 10, 4)  // 4 (wraps to the next row)
 * @example gridMove('ArrowUp', 2, 10, 4)  // null (leaves the grid upward)
 * @example gridMove('End', 0, 10, 4)  // 9
 */
export function gridMove(key, index, count, columns) {
  const last = count - 1;
  const moves = {
    ArrowLeft: Math.max(0, index - 1), ArrowRight: Math.min(last, index + 1),
    ArrowUp: index - columns >= 0 ? index - columns : null,
    ArrowDown: index + columns <= last ? index + columns : (Math.floor(index / columns) < Math.floor(last / columns) ? last : index),
    Home: 0, End: last,
  };
  return key in moves ? moves[key] : null;
}
