/**
 * The curve of a hanging cord. A cord fixed at two points hangs as a catenary, y = a * cosh((x - x0) / a), where `a` is set by how much longer
 * the cord is than the gap between its ends. Fairy light strings, bunting and paper lantern strings follow it (finds/garland.js).
 */

/** Largest and smallest curve parameter tried when solving for a (blocks); a is huge for a taut cord and small for a very slack one. */
const A_MIN = 0.01, A_MAX = 1e6;
/** Bisection steps (the interval is cut in half each step; 80 reach floating point accuracy). */
const BISECTION_STEPS = 80;

/**
 * Pure function. The curve parameter `a` of a cord of length `length` between two ends `run` apart horizontally and `rise` apart vertically.
 * It solves sqrt(length^2 - rise^2) = 2 a sinh(run / (2 a)); the left side is larger than `run` for a cord that is longer than the gap.
 *
 * @param {number} run - horizontal distance between the ends, blocks (> 0)
 * @param {number} rise - height of the second end above the first, blocks
 * @param {number} length - length of the cord, blocks (more than hypot(run, rise))
 * @returns {number} a, in blocks
 *
 * @example Math.round(catenaryParameter(10, 0, 10.3) * 100) / 100 // 11.84
 * @example catenaryParameter(10, 0, 12) < catenaryParameter(10, 0, 10.3) // true (a longer cord hangs deeper: smaller a)
 */
export function catenaryParameter(run, rise, length) {
  const target = Math.sqrt(length * length - rise * rise);
  let lo = A_MIN, hi = A_MAX;
  for (let i = 0; i < BISECTION_STEPS; i++) {
    const mid = (lo + hi) / 2;
    // 2 a sinh(run / 2a) falls as a grows (toward `run`), so a value above the target means a is too small
    if (2 * mid * Math.sinh(run / (2 * mid)) > target) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Pure function. Points along the cord that hangs between two fixings, from `from` to `to`, evenly spaced in horizontal distance.
 *
 * @param {number[]} from - [x, y, z] first fixing
 * @param {number[]} to - [x, y, z] second fixing
 * @param {number} slack - how much longer the cord is than the straight gap (0.04 is 4 percent longer)
 * @param {number} segments - number of pieces (the result has segments + 1 points)
 * @returns {number[][]} points [x, y, z]
 *
 * @example catenary([0, 4, 0], [10, 4, 0], 0.03, 4).map(p => p[1].toFixed(2)) // ["4.00", "3.19", "2.93", "3.19", "4.00"] (hangs about 1.1 deep at the middle)
 * @example catenary([0, 4, 0], [0, 4, 0], 0.03, 2).length // 3 (ends on the same spot: a hanging point, no curve)
 * @example catenary([0, 8, 0], [10, 4, 0], 0.03, 2).map(p => p[1].toFixed(1)) // ["8.0", "4.8", "4.0"] (the middle is below the straight line, which would be 6.0)
 */
export function catenary(from, to, slack, segments) {
  const dx = to[0] - from[0], dz = to[2] - from[2], run = Math.hypot(dx, dz), rise = to[1] - from[1];
  const line = i => [from[0] + dx * i / segments, from[1] + rise * i / segments, from[2] + dz * i / segments];
  if (run < 1e-6) return Array.from({length: segments + 1}, (_, i) => line(i));
  const length = Math.hypot(run, rise) * (1 + slack), a = catenaryParameter(run, rise, length);
  // lowest point of the curve at horizontal distance x0 from the first end, so that the curve passes through both ends
  const x0 = run / 2 - a * Math.asinh(rise / (2 * a * Math.sinh(run / (2 * a))));
  const base = a * Math.cosh(x0 / a);
  return Array.from({length: segments + 1}, (_, i) => {
    const x = run * i / segments, p = line(i);
    p[1] = from[1] + a * Math.cosh((x - x0) / a) - base;
    return p;
  });
}

/**
 * Pure function. Cumulative arc length along points (the first is 0).
 *
 * @example arcLengths([[0, 0, 0], [3, 4, 0], [3, 4, 2]]) // [0, 5, 7]
 */
export function arcLengths(points) {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]));
  return out;
}

/**
 * Pure function. The point at a given arc length along points, and the unit direction of the piece it is on.
 *
 * @param {number[][]} points @param {number[]} lengths - arcLengths(points) @param {number} s - arc length, clamped to the cord
 * @returns {{point: number[], dir: number[], t: number}} t is the fraction of the whole cord
 *
 * @example alongCord([[0, 0, 0], [10, 0, 0]], [0, 10], 2.5) // {point: [2.5, 0, 0], dir: [1, 0, 0], t: 0.25}
 */
export function alongCord(points, lengths, s) {
  const total = lengths[lengths.length - 1], at = Math.min(Math.max(s, 0), total);
  let i = 1;
  while (i < lengths.length - 1 && lengths[i] < at) i++;
  const a = points[i - 1], b = points[i], span = lengths[i] - lengths[i - 1] || 1, f = (at - lengths[i - 1]) / span;
  const dir = [(b[0] - a[0]) / span, (b[1] - a[1]) / span, (b[2] - a[2]) / span];
  return {point: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], dir, t: total ? at / total : 0};
}
