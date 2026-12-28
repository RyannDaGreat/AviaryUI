/**
 * Road grade: how a road climbs. A road follows the ground cell by cell, so on a slope it steps up a whole block at a time and a walker has to jump.
 * This works out, for every cell of a road, a surface level so that a walker can go from any cell to the next without jumping (physics.js STEP_UP is
 * 0.6 of a block): touching cells differ by at most one level, or by two when the lower one is a stair that climbs toward the higher one. A slope of
 * a block per cell is then a flight of stairs and needs no fill at all; a steeper rise is a ramp, filled up from below and ending in slabs and stairs.
 * The road is only ever raised, never dug.
 *
 * Levels are in half blocks: the top face of a full block at height y is level 2 * (y + 1); a bottom slab or the low half of a stair on top of it is
 * one level more, and the high end of that stair is two levels more.
 */

/** Level of a cell that is not part of the road (it never gives or takes a level). */
export const NO_ROAD = -32768;

/**
 * Hard limit on how far a rise reaches: the grade reads cells at most this many cells away, one cell further per sweep (a segment of road is graded in a grid grown by this much around it, structures/roads.js). It is not a taste limit: the
 * grade of a cell must be the same in every column that draws it, so it may only depend on a bounded neighbourhood, and the cost of a road segment
 * grows with this number. A road rises two levels per cell, so a rise steeper than this many blocks is a cliff, which the road planner avoids.
 */
export const GRADE_REACH = 16;

/** Most levels a walker climbs between two touching cells: one half block, or two where the lower cell is a stair. */
const MAX_STEP = 2;

/**
 * Pure function. The next level of one road cell in a sweep: at least the level of its neighbours less MAX_STEP, and a cell that has a neighbour exactly
 * MAX_STEP above it takes a half block more when it has none yet (a stair needs a half block under it), and so does one with two such neighbours (a stair
 * climbs toward one side only; with the half block each step is one level).
 *
 * @param {number} own - the cell's natural level (never gone below)
 * @param {number} level - its level now
 * @param {number[]} neighbours - the levels of its road neighbours
 * @returns {number}
 *
 * @example nextLevel(10, 10, [12]) // 11: a step of two needs a stair, which needs a half block
 * @example nextLevel(10, 11, [13]) // 11: a stair is already possible
 * @example nextLevel(10, 11, [13, 13]) // 12: two ways up, so no stair: a step of one each
 * @example nextLevel(10, 10, [20]) // 19: raised to within two of the higher neighbour, on a half block
 */
export function nextLevel(own, level, neighbours) {
  let v = level;
  for (const n of neighbours) v = Math.max(v, n - MAX_STEP);
  const steps = neighbours.filter(n => n === v + MAX_STEP).length;
  return steps > 1 || (steps === 1 && (v - own) % 2 === 0) ? v + 1 : v;
}

/**
 * Pure function. The grade of a grid of road levels: `reach` sweeps of nextLevel, each reading the levels the sweep before left. Reads `levels`, returns a new
 * array of the same size.
 *
 * @param {Int16Array} levels - w * h road levels (row z * w + x), NO_ROAD for cells that are not road
 * @param {number} w
 * @param {number} h
 * @param {number} [reach] - sweeps
 * @returns {Int16Array} the graded levels (NO_ROAD stays NO_ROAD)
 *
 * @example gradeLevels(Int16Array.from([10, 12, 14]), 3, 1, 4) // Int16Array [11, 13, 14]: stairs up a slope of a block per cell: no fill
 * @example gradeLevels(Int16Array.from([10, NO_ROAD, 14]), 3, 1, 4) // Int16Array [10, NO_ROAD, 14]: a gap in the road does not carry a rise
 * @example gradeLevels(Int16Array.from([0, 0, 0, 0, 8]), 5, 1, 4) // Int16Array [1, 3, 5, 7, 8]: a ramp of two levels per cell up to the high cell
 */
export function gradeLevels(levels, w, h, reach = GRADE_REACH) {
  let from = Int16Array.from(levels), to = new Int16Array(levels.length);
  const near = [];
  for (let step = 0; step < reach; step++) {
    let changed = false;
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const i = z * w + x;
      if (levels[i] === NO_ROAD) { to[i] = NO_ROAD; continue; }
      near.length = 0;
      if (x > 0 && from[i - 1] !== NO_ROAD) near.push(from[i - 1]);
      if (x < w - 1 && from[i + 1] !== NO_ROAD) near.push(from[i + 1]);
      if (z > 0 && from[i - w] !== NO_ROAD) near.push(from[i - w]);
      if (z < h - 1 && from[i + w] !== NO_ROAD) near.push(from[i + w]);
      to[i] = nextLevel(levels[i], from[i], near);
      if (to[i] !== from[i]) changed = true;
    }
    [from, to] = [to, from];
    if (!changed) break;
  }
  return from;
}

/**
 * Pure function. What stands on the natural ground of a cell to bring it to a graded level: `full` whole blocks, and one half block (`half`) on top.
 *
 * @param {number} natural - level of the natural ground top
 * @param {number} graded - graded level (never below natural)
 * @returns {{full: number, half: boolean}}
 *
 * @example lift(20, 20) // {full: 0, half: false}
 * @example lift(20, 21) // {full: 0, half: true}   a slab on the ground
 * @example lift(20, 25) // {full: 2, half: true}   two blocks and a slab
 */
export const lift = (natural, graded) => ({full: (graded - natural) >> 1, half: ((graded - natural) & 1) === 1});

/**
 * Pure function. The way a half-block step at a cell should be built: a stair that climbs toward a neighbour two levels higher (a walker needs the stair
 * to get up), else toward the neighbour one level higher when the road goes straight up through the cell (a neighbour one level higher and the one
 * opposite one level lower), otherwise a slab.
 *
 * @param {number} level - graded level of the cell
 * @param {(dx: number, dz: number) => number} at - graded level of the neighbour at an offset (NO_ROAD when none)
 * @returns {number} the facing of a stair (0 north -z, 1 east +x, 2 south +z, 3 west -x), or -1 for a slab
 *
 * @example stairFacing(21, (dx, dz) => dx === 1 ? 23 : 21) // 1 (a step of two to the east)
 * @example stairFacing(21, (dx, dz) => dx === 1 ? 22 : dx === -1 ? 20 : 21) // 1 (the road climbs east)
 * @example stairFacing(21, () => 21) // -1
 */
export function stairFacing(level, at) {
  const sides = [[0, 0, -1], [1, 1, 0], [2, 0, 1], [3, -1, 0]];
  for (const [facing, dx, dz] of sides) if (at(dx, dz) === level + MAX_STEP) return facing;
  for (const [facing, dx, dz] of sides) if (at(dx, dz) === level + 1 && at(-dx, -dz) === level - 1) return facing;
  return -1;
}
