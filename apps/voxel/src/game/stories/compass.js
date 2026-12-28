/**
 * Compass words for the notes: "north-east, about 120 steps". Pure functions. In the world, -z is north and +x is east.
 */

/** The eight compass words, clockwise from north. */
const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
/** Distances are rounded to this many blocks in a note ("about 120 steps"), and nearby ones to the smaller one. */
const STEP_ROUND = 10, NEAR_ROUND = 5, NEAR_LIMIT = 40;

/**
 * Pure function. The compass word for a direction.
 *
 * @param {number} dx - east is positive @param {number} dz - south is positive
 * @returns {string}
 *
 * @example compassWord(0, -50) // "north"
 * @example compassWord(30, -30) // "north-east"
 * @example compassWord(-80, 5) // "west"
 */
export function compassWord(dx, dz) {
  const angle = Math.atan2(dx, -dz), turn = (angle + 2 * Math.PI) % (2 * Math.PI);
  return POINTS[Math.round(turn / (Math.PI / 4)) % 8];
}

/**
 * Pure function. A distance as a rough count of steps.
 *
 * @param {number} blocks
 * @returns {string}
 *
 * @example stepsWord(123) // "about 120 steps"
 * @example stepsWord(17) // "about 15 steps"
 */
export function stepsWord(blocks) {
  const round = blocks < NEAR_LIMIT ? NEAR_ROUND : STEP_ROUND;
  return `about ${Math.max(round, Math.round(blocks / round) * round)} steps`;
}

/**
 * Pure function. "north-east, about 120 steps" from one place to another.
 *
 * @param {{x: number, z: number}} from @param {{x: number, z: number}} to
 * @returns {string}
 *
 * @example directionText({x: 0, z: 0}, {x: 85, z: -85}) // "north-east, about 120 steps"
 */
export const directionText = (from, to) => `${compassWord(to.x - from.x, to.z - from.z)}, ${stepsWord(Math.hypot(to.x - from.x, to.z - from.z))}`;

/**
 * Pure function. The angle on screen that an arrow must turn to point at a target, for a viewer looking along `yaw` (0 looks -z, increasing
 * yaw turns left, as in the game). 0 is straight ahead, positive is to the right.
 *
 * @param {number} yaw @param {number} dx - east is positive @param {number} dz - south is positive
 * @returns {number} radians in (-PI, PI]
 *
 * @example arrowAngle(0, 0, -10) // 0 (target straight ahead)
 * @example arrowAngle(0, 10, 0) // 1.5707963267948966 (target to the right)
 */
export function arrowAngle(yaw, dx, dz) {
  const bearing = Math.atan2(dx, -dz), turn = bearing + yaw;
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}
