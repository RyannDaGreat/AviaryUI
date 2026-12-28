/**
 * The two builders every nook prop is made of (nooks.js re-exports them): put a block into free air of the window, and raise a column from a floor cell.
 * A leaf file, so a nook that has its own module (ossuary.js) can use them without a cycle with nooks.js.
 */
import {CS, colIndex} from "../../constants.js";
import {AIR, ROCK} from "./kit.js";

/** The farthest a prop reaches from the cell that grows it (blocks): a camp's ring, a column's height. A window has DEEP_PAD (32) of padding, so this stays inside it. */
export const NOOK_REACH = 12;

/**
 * Pure function. Whether a cell is at least `margin` cells from every edge of a column. @example inside(5, 5, 3) // true @example inside(1, 5, 3) // false
 */
export const inside = (x, z, margin) => x >= margin && z >= margin && x < CS - margin && z < CS - margin;

/**
 * Command. Writes a block into an air cell of the window that nothing else has taken. Returns whether it did.
 *
 * @param {object} env - decorate.js env @param {number} x @param {number} y @param {number} z - window cell (y is a world height) @param {number} id
 */
export function put(env, x, y, z, id) {
  if (x < 0 || z < 0 || x >= CS || z >= CS || y <= env.wy0 || y >= env.wy1 - 1 || env.code(x, y, z) !== AIR) return false;
  const i = colIndex(x, y - env.wy0, z);
  if (env.w[i] !== 0) return false;
  env.w[i] = id;
  return true;
}

/**
 * Command. A column of one block that rises from a floor cell: `height` cells, stopping at the first cell that is not free air.
 * With `toRoof` it only grows when it reaches the roof (a rib column joins floor and roof); otherwise it may stop short (a broken pillar).
 *
 * @returns {number} cells written
 */
export function stackUp(env, x, y, z, id, height, toRoof) {
  let free = 0;
  while (free < height && env.code(x, y + free, z) === AIR) free++;
  if (toRoof && (free >= height || free < 2 || env.code(x, y + free, z) < ROCK)) return 0; // a rib column only grows when the roof is in reach
  let n = 0;
  for (let k = 0; k < free; k++) n += put(env, x, y + k, z, id) ? 1 : 0;
  return n;
}

/**
 * Command. A strand that hangs from a roof cell: `length` cells of `id` going down while the air is free, and `tip` (when given) in the last of them.
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z - the first cell, under the roof @param {number} id @param {number} length @param {number} [tip] - block id for the lowest cell
 * @returns {number} cells written
 */
export function hangDown(env, x, y, z, id, length, tip = id) {
  let n = 0;
  for (let k = 0; k < length; k++) {
    if (!put(env, x, y - k, z, k === length - 1 ? tip : id)) break;
    n++;
  }
  return n;
}
