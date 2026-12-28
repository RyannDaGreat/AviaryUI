/**
 * Closed regions of a solved 2D sketch: the faces of the planar arrangement of its non-construction curves, each with
 * the loops directly inside it as holes. The CAD kernel turns each region into a face and extrudes or revolves it.
 *
 * Algorithm (all pure):
 *  1. Entities become curves (lines, CCW arcs, circles, cubic Béziers from splineBeziers).
 *  2. Every pair of curves with overlapping boxes is intersected, and every curve end is projected onto the other
 *     curve (T-junctions, overlapping lines/arcs). Curves are split at all these parameters.
 *  3. Split points closer than the join tolerance share one vertex. Zero-length pieces are dropped; pieces that
 *     coincide (overlapping geometry) are kept once.
 *  4. Half-edges leaving each vertex are sorted counter-clockwise by tangent angle, tangent ones by curvature (slots,
 *     fillets, tangent circles). Faces are traced with "next = the half-edge just clockwise of the twin at the end
 *     vertex", so every face lies on the left of its half-edges.
 *  5. Edges with the same face on both sides (dangling chains, bridges between loops) are removed and faces re-traced.
 *  6. Positive-area faces are region outers (CCW). Each connected component has one negative face (CW): its outside
 *     boundary, which becomes a hole of the smallest face of another component that contains it. A circle that touches
 *     nothing is its own component.
 *
 * Intersections supported: line, arc and circle with each other in closed form (including tangency within the join
 * tolerance); Bézier (spline) segments with anything by flattening plus Newton refinement. Known gaps: two curves
 * crossing twice within less than the Bézier flattening deviation (near-tangent Bézier crossings) may give one split
 * point; overlapping Bézier segments are not merged; lines crossing at an angle below PARALLEL_SINE are treated as
 * parallel.
 *
 * Loop shapes (coordinates are [x, y] arrays in sketch units; src is the id of the sketch entity):
 * @typedef {{type: "line", a: number[], b: number[], src: string}} LineEdge
 * @typedef {{type: "arc", c: number[], r: number, a0: number, sweep: number, src: string}} ArcEdge
 *   Starts at c + r(cos a0, sin a0); sweep in radians, positive = CCW, negative = CW; |sweep| < 2π.
 * @typedef {{type: "bezier", pts: number[][], src: string}} BezierEdge - cubic, pts [4][2], directed pts[0] -> pts[3]
 * @typedef {{type: "circle", c: number[], r: number, ccw: boolean, src: string}} CircleEdge - always alone in its loop
 * @typedef {(LineEdge|ArcEdge|BezierEdge|CircleEdge)[]} Loop - each edge's end is the next edge's start; closed
 * @typedef {{outer: Loop, holes: Loop[], area: number, sample: number[]}} Region
 *   outer CCW, holes CW; area = outer minus holes (> 0); sample = [x, y] strictly inside, well away from the edges.
 */
import {splineBeziers, ccwSweep, bezierPoint, arcPoints, polylineDistance} from "./geometry.js";

const TAU = 2 * Math.PI;
const TOL_REL = 1e-6;  // join tolerance as a fraction of the sketch box diagonal: far above double rounding (1e-16) and solver residuals (1e-10), far below anything drawn on purpose
const ANGLE_TIE = 1e-6;  // radians; half-edges leaving a vertex closer than this are tangent and ordered by curvature: curves diverging this little re-cross within ~2e-6 × radius, inside the join tolerance, so their angle order is noise
const PARALLEL_SINE = 1e-9;  // lines closer to parallel than this (sine of the angle) have an ill-conditioned crossing; their overlaps are found by endpoint projection instead
const FLATTEN_INTERSECT_REL = 1e-3;  // chord deviation (fraction of the sketch diagonal) of the polylines that locate Bézier intersections; coarse is fast, Newton refinement restores full precision
const NEWTON_STEPS = 30;  // Newton converges in a handful of steps; the cap only stops non-converging (tangent) cases
const DEFAULT_POLYLINE_REL = 1e-3;  // default loopPolyline chord deviation as a fraction of the loop size: smooth at screen scale
const SAMPLE_FLATTEN_REL = 1e-3;  // chord deviation (fraction of the region size) of the polylines used to search for a sample point
const SAMPLE_SCANLINES = 9;  // horizontal and vertical scanlines that propose sample points; odd, so the middle one goes through the centre of symmetric shapes
const SAMPLE_REFINE_STEPS = 4;  // rounds of re-centring the best sample along x then y; each round only improves its clearance
const SAMPLE_TIE_REL = 1e-9;  // clearances this close are equal; the re-centred point then wins, as it moves least when the sketch changes
const WINDING_MAX_DEPTH = 40;  // Bézier subdivision depth for winding angles: 2^-40 of a curve is far below the join tolerance; deeper only happens for a point on the curve, which would recurse forever
const AREA_TIE_REL = 1e-9;  // regions whose areas agree to this relative precision sort by sample point, so order does not depend on rounding
const GAUSS3 = [[0.5 - Math.sqrt(0.15), 5 / 18], [0.5, 8 / 18], [0.5 + Math.sqrt(0.15), 5 / 18]];  // 3-point Gauss-Legendre on [0, 1], [t, weight]: exact for the degree-5 polynomial in a cubic's area integral

// ---------------------------------------------------------------- vectors ([x, y] arrays)

/** Pure function. a - b. @example sub([3, 4], [1, 1]) // [2, 3] */
function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }

/** Pure function. a + b. @example add([3, 4], [1, 1]) // [4, 5] */
function add(a, b) { return [a[0] + b[0], a[1] + b[1]]; }

/** Pure function. v * k. @example scale([3, 4], 2) // [6, 8] */
function scale(v, k) { return [v[0] * k, v[1] * k]; }

/** Pure function. Dot product. @example dot([1, 2], [3, 4]) // 11 */
function dot(a, b) { return a[0] * b[0] + a[1] * b[1]; }

/** Pure function. 2D cross product (z of a × b), positive when b is CCW of a. @example cross([1, 0], [0, 1]) // 1 */
function cross(a, b) { return a[0] * b[1] - a[1] * b[0]; }

/** Pure function. Distance between two points. @example dist([0, 0], [3, 4]) // 5 */
function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

/** Pure function. Point a + (b - a) t. @example lerp([0, 0], [10, 20], 0.25) // [2.5, 5] */
function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }

/** Pure function. Signed angle from u to v in (-π, π]. @example angleBetween([1, 0], [0, 2]) // 1.5707963267948966 */
function angleBetween(u, v) { return Math.atan2(cross(u, v), dot(u, v)); }

/** Pure function. x modulo m into [0, m). @example mod(-1, 4) // 3 */
function mod(x, m) { return ((x % m) + m) % m; }

/** Pure function. Clamps t to the curve parameter range [0, 1]. @example clamp01(1.0000001) // 1 */
function clamp01(t) { return Math.min(1, Math.max(0, t)); }

/** Pure function. [x, y] to {x, y} (geometry.js format). @example toXY([1, 2]) // {x: 1, y: 2} */
function toXY(p) { return {x: p[0], y: p[1]}; }

// ---------------------------------------------------------------- boxes [minX, minY, maxX, maxY]

/** Pure function. Bounding box of points [N][2]. @example pointsBox([[1, 5], [3, -1]]) // [1, -1, 3, 5] */
function pointsBox(points) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
  }
  return box;
}

/** Pure function. Smallest box holding all the boxes. @example unionBox([[0, 0, 1, 1], [2, -1, 3, 0]]) // [0, -1, 3, 1] */
function unionBox(boxes) {
  return pointsBox(boxes.flatMap(b => [[b[0], b[1]], [b[2], b[3]]]));
}

