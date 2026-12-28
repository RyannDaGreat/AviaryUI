/**
 * Involute spur gear outline (the `gear` feature of model.js) as an exact closed region for the kernel.
 *
 * One tooth is built in a local frame with its centre line on the +x axis, then rotated z times. Per tooth, going
 * counter-clockwise: [root fillet] [radial line] lower involute flank (cubic Béziers) [tip arc] upper flank (mirror)
 * [radial line] [root fillet], then the root arc to the next tooth. Bracketed parts are left out when they would have
 * zero length (pointed tip, tooth spaces that close before the root circle, root circle above the base circle).
 *
 * Involute of the base circle (radius r_b), roll angle t >= 0, unrotated (starts at (r_b, 0)):
 *   P(t) = r_b (cos t + t sin t, sin t - t cos t),   |P(t)| = r_b √(1 + t²),   polar angle inv(t) = t - atan t.
 * Two involutes of the same base circle rotated by Δθ are parallel curves r_b·Δθ apart, so the distance from a point
 * at polar (r, θ) to the involute is exactly r_b·|θ - inv(t(r))|. The Bézier fit uses that as its error measure.
 *
 * Loops are arrays of directed edges (all [x, y] in mm, angles in radians, see gearRegion):
 *   {type: "line", a, b} | {type: "arc", c, r, a0, sweep} | {type: "bezier", pts: [4][2]} | {type: "circle", c, r, ccw}
 */

// ISO 53 basic rack: the tooth has an addendum of 1 module.
const ADDENDUM_PER_MODULE = 1;
// ISO 53 basic rack root fillet radius ρ_fP = 0.38 m. Used below the base circle where the flank turns radial.
const ROOT_FILLET_PER_MODULE = 0.38;
// Default Bézier fit tolerance: 1e-4 m is ~0.2 µm at m = 2, an order below the profile form error of the finest ISO
// 1328 quality grades, so the fit is invisible in any part, yet it needs only 1-4 Béziers per flank.
const DEFAULT_TOLERANCE_PER_MODULE = 1e-4;
// Edges shorter than this are left out and their neighbours joined. 100x OCCT's Precision::Confusion (1e-7 mm),
// so the B-rep never sees an edge it would call degenerate.
const MIN_EDGE_LENGTH = 1e-5;
// Points sampled per Bézier to measure its deviation from the involute (the Hermite error is smooth, one hump).
const DEVIATION_SAMPLES = 32;
// Bisection depth limit for the Bézier fit. The Hermite cubic error falls ~16x per halving, so 16 halvings is a
// 1e-19 reduction: beyond double precision. Reaching it means the tolerance cannot be met in floating point.
const MAX_FIT_DEPTH = 16;
// Golden-section search for the cusp handle length: each step keeps 0.618 of the interval, so 40 steps narrow it
// by 4e-9, far finer than the deviation responds to.
const GOLDEN = (Math.sqrt(5) - 1) / 2;
const GOLDEN_STEPS = 40;
// Newton solve of t - atan t = c: the iteration converges monotonically from the right (the function is convex),
// in well under 100 steps for any double; more means a bug, so it throws.
const MAX_NEWTON_STEPS = 100;
// At 45° and above the involute geometry breaks down: the base circle falls so far below the pitch circle that the
// flanks meet in points at both the tip and the root for most tooth counts, and the tooth undercuts to nothing.
const MAX_PRESSURE_ANGLE_DEG = 45;
// A gear needs at least 3 teeth: with 2, the standard root circle r_p - 1.25 m is below the centre.
const MIN_TEETH = 3;
// Polyline density for gearPolyline (drawing / tests only, the solid uses the exact edges).
const POLYLINE_ARC_STEP = Math.PI / 90;  // one segment per 2° of arc
const POLYLINE_BEZIER_SEGMENTS = 12;
const SRC = "gear";

/**
 * Pure function. Standard dimensions of an involute spur gear (ISO 53 basic rack). Lengths in mm.
 *
 * @param {{module: number, teeth: number, pressureAngle?: number, clearance?: number, backlash?: number}} params
 *   pressureAngle in degrees; clearance in multiples of the module (ISO 0.25); backlash in mm (circular, total).
 * @returns {{pitchRadius: number, baseRadius: number, tipRadius: number, rootRadius: number,
 *            circularPitch: number, toothThickness: number}} toothThickness is the arc thickness at the pitch circle.
 *
 * @example gearDimensions({module: 2, teeth: 20}).pitchRadius // 20
 * @example gearDimensions({module: 2, teeth: 20}).tipRadius // 22
 * @example gearDimensions({module: 2, teeth: 20}).rootRadius // 17.5
 * @example gearDimensions({module: 2, teeth: 20}).baseRadius // 18.79385241571817 (20 cos 20°)
 * @example gearDimensions({module: 2, teeth: 20, backlash: 0.1}).toothThickness // 3.041592653589793 (π - 0.1)
 */
