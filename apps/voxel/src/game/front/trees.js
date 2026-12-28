/**
 * The jungle's palms: a tree for most cells of a grid in the jungle's stretch, away from the road. Trees are not pieces (no soldiers, thousands of them): each column asks
 * `treesIn` for the trees that can reach it (a canopy is TREE_REACH wide) and draws them clipped, so every column agrees on a tree without storing it.
 * Pure functions of the seed. The Front's other Act II lands have no trees.
 */
import {hash3, rand01} from "../noise.js";
import {roadDistance} from "./route.js";

/** The stretch with trees (x range), the grid cell (blocks) with at most one tree in it, the share of cells that hold one, and how close to the road's middle line (blocks, route.js roadDistance) none stands. */
export const JUNGLE = {x0: 1900, x1: 2350, cell: 5, share: 0.55, roadClear: 7};
/** Tree height range (blocks over the ground) and the canopy's radius; a canopy reaches this far from the trunk. */
export const TREE = {least: 6, spread: 5, canopy: 2};
export const TREE_REACH = TREE.canopy;
const SALT = {exists: 9101, x: 9102, z: 9103, h: 9104};

/**
 * Pure function. The trees whose canopy or trunk can touch the box x0..x1 by z0..z1.
 * @param {number} seed @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1
 * @returns {{x: number, z: number, h: number}[]} trunk cell and height over the ground
 * @example treesIn(1, 1900, -60, 1960, 60).length > 20 // true
 * @example treesIn(1, 100, -60, 160, 60).length // 0
 */
export function treesIn(seed, x0, z0, x1, z1) {
  const out = [], C = JUNGLE.cell;
  for (let ix = Math.floor((x0 - TREE_REACH) / C); ix <= Math.floor((x1 + TREE_REACH) / C); ix++) for (let iz = Math.floor((z0 - TREE_REACH) / C); iz <= Math.floor((z1 + TREE_REACH) / C); iz++) {
    const h = salt => rand01(hash3(seed + salt, ix, iz, 0));
    if (h(SALT.exists) > JUNGLE.share) continue;
    const x = ix * C + Math.floor(h(SALT.x) * C), z = iz * C + Math.floor(h(SALT.z) * C);
    if (x < JUNGLE.x0 || x > JUNGLE.x1 || roadDistance(x, z) <= JUNGLE.roadClear) continue;
    out.push({x, z, h: TREE.least + Math.floor(h(SALT.h) * TREE.spread)});
  }
  return out;
}
