/*
  Tile layout for the call stage. All pure geometry: nothing here touches the page.
  Ported from the ColabText video chat (shelf packing with one shared scale), plus a focus layout for screen shares.
  A "size" is {width, height} in any unit (an aspect ratio is fine); a "rect" is {x, y, width, height} in pixels.
*/

const SCALE_SEARCH_STEPS = 30;  // binary search on the scale: box size / 2^30 is far below one pixel
export const DEFAULT_ASPECT = 4 / 3;  // a tile's aspect ratio until its video reports a size
const FOCUS_SHARE = 0.75;  // the focused tile takes this share of the stage along its long side; the others share the rest
const WIDE_STAGE_RATIO = 1;  // a stage at least this wide (width / height) puts the strip beside the focused tile, else below it

/**
 * Pure function. Width of a row at this scale, gaps included.
 *
 * @param {{width: number, height: number}[]} row
 * @param {number} scale
 * @param {number} gap - pixels between tiles
 * @returns {number}
 *
 * @example rowWidth([{width: 1, height: 1}, {width: 2, height: 1}], 100, 10) // 310
 */
export function rowWidth(row, scale, gap) {
  return row.reduce((sum, size) => sum + size.width * scale, 0) + gap * (row.length - 1);
}

/**
 * Pure function. Height of a row at this scale: its tallest tile.
 *
 * @param {{width: number, height: number}[]} row
 * @param {number} scale
 * @returns {number}
 *
 * @example rowHeight([{width: 1, height: 1}, {width: 1, height: 2}], 100) // 200
 */
export function rowHeight(row, scale) {
  return Math.max(...row.map(size => size.height * scale));
}

/**
 * Pure function. Splits ordered sizes into rows: each joins the current row if the row still fits the width at this
 * scale, else starts a new one (first-fit shelf packing, order kept).
 *
 * @param {{width: number, height: number}[]} sizes
 * @param {number} scale
 * @param {number} boxWidth
 * @param {number} gap
 * @returns {{width: number, height: number}[][]}
 *
 * @example shelfRows([{width: 1, height: 1}, {width: 1, height: 1}, {width: 1, height: 1}], 100, 250, 0).map(row => row.length) // [2, 1]
 */
export function shelfRows(sizes, scale, boxWidth, gap) {
  const rows = [[]];
  for (const size of sizes) {
    const row = rows[rows.length - 1];
    if (row.length && rowWidth([...row, size], scale, gap) > boxWidth) rows.push([size]);
    else row.push(size);
  }
  return rows;
}

/**
 * Pure function. Whether these rows, at this scale, fit the box in both directions.
 *
 * @param {{width: number, height: number}[][]} rows
 * @param {number} scale
 * @param {number} boxWidth
 * @param {number} boxHeight
 * @param {number} gap
 * @returns {boolean}
 *
 * @example fits([[{width: 1, height: 1}, {width: 1, height: 1}]], 100, 200, 100, 0) // true
 * @example fits([[{width: 1, height: 1}, {width: 1, height: 1}]], 100, 150, 100, 0) // false (the row is 200 wide)
 */
export function fits(rows, scale, boxWidth, boxHeight, gap) {
  return rows.every(row => rowWidth(row, scale, gap) <= boxWidth)
    && rows.reduce((sum, row) => sum + rowHeight(row, scale), 0) + gap * (rows.length - 1) <= boxHeight;
}

/**
 * Pure function. Packs rectangles of the given sizes into a boxWidth x boxHeight box, `gap` pixels apart, all multiplied
 * by ONE scale: the largest at which they still fit. Tiles keep their order and flow into rows left to right; rows are
 * centred horizontally and the block vertically. Fitting is monotone in the scale, so a binary search finds the best one.
 *
 * @param {{width: number, height: number}[]} sizes - tile sizes, any unit
 * @param {number} boxWidth - pixels
 * @param {number} boxHeight - pixels
 * @param {number} gap - pixels between tiles
 * @returns {{scale: number, rects: {x: number, y: number, width: number, height: number}[], coverage: number}}
 *
 * @example packTiles([{width: 1, height: 1}, {width: 1, height: 1}], 200, 100, 0).rects.map(r => Math.round(r.x)) // [0, 100] (two squares side by side)
 * @example packTiles([{width: 1, height: 1}, {width: 1, height: 1}], 100, 200, 0).rects.map(r => r.y) // [0, 100] (stacked)
 * @example packTiles([], 100, 100, 0) // {scale: 0, rects: [], coverage: 0}
 */