export function gearDimensions({module, teeth, pressureAngle = 20, clearance = 0.25, backlash = 0}) {
  checkParams({module, teeth, pressureAngle, clearance, backlash});
  const pitchRadius = (module * teeth) / 2;
  const tipRadius = pitchRadius + ADDENDUM_PER_MODULE * module;
  const rootRadius = pitchRadius - (1 + clearance) * module;
  const toothThickness = (Math.PI * module) / 2 - backlash;
  if (rootRadius <= 0) throw new Error(`Gear root radius ${rootRadius} mm is not positive: lower the clearance`);
  if (rootRadius >= tipRadius) throw new Error("Gear root circle is at or above the tip circle: raise the clearance");
  if (toothThickness <= 0) throw new Error(`Gear backlash ${backlash} mm leaves no tooth (needs < πm/2)`);
  return {
    pitchRadius,
    baseRadius: pitchRadius * Math.cos(degToRad(pressureAngle)),
    tipRadius,
    rootRadius,
    circularPitch: Math.PI * module,
    toothThickness,
  };
}

/**
 * Pure function. The gear outline as one region centred on the origin: the toothed outer loop (counter-clockwise)
 * and the bore as a clockwise circle hole.
 *
 * @param {{module: number, teeth: number, pressureAngle?: number, clearance?: number, backlash?: number,
 *          bore?: number, tolerance?: number}} params - bore is a diameter (0 = none); tolerance (mm) is the largest
 *          allowed distance between a flank Bézier and the true involute (default 1e-4 · module).
 * @returns {{outer: Object[], holes: Object[], area: number, sample: number[]}} outer/holes are loops of edges
 *   (see the file header); area in mm² (holes subtracted); sample [x, y] is a point inside the material.
 *
 * @example gearRegion({module: 2, teeth: 20}).outer.length // 240 (12 per tooth: 2 x (fillet, radial line, 3 Béziers), tip arc, root arc)
 * @example gearRegion({module: 2, teeth: 20, bore: 10}).holes[0] // [{type: "circle", c: [0, 0], r: 5, ccw: false, src: "gear"}]
 * @example gearRegion({module: 2, teeth: 20}).area // 1230.7495... (between the root and tip circle areas)
 */
export function gearRegion({module, teeth, pressureAngle = 20, clearance = 0.25, backlash = 0, bore = 0, tolerance}) {
  const dims = gearDimensions({module, teeth, pressureAngle, clearance, backlash});
  const tol = tolerance ?? DEFAULT_TOLERANCE_PER_MODULE * module;
  if (!(tol > 0)) throw new Error(`Gear tolerance must be a positive number of mm, got ${tolerance}`);
  if (!(bore >= 0)) throw new Error(`Gear bore must be a diameter >= 0, got ${bore}`);
  if (bore / 2 >= dims.rootRadius) {
    throw new Error(`Gear bore ${bore} mm reaches the root circle (diameter ${2 * dims.rootRadius} mm)`);
  }
  const tooth = toothEdges(dims, teeth, module, degToRad(pressureAngle), tol);
  const outer = joinLoop(Array.from({length: teeth}, (_, k) => {
    const turn = (2 * Math.PI * k) / teeth;
    const root = tooth.rootSweep > 0 ? [arcEdge([0, 0], dims.rootRadius, turn + tooth.endAngle, tooth.rootSweep)] : [];
    return [...tooth.edges.map(e => rotateEdge(e, turn)), ...root];
  }).flat());
  const holes = bore > 0 ? [[{type: "circle", c: [0, 0], r: bore / 2, ccw: false, src: SRC}]] : [];  // a hole is a loop of edges: the bore is a loop of one circle
  const area = loopArea(outer) - holes.reduce((sum, loop) => sum + Math.PI * loop[0].r * loop[0].r, 0);
  return {outer, holes, area, sample: [(bore / 2 + dims.rootRadius) / 2, 0]};
}

