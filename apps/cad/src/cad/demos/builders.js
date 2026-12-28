/**
 * Builders for the demo documents (demos/*.js). They produce plain JSON of the document format (model.js): a sketch
 * builder that allocates ids deterministically and stores the solved coordinates (computed analytically from the
 * default parameter values, so the first rebuild starts at the solution), constraint constructors, higher level
 * sketch fragments (rectangle, circle, slot, rounded rectangle, ordinate polygon, tangent-arc paths), feature
 * factories and a history builder. Nothing here touches the kernel or the solver.
 */
import {evalExpr, evaluateParams} from "../params.js";
import {emptyDoc} from "../model.js";

const COORD_DECIMALS = 6;  // stored coordinates: 1e-6 mm is far below the kernel's join tolerance (1e-6 x sketch diagonal)
const DEG = Math.PI / 180;
const HALF_TURN = Math.PI;

// ---------------------------------------------------------------------------------------------------------------
// Numbers and expressions

/**
 * Pure function. A number rounded to the stored coordinate precision.
 *
 * @param {number} x
 * @returns {number}
 *
 * @example round6(1 / 3) // 0.333333
 * @example round6(-0.0000004) // 0
 */
export function round6(x) {
  const out = Number(x.toFixed(COORD_DECIMALS));
  return out === 0 ? 0 : out;
}

/**
 * Pure function. Expression text for half of an expression.
 *
 * @param {string|number} expr
 * @returns {string}
 *
 * @example half("width") // "(width)/2"
 * @example half(10) // "(10)/2"
 */
export const half = expr => `(${expr})/2`;

/**
 * Pure function. Expression text for the negative of an expression.
 *
 * @param {string|number} expr
 * @returns {string}
 *
 * @example neg("width") // "-(width)"
 */
export const neg = expr => `-(${expr})`;

/**
 * Pure function. Expression text for the sum of expressions.
 *
 * @param {...(string|number)} exprs
 * @returns {string}
 *
 * @example sum("a", 2, "b") // "(a)+(2)+(b)"
 */
export const sum = (...exprs) => exprs.map(expr => `(${expr})`).join("+");

/**
 * Pure function. Document parameters from [name, expr] pairs, in order.
 *
 * @param {[string, string|number][]} pairs
 * @returns {{name: string, expr: string}[]}
 *
 * @example makeParams([["w", 10], ["h", "w * 2"]]) // [{name: "w", expr: "10"}, {name: "h", expr: "w * 2"}]
 */
export const makeParams = pairs => pairs.map(([name, expr]) => ({name, expr: String(expr)}));

// ---------------------------------------------------------------------------------------------------------------
// Constraint constructors (pure; the sketch builder assigns ids)

/**
 * Pure function. Whether an Expr is the literal zero (the number 0 or the text "0").
 *
 * @param {string|number} expr
 * @returns {boolean}
 *
 * @example isLiteralZero(0) // true
 * @example isLiteralZero("0") // true
 * @example isLiteralZero("x - x") // false
 */
const isLiteralZero = expr => expr === 0 || expr === "0";

/**
 * Pure function. Constraint constructors. Every value is an Expr; points and curves are entity ids ("O", "X", "Y" are
 * the built-ins). `ref(c)` turns a dimension into a reference (non-driving) dimension.
 *
 * @example C.length("l1", "width") // {type: "length", l: "l1", value: "width"}
 * @example C.ordinates("p1", 3, "h") // [{type: "distanceX", a: "O", b: "p1", value: 3}, {type: "distanceY", a: "O", b: "p1", value: "h"}]
 * @example C.ordinates("p1", 0, "h") // [{type: "pointOnLine", p: "p1", l: "Y"}, {type: "distanceY", a: "O", b: "p1", value: "h"}]
 * @example C.ordinates("p1", 0, 0) // [{type: "coincident", a: "p1", b: "O"}]
 */
