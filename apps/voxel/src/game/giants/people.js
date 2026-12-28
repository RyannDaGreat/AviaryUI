/**
 * The people of the Land of Giants and their days. A day plan is a list of stops (giants/creatures.js): where a giant walks, what it does there
 * and in which part of the day. Times are fractions of the day (ctx.timeOfDay: 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight).
 */
import {CHAIR_AT, CHAIR_FRONT, BENCH_HIPS, BED_SPOTS, SEAT_TOP} from "./hall.js";

/** How far (blocks) a spawn point of a giant reaches: the giants come out of the land when the player is this near (mobs.js `radius`). */
export const GIANT_RADIUS = 100;
/** The standing height of the floor over the ground block (a block's top face). */
const FLOOR_OVER = 1;
/** Lying height over the floor: the top of the bed's blanket. */
const BED_OVER = 5;
/** The sheep of the pasture, and where the shepherd's hay bed is (local [u, v] of its middle, head toward +v), and its bench. */
export const SHEEP_AT = [[34, -6], [40, 2], [46, -8], [38, 12], [48, 14], [44, 20]];
export const HAY_AT = [50, -7], SHEPHERD_BENCH = [31, -22];
/** Height of the hay bed over the ground. */
export const HAY_H = 3;

/**
 * Pure function. The yaw of a creature that looks toward (dx, dz) in the world: its forward is (-sin yaw, -cos yaw) (bestiary/kit.js).
 *
 * @example faceYaw(0, -1) // 0 (looks north)
 * @example faceYaw(1, 0) // -Math.PI / 2 (looks east)
 */
export const faceYaw = (dx, dz) => Math.atan2(-dx, -dz);

/**
 * Pure function. The three days of the hall: two readers (sleep in one bed, eat at the table, read in the armchairs) and the shepherd.
 * Each stop: {path: [[u, v], ...] in the hall's frame, face: [du, dv], act, from, to, seat?, over}; `over` is the standing height over the floor.
 *
 * @returns {{reader: object[], reader2: object[], shepherd: object[]}}
 * @example daysOfHall().reader.map(s => s.act).join() // "sleep,eat,sit,eat,sit"
 */
export function daysOfHall() {
  const [chairA, chairB] = CHAIR_AT.map(u => [u, CHAIR_FRONT - 5]), south = [0, 1], west = [-1, 0], east = [1, 0];
  // the free lanes of the hall: down the west side, across between the table and the chairs, round the front of the chairs, to the bed
  const hub = [-4, 21], bedLane = [8, 21], across = [-4, -2], westLane = [-10, -5], westBench = [-10, -14], eastLane = [12, -4], eastBench = [12, -14];
  const sleep = i => ({path: [hub, bedLane, BED_SPOTS[i]], face: south, act: "sleep", over: BED_OVER});
  const eat = (hips, way, face) => ({path: [hub, across, ...way, hips], face, act: "eat", seat: SEAT_TOP, over: FLOOR_OVER});
  const sit = hips => ({path: [westLane, across, hub, hips], face: south, act: "sit", seat: SEAT_TOP, over: FLOOR_OVER});
  const breakfast = (i, face) => i === 0 ? eat(BENCH_HIPS[0], [westLane, westBench], face) : eat(BENCH_HIPS[1], [eastLane, eastBench], face);
  const stage = (stop, from, to) => ({...stop, from, to});
  return {
    reader: [stage(sleep(0), 0.82, 0.08), stage(breakfast(0, east), 0.1, 0.16), stage(sit(chairA), 0.18, 0.42), stage(breakfast(0, east), 0.44, 0.5), stage(sit(chairA), 0.52, 0.8)],
    reader2: [stage(sleep(1), 0.84, 0.1), stage(breakfast(1, west), 0.1, 0.16), stage(sit(chairB), 0.2, 0.44), stage(breakfast(1, west), 0.44, 0.5), stage(sit(chairB), 0.54, 0.82)],
    shepherd: [
      {path: [HAY_AT], face: south, act: "sleep", from: 0.8, to: 0.06, over: FLOOR_OVER + HAY_H},
      {path: [SHEPHERD_BENCH], face: west, act: "eat", from: 0.24, to: 0.3, seat: SEAT_TOP, over: FLOOR_OVER},
    ],
  };
}

/**
 * Pure function. A day made of local stops turned into the plan a mob reads: world waypoints (block middles), yaw, floor height.
 *
 * @param {Array<object>} stops - from daysOfHall()
 * @param {(u: number, v: number) => [number, number]} at - the hall frame's local to world cell
 * @param {(du: number, dv: number) => [number, number]} turn - the frame's local direction to world direction
 * @param {number} floorY - y of the floor block of the hall
 * @example worldPlan([{path: [[1, 2]], face: [0, 1], act: "sit", from: 0, to: 1, over: 1}], (u, v) => [u, v], (a, b) => [a, b], 60).stops[0].y // 61
 */
export function worldPlan(stops, at, turn, floorY) {
  const half = 0.5;
  return {stops: stops.map(({path, face, over, ...rest}) => ({...rest, path: path.map(([u, v]) => at(u, v).map(c => c + half)), yaw: faceYaw(...turn(...face)), y: floorY + over}))};
}