/**
 * Pure function. The gear's outer outline as a polyline, for drawing and tests (the bore is not included).
 *
 * @param {Object} params - Same as gearRegion
 * @returns {number[][]} [N, 2] points (x, y) counter-clockwise; the last point joins back to the first (not repeated).
 *
 * @example gearPolyline({module: 2, teeth: 20}).length // 3320
 * @example gearPolyline({module: 2, teeth: 20})[0] // [17.3406, -2.3567] (first fillet leaves the root circle)
 */
export function gearPolyline(params) {
  return gearRegion(params).outer.flatMap(edgePolyline);
}

// ---------------------------------------------------------------------------------------------------------------------
// One tooth

/**
 * Pure function. The edges of tooth 0 (centre line on +x), from where the root arc before it ends to where the root
 * arc after it starts, plus where that next root arc starts and its sweep.
 *
 * @param {{baseRadius: number, tipRadius: number, rootRadius: number, pitchRadius: number, toothThickness: number}} dims
 * @param {number} teeth
 * @param {number} module - mm
 * @param {number} alpha - Pressure angle, radians
 * @param {number} tol - Bézier fit tolerance, mm
 * @returns {{edges: Object[], endAngle: number, rootSweep: number}} endAngle: polar angle where the root arc to the
 *   next tooth starts (the last edge ends there); rootSweep: its CCW sweep (0 = no root arc).
 *
 * @example toothEdges(gearDimensions({module: 2, teeth: 20}), 20, 2, Math.PI / 9, 2e-4).edges.length // 11 (fillet, line, 3 Béziers, tip, 3 Béziers, line, fillet)
 * @example toothEdges(gearDimensions({module: 2, teeth: 20}), 20, 2, Math.PI / 9, 2e-4).rootSweep // 0.0440...
 */
function toothEdges(dims, teeth, module, alpha, tol) {
  const {baseRadius: rb, tipRadius: ra, rootRadius: rf, pitchRadius: rp} = dims;
  const halfPitch = Math.PI / teeth;  // angle from the tooth centre line to the middle of the space
  const flankBase = dims.toothThickness / (2 * rp) + involute(alpha);  // polar angle of the flank on the base circle
  const flankAngle = t => -flankBase + rollToInvolute(t);  // polar angle of the lower flank at roll t
  const tipHalf = -flankAngle(rollAtRadius(rb, ra));
  if (tipHalf >= halfPitch) throw new Error("Gear teeth overlap all the way to the tip: lower the backlash");

  const pointed = 2 * ra * tipHalf < MIN_EDGE_LENGTH;
  const tEnd = pointed ? rollForInvolute(flankBase) : rollAtRadius(rb, ra);
  const foot = flankFoot({rb, rf, module, halfPitch, flankBase, flankAngle});
  if (foot.t >= tEnd) throw new Error("Gear teeth come to a point at or below the root circle: no flank is left");

  const flank = fitInvolute(rb, foot.t, tEnd, tol).map(pts => bezierEdge(pts.map(p => rotatePoint(p, -flankBase))));
  const lower = [...foot.edges, ...flank];
  const tip = pointed ? [] : [arcEdge([0, 0], ra, -tipHalf, 2 * tipHalf)];
  const edges = [...lower, ...tip, ...lower.map(mirrorEdge).reverse()];
  const startAngle = foot.edges.length ? foot.rootAngle : flankAngle(foot.t);
  return {edges, endAngle: -startAngle, rootSweep: foot.joinsNext ? 0 : 2 * (halfPitch + startAngle)};
}

/**
 * Pure function. How the lower flank of tooth 0 meets the root: the roll where the involute starts, the edges below it
 * (root fillet arc, radial line; either may be absent), and whether the root arc to the neighbour has zero length.
 * Cases: root circle above the base circle -> involute starts on the root circle; tooth spaces closing before the
 * root circle -> involute starts where it meets the neighbour's flank (V bottom); root below the base circle ->
 * radial line from the base circle down, rounded into the root circle by a fillet (ISO 0.38 m, clamped by space).
 *
 * @param {{rb: number, rf: number, module: number, halfPitch: number, flankBase: number,
 *          flankAngle: (t: number) => number}} g - Radii in mm, angles in radians (see toothEdges)
 * @returns {{t: number, edges: Object[], rootAngle: number, joinsNext: boolean}} rootAngle: polar angle where the
 *   fillet meets the root circle (when there are edges)
 *
 * @example flankFoot({rb: 18.79, rf: 17.5, module: 2, halfPitch: Math.PI / 20, flankBase: 0.0936,
 *   flankAngle: t => -0.0936 + t - Math.atan(t)}).edges.map(e => e.type) // ["arc", "line"]
 */
