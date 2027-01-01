/**
 * What an actor can touch: how far, and with nothing solid in the way. Pure rules over a block reader, so they run without a world object.
 */
import {blocks} from "../blocks.js";

/** Height (blocks) of an actor's eye over its feet: a villager is about as tall as the 1.25 high gnome body, and looks from near the top. Not approved by owner. */
export const EYE_HEIGHT = 1.0;
/** Distance (blocks) between the samples of the line of sight. Under half a block, so the line cannot slip through the corner of a solid cell. */
const SIGHT_STEP = 0.2;

/**
 * Pure function. The eye of a body.
 *
 * @param {{x: number, y: number, z: number}} body - feet position
 * @returns {number[]} [x, y, z]
 *
 * @example eyeOf({x: 1, y: 40, z: 2}) // [1, 41, 2]
 */
export const eyeOf = body => [body.x, body.y + EYE_HEIGHT, body.z];

/**
 * Pure function. The point in the middle of a cell.
 *
 * @example centreOf({x: 1, y: 2, z: 3}) // [1.5, 2.5, 3.5]
 */
export const centreOf = c => [c.x + 0.5, c.y + 0.5, c.z + 0.5];

/**
 * Pure function. Distance between two points.
 *
 * @example distance([0, 0, 0], [3, 4, 0]) // 5
 */
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * Query. Whether a solid block lies on the straight line between two points, not counting the cells in `except` (the cell aimed at, and the one the
 * viewer stands in). A cell that is not loaded counts as solid (the world's rule: physics treats it so).
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {number[]} from
 * @param {number[]} to
 * @param {Array<{x: number, y: number, z: number}>} [except]
 * @returns {boolean}
 *
 * @example blockedBetween((x, y, z) => y === 0 && x === 1 ? 1 : 0, [0.5, 0.5, 0.5], [2.5, 0.5, 0.5]) // true when block id 1 is solid
 */
export function blockedBetween(getBlock, from, to, except = []) {
  const length = distance(from, to), steps = Math.ceil(length / SIGHT_STEP);
  for (let i = 1; i < steps; i++) {
    const k = i / steps, x = Math.floor(from[0] + (to[0] - from[0]) * k), y = Math.floor(from[1] + (to[1] - from[1]) * k), z = Math.floor(from[2] + (to[2] - from[2]) * k);
    if (except.some(c => c.x === x && c.y === y && c.z === z)) continue;
    const id = getBlock(x, y, z);
    if (id < 0 || (id > 0 && blocks[id].solid)) return true;
  }
  return false;
}

/**
 * Pure function. The point of a block cell nearest to a point (the point itself when it lies inside the cell).
 *
 * @param {{x: number, y: number, z: number}} cell
 * @param {number[]} p
 * @returns {number[]}
 *
 * @example nearestPoint({x: 0, y: 0, z: 0}, [3, 0.5, 0.5]) // [1, 0.5, 0.5]
 * @example nearestPoint({x: 0, y: 0, z: 0}, [0.2, 0.2, 0.2]) // [0.2, 0.2, 0.2]
 */
export const nearestPoint = (cell, p) => [cell.x, cell.y, cell.z].map((lo, i) => Math.min(lo + 1, Math.max(lo, p[i])));

/**
 * Pure function. The point of a creature's body box nearest to a point (the point itself when it lies inside): the body is a box w wide and h tall standing on its feet.
 *
 * @param {{x: number, y: number, z: number, w: number, h: number}} body - feet position and size
 * @param {number[]} p
 * @returns {number[]}
 *
 * @example nearestPointOnBody({x: 0, y: 0, z: 0, w: 1, h: 2}, [3, 1, 0]) // [0.5, 1, 0]
 * @example nearestPointOnBody({x: 0, y: 0, z: 0, w: 1, h: 2}, [0.1, 0.5, 0.1]) // [0.1, 0.5, 0.1]
 */
export const nearestPointOnBody = (body, p) => {
  const half = body.w / 2, lo = [body.x - half, body.y, body.z - half], hi = [body.x + half, body.y + body.h, body.z + half];
  return p.map((v, i) => Math.min(hi[i], Math.max(lo[i], v)));
};

/**
 * Pure function. The point a shot is aimed at: a creature's middle (halfway up its body), a cell's middle, or a point as it is.
 *
 * @param {{body: {x: number, y: number, z: number, h: number}}|{x: number, y: number, z: number}|number[]} target
 * @returns {number[]} [x, y, z]
 *
 * @example aimPointOf({body: {x: 1, y: 0, z: 2, h: 1}}) // [1, 0.5, 2]
 * @example aimPointOf({x: 1, y: 2, z: 3}) // [1.5, 2.5, 3.5]
 * @example aimPointOf([1, 2, 3]) // [1, 2, 3]
 */
export const aimPointOf = target => Array.isArray(target) ? target : target.body ? [target.body.x, target.body.y + target.body.h / 2, target.body.z] : centreOf(target);
