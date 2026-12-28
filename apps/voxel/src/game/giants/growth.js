/**
 * How a planted bean grows. sim.js turns a bean_shoot into bean_stem (its `ripens`), then calls `stalkStep` for it: the rest of the layer (the other three
 * stem cells, the vines, the wing of leaves) and a new shoot above, or the crown (a cloud perch) at the top. The shape comes from stalk.js, the same as the
 * generated beanstalk of the Land of Giants, so a player can build it by hand from the same blocks.
 */
import {blocks, ID} from "../blocks.js";
import {STALK, stalkLayer, stalkCrown} from "./stalk.js";

/** The sound of the stalk growing, played at the new layer every this many layers. */
const SOUND_EVERY = 6;

/**
 * Pure function. The blocks to place when layer i of a stalk has grown: [dx, dy, dz, key] from the cell of the stem that just formed (its own cell is
 * not listed): the rest of the layer, then a new shoot above, or the crown when the stalk is `height` layers tall.
 *
 * @param {number} i - layer that just formed (0 at the bean)
 * @param {number} [height] - layers in the stalk
 * @returns {Array<[number, number, number, string]>}
 * @example stepCells(0).filter(c => c[3] === "bean_shoot").length // 1
 * @example stepCells(STALK.height - 1).some(c => c[3] === "cloud_block") // true
 * @example stepCells(5).every(([dx, dy, dz]) => dy === 0 ? dx !== 0 || dz !== 0 : true) // true
 */
export function stepCells(i, height = STALK.height) {
  const cells = stalkLayer(i).filter(([dx, dz]) => dx !== 0 || dz !== 0).map(([dx, dz, key]) => [dx, 0, dz, key]);
  if (i + 1 < height) cells.push([0, 1, 0, "bean_shoot"]);
  else for (const [dx, dy, dz, key] of stalkCrown()) cells.push([dx, 1 + dy, dz, key]);
  return cells;
}

/**
 * Pure function. Whether a stalk may grow into a cell holding block `id`: air, a plant, or a leaf (never into ground or a building).
 *
 * @example canGrowInto(0) // true
 * @example canGrowInto(1) // false (stone)
 */
export const canGrowInto = id => id === 0 || (id > 0 && (!!blocks[id].replaceable || !!blocks[id].leaf));

/**
 * Query. The layer a stem cell is: the number of stem blocks directly under it.
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z
 * @example // a stem at the foot of a stalk: stemsBelow(world, x, y, z) // 0
 */
export function stemsBelow(world, x, y, z) {
  let n = 0;
  while (world.getBlock(x, y - 1 - n, z) === ID.bean_stem) n++;
  return n;
}

/**
 * Command. Grows one layer: the shoot at (x, y, z) has just become stem. Places the cells of stepCells that are free; cells in unloaded columns are skipped.
 *
 * @param {object} sim - sim.js Sim (needs `set`, `world`, `hooks.sound`)
 * @param {number} x @param {number} y @param {number} z
 */
export function stalkStep(sim, x, y, z) {
  const i = stemsBelow(sim.world, x, y, z);
  for (const [dx, dy, dz, key] of stepCells(i)) {
    const here = sim.world.getBlock(x + dx, y + dy, z + dz);
    if (here >= 0 && canGrowInto(here)) sim.set(x + dx, y + dy, z + dz, ID[key]);
  }
  if (i % SOUND_EVERY === 0) sim.hooks.sound("place_leaves", x, y, z);
}
