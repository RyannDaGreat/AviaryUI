/**
 * Box geometry for the block shapes (stairs, slabs, vertical slabs, trapdoors, gates). A box is [x0, y0, z0, x1, y1, z1] in 16ths of a
 * block; an optional 7th element carries the six face tile layers (see mesher emitBoxes). Facing order: 0 n (-z), 1 e (+x), 2 s (+z), 3 w (-x).
 */

/** Cell edge and half cell, in 16ths. */
export const CELL = 16, HALF = 8;
/** Thickness of a closed trapdoor, a carpet and an open door-like panel, in 16ths. */
export const PANEL = 3, CARPET = 1;

/** Facing index to its [dx, dz] step. */
export const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** Pure function. Facing turned a quarter turn clockwise seen from above. @example turnRight(0) // 1 */
export const turnRight = f => (f + 1) % 4;
/** Pure function. Facing turned a quarter turn counter-clockwise seen from above. @example turnLeft(0) // 3 */
export const turnLeft = f => (f + 3) % 4;
/** Pure function. The opposite facing. @example opposite(1) // 3 */
export const opposite = f => (f + 2) % 4;
/** Pure function. Facing of a horizontal step. @example facingOfStep(0, 1) // 2 */
export const facingOfStep = (dx, dz) => STEP.findIndex(([x, z]) => x === dx && z === dz);

/**
 * Pure function. A box mirrored top to bottom inside the cell (the upside-down version of a bottom shape); extra elements are kept.
 *
 * @param {number[]} box
 * @returns {number[]}
 *
 * @example mirrorY([0, 0, 0, 16, 8, 16]) // [0, 8, 0, 16, 16, 16]
 * @example mirrorY([0, 8, 0, 16, 16, 8]) // [0, 0, 0, 16, 8, 8]
 */
export const mirrorY = ([x0, y0, z0, x1, y1, z1, ...rest]) => [x0, CELL - y1, z0, x1, CELL - y0, z1, ...rest];

/**
 * Pure function. The half cell on one side as a box between two heights.
 *
 * @param {number} facing - side of the cell
 * @param {number} y0 @param {number} y1 - heights in 16ths
 * @returns {number[]}
 *
 * @example sideBox(0, 0, 16) // [0, 0, 0, 16, 16, 8]
 * @example sideBox(1, 8, 16) // [8, 8, 0, 16, 16, 16]
 */
export function sideBox(facing, y0, y1) {
  return [[0, y0, 0, CELL, y1, HALF], [HALF, y0, 0, CELL, y1, CELL], [0, y0, HALF, CELL, y1, CELL], [0, y0, 0, HALF, y1, CELL]][facing];
}

/**
 * Pure function. A thin panel against one side of the cell (a closed door, an open trapdoor, a pane of a gate).
 *
 * @param {number} facing - side of the cell the panel hugs
 * @param {number} thickness - 16ths
 * @param {number} [y0] @param {number} [y1]
 * @returns {number[]}
 *
 * @example panelBox(0, 3) // [0, 0, 0, 16, 16, 3]
 * @example panelBox(1, 3) // [13, 0, 0, 16, 16, 16]
 */
export function panelBox(facing, thickness, y0 = 0, y1 = CELL) {
  return [[0, y0, 0, CELL, y1, thickness], [CELL - thickness, y0, 0, CELL, y1, CELL], [0, y0, CELL - thickness, CELL, y1, CELL], [0, y0, 0, thickness, y1, CELL]][facing];
}

/** Quarter cells covered by the half of the cell on each facing: quarter id = qx + 2 * qz (qx 0 west, qz 0 north). */
const QUARTERS_OF_SIDE = [[0, 1], [1, 3], [2, 3], [0, 2]];

/**
 * Pure function. Boxes covering a set of quarter cells between two heights, merged into as few boxes as possible.
 *
 * @param {Set<number>} quarters - quarter ids (qx + 2 * qz)
 * @param {number} y0 @param {number} y1
 * @returns {number[][]}
 *
 * @example quarterBoxes(new Set([0, 1]), 8, 16) // [[0, 8, 0, 16, 16, 8]]
 * @example quarterBoxes(new Set([0, 1, 3]), 8, 16) // [[0, 8, 0, 16, 16, 8], [8, 8, 8, 16, 16, 16]]
 */
