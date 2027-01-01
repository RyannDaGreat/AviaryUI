/**
 * The world's side of a gatherer's errand (actor/gather.js): which wild plant blocks there are round a villager. Pure readers over a block reader, so they run in node tests.
 * Every figure here is invented, not approved by owner.
 */
import {ID} from "../../blocks.js";

/** Blocks below and above a villager's feet that a plant is looked for (a slope of a few blocks; plants grow on the ground). */
const LOOK_BELOW = 4, LOOK_ABOVE = 3;

/**
 * Pure function. The block ids of a list of block keys.
 *
 * @param {string[]} keys - block keys (blocks.js `ID`)
 * @returns {Set<number>}
 *
 * @example [...forageIds(["tallgrass", "reed"])].length // 2
 * @example forageIds(["no_such_plant"]) // throws: no such block
 */
export function forageIds(keys) {
  return new Set(keys.map(k => { if (ID[k] === undefined) throw new Error(`forageIds: no block ${k}`); return ID[k]; }));
}

/**
 * Query. The wanted plant block nearest to a point, not in `tried`: scans the columns round the point out to `radius` blocks and a few blocks up and down.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {{x: number, y: number, z: number}} from - feet
 * @param {Set<number>} ids - block ids wanted
 * @param {number} radius - blocks sideways
 * @param {Set<string>} tried - "x,y,z" cells not to return
 * @returns {{x: number, y: number, z: number}|null}
 *
 * @example findForage((x, y, z) => (x === 3 && y === 0 && z === 1 ? 7 : 0), {x: 0.5, y: 0, z: 0.5}, new Set([7]), 8, new Set()) // {x: 3, y: 0, z: 1}
 * @example findForage(() => 0, {x: 0, y: 0, z: 0}, new Set([7]), 8, new Set()) // null
 */
export function findForage(getBlock, from, ids, radius, tried) {
  const fx = Math.floor(from.x), fy = Math.floor(from.y), fz = Math.floor(from.z);
  let best = null, bestD = Infinity;
  for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) for (let y = fy - LOOK_BELOW; y <= fy + LOOK_ABOVE; y++) {
    const x = fx + dx, z = fz + dz;
    if (!ids.has(getBlock(x, y, z)) || tried.has(`${x},${y},${z}`)) continue;
    const d = Math.hypot(dx, dz, (y - fy) * 2);
    if (d < bestD) { best = {x, y, z}; bestD = d; }
  }
  return best;
}