/** Pure function. Box grown by m on every side. @example growBox([0, 0, 1, 1], 1) // [-1, -1, 2, 2] */
function growBox(b, m) { return [b[0] - m, b[1] - m, b[2] + m, b[3] + m]; }

/** Pure function. Diagonal length of a box. @example boxDiagonal([0, 0, 3, 4]) // 5 */
function boxDiagonal(b) { return Math.hypot(b[2] - b[0], b[3] - b[1]); }

/** Pure function. Whether the point is inside or on the box. @example boxHas([0, 0, 2, 2], [1, 3]) // false */
function boxHas(b, p) { return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]; }

// ---------------------------------------------------------------- edges (also used as undirected curves, t in [0, 1])

/**
 * Pure function. Centre, radius, start angle and signed sweep of an arc or circle edge (a circle is a full turn from 0).
 *
 * @example arcParams({type: "circle", c: [0, 0], r: 2, ccw: false}).sweep // -6.283185307179586
 * @example arcParams({type: "arc", c: [1, 1], r: 2, a0: 0, sweep: 1}).r // 2
 */
function arcParams(edge) {
  if (edge.type === "circle") return {c: edge.c, r: edge.r, a0: 0, sweep: edge.ccw ? TAU : -TAU};
  return edge;
}

/**
 * Pure function. Point on an edge at parameter t (0 = start, 1 = end).
 *
 * @param {LineEdge|ArcEdge|BezierEdge|CircleEdge} edge
 * @param {number} t
 * @returns {number[]} [x, y]
 *
 * @example edgePoint({type: "line", a: [0, 0], b: [4, 2]}, 0.5) // [2, 1]
 * @example edgePoint({type: "arc", c: [0, 0], r: 2, a0: 0, sweep: Math.PI}, 1)[0] // -2
 * @example edgePoint({type: "bezier", pts: [[0, 0], [1, 0], [2, 0], [3, 0]]}, 0.5) // [1.5, 0]
 */
function edgePoint(edge, t) {
  if (edge.type === "line") return lerp(edge.a, edge.b, t);
  if (edge.type === "bezier") {
    const p = bezierPoint(edge.pts.map(toXY), t);
    return [p.x, p.y];
  }
  if (edge.type !== "arc" && edge.type !== "circle") throw new Error(`Unknown loop edge type ${edge.type}`);
  const {c, r, a0, sweep} = arcParams(edge);
  const a = a0 + t * sweep;
  return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
}

/**
 * Pure function. Derivative dP/dt of an edge at t.
 *
 * @example edgeDerivative({type: "line", a: [0, 0], b: [4, 2]}, 0.3) // [4, 2]
 * @example edgeDerivative({type: "bezier", pts: [[0, 0], [1, 0], [2, 0], [3, 0]]}, 0.5) // [3, 0]
 */
function edgeDerivative(edge, t) {
  if (edge.type === "line") return sub(edge.b, edge.a);
  if (edge.type === "bezier") {
    const [p0, p1, p2, p3] = edge.pts, u = 1 - t;
    return add(add(scale(sub(p1, p0), 3 * u * u), scale(sub(p2, p1), 6 * u * t)), scale(sub(p3, p2), 3 * t * t));
  }
  const {r, a0, sweep} = arcParams(edge);
  const a = a0 + t * sweep;
  return [-sweep * r * Math.sin(a), sweep * r * Math.cos(a)];
}

/**
 * Pure function. Second derivative d²P/dt² of an edge at t.
 *
 * @example edgeSecondDerivative({type: "bezier", pts: [[0, 0], [0, 1], [1, 1], [1, 0]]}, 0) // [6, -6]
 * @example edgeSecondDerivative({type: "line", a: [0, 0], b: [1, 0]}, 0) // [0, 0]
 */
function edgeSecondDerivative(edge, t) {
  if (edge.type === "line") return [0, 0];
  if (edge.type === "bezier") {
    const [p0, p1, p2, p3] = edge.pts;
    const d1 = add(sub(p2, scale(p1, 2)), p0), d2 = add(sub(p3, scale(p2, 2)), p1);
    return scale(add(scale(d1, 1 - t), scale(d2, t)), 6);
  }
  const {r, a0, sweep} = arcParams(edge);
  const a = a0 + t * sweep;
  return [-sweep * sweep * r * Math.cos(a), -sweep * sweep * r * Math.sin(a)];
}

/**
 * Pure function. The same edge traversed the other way.
 *
 * @example reverseEdge({type: "line", a: [0, 0], b: [1, 0], src: "l1"}) // {type: "line", a: [1, 0], b: [0, 0], src: "l1"}
 * @example reverseEdge({type: "arc", c: [0, 0], r: 1, a0: 0, sweep: 1, src: "a1"}) // {type: "arc", c: [0, 0], r: 1, a0: 1, sweep: -1, src: "a1"}
 */
function reverseEdge(edge) {
  if (edge.type === "line") return {...edge, a: edge.b, b: edge.a};
  if (edge.type === "arc") return {...edge, a0: edge.a0 + edge.sweep, sweep: -edge.sweep};
  if (edge.type === "bezier") return {...edge, pts: [...edge.pts].reverse()};
  return {...edge, ccw: !edge.ccw};
}

/**
 * Pure function. De Casteljau split of a cubic Bézier at t.
 *
 * @param {number[][]} pts - [4][2]
 * @param {number} t
 * @returns {number[][][]} [left [4][2], right [4][2]]
 *
 * @example splitBezier([[0, 0], [1, 0], [2, 0], [3, 0]], 0.5)[1] // [[1.5, 0], [2, 0], [2.5, 0], [3, 0]]
 */
function splitBezier(pts, t) {
  const [p0, p1, p2, p3] = pts;
  const a = lerp(p0, p1, t), b = lerp(p1, p2, t), c = lerp(p2, p3, t);
  const d = lerp(a, b, t), e = lerp(b, c, t), m = lerp(d, e, t);
  return [[p0, a, d, m], [m, e, c, p3]];
}

/**
 * Pure function. The part of a cubic Bézier between parameters t0 < t1.
 *
 * @example bezierSlice([[0, 0], [1, 0], [2, 0], [3, 0]], 0.5, 1) // [[1.5, 0], [2, 0], [2.5, 0], [3, 0]]
 * @example bezierSlice([[0, 0], [1, 0], [2, 0], [3, 0]], 0, 1 / 3)[3] // [1, 0]
 */
function bezierSlice(pts, t0, t1) {
  const right = t0 > 0 ? splitBezier(pts, t0)[1] : pts;
  return t1 < 1 ? splitBezier(right, (t1 - t0) / (1 - t0))[0] : right;
}

/**
 * Pure function. The piece of a curve between parameters t0 < t1 (t1 may pass 1 on a circle, wrapping round); a
 * circle piece is an arc.
 *
 * @example sliceEdge({type: "line", a: [0, 0], b: [4, 0], src: "l"}, 0.25, 0.5) // {type: "line", a: [1, 0], b: [2, 0], src: "l"}
 * @example sliceEdge({type: "circle", c: [0, 0], r: 1, ccw: true, src: "c"}, 0.75, 1.25).sweep // 3.141592653589793
 */
function sliceEdge(edge, t0, t1) {
  if (edge.type === "line") return {type: "line", a: edgePoint(edge, t0), b: edgePoint(edge, t1), src: edge.src};
  if (edge.type === "bezier") return {type: "bezier", pts: bezierSlice(edge.pts, t0, t1), src: edge.src};
  const {c, r, a0, sweep} = arcParams(edge);
  return {type: "arc", c, r, a0: mod(a0 + t0 * sweep, TAU), sweep: (t1 - t0) * sweep, src: edge.src};
}

