/**
 * Columns: pillars, capitals and chimney stacks. A column stands in a line of blocks, so what its ends look like depends on the block next to each end: a
 * pillar with another pillar above it is just more shaft, and the base and the capital are drawn only where the line stops. Same neighbour rule as joined.js
 * (a style row of JOIN_STYLES, `custom` builder); nothing is stored.
 *
 * Boxes are [x0, y0, z0, x1, y1, z1, part] in 16ths of a block: part "p" is the shaft (the block's own tiles), "f" the base, capital and lip (same tiles).
 * A shaft has a core with its corners cut and one raised rib in the middle of each side (the fluting seen from outside); a pillar lying along x or z is the
 * upright one turned.
 */

/** Cell edge in 16ths. */
const CELL = 16;

/**
 * The kinds of column, by the `state` of the joined block: which way the shaft runs (0 x, 1 y, 2 z, the axis numbers of JOIN_DIRS) and how the ends look.
 * "shaft": base and capital; "flare": a lotus capital (it is the top of a pillar, drawn with a neck down); "stack": a chimney, open at the foot, with a lip on top.
 */
export const COLUMN_KINDS = [{axis: 1, ends: "shaft"}, {axis: 0, ends: "shaft"}, {axis: 2, ends: "shaft"}, {axis: 1, ends: "flare"}, {axis: 1, ends: "stack"}];

/**
 * Pure function. The shaft between two heights: a core with cut corners and four raised ribs.
 *
 * @param {number} y0 @param {number} y1 - bottom and top, 16ths
 * @param {number} half - half width of the core (the ribs stand one pixel proud of it)
 * @returns {number[][]} 6 boxes
 *
 * @example shaftBoxes(3, 13, 5).length // 6
 * @example shaftBoxes(0, 16, 5)[0] // [3, 0, 4, 13, 16, 12, "p"]
 */
export function shaftBoxes(y0, y1, half) {
  const lo = 8 - half, hi = 8 + half;
  return [
    [lo, y0, lo + 1, hi, y1, hi - 1, "p"], [lo + 1, y0, lo, hi - 1, y1, hi, "p"],
    [6, y0, lo - 1, 10, y1, lo, "p"], [6, y0, hi, 10, y1, hi + 1, "p"], [lo - 1, y0, 6, lo, y1, 10, "p"], [hi, y0, 6, hi + 1, y1, 10, "p"],
  ];
}

/**
 * Pure function. An upright column as boxes, from whether the line goes on below and above.
 *
 * @param {boolean} below - another column under this one (no base)
 * @param {boolean} above - another column over this one (no capital)
 * @param {string} ends - "shaft" | "flare" | "stack" (see COLUMN_KINDS)
 * @returns {number[][]} boxes with a part name
 *
 * @example columnBoxes(true, true, "shaft").length // 6 (only shaft)
 * @example columnBoxes(false, false, "shaft").length // 6 + 2 + 2 (shaft, base of two steps, capital of a neck and an abacus)
 * @example columnBoxes(false, false, "shaft").at(-1) // [1, 14, 1, 15, 16, 15, "f"]
 * @example columnBoxes(true, false, "flare").at(-1) // [0, 13, 0, 16, 16, 16, "f"] (the abacus of a lotus capital)
 * @example columnBoxes(true, true, "stack").length // 2
 */
export function columnBoxes(below, above, ends) {
  if (ends === "stack") return [...shaftHollow(0, above ? CELL : 14), ...(above ? [] : [[1, 14, 1, 15, CELL, 15, "f"]])];
  const base = below ? [] : [[1, 0, 1, 15, 2, 15, "f"], [2, 2, 2, 14, 3, 14, "f"]];
  const foot = below ? 0 : 3;
  if (ends === "flare") return [...base, ...shaftBoxes(foot, 5, 4), [2, 5, 2, 14, 8, 14, "f"], [1, 8, 1, 15, 11, 15, "f"], [0, 11, 0, 16, 13, 16, "f"], [0, 13, 0, 16, CELL, 16, "f"]];
  const cap = above ? [] : [[2, 13, 2, 14, 14, 14, "f"], [1, 14, 1, 15, CELL, 15, "f"]];
  return [...base, ...shaftBoxes(foot, above ? CELL : 13, 5), ...cap];
}