export const C = {
  coincident: (a, b) => ({type: "coincident", a, b}),
  pointOnLine: (p, l) => ({type: "pointOnLine", p, l}),
  pointOnCircle: (p, c) => ({type: "pointOnCircle", p, c}),
  midpoint: (p, l) => ({type: "midpoint", p, l}),
  horizontal: l => ({type: "horizontal", l}),
  vertical: l => ({type: "vertical", l}),
  horizontalPts: (a, b) => ({type: "horizontal", a, b}),
  verticalPts: (a, b) => ({type: "vertical", a, b}),
  parallel: (a, b) => ({type: "parallel", a, b}),
  perpendicular: (a, b) => ({type: "perpendicular", a, b}),
  tangent: (a, b) => ({type: "tangent", a, b}),
  equal: (a, b) => ({type: "equal", a, b}),
  symmetric: (a, b, about) => ({type: "symmetric", a, b, about}),
  fix: p => ({type: "fix", p}),
  distance: (a, b, value) => ({type: "distance", a, b, value}),
  distanceX: (a, b, value) => ({type: "distanceX", a, b, value}),
  distanceY: (a, b, value) => ({type: "distanceY", a, b, value}),
  length: (l, value) => ({type: "length", l, value}),
  radius: (c, value) => ({type: "radius", c, value}),
  diameter: (c, value) => ({type: "diameter", c, value}),
  angle: (a, b, value) => ({type: "angle", a, b, value}),
  ordinateX: (p, x) => (isLiteralZero(x) ? C.pointOnLine(p, "Y") : C.distanceX("O", p, x)),  // a zero ordinate is "on the axis", not a "0" label
  ordinateY: (p, y) => (isLiteralZero(y) ? C.pointOnLine(p, "X") : C.distanceY("O", p, y)),
  ordinates: (p, x, y) => (isLiteralZero(x) && isLiteralZero(y) ? [C.coincident(p, "O")] : [C.ordinateX(p, x), C.ordinateY(p, y)]),
  ref: constraint => ({...constraint, driving: false}),
};

// ---------------------------------------------------------------------------------------------------------------
// Sketch builder

/**
 * Near-pure function (returns a builder with private mutable arrays; nothing outside is touched). A sketch builder
 * over a parameter scope. Ids are allocated per kind in call order (p1, p2, l1, c1, a1, s1; constraints k1, k2), so the
 * same calls always give the same JSON. Methods are Commands on the builder: point, line, circle, arc, spline, add.
 *
 * @param {Object<string, number>} scope - Parameter values (evaluateParams) used to place the stored geometry
 * @returns {{entities: Object[], constraints: Object[], v: Function, point: Function, line: Function, circle: Function,
 *            arc: Function, spline: Function, add: Function}}
 *
 * @example
 *   const sk = newSketch({w: 10});
 *   const a = sk.point(0, 0), b = sk.point("w", 0);  // "p1", "p2"
 *   sk.line(a, b);  // "l1"
 *   sk.add(C.length("l1", "w"));  // "k1"
 */
export function newSketch(scope) {
  const entities = [], constraints = [], counters = {};
  const nextId = prefix => prefix + (counters[prefix] = (counters[prefix] ?? 0) + 1);
  const v = expr => evalExpr(expr, scope);
  const addEntity = (prefix, fields, flags = {}) => {
    const id = nextId(prefix);
    entities.push({id, ...fields, ...(flags.construction ? {construction: true} : {})});
    return id;
  };
  return {
    entities, constraints, v,
    point: (x, y, flags) => addEntity("p", {type: "point", x: round6(v(x)), y: round6(v(y))}, flags),
    line: (p1, p2, flags) => addEntity("l", {type: "line", p1, p2}, flags),
    circle: (c, r, flags) => addEntity("c", {type: "circle", c, r: round6(v(r))}, flags),
    arc: (c, s, e, r, flags) => addEntity("a", {type: "arc", c, s, e, r: round6(v(r))}, flags),
    spline: (pts, closed = false, flags) => addEntity("s", {type: "spline", pts, ...(closed ? {closed: true} : {})}, flags),
    add: (...list) => list.flat().map(constraint => {
      const id = nextId("k");
      constraints.push({id, ...constraint});
      return id;
    })[0],
  };
}

/**
 * Command (adds entities and constraints to the sketch). An axis-aligned rectangle given by its lower-left corner and
 * size, driven by ordinate dimensions of the corner and the two side lengths.
 *
 * @param {Object} sk - Sketch builder
 * @param {{x: string|number, y: string|number, w: string|number, h: string|number}} spec - Exprs
 * @returns {{points: string[], lines: string[]}} points a b c d counter-clockwise from the corner; lines ab bc cd da
 *
 * @example // rectangle(sk, {x: 0, y: 0, w: "width", h: 10}).lines // ["l1", "l2", "l3", "l4"]
 */
