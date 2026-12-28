/**
 * Stair corners. A stair block stores only its facing and half (that is the block id); whether it is straight, an inner corner or an outer
 * corner is worked out from the four stairs around it, every time it is meshed, collided with or aimed at, so a corner appears and
 * disappears as neighbours are placed and broken with nothing saved.
 *
 * The rule is the one players know: a stair that has a perpendicular stair in front of it (on the side it climbs toward) turns into an
 * outer corner, unless the stair beside it on the open side would carry on its own row; a perpendicular stair behind it makes an inner
 * corner. Only stairs of the same half join.
 */
import {STEP, opposite, stairBoxes} from "./boxes.js";

/** Whether two facings run along the same axis (n and s, or e and w). @example sameAxis(0, 2) // true */
const sameAxis = (a, b) => (a & 1) === (b & 1);

/**
 * Pure function. The corner shape of a stair.
 *
 * @param {number} facing - 0 n, 1 e, 2 s, 3 w
 * @param {"bottom"|"top"} half
 * @param {(dx: number, dz: number) => ({facing: number, half: string}|null)} stairAt - the stair at a horizontal offset from this block, or null
 * @returns {{kind: "straight"|"outer"|"inner", side: number}} side = the facing of the stair that makes the corner
 *
 * @example stairShape(0, "bottom", () => null) // {kind: "straight", side: 0}
 * @example stairShape(0, "bottom", (dx, dz) => dz === -1 ? {facing: 1, half: "bottom"} : null) // {kind: "outer", side: 1}
 * @example stairShape(0, "bottom", (dx, dz) => dz === 1 ? {facing: 3, half: "bottom"} : null) // {kind: "inner", side: 3}
 * @example stairShape(0, "bottom", (dx, dz) => dz === -1 ? {facing: 1, half: "top"} : null) // {kind: "straight", side: 0}
 */
export function stairShape(facing, half, stairAt) {
  const joins = s => s && s.half === half && !sameAxis(s.facing, facing);
  /** A corner may only form when the cell on the corner's open side is not a stair of this row (it would make a straight run). */
  const free = dir => { const s = stairAt(...STEP[dir]); return !(s && s.facing === facing && s.half === half); };
  const front = stairAt(...STEP[facing]);
  if (joins(front) && free(opposite(front.facing))) return {kind: "outer", side: front.facing};
  const back = stairAt(...STEP[opposite(facing)]);
  if (joins(back) && free(back.facing)) return {kind: "inner", side: back.facing};
  return {kind: "straight", side: facing};
}

const cache = new Map();

/**
 * Pure function. The boxes of a stair given its neighbours (cached: the answer has few distinct values).
 *
 * @param {number} facing
 * @param {"bottom"|"top"} half
 * @param {(dx: number, dz: number) => ({facing: number, half: string}|null)} stairAt
 * @returns {number[][]} boxes in 16ths
 *
 * @example stairBoxesAt(0, "bottom", () => null) // [[0, 0, 0, 16, 8, 16], [0, 8, 0, 16, 16, 8]]
 */
export function stairBoxesAt(facing, half, stairAt) {
  const {kind, side} = stairShape(facing, half, stairAt);
  const key = `${facing}${half}${kind}${side}`;
  if (!cache.has(key)) cache.set(key, stairBoxes(facing, half, kind, side));
  return cache.get(key);
}