/**
 * Pure function. A box holding the edge (arcs use their full circle, Béziers their control points: conservative).
 *
 * @example edgeBox({type: "line", a: [3, 1], b: [0, 2]}) // [0, 1, 3, 2]
 * @example edgeBox({type: "arc", c: [1, 1], r: 2, a0: 0, sweep: 1}) // [-1, -1, 3, 3]
 */
function edgeBox(edge) {
  if (edge.type === "line") return pointsBox([edge.a, edge.b]);
  if (edge.type === "bezier") return pointsBox(edge.pts);
  const {c, r} = arcParams(edge);
  return [c[0] - r, c[1] - r, c[0] + r, c[1] + r];
}

/**
 * Pure function. Exact signed area contribution ½∮(x dy − y dx) of a directed edge (Green's theorem).
 *
 * @example edgeArea({type: "line", a: [1, 0], b: [0, 1]}) // 0.5
 * @example edgeArea({type: "circle", c: [5, 5], r: 1, ccw: true}) // 3.141592653589793
 */
function edgeArea(edge) {
  if (edge.type === "line") return cross(edge.a, edge.b) / 2;
  if (edge.type === "bezier") {
    return GAUSS3.reduce((sum, [t, w]) => sum + w * cross(edgePoint(edge, t), edgeDerivative(edge, t)) / 2, 0);
  }
  const {c, r, a0, sweep} = arcParams(edge);
  const a1 = a0 + sweep;
  return (r * r * sweep + r * (c[0] * (Math.sin(a1) - Math.sin(a0)) - c[1] * (Math.cos(a1) - Math.cos(a0)))) / 2;
}

/**
 * Pure function. Angle swept around point p while travelling along the edge (sums to 2π × winding number over a loop).
 * Exact for lines, arcs and circles; Béziers subdivide until p is outside a piece's control box.
 *
 * @example edgeWindingAngle({type: "line", a: [1, -1], b: [1, 1]}, [0, 0]) // 1.5707963267948966
 * @example edgeWindingAngle({type: "arc", c: [0, 0], r: 1, a0: 0, sweep: Math.PI}, [0, 0.5]) // 4.068887871591405
 */
function edgeWindingAngle(edge, p, depth = 0) {
  if (edge.type === "circle") return dist(p, edge.c) < edge.r ? (edge.ccw ? TAU : -TAU) : 0;
  const q0 = edgePoint(edge, 0), q1 = edgePoint(edge, 1);
  const chord = angleBetween(sub(q0, p), sub(q1, p));
  if (edge.type === "line") return chord;
  if (edge.type === "bezier") {
    if (depth >= WINDING_MAX_DEPTH || !boxHas(pointsBox(edge.pts), p)) return chord;  // p outside the hull: curve and chord sweep alike
    return splitBezier(edge.pts, 0.5).reduce((sum, pts) => sum + edgeWindingAngle({type: "bezier", pts}, p, depth + 1), 0);
  }
  const side = q => cross(sub(q1, q0), sub(q, q0));
  const inSegment = dist(p, edge.c) < edge.r && side(p) * side(edgePoint(edge, 0.5)) > 0;  // between arc and chord
  return inSegment ? chord + Math.sign(edge.sweep) * TAU : chord;
}

/**
 * Pure function. The edge's start direction angle in [-ANGLE_TIE, 2π - ANGLE_TIE) and its signed curvature there
 * (positive = turning left), used to order half-edges around a vertex.
 *
 * @example startFrame({type: "line", a: [0, 0], b: [0, 3]}) // {angle: 1.5707963267948966, curvature: 0}
 * @example startFrame({type: "arc", c: [0, 0], r: 2, a0: 0, sweep: -1}).curvature // -0.5
 */
function startFrame(edge) {
  let d, curvature = 0;
  if (edge.type === "line") d = sub(edge.b, edge.a);
  else if (edge.type === "bezier") {
    const [p0, p1, p2, p3] = edge.pts;
    d = [p1, p2, p3].map(q => sub(q, p0)).find(v => v[0] || v[1]);
    if (!d) throw new Error("Internal error: a Bézier edge with all control points equal reached the face tracer");
    const d1 = edgeDerivative(edge, 0), speed = Math.hypot(...d1);
    if (speed > 0) curvature = cross(d1, edgeSecondDerivative(edge, 0)) / speed ** 3;  // zero speed (repeated control point): leave 0
  } else {
    const {r, a0, sweep} = arcParams(edge), s = Math.sign(sweep);
    d = [-s * Math.sin(a0), s * Math.cos(a0)];
    curvature = s / r;
  }
  let angle = Math.atan2(d[1], d[0]);
  if (angle < 0) angle += TAU;
  if (angle >= TAU - ANGLE_TIE) angle -= TAU;  // so directions just below 2π tie with those just above 0
  return {angle, curvature};
}

// ---------------------------------------------------------------- public loop helpers

/**
 * Pure function. Signed area of a loop (CCW positive). Exact for lines, arcs, circles and cubic Béziers.
 *
 * @param {Loop} loop
 * @returns {number}
 *
 * @example loopArea([{type: "line", a: [0, 0], b: [2, 0]}, {type: "line", a: [2, 0], b: [2, 1]}, {type: "line", a: [2, 1], b: [0, 0]}]) // 1
 * @example loopArea([{type: "circle", c: [0, 0], r: 1, ccw: false}]) // -3.141592653589793
 */
export function loopArea(loop) {
  return loop.reduce((sum, edge) => sum + edgeArea(edge), 0);
}

/**
 * Pure function. Box holding a loop (conservative for arcs and Béziers).
 *
 * @example loopBox([{type: "circle", c: [1, 1], r: 1, ccw: true}]) // [0, 0, 2, 2]
 */
function loopBox(loop) {
  return unionBox(loop.map(edgeBox));
}

/**
 * Pure function. Winding number of a loop around point p (not on the loop).
 *
 * @example loopWinding([{type: "circle", c: [0, 0], r: 1, ccw: false}], [0.5, 0]) // -1
 * @example loopWinding([{type: "circle", c: [0, 0], r: 1, ccw: true}], [2, 0]) // 0
 */
function loopWinding(loop, p) {
  return Math.round(loop.reduce((sum, edge) => sum + edgeWindingAngle(edge, p), 0) / TAU);
}

/**
 * Pure function. Number of straight pieces for an arc so no chord strays more than tol from it.
 *
 * @example arcSegments(10, Math.PI, 0.01) // 36
 * @example arcSegments(1, 6.283185307179586, 5, true) // 3
 */
function arcSegments(r, sweep, tol, closed = false) {
  const step = 2 * Math.acos(Math.max(-1, 1 - tol / r));  // max(-1): acos domain when tol exceeds the diameter
  const minimum = closed ? 3 : 1;  // a closed polygon needs three corners to enclose any area
  return Math.max(minimum, Math.ceil(Math.abs(sweep) / step));
}

/**
 * Pure function. Number of equal-parameter pieces for a cubic Bézier so no chord strays more than tol from it
 * (deviation ≤ max|B''| / 8n², with |B''| ≤ 6 × the largest second difference of the control points).
 *
 * @example bezierSegments([[0, 0], [0, 10], [10, 10], [10, 0]], 0.01) // 33
 * @example bezierSegments([[0, 0], [1, 0], [2, 0], [3, 0]], 0.01) // 1
 */
function bezierSegments(pts, tol) {
  const [p0, p1, p2, p3] = pts;
  const m = Math.max(Math.hypot(...add(sub(p0, scale(p1, 2)), p2)), Math.hypot(...add(sub(p1, scale(p2, 2)), p3)));
  return Math.max(1, Math.ceil(Math.sqrt(0.75 * m / tol)));
}

/**
 * Pure function. Polyline points of a directed edge from its start (included) to its end (excluded).
 *
 * @example edgePolyline({type: "line", a: [0, 0], b: [5, 0]}, 0.1) // [[0, 0]]
 * @example edgePolyline({type: "arc", c: [0, 0], r: 1, a0: 0, sweep: Math.PI / 2}, 1).length // 1
 */