export function rectangle(sk, {x, y, w, h}) {
  const [x0, y0, x1, y1] = [sk.v(x), sk.v(y), sk.v(x) + sk.v(w), sk.v(y) + sk.v(h)];
  const points = [sk.point(x0, y0), sk.point(x1, y0), sk.point(x1, y1), sk.point(x0, y1)];
  const lines = points.map((p, i) => sk.line(p, points[(i + 1) % 4]));
  sk.add(C.horizontal(lines[0]), C.vertical(lines[1]), C.horizontal(lines[2]), C.vertical(lines[3]));
  sk.add(C.ordinates(points[0], x, y));
  sk.add(C.length(lines[0], w), C.length(lines[1], h));
  return {points, lines};
}

/**
 * Command. A circle, its centre located by ordinate dimensions from the origin (or on an existing point) and a
 * diameter dimension.
 *
 * @param {Object} sk
 * @param {{x?: string|number, y?: string|number, d: string|number, center?: string, construction?: boolean}} spec
 * @returns {{center: string, circle: string}}
 *
 * @example // circleAt(sk, {x: 10, y: 0, d: "hole_d"}) // {center: "p1", circle: "c1"}
 */
export function circleAt(sk, {x, y, d, center, construction}) {
  const centerId = center ?? sk.point(x, y);
  if (!center) sk.add(C.ordinates(centerId, x, y));
  const circle = sk.circle(centerId, half(d), {construction});
  sk.add(C.diameter(circle, d));
  return {center: centerId, circle};
}

/**
 * Command. A slot (stadium): two end arcs of diameter `width` joined by two tangent lines. (x, y) is the first end
 * centre; the second is `length` away (centre to centre) at `angle` degrees from the X axis (0 = horizontal, 90 =
 * vertical, anything else is driven by an angle dimension). Fully constrained.
 *
 * @param {Object} sk
 * @param {{x: string|number, y: string|number, length: string|number, width: string|number, angle?: string|number}} spec
 * @returns {{c1: string, c2: string, arcs: string[], lines: string[], axis: string|null}} axis: the construction line c1-c2 (only for angles other than 0 and 90)
 *
 * @example // slot(sk, {x: 0, y: 0, length: 12, width: "hole_d"}).arcs // ["a1", "a2"]
 */
export function slot(sk, {x, y, length, width, angle = 0}) {
  const theta = sk.v(angle) * DEG, len = sk.v(length), r = sk.v(width) / 2;
  const u = [Math.cos(theta), Math.sin(theta)], n = [-u[1], u[0]];  // along the slot, and its left normal
  const [cx1, cy1] = [sk.v(x), sk.v(y)], [cx2, cy2] = [cx1 + len * u[0], cy1 + len * u[1]];
  const c1 = sk.point(cx1, cy1), c2 = sk.point(cx2, cy2);
  const t1 = sk.point(cx1 + r * n[0], cy1 + r * n[1]), b1 = sk.point(cx1 - r * n[0], cy1 - r * n[1]);
  const b2 = sk.point(cx2 - r * n[0], cy2 - r * n[1]), t2 = sk.point(cx2 + r * n[0], cy2 + r * n[1]);
  const arc1 = sk.arc(c1, t1, b1, r), arc2 = sk.arc(c2, b2, t2, r);  // CCW: the first end round on the -u side, the second on +u
  const lineB = sk.line(b1, b2), lineT = sk.line(t2, t1);
  sk.add(C.tangent(lineB, arc1), C.tangent(lineB, arc2), C.tangent(lineT, arc1), C.tangent(lineT, arc2));
  sk.add(C.equal(arc1, arc2), C.diameter(arc1, width));
  sk.add(C.ordinates(c1, x, y));
  const angleValue = sk.v(angle);
  // Axis-aligned slots: one side line horizontal / vertical (line form) and a signed offset c1 -> c2 along the slot. With
  // the end arcs equal and tangent, this keeps the slot rigid. The alternatives converged worse after large moves of
  // the slot (found by sweeping): point-pair horizontal / vertical, vertical on a construction axis, and absolute
  // ordinates for both centres. No "0" dimension label is drawn. Other angles use a construction axis line.
  let axis = null;
  if (angleValue === 0) sk.add(C.horizontal(lineB), C.distanceX(c1, c2, length));
  else if (angleValue === 90) sk.add(C.vertical(lineB), C.distanceY(c1, c2, length));
  else {
    axis = sk.line(c1, c2, {construction: true});
    sk.add(C.length(axis, length), C.angle("X", axis, angle));
  }
  return {c1, c2, arcs: [arc1, arc2], lines: [lineB, lineT], axis};
}

