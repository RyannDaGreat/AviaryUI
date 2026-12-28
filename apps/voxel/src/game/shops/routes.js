/**
 * Where the carriers of a town walk (owner msg 279): from the store at the plaza to the door of each shop, along the streets of the town's lattice
 * (structures/town.js: streets every STREET_GAP blocks, offset half a gap from the centre, blocks of BLOCK_HALF either side of their middle). Pure
 * geometry of the plan; the figures that walk it are in shops/haulers.js.
 */
import {STREET_GAP} from "../structures/town.js";
import {rotateOffset} from "../structures/kit.js";

/** Half a street gap: the distance from a block's middle to the middle line of the street beside it. */
const STREET_OFFSET = STREET_GAP / 2;

/**
 * Pure function. The route from the plaza store to a shop's door: out along the street that leaves the plaza's corner, along the shop's street, and the
 * last half block to the door. Shops stand on the north or south edge of their block (structures/town.js `planRows`, rot 0 and 2), their door cell is on the kerb of
 * the street beside the block, and the street's middle line is the nearest line of the lattice.
 *
 * @param {number[]} centre - [x, z] of the town's middle (the plaza block's middle) @param {{x: number, z: number}} door - the door cell outside the front wall
 * @returns {number[][]} points [x, z] from the store to the door (no two the same)
 *
 * @example haulRoute([0, 0], {x: 3, z: -6}) // [[7, 7], [7, -7], [3.5, -7], [3.5, -5.5]]
 * @example haulRoute([0, 0], {x: 3, z: 8})[1] // [3.5, 7] (the street at z = 7 is the plaza's own: no second leg)
 */
export function haulRoute(centre, door) {
  const [cx, cz] = centre, depot = [cx + STREET_OFFSET, cz + STREET_OFFSET];
  const lineZ = cz + STREET_OFFSET + STREET_GAP * Math.round((door.z - cz - STREET_OFFSET) / STREET_GAP);
  const pts = [depot, [depot[0], lineZ], [door.x + 0.5, lineZ], [door.x + 0.5, door.z + 0.5]];
  return pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
}

/**
 * Pure function. The world cell of a shop's local cell (u, v): the frame at (ox, oz) turned by rot quarter turns (structures/kit.js makeFrame).
 *
 * @param {{ox: number, oz: number, rot: number}} at @param {number} u @param {number} v @returns {number[]} [x, z]
 * @example shopCell({ox: 10, oz: 20, rot: 0}, 2, 3) // [12, 23]
 */
export function shopCell(at, u, v) {
  const [du, dv] = rotateOffset(u, v, at.rot);
  return [at.ox + du, at.oz + dv];
}
