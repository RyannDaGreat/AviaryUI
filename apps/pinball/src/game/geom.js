/*
  Plain 2-D geometry helpers for the pinball engine. Coordinates: x right, y DOWN (screen style); points are [x, y].
  Angles are in radians, measured from +x toward +y (so a positive angle turns clockwise on screen).
  Every function here is pure; the examples are checked by tests/geom.mjs.
*/

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
const CURVE_STEP = 14;  // flattening step along a smooth wall, in table units (about a ball radius); finer steps only cost collision time

/**
 * Pure function. Limits x to [lo, hi].
 * @example clamp(5, 0, 3) // 3
 * @example clamp(-1, 0, 3) // 0
 */
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/**
 * Pure function. Linear blend from a to b.
 * @example lerp(10, 20, 0.25) // 12.5
 */
export const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Pure function. Smooth 0..1 ramp between edges a and b.
 * @example smoothstep(0, 10, 5) // 0.5
 * @example smoothstep(0, 10, 20) // 1
 */
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Pure function. Distance between two points.
 * @example dist([0, 0], [3, 4]) // 5
 */
export const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/**
 * Pure function. Closest point to (px, py) on segment a-b.
 * @param {number} px
 * @param {number} py
 * @param {number} ax
 * @param {number} ay
 * @param {number} bx
 * @param {number} by
 * @returns {{t: number, x: number, y: number}} t in [0, 1] along a->b
 * @example closestOnSegment(5, 3, 0, 0, 10, 0) // {t: 0.5, x: 5, y: 0}
 * @example closestOnSegment(-4, 3, 0, 0, 10, 0) // {t: 0, x: 0, y: 0}
 */
export function closestOnSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return {t, x: ax + dx * t, y: ay + dy * t};
}

/**
 * Pure function. Unit normal of segment a->b, turned 90 degrees clockwise on screen (for a segment pointing right, that is down).
 * @example segmentNormal([0, 0], [10, 0]) // [0, 1]
 */
export function segmentNormal(a, b) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
}

/**
 * Pure function. Rotates a point about a centre.
 * @example rotatePoint([10, 0], [0, 0], Math.PI / 2) // [0, 10] (up to rounding)
 */
export function rotatePoint(p, c, angle) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const dx = p[0] - c[0], dy = p[1] - c[1];
  return [c[0] + dx * cos - dy * sin, c[1] + dx * sin + dy * cos];
}

/**
 * Pure function. Uniform Catmull-Rom spline through the points, flattened to a polyline. The first and last points are kept.
 * @param {number[][]} points  [[x, y], ...] (at least 2)
 * @param {boolean} [closed]  join the last point back to the first
 * @returns {number[][]}
 * @example smoothPath([[0, 0], [100, 0]]).length // 8 (a straight run is cut into steps)
 * @example smoothPath([[0, 0], [50, 50], [100, 0]]).at(-1) // [100, 0]
 */
export function smoothPath(points, closed = false) {
  const n = points.length;
  if (n < 3) return straightPath(points, closed);
  const out = [];
  const at = i => points[closed ? ((i % n) + n) % n : clamp(i, 0, n - 1)];
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.max(2, Math.ceil(dist(p1, p2) / CURVE_STEP));
    for (let s = 0; s < steps; s++) out.push(catmull(p0, p1, p2, p3, s / steps));
  }
  out.push(closed ? out[0] : points[n - 1].slice());
  return out;
}

/** Pure function. A polyline cut into steps of about CURVE_STEP (used for 2-point paths). */
function straightPath(points, closed) {
  const out = [];
  const list = closed ? [...points, points[0]] : points;
  for (let i = 0; i + 1 < list.length; i++) {
    const steps = Math.max(1, Math.ceil(dist(list[i], list[i + 1]) / CURVE_STEP));
    for (let s = 0; s < steps; s++) out.push([lerp(list[i][0], list[i + 1][0], s / steps), lerp(list[i][1], list[i + 1][1], s / steps)]);
  }
  out.push(list.at(-1).slice());
  return out;
}