export function packTiles(sizes, boxWidth, boxHeight, gap) {
  if (!sizes.length || boxWidth <= 0 || boxHeight <= 0) return {scale: 0, rects: sizes.map(() => ({x: 0, y: 0, width: 0, height: 0})), coverage: 0};
  let low = 0, high = boxHeight / Math.min(...sizes.map(size => size.height));
  for (let step = 0; step < SCALE_SEARCH_STEPS; step++) {
    const mid = (low + high) / 2;
    if (fits(shelfRows(sizes, mid, boxWidth, gap), mid, boxWidth, boxHeight, gap)) low = mid; else high = mid;
  }
  const rows = shelfRows(sizes, low, boxWidth, gap), rects = [];
  let y = (boxHeight - rows.reduce((sum, row) => sum + rowHeight(row, low), 0) - gap * (rows.length - 1)) / 2;
  for (const row of rows) {
    const height = rowHeight(row, low);
    let x = (boxWidth - rowWidth(row, low, gap)) / 2;
    for (const size of row) {
      rects.push({x, y: y + (height - size.height * low) / 2, width: size.width * low, height: size.height * low});
      x += size.width * low + gap;
    }
    y += height + gap;
  }
  const coverage = rects.reduce((sum, rect) => sum + rect.width * rect.height, 0) / (boxWidth * boxHeight);
  return {scale: low, rects, coverage};
}

/**
 * Pure function. Moves rects by (dx, dy).
 *
 * @param {{x: number, y: number, width: number, height: number}[]} rects
 * @param {number} dx
 * @param {number} dy
 * @returns {{x: number, y: number, width: number, height: number}[]}
 *
 * @example shiftRects([{x: 1, y: 2, width: 3, height: 4}], 10, 20) // [{x: 11, y: 22, width: 3, height: 4}]
 */
export function shiftRects(rects, dx, dy) {
  return rects.map(rect => ({...rect, x: rect.x + dx, y: rect.y + dy}));
}

/**
 * Pure function. The stage layout: every tile in one shelf-packed block, or, with a focused tile (a screen share or a
 * pinned person), that tile large and the others packed into a strip beside it (wide stage) or below it (tall stage).
 * Rects come back in the order of `sizes`.
 *
 * @param {{width: number, height: number}[]} sizes - tile sizes, any unit
 * @param {number} focusIndex - index of the focused tile, or -1 for none
 * @param {number} boxWidth - pixels
 * @param {number} boxHeight - pixels
 * @param {number} gap - pixels between tiles
 * @returns {{x: number, y: number, width: number, height: number}[]}
 *
 * @example stageLayout([{width: 1, height: 1}, {width: 1, height: 1}], -1, 200, 100, 0).map(r => Math.round(r.x)) // [0, 100]
 * @example stageLayout([{width: 1, height: 1}, {width: 1, height: 1}], 0, 400, 100, 0).map(r => Math.round(r.width)) // [100, 100]
 */
export function stageLayout(sizes, focusIndex, boxWidth, boxHeight, gap) {
  if (focusIndex < 0 || sizes.length < 2) return packTiles(sizes, boxWidth, boxHeight, gap).rects;
  const wide = boxWidth / boxHeight >= WIDE_STAGE_RATIO;
  const mainLength = Math.round((wide ? boxWidth : boxHeight) * FOCUS_SHARE) - gap / 2;
  const mainBox = wide ? {width: mainLength, height: boxHeight} : {width: boxWidth, height: mainLength};
  const restBox = wide ? {width: boxWidth - mainLength - gap, height: boxHeight} : {width: boxWidth, height: boxHeight - mainLength - gap};
  const main = packTiles([sizes[focusIndex]], mainBox.width, mainBox.height, gap).rects;
  const restIndexes = sizes.map((_, index) => index).filter(index => index !== focusIndex);
  const rest = shiftRects(packTiles(restIndexes.map(index => sizes[index]), restBox.width, restBox.height, gap).rects,
    wide ? mainLength + gap : 0, wide ? 0 : mainLength + gap);
  const rects = new Array(sizes.length);
  rects[focusIndex] = main[0];
  restIndexes.forEach((index, order) => { rects[index] = rest[order]; });
  return rects;
}
