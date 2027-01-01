// The approach cell of a plan spot that has no standing place (a bunk bed's far end, a seat, a post): the nearest cell of the land round it that does.
import {standLevels, DROP_MAX, HOP_RISE, HOP_MARGIN, MARGIN} from "./walk.js";

/**
 * Query (reads blocks). Whether a cell has a standing place at the plan's floor: the test bodies.js spotStands and the route search use (standLevels in the range a body steps down or hops up from the floor).
 *
 * @param {object} world - getBlock
 * @param {number} cx - cell x
 * @param {number} cz - cell z
 * @param {number} floorY - the plan's floor under the spot
 * @param {Function|null} skip - walk.js `skip`: cells (doors) that do not count as solid
 * @returns {boolean}
 * @example stands(world, 868, 319, 41, doorAt) // true: floor with headroom; false under the upper bunk
 */
export const stands = (world, cx, cz, floorY, skip) => standLevels(world, cx, cz, floorY - DROP_MAX, floorY + HOP_RISE + HOP_MARGIN, skip).length > 0;

/**
 * Query (reads blocks). The cell with a standing place that is nearest to a spot, found ring by ring round the spot's cell up to MARGIN rings (the margin of the route search's window: a place beyond it cannot be reached by that search). null when the spot's own cell has a place to stand (no approach needed) or no ring holds one.
 * The cell centre is what is measured: `dist` is the distance from the spot point to the middle of the cell, the figure the route search's `nearGoal` test uses.
 *
 * @param {object} world - getBlock
 * @param {number} x - spot x (blocks)
 * @param {number} z - spot z (blocks)
 * @param {number} floorY - the plan's floor under the spot
 * @param {Function|null} skip - walk.js `skip` (doors)
 * @returns {{x: number, z: number, dist: number}|null} cell centre (x, z) and its distance from the spot
 * @example approachOf(world, 870.1, 319.5, 41, doorAt) // {x: 868.5, z: 319.5, dist: 1.6}: the bunk bed's far end is two cells of bed from the free floor
 * @example approachOf(world, 864.5, 319.5, 41, doorAt) // null: the spot has a place to stand
 */
export function approachOf(world, x, z, floorY, skip) {
  const sx = Math.floor(x), sz = Math.floor(z);
  if (stands(world, sx, sz, floorY, skip)) return null;
  let best = null, found = null; // found: the first ring that holds a place
  for (let ring = 1; ring <= MARGIN && (found === null || ring <= found + 1); ring++) { // one ring past the first hit: a cell on the diagonal of ring r is farther than a cell straight out in ring r + 1
    for (let dx = -ring; dx <= ring; dx++) for (let dz = -ring; dz <= ring; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring || !stands(world, sx + dx, sz + dz, floorY, skip)) continue;
      const dist = Math.hypot(sx + dx + 0.5 - x, sz + dz + 0.5 - z);
      found ??= ring;
      if (!best || dist < best.dist) best = {x: sx + dx + 0.5, z: sz + dz + 0.5, dist};
    }
  }
  return best;
}
