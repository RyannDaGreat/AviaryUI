/**
 * The geysers of the Cinder Shoals (cinder_shoals.js): where the ember vents are, and where in its cycle each one is at a given time. Everything here is a pure function of the
 * world seed, a cell and a clock, so the terrain generator (it puts a vent block at each point) and the game (it makes the vent go off) agree without sharing any state, and
 * every player sees the same vent in the same phase when the clock is the wall clock.
 *
 * A vent cycles forever: quiet, then a tell (steam and a rumble, `tell` seconds), then a blast (a column of fire, `blast` seconds). Each vent has its own period and its own
 * starting point in it, so the field never goes off all at once.
 */
import {hash3, rand01} from "../../noise.js";

/**
 * The small vents: one cell in a grid of `cell` blocks holds a vent with chance `chance`, at least `edge` blocks from the cell's edge (so a vent never stands where another cell's
 * could, and the generator needs only its own cell). `period` the least and most seconds of a cycle; `tell` and `blast` seconds; `radius` the blast's reach across and `height` up
 * (blocks); `damage` (half hearts, fire) and `launch` (blocks per second, straight up).
 */
export const VENT = {cell: 42, chance: 0.7, edge: 4, period: [34, 56], tell: 3.5, blast: 2.5, radius: 1.9, height: 13, damage: 5, launch: 15};
/** The Great Geyser on top of each Cinder Cone: slower, longer and much bigger. Same fields as VENT. */
export const GREAT = {period: [70, 70], tell: 7, blast: 6, radius: 3.2, height: 40, damage: 8, launch: 19};
/** Hash salts of a vent's place, its period and its start in the cycle. */
const SALT = {chance: 8801, x: 8802, z: 8803, period: 8804, phase: 8805};

/**
 * Pure function. The small vent of one cell of the grid, or null: its world cell, its period and its start in the cycle.
 *
 * @param {number} seed @param {number} ix @param {number} iz - cell of the grid
 * @returns {{x: number, z: number, period: number, phase: number, ...typeof VENT}|null}
 * @example smallVent(1, 0, 0) !== null || smallVent(1, 0, 1) !== null || smallVent(1, 1, 0) !== null // true: most cells hold one
 * @example smallVent(1, 3, 4).x >= 3 * VENT.cell + VENT.edge // true
 * @example JSON.stringify(smallVent(1, 3, 4)) === JSON.stringify(smallVent(1, 3, 4)) // true
 */
export function smallVent(seed, ix, iz) {
  if (rand01(hash3(seed + SALT.chance, ix, 0, iz)) >= VENT.chance) return null;
  const span = VENT.cell - 2 * VENT.edge, at = salt => VENT.edge + Math.floor(rand01(hash3(seed + salt, ix, 0, iz)) * span);
  const [low, high] = VENT.period, period = low + rand01(hash3(seed + SALT.period, ix, 0, iz)) * (high - low);
  return {...VENT, x: ix * VENT.cell + at(SALT.x), z: iz * VENT.cell + at(SALT.z), period, phase: rand01(hash3(seed + SALT.phase, ix, 0, iz)) * period};
}

/**
 * Pure function. The small vents inside a square of the world (both corners inclusive).
 *
 * @param {number} seed @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1
 * @returns {object[]} smallVent rows
 * @example ventsIn(1, 0, 0, 0, 0).length <= 1 // true
 * @example ventsIn(1, -500, -500, 500, 500).length > 100 // true: about 0.7 per cell of 42 x 42
 */
export function ventsIn(seed, x0, z0, x1, z1) {
  const out = [];
  for (let iz = Math.floor(z0 / VENT.cell); iz <= Math.floor(z1 / VENT.cell); iz++) for (let ix = Math.floor(x0 / VENT.cell); ix <= Math.floor(x1 / VENT.cell); ix++) {
    const v = smallVent(seed, ix, iz);
    if (v && v.x >= x0 && v.x <= x1 && v.z >= z0 && v.z <= z1) out.push(v);
  }
  return out;
}

/**
 * Pure function. The vent of a world cell, or null: the small vent whose cell this is.
 *
 * @example ventAt(1, ventsIn(1, 0, 0, 200, 200)[0].x, ventsIn(1, 0, 0, 200, 200)[0].z) !== null // true
 * @example ventAt(1, ventsIn(1, 0, 0, 200, 200)[0].x + 1, ventsIn(1, 0, 0, 200, 200)[0].z) // null
 */
export function ventAt(seed, x, z) {
  const v = smallVent(seed, Math.floor(x / VENT.cell), Math.floor(z / VENT.cell));
  return v && v.x === x && v.z === z ? v : null;
}

/**
 * Pure function. Where in its cycle a vent is at a time: "quiet" (most of the cycle), then "tell", then "blast", with the seconds into that phase and the cycle number.
 *
 * @param {number} seconds - the clock @param {{period: number, phase: number, tell: number, blast: number}} v
 * @returns {{phase: "quiet"|"tell"|"blast", t: number, cycle: number}}
 * @example phaseOf(0, {period: 40, phase: 0, tell: 4, blast: 2}) // {phase: "quiet", t: 0, cycle: 0} (quiet first, then the tell, then the blast at the very end)
 * @example phaseOf(36, {period: 40, phase: 0, tell: 4, blast: 2}).phase // "tell"
 * @example phaseOf(38, {period: 40, phase: 0, tell: 4, blast: 2}).phase // "blast" (the last two seconds of the cycle)
 * @example phaseOf(33.9, {period: 40, phase: 0, tell: 4, blast: 2}).phase // "quiet"
 */
export function phaseOf(seconds, v) {
  const u = seconds + v.phase, cycle = Math.floor(u / v.period), local = u - cycle * v.period, quiet = v.period - v.tell - v.blast;
  if (local < quiet) return {phase: "quiet", t: local, cycle};
  return local < quiet + v.tell ? {phase: "tell", t: local - quiet, cycle} : {phase: "blast", t: local - quiet - v.tell, cycle};
}

/**
 * Pure function. Whether a body at (px, py, pz) stands in the column of fire of a vent at (vx, vy, vz): within `radius` across and from the vent up to `height`.
 *
 * @param {{radius: number, height: number}} v @param {number[]} vent - [x, y, z] the vent's cell (its top face is y + 0.5) @param {number[]} body - [x, y, z] the feet
 * @example inColumn(VENT, [0, 0, 0], [1, 3, 0]) // true
 * @example inColumn(VENT, [0, 0, 0], [3, 3, 0]) // false (outside the radius)
 * @example inColumn(VENT, [0, 0, 0], [0, 20, 0]) // false (above the column)
 */
export const inColumn = (v, [vx, vy, vz], [px, py, pz]) => Math.hypot(px - (vx + 0.5), pz - (vz + 0.5)) <= v.radius && py >= vy && py <= vy + v.height;
