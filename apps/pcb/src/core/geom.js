/**
 * Geometry helpers shared by every part of Penguin Circuit. Units: millimetres on the board, y grows down the screen.
 * Rotation is in degrees, counter-clockwise as the user sees it on screen.
 */

export const EPS = 1e-9;
const RAD = Math.PI / 180;

/**
 * Pure function. Rotate a point about the origin, counter-clockwise on screen (y down).
 * @param {number[]} p [x, y]
 * @param {number} deg
 * @returns {number[]} [x, y]
 * @example rotate([1, 0], 90) // [0, -1]  (a point right of the origin moves to above it)
 * @example rotate([1, 2], 0) // [1, 2]
 */
export function rotate([x, y], deg) {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  return [x * c + y * s, -x * s + y * c].map(v => (Math.abs(v) < EPS ? 0 : v));
}

/**
 * Pure function. Distance between two points.
 * @example dist([0, 0], [3, 4]) // 5
 */
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * Pure function. Round to a multiple of a step (grid snap).
 * @example snap(1.27, 0.5) // 1.5
 * @example snap(-0.3, 1) // -0
 */
export const snap = (v, step) => (step > 0 ? Math.round(v / step) * step : v);

/**
 * Pure function. Round a number for stable storage and output (no 0.30000000000000004).
 * @example round(0.1 + 0.2, 4) // 0.3
 */
export const round = (v, digits = 4) => { const k = 10 ** digits; return Math.round(v * k) / k + 0; };

/**
 * Pure function. Move a footprint-local point into board space: mirror x for a bottom-side part, rotate, translate.
 * @param {number[]} p local [x, y]
 * @param {{x: number, y: number, rot?: number, side?: string}} place the footprint's placement
 * @returns {number[]} board [x, y]
 * @example toBoard([1, 0], {x: 10, y: 5, rot: 90}) // [10, 4]
 * @example toBoard([1, 0], {x: 10, y: 5, side: 'bottom'}) // [9, 5]
 */
export function toBoard(p, place) {
  const local = place.side === "bottom" ? [-p[0], p[1]] : p;
  const [x, y] = rotate(local, place.rot ?? 0);
  return [x + place.x, y + place.y];
}

/**
 * Pure function. Inverse of toBoard: a board point in footprint-local coordinates.
 * @example toLocal([10, 4], {x: 10, y: 5, rot: 90}) // [1, 0]
 */
export function toLocal(p, place) {
  const [x, y] = rotate([p[0] - place.x, p[1] - place.y], -(place.rot ?? 0));
  return place.side === "bottom" ? [-x, y] : [x, y];
}

/**
 * Pure function. Distance from a point to a segment.
 * @example pointSegment([0, 1], [-1, 0], [1, 0]) // 1
 * @example pointSegment([3, 0], [-1, 0], [1, 0]) // 2
 */
export function pointSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 < EPS ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/**
 * Pure function. Whether two segments cross (touching counts).
 * @example segmentsCross([0, 0], [2, 2], [0, 2], [2, 0]) // true
 * @example segmentsCross([0, 0], [1, 0], [0, 1], [1, 1]) // false
 */
export function segmentsCross(a, b, c, d) {
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const d1 = side(a, b, c), d2 = side(a, b, d), d3 = side(c, d, a), d4 = side(c, d, b);
  if (d1 !== d2 && d3 !== d4) return true;
  const on = (p, q, r) => Math.min(p[0], q[0]) - EPS <= r[0] && r[0] <= Math.max(p[0], q[0]) + EPS && Math.min(p[1], q[1]) - EPS <= r[1] && r[1] <= Math.max(p[1], q[1]) + EPS;
  return (d1 === 0 && on(a, b, c)) || (d2 === 0 && on(a, b, d)) || (d3 === 0 && on(c, d, a)) || (d4 === 0 && on(c, d, b));
}

/**
 * Pure function. Distance between two segments (0 when they cross).
 * @example segmentSegment([0, 0], [1, 0], [0, 2], [1, 2]) // 2
 */
export function segmentSegment(a, b, c, d) {
  if (segmentsCross(a, b, c, d)) return 0;
  return Math.min(pointSegment(a, c, d), pointSegment(b, c, d), pointSegment(c, a, b), pointSegment(d, a, b));
}

