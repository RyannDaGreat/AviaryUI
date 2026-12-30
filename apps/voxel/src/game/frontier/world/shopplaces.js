/**
 * Where things are kept and done in a workshop lot, as world places the people walk to and the stage draws things at: the tool post (the rack of rigthings.js at the post places.js paints), the
 * input heap and the output heap (pieces lying on the ground in the cells either side of the doorstep, a few in each course), and the work station (where the person stands to work the cell the
 * painter put the work object in). Everything is read from the lot the painter draws (paint.js, places.js), so a painted object and the place people use are one thing.
 *
 * Glossary: heap = pieces of one good lying on the ground beside the doorstep: rows of two pieces, two courses high, more rows further out into the lane as the stock grows; slot n = where the n-th piece lies; stand = where a person stands to lay or
 * take it; side = cells along the frontage from the doorstep (places.js sideCell: negative one way, positive the other); station = the person's work place (paint.js stationsOf).
 * Every size and distance below not taken from the game is invented and not approved by the owner.
 */
import {stationsOf, doorOf} from "./paint.js";
import {sideCell} from "./places.js";
import {rackOf, frontageOf, lyingAt} from "./rigthings.js";
import {stationAt} from "./woodplans.js";

/** Cells from the doorstep where the input heap lies (the cell beside the painted input stack, on the door's side of it) and the output heap lies (the cell beside the doorstep on the yard side). Not approved by owner. */
export const INPUT_SIDE = -1, OUTPUT_SIDE = 1;
/**
 * Pieces side by side in a row of a heap (the width of its cell) and the courses piled on one another. A hand reaches the pieces of a course 0.5 forward only at grips 0.2 to 0.7 above the soles
 * (tests/rig_shops.mjs), so a heap is never piled higher than two courses: more stock lies in MORE ROWS OUT INTO THE LANE, as many as the stock needs (there is no cap). Technical limit of the courses.
 */
export const HEAP_COLUMNS = 2, HEAP_COURSES = 2;
/** Blocks between the middles of two pieces of a row, between two rows, and from a piece to where a person stands to lay or take it (out in the lane, in front of the row). Not approved by owner. */
const PIECE_STEP = 0.5, ROW_STEP = 0.5, HEAP_STAND = 0.4;
/** Unit vectors, by the side the door is on, of OUT of the lot and ALONG the frontage (as rigthings.js; u of a lot's frame runs along it). */
const OUT = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]}, ALONG = {n: [1, 0], s: [1, 0], e: [0, 1], w: [0, 1]};

/**
 * Pure function. The tool post of worker number `turn` of a lot: the peg the tool hangs on and where the person stands to take it (rigthings.js rackOf at the post cell places.js paints).
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number} turn @param {number} ground - y of the floor outside
 * @returns {ReturnType<typeof rackOf>}
 * @example postOf({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, 0, 41).stand.length // 2
 */
export const postOf = (lot, turn, ground) => rackOf(frontageOf(lot), turn, ground);

/**
 * Pure function. The heap on the ground at a side cell of the doorstep: its middle, the way out of the lot and the way along the frontage.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number} side @param {number} ground
 * @returns {{at: number[], out: number[], along: number[], ground: number, yaw: number}} at = [x, z]; yaw = the way a person at the heap faces (toward the wall)
 * @example heapOf({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, 1, 41).at // [6.5, 7.5]
 */
export function heapOf(lot, side, ground) {
  const [x, z] = sideCell(lot, side), out = OUT[lot.face];
  return {at: [x + 0.5, z + 0.5], out, along: ALONG[lot.face], ground, yaw: Math.atan2(out[0], out[1])};
}

