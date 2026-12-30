/**
 * A RICK: the pile of lying things (logs, planks) a trade keeps by its workshop door or landing, laid so that a person can lay each one on it with two hands: every piece lies crosswise to the person (along
 * the frontage), one deep, in STACKS (a column of courses) side by side along the frontage, in ROWS one behind the other going out from the wall. The pile has no count limit: it grows by stacks and rows as the
 * stock grows. A hand reaches only so high, so a stack has three courses (reach, not a limit on the pile); the reach of a row is solved by where the person stands: in front of the row being laid (the piece is
 * 0.4 ahead of the feet, where every body reaches it), and rows fill in order, so the row being laid is always the outermost one. The count shown is a pure function of the sim's stock (plus what is in a hand).
 *
 * Glossary: rick = the pile; stack = pieces one above the other at one place; course = one layer; row = the stacks side by side along the frontage at one distance from the wall; slot n = where the n-th
 * piece lies (a stack fills its three courses, then the next stack along the row, then the next row); stand = where a person stands to lay or take the n-th piece.
 * Every size, spacing and count below not taken from the game is invented and not approved by owner.
 */
import {LOG_LENGTH, LOG_THICK, lyingAt} from "./rigthings.js";

/** Cells along the frontage from the door's doorstep cell to the middle of the log rick (at a lot, beyond the plinth of the yard stack: paint.js yardCell is two along; the rick's first column ends past its cell). */
export const RICK_SIDE = 4;
/** Stacks side by side in a row (a row is about six blocks long: cells 1 to 7 along the frontage, clear of the rack, which stands at -3), and the courses of a stack. Technical: a hand reaches 1.14 above the soles of an adult (shoulder 0.8 + arm 0.34) and less for a youth or an elder (scale 0.88 and 0.95; tests/rig_wood.mjs: the fourth course is out of their reach), so a stack has three courses. */
export const RICK_STACKS = 7, RICK_COURSES = 3;
/** Pieces in one row of the rick. */
export const ROW_PIECES = RICK_STACKS * RICK_COURSES;
/** Blocks between the middles of two stacks (a little more than a log's length, so the ends do not touch) and between two rows (a little more than a log's thickness). Not approved by owner. */
export const COLUMN_STEP = LOG_LENGTH + 0.05, ROW_STEP = LOG_THICK + 0.05;
/** Blocks ahead of the feet that the slot is when a person lays or takes a piece. */
export const SLOT_AHEAD = 0.4;
/** Unit vectors, by the side the door is on, of OUT of the lot and ALONG the frontage (as rigthings.js). */
const OUT = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]}, ALONG = {n: [1, 0], s: [1, 0], e: [0, 1], w: [0, 1]};
/** Blocks the rick's front stands out from the wall. Not approved by owner. */
export const WALL_GAP = 0.3;

/**
 * Pure function. How many rows of a rick fit in a strip of ground `depth` blocks deep going out from the wall: a row's outer edge must stay inside it.
 * @param {number} depth - blocks of clear ground from the wall's face @returns {number}
 * @example rowsWithin(1) // 2 (a cell's depth: rows at 0.3 and 0.63 out from the wall, the third would stand 0.96 out and its edge past the cell)
 * @example rowsWithin(4) // 11
 */
export const rowsWithin = depth => Math.max(0, Math.floor((depth - WALL_GAP - LOG_THICK) / ROW_STEP) + 1);

/**
 * Pure function. The pile's frame: its middle on the ground, the way out, the way along the frontage.
 * @param {{face: string, door: number[]}} frontage - rigthings.js frontageOf @param {number|((x: number, z: number) => number)} ground - y of the surface, or a function of the cell's [x, z] (a rick on a slope)
 * @returns {{at: number[], out: number[], along: number[], groundAt: (x: number, z: number) => number}} at = [x, z]
 * @example rickOf({face: "s", door: [13, 17]}, 41).at // [17.5, 17.8] (the doorstep cell is [13, 17]; four along is x 17; the pile stands 0.3 out from the cell's back)
 */
export function rickOf(frontage, ground) {
  const out = OUT[frontage.face], along = ALONG[frontage.face], step = frontage.door;
  return {at: [step[0] + 0.5 + along[0] * RICK_SIDE - out[0] * (0.5 - WALL_GAP - LOG_THICK / 2), step[1] + 0.5 + along[1] * RICK_SIDE - out[1] * (0.5 - WALL_GAP - LOG_THICK / 2)], out, along, groundAt: typeof ground === "function" ? ground : () => ground};
}

/**
 * Pure function. Where the n-th piece of a rick lies (world place of a log: its middle, lying along the frontage, resting on the course below, on the ground of its own stack) and where to stand to lay or take it.
 *
 * @param {ReturnType<typeof rickOf>} rick @param {number} n - 0-based slot @param {string} [thing] - lyingAt model key
 * @returns {{place: {pos: number[], rot: number[]}, stand: number[], yaw: number}} stand [x, z]; yaw = the person's facing (toward the wall)
 * @example slotOf(rickOf({face: "s", door: [13, 17]}, 41), 0).place.pos // [16.65, 41.14, 17.8] (the first piece, in the first stack)
 * @example slotOf(rickOf({face: "s", door: [13, 17]}, 41), 21).place.pos[2] // 18.13 (the 22nd piece starts the second row, one row out: 0.33 further)
 */
export function slotOf(rick, n, thing = "log") {
  const columns = rick.columns ?? RICK_STACKS; // a rick on a short strip of ground has fewer stacks to a row
  const stack = Math.floor(n / RICK_COURSES), course = n % RICK_COURSES, row = Math.floor(stack / columns), col = stack % columns;
  const along = (col - (columns - 1) / 2) * COLUMN_STEP, outward = row * ROW_STEP, yaw = Math.atan2(rick.out[0], rick.out[1]);
  const at = [rick.at[0] + rick.along[0] * along + rick.out[0] * outward, rick.at[1] + rick.along[1] * along + rick.out[1] * outward];
  const place = lyingAt(thing, at, rick.groundAt(Math.floor(at[0]), Math.floor(at[1])) + course * LOG_THICK, Math.atan2(-rick.along[1], rick.along[0]));
  return {place, stand: [at[0] + rick.out[0] * SLOT_AHEAD, at[1] + rick.out[1] * SLOT_AHEAD], yaw};
}

/**
 * Pure function. How many pieces a rick shows: as many as there are (a whole number, never below nothing).
 * @param {number} units - the pieces the town has stored (sim stock, less what is lying elsewhere or in a hand) @returns {number}
 * @example rickCount(5.4) // 5
 * @example rickCount(615.57) // 616
 * @example rickCount(-3) // 0
 */
export const rickCount = units => Math.max(0, Math.round(units));
