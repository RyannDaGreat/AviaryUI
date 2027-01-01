/**
 * Chimney heat: what makes a smokestack smoke. A smokestack (or steam vent) smokes when a fire burns below it with nothing solid in
 * between, the way a real chimney draws. The same rule serves the player's stack and every stack the generator builds, so there is
 * one path: a hollow shaft, a fire at its foot, a stack on top.
 */
import {blocks} from "../blocks.js";

/** Item keys of blocks that burn all the time (a fireplace and a stove carry a fire, a kiln and a forge are fired). */
const HEAT_ITEMS = new Set(["campfire", "kiln", "forge", "fireplace", "beam_oven"]);
/** Longest shaft, in blocks, a fire can draw up: the Smoke Stack wonder is 34 tall, so a stack on top of it must still see a fire at the foot. */
export const MAX_FLUE = 40;

/** Whether a block id is a heat source (1) or not (0), by id. */
export const HEAT = new Uint8Array(blocks.length);
for (const b of blocks) if (HEAT_ITEMS.has(b.item) || b.liquid === "lava" || b.key.startsWith("stove_lit") || b.key === "kiln_grate_hot" || b.key === "kiln_lit" || b.key === "oven_lit") HEAT[b.id] = 1;

/**
 * Query. How far below the cell (x, y, z) a heat source sits in a clear shaft: 0 when there is none within MAX_FLUE or a solid block shuts the shaft first.
 * Air, ladders, torches and other non-solid blocks leave the shaft open.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock - block id at a cell
 * @param {number} x @param {number} y @param {number} z - the cell of the stack block itself
 * @returns {number} blocks down to the fire (1 = the fire is right under the stack), or 0
 *
 * @example flueDepth((x, y, z) => y === 3 ? ID.campfire : 0, 0, 10, 0) // 7
 * @example flueDepth((x, y, z) => y === 8 ? ID.stone : y === 3 ? ID.campfire : 0, 0, 10, 0) // 0 (stone shuts the shaft)
 */
export function flueDepth(getBlock, x, y, z) {
  for (let depth = 1; depth <= MAX_FLUE; depth++) {
    const id = getBlock(x, y - depth, z);
    if (id < 0) return 0; // not loaded yet (World.getBlock gives -1): no verdict, ask again later
    if (HEAT[id]) return depth;
    if (blocks[id].solid) return 0;
  }
  return 0;
}