/**
 * Pure function. Where the n-th piece of a heap lies and where to stand to lay or take it: the heap fills a row of HEAP_COLUMNS pieces, then a second course on the same row, then the next row one step
 * further out into the lane, and so on without end. The newest slot is always in the outermost row, so the person stands in free lane.
 *
 * @param {ReturnType<typeof heapOf>} heap @param {number} n - 0-based slot @param {{model: string, height: number}} piece - rigthings.js MODELS key and how high one piece is (a course is this high)
 * @returns {{place: {pos: number[], rot: number[]}, stand: number[], yaw: number}} world place of the piece (its frame origin at its foot), the person's spot and facing
 * @example slotOf(heapOf({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, 1, 41), 0, {model: "piece_bread", height: 0.25}).stand // [6.25, 7.9]
 * @example slotOf(heapOf({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, 1, 41), 8, {model: "piece_bread", height: 0.25}).stand // [6.25, 8.9] (third row)
 */
export function slotOf(heap, n, piece) {
  if (n < 0) throw new Error(`shopplaces: heap slot ${n} is negative`);
  const perRow = HEAP_COLUMNS * HEAP_COURSES, row = Math.floor(n / perRow), course = Math.floor((n % perRow) / HEAP_COLUMNS), col = n % HEAP_COLUMNS;
  const a = (col - (HEAP_COLUMNS - 1) / 2) * PIECE_STEP, o = row * ROW_STEP; // row 0 lies at the cell's middle; out is positive
  const at = [heap.at[0] + heap.along[0] * a + heap.out[0] * o, heap.at[1] + heap.along[1] * a + heap.out[1] * o];
  const place = lyingAt(piece.model, at, heap.ground + course * piece.height, heap.yaw);
  return {place, stand: [at[0] + heap.out[0] * HEAP_STAND, at[1] + heap.out[1] * HEAP_STAND], yaw: heap.yaw};
}

/**
 * Pure function. The work station of worker number `turn` of a workshop: where the person stands so that the head of the tool lands on the middle of the work cell, which way they face and the cell.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {string} job @param {number} turn @param {number} reach - blocks from the feet to the middle of the work cell
 * @returns {{stand: number[], face: number[], dir: number[], cell: number[], st: {x: number, z: number, yaw: number}}|null} null when the lot has fewer work places than `turn`
 * @example stationFor({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, "smith", 0, 0.7).face // [1.5, 1.5]
 */
export function stationFor(lot, job, turn, reach) {
  const s = stationsOf(lot, job).spots[turn];
  if (!s) return null; // no free station for this worker: one body per station (two bodies in one spot would overlap)
  const centre = c => [c[0] + 0.5, c[1] + 0.5], target = centre(s.target), from = centre(s.stand), len = Math.hypot(target[0] - from[0], target[1] - from[1]), dir = [(target[0] - from[0]) / len, (target[1] - from[1]) / len];
  const stand = [target[0] - dir[0] * reach, target[1] - dir[1] * reach];
  return {stand, face: target, dir, cell: s.target, st: stationAt(stand, target)};
}

/** Pure function. The doorstep cell centre of a lot ([x, z]): where the way into the workshop begins. @example doorstep({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}) // [5.5, 7.5] */
export const doorstep = lot => { const [x, z] = doorOf(lot).out; return [x + 0.5, z + 0.5]; };

/**
 * Pure function. How many pieces of a heap are drawn: as many as the stock says (no cap).
 * @example heapShown(3.7) // 3
 * @example heapShown(-1) // 0
 */
export const heapShown = units => Math.max(0, Math.floor(units));

/** Pure function. The unit vector out of a lot's door wall into the lane. @example outOf({face: "s"}) // [0, 1] */
export const outOf = lot => OUT[lot.face];

/** Pure function. A person's station at a heap slot. @param {{stand: number[], yaw: number}} slot @returns {{x: number, z: number, yaw: number}} @example slotStation({stand: [1, 2], yaw: 0}) // {x: 1, z: 2, yaw: 0} */
export const slotStation = slot => ({x: slot.stand[0], z: slot.stand[1], yaw: slot.yaw});
