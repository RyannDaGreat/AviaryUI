/**
 * Tokyo: the streets. Asphalt, white crosswalk stripes on every arm of every junction, the dashed centre line of the avenues, and the scramble crossing (a diagonal pair of
 * stripes across the middle junction, with all four crosswalks open at once), sidewalks, lamp posts, pedestrian signals at the crossing's corners and ginkgo trees along the
 * avenues. Everything is drawn in tiles (plan.js), one frame per tile, so a column only draws what is in it. Commands draw into a frame (kit.js makeFrame) at the plateau level L.
 */
import {HALF, WALK, axisOf, cellKind} from "./layout.js";
import {T, roll} from "./palette.js";

/** Blocks between two lamp posts along a sidewalk, and the offset of the first (a pole stands where the coordinate along the street is OFFSET modulo SPACING). */
const LAMP_SPACING = 12, LAMP_OFFSET = 5;
/** The ginkgo trees of the avenues: spacing, offset, trunk height. */
const TREE_SPACING = 12, TREE_OFFSET = 11, TRUNK = 4, TREE_SHARE = 0.85;
/** Where the signals of the crossing stand: this far from the middle on both axes, and how many blocks high the pole is. */
const SIGNAL_AT = 8, SIGNAL_H = 5;
/** Stripes of a crosswalk: blocks beyond the junction's edge it spans (the arm's first rows). Dashes of the centre line: length of a dash and of the pattern. */
const CROSSWALK_ROWS = 3, DASH = 3, DASH_PERIOD = 6;

/**
 * Pure function. The paving block of a local cell: asphalt, crosswalk and centre-line paint, the scramble's diagonals, or the sidewalk's concrete.
 *
 * @param {number} u @param {number} v
 * @returns {number} block id
 *
 * @example paintCell(20, 20) === T.paving // true (a city block's floor, under the lots)
 * @example paintCell(1, 1) === T.line // true (the scramble's diagonal)
 * @example paintCell(2, -7) === T.line // true (a crosswalk stripe on the north arm)
 * @example paintCell(3, -7) === T.asphalt // true (the gap between two stripes)
 */
export function paintCell(u, v) {
  const a = axisOf(u), b = axisOf(v), kind = cellKind(u, v);
  if (kind !== "road") return T.paving;
  if (a.kind === "road" && b.kind === "road") {
    if (a.line.c === 0 && b.line.c === 0) return a.d - b.d === 0 || a.d - b.d === 1 || a.d + b.d === 0 || a.d + b.d === 1 ? T.line : T.asphalt;
    return T.asphalt;
  }
  const [along, across] = a.kind === "road" ? [a, b] : [b, a]; // `along` is the road this cell lies on; `across` is its position along that road
  const rows = Math.abs(across.d) - across.line.half;
  if (across.kind !== "road" && rows >= 1 && rows <= CROSSWALK_ROWS) return along.d % 2 === 0 ? T.line : T.asphalt;
  if (along.line.half === 6 && along.d === 0 && ((across.d % DASH_PERIOD) + DASH_PERIOD) % DASH_PERIOD < DASH) return T.line;
  return T.asphalt;
}

/**
 * Command. A ginkgo: a short trunk and a ball of yellow leaves, into air only.
 *
 * @param {object} f - frame @param {number} u @param {number} L - ground y @param {number} v @param {number} r - a roll in [0, 1) for the size
 */
export function drawGinkgo(f, u, L, v, r) {
  const trunk = TRUNK + Math.floor(r * 2), radius = 2;
  f.fill(u, L + 1, v, u, L + trunk, v, T.log);
  for (let dy = 0; dy <= radius + 1; dy++) for (let du = -radius; du <= radius; du++) for (let dv = -radius; dv <= radius; dv++) {
    if (du * du + dv * dv + dy * dy * 0.8 <= radius * radius + 1) f.fill(u + du, L + trunk - 1 + dy, v + dv, u + du, L + trunk - 1 + dy, v + dv, T.leaves, old => old === 0);
  }
}

/**
 * Pure function. What stands on a local cell besides paving: "signal" (a pedestrian signal pole at the crossing's corners), "lamp" (a lamp post on the inner sidewalk cell, mid-block),
 * "tree" (a ginkgo on the outer sidewalk cell of an avenue) or null. The drawing and the crowd (folk.js) both ask, so nobody is placed inside a pole.
 *
 * @param {number} u @param {number} v @param {number} seed - the plan's seed
 * @returns {"signal"|"lamp"|"tree"|null}
 *
 * @example furnitureAt(8, 8, 1) // "signal"
 * @example furnitureAt(0, 0, 1) // null
 */
export function furnitureAt(u, v, seed) {
  if (Math.abs(u) === SIGNAL_AT && Math.abs(v) === SIGNAL_AT) return "signal";
  const a = axisOf(u), b = axisOf(v);
  if (cellKind(u, v) !== "walk") return null;
  const onU = a.kind === "walk" && b.kind === "block", onV = b.kind === "walk" && a.kind === "block"; // a sidewalk along one street only, not a corner
  if (!onU && !onV) return null;
  const [along, line] = onU ? [v, a] : [u, b], reach = Math.abs(line.d) - line.line.half, at = ((along % LAMP_SPACING) + LAMP_SPACING) % LAMP_SPACING;
  if (reach === 1 && at === LAMP_OFFSET) return "lamp";
  const tat = ((along % TREE_SPACING) + TREE_SPACING) % TREE_SPACING;
  return reach === WALK && line.line.half === 6 && tat === TREE_OFFSET && roll(seed, u, v) < TREE_SHARE ? "tree" : null;
}

/**
 * Command. The streets of one tile of the district: paving under every cell, lamp posts, the crossing's signals and the trees along the avenues.
 *
 * @param {object} f - frame @param {number} L - plateau level
 * @param {number[]} tile - [u0, v0, u1, v1] local rectangle (inclusive), inside the district
 * @param {number} seed - the plan's seed
 */
export function drawStreetTile(f, L, [u0, v0, u1, v1], seed) {
  for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
    f.set(u, L, v, paintCell(u, v));
    const thing = furnitureAt(u, v, seed);
    if (thing === "lamp") { f.fill(u, L + 1, v, u, L + 3, v, T.lamp); f.set(u, L + 4, v, T.lampHead); }
    else if (thing === "tree") drawGinkgo(f, u, L, v, roll(seed, v, u));
    else if (thing === "signal") { f.fill(u, L + 1, v, u, L + SIGNAL_H, v, T.steel); f.set(u, L + SIGNAL_H, v, T.signal); f.set(u, L + SIGNAL_H - 1, v, T.signal); }
  }
}

/**
 * Pure function. The whole district as tiles `size` blocks on a side (the last ones are smaller): [u0, v0, u1, v1] each, the parts of plan.js.
 *
 * @param {number} size @returns {number[][]}
 * @example tilesOf(100).length // 9
 * @example tilesOf(201)[0] // [-100, -100, 100, 100]
 */
export const tilesOf = size => {
  const out = [];
  for (let v = -HALF; v <= HALF; v += size) for (let u = -HALF; u <= HALF; u += size) out.push([u, v, Math.min(u + size - 1, HALF), Math.min(v + size - 1, HALF)]);
  return out;
};
