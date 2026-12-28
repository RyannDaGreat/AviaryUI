/**
 * 2D sketch geometry helpers shared by the sketch editor, the region finder and the kernel. All pure.
 * Points are {x, y} objects or [x, y] arrays as noted.
 */

const SPLINE_ALPHA = 0.5;  // centripetal Catmull-Rom: no cusps or self-loops within a segment (Yuksel et al. 2011)
const MIN_SPAN = 1e-9;  // a zero-length span would divide by zero; treat it as this tiny length

/**
 * Pure function. Cubic Bézier segments of a centripetal Catmull-Rom spline through the given points.
 * Open splines reflect their end points to make end tangents; closed ones wrap around.
 *
 * @param {{x: number, y: number}[]} points - Two or more through-points
 * @param {boolean} [closed] - Join the last point back to the first smoothly
 * @returns {{x: number, y: number}[][]} one [start, control1, control2, end] per segment
 *
 * @example splineBeziers([{x: 0, y: 0}, {x: 3, y: 0}]).length // 1
 * @example splineBeziers([{x: 0, y: 0}, {x: 3, y: 0}])[0][1] // {x: 1, y: 0}
 * @example splineBeziers([{x: 0, y: 0}, {x: 10, y: 0}, {x: 10, y: 10}], true).length // 3
 */
export function splineBeziers(points, closed = false) {
  const n = points.length;
  if (n < 2) throw new Error("A spline needs at least two points");
  const at = i => {
    if (closed) return points[((i % n) + n) % n];
    if (i < 0) return {x: 2 * points[0].x - points[1].x, y: 2 * points[0].y - points[1].y};
    if (i >= n) return {x: 2 * points[n - 1].x - points[n - 2].x, y: 2 * points[n - 1].y - points[n - 2].y};
    return points[i];
  };
  const span = (a, b) => Math.max(MIN_SPAN, Math.hypot(b.x - a.x, b.y - a.y) ** SPLINE_ALPHA);
  const segments = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const d1 = span(p0, p1), d2 = span(p1, p2), d3 = span(p2, p3);
    const c1 = {
      x: (d1 * d1 * p2.x - d2 * d2 * p0.x + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1.x) / (3 * d1 * (d1 + d2)),
      y: (d1 * d1 * p2.y - d2 * d2 * p0.y + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1.y) / (3 * d1 * (d1 + d2)),
    };
    const c2 = {
      x: (d3 * d3 * p1.x - d2 * d2 * p3.x + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2.x) / (3 * d3 * (d3 + d2)),
      y: (d3 * d3 * p1.y - d2 * d2 * p3.y + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2.y) / (3 * d3 * (d3 + d2)),
    };
    segments.push([{x: p1.x, y: p1.y}, c1, c2, {x: p2.x, y: p2.y}]);
  }
  return segments;
}

/**
 * Pure function. Point on a cubic Bézier at parameter t.
 *
 * @param {{x: number, y: number}[]} b - [start, control1, control2, end]
 * @param {number} t - 0..1
 * @returns {{x: number, y: number}}
 *
 * @example bezierPoint([{x: 0, y: 0}, {x: 1, y: 0}, {x: 2, y: 0}, {x: 3, y: 0}], 0.5) // {x: 1.5, y: 0}
 */
export function bezierPoint(b, t) {
  const u = 1 - t;
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return {x: w[0] * b[0].x + w[1] * b[1].x + w[2] * b[2].x + w[3] * b[3].x, y: w[0] * b[0].y + w[1] * b[1].y + w[2] * b[2].y + w[3] * b[3].y};
}

/**
 * Pure function. Counter-clockwise sweep in radians from angle a0 to angle a1, in (0, 2π].
 *
 * @param {number} a0
 * @param {number} a1
 * @returns {number}
 *
 * @example ccwSweep(0, Math.PI / 2) // 1.5707963267948966
 * @example ccwSweep(Math.PI / 2, 0) // 4.71238898038469
 * @example ccwSweep(1, 1) // 6.283185307179586
 */
export function ccwSweep(a0, a1) {
  const full = 2 * Math.PI;
  const sweep = ((a1 - a0) % full + full) % full;
  return sweep === 0 ? full : sweep;
}

