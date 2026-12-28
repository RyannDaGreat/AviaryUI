/**
 * Where a far portal may stand in a world with things on its land: a terrain's raw height (terrain.surfaceY, heightAt) is not what stands there
 * (a farm levels its field, a house covers it, a tree grows from it), so a portal put at that height can end up inside a wall or a crown. This
 * finds the nearest clear, flat, dry ground to a point by reading the generated blocks (a GenWorld: no workers, no meshes).
 */
import {blocks} from "../blocks.js";

/** Furthest (blocks) from the asked point a clear spot is looked for: a farm or a small house is crossed in less. */
const CLEAR_REACH = 14;
/** Open cells needed over the ground: the portal's two cells and the head of the one who walks out. */
const HEADROOM = 3;
/** The ground of the 3 x 3 cells round a spot may differ this much (blocks): a portal does not stand on a step or a roof edge. */
const FLAT_STEP = 1;

/** Candidate offsets [dx, dz] within CLEAR_REACH, nearest first. */
const OFFSETS = (() => {
  const out = [];
  for (let dz = -CLEAR_REACH; dz <= CLEAR_REACH; dz++) for (let dx = -CLEAR_REACH; dx <= CLEAR_REACH; dx++) if (Math.hypot(dx, dz) <= CLEAR_REACH) out.push([dx, dz]);
  return out.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
})();

/** Query. Whether a block id is ground: solid and not a tree part, plant or other soft cover (air is -1 or 0: no definition). */
const isGround = id => { const d = blocks[id]; return !!d && d.solid && !d.liquid && d.cat !== "wood" && d.cat !== "plants" && !d.leaf && !d.soft; };

/**
 * Query (reads generated blocks). The height of the ground at a cell: the highest ground block (not a tree, plant or water), or -1 when the
 * column has none; water, leaves and plants are read through to the ground below them.
 *
 * @param {import("../genworld.js").GenWorld} world
 * @returns {number}
 */
export function groundTop(world, x, z) {
  for (let y = world.topY(x, z); y >= 0; y--) if (isGround(world.getBlock(x, y, z))) return y;
  return -1;
}

/**
 * Query (generates columns). The nearest cell to (x, z) with clear ground: dry ground, open over it (plants may stand there, trees and walls
 * may not), and level with its eight neighbours. Null when none lies within CLEAR_REACH.
 *
 * @param {import("../genworld.js").GenWorld} world - generated blocks (genworld.js)
 * @param {number} x @param {number} z - world cell the portal was asked for
 * @returns {{x: number, y: number, z: number}|null} y is the feet height (the first cell over the ground)
 */
export function clearGround(world, x, z) {
  const fx = Math.floor(x), fz = Math.floor(z);
  for (const [dx, dz] of OFFSETS) {
    const cx = fx + dx, cz = fz + dz, top = groundTop(world, cx, cz);
    if (top < 0) continue;
    let level = true;
    for (let k = 0; k < 9 && level; k++) level = Math.abs(groundTop(world, cx + (k % 3) - 1, cz + Math.floor(k / 3) - 1) - top) <= FLAT_STEP;
    if (!level) continue;
    let open = true;
    for (let h = 1; h <= HEADROOM && open; h++) { const d = blocks[world.getBlock(cx, top + h, cz)]; open = !d || (!d.solid && !d.liquid); }
    if (open) return {x: cx, y: top + 1, z: cz};
  }
  return null;
}
