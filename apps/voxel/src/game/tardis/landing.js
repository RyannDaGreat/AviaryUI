/**
 * Where a box lands and what the scanner shows of the land round it: pure functions over the terrain's ground height (`surfaceY`), so the interior's flight (interior.js) and the tests share them.
 */
import {SEA} from "../constants.js";
import {STEP_CELLS} from "./plan.js";
import {centreOf} from "./boxes.js";

/**
 * Query (pure of its arguments). Where a box lands: the ground cell over (x, z), as an anchor (base of the box), its door facing the lowest ground round it. A box of `size` cells across stands on the
 * highest ground under any cell it may cover (the anchor and the `size - 1` cells round it), and its door looks at the lowest ground beyond that.
 *
 * @param {{surfaceY: Function}} terrain @param {number} x @param {number} z
 * @param {number} [size] - cells across: 1 for the small box, 2 for the large one
 * @returns {{x: number, y: number, z: number, f: number}}
 * @example landingBox({surfaceY: () => 70}, 3.5, 4.5) // {x: 3, y: 71, z: 4, f: 3}
 * @example landingBox({surfaceY: (x, z) => z < 4 ? 72 : 70}, 3.5, 4.5, 2).y // 73 (the high ground under the 2 x 2 box counts)
 */
export function landingBox(terrain, x, z, size = 1) {
  const bx = Math.floor(x), bz = Math.floor(z), reach = size - 1;
  let here = -Infinity;
  for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) here = Math.max(here, terrain.surfaceY(bx + dx, bz + dz));
  const rise = f => { const [dx, dz] = STEP_CELLS[f]; return Math.max(terrain.surfaceY(bx + dx * (size + 1), bz + dz * (size + 1)), terrain.surfaceY(bx + dx * (size + 2), bz + dz * (size + 2))) - here; }; // how much higher the ground in front of the door is
  const f = [0, 1, 2, 3].reduce((best, g) => rise(g) < rise(best) ? g : best, (bx + bz) & 3); // the door faces the lowest ground, so it opens onto open air and not a hillside
  return {x: bx, y: here + 1, z: bz, f};
}

/**
 * Query (pure of its arguments). How rough the ground is round a cell: the largest difference in height between it and any of its eight neighbours.
 *
 * @param {{surfaceY: Function}} terrain @param {number} x @param {number} z
 * @returns {number}
 * @example roughness({surfaceY: (x, z) => x === 1 ? 73 : 70}, 0, 0) // 3
 */
export function roughness(terrain, x, z) {
  const here = terrain.surfaceY(x, z);
  let worst = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) worst = Math.max(worst, Math.abs(terrain.surfaceY(x + dx, z + dz) - here));
  return worst;
}

/**
 * Query (pure of its arguments). The land the scanner shows: heights of the real ground along the line out of the box's front door, as block counts above the box's feet, and whether each
 * is under the sea.
 *
 * @param {{surfaceY: Function}} terrain @param {{x: number, y: number, z: number, f: number}} box
 * @param {number} count - samples @param {number} range - blocks from the door to the last sample
 * @returns {{h: number, sea: boolean}[]}
 * @example horizon({surfaceY: (x, z) => 70 + x}, {x: 0, y: 71, z: 0, f: 1}, 3, 6).map(p => p.h) // [2, 4, 6]
 */
export function horizon(terrain, box, count, range) {
  const [dx, dz] = STEP_CELLS[box.f], c = centreOf(box);
  return Array.from({length: count}, (_, i) => {
    const d = (i + 1) * range / count, y = terrain.surfaceY(Math.floor(c.x + dx * d), Math.floor(c.z + dz * d));
    return {h: y - (box.y - 1), sea: y <= SEA};
  });
}