function flankFoot({rb, rf, module, halfPitch, flankBase, flankAngle}) {
  const vBottom = () => ({t: rollForInvolute(flankBase - halfPitch), edges: [], rootAngle: -halfPitch, joinsNext: true});
  if (rf >= rb) {
    const t = rollAtRadius(rb, rf);
    return 2 * rf * (halfPitch + flankAngle(t)) < MIN_EDGE_LENGTH ? vBottom() : {t, edges: [], rootAngle: 0, joinsNext: false};
  }
  const gap = halfPitch - flankBase;  // half the tooth space angle along the radial lines
  if (2 * rf * gap < MIN_EDGE_LENGTH) return vBottom();
  const fillet = rootFillet(rb, rf, gap, ROOT_FILLET_PER_MODULE * module);
  const lineAt = fillet.skipLine ? [rb, 0] : [fillet.lineRadius, 0];
  const arc = rotateEdge(arcEdge(fillet.center, fillet.radius, fillet.a0, fillet.sweep), -flankBase);
  const line = fillet.skipLine ? [] : [lineEdge(rotatePoint(lineAt, -flankBase), rotatePoint([rb, 0], -flankBase))];
  return {t: 0, edges: [arc, ...line], rootAngle: -flankBase - fillet.delta, joinsNext: fillet.skipRoot};
}

/**
 * Pure function. Fillet rounding the corner between the root circle (radius rf, centre origin) and a radial line along
 * +x that runs from the base circle (radius rb > rf) down to the root; the fillet sits on the -y side (tooth space).
 * Radius is `nominal` clamped by two hard geometric limits: the fillet must not cross the middle of the tooth space
 * (it would overlap the neighbouring tooth's fillet) and must touch the line below the base circle (above it the line
 * does not exist; the involute starts there).
 *
 * @param {number} rb - Base radius, mm
 * @param {number} rf - Root radius, mm (< rb)
 * @param {number} gap - Angle from the line to the middle of the tooth space, radians (> 0)
 * @param {number} nominal - Wanted fillet radius, mm
 * @returns {{radius: number, center: number[], a0: number, sweep: number, delta: number, lineRadius: number,
 *            skipRoot: boolean, skipLine: boolean}} arc runs clockwise from the root circle to the line; delta: angle
 *   of the root tangent point below the line; lineRadius: where it touches the line; skip*: that neighbour edge
 *   has zero length.
 *
 * @example rootFillet(18.79, 17.5, 0.0634, 0.76).radius // 0.76
 * @example rootFillet(18.79, 17.5, 0.0634, 0.76).sweep // -1.5292... (clockwise, a bit under 90°)
 * @example rootFillet(10, 9.9, 0.2, 0.76).skipLine // true (clamped: touches the line on the base circle)
 */
