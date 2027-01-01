// The graveyard's ground: the town plan (layout.js townPlan) chooses a rectangle for it once, on dry, level, free ground outside the town and its wall, within reach of a street, and keeps it (a grave never moves).
// graves.js lays the headstones in rows inside it. Every size and distance here is invented, not approved by owner.
import {cellKey} from "./claims.js";

/** Blocks between one headstone and the next, headstones per row (a row is GRAVES_PER_ROW * GRAVE_STEP blocks wide, about a lot and a half) and blocks from the wall to the graveyard. */
export const GRAVE_STEP = 2, GRAVES_PER_ROW = 8, GRAVE_GAP = 4;
/** The ground reserved for a graveyard: rows of GRAVES_PER_ROW headstones, GRAVE_ROWS deep (160 graves: four times the 40 deaths the stored plans' towns hold at year 100). Graves past the last row go on in the same direction. */
export const GRAVE_ROWS = 20;
export const GRAVEYARD = {w: GRAVES_PER_ROW * GRAVE_STEP, d: GRAVE_ROWS * GRAVE_STEP};
/** The first good ground that has a lane cell of the town at most this far from it (blocks) wins: the mourners and the body walk along the street to it. When no good ground is that near a street, the ground nearest to a street wins (a town with one long street has a wall square far from most of its lanes). */
export const GRAVE_STREET_REACH = 24;
/** Grid step (blocks) of the places tried, and how far (blocks) from the default place the search goes before it throws: the search must end; 240 is above what the 77 stored towns needed (graves_audit, town7). */
export const GRAVE_TRY_STEP = 2, GRAVE_SEARCH = 240;

/**
 * Pure function. The block cell of the nth headstone inside a graveyard rectangle: rows of GRAVES_PER_ROW along x, a row every GRAVE_STEP along z.
 *
 * @param {number[]} grave - [x0, z0, x1, z1] the graveyard's rectangle @param {number} n - 0, 1, 2...
 * @returns {number[]} [x, z]
 * @example graveSpotIn([92, 244, 107, 283], 0) // [92, 244]
 * @example graveSpotIn([92, 244, 107, 283], 9) // [94, 246]
 */
export const graveSpotIn = (grave, n) => [grave[0] + (n % GRAVES_PER_ROW) * GRAVE_STEP, grave[1] + Math.floor(n / GRAVES_PER_ROW) * GRAVE_STEP];

/**
 * Pure function. Whether two rectangles share a cell, the first one grown by `margin` blocks on every side.
 *
 * @param {number[]} a - [x0, z0, x1, z1] @param {number[]} b - [x0, z0, x1, z1] @param {number} [margin]
 * @returns {boolean}
 * @example rectsMeet([0, 0, 3, 3], [4, 0, 6, 3], 0) // false
 * @example rectsMeet([0, 0, 3, 3], [4, 0, 6, 3], 1) // true
 */
export const rectsMeet = (a, b, margin = 0) => a[0] - margin <= b[2] && b[0] <= a[2] + margin && a[1] - margin <= b[3] && b[1] <= a[3] + margin;

/**
 * Pure function. Places (the rectangle's x0, z0) of a grid that reaches `radius` blocks from a start place along each axis, in order of their distance from it, nearest first (ties: smaller z, then smaller x).
 *
 * @param {number[]} start - [x, z] @param {number} radius - blocks @param {number} step - grid step in blocks
 * @returns {number[][]} [x, z] places
 * @example placesNear([0, 0], 2, 2).map(p => p.join()) // ["0,0", "0,-2", "-2,0", "2,0", "0,2", "-2,-2", "2,-2", "-2,2", "2,2"]
 */
export function placesNear([sx, sz], radius, step) {
  return offsetsNear(radius, step).map(([dx, dz]) => [sx + dx, sz + dz]);
}

/**
 * Query (fills the offsets cache). The places of placesNear for each start one after the other, made one at a time: a graveyard pick usually stops within a few thousand of the 4 x 58k places, and building them all first was most of its cost.
 *
 * @param {number[][]} starts - [x, z] each @param {number} radius @param {number} step
 * @returns {Generator<number[]>} [x, z] places
 * @example [...placesNearEach([[0, 0], [10, 10]], 2, 2)].length // 18
 */
function* placesNearEach(starts, radius, step) {
  for (const [sx, sz] of starts) for (const [dx, dz] of offsetsNear(radius, step)) yield [sx + dx, sz + dz];
}

const OFFSETS = new Map(); // "radius,step" -> the sorted offsets (offsetsNear): the sort of 58k offsets costs more than anything else a graveyard pick does, and it is the same for every start and every town

/**
 * Query (reads and fills a cache keyed by radius and step; the result is the same every time, so it is pure to a caller; callers must not change it). The offsets [dx, dz] of a grid that reaches `radius` along each axis, nearest to [0, 0] first (ties: smaller dz, then smaller dx).
 *
 * @param {number} radius @param {number} step - grid step @returns {number[][]} [dx, dz] offsets
 * @example offsetsNear(2, 2).map(p => p.join()) // ["0,0", "0,-2", "-2,0", "2,0", "0,2", "-2,-2", "2,-2", "-2,2", "2,2"]
 */