/**
 * Command. A rectangle w x h centred on the origin with all four corners rounded by tangent arcs of radius r.
 * Fully constrained: sides horizontal / vertical, arcs tangent to the sides, equal radii, one radius dimension, the
 * two side-to-side dimensions and the ordinates of the left and bottom sides.
 *
 * @param {Object} sk
 * @param {{w: string|number, h: string|number, r: string|number, cx?: string|number, cy?: string|number}} spec - Exprs; cx, cy: centre (default 0)
 * @returns {{lines: string[], arcs: string[]}} lines bottom right top left; arcs BR TR TL BL
 *
 * @example // roundedRectangle(sk, {w: "length", h: "width", r: "corner_r"}).arcs // ["a1", "a2", "a3", "a4"]
 */
export function roundedRectangle(sk, {w, h, r, cx = 0, cy = 0}) {
  const [W, H, R, X, Y] = [sk.v(w), sk.v(h), sk.v(r), sk.v(cx), sk.v(cy)];
  const [xl, xr, yb, yt] = [X - W / 2, X + W / 2, Y - H / 2, Y + H / 2];
  const corner = (ccx, ccy, s, e) => ({c: sk.point(ccx, ccy), s: sk.point(...s), e: sk.point(...e)});
  const br = corner(xr - R, yb + R, [xr - R, yb], [xr, yb + R]);
  const tr = corner(xr - R, yt - R, [xr, yt - R], [xr - R, yt]);
  const tl = corner(xl + R, yt - R, [xl + R, yt], [xl, yt - R]);
  const bl = corner(xl + R, yb + R, [xl, yb + R], [xl + R, yb]);
  const arcs = [br, tr, tl, bl].map(k => sk.arc(k.c, k.s, k.e, R));
  const lines = [sk.line(bl.e, br.s), sk.line(br.e, tr.s), sk.line(tr.e, tl.s), sk.line(tl.e, bl.s)];  // bottom right top left
  sk.add(C.horizontal(lines[0]), C.vertical(lines[1]), C.horizontal(lines[2]), C.vertical(lines[3]));
  arcs.forEach((arc, i) => sk.add(C.tangent(lines[i], arc), C.tangent(lines[(i + 1) % 4], arc)));  // arc i joins side i to side i + 1
  sk.add(C.radius(arcs[0], r), C.equal(arcs[0], arcs[1]), C.equal(arcs[0], arcs[2]), C.equal(arcs[0], arcs[3]));
  sk.add(C.distanceX("O", tl.e, sum(cx, neg(half(w)))), C.distanceX(tl.e, tr.s, w));
  sk.add(C.distanceY("O", bl.e, sum(cy, neg(half(h)))), C.distanceY(bl.e, tr.e, h));
  return {lines, arcs};
}

/**
 * Command. A closed polygon whose every vertex is located by two ordinate dimensions from the origin (so it is fully
 * constrained and every coordinate is an Expr). Returns the points and lines.
 *
 * @param {Object} sk
 * @param {[string|number, string|number][]} vertices - [x, y] Exprs in order
 * @returns {{points: string[], lines: string[]}}
 *
 * @example // polygonByOrdinates(sk, [[0, 0], ["w", 0], ["w", "h"]]).lines // ["l1", "l2", "l3"]
 */
export function polygonByOrdinates(sk, vertices) {
  const points = vertices.map(([x, y]) => sk.point(x, y));
  const lines = points.map((p, i) => sk.line(p, points[(i + 1) % points.length]));
  points.forEach((p, i) => sk.add(C.ordinates(p, ...vertices[i])));
  return {points, lines};
}