/** Pure function. One point of a Catmull-Rom segment p1->p2 at t in [0, 1]. */
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const axis = k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
  return [axis(0), axis(1)];
}

/**
 * Pure function. Total length of a polyline.
 * @example polylineLength([[0, 0], [3, 4], [3, 10]]) // 11
 */
export function polylineLength(points) {
  let total = 0;
  for (let i = 0; i + 1 < points.length; i++) total += dist(points[i], points[i + 1]);
  return total;
}

/**
 * Pure function. Cumulative length at each vertex of a polyline.
 * @example cumulativeLengths([[0, 0], [3, 4], [3, 10]]) // [0, 5, 11]
 */
export function cumulativeLengths(points) {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + dist(points[i - 1], points[i]));
  return out;
}

/**
 * Pure function. Moves a polyline sideways by `offset` (positive = to the right of the travel direction on screen, y down).
 * Corner points use the mean of both neighbouring normals, so the offset line keeps its width.
 * @example offsetPolyline([[0, 0], [10, 0]], 2) // [[0, 2], [10, 2]]
 */
export function offsetPolyline(points, offset) {
  const normals = points.slice(0, -1).map((p, i) => {
    const len = dist(p, points[i + 1]) || 1;
    return [-(points[i + 1][1] - p[1]) / len, (points[i + 1][0] - p[0]) / len];
  });
  return points.map((p, i) => {
    const a = normals[Math.max(0, i - 1)], b = normals[Math.min(normals.length - 1, i)];
    let nx = a[0] + b[0], ny = a[1] + b[1];
    const len = Math.hypot(nx, ny) || 1;
    nx /= len; ny /= len;
    const scale = 1 / Math.max(0.5, nx * b[0] + ny * b[1]);  // widens at corners so the rails keep their gap; the floor stops spikes at sharp turns
    return [p[0] + nx * offset * scale, p[1] + ny * offset * scale];
  });
}

/**
 * Pure function. Point and tangent direction at a distance along a polyline.
 * @param {number[][]} points
 * @param {number[]} cumulative  from cumulativeLengths
 * @param {number} s  distance from the start (clamped)
 * @returns {{x: number, y: number, dx: number, dy: number}}
 * @example pointAlong([[0, 0], [10, 0]], [0, 10], 4) // {x: 4, y: 0, dx: 1, dy: 0}
 */
export function pointAlong(points, cumulative, s) {
  const total = cumulative.at(-1);
  const d = clamp(s, 0, total);
  let i = 0;
  while (i < points.length - 2 && cumulative[i + 1] < d) i++;
  const [a, b] = [points[i], points[i + 1]];
  const len = cumulative[i + 1] - cumulative[i] || 1;
  const t = (d - cumulative[i]) / len;
  return {x: lerp(a[0], b[0], t), y: lerp(a[1], b[1], t), dx: (b[0] - a[0]) / len, dy: (b[1] - a[1]) / len};
}

/**
 * Pure function. Distance along a polyline of the point closest to (px, py), and how far to the side it is (signed: positive = right of travel).
 * @returns {{s: number, side: number, dist: number, index: number}}
 * @example projectOnPolyline([[0, 0], [10, 0]], [0, 10], 4, 3) // {s: 4, side: 3, dist: 3, index: 0}
 */
export function projectOnPolyline(points, cumulative, px, py) {
  let best = {s: 0, side: 0, dist: Infinity, index: 0};
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const c = closestOnSegment(px, py, a[0], a[1], b[0], b[1]);
    const d = Math.hypot(px - c.x, py - c.y);
    if (d >= best.dist) continue;
    const len = cumulative[i + 1] - cumulative[i] || 1;
    const cross = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
    best = {s: cumulative[i] + c.t * len, side: Math.sign(cross) * d, dist: d, index: i};
  }
  return best;
}

/**
 * Pure function. Small deterministic random generator (mulberry32). Same seed, same sequence, so bots and tests repeat exactly.
 * @param {number} seed
 * @returns {() => number} each call gives a float in [0, 1)
 * @example mulberry32(1)() === mulberry32(1)() // true
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