function offsetsNear(radius, step) {
  const key = `${radius},${step}`;
  if (!OFFSETS.has(key)) {
    const out = [];
    for (let dz = -radius; dz <= radius; dz += step) for (let dx = -radius; dx <= radius; dx += step) out.push([dx, dz]);
    OFFSETS.set(key, out.sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || a[1] - b[1] || a[0] - b[0]));
  }
  return OFFSETS.get(key);
}

/**
 * Query (calls `whyNot` and `gap`, which may read the ground). The graveyard place: of the places near each of `starts` whose ground is good (`whyNot` answers null), the first that lies within GRAVE_STREET_REACH of a street (`gap`); when none does, the good place nearest a street.
 * Throws when no place within GRAVE_SEARCH has good ground, saying how often each reason was given.
 *
 * @param {number[][]} starts - [x, z] default x0, z0 of the rectangle, one per side of the town: the searches run one after the other, in this order @param {{w: number, d: number}} size
 * @param {(rect: number[]) => string|null} whyNot - why a rectangle [x0, z0, x1, z1] is no good ground, or null when it is good
 * @param {(rect: number[], enough: number, limit: number) => number} gap - blocks from a rectangle to the nearest street. It may stop early: any answer up to `enough` may be a distance that is not the nearest, and an answer above `limit` may be any number above it (streetGapOf does)
 * @returns {number[]} [x0, z0, x1, z1]
 * @example chooseGrave([[0, 0]], {w: 4, d: 4}, r => (r[0] >= 2 ? null : "too far west"), () => 0) // [2, 0, 5, 3]
 */
export function chooseGrave(starts, size, whyNot, gap) {
  const reasons = new Map();
  let best = null;
  for (const [x, z] of placesNearEach(starts, GRAVE_SEARCH, GRAVE_TRY_STEP)) {
    const rect = [x, z, x + size.w - 1, z + size.d - 1];
    // Once a `best` exists, a place can only matter when its gap is within GRAVE_STREET_REACH or under best.g: `gap` is asked first, with that as its limit, and a place beyond it is skipped without asking `whyNot`. Before a best exists nothing is skipped, so `reasons` is complete whenever the search throws.
    const limit = best ? Math.max(GRAVE_STREET_REACH, best.g) : Infinity;
    let g = best ? gap(rect, GRAVE_STREET_REACH, limit) : null;
    if (g !== null && g > limit) continue;
    const why = whyNot(rect);
    if (why !== null) { reasons.set(why, (reasons.get(why) ?? 0) + 1); continue; }
    g ??= gap(rect, GRAVE_STREET_REACH, limit);
    if (g <= GRAVE_STREET_REACH) return rect;
    if (!best || g < best.g) best = {rect, g};
  }
  if (best) return best.rect;
  throw new Error(`frontier graveyard: no ground for a ${size.w} by ${size.d} graveyard within ${GRAVE_SEARCH} blocks of ${starts.join(" or ")} (${[...reasons].map(([w, n]) => `${w}: ${n}`).join(", ")})`);
}

/**
 * Pure function. The default places of a graveyard, one beside each side of a town (south first, then east, north, west): just outside a square of half-size `out` round the centre, the rectangle's x0, z0.
 *
 * @param {number} cx @param {number} cz - the town's centre @param {number} out - blocks from the centre to the square's edge, wall gap included
 * @returns {number[][]} [x, z] x4
 * @example graveStarts(100, 200, 50) // [[92, 250], [150, 180], [92, 110], [34, 180]]
 */
export const graveStarts = (cx, cz, out) => [[cx - GRAVES_PER_ROW, cz + out], [cx + out, cz - GRAVEYARD.d / 2], [cx - GRAVES_PER_ROW, cz - out - GRAVEYARD.d], [cx - out - GRAVEYARD.w, cz - GRAVEYARD.d / 2]];

/**
 * Pure function. The nearest distance (blocks) from a cell to a rectangle: 0 inside it.
 *
 * @param {number[]} rect - [x0, z0, x1, z1] @param {number} x @param {number} z
 * @returns {number}
 * @example distToRect([0, 0, 3, 3], 6, 7) // 5
 * @example distToRect([0, 0, 3, 3], 2, 2) // 0
 */
export const distToRect = (rect, x, z) => Math.hypot(Math.max(rect[0] - x, 0, x - rect[2]), Math.max(rect[1] - z, 0, z - rect[3]));

/**
 * Query (reads the ground through `site`; the function it returns remembers each cell it was asked about, so it is made for one pick and must not outlive a change of `claims` or `site`). The test of a graveyard rectangle: dry and level ground (the rectangle and one block round it: not blocked, not under water, not steep), on no parcel of any town (`claims`),
 * on no street lane cell, and outside the square of the town's wall.
 *
 * @param {{claims: Map<number, number>, lanePoints: number[][], site: {blocked?: Function, wet?: Function, steep?: Function}, wallSquare: number[]}} ground - claims: claims.js map; lanePoints: [x, z] of every lane cell of the town; wallSquare: [x0, z0, x1, z1] the graveyard keeps out of
 * @returns {(rect: number[]) => string|null} the reason a rectangle is no good, or null when it is good
 * @example graveWhyNot({claims: new Map(), lanePoints: [[0, 0]], site: {}, wallSquare: [-9, -9, 9, 9]})([12, 0, 27, 39]) // null (12 blocks from the lane cell, outside the square)
 * @example graveWhyNot({claims: new Map(), lanePoints: [[0, 0]], site: {}, wallSquare: [-9, -9, 9, 9]})([-3, -3, 12, 36]) // "meets the wall square"
 */
