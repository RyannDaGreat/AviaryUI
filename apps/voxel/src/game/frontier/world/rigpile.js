/**
 * A RICK: the pile of lying things (logs, planks) a trade keeps by its workshop door, laid so that a person can lay each one on it with two hands: every piece lies crosswise to the person (along the
 * frontage), one deep, in columns side by side along the frontage and courses one above the other. The person stands in front of the column and the piece is 0.4 ahead of the feet, where every body
 * reaches it (rigscene probes: ahead 0.3 to 0.5 for a thing on the ground, courses up to a hand's height of 1.14). The count shown is a pure function of the sim's stock (plus what is in a hand).
 *
 * Glossary: rick = the pile; column = pieces stacked at one place along the frontage; course = one layer; slot n = where the n-th piece lies (the pile fills a course across all columns, then the next
 * course); stand = where a person stands to lay or take the n-th piece.
 * Every size, spacing and count below not taken from the game is invented and not approved by the owner.
 */
import {LOG_LENGTH, LOG_THICK, lyingAt} from "./rigthings.js";

/** Cells along the frontage from the door's doorstep cell to the middle of the log rick (at a lot, beyond the plinth of the yard stack: paint.js yardCell is two along; the rick's first column ends past its cell). */
export const RICK_SIDE = 4;
/** Columns of a rick and the courses it has at most. Technical: a hand reaches 1.14 above the soles of an adult (shoulder 0.8 + arm 0.34) and less for a youth or an elder (scale 0.88 and 0.95; tests/rig_wood.mjs: the fourth course is out of their reach), so three courses. */
export const RICK_COLUMNS = 3, RICK_COURSES = 3, RICK_CAP = RICK_COLUMNS * RICK_COURSES;
/** Blocks between the middles of two columns (a little more than a log's length, so the ends do not touch). Not approved by owner. */
export const COLUMN_STEP = LOG_LENGTH + 0.05;
/** Blocks ahead of the feet that the slot is when a person lays or takes a piece. */
export const SLOT_AHEAD = 0.4;
/** Unit vectors, by the side the door is on, of OUT of the lot and ALONG the frontage (as rigthings.js). */
const OUT = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]}, ALONG = {n: [1, 0], s: [1, 0], e: [0, 1], w: [0, 1]};
/** Blocks the rick's front stands out from the wall. Not approved by owner. */
const WALL_GAP = 0.3;

/**
 * Pure function. The pile's frame: its middle on the ground, the way out, the way along the frontage.
 * @param {{face: string, door: number[]}} frontage - rigthings.js frontageOf @param {number} ground - y of the surface @returns {{at: number[], out: number[], along: number[]}} at = [x, z]
 * @example rickOf({face: "s", door: [13, 17]}, 41).at // [17.5, 17.8] (the doorstep cell is [13, 17]; four along is x 17; the pile stands 0.3 out from the cell's back)
 */
export function rickOf(frontage, ground) {
  const out = OUT[frontage.face], along = ALONG[frontage.face], step = frontage.door;
  return {at: [step[0] + 0.5 + along[0] * RICK_SIDE - out[0] * (0.5 - WALL_GAP - LOG_THICK / 2), step[1] + 0.5 + along[1] * RICK_SIDE - out[1] * (0.5 - WALL_GAP - LOG_THICK / 2)], out, along, ground};
}

/**
 * Pure function. Where the n-th piece of a rick lies (world place of a log: its middle, lying along the frontage, resting on the course below) and where to stand to lay or take it.
 *
 * @param {ReturnType<typeof rickOf>} rick @param {number} n - 0-based slot @param {string} [thing] - lyingAt model key
 * @returns {{place: {pos: number[], rot: number[]}, stand: number[], yaw: number}} stand [x, z]; yaw = the person's facing (toward the wall)
 */
export function slotOf(rick, n, thing = "log") {
  const course = Math.floor(n / RICK_COLUMNS), col = n % RICK_COLUMNS - 1, off = col * COLUMN_STEP, yaw = Math.atan2(rick.out[0], rick.out[1]);
  const at = [rick.at[0] + rick.along[0] * off, rick.at[1] + rick.along[1] * off], place = lyingAt(thing, at, rick.ground + course * LOG_THICK, Math.atan2(-rick.along[1], rick.along[0]));
  return {place, stand: [at[0] + rick.out[0] * SLOT_AHEAD, at[1] + rick.out[1] * SLOT_AHEAD], yaw};
}

/**
 * Pure function. How many pieces a rick shows: as many as there are, up to what fits (RICK_CAP).
 * @param {number} units - the pieces the town has stored (sim stock, less what is lying elsewhere or in a hand) @returns {number}
 * @example rickCount(5) // 5
 * @example rickCount(14856) // 9
 */
export const rickCount = units => Math.min(RICK_CAP, Math.max(0, Math.round(units)));