export function quarterBoxes(quarters, y0, y1) {
  const rows = [0, 1].map(qz => {
    const west = quarters.has(2 * qz), east = quarters.has(2 * qz + 1);
    return west && east ? [0, CELL] : west ? [0, HALF] : east ? [HALF, CELL] : null;
  });
  if (rows[0] && rows[1] && rows[0][0] === rows[1][0] && rows[0][1] === rows[1][1]) return [[rows[0][0], y0, 0, rows[0][1], y1, CELL]];
  return rows.flatMap((row, qz) => row ? [[row[0], y0, qz * HALF, row[1], y1, (qz + 1) * HALF]] : []);
}

/**
 * Pure function. The boxes of a stair: a half-height base slab and the raised back. A straight stair raises the half on its facing side
 * (facing = the way you climb); an outer corner raises only the quarter where the facing side meets `side`; an inner corner raises both halves.
 * An upside-down stair is the same shape mirrored top to bottom.
 *
 * @param {number} facing - 0 n, 1 e, 2 s, 3 w
 * @param {"bottom"|"top"} half
 * @param {"straight"|"outer"|"inner"} kind
 * @param {number} [side] - the facing of the neighbour stair that makes the corner (outer and inner only)
 * @returns {number[][]} boxes, base first
 *
 * @example stairBoxes(0, "bottom", "straight") // [[0, 0, 0, 16, 8, 16], [0, 8, 0, 16, 16, 8]]
 * @example stairBoxes(0, "bottom", "outer", 1) // [[0, 0, 0, 16, 8, 16], [8, 8, 0, 16, 16, 8]]
 * @example stairBoxes(0, "top", "straight") // [[0, 8, 0, 16, 16, 16], [0, 0, 0, 16, 8, 8]]
 */
export function stairBoxes(facing, half, kind, side = facing) {
  const own = new Set(QUARTERS_OF_SIDE[facing]), other = new Set(QUARTERS_OF_SIDE[side]);
  const raised = kind === "straight" ? own : kind === "outer" ? new Set([...own].filter(q => other.has(q))) : new Set([...own, ...other]);
  const bottom = [[0, 0, 0, CELL, HALF, CELL], ...quarterBoxes(raised, HALF, CELL)];
  return half === "top" ? bottom.map(mirrorY) : bottom;
}

/**
 * Pure function. A box turned clockwise (seen from above) by quarter turns about the cell's vertical centre line; extra elements are kept.
 *
 * @param {number[]} box
 * @param {number} turns
 * @returns {number[]}
 *
 * @example turnBox([0, 0, 0, 16, 16, 3], 1) // [13, 0, 0, 16, 16, 16]
 * @example turnBox([0, 0, 0, 16, 16, 3], 2) // [0, 0, 13, 16, 16, 16]
 */
export function turnBox(box, turns) {
  let [x0, y0, z0, x1, y1, z1, ...rest] = box;
  for (let n = 0; n < ((turns % 4) + 4) % 4; n++) [x0, z0, x1, z1] = [CELL - z1, x0, CELL - z0, x1];
  return [x0, y0, z0, x1, y1, z1, ...rest];
}

/**
 * Pure function. A box turned `n` quarter turns about the vertical axis through the block centre (a point (x, z) goes to (z, 16 - x), so a face that looked
 * to -z now looks to -x). The same turn the furniture catalogue uses; the opposite way round from turnBox.
 *
 * @example turnY([0, 0, 0, 4, 16, 8], 1) // [0, 0, 12, 8, 16, 16]
 * @example turnY([0, 0, 0, 4, 16, 8], 0) // [0, 0, 0, 4, 16, 8]
 */
export function turnY(box, n) {
  let [x0, y0, z0, x1, y1, z1, ...rest] = box;
  for (let i = 0; i < n; i++) [x0, z0, x1, z1] = [z0, CELL - x1, z1, CELL - x0];
  return [x0, y0, z0, x1, y1, z1, ...rest];
}
