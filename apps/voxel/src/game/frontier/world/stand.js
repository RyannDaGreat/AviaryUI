/**
 * Where a body can stand to use a thing. A plan spot is a point (x, z) the sim picked from a layout; some lie inside a block (the forge, a log wall, ore) or over deep water. A body cannot stand there,
 * and a route search to such a point runs over the whole window and never finds it. This is the one place that answers "where does the body stand instead": the nearest cell it can stand in
 * (walk.js standLevels: the real collision boxes, room for the whole body, no deep water), within the player's own reach of the point.
 *
 * Glossary: spot = a plan point (x, z) with the floor level the plan gives (soles); stand = a point a body can stand at {x, z, y}; reach = REACH.survival, how far the player touches a block.
 */
import {standLevels, waterSurfaces, DROP_MAX, HOP_RISE, HOP_MARGIN} from "./walk.js";
import {REACH} from "../../blockwork.js";

/** How far (blocks) from the spot a stand is looked for: the player's own reach (blockwork.js REACH.survival). Past it a body could not use the thing from the stand: the spot has no stand and is told to the town. */
export const STAND_RADIUS = REACH.survival;

/**
 * Query (reads blocks). The levels a body can stand at in the cell (x, z) when the plan's floor there is `floorY`: down to DROP_MAX below it, up to a hop above it (walk.js levelNear's window).
 * @param {object} world @param {number} x @param {number} z - cell @param {number} floorY - soles level the plan gives @param {Function} [skip] - cells whose boxes do not count (door leaves, as walk.js standLevels) @returns {number[]} y of the feet, ascending
 * @example levelsAt({getBlock: (x, y, z) => (y < 40 ? 1 : 0)}, 3, 3, 40) // [40]
 */
export function levelsAt(world, x, z, floorY, skip = null) {
  return standLevels(world, x, z, floorY - DROP_MAX, floorY + HOP_RISE + HOP_MARGIN, skip);
}

/** Blocks between the plan's floor under a spot and a lake's surface that still make the spot "in the water" (a plan floor is the bed or the shore, the surface is up to a few blocks above it). */
export const SWIM_WINDOW = 3;

/**
 * Query (reads blocks). Whether the spot's cell is deep water a body swims in (walk.js waterSurfaces: two blocks or more): bodies swim there by the player's rule, so such a spot is no spot to be moved.
 * @param {object} world @param {number} x @param {number} z - cell @param {number} floorY - soles level the plan gives @returns {boolean}
 * @example swimsAt({getBlock: (x, y, z) => (y < 38 ? 1 : y < 40 ? ID.water_8 : 0)}, 3, 3, 38) // true
 */
export function swimsAt(world, x, z, floorY) {
  return waterSurfaces(world, x, z, floorY - SWIM_WINDOW, floorY + SWIM_WINDOW).length > 0;
}

/**
 * Query (reads blocks). Where a body stands to use the spot (x, z): the spot itself when its cell can be stood in, else the centre of the nearest cell within `radius` blocks that can, at the level
 * nearest the plan's floor. Null when there is no such cell (the spot is deep in a wall or over a lake).
 * @param {object} world @param {number} x @param {number} z - the spot @param {number} floorY - soles level the plan gives @param {number} [radius] @param {Function} [skip] - as levelsAt
 * @returns {{x: number, z: number, y: number, moved: boolean}|null} moved = the stand is not the spot
 * @example standNear({getBlock: (x, y, z) => (y < 40 || (x === 3 && z === 3 && y < 43) ? 1 : 0)}, 3.5, 3.5, 40) // a 3 high pillar at (3, 3): {x: 2.5, z: 3.5, y: 40, moved: true}
 * @example standNear({getBlock: (x, y, z) => (y < 40 ? 1 : 0)}, 3.2, 3.7, 40) // {x: 3.2, z: 3.7, y: 40, moved: false}
 */
export function standNear(world, x, z, floorY, radius = STAND_RADIUS, skip = null) {
  const own = levelsAt(world, Math.floor(x), Math.floor(z), floorY, skip);
  if (own.length) return {x, z, y: nearestTo(own, floorY), moved: false};
  const span = Math.ceil(radius), cells = [];
  for (let dz = -span; dz <= span; dz++) for (let dx = -span; dx <= span; dx++) {
    const cx = Math.floor(x) + dx + 0.5, cz = Math.floor(z) + dz + 0.5, d = Math.hypot(cx - x, cz - z);
    if (d <= radius && (dx || dz)) cells.push({cx, cz, d});
  }
  for (const c of cells.sort((a, b) => a.d - b.d || a.cz - b.cz || a.cx - b.cx)) {
    const levels = levelsAt(world, Math.floor(c.cx), Math.floor(c.cz), floorY, skip);
    if (levels.length) return {x: c.cx, z: c.cz, y: nearestTo(levels, floorY), moved: true};
  }
  return null;
}

/** Pure function. The value of a non-empty list nearest to `target` (the lower one on a tie). @example nearestTo([40, 42], 41.5) // 42 */
function nearestTo(values, target) {
  return values.reduce((best, v) => Math.abs(v - target) < Math.abs(best - target) ? v : best);
}
