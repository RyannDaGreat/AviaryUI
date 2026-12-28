/**
 * The Spindle's maths: the spiral stair as a function of a cell, the tiers' radii and the walls. Pure, so the generator and the tests share it.
 * Heights are block cells; a cell y holds a block whose top face is at y + 1 (the feet of a player on it stand at y + 1).
 */
import {TOWER} from "./age.js";

/** The stair climbs from the ground's top face (TOWER.floor + 1) to the cupola floor's top face (TOWER.cupolaFloor + 1) in half block steps. */
const RISE = 0.5;
/** Angle where the stair starts (south, where the door is): atan2(z, x) with z pointing south. */
const PHI0 = Math.PI / 2;
const STEPS = (TOWER.cupolaFloor - TOWER.floor) / RISE;
/** The cupola floor has a hole over the last turn of the stair from this step on (a player 2 blocks tall must not meet the floor). */
export const HOLE_FROM = STEPS - 12;

/**
 * Pure function. The stair steps inside one cell column: a cell is in the stair's ring for every turn of the spiral, so a column holds up to
 * four steps, one per turn, 12 blocks apart.
 *
 * @param {number} x - cell x
 * @param {number} z - cell z
 * @returns {{j: number, y: number, full: boolean}[]} step index (0 at the door), the cell y of the block, and whether it is a full block (else a bottom slab)
 * @example stairSteps(0, 5) // [{j: 0, y: 46, full: false}, {j: 24, y: 58, full: false}, ...] (the first turn starts at the door)
 * @example stairSteps(0, 0) // [] (the middle is the spindle, not stair)
 */
export function stairSteps(x, z) {
  const dx = x - TOWER.x, dz = z - TOWER.z, r = Math.hypot(dx, dz), {r0, r1, pitch} = TOWER.stair;
  if (r < r0 || r > r1) return [];
  const turn = ((Math.atan2(dz, dx) - PHI0) / (2 * Math.PI) % 1 + 1) % 1, out = [];
  for (let n = 0; ; n++) {
    const j = Math.floor((turn + n) * pitch / RISE);
    if (j >= STEPS) break;
    out.push({j, y: TOWER.floor + 1 + Math.floor(j / 2), full: j % 2 === 1});
  }
  return out;
}

/** The stair's rails: a fence on the steps closer to the axis than RAIL_IN or farther than RAIL_OUT (the walking lane is between), from step RAIL_FROM (the foot of the stair stays open to the door). */
export const RAIL_IN = 4, RAIL_OUT = 5.4, RAIL_FROM = 4;

/**
 * Pure function. Whether a fence stands on a stair step: on the lane's two edges, from the foot of the stair to where the cupola floor takes over.
 *
 * @param {number} x - cell x
 * @param {number} z - cell z
 * @param {number} j - step index (stairSteps)
 * @returns {boolean}
 * @example hasRail(0, 5, 30) // false (the lane: 5 blocks from the axis)
 * @example hasRail(0, 3, 30) // true (the inner edge)
 * @example hasRail(0, 5, 0) // false (the foot of the stair stays open)
 */
export function hasRail(x, z, j) {
  const r = axisDistance(x, z);
  return j >= RAIL_FROM && j < HOLE_FROM && (r < RAIL_IN || r > RAIL_OUT);
}

/**
 * Pure function. The outer radius of the tower's wall at a height, for tier k, and the first y of each tier's wall.
 *
 * @param {number} k - tier 0..4
 * @returns {{y0: number, y1: number, roof: number, R: number}} wall cells y0..y1 (8 cells), the roof cell y, the outer radius
 * @example tierAt(0) // {y0: 46, y1: 53, roof: 54, R: 9.5}
 */
export function tierAt(k) {
  const y0 = TOWER.floor + 1 + k * TOWER.tierH;
  return {y0, y1: y0 + TOWER.tierH - 2, roof: y0 + TOWER.tierH - 1, R: TOWER.tiers[k]};
}

/** Pure function. The cell's distance from the tower's axis (the middle of cell TOWER.x, TOWER.z; the column kit's cell coordinates). @example axisDistance(3, 4) // 5 */
export const axisDistance = (x, z) => Math.hypot(x - TOWER.x, z - TOWER.z);

/**
 * Pure function. The cells of the tower's door: three columns of the south wall, three blocks high, one column for each machine (x = -1 is the
 * Weighbridge, 0 the Chime Run, 1 the Tumble Board). The generator fills them with seals and the runtime clears a column when its machine is solved.
 *
 * @returns {{x: number, y: number, z: number, k: number}[]}
 * @example doorCells().length > 9 // true (the wall is thicker than one cell on a curve)
 * @example doorCells().every(d => d.k >= 0 && d.k <= 2) // true
 */
export function doorCells() {
  const out = [], R = TOWER.tiers[0];
  for (let x = -1; x <= 1; x++) for (let z = 0; z <= Math.ceil(R); z++) if (axisDistance(x, z) >= R - 1 && axisDistance(x, z) <= R) for (let y = TOWER.floor + 1; y <= TOWER.floor + 3; y++) out.push({x, y, z, k: x + 1});
  return out;
}