function edgePolyline(edge, tol) {
  if (edge.type === "line") return [edge.a];
  if (edge.type === "bezier") {
    const n = bezierSegments(edge.pts, tol);
    return Array.from({length: n}, (_, i) => edgePoint(edge, i / n));
  }
  const {c, r, a0, sweep} = arcParams(edge);
  const n = arcSegments(r, sweep, tol, edge.type === "circle");
  return arcPoints(toXY(c), r, a0, sweep, n).slice(0, -1).map(p => [p.x, p.y]);
}

/**
 * Pure function. Closed polyline of a loop with arcs and Béziers subdivided, for drawing and point-in-polygon tests.
 * The last point does not repeat the first.
 *
 * @param {Loop} loop
 * @param {number} [tolerance] - Largest distance between a chord and its curve (sketch units); default 1e-3 × loop size
 * @returns {number[][]} [N][2]
 *
 * @example loopPolyline([{type: "line", a: [0, 0], b: [1, 0]}, {type: "line", a: [1, 0], b: [0, 1]}, {type: "line", a: [0, 1], b: [0, 0]}]) // [[0, 0], [1, 0], [0, 1]]
 * @example loopPolyline([{type: "circle", c: [0, 0], r: 1, ccw: true}], 0.01).length // 23
 */
export function loopPolyline(loop, tolerance) {
  const tol = tolerance ?? DEFAULT_POLYLINE_REL * boxDiagonal(loopBox(loop));
  if (!(tol > 0)) throw new Error(`loopPolyline needs a positive tolerance, got ${tol}`);
  return loop.flatMap(edge => edgePolyline(edge, tol));
}

// ---------------------------------------------------------------- sketch entities to curves

/**
 * Pure function, given a pure pointOf. Coordinates of a point entity as [x, y]; throws naming the entity if it is missing.
 *
 * @example lookupPoint(id => ({x: 1, y: 2}), "p1", {type: "line", id: "l1"}) // [1, 2]
 */
function lookupPoint(pointOf, id, entity) {
  const p = pointOf(id);
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
    throw new Error(`Sketch ${entity.type} ${entity.id} refers to a missing point ${id}`);
  }
  return [p.x, p.y];
}

/**
 * Pure function, given a pure pointOf. Curves of one sketch entity (undirected edges; arcs CCW). Points and construction
 * geometry give none; throws on an unknown type or invalid radius.
 *
 * @example entityCurves({id: "l1", type: "line", p1: "a", p2: "b"}, id => ({a: {x: 0, y: 0}, b: {x: 2, y: 0}})[id]) // [{type: "line", a: [0, 0], b: [2, 0], src: "l1"}]
 * @example entityCurves({id: "c1", type: "circle", c: "a", r: 3, construction: true}, id => ({x: 0, y: 0})) // []
 */
function entityCurves(entity, pointOf) {
  if (entity.construction || entity.type === "point") return [];
  const src = entity.id;
  const at = id => lookupPoint(pointOf, id, entity);
  if (entity.type === "line") return [{type: "line", a: at(entity.p1), b: at(entity.p2), src}];
  if (entity.type === "circle" || entity.type === "arc") {
    if (!Number.isFinite(entity.r) || entity.r < 0) throw new Error(`Sketch ${entity.type} ${src} has invalid radius ${entity.r}`);
    if (entity.r === 0) return [];
    const c = at(entity.c);
    if (entity.type === "circle") return [{type: "circle", c, r: entity.r, ccw: true, src}];
    const s = at(entity.s), e = at(entity.e);
    const a0 = Math.atan2(s[1] - c[1], s[0] - c[0]), a1 = Math.atan2(e[1] - c[1], e[0] - c[0]);
    return [{type: "arc", c, r: entity.r, a0, sweep: ccwSweep(a0, a1), src}];
  }
  if (entity.type === "spline") {
    if (!(entity.pts?.length >= 2)) throw new Error(`Sketch spline ${src} needs at least two points`);
    const points = entity.pts.map(id => toXY(at(id)));
    return splineBeziers(points, !!entity.closed).map(b => ({type: "bezier", pts: b.map(p => [p.x, p.y]), src}));
  }
  throw new Error(`Unknown sketch entity type ${entity.type} (${src})`);
}

// ---------------------------------------------------------------- intersections

/**
 * Pure function. Parameter of angle theta on an arc or circle, or null if outside it (angTol radians of slack at the ends).
 *
 * @example circleParam({type: "arc", c: [0, 0], r: 1, a0: 0, sweep: Math.PI}, Math.PI / 2, 1e-9) // 0.5
 * @example circleParam({type: "arc", c: [0, 0], r: 1, a0: 0, sweep: Math.PI}, -Math.PI / 2, 1e-9) // null
 */
function circleParam(edge, theta, angTol) {
  const {a0, sweep} = arcParams(edge);
  const span = Math.abs(sweep);
  const offset = mod(Math.sign(sweep) * (theta - a0), TAU);
  if (offset <= span + angTol) return Math.min(offset, span) / span;
  return offset >= TAU - angTol ? 0 : null;
}

/**
 * Pure function. Crossing of two line segments as [[tA, tB]] (empty when apart or nearly parallel).
 *
 * @example lineLine({type: "line", a: [0, 0], b: [2, 0]}, {type: "line", a: [1, -1], b: [1, 3]}, 1e-9) // [[0.5, 0.25]]
 * @example lineLine({type: "line", a: [0, 0], b: [2, 0]}, {type: "line", a: [0, 1], b: [2, 1]}, 1e-9) // []
 */
function lineLine(A, B, tol) {
  const d1 = sub(A.b, A.a), d2 = sub(B.b, B.a), w = sub(B.a, A.a);
  const den = cross(d1, d2), l1 = Math.hypot(...d1), l2 = Math.hypot(...d2);
  if (l1 === 0 || l2 === 0 || Math.abs(den) <= PARALLEL_SINE * l1 * l2) return [];
  const t = cross(w, d2) / den, u = cross(w, d1) / den;
  const inside = (s, len) => s >= -tol / len && s <= 1 + tol / len;
  return inside(t, l1) && inside(u, l2) ? [[clamp01(t), clamp01(u)]] : [];
}

/**
 * Pure function. Crossings of a line segment and an arc or circle as [[tLine, tCircle]]; a line within tol of
 * tangency gives one point.
 *
 * @example lineCircle({type: "line", a: [-2, 0], b: [2, 0]}, {type: "circle", c: [0, 0], r: 1, ccw: true}, 1e-9) // [[0.25, 0.5], [0.75, 0]]
 * @example lineCircle({type: "line", a: [-2, 1], b: [2, 1]}, {type: "circle", c: [0, 0], r: 1, ccw: true}, 1e-9) // [[0.5, 0.25]]
 */
function lineCircle(L, C, tol) {
  const d = sub(L.b, L.a), len2 = dot(d, d);
  if (!len2) return [];
  const {c, r} = arcParams(C), len = Math.sqrt(len2);
  const s0 = dot(sub(c, L.a), d) / len2;
  const h = dist(add(L.a, scale(d, s0)), c);
  if (h > r + tol) return [];
  const offsets = Math.abs(h - r) <= tol ? [0] : [-1, 1].map(k => k * Math.sqrt(r * r - h * h) / len);
  const out = [];
  for (const o of offsets) {
    const s = s0 + o;
    if (s < -tol / len || s > 1 + tol / len) continue;
    const p = add(L.a, scale(d, s));
    const u = circleParam(C, Math.atan2(p[1] - c[1], p[0] - c[0]), tol / r);
    if (u !== null) out.push([clamp01(s), u]);
  }
  return out;
}