/**
 * Command. A rectangle of size length x width, rotated by `angle` degrees (counter-clockwise from the X axis), given by
 * the corner P0 where the length edge starts. Every corner is located by two ordinate dimensions whose Exprs use
 * cos / sin of the angle, so the rectangle is fully constrained and stays exact for any parameter values (perpendicular
 * and angle constraints did not converge after large moves of the rectangle; found by sweeping).
 *
 * @param {Object} sk
 * @param {{x: string|number, y: string|number, length: string|number, width: string|number, angle: string|number}} spec - Exprs; angle in degrees
 * @returns {{points: string[], lines: string[]}} points P0..P3 counter-clockwise; lines P0P1 (the length edge), P1P2, P2P3, P3P0
 *
 * @example // rotatedRectangle(sk, {x: 0, y: 0, length: 30, width: 2, angle: 45}).lines // ["l1", "l2", "l3", "l4"]
 */
export function rotatedRectangle(sk, {x, y, length, width, angle}) {
  const [c, s] = [`cos((${angle}) * pi / 180)`, `sin((${angle}) * pi / 180)`];
  const along = t => [`(${length}) * ${c}`, `(${length}) * ${s}`].map(e => (t ? e : "0"));  // P0 -> P1
  const across = [`-(${width}) * ${s}`, `(${width}) * ${c}`];  // P0 -> P3
  const offsets = [["0", "0"], along(true), [`${along(true)[0]} + ${across[0]}`, `${along(true)[1]} + ${across[1]}`], across];
  return polygonByOrdinates(sk, offsets.map(([dx, dy]) => [`(${x}) + ${dx}`, `(${y}) + ${dy}`]));
}

/**
 * Pure function. The intersection points of two circles, the one with the larger x first; null when they do not meet.
 *
 * @param {number[]} c1 - [x, y]
 * @param {number} r1
 * @param {number[]} c2
 * @param {number} r2
 * @returns {number[][]|null}
 *
 * @example circleIntersections([0, 0], 5, [6, 0], 5) // [[3, 4], [3, -4]]
 * @example circleIntersections([0, 0], 1, [9, 0], 1) // null
 */
export function circleIntersections(c1, r1, c2, r2) {
  const d = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]);
  if (d > r1 + r2 || d < Math.abs(r1 - r2) || d === 0) return null;
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
  const ex = [(c2[0] - c1[0]) / d, (c2[1] - c1[1]) / d];
  const mid = [c1[0] + a * ex[0], c1[1] + a * ex[1]];
  const hits = [[mid[0] + h * ex[1], mid[1] - h * ex[0]], [mid[0] - h * ex[1], mid[1] + h * ex[0]]];
  return hits.sort((p, q) => q[0] - p[0]);
}

/**
 * Pure function. Expression text for `base + sign * r` (sign -1, 0 or 1).
 *
 * @param {string|number} base
 * @param {number} sign
 * @param {string|number} r
 * @returns {string}
 *
 * @example offsetExpr("x", 1, "r") // "(x) + (r)"
 * @example offsetExpr("x", -1, "r") // "(x) - (r)"
 * @example offsetExpr("x", 0, "r") // "x"
 */
export const offsetExpr = (base, sign, r) => (sign === 0 ? String(base) : `(${base}) ${sign > 0 ? "+" : "-"} (${r})`);

/**
 * Command (adds entities and constraints). A staircase path: alternating horizontal ({h: x}) and vertical ({v: z})
 * lines that start at a located point. {h: x} runs to the vertical line at ordinate x, {v: z} to the horizontal line
 * at ordinate z. A step may round the corner at its END with a quarter-circle arc of radius r (an Expr). Because the
 * corners are right angles, a fillet is a quarter circle, so its end points are given by ordinate dimensions
 * (corner +- r) and its radius by a radius dimension: the arcs are exactly tangent to the lines for every parameter value
 * and the solver reaches them from far away (tangent constraints with free end points did not converge after large
 * edits; found by sweeping). Every point carries two ordinates, so there are no line constraints and the path is
 * fully constrained. The last step's end carries one ordinate (across the line) and, unless `free: true`, the
 * second one; a free end is left for the next element to determine (`h`/`v` is then only used for the stored geometry).
 *
 * @param {Object} sk
 * @param {string} start - Point id, already located by the caller (ordinate dimensions)
 * @param {{h?: string|number, v?: string|number, r?: string|number, free?: boolean}[]} steps - Exprs
 * @returns {{lines: string[], arcs: string[], end: string}}
 *
 * @example // staircase(sk, p0, [{h: "base_r"}, {v: "foot_h", r: 1.5}, {h: "stem_r"}]).lines // ["l1", "l2", "l3"]
 */