/** Pure function. The round tube of a chimney: a core with cut corners, 12 wide. @example shaftHollow(0, 14).length // 2 */
export const shaftHollow = (y0, y1) => [[2, y0, 4, 14, y1, 12, "p"], [4, y0, 2, 12, y1, 14, "p"]];

/**
 * Pure function. A list of upright boxes turned to lie along an axis.
 *
 * @param {number[][]} boxes
 * @param {number} axis - 0 x, 1 y (no change), 2 z
 * @returns {number[][]}
 *
 * @example alongAxis([[2, 0, 3, 14, 16, 13, "p"]], 0) // [[0, 2, 3, 16, 14, 13, "p"]]
 * @example alongAxis([[2, 0, 3, 14, 16, 13, "p"]], 2) // [[2, 3, 0, 14, 13, 16, "p"]]
 * @example alongAxis([[2, 0, 3, 14, 16, 13, "p"]], 1) // [[2, 0, 3, 14, 16, 13, "p"]]
 */
export function alongAxis(boxes, axis) {
  if (axis === 1) return boxes;
  return boxes.map(([x0, y0, z0, x1, y1, z1, ...r]) => axis === 0 ? [y0, x0, z0, y1, x1, z1, ...r] : [x0, z0, y0, x1, z1, y1, ...r]);
}

/**
 * Pure function. The boxes of a column for a pattern of joined neighbours.
 *
 * @param {boolean[]} arms - joined neighbour per JOIN_DIRS entry (+x -x +y -y +z -z)
 * @param {number} kind - index into COLUMN_KINDS (the block's `state`)
 * @returns {number[][]}
 *
 * @example columnModel([false, false, false, false, false, false], 0).length // 10 (a lone pillar: base, shaft, capital)
 * @example columnModel([false, false, true, true, false, false], 0).length // 6 (a pillar in a stack)
 * @example columnModel([true, true, false, false, false, false], 1).length // 6 (a pillar lying along x, joined both ends)
 * @example columnModel([false, false, false, false, false, false], 1)[0] // [0, 1, 1, 2, 15, 15, "f"] (the base of a lone pillar lying along x: a plate at the -x end)
 */
export function columnModel(arms, kind) {
  const {axis, ends} = COLUMN_KINDS[kind];
  const boxes = columnBoxes(arms[axis * 2 + 1], arms[axis * 2], ends);
  return alongAxis(axis === 1 && ends === "shaft" ? [...boxes, ...sideFillers(arms, arms[3] ? 0 : 3, arms[2] ? CELL : 13)] : boxes, axis);
}

/**
 * Pure function. The wall between upright columns that stand side by side: a column with another column next to it grows a slab of its shaft toward that side
 * (half a cell, the neighbour grows the other half), so a block of pillars or a wall made of them is one solid mass again and not a row of separate shafts.
 *
 * @param {boolean[]} arms - joined neighbour per JOIN_DIRS entry (+x -x +y -y +z -z)
 * @param {number} y0 @param {number} y1 - bottom and top of the slab, 16ths
 * @returns {number[][]} 0 to 4 boxes
 *
 * @example sideFillers([false, false, false, false, false, false], 0, 16) // []
 * @example sideFillers([true, false, false, false, false, false], 0, 16) // [[8, 0, 2, 16, 16, 14, "p"]]
 * @example sideFillers([false, true, false, false, true, false], 3, 13) // [[0, 3, 2, 8, 13, 14, "p"], [2, 3, 8, 14, 13, 16, "p"]]
 */
export function sideFillers(arms, y0, y1) {
  const out = [];
  if (arms[0]) out.push([8, y0, 2, CELL, y1, 14, "p"]);
  if (arms[1]) out.push([0, y0, 2, 8, y1, 14, "p"]);
  if (arms[4]) out.push([2, y0, 8, 14, y1, CELL, "p"]);
  if (arms[5]) out.push([2, y0, 0, 14, y1, 8, "p"]);
  return out;
}
