/**
 * Small queries the underground kinds share: what a creature or the player stands on, and whether it is a block a burrower can run under.
 * Every function reads blocks through `world.getBlock` and the registry, so they need a loaded world; the pure ones say so.
 */
import {blocks, ID} from "../../blocks.js";

/** How far (blocks) down from a start height a surface is looked for. */
export const SURFACE_SCAN = 6;

/**
 * Pure function. Whether a block id is soft ash a worm can run under: ash or grey ash.
 *
 * @param {number} id
 * @returns {boolean}
 * @example isAshId(ID.grey_ash) // true
 * @example isAshId(ID.basalt) // false
 */
export const isAshId = id => id === ID.ash || id === ID.grey_ash;

/** Pure function. Whether a block id is a solid, non-liquid block (something that holds a creature up). @example isFirm(ID.basalt) // true */
export const isFirm = id => id > 0 && blocks[id].solid && !blocks[id].liquid;

/**
 * Query. The surface under a point: the first firm block at or under (x, fromY), scanning down at most `depth` blocks.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world
 * @param {number} x @param {number} fromY @param {number} z - world position (floored for the lookup) @param {number} [depth] - blocks to scan (default SURFACE_SCAN)
 * @returns {{y: number, id: number}|null} y: the height of a creature standing on it (top of the block); null when nothing firm is in reach
 */
export function surfaceUnder(world, x, fromY, z, depth = SURFACE_SCAN) {
  const cx = Math.floor(x), cz = Math.floor(z), top = Math.floor(fromY);
  for (let y = top; y > top - depth; y--) {
    const id = world.getBlock(cx, y, cz);
    if (isFirm(id)) return {y: y + 1, id};
  }
  return null;
}

/**
 * Query. Whether a position is a lava cell.
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z
 * @returns {boolean}
 */
export const lavaAt = (world, x, y, z) => { const id = world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)); return id > 0 && blocks[id].liquid === "lava"; };