function rootFillet(rb, rf, gap, nominal) {
  const maxAngular = (rf * Math.sin(gap)) / (1 - Math.sin(gap));  // gap <= π/3 (z >= 3), so sin(gap) < 1
  const maxRadial = (rb * rb - rf * rf) / (2 * rf);
  const shape = radius => {
    const delta = Math.asin(radius / (rf + radius));
    return {radius, delta, lineRadius: Math.sqrt(rf * rf + 2 * rf * radius)};
  };
  let f = shape(Math.min(nominal, maxAngular, maxRadial));
  if (rf * (gap - f.delta) < MIN_EDGE_LENGTH && maxAngular <= maxRadial) f = shape(maxAngular);
  if (rb - f.lineRadius < MIN_EDGE_LENGTH && maxRadial <= maxAngular) f = shape(maxRadial);
  const skipRoot = f.radius === maxAngular, skipLine = f.radius === maxRadial;
  if (!skipRoot && rf * (gap - f.delta) < MIN_EDGE_LENGTH) throw new Error("Gear root fillet is squeezed to almost nothing on two sides at once: change the clearance");
  if (!skipLine && rb - f.lineRadius < MIN_EDGE_LENGTH) throw new Error("Gear root fillet is squeezed to almost nothing on two sides at once: change the clearance");
  const d = rf + f.radius;
  return {
    ...f,
    center: [d * Math.cos(-f.delta), d * Math.sin(-f.delta)],
    a0: Math.PI - f.delta,
    sweep: f.delta - Math.PI / 2,
    skipRoot,
    skipLine,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Involute and its Bézier fit

/**
 * Pure function. Involute function inv(α) = tan α - α, the polar angle of the involute where its pressure angle is α.
 *
 * @param {number} alpha - radians
 * @returns {number} radians
 *
 * @example involute(Math.PI / 9) // 0.014904383867336446 (20°)
 */
function involute(alpha) {
  return Math.tan(alpha) - alpha;
}

/**
 * Pure function. Polar angle of the unrotated involute at roll angle t: t - atan t.
 *
 * @param {number} t - Roll angle, radians (>= 0)
 * @returns {number} radians
 *
 * @example rollToInvolute(0) // 0
 * @example rollToInvolute(Math.tan(Math.PI / 9)) // 0.014904383867336446 (same as involute(20°))
 */
function rollToInvolute(t) {
  return t - Math.atan(t);
}

/**
 * Pure function. Roll angle where the involute of base radius rb reaches radius r (>= rb): √((r/rb)² - 1).
 *
 * @param {number} rb - mm
 * @param {number} r - mm
 * @returns {number} radians
 *
 * @example rollAtRadius(1, Math.SQRT2) // ~1
 * @example rollAtRadius(5, 5) // 0
 */
function rollAtRadius(rb, r) {
  return Math.sqrt(Math.max(0, (r / rb) ** 2 - 1));
}

/**
 * Pure function. Inverse of rollToInvolute: the roll t >= 0 with t - atan t = c (c <= 0 gives 0). Newton from the
 * right; the function is increasing and convex, so the steps fall monotonically onto the root.
 *
 * @param {number} c - radians
 * @returns {number} radians
 *
 * @example rollForInvolute(0.014904383867336446) // ~0.36397 (tan 20°)
 * @example rollForInvolute(-1) // 0
 */
function rollForInvolute(c) {
  if (c <= 0) return 0;
  let t = c + Math.PI / 2;  // t - atan t > c here, as atan t < π/2
  for (let i = 0; i < MAX_NEWTON_STEPS; i++) {
    const step = (rollToInvolute(t) - c) * (1 + t * t) / (t * t);
    t -= step;
    if (Math.abs(step) <= 1e-15 * (1 + t)) return t;
  }
  throw new Error(`Involute inverse did not converge for ${c}`);
}

/**
 * Pure function. Cubic Béziers approximating the unrotated involute of base radius rb from roll t0 to t1, each within
 * tol of it (see involuteBezier for one piece). Pieces are halved in t until the measured deviation is under tol.
 *
 * @param {number} rb - mm
 * @param {number} t0 - Start roll, radians (>= 0)
 * @param {number} t1 - End roll, radians (> t0)
 * @param {number} tol - mm
 * @returns {number[][][]} [K, 4, 2] control points per Bézier, directed from t0 to t1
 *
 * @example fitInvolute(18.79, 0, 0.7, 2e-4).length // 3 (20 teeth, m 2, 20°: base circle to tip)
 * @example fitInvolute(18.79, 0, 0.7, 2e-4)[0][0] // [18.79, 0]
 */
function fitInvolute(rb, t0, t1, tol) {
  const fit = (a, b, depth) => {
    const pts = involuteBezier(rb, a, b);
    if (involuteDeviation(rb, pts) <= tol) return [pts];
    if (depth >= MAX_FIT_DEPTH) throw new Error(`Gear tolerance ${tol} mm is too small to reach in floating point`);
    const mid = (a + b) / 2;
    return [...fit(a, mid, depth + 1), ...fit(mid, b, depth + 1)];
  };
  return fit(t0, t1, 0);
}

/**
 * Pure function. One cubic Bézier of the unrotated involute from roll t0 to t1: exact end points, handles along the
 * exact tangents (cos t, sin t). Handle lengths are the Hermite ones in the parameter t, rb·t·(t1 - t0)/3, since
 * dP/dt = rb·t·(cos t, sin t). At the base circle cusp (t0 = 0) that start handle is zero, a zero derivative that
 * would leave the extruded face without a normal there, so instead its length is chosen by golden-section search to
 * minimise the deviation (kept at least MIN_EDGE_LENGTH).
 *
 * @param {number} rb - mm
 * @param {number} t0 - radians (>= 0)
 * @param {number} t1 - radians (> t0)
 * @returns {number[][]} [4, 2] control points
 *
 * @example involuteBezier(2, 0.5, 1)[0] // [2.2346, 0.0813] (= P(0.5))
 * @example involuteBezier(2, 0, 0.5)[1][1] // 0 (cusp handle is radial, along +x)
 */
function involuteBezier(rb, t0, t1) {
  const point = t => [rb * (Math.cos(t) + t * Math.sin(t)), rb * (Math.sin(t) - t * Math.cos(t))];
  const withHandles = (l0, l1) => {
    const p0 = point(t0), p3 = point(t1);
    return [p0, [p0[0] + l0 * Math.cos(t0), p0[1] + l0 * Math.sin(t0)],
      [p3[0] - l1 * Math.cos(t1), p3[1] - l1 * Math.sin(t1)], p3];
  };
  const end = (rb * t1 * (t1 - t0)) / 3;
  if (t0 > 0) return withHandles((rb * t0 * (t1 - t0)) / 3, end);
  const deviation = l0 => involuteDeviation(rb, withHandles(l0, end));
  let lo = 0, hi = end;  // the best cusp handle is far shorter than the end handle (~1-4 % of it in practice)
  for (let i = 0; i < GOLDEN_STEPS; i++) {
    const a = hi - GOLDEN * (hi - lo), b = lo + GOLDEN * (hi - lo);
    if (deviation(a) < deviation(b)) hi = b;
    else lo = a;
  }
  return withHandles(Math.max(MIN_EDGE_LENGTH, (lo + hi) / 2), end);
}

/**
 * Pure function. Largest distance from sampled points of a Bézier to the unrotated involute of base radius rb, using
 * the exact parallel-involute distance r_b·|θ - inv(t(r))| (see file header). Points inside the base circle count
 * their distance to the involute's start (rb, 0).
 *
 * @param {number} rb - mm
 * @param {number[][]} pts - [4, 2] Bézier control points
 * @returns {number} mm
 *
 * @example involuteDeviation(2, involuteBezier(2, 0.5, 0.6)) // ~2.9e-7 (short piece, almost exact)
 */
function involuteDeviation(rb, pts) {
  let worst = 0;
  for (let i = 1; i < DEVIATION_SAMPLES; i++) {
    const [x, y] = bezierAt(pts, i / DEVIATION_SAMPLES);
    const r = Math.hypot(x, y);
    const d = r < rb ? Math.hypot(x - rb, y) : rb * Math.abs(Math.atan2(y, x) - rollToInvolute(rollAtRadius(rb, r)));
    worst = Math.max(worst, d);
  }
  return worst;
}

// ---------------------------------------------------------------------------------------------------------------------
// Edges

/**
 * Pure function. Edge constructors (see the file header for the edge shapes).
 *
 * @example lineEdge([0, 0], [1, 0]) // {type: "line", a: [0, 0], b: [1, 0], src: "gear"}
 * @example arcEdge([0, 0], 2, 0, Math.PI) // {type: "arc", c: [0, 0], r: 2, a0: 0, sweep: π, src: "gear"}
 * @example bezierEdge([[0, 0], [1, 1], [2, 1], [3, 0]]).type // "bezier"
 */
function lineEdge(a, b) {
  return {type: "line", a, b, src: SRC};
}

/** Pure function. Arc edge, see lineEdge. @example arcEdge([0, 0], 1, 0, 1).r // 1 */
function arcEdge(c, r, a0, sweep) {
  return {type: "arc", c, r, a0, sweep, src: SRC};
}

/** Pure function. Bézier edge from [4, 2] control points, see lineEdge. @example bezierEdge([[0, 0], [1, 1], [2, 1], [3, 0]]).pts.length // 4 */
function bezierEdge(pts) {
  return {type: "bezier", pts, src: SRC};
}

/**
 * Pure function. Rotate a point [x, y] about the origin by angle radians (CCW).
 *
 * @example rotatePoint([1, 0], Math.PI / 2) // [~0, 1]
 */
function rotatePoint([x, y], angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [c * x - s * y, s * x + c * y];
}

/**
 * Pure function. An edge rotated about the origin by angle radians.
 *
 * @example rotateEdge(arcEdge([1, 0], 1, 0, 1), Math.PI).a0 // π
 * @example rotateEdge(lineEdge([1, 0], [2, 0]), Math.PI / 2).b // [~0, 2]
 */
function rotateEdge(e, angle) {
  if (e.type === "line") return lineEdge(rotatePoint(e.a, angle), rotatePoint(e.b, angle));
  if (e.type === "arc") return arcEdge(rotatePoint(e.c, angle), e.r, e.a0 + angle, e.sweep);
  if (e.type === "bezier") return bezierEdge(e.pts.map(p => rotatePoint(p, angle)));
  throw new Error(`Cannot rotate gear edge type ${e.type}`);
}

/**
 * Pure function. An edge mirrored across the x axis and reversed (so a mirrored loop keeps its orientation).
 *
 * @example mirrorEdge(lineEdge([1, 1], [2, 2])) // line from [2, -2] to [1, -1]
 * @example mirrorEdge(arcEdge([0, 0], 1, 0.1, 0.5)) // arc a0 -0.6, sweep 0.5 (from (cos -0.6, sin -0.6) to angle -0.1)
 */
function mirrorEdge(e) {
  const m = ([x, y]) => [x, -y];
  if (e.type === "line") return lineEdge(m(e.b), m(e.a));
  if (e.type === "arc") return arcEdge(m(e.c), e.r, -(e.a0 + e.sweep), e.sweep);
  if (e.type === "bezier") return bezierEdge(e.pts.map(m).reverse());
  throw new Error(`Cannot mirror gear edge type ${e.type}`);
}

/**
 * Pure function. Start or end point of a line, arc or Bézier edge.
 *
 * @example edgeEnd(arcEdge([0, 0], 1, 0, Math.PI / 2)) // [~0, 1]
 * @example edgeStart(lineEdge([1, 2], [3, 4])) // [1, 2]
 */
function edgeStart(e) {
  if (e.type === "line") return e.a;
  if (e.type === "bezier") return e.pts[0];
  return [e.c[0] + e.r * Math.cos(e.a0), e.c[1] + e.r * Math.sin(e.a0)];
}

/** Pure function. End point of an edge, see edgeStart. @example edgeEnd(lineEdge([1, 2], [3, 4])) // [3, 4] */
function edgeEnd(e) {
  if (e.type === "line") return e.b;
  if (e.type === "bezier") return e.pts[3];
  const a = e.a0 + e.sweep;
  return [e.c[0] + e.r * Math.cos(a), e.c[1] + e.r * Math.sin(a)];
}

/**
 * Pure function. A loop with every joint made exact: at each joint the arc's computed point (arcs cannot move) or
 * else the previous edge's end is copied into the line/Bézier end points that meet there. Throws when a joint is open
 * by more than MIN_EDGE_LENGTH, which would be a construction bug, never hidden.
 *
 * @param {Object[]} edges - Directed edges in loop order
 * @returns {Object[]} new edges, same geometry within MIN_EDGE_LENGTH, each end equal to the next start
 *
 * @example joinLoop([lineEdge([0, 0], [1, 0]), lineEdge([1, 1e-12], [0, 1]), lineEdge([0, 1], [0, 0])])[1].a // [1, 0]
 */
function joinLoop(edges) {
  const out = edges.map(e => ({...e, ...(e.type === "bezier" ? {pts: [...e.pts]} : {})}));
  for (let i = 0; i < out.length; i++) {
    const e = out[i], next = out[(i + 1) % out.length];
    const end = edgeEnd(e), start = edgeStart(next);
    if (Math.hypot(end[0] - start[0], end[1] - start[1]) > MIN_EDGE_LENGTH) {
      throw new Error(`Gear outline has a gap at edge ${i} (${end} vs ${start})`);
    }
    const joint = next.type === "arc" ? start : end;
    if (e.type === "line") e.b = [...joint];
    if (e.type === "bezier") e.pts[3] = [...joint];
    if (next.type === "line") next.a = [...joint];
    if (next.type === "bezier") next.pts[0] = [...joint];
  }
  return out;
}

/**
 * Pure function. Signed area of a closed loop of edges (positive when counter-clockwise), exact for every edge type:
 * Green's theorem ½∮(x dy - y dx); for a cubic Bézier the integrand is a degree-5 polynomial, so 3-point
 * Gauss-Legendre is exact.
 *
 * @param {Object[]} edges
 * @returns {number} mm²
 *
 * @example loopArea([lineEdge([0, 0], [2, 0]), lineEdge([2, 0], [2, 1]), lineEdge([2, 1], [0, 0])]) // 1
 * @example loopArea([arcEdge([0, 0], 1, 0, Math.PI), lineEdge([-1, 0], [1, 0])]) // π/2
 */
function loopArea(edges) {
  const gauss = [[-Math.sqrt(3 / 5), 5 / 9], [0, 8 / 9], [Math.sqrt(3 / 5), 5 / 9]];
  let twice = 0;
  for (const e of edges) {
    if (e.type === "line") twice += e.a[0] * e.b[1] - e.b[0] * e.a[1];
    else if (e.type === "arc") {
      const s = edgeStart(e), f = edgeEnd(e);
      twice += e.c[0] * (f[1] - s[1]) - e.c[1] * (f[0] - s[0]) + e.r * e.r * e.sweep;
    } else if (e.type === "bezier") {
      for (const [x, w] of gauss) {
        const t = (x + 1) / 2;
        const [px, py] = bezierAt(e.pts, t), [dx, dy] = bezierDerivative(e.pts, t);
        twice += (w / 2) * (px * dy - py * dx);
      }
    } else throw new Error(`Cannot measure gear edge type ${e.type}`);
  }
  return twice / 2;
}

/**
 * Pure function. Point on a cubic Bézier.
 *
 * @param {number[][]} p - [4, 2] control points
 * @param {number} t - 0..1
 * @returns {number[]} [x, y]
 *
 * @example bezierAt([[0, 0], [1, 0], [2, 0], [3, 0]], 0.5) // [1.5, 0]
 */
function bezierAt(p, t) {
  const s = 1 - t, w = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
  return [0, 1].map(k => w[0] * p[0][k] + w[1] * p[1][k] + w[2] * p[2][k] + w[3] * p[3][k]);
}

/**
 * Pure function. Derivative d/dt of a cubic Bézier.
 *
 * @param {number[][]} p - [4, 2] control points
 * @param {number} t - 0..1
 * @returns {number[]} [dx, dy]
 *
 * @example bezierDerivative([[0, 0], [1, 0], [2, 0], [3, 0]], 0.3) // [3, 0]
 */
function bezierDerivative(p, t) {
  const s = 1 - t, w = [3 * s * s, 6 * s * t, 3 * t * t];
  return [0, 1].map(k => w[0] * (p[1][k] - p[0][k]) + w[1] * (p[2][k] - p[1][k]) + w[2] * (p[3][k] - p[2][k]));
}

/**
 * Pure function. Polyline of one edge without its end point (so consecutive edges chain without repeats).
 *
 * @param {Object} e - line, arc or bezier edge
 * @returns {number[][]} [N, 2]
 *
 * @example edgePolyline(lineEdge([0, 0], [1, 0])) // [[0, 0]]
 * @example edgePolyline(arcEdge([0, 0], 1, 0, Math.PI / 2)).length // 45 (2° steps)
 */
function edgePolyline(e) {
  if (e.type === "line") return [e.a];
  if (e.type === "bezier") {
    return Array.from({length: POLYLINE_BEZIER_SEGMENTS}, (_, i) => bezierAt(e.pts, i / POLYLINE_BEZIER_SEGMENTS));
  }
  const n = Math.max(1, Math.ceil(Math.abs(e.sweep) / POLYLINE_ARC_STEP));
  return Array.from({length: n}, (_, i) => {
    const a = e.a0 + (e.sweep * i) / n;
    return [e.c[0] + e.r * Math.cos(a), e.c[1] + e.r * Math.sin(a)];
  });
}

/**
 * Pure function. Throws a readable error for gear parameters the geometry cannot represent.
 *
 * @param {{module: number, teeth: number, pressureAngle: number, clearance: number, backlash: number}} p
 * @returns {void}
 *
 * @example checkParams({module: 2, teeth: 20, pressureAngle: 20, clearance: 0.25, backlash: 0}) // undefined
 * @example checkParams({module: 2, teeth: 2, pressureAngle: 20, clearance: 0.25, backlash: 0}) // throws
 */
function checkParams({module, teeth, pressureAngle, clearance, backlash}) {
  if (!(module > 0) || !Number.isFinite(module)) throw new Error(`Gear module must be a positive number, got ${module}`);
  if (!Number.isInteger(teeth) || teeth < MIN_TEETH) {
    throw new Error(`Gear teeth must be a whole number >= ${MIN_TEETH}, got ${teeth}`);
  }
  if (!(pressureAngle > 0 && pressureAngle < MAX_PRESSURE_ANGLE_DEG)) {
    throw new Error(`Gear pressure angle must be between 0° and ${MAX_PRESSURE_ANGLE_DEG}° (exclusive), got ${pressureAngle}`);
  }
  if (!Number.isFinite(clearance)) throw new Error(`Gear clearance must be a number, got ${clearance}`);
  if (!Number.isFinite(backlash)) throw new Error(`Gear backlash must be a number, got ${backlash}`);
}

/** Pure function. Degrees to radians. @example degToRad(180) // 3.141592653589793 */
function degToRad(deg) {
  return (deg * Math.PI) / 180;
}
