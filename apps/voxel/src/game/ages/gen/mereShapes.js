/**
 * Shapes of Mirrormere shared by its generator and its machine: the bed of the mere, everything solid standing in it, which cells
 * hold water, the boardwalks, and the path of the beam through the mirrors. All pure, so the machine can drain cells it has never
 * loaded and draw the beam without reading the world.
 */
import {MERE, MERE_ISLAND, MERE_TOWER, MERE_ISLET, MERE_SUN, MERE_MIRRORS, MERE_RUINS} from "../placeLayouts.js";

/** Steps up the island's south side for after the mere is drained: [x, y, z] of each stair block, bottom first. */
export const MERE_STEPS = [[0, 33, 10], [0, 34, 9], [0, 35, 8]];
/** The beam goes no further than this past the mere's edge: it fades over the shore (and never reaches the trees). */
const BEAM_SHORE = 2;
const LOCK = [0, MERE.beamY, 0];
const inBox = ([x0, y0, z0, x1, y1, z1], x, y, z) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1;

/**
 * Pure function. Top block y of the mere's bed at a cell (undefined off the mere): flat floor in the middle, climbing over the bank.
 *
 * @example bedTop(0, 0) // 32
 * @example bedTop(22, 0) // 37
 * @example bedTop(25, 0) // 40  (the bed meets the water line a block inside the edge: the shore is one step up, so a walker can climb out of the drained mere)
 * @example bedTop(40, 0) // undefined
 */
export function bedTop(x, z) {
  const d = Math.hypot(x, z), depth = MERE.water - MERE.floor;
  if (d >= MERE.r) return undefined;
  return MERE.floor + Math.max(0, Math.min(depth, Math.round((d - (MERE.r - MERE.bank)) * depth / (MERE.bank - 1))));
}

/**
 * Pure function. Whether a cell in the mere is taken by something standing in it: the island, the tower, the islet, a mirror post,
 * a ruin or a step.
 *
 * @example standing(0, 40, 0) // true  (the tower)
 * @example standing(10, 38, 10) // false
 */
export function standing(x, y, z) {
  const d = Math.hypot(x, z);
  if (d <= MERE_ISLAND.r && y <= MERE_ISLAND.top) return true;
  if (d <= MERE_TOWER.r && y <= MERE_TOWER.top) return true;
  if (Math.hypot(x - MERE_ISLET.x, z - MERE_ISLET.z) <= MERE_ISLET.r && y <= MERE_ISLET.top) return true;
  if (MERE_MIRRORS.some(([mx, mz]) => mx === x && mz === z) && y < MERE.beamY) return true;
  if (MERE_RUINS.some(b => inBox(b, x, y, z))) return true;
  return MERE_STEPS.some(([sx, sy, sz]) => sx === x && sy === y && sz === z);
}

/**
 * Pure function. Whether a cell holds the mere's water (before it is drained).
 *
 * @example isMereWater(10, 38, 10) // true
 * @example isMereWater(10, 41, 10) // false
 * @example isMereWater(0, 38, 0) // false (the tower)
 */
export function isMereWater(x, y, z) {
  const bed = bedTop(x, z);
  return bed !== undefined && y > bed && y <= MERE.water && !standing(x, y, z);
}

/**
 * Pure function. Boardwalk cells from mirror post i out to the shore, along the post's longer axis, one above the water.
 *
 * @example boardwalkCells(2)[0] // [0, 41, -17]
 * @example boardwalkCells(0).length // 7
 */
export function boardwalkCells(i) {
  const [mx, mz] = MERE_MIRRORS[i], alongX = Math.abs(mx) >= Math.abs(mz), sx = alongX ? Math.sign(mx) : 0, sz = alongX ? 0 : Math.sign(mz), out = [];
  for (let k = 1; Math.hypot(mx + sx * k, mz + sz * k) <= MERE.r + 1; k++) out.push([mx + sx * k, MERE.water + 1, mz + sz * k]);
  return out;
}

/**
 * Pure function. A beam's new heading after a mirror: "/" (setting 0) or "\" (setting 1), seen from above with north up.
 *
 * @example turn(0, [1, 0]) // [0, -1]  (east, then north)
 * @example turn(1, [1, 0]) // [0, 1]   (east, then south)
 */
export const turn = (setting, [dx, dz]) => setting === 0 ? [-dz || 0, -dx || 0] : [dz, dx];

/**
 * Pure function. The beam from the sun stone through the mirrors: the cells it lights (with the axis it runs along) and whether it
 * reaches the lock on the tower.
 *
 * @param {number[]} settings - one per mirror, 0 or 1
 * @returns {{cells: Array<[number, number, number, string]>, lock: boolean}}
 *
 * @example traceBeam([0, 0, 1, 0, 0]).lock // true
 * @example traceBeam([1, 1, 0, 1, 0]).lock // false
 */
export function traceBeam(settings) {
  const y = MERE.beamY, cells = [], seen = new Set();
  let [x, z] = [MERE_SUN[0], MERE_SUN[2]], dir = [1, 0];
  for (;;) {
    x += dir[0]; z += dir[1];
    if (x === LOCK[0] && z === LOCK[2]) return {cells, lock: true};
    const m = MERE_MIRRORS.findIndex(([mx, mz]) => mx === x && mz === z);
    if (m >= 0) {
      const key = `${m}:${dir}`;
      if (seen.has(key)) return {cells, lock: false}; // a loop of mirrors: the light has nowhere new to go
      seen.add(key); dir = turn(settings[m], dir); continue;
    }
    if (standing(x, y, z) || Math.hypot(x, z) > MERE.r + BEAM_SHORE) return {cells, lock: false};
    cells.push([x, y, z, dir[0] ? "x" : "z"]);
  }
}