export function graveWhyNot({claims, lanePoints, site, wallSquare}) {
  const cellWhy = new Map(); // cell key -> why that cell is no good, or null: the places tried overlap (16 by 40 blocks, 2 apart), so a cell is asked about ~190 times. Valid while claims and site do not change, which holds for the one pick this function is made for (layout.js townPlan).
  const whyCell = (x, z) => {
    const key = cellKey(x, z);
    let why = cellWhy.get(key);
    if (why === undefined) why = claims.has(key) ? "on a parcel or a graveyard" : site.blocked?.(x, z) || site.wet?.(x, z) ? "blocked or wet ground" : null, cellWhy.set(key, why);
    return why;
  };
  const laneIn = rect => lanePoints.some(([x, z]) => x >= rect[0] && x <= rect[2] && z >= rect[1] && z <= rect[3]); // distToRect(rect, x, z) === 0
  return rect => {
    if (rectsMeet(rect, wallSquare)) return "meets the wall square";
    const grown = [rect[0] - 1, rect[1] - 1, rect[2] + 1, rect[3] + 1];
    for (let x = grown[0]; x <= grown[2]; x++) for (let z = grown[1]; z <= grown[3]; z++) {
      const why = whyCell(x, z);
      if (why !== null) return why;
    }
    if (site.steep?.(grown)) return "steep ground";
    return laneIn(rect) ? "a lane runs through it" : null;
  };
}

/** Blocks a side of the squares the lane cells are sorted into (streetGapOf): a square far from a rectangle is skipped whole. */
const GAP_BUCKET = 16;

/**
 * Pure function. The distance (blocks) from a rectangle to the nearest of a town's lane cells, as a function of the rectangle. The lane cells are sorted into squares of GAP_BUCKET blocks and a square (or a cell) too far to matter is skipped, so it is much faster than
 * looking at every cell, and gives the same distance, down to the last bit. Two optional limits make it stop early:
 * with `enough` it answers as soon as a cell is within `enough` blocks (the answer is that cell's distance, not always the nearest); with `limit` it skips cells beyond `limit` blocks, so when the nearest cell is beyond it the answer is some number above `limit` (Infinity when no cell is left).
 *
 * @param {number[][]} lanePoints - [x, z] of every lane cell (whole numbers) @returns {(rect: number[], enough?: number, limit?: number) => number}
 * @example streetGapOf([[0, 0], [30, 0]])([10, 0, 25, 39]) // 5
 * @example streetGapOf([[0, 0], [30, 0]])([10, 0, 25, 39], 0, 4) > 4 // true (the nearest is 5 away)
 */
export function streetGapOf(lanePoints) {
  const squares = new Map();
  for (const p of lanePoints) {
    const key = `${Math.floor(p[0] / GAP_BUCKET)},${Math.floor(p[1] / GAP_BUCKET)}`, s = squares.get(key);
    if (!s) squares.set(key, {box: [p[0], p[1], p[0], p[1]], points: [p]});
    else { s.points.push(p); s.box = [Math.min(s.box[0], p[0]), Math.min(s.box[1], p[1]), Math.max(s.box[2], p[0]), Math.max(s.box[3], p[1])]; }
  }
  const all = [...squares.values()];
  const axis = (lo, hi, a, b) => (b < lo ? lo - b : a > hi ? a - hi : 0); // distance along one axis from the span [lo, hi] of the rectangle to the span [a, b]
  return (rect, enough = -Infinity, limit = Infinity) => {
    const cut = limit * limit + 1; // a cell with a larger squared distance is farther than `limit` (the + 1 only keeps a cell exactly at the limit)
    let min = Infinity, minSq = Infinity;
    for (const {box, points} of all) {
      const bx = axis(rect[0], rect[2], box[0], box[2]), bz = axis(rect[1], rect[3], box[1], box[3]), boxSq = bx * bx + bz * bz;
      if (boxSq > minSq || boxSq > cut) continue; // a cell of the square is at least this far (and equal squared distances still go on, so ties are decided by the true distance as before)
      for (const [x, z] of points) {
        const dx = x < rect[0] ? rect[0] - x : x > rect[2] ? x - rect[2] : 0, dz = z < rect[1] ? rect[1] - z : z > rect[3] ? z - rect[3] : 0, sq = dx * dx + dz * dz; // as distToRect
        if (sq > minSq || sq > cut) continue; // for whole numbers a larger squared distance is a larger distance, whatever the rounding of hypot
        const d = Math.hypot(dx, dz);
        if (d < min) { min = d; minSq = sq; if (min <= enough) return min; }
      }
    }
    return min;
  };
}