export function staircase(sk, start, steps) {
  const first = sk.entities.find(e => e.id === start);
  let corner = {x: first.x, z: first.y}, exprs = {x: String(first.x), z: String(first.y)};
  let from = start;
  const lines = [], arcs = [];
  const place = (xExpr, zExpr) => {
    const id = sk.point(xExpr, zExpr);
    sk.add(C.ordinates(id, xExpr, zExpr));
    return id;
  };
  steps.forEach((step, k) => {
    const horizontal = step.h !== undefined, target = horizontal ? step.h : step.v;
    const nextExprs = horizontal ? {x: target, z: exprs.z} : {x: exprs.x, z: target};
    const next = {x: sk.v(nextExprs.x), z: sk.v(nextExprs.z)};
    const direction = [Math.sign(next.x - corner.x), Math.sign(next.z - corner.z)];
    const last = k === steps.length - 1;
    let endPoint, resume;
    if (!last && step.r) {
      const after = steps[k + 1], out = after.h !== undefined ? [Math.sign(sk.v(after.h) - next.x), 0] : [0, Math.sign(sk.v(after.v) - next.z)];
      const tIn = [offsetExpr(nextExprs.x, -direction[0], step.r), offsetExpr(nextExprs.z, -direction[1], step.r)];
      const tOut = [offsetExpr(nextExprs.x, out[0], step.r), offsetExpr(nextExprs.z, out[1], step.r)];
      endPoint = place(...tIn);
      resume = place(...tOut);
      const turnsLeft = direction[0] * out[1] - direction[1] * out[0] > 0;
      const normal = turnsLeft ? [-direction[1], direction[0]] : [direction[1], -direction[0]];
      const radius = sk.v(step.r);
      const center = sk.point(sk.v(tIn[0]) + normal[0] * radius, sk.v(tIn[1]) + normal[1] * radius);
      const arc = turnsLeft ? sk.arc(center, endPoint, resume, radius) : sk.arc(center, resume, endPoint, radius);  // stored counter-clockwise
      sk.add(C.radius(arc, step.r));
      arcs.push(arc);
    } else if (last) {
      endPoint = resume = sk.point(nextExprs.x, nextExprs.z);
      sk.add(horizontal ? C.ordinateY(endPoint, nextExprs.z) : C.ordinateX(endPoint, nextExprs.x));  // across the line
      if (!step.free) sk.add(horizontal ? C.ordinateX(endPoint, nextExprs.x) : C.ordinateY(endPoint, nextExprs.z));
    } else endPoint = resume = place(nextExprs.x, nextExprs.z);
    lines.push(sk.line(from, endPoint));
    from = resume;
    corner = next;
    exprs = nextExprs;
  });
  return {lines, arcs, end: from};
}

// ---------------------------------------------------------------------------------------------------------------
// Tangent-arc paths (smooth silhouettes drawn through stations)

/**
 * Pure function. The circle through the point `from` that is tangent to `heading` there and passes through `to`.
 * Signed radius: positive when the arc turns counter-clockwise (left), negative clockwise.
 *
 * @param {number[]} from - [x, y]
 * @param {number[]} heading - Unit tangent at `from`
 * @param {number[]} to - [x, y]
 * @returns {{center: number[], radius: number, ccw: boolean, endHeading: number[]}} radius is positive; endHeading the unit tangent at `to`
 *
 * @example tangentArc([0, 0], [1, 0], [1, 1]).center // [0, 1]
 * @example tangentArc([0, 0], [1, 0], [1, 1]).ccw // true
 * @example tangentArc([0, 0], [1, 0], [1, -1]).ccw // false
 */
