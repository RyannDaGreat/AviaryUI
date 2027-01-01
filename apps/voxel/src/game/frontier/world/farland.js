/**
 * What the Frontier's towns look like from far away: the far land (lod/) shows each town's building masses, square, lanes and wall ring.
 * One source of truth: the picture comes from the SAME painter the chunks use (paint.js `paintTown`, from the same plan), run once per town
 * into a top-view raster (the highest solid block of every column and its height); nothing about a building is described twice, so the far
 * town matches the near one whatever the painter draws. Runs in the far land worker and on the main thread: no DOM, no three.js.
 * Every number here is invented and not approved by owner.
 */
import {blocks} from "../../blocks.js";
import {paintTown, GROUND_Y} from "./paint.js";
import {paintStores} from "./stores.js";

/**
 * Blocks above GROUND_Y the raster keeps. A technical limit of the grid's memory (one 16-bit id per block): the tallest thing a town paints
 * is a guard tower (GROUND_Y + 9), a hall's bell or a stepped roof (about GROUND_Y + 12), a chimney; higher puts are dropped.
 */
const LAYERS = 32;
/** Blocks the raster reaches past a town's wall (or reach), for the wall towers and a lot's yard stack. */
const MARGIN = 4;

/**
 * Pure function. The square a town's raster covers, [x0, z0, x1, z1] inclusive.
 * @param {{cx: number, cz: number, reach: number, wall: number}} town
 * @example townBox({cx: 100, cz: 200, reach: 50, wall: 56}) // [40, 140, 160, 260]
 */
export const townBox = town => { const r = Math.max(town.reach, town.wall) + MARGIN; return [town.cx - r, town.cz - r, town.cx + r, town.cz + r]; };

/**
 * Near-pure function (runs the painter: allocates and fills a grid). The top view of one town as the painter draws it.
 *
 * @param {object} town - a plan town (plan.js)
 * @param {object} ground - paint.js makeGround result (the wall's foot follows the ground)
 * @returns {{box: number[], width: number, top: Int16Array, id: Uint16Array}} per column, row by row from the box's (x0, z0): `top` the y of the highest solid block (-1: none), `id` its block id
 */
export function rasterOfTown(town, ground) {
  const box = townBox(town), width = box[2] - box[0] + 1, depth = box[3] - box[1] + 1;
  const grid = new Uint16Array(width * depth * LAYERS);
  const put = (x, y, z, id) => {
    const layer = y - GROUND_Y;
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3] || layer < 0 || layer >= LAYERS) return;
    grid[((z - box[1]) * width + (x - box[0])) * LAYERS + layer] = id;
  };
  paintTown(put, () => {}, town, ground, () => true);
  paintStores(put, town); // the workplaces' chests are drawn after paintTown in the chunks (terrain.js)
  const top = new Int16Array(width * depth).fill(-1), id = new Uint16Array(width * depth);
  for (let c = 0; c < width * depth; c++) {
    for (let layer = LAYERS - 1; layer >= 0; layer--) {
      const b = grid[c * LAYERS + layer];
      if (b && blocks[b].solid) { top[c] = GROUND_Y + layer; id[c] = b; break; }
    }
  }
  return {box, width, top, id};
}

/**
 * Near-pure function (caches the rasters it makes). The far view of a plan's towns.
 *
 * @param {{towns: object[]}} plan
 * @param {object} ground - paint.js makeGround result
 * @returns {{at: (x: number, z: number) => ({y: number, id: number}|null)}} `at`: the highest solid block of the town column at (x, z) (y of its top block, block id), or null outside every town and where the painter draws nothing solid
 * @example // makeFarTowns(PLAN, ground).at(PLAN.towns[0].cx, PLAN.towns[0].cz) // {y: 40, id: <flagstone>} (the square's floor)
 */
export function makeFarTowns(plan, ground) {
  const boxes = plan.towns.map(townBox); // once: `at` runs for every sampled column
  const bounds = [Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])), Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3]))];
  const rasters = new Map();
  const rasterOf = i => { let r = rasters.get(i); if (!r) { r = rasterOfTown(plan.towns[i], ground); rasters.set(i, r); } return r; };
  return {
    at(x, z) {
      if (x < bounds[0] || x > bounds[2] || z < bounds[1] || z > bounds[3]) return null; // one rectangle test for the land beyond every town
      for (let i = 0; i < boxes.length; i++) {
        const [x0, z0, x1, z1] = boxes[i];
        if (x < x0 || x > x1 || z < z0 || z > z1) continue;
        const r = rasterOf(i), c = (z - z0) * r.width + (x - x0);
        return r.top[c] < 0 ? null : {y: r.top[c], id: r.id[c]};
      }
      return null;
    },
  };
}
