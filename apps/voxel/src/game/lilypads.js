/**
 * Lily pads: every pad is turned (any angle), nudged and sized a little by a hash of its cell, so a pond is not a grid of copies of one
 * pad all facing the same way (owner msg 214: "the lily pads are all in the same rotation"). The mesher (mesher.js) draws a pad with this
 * pose. The pad's art (nature/tiles.js lilyPad) is a round pad about 0.41 blocks across from the middle of its cell, so a pad turned,
 * scaled by PAD_SCALE at most 1 and nudged by at most PAD_NUDGE stays inside its own cell and never overlaps a neighbour.
 */

/** Smallest and largest size of a pad, as a share of its tile. */
export const PAD_SCALE = [0.82, 1.0];
/** Farthest a pad is moved from the middle of its cell along x and along z, in blocks. */
export const PAD_NUDGE = 0.08;
/** Height lift in blocks that separates the pads of two cells whose quads could touch (the turned square of a pad reaches into the next cell's corner), so they never fight over the same depth. */
export const PAD_LIFT = 0.003;

/**
 * Pure function. Integer hash of two whole numbers to 0..1: steady for any position, with no visible pattern between neighbours.
 *
 * @param {number} x @param {number} z - whole numbers (world cell)
 * @param {number} [salt] - a different salt gives a different, independent number for the same cell
 * @returns {number} 0 <= value < 1
 *
 * @example cellHash(3, 4) === cellHash(3, 4) // true
 * @example cellHash(3, 4) !== cellHash(4, 3) // true
 * @example cellHash(3, 4, 1) !== cellHash(3, 4, 2) // true
 */
export function cellHash(x, z, salt = 0) {
  let k = Math.imul(x + Math.imul(salt, 0x9e3779b1), 0x8da6b343) ^ Math.imul(z, 0xd8163841);
  k = Math.imul(k ^ (k >>> 16), 0x7feb352d);
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b);
  k ^= k >>> 16;
  return (k >>> 0) / 4294967296;
}

/**
 * Pure function. How the pad of a cell sits: the turn about the vertical axis, the size, the shift from the middle of the cell, and the height lift.
 *
 * @param {number} wx @param {number} wz - the world cell (whole numbers)
 * @returns {{angle: number, scale: number, dx: number, dz: number, dy: number}} angle in radians 0..2π, scale as a share of the tile, dx and dz in blocks (x and z), dy in blocks
 *
 * @example padPose(10, 20).angle >= 0 && padPose(10, 20).angle < 2 * Math.PI // true
 * @example new Set([...Array(64).keys()].map(i => Math.round(padPose(i, 5).angle / (Math.PI / 8)))).size > 8 // true: many different turns along a row of cells
 * @example Math.abs(padPose(7, 7).dx) <= PAD_NUDGE // true
 */
export function padPose(wx, wz) {
  const [lo, hi] = PAD_SCALE;
  return {
    angle: cellHash(wx, wz, 1) * 2 * Math.PI,
    scale: lo + (hi - lo) * cellHash(wx, wz, 2),
    dx: (cellHash(wx, wz, 3) * 2 - 1) * PAD_NUDGE,
    dz: (cellHash(wx, wz, 4) * 2 - 1) * PAD_NUDGE,
    dy: cellHash(wx, wz, 5) * PAD_LIFT,
  };
}

/**
 * Pure function. The four corners of a turned pad quad: positions [x, y, z] in blocks and tile coordinates [s, t], in the order that faces up.
 * The tile's own corners turn with the quad (the picture turns; the quad is not a different shape).
 *
 * @param {number} cx @param {number} cy @param {number} cz - the middle of the quad's cell at the pad's height (x and z are the cell's middle, in the same space as the mesh)
 * @param {{angle: number, scale: number, dx: number, dz: number, dy: number}} pose - from `padPose`
 * @returns {{pts: number[][], uvs: number[][]}}
 *
 * @example padQuad(0.5, 0, 0.5, {angle: 0, scale: 1, dx: 0, dz: 0, dy: 0}).pts[0] // [0, 0, 0] (the quad's -x, -z corner; no turn, no shift)
 * @example padQuad(0.5, 0, 0.5, {angle: Math.PI, scale: 1, dx: 0, dz: 0, dy: 0}).pts[0].map(v => Math.round(v * 100) / 100) // [1, 0, 1] (turned a half turn)
 */
export function padQuad(cx, cy, cz, {angle, scale, dx, dz, dy}) {
  const c = Math.cos(angle), s = Math.sin(angle);
  // corners in the cell's frame, listed so the triangle (0, 1, 2) faces up: (-x, -z), (-x, +z), (+x, +z), (+x, -z)
  const corners = [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]];
  return {
    pts: corners.map(([u, v]) => [cx + dx + (c * u - s * v) * scale, cy + dy, cz + dz + (s * u + c * v) * scale]),
    uvs: corners.map(([u, v]) => [u + 0.5, v + 0.5]),
  };
}