export function tangentArc(from, heading, to) {
  const d = [to[0] - from[0], to[1] - from[1]];
  const left = [-heading[1], heading[0]];
  const signed = (d[0] * d[0] + d[1] * d[1]) / (2 * (left[0] * d[0] + left[1] * d[1]));
  const center = [from[0] + signed * left[0], from[1] + signed * left[1]];
  const ccw = signed > 0, radius = Math.abs(signed);
  const spoke = [(to[0] - center[0]) / radius, (to[1] - center[1]) / radius];
  const endHeading = ccw ? [-spoke[1], spoke[0]] : [spoke[1], -spoke[0]];
  return {center, radius, ccw, endHeading};
}

/**
 * Pure function. Unit vector of a vector.
 *
 * @param {number[]} a
 * @returns {number[]}
 *
 * @example unit2([3, 4]) // [0.6, 0.8]
 */
export const unit2 = a => {
  const length = Math.hypot(a[0], a[1]);
  return [a[0] / length, a[1] / length];
};

/**
 * Command (adds entities and constraints). Draws an open path through stations of (r, z) = (x, y) sketch coordinates,
 * starting at the point `start` (already in the sketch) with heading `heading`. Items:
 *   {line: [x, y]}      a straight line to a station, both ordinates dimensioned (a corner, no tangency)
 *   {vline: z}          a vertical line up to height z (ordinate Y dimensioned; x follows from "vertical")
 *   {hline: x}          a horizontal line out to x
 *   {arc: [x, y]}       an arc tangent to the previous item that ends at the station (both ordinates dimensioned)
 *   {tline: x}          a straight line tangent to the previous item, ending at ordinate x (the other coordinate follows)
 * Stations are Exprs; the stored geometry is computed from them. Entity ids are returned in order.
 *
 * @param {Object} sk
 * @param {string} start - Point id the path starts from
 * @param {number[]} heading - Unit tangent at the start (used for the stored geometry of a first tangent item)
 * @param {Object[]} items
 * @returns {{points: string[], curves: string[], end: string, heading: number[]}} points: the end point of each item
 *
 * @example // tangentPath(sk, p0, [1, 0], [{hline: "base_r"}, {vline: 3}, {arc: ["base_r - 2", 5]}])
 */
export function tangentPath(sk, start, heading, items) {
  let at = [sk.entities.find(e => e.id === start).x, sk.entities.find(e => e.id === start).y];
  let head = heading, previous = null, previousKind = null;
  const points = [], curves = [];
  const finish = (curve, kind, endPoint, endAt, endHead) => {
    points.push(endPoint); curves.push(curve);
    previous = curve; previousKind = kind; at = endAt; head = endHead; start = endPoint;
  };
  for (const item of items) {
    const [kind] = Object.keys(item), target = item[kind];
    if (kind === "arc" || kind === "line") {
      const station = [sk.v(target[0]), sk.v(target[1])];
      const end = sk.point(...station);
      sk.add(C.ordinates(end, ...target));
      if (kind === "line") {
        const line = sk.line(start, end);
        finish(line, "line", end, station, unit2([station[0] - at[0], station[1] - at[1]]));
      } else {
        const g = tangentArc(at, head, station);
        const center = sk.point(...g.center);
        const [s, e] = g.ccw ? [start, end] : [end, start];  // arcs are stored counter-clockwise
        const arc = sk.arc(center, s, e, g.radius);
        if (previous) sk.add(C.tangent(previous, arc));
        finish(arc, "arc", end, station, g.endHeading);
      }
    } else if (kind === "vline" || kind === "hline" || kind === "tline") {
      const vertical = kind === "vline";
      const station = kind === "tline" ? lineEndAtX(at, head, sk.v(target)) : vertical ? [at[0], sk.v(target)] : [sk.v(target), at[1]];
      const end = sk.point(...station);
      const line = sk.line(start, end);
      if (kind === "tline") sk.add(C.tangent(previous, line), C.distanceX("O", end, target));
      else sk.add(vertical ? C.vertical(line) : C.horizontal(line), vertical ? C.distanceY("O", end, target) : C.distanceX("O", end, target));
      finish(line, "line", end, station, unit2([station[0] - at[0], station[1] - at[1]]));
    } else throw new Error(`Unknown path item "${kind}"`);
  }
  return {points, curves, end: start, heading: head};
}

