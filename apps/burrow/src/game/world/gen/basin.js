/**
 * Basin filling: pour a liquid into an open region up to a flat level. The filled region is the set of open cells connected to the start
 * cell with y >= level, so the result is at rest by construction: floor and walls are solid or liquid, the top row is flat.
 * Used for ponds, underground lakes, sunsap pools and lava lakes.
 */
import {LIQ} from "../../consts.js";
import {EDGE_MARGIN} from "./grid.js";

const MAX_BASIN_CELLS = 6000;  // flood limit: a larger region means the "basin" leaks into a cave system, so the attempt is rejected (and bounds the work)

/** Query. Scratch visited-marks array (one byte per cell), created once per generation. */
function markArray(ctx) {
  if (!ctx.mark) ctx.mark = new Uint8Array(ctx.W * ctx.H);
  return ctx.mark;
}

/**
 * Query. Open cells (air, no liquid) connected to (sx, sy) at or below row `level`.
 * @returns {Int32Array|null} cell indexes, or null if the region exceeds `cap` cells (leaks) or the start is not open
 */
export function collectBasin(ctx, sx, sy, level, cap = MAX_BASIN_CELLS) {
  const {W, H, tile, liq} = ctx, mark = markArray(ctx);
  const open = i => tile[i] === 0 && liq[i] === 0;
  const start = sy * W + sx;
  if (sy < level || !open(start)) return null;
  const found = new Int32Array(cap + 1), stack = new Int32Array(cap * 4 + 8);
  let n = 0, top = 0, leaked = false;
  stack[top++] = start; mark[start] = 1;
  while (top > 0) {
    const i = stack[--top];
    found[n++] = i;
    if (n > cap) { leaked = true; break; }
    const x = i % W, y = (i - x) / W;
    const push = j => { if (!mark[j] && open(j)) { mark[j] = 1; if (top < stack.length) stack[top++] = j; } };
    if (x > EDGE_MARGIN) push(i - 1);
    if (x < W - 1 - EDGE_MARGIN) push(i + 1);
    if (y + 1 < H) push(i + W);
    if (y - 1 >= level) push(i - W);
  }
  for (let k = 0; k < n && k <= cap; k++) mark[found[k]] = 0;
  while (top > 0) mark[stack[--top]] = 0;  // marks of cells still on the stack
  return leaked ? null : found.slice(0, n);
}

/** Command. Fill the cells with a full cell of liquid `type` (a LIQ value). */
export function fillBasin(ctx, cells, type) {
  for (const i of cells) { ctx.liq[i] = 255; ctx.liqType[i] = type; }
}

/** Command. Fill the cells with a solid tile (for slush lakes and the like). */
export function fillBasinSolid(ctx, cells, tileId) {
  for (const i of cells) ctx.tile[i] = tileId;
}

/**
 * Command. Try to make a lake whose floor is the first solid cell under (x, y), `depth` tiles deep. Returns the number of cells filled (0 if it failed).
 * @param {number} minCells smaller basins are rejected (tiny puddles look like noise)
 */
export function tryLake(ctx, x, y, depth, type, minCells, cap = MAX_BASIN_CELLS) {
  const {W, H, tile} = ctx;
  let floor = y;
  while (floor < H - 1 && tile[floor * W + x] === 0) floor++;
  if (tile[floor * W + x] === 0 || floor - y > 80) return 0;
  const level = floor - depth;
  for (let yy = level; yy < floor; yy++) if (tile[yy * W + x] !== 0) return 0;  // the column above the floor must be open up to the water level
  const cells = collectBasin(ctx, x, floor - 1, level, cap);
  if (!cells || cells.length < minCells) return 0;
  fillBasin(ctx, cells, type);
  return cells.length;
}

export {LIQ};