/**
 * Pure function. Crossings of two arcs/circles as [[tA, tB]]; within tol of tangency gives one point; the same circle
 * gives none (overlaps are found by endpoint projection).
 *
 * @example circleCircle({type: "circle", c: [0, 0], r: 1, ccw: true}, {type: "circle", c: [2, 0], r: 1, ccw: true}, 1e-9) // [[0, 0.5]]
 * @example circleCircle({type: "circle", c: [0, 0], r: 1, ccw: true}, {type: "circle", c: [0, 0], r: 1, ccw: true}, 1e-9) // []
 */
function circleCircle(A, B, tol) {
  const {c: c1, r: r1} = arcParams(A), {c: c2, r: r2} = arcParams(B);
  const d = dist(c1, c2);
  if (d <= tol && Math.abs(r1 - r2) <= tol) return [];
  if (d > r1 + r2 + tol || d < Math.abs(r1 - r2) - tol) return [];
  const u = scale(sub(c2, c1), 1 / d);
  let points;
  if (Math.abs(d - (r1 + r2)) <= tol) points = [add(c1, scale(u, r1))];
  else if (Math.abs(d - Math.abs(r1 - r2)) <= tol) points = [add(c1, scale(u, r1 >= r2 ? r1 : -r1))];
  else {
    const a = (d * d + r1 * r1 - r2 * r2) / (2 * d);
    const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));  // max(0): rounding just past tangency
    const m = add(c1, scale(u, a)), n = [-u[1] * h, u[0] * h];
    points = [add(m, n), sub(m, n)];
  }
  const out = [];
  for (const p of points) {
    const tA = circleParam(A, Math.atan2(p[1] - c1[1], p[0] - c1[0]), tol / r1);
    const tB = circleParam(B, Math.atan2(p[1] - c2[1], p[0] - c2[0]), tol / r2);
    if (tA !== null && tB !== null) out.push([tA, tB]);
  }
  return out;
}

/**
 * Pure function. Crossings of two lines/arcs/circles (no Béziers) as [[tA, tB]].
 *
 * @example primitiveIntersections({type: "circle", c: [0, 0], r: 1, ccw: true}, {type: "line", a: [0, -2], b: [0, 2]}, 1e-9) // [[0.75, 0.25], [0.25, 0.75]]
 */
function primitiveIntersections(A, B, tol) {
  if (A.type === "line" && B.type === "line") return lineLine(A, B, tol);
  if (A.type === "line") return lineCircle(A, B, tol);
  if (B.type === "line") return lineCircle(B, A, tol).map(([u, t]) => [t, u]);
  return circleCircle(A, B, tol);
}

/**
 * Pure function. A curve as straight pieces [{edge: line, t0, t1}] (Béziers, chord deviation ≤ ftol) or itself.
 *
 * @example flattenPieces({type: "bezier", pts: [[0, 0], [1, 0], [2, 0], [3, 0]]}, 0.1) // [{edge: {type: "line", a: [0, 0], b: [3, 0]}, t0: 0, t1: 1}]
 */
function flattenPieces(edge, ftol) {
  if (edge.type !== "bezier") return [{edge, t0: 0, t1: 1}];
  const n = bezierSegments(edge.pts, ftol);
  return Array.from({length: n}, (_, i) => ({
    edge: {type: "line", a: edgePoint(edge, i / n), b: edgePoint(edge, (i + 1) / n)}, t0: i / n, t1: (i + 1) / n,
  }));
}

/**
 * Pure function. Keeps a curve parameter in range: wraps round on a circle, clamps elsewhere.
 *
 * @example clampParam({type: "circle"}, 1.25) // 0.25
 * @example clampParam({type: "line"}, 1.25) // 1
 */
function clampParam(edge, t) {
  return edge.type === "circle" ? mod(t, 1) : clamp01(t);
}

/**
 * Pure function. Newton refinement of a crossing of two curves from a guess; returns [tA, tB, gap between the points].
 *
 * @example refineIntersection({type: "line", a: [0, 0], b: [4, 0]}, {type: "bezier", pts: [[1, -1], [1, 0], [1, 1], [1, 2]]}, 0.2, 0.5) // [0.25, 0.3333333333333333, 0]
 */
function refineIntersection(A, B, t, u) {
  for (let k = 0; k < NEWTON_STEPS; k++) {
    const f = sub(edgePoint(A, t), edgePoint(B, u));
    if (!f[0] && !f[1]) break;
    const da = edgeDerivative(A, t), db = edgeDerivative(B, u);
    const det = -cross(da, db);
    if (!det) break;  // tangent: keep the current guess
    t = clampParam(A, t + cross(f, db) / det);
    u = clampParam(B, u - cross(da, f) / det);
  }
  return [t, u, dist(edgePoint(A, t), edgePoint(B, u))];
}

/**
 * Pure function. All crossings of two curves as [[tA, tB]]: closed form for lines/arcs/circles; with a Bézier,
 * crossings of flattened pieces (deviation ftol) refined by Newton and kept when they meet within tol.
 *
 * @example intersectCurves({type: "line", a: [0, 0], b: [4, 0]}, {type: "bezier", pts: [[1, -1], [1, 0], [1, 1], [1, 2]]}, 1e-9, 0.01) // [[0.25, 0.3333333333333333]]
 */
function intersectCurves(A, B, tol, ftol) {
  if (A.type !== "bezier" && B.type !== "bezier") return primitiveIntersections(A, B, tol);
  const out = [];
  const piecesB = flattenPieces(B, ftol).map(p => ({...p, box: growBox(edgeBox(p.edge), ftol)}));
  for (const pa of flattenPieces(A, ftol)) {
    const boxA = growBox(edgeBox(pa.edge), ftol);
    for (const pb of piecesB) {
      if (boxA[0] > pb.box[2] || pb.box[0] > boxA[2] || boxA[1] > pb.box[3] || pb.box[1] > boxA[3]) continue;
      for (const [s, w] of primitiveIntersections(pa.edge, pb.edge, ftol)) {
        const [t, u, gap] = refineIntersection(A, B, pa.t0 + s * (pa.t1 - pa.t0), pb.t0 + w * (pb.t1 - pb.t0));
        if (gap <= tol) out.push([t, u]);
      }
    }
  }
  return out;
}

/**
 * Pure function. Parameter of the point of a curve nearest p, or null if that point is farther than tol.
 *
 * @example projectOnCurve({type: "line", a: [0, 0], b: [4, 0]}, [1, 0], 1e-9, 0.01) // 0.25
 * @example projectOnCurve({type: "circle", c: [0, 0], r: 1, ccw: true}, [0, -1], 1e-9, 0.01) // 0.75
 * @example projectOnCurve({type: "line", a: [0, 0], b: [4, 0]}, [1, 1], 1e-9, 0.01) // null
 */
function projectOnCurve(edge, p, tol, ftol) {
  let t;
  if (edge.type === "line") {
    const d = sub(edge.b, edge.a), len2 = dot(d, d);
    t = len2 ? clamp01(dot(sub(p, edge.a), d) / len2) : 0;
  } else if (edge.type === "bezier") {
    t = bezierNearest(edge, p, ftol);
  } else {
    const {c, r} = arcParams(edge);
    t = circleParam(edge, Math.atan2(p[1] - c[1], p[0] - c[0]), tol / r);
    if (t === null) return null;
  }
  return dist(edgePoint(edge, t), p) <= tol ? t : null;
}

/**
 * Pure function. Parameter of the point of a Bézier nearest p: best flattened piece, then Newton on (B − p)·B' = 0.
 *
 * @example bezierNearest({type: "bezier", pts: [[0, 0], [1, 0], [2, 0], [3, 0]]}, [1.5, 1], 0.01) // 0.5
 */
