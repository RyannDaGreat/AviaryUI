// Editing the curves effect's point lists (all pure). A channel curve is a list of [x, y] points in 0..1, sorted by x;
// the renderer and the editor both sample it with engine/effects.js curveLut, so the picture matches the drawing.

const MIN_GAP = 1 / 255;  // x distance kept between neighbouring points: one 8-bit level, so no two points share a LUT entry (the spline needs distinct x)
export const MIN_POINTS = 2;  // a spline needs two points; the last two cannot be deleted

/**
 * Pure function. True when a curve is the identity (two points at the corners).
 *
 * @param {number[][]} points
 * @returns {boolean}
 *
 * @example isIdentityCurve([[0, 0], [1, 1]]) // true
 * @example isIdentityCurve([[0, 0], [0.5, 0.6], [1, 1]]) // false
 */
export const isIdentityCurve = points => points.length === 2 && points[0][0] === 0 && points[0][1] === 0 && points[1][0] === 1 && points[1][1] === 1;

/**
 * Pure function. Adds a point, keeping the list sorted; returns the new list and the new point's index.
 *
 * @param {number[][]} points
 * @param {number} x
 * @param {number} y
 * @returns {{points: number[][], index: number}}
 *
 * @example addPoint([[0, 0], [1, 1]], 0.5, 0.7) // {points: [[0, 0], [0.5, 0.7], [1, 1]], index: 1}
 */
export function addPoint(points, x, y) {
  const index = points.findIndex(point => point[0] > x);
  const at = index < 0 ? points.length : index;
  return {points: [...points.slice(0, at), [x, y], ...points.slice(at)], index: at};
}

/**
 * Pure function. Moves one point; its x stays between its neighbours' (one level apart) so the order never changes
 * under the pointer, and both coordinates stay in 0..1, the LUT's domain and range.
 *
 * @param {number[][]} points
 * @param {number} index
 * @param {number} x
 * @param {number} y
 * @returns {number[][]}
 *
 * @example movePoint([[0, 0], [0.5, 0.5], [1, 1]], 1, 0.4, 0.8) // [[0, 0], [0.4, 0.8], [1, 1]]
 * @example movePoint([[0, 0], [0.5, 0.5], [1, 1]], 1, 2, -1)[1][1] // 0
 */
export function movePoint(points, index, x, y) {
  const low = index > 0 ? points[index - 1][0] + MIN_GAP : 0;
  const high = index < points.length - 1 ? points[index + 1][0] - MIN_GAP : 1;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  return points.map((point, i) => i === index ? [clamp(x, Math.min(low, high), high), clamp(y, 0, 1)] : point);
}

/**
 * Pure function. Removes one point unless only MIN_POINTS remain.
 *
 * @param {number[][]} points
 * @param {number} index
 * @returns {number[][]}
 *
 * @example removePoint([[0, 0], [0.5, 0.7], [1, 1]], 1) // [[0, 0], [1, 1]]
 * @example removePoint([[0, 0], [1, 1]], 0) // [[0, 0], [1, 1]]
 */
export const removePoint = (points, index) => points.length > MIN_POINTS ? points.filter((_, i) => i !== index) : points;

/**
 * Pure function. Index of the point nearest to (x, y) within `radius` (curve units), or -1.
 *
 * @param {number[][]} points
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @returns {number}
 *
 * @example nearestPoint([[0, 0], [0.5, 0.6], [1, 1]], 0.52, 0.58, 0.05) // 1
 * @example nearestPoint([[0, 0], [1, 1]], 0.5, 0.5, 0.05) // -1
 */
export function nearestPoint(points, x, y, radius) {
  let best = -1, bestDistance = radius;
  points.forEach(([px, py], i) => {
    const distance = Math.hypot(px - x, py - y);
    if (distance <= bestDistance) { best = i; bestDistance = distance; }
  });
  return best;
}