/**
 * Pure function. Whether a point lies inside a polygon (even-odd rule).
 * @example pointInPolygon([1, 1], [[0, 0], [2, 0], [2, 2], [0, 2]]) // true
 * @example pointInPolygon([3, 1], [[0, 0], [2, 0], [2, 2], [0, 2]]) // false
 */
export function pointInPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Pure function. Bounding box of points as {x1, y1, x2, y2}.
 * @example bbox([[0, 1], [2, -1]]) // {x1: 0, y1: -1, x2: 2, y2: 1}
 */
export function bbox(points) {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  return {x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys)};
}

/**
 * Pure function. Grow a box on every side.
 * @example growBox({x1: 0, y1: 0, x2: 1, y2: 1}, 2) // {x1: -2, y1: -2, x2: 3, y2: 3}
 */
export const growBox = (b, m) => ({x1: b.x1 - m, y1: b.y1 - m, x2: b.x2 + m, y2: b.y2 + m});

/**
 * Pure function. Whether two boxes overlap.
 * @example boxesOverlap({x1: 0, y1: 0, x2: 2, y2: 2}, {x1: 1, y1: 1, x2: 3, y2: 3}) // true
 */
export const boxesOverlap = (a, b) => a.x1 <= b.x2 && b.x1 <= a.x2 && a.y1 <= b.y2 && b.y1 <= a.y2;

/**
 * Pure function. The four corners of a rectangle of size w x h centred at (cx, cy), turned by deg.
 * @example rectCorners(0, 0, 2, 2, 0) // [[-1, -1], [1, -1], [1, 1], [-1, 1]]
 */
export function rectCorners(cx, cy, w, h, deg = 0) {
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(p => { const [x, y] = rotate(p, deg); return [x + cx, y + cy]; });
}

/**
 * Pure function. Signed area of a polygon (positive when the points run clockwise on a y-down screen).
 * @example polygonArea([[0, 0], [2, 0], [2, 2], [0, 2]]) // 4
 */
export function polygonArea(poly) {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; sum += x1 * y2 - x2 * y1; }
  return sum / 2;
}

/**
 * Pure function. A 45-degree-friendly two-segment path from a to b: one straight run and one diagonal.
 * @param {number[]} a start
 * @param {number[]} b end
 * @param {boolean} diagonalFirst which leg comes first
 * @returns {number[][]} points, a to b
 * @example route45([0, 0], [4, 1], false) // [[0, 0], [3, 0], [4, 1]]
 * @example route45([0, 0], [4, 1], true) // [[0, 0], [1, 1], [4, 1]]
 * @example route45([0, 0], [3, 3], false) // [[0, 0], [3, 3]]
 */
export function route45(a, b, diagonalFirst = false) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax < EPS || ay < EPS || Math.abs(ax - ay) < EPS) return [a, b];
  const diag = Math.min(ax, ay), sx = Math.sign(dx), sy = Math.sign(dy);
  const bend = diagonalFirst
    ? [a[0] + sx * diag, a[1] + sy * diag]
    : ax > ay ? [b[0] - sx * diag, a[1]] : [a[0], b[1] - sy * diag];
  return [a, bend, b];
}

/**
 * Pure function. Merge points that sit on one straight line and drop repeats.
 * @example simplifyPath([[0, 0], [1, 0], [2, 0], [2, 2]]) // [[0, 0], [2, 0], [2, 2]]
 */
export function simplifyPath(points) {
  const out = [];
  for (const p of points) {
    if (out.length && dist(out.at(-1), p) < EPS) continue;
    while (out.length >= 2) {
      const [a, b] = out.slice(-2);
      const cross = (b[0] - a[0]) * (p[1] - b[1]) - (b[1] - a[1]) * (p[0] - b[0]);
      if (Math.abs(cross) < 1e-7) out.pop(); else break;
    }
    out.push(p);
  }
  return out;
}

/**
 * Pure function. A short unique id for parts, tracks and other objects.
 * @example newId('t').startsWith('t') // true
 */
let counter = 0;
export const newId = (prefix = "o") => `${prefix}${(Date.now() % 1e8).toString(36)}${(counter++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