function bezierNearest(edge, p, ftol) {
  let t = 0, best = Infinity;
  for (const piece of flattenPieces(edge, ftol)) {
    const s = projectOnCurve(piece.edge, p, Infinity, ftol);
    const d = dist(edgePoint(piece.edge, s), p);
    if (d < best) [best, t] = [d, piece.t0 + s * (piece.t1 - piece.t0)];
  }
  for (let k = 0; k < NEWTON_STEPS; k++) {
    const off = sub(edgePoint(edge, t), p), d1 = edgeDerivative(edge, t);
    const slope = dot(d1, d1) + dot(off, edgeSecondDerivative(edge, t));
    if (slope <= 0) break;  // not a minimum here: keep the piece estimate
    const next = clamp01(t - dot(off, d1) / slope);
    if (next === t) break;
    t = next;
  }
  return t;
}

/**
 * Pure function. For each curve, the parameters where it must be split: crossings with other curves and points where
 * another curve's end touches it. Pairs are found by sweeping boxes along x.
 *
 * @param {Object[]} curves - undirected edges
 * @returns {number[][]} params per curve (unsorted, may repeat)
 *
 * @example splitParams([{type: "line", a: [0, 0], b: [2, 0]}, {type: "line", a: [1, 0], b: [1, 1]}], 1e-9, 1e-3) // [[0.5, 0.5], [0]]
 */
function splitParams(curves, tol, ftol) {
  const params = curves.map(() => []);
  const boxes = curves.map(c => growBox(edgeBox(c), tol));
  const order = curves.map((_, i) => i).sort((i, j) => boxes[i][0] - boxes[j][0]);
  const ends = c => c.type === "circle" ? [] : [edgePoint(c, 0), edgePoint(c, 1)];
  for (let k = 0; k < order.length; k++) {
    const i = order[k], A = curves[i];
    for (let m = k + 1; m < order.length && boxes[order[m]][0] <= boxes[i][2]; m++) {
      const j = order[m], B = curves[j];
      if (boxes[i][1] > boxes[j][3] || boxes[j][1] > boxes[i][3]) continue;
      for (const [t, u] of intersectCurves(A, B, tol, ftol)) { params[i].push(t); params[j].push(u); }
      for (const p of ends(A)) { const u = projectOnCurve(B, p, tol, ftol); if (u !== null) params[j].push(u); }
      for (const p of ends(B)) { const t = projectOnCurve(A, p, tol, ftol); if (t !== null) params[i].push(t); }
    }
  }
  return params;
}

// ---------------------------------------------------------------- planar graph

/**
 * Pure function. Splits a curve's parameter list into piece intervals [[t0, t1], ...], merging split points closer
 * than tol. Open curves run 0..1; a circle wraps (its last interval ends past 1) and returns null when unsplit.
 *
 * @example pieceIntervals({type: "line", a: [0, 0], b: [4, 0]}, [0.5, 0.25, 0.5, 1], 1e-6) // [[0, 0.25], [0.25, 0.5], [0.5, 1]]
 * @example pieceIntervals({type: "circle", c: [0, 0], r: 1, ccw: true}, [0.5], 1e-6) // [[0.5, 1.5]]
 * @example pieceIntervals({type: "circle", c: [0, 0], r: 1, ccw: true}, [], 1e-6) // null
 */
function pieceIntervals(curve, params, tol) {
  const closed = curve.type === "circle";
  const sorted = params.map(t => closed ? mod(t, 1) : t).filter(t => closed || (t > 0 && t < 1)).sort((a, b) => a - b);
  const keep = closed ? [] : [0];
  for (const t of sorted) if (!keep.length || dist(edgePoint(curve, t), edgePoint(curve, keep.at(-1))) > tol) keep.push(t);
  if (closed) {
    if (keep.length > 1 && dist(edgePoint(curve, keep.at(-1)), edgePoint(curve, keep[0])) <= tol) keep.pop();
    if (!keep.length) return null;
    return keep.map((t, i) => [t, i + 1 < keep.length ? keep[i + 1] : keep[0] + 1]);
  }
  if (keep.length > 1 && dist(edgePoint(curve, 1), edgePoint(curve, keep.at(-1))) <= tol) keep.pop();
  keep.push(1);
  return keep.slice(1).map((t, i) => [keep[i], t]);
}

/**
 * Pure function. A new empty index of vertices that merges points closer than tol (hash grid of tol-sized cells).
 * Its `add(p)` mutates only this index and returns the vertex id; `points` holds the vertex coordinates.
 *
 * @example
 *   const index = vertexIndex(0.1);
 *   [index.add([0, 0]), index.add([0.05, 0]), index.add([1, 0])] // [0, 0, 1]
 */
function vertexIndex(tol) {
  const points = [], cells = new Map();
  const cellKey = (i, j) => i + "," + j;
  const add = p => {
    const ci = Math.floor(p[0] / tol), cj = Math.floor(p[1] / tol);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      for (const id of cells.get(cellKey(ci + di, cj + dj)) ?? []) if (dist(points[id], p) <= tol) return id;
    }
    const key = cellKey(ci, cj);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(points.length);
    points.push(p);
    return points.length - 1;
  };
  return {add, points};
}

/**
 * Pure function. The planar graph of the curves: pieces between split points as edges {edge, u, v} (u, v vertex ids;
 * line and Bézier ends snapped onto the vertices), zero-length pieces dropped, coinciding pieces kept once; plus the
 * circles that cross nothing (deduplicated).
 *
 * @returns {{edges: {edge: Object, u: number, v: number}[], circles: Object[], vertexCount: number}}
 *
 * @example planarGraph([{type: "line", a: [0, 0], b: [2, 0], src: "a"}, {type: "line", a: [1, -1], b: [1, 1], src: "b"}], 1e-9, 1e-3).edges.length // 4
 */
function planarGraph(curves, tol, ftol) {
  const params = splitParams(curves, tol, ftol);
  const index = vertexIndex(tol);
  const edges = [], circles = [];
  const addPiece = (curve, t0, t1, u, v) => {
    const edge = sliceEdge(curve, t0, t1);
    if (edge.type === "line") [edge.a, edge.b] = [[...index.points[u]], [...index.points[v]]];
    if (edge.type === "bezier") edge.pts = [[...index.points[u]], edge.pts[1], edge.pts[2], [...index.points[v]]];
    edges.push({edge, u, v});
  };
  curves.forEach((curve, i) => {
    const intervals = pieceIntervals(curve, params[i], tol);
    if (!intervals) {
      if (curve.r > tol && !circles.some(c => dist(c.c, curve.c) <= tol && Math.abs(c.r - curve.r) <= tol)) circles.push(curve);
      return;
    }
    for (const [t0, t1] of intervals) {
      const u = index.add(edgePoint(curve, t0)), v = index.add(edgePoint(curve, t1));
      if (u !== v) { addPiece(curve, t0, t1, u, v); continue; }
      const tm = (t0 + t1) / 2, m = edgePoint(curve, tm);
      if (dist(m, index.points[u]) <= tol) continue;  // zero length
      const w = index.add(m);  // a piece that returns to its start: split it so no edge is a loop
      addPiece(curve, t0, tm, u, w);
      addPiece(curve, tm, t1, w, v);
    }
  });
  return {edges: dedupeEdges(edges, tol), circles, vertexCount: index.points.length};
}

/**
 * Pure function. Drops edges that join the same two vertices along the same path (midpoints within tol) as an
 * earlier edge: overlapping lines or arcs drawn twice.
 *
 * @example dedupeEdges([{edge: {type: "line", a: [0, 0], b: [1, 0]}, u: 0, v: 1}, {edge: {type: "line", a: [1, 0], b: [0, 0]}, u: 1, v: 0}], 1e-9).length // 1
 */