/**
 * Pure function. Polyline points along an arc, counter-clockwise from angle a0 by sweep radians.
 *
 * @param {{x: number, y: number}} c - Centre
 * @param {number} r - Radius
 * @param {number} a0 - Start angle
 * @param {number} sweep - Counter-clockwise sweep (radians)
 * @param {number} [segments] - Number of straight pieces
 * @returns {{x: number, y: number}[]} segments + 1 points
 *
 * @example arcPoints({x: 0, y: 0}, 1, 0, Math.PI, 2)[1] // {x: ~0, y: 1}
 */
export function arcPoints(c, r, a0, sweep, segments = 48) {
  return Array.from({length: segments + 1}, (_, i) => {
    const a = a0 + (sweep * i) / segments;
    return {x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a)};
  });
}

/**
 * Pure function. Polyline of one sketch entity, for drawing and hit testing.
 *
 * @param {Object} entity - line, circle, arc or spline (see model.js)
 * @param {(id: string) => {x: number, y: number}} point - Looks up a point by id
 * @param {number} [segments] - Pieces per arc / per spline segment
 * @returns {{x: number, y: number}[]}
 *
 * @example
 *   const pts = {a: {x: 0, y: 0}, b: {x: 2, y: 0}};
 *   entityPolyline({type: "line", p1: "a", p2: "b"}, id => pts[id]) // [{x: 0, y: 0}, {x: 2, y: 0}]
 */
export function entityPolyline(entity, point, segments = 48) {
  if (entity.type === "line") return [point(entity.p1), point(entity.p2)];
  if (entity.type === "circle") return arcPoints(point(entity.c), entity.r, 0, 2 * Math.PI, segments);
  if (entity.type === "arc") {
    const c = point(entity.c), s = point(entity.s), e = point(entity.e);
    const a0 = Math.atan2(s.y - c.y, s.x - c.x), a1 = Math.atan2(e.y - c.y, e.x - c.x);
    return arcPoints(c, entity.r, a0, ccwSweep(a0, a1), segments);
  }
  if (entity.type === "spline") {
    const out = [];
    const pieces = Math.max(4, Math.round(segments / 3));
    for (const [k, b] of splineBeziers(entity.pts.map(point), entity.closed).entries()) {
      for (let i = k === 0 ? 0 : 1; i <= pieces; i++) out.push(bezierPoint(b, i / pieces));
    }
    return out;
  }
  if (entity.type === "point") return [point(entity.id)];
  throw new Error(`Unknown sketch entity type ${entity.type}`);
}

/**
 * Pure function. Distance from point p to the segment ab.
 *
 * @example segmentDistance({x: 1, y: 1}, {x: 0, y: 0}, {x: 2, y: 0}) // 1
 * @example segmentDistance({x: 3, y: 0}, {x: 0, y: 0}, {x: 2, y: 0}) // 1
 */
export function segmentDistance(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Pure function. Distance from point p to a polyline.
 *
 * @example polylineDistance({x: 1, y: 2}, [{x: 0, y: 0}, {x: 2, y: 0}, {x: 2, y: 2}]) // 1
 */
export function polylineDistance(p, polyline) {
  let best = Infinity;
  for (let i = 1; i < polyline.length; i++) best = Math.min(best, segmentDistance(p, polyline[i - 1], polyline[i]));
  return polyline.length === 1 ? Math.hypot(p.x - polyline[0].x, p.y - polyline[0].y) : best;
}

/**
 * Pure function. Maps a sketch point to 3D world coordinates on a frame.
 *
 * @param {import("../model.js").Frame} frame
 * @param {number} x
 * @param {number} y
 * @returns {number[]} [X, Y, Z]
 *
 * @example toWorld({origin: [0, 0, 5], xDir: [1, 0, 0], yDir: [0, 1, 0], normal: [0, 0, 1]}, 2, 3) // [2, 3, 5]
 */
export function toWorld(frame, x, y) {
  const {origin: o, xDir: u, yDir: v} = frame;
  return [o[0] + x * u[0] + y * v[0], o[1] + x * u[1] + y * v[1], o[2] + x * u[2] + y * v[2]];
}