/**
 * Pure function. Where a ray from `at` along `head` reaches the vertical line x = x1.
 *
 * @param {number[]} at
 * @param {number[]} head
 * @param {number} x1
 * @returns {number[]}
 *
 * @example lineEndAtX([0, 0], [0.6, 0.8], 3) // [3, 4]
 */
export function lineEndAtX(at, head, x1) {
  const t = (x1 - at[0]) / head[0];
  return [x1, at[1] + t * head[1]];
}

// ---------------------------------------------------------------------------------------------------------------
// Features and documents

/**
 * Pure function. A standard sketch plane.
 *
 * @param {"XY"|"XZ"|"YZ"} name
 * @param {string|number} [offset] - Expr
 * @returns {Object}
 *
 * @example plane("XY", "thickness") // {kind: "std", name: "XY", offset: "thickness"}
 */
export const plane = (name, offset = 0) => ({kind: "std", name, offset});

/**
 * Near-pure function (returns a history with a private list). A feature history: add(feature) assigns the next id
 * "f1", "f2", ... and returns it.
 *
 * @returns {{features: Object[], add: (feature: Object) => string}}
 *
 * @example const h = newHistory(); h.add({type: "sketch", name: "S"}) // "f1"
 */
export function newHistory() {
  const features = [];
  return {features, add: feature => {
    const id = "f" + (features.length + 1);
    features.push({id, ...feature});
    return id;
  }};
}

/**
 * Command (adds a sketch feature to the history). Sketch feature from a sketch builder.
 *
 * @param {{add: Function}} history
 * @param {string} name
 * @param {Object} planeRef - From plane()
 * @param {Object} sk - Sketch builder
 * @returns {string} feature id
 *
 * @example // addSketch(h, "Profile", plane("XZ"), sk) // "f1"
 */
export const addSketch = (history, name, planeRef, sk) =>
  history.add({type: "sketch", name, plane: planeRef, entities: sk.entities, constraints: sk.constraints});

/**
 * Command. Extrude feature.
 *
 * @param {{add: Function}} history
 * @param {string} name
 * @param {string} sketch - Sketch feature id
 * @param {string|number} distance - Expr
 * @param {Object} [extra] - direction ("normal"|"reverse"|"symmetric"|"two"), operation, target, taper, distance2, regions
 * @returns {string}
 *
 * @example // addExtrude(h, "Plate", sk1, "thickness", {operation: "new"}) // "f2"
 */
export const addExtrude = (history, name, sketch, distance, extra = {}) =>
  history.add({type: "extrude", name, sketch, regions: null, distance, direction: "normal", operation: "join", ...extra});

/**
 * Command. Revolve feature.
 *
 * @param {{add: Function}} history
 * @param {string} name
 * @param {string} sketch
 * @param {Object} [extra] - axis ("X"|"Y"|line id), angle, operation, target
 * @returns {string}
 *
 * @example // addRevolve(h, "Turn", sk1, {operation: "new"}) // "f2"
 */
export const addRevolve = (history, name, sketch, extra = {}) =>
  history.add({type: "revolve", name, sketch, regions: null, axis: "Y", angle: 360, operation: "join", ...extra});

/**
 * Pure function. A document from its parts.
 *
 * @param {string} name
 * @param {{name: string, expr: string}[]} params
 * @param {Object[]} features
 * @param {Object<string, {name?: string, color?: string}>} [bodies]
 * @returns {import("../model.js").CadDoc}
 *
 * @example makeDoc("Part", [], [], {}).format // "penguin-cad"
 */
export function makeDoc(name, params, features, bodies = {}) {
  return {...emptyDoc(name), params, features, bodies};
}

/**
 * Query. Parameter values of a parameter list (what the sketch builders use to place their stored geometry).
 *
 * @param {{name: string, expr: string}[]} params
 * @returns {Object<string, number>}
 *
 * @example scopeOf(makeParams([["w", 2], ["h", "w * 3"]])) // {w: 2, h: 6}
 */
export const scopeOf = params => evaluateParams(params);

/**
 * Pure function. Degrees to radians.
 *
 * @param {number} degrees
 * @returns {number}
 *
 * @example toRad(180) === Math.PI // true
 */
export const toRad = degrees => degrees * DEG;
export {HALF_TURN};