function dedupeEdges(edges, tol) {
  const seen = new Map();
  return edges.filter(({edge, u, v}) => {
    const key = Math.min(u, v) + "," + Math.max(u, v), mid = edgePoint(edge, 0.5);
    const mids = seen.get(key) ?? [];
    if (mids.some(m => dist(m, mid) <= tol)) return false;
    seen.set(key, [...mids, mid]);
    return true;
  });
}

/**
 * Pure function. Sorts the half-edge ids leaving one vertex counter-clockwise by start angle; half-edges within
 * ANGLE_TIE of each other (tangent) are ordered by curvature (more left-turning = further counter-clockwise).
 *
 * @param {number[]} ids - half-edge ids
 * @param {{angle: number, curvature: number}[]} frames - per half-edge id
 * @returns {number[]} sorted copy
 *
 * @example sortAroundVertex([0, 1, 2], [{angle: 1, curvature: 0}, {angle: 0, curvature: 0.5}, {angle: 0, curvature: 0}]) // [2, 1, 0]
 */
function sortAroundVertex(ids, frames) {
  const sorted = [...ids].sort((a, b) => frames[a].angle - frames[b].angle || a - b);
  const byCurvature = (a, b) => frames[a].curvature - frames[b].curvature || frames[a].angle - frames[b].angle || a - b;
  for (let i = 0; i < sorted.length;) {
    let j = i + 1;
    while (j < sorted.length && frames[sorted[j]].angle - frames[sorted[j - 1]].angle < ANGLE_TIE) j++;
    if (j - i > 1) sorted.splice(i, j - i, ...sorted.slice(i, j).sort(byCurvature));
    i = j;
  }
  return sorted;
}

/**
 * Pure function. Traces the faces of a planar graph. Half-edge 2e runs edge e from u to v, 2e+1 back. Each face keeps
 * its left side: next(h) = the half-edge just clockwise of twin(h) around h's end vertex.
 *
 * @param {boolean[]} alive - which edges take part
 * @returns {{faceOf: Int32Array, cycles: number[][]}} face id per half-edge (-1 if dead) and each face's half-edges
 *
 * @example
 *   // a triangle: one CCW face (0, 2, 4) and one CW face (1, 5, 3)
 *   traceFaces([0, 1, 1, 2, 2, 0], [{angle: 0, curvature: 0}, {angle: 3.14, curvature: 0}, {angle: 2.36, curvature: 0}, {angle: 5.5, curvature: 0}, {angle: 4.71, curvature: 0}, {angle: 1.57, curvature: 0}], [true, true, true], 3).cycles // [[0, 2, 4], [1, 5, 3]]
 */
function traceFaces(origin, frames, alive, vertexCount) {
  const around = Array.from({length: vertexCount}, () => []);
  alive.forEach((on, e) => { if (on) around[origin[2 * e]].push(2 * e), around[origin[2 * e + 1]].push(2 * e + 1); });
  const position = new Int32Array(origin.length);
  for (let v = 0; v < vertexCount; v++) {
    around[v] = sortAroundVertex(around[v], frames);
    around[v].forEach((h, i) => { position[h] = i; });
  }
  const next = h => {
    const list = around[origin[h ^ 1]];
    return list[(position[h ^ 1] - 1 + list.length) % list.length];
  };
  const faceOf = new Int32Array(origin.length).fill(-1), cycles = [];
  alive.forEach((on, e) => {
    for (const start of on ? [2 * e, 2 * e + 1] : []) {
      if (faceOf[start] >= 0) continue;
      const cycle = [];
      for (let h = start; faceOf[h] < 0; h = next(h)) { faceOf[h] = cycles.length; cycle.push(h); }
      cycles.push(cycle);
    }
  });
  return {faceOf, cycles};
}

/**
 * Pure function. Faces of the graph after removing, repeatedly, every edge with the same face on both sides
 * (dangling chains and bridges between loops). Each face: {loop, area, component} where component is a vertex id
 * shared by all faces of one connected component.
 *
 * @example
 *   // a square with a dangling tail: the tail is dropped, leaving the square's inside (area 1) and outside (-1)
 *   const sq = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
 *   const edges = sq.slice(1).map((b, i) => ({edge: {type: "line", a: sq[i], b}, u: i, v: (i + 1) % 4}));
 *   edges.push({edge: {type: "line", a: [1, 1], b: [2, 2]}, u: 2, v: 4});
 *   graphFaces(edges, 5).map(f => f.area) // [1, -1]
 */
function graphFaces(edges, vertexCount) {
  const directed = edges.flatMap(({edge}) => [edge, reverseEdge(edge)]);
  const origin = edges.flatMap(({u, v}) => [u, v]);
  const frames = directed.map(startFrame);
  const alive = edges.map(() => true);
  let traced = traceFaces(origin, frames, alive, vertexCount);
  for (;;) {
    const bridges = edges.map((_, e) => e).filter(e => alive[e] && traced.faceOf[2 * e] === traced.faceOf[2 * e + 1]);
    if (!bridges.length) break;
    for (const e of bridges) alive[e] = false;
    traced = traceFaces(origin, frames, alive, vertexCount);
  }
  const root = componentRoots(edges, alive, vertexCount);
  return traced.cycles.map(cycle => {
    const loop = cycle.map(h => directed[h]);
    return {loop, area: loopArea(loop), component: root[origin[cycle[0]]]};
  });
}

/**
 * Pure function. Connected-component representative per vertex (union-find over the alive edges).
 *
 * @example componentRoots([{u: 0, v: 1}, {u: 2, v: 3}, {u: 1, v: 2}], [true, true, false], 4) // [1, 1, 3, 3]
 */
function componentRoots(edges, alive, vertexCount) {
  const parent = Array.from({length: vertexCount}, (_, i) => i);
  const find = v => { while (parent[v] !== v) v = parent[v] = parent[parent[v]]; return v; };
  edges.forEach(({u, v}, e) => { if (alive[e]) parent[find(u)] = find(v); });
  return parent.map((_, v) => find(v));
}

// ---------------------------------------------------------------- regions

/**
 * Pure function. Whether a point is inside a region: inside its outer loop and outside all its holes.
 *
 * @example regionHas({outer: [{type: "circle", c: [0, 0], r: 2, ccw: true}], holes: [[{type: "circle", c: [0, 0], r: 1, ccw: false}]]}, [1.5, 0]) // true
 * @example regionHas({outer: [{type: "circle", c: [0, 0], r: 2, ccw: true}], holes: [[{type: "circle", c: [0, 0], r: 1, ccw: false}]]}, [0.5, 0]) // false
 */
function regionHas(region, p) {
  return boxHas(loopBox(region.outer), p) && loopWinding(region.outer, p) !== 0
    && region.holes.every(hole => !boxHas(loopBox(hole), p) || loopWinding(hole, p) === 0);
}

/**
 * Pure function. Inside intervals [[lo, hi], ...] of closed polylines along an axis-parallel line (even-odd rule;
 * half-open crossing test so a line through a corner counts it once).
 *
 * @param {number[][][]} polys - closed polylines [P][N][2] (last point not repeated)
 * @param {number} fixed - 1: the line y = value (intervals in x); 0: the line x = value (intervals in y)
 * @param {number} value
 *
 * @example scanIntervals([[[0, 0], [4, 0], [4, 2], [0, 2]], [[1, 0.5], [1, 1.5], [2, 1.5], [2, 0.5]]], 1, 1) // [[0, 1], [2, 4]]
 */
function scanIntervals(polys, fixed, value) {
  const other = 1 - fixed, hits = [];
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      if ((p[fixed] > value) === (q[fixed] > value)) continue;
      hits.push(p[other] + (q[other] - p[other]) * (value - p[fixed]) / (q[fixed] - p[fixed]));
    }
  }
  hits.sort((a, b) => a - b);
  return Array.from({length: Math.floor(hits.length / 2)}, (_, i) => [hits[2 * i], hits[2 * i + 1]]);
}

