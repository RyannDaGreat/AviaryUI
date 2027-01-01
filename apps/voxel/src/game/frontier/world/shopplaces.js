/**
 * Where things are kept and done in a workshop lot, as world places the people walk to and the stage draws things at: the tool post (the rack of rigthings.js at the post places.js paints), the
 * input heap and the output heap (pieces lying on the ground in the cells either side of the doorstep, a few in each course), and the work station (where the person stands to work the cell the
 * painter put the work object in). Everything is read from the lot the painter draws (paint.js, places.js), so a painted object and the place people use are one thing.
 *
 * Glossary: heap = pieces of one good lying on the ground beside the doorstep: a compact square block of ground cells, two courses high, growing out into the lane and along the frontage away from the door as the stock grows; slot n = where the n-th piece lies; stand = where a person stands to lay or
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
 * The courses piled on one another on a ground cell of a heap. A hand reaches the pieces of a course 0.5 forward only at grips 0.2 to 0.7 above the soles (tests/rig_shops.mjs), so a heap is never
 * piled higher than two courses: more stock lies on MORE GROUND, as a compact square block (slotOf), as much as the stock needs (there is no cap). Technical limit of the courses.
 */
export const HEAP_COURSES = 2;
/** Blocks between the middles of two neighbouring ground cells of a heap, and from a piece to where a person stands to lay or take it (in the lane in front of it, or beside the block). Not approved by owner. */
const PIECE_STEP = 0.5, HEAP_STAND = 0.4;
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
 * Pure function. The heap on the ground at a side cell of the doorstep: its middle, the way out of the lot, the way along the frontage, and the way AWAY from the door along it (the heap grows that
 * way, so it never crosses the doorstep or the other heap).
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number} side @param {number} ground
 * @param {(x: number, z: number) => boolean} [free] - whether the ground cell at [x, z] may hold pieces (not another lot's building, not rock); default: every cell
 * @returns {{at: number[], out: number[], along: number[], away: number[], ground: number, yaw: number, free?: Function}} at = [x, z]; yaw = the way a person at the heap faces (toward the wall)
 * @example heapOf({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, 1, 41).at // [6.5, 7.5]
 * @example heapOf({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, -1, 41).away // [-1, 0]
 */
export function heapOf(lot, side, ground, free) {
  const [x, z] = sideCell(lot, side), out = OUT[lot.face], along = ALONG[lot.face], dir = Math.sign(side);
  return {at: [x + 0.5, z + 0.5], out, along, away: [along[0] * dir, along[1] * dir], ground, yaw: Math.atan2(out[0], out[1]), free};
}

/**
 * Pure function. Ground cell number m of a heap's compact block, as [c, r]: c = cells AWAY from the door along the frontage, r = cells OUT into the lane. The block grows as a square, one L-shaped shell at
 * a time (shell s = the cells whose larger of c and r is s, 2s + 1 of them), so the newest cell is always on the block's rim and a heap of M cells reaches only about sqrt(M) cells out.
 * @param {number} m - 0-based cell number @returns {number[]} [c, r]
 * @example shellCell(0) // [0, 0]
 * @example shellCell(1) // [0, 1] (shell 1: the row out, then the column along: [0, 1] [1, 1] [1, 0])
 * @example shellCell(9) // [0, 3] (shell 3 begins; the block so far is 3 x 3 cells)
 */
export function shellCell(m) {
  const s = Math.floor(Math.sqrt(m)), j = m - s * s;
  return j < s ? [j, s] : [s, 2 * s - j];
}

const FREE_CELLS = new WeakMap(); // heap -> its free cells so far, in shell order (a heap with a `free` test skips cells that fail it)
/**
 * Query (fills a cache for the heap). The free ground cell number m of a heap, [c, r] as shellCell, skipping cells the heap's `free` test refuses (all cells when it has none).
 * @param {ReturnType<typeof heapOf>} heap @param {number} m @returns {number[]} [c, r]
 */
function freeCell(heap, m) {
  if (!heap.free) return shellCell(m);
  const found = FREE_CELLS.get(heap) ?? {cells: [], next: 0};
  FREE_CELLS.set(heap, found);
  while (found.cells.length <= m) {
    const [c, r] = shellCell(found.next++), x = heap.at[0] + heap.away[0] * c * PIECE_STEP + heap.out[0] * r * PIECE_STEP, z = heap.at[1] + heap.away[1] * c * PIECE_STEP + heap.out[1] * r * PIECE_STEP;
    if (heap.free(x, z)) found.cells.push([c, r]);
  }
  return found.cells[m];
}

/**
 * Near-pure function (fills a cache for heaps that have a `free` test). Where the n-th piece of a heap lies and where to stand to lay or take it. The heap is a compact block: HEAP_COURSES pieces
 * pile on a ground cell (cells PIECE_STEP apart), cells fill in shell order (shellCell), so the newest piece is always on the rim, the person takes it from free lane or from the side of the block, and
 * the walk from the door grows as the square root of the stock. No cap on the stock.
 *
 * @param {ReturnType<typeof heapOf>} heap @param {number} n - 0-based slot @param {{model: string, height: number}} piece - rigthings.js MODELS key and how high one piece is (a course is this high)
 * @returns {{place: {pos: number[], rot: number[]}, stand: number[], yaw: number}} world place of the piece (its frame origin at its foot), the person's spot and facing
 * @example slotOf(heapOf({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, 1, 41), 0, {model: "piece_bread", height: 0.25}).stand // [6.5, 7.9]
 * @example slotOf(heapOf({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, 1, 41), 2, {model: "piece_bread", height: 0.25}).stand // [6.5, 8.4] (second cell: one step out)
 */
export function slotOf(heap, n, piece) {
  if (n < 0) throw new Error(`shopplaces: heap slot ${n} is negative`);
  const [c, r] = freeCell(heap, Math.floor(n / HEAP_COURSES)), course = n % HEAP_COURSES, s = Math.max(c, r);
  const a = c * PIECE_STEP, o = r * PIECE_STEP; // cell (0, 0) lies at the heap's middle
  const at = [heap.at[0] + heap.away[0] * a + heap.out[0] * o, heap.at[1] + heap.away[1] * a + heap.out[1] * o];
  const sideways = r < s && c === s, dir = sideways ? heap.away : heap.out, yaw = Math.atan2(dir[0], dir[1]); // a piece in the block's far column is taken from beside the block, the others from the lane in front of them
  const place = lyingAt(piece.model, at, heap.ground + course * piece.height, yaw); // the piece lies turned as the person faces it (the hand's grip is worked out for that)
  return {place, stand: [at[0] + dir[0] * HEAP_STAND, at[1] + dir[1] * HEAP_STAND], yaw};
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