/**
 * Pure function. A point strictly inside a region, far from its edges: midpoints of the inside intervals of
 * SAMPLE_SCANLINES horizontal and vertical scanlines, the one with most clearance re-centred along x and y, checked
 * exactly against the curves. Throws if none is inside (cannot happen for a region of positive area).
 *
 * @param {Loop[]} loops - [outer, ...holes]
 * @returns {number[]} [x, y]
 *
 * @example interiorSample([[{type: "line", a: [0, 0], b: [4, 0]}, {type: "line", a: [4, 0], b: [4, 2]}, {type: "line", a: [4, 2], b: [0, 2]}, {type: "line", a: [0, 2], b: [0, 0]}]]) // [2, 1]
 */
function interiorSample(loops) {
  const size = boxDiagonal(loopBox(loops[0]));
  const polys = loops.map(loop => loopPolyline(loop, SAMPLE_FLATTEN_REL * size));
  const closedXY = polys.map(poly => [...poly, poly[0]].map(toXY));
  const clearance = p => Math.min(...closedXY.map(poly => polylineDistance(toXY(p), poly)));
  const along = (fixed, value) => scanIntervals(polys, fixed, value).map(([lo, hi]) => {
    const m = (lo + hi) / 2;
    return fixed === 1 ? [m, value] : [value, m];
  });
  const box = pointsBox(polys[0]);
  const candidates = [];
  for (let i = 0; i < SAMPLE_SCANLINES; i++) {
    const f = (i + 0.5) / SAMPLE_SCANLINES;
    candidates.push(...along(1, box[1] + f * (box[3] - box[1])), ...along(0, box[0] + f * (box[2] - box[0])));
  }
  const scored = candidates.map(p => ({p, d: clearance(p)}));
  let best = scored.reduce((a, b) => (b.d > a.d ? b : a), {p: null, d: -Infinity});
  for (let k = 0; k < SAMPLE_REFINE_STEPS && best.p; k++) {
    for (const fixed of [1, 0]) {
      const [lo, hi] = scanIntervals(polys, fixed, best.p[fixed]).find(([a, b]) => a <= best.p[1 - fixed] && best.p[1 - fixed] <= b) ?? [];
      if (lo === undefined) continue;
      const p = [...best.p];
      p[1 - fixed] = (lo + hi) / 2;
      const d = clearance(p);
      if (d >= best.d * (1 - SAMPLE_TIE_REL)) best = {p, d};
      scored.push({p, d});
    }
  }
  const region = {outer: loops[0], holes: loops.slice(1)};
  const inside = [best, ...scored.sort((a, b) => b.d - a.d)].find(({p, d}) => d > 0 && regionHas(region, p));
  if (!inside) throw new Error(`No interior point found for a sketch region of area ${loopArea(loops[0])}`);
  return inside.p;
}

/**
 * Pure function. Orders regions by area (largest first), then by sample x, then y.
 *
 * @example compareRegions({area: 1, sample: [0, 0]}, {area: 2, sample: [5, 5]}) > 0 // true
 */
function compareRegions(a, b) {
  const tie = AREA_TIE_REL * Math.max(Math.abs(a.area), Math.abs(b.area));
  if (Math.abs(a.area - b.area) > tie) return b.area - a.area;
  return a.sample[0] - b.sample[0] || a.sample[1] - b.sample[1];
}

/**
 * Pure function. Turns the faces of all components into regions: positive faces are outers; each negative face (a
 * component's outside boundary) becomes a hole of the smallest positive face of another component containing it.
 *
 * @param {{loop: Loop, area: number, component: any}[]} faces
 * @param {number} minArea - faces smaller than this are rounding noise
 * @returns {Region[]}
 *
 * @example
 *   const circle = (r, ccw, component) => ({loop: [{type: "circle", c: [0, 0], r, ccw}], area: (ccw ? 1 : -1) * Math.PI * r * r, component});
 *   assembleRegions([circle(2, true, "a"), circle(2, false, "a"), circle(1, true, "b"), circle(1, false, "b")], 1e-12).map(r => r.holes.length) // [1, 0]
 */
function assembleRegions(faces, minArea) {
  const outers = faces.filter(f => f.area > minArea).map(f => ({...f, box: loopBox(f.loop), holes: []}));
  for (const boundary of faces.filter(f => f.area < -minArea)) {
    const q = edgePoint(boundary.loop[0], 0.5);
    let home = null;
    for (const f of outers) {
      if (f.component === boundary.component || !boxHas(f.box, q) || (home && f.area >= home.area)) continue;
      if (loopWinding(f.loop, q) !== 0) home = f;
    }
    if (home) home.holes.push(boundary);
  }
  return outers.map(f => {
    const holes = f.holes.map(h => h.loop);
    return {outer: f.loop, holes, area: f.area + f.holes.reduce((s, h) => s + h.area, 0), sample: interiorSample([f.loop, ...holes])};
  }).sort(compareRegions);
}

/**
 * Pure function, given a pure pointOf. The closed regions of a solved sketch: every face of the planar arrangement of its
 * non-construction lines, arcs, circles and splines, with the loops directly inside it as holes. Crossing curves are
 * split; dangling edges and isolated points are ignored.
 *
 * @param {Object[]} entities - solved sketch entities (model.js)
 * @param {(id: string) => {x: number, y: number}} pointOf - looks up a point entity by id (and the built-in "O")
 * @param {{tolerance?: number}} [options] - tolerance: join distance as a fraction of the sketch box diagonal (default 1e-6)
 * @returns {Region[]} sorted by area (largest first), then sample point
 *
 * @example
 *   const pts = {a: {x: 0, y: 0}, b: {x: 4, y: 0}, c: {x: 4, y: 2}, d: {x: 0, y: 2}};
 *   const lines = [["a", "b"], ["b", "c"], ["c", "d"], ["d", "a"]].map(([p1, p2], i) => ({id: "l" + i, type: "line", p1, p2}));
 *   findRegions(lines, id => pts[id]).map(r => [r.area, r.sample]) // [[8, [2, 1]]]
 */
export function findRegions(entities, pointOf, options = {}) {
  const curves = entities.flatMap(entity => entityCurves(entity, pointOf));
  if (!curves.length) return [];
  const size = boxDiagonal(unionBox(curves.map(edgeBox)));
  if (!(size > 0)) return [];
  const tol = (options.tolerance ?? TOL_REL) * size;
  const {edges, circles, vertexCount} = planarGraph(curves, tol, FLATTEN_INTERSECT_REL * size);
  const faces = graphFaces(edges, vertexCount);
  circles.forEach((circle, i) => {
    const area = Math.PI * circle.r * circle.r, component = "circle" + i;
    faces.push({loop: [{...circle, ccw: true}], area, component}, {loop: [{...circle, ccw: false}], area: -area, component});
  });
  return assembleRegions(faces, tol * tol);  // a face smaller than one tolerance square is rounding noise
}

/**
 * Pure function. Index of the smallest-area region containing the point (inside its outer loop, outside its holes), or -1.
 *
 * @param {Region[]} regions
 * @param {number[]} point - [x, y]
 * @returns {number}
 *
 * @example
 *   const disc = r => ({outer: [{type: "circle", c: [0, 0], r, ccw: true}], holes: [], area: Math.PI * r * r});
 *   regionAt([disc(2), disc(1)], [0.5, 0]) // 1
 * @example regionAt([], [0, 0]) // -1
 */
export function regionAt(regions, [x, y]) {
  let best = -1;
  regions.forEach((region, i) => {
    if ((best < 0 || region.area < regions[best].area) && regionHas(region, [x, y])) best = i;
  });
  return best;
}
