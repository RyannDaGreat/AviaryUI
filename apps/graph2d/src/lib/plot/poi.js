/**
 * Points of interest (roots, extrema, axis intercepts) and intersections of plotted curves.
 *
 * Explicit curves are analysed on the function itself: sign changes refined with Brent (findRoot, which rejects
 * poles), extrema where the sampled slope changes sign refined with Brent's minimiser, and tangent roots (y = x^2) as
 * extrema whose value is zero. Other curves are analysed on their plotted polylines, refined by Newton's method on
 * their defining residuals F(x, y) = 0 where those exist.
 */
import { findRoot, minimize, maximize } from '../math/numeric.js';
import { viewScale, swapView, polylineIntersections, dedupePoints } from './geometry.js';
import { plotExplicit, gridPoints } from './explicit.js';
import { plotParametric } from './parametric.js';
import { plotImplicit } from './implicit.js';

const DEDUPE_PX = 1; // points of the same kind closer than this on screen are one point
const EXTREMUM_JUMP_PX = 2; // a refined extremum this far above/below its samples is a pole, not an extremum
const TANGENT_ROOT_PX = 1e-6; // an extremum within this many px of zero is a tangent root (double root)
const BUCKET_PX = 8; // grid bucket size for polyline intersection
const NEWTON_STEPS = 8; // Newton converges quadratically from a sub-pixel start; more steps mean it is not converging
const NEWTON_MAX_MOVE_PX = 2; // a Newton result farther than this from the plotted crossing is a different solution
const RUN_LINK_PX = 12; // points this close on screen are linked into one cluster
const RUN_MIN_POINTS = 3; // a cluster of this many linked points is two curves lying on each other (a region's edge on its own curve or on an axis), not isolated crossings
const FD_STEP_PX = 1e-3; // finite-difference step for Newton's Jacobian, in px

/**
 * Pure function (if the spec's functions are pure). Plots any spec: explicit ({f}), parametric ({fx, fy}) or implicit
 * ({conds}).
 *
 * @param {object} spec
 * @param {object} view
 * @returns {{lines: Float64Array[], fills?: Float64Array[]}}
 *
 * @example plotSpec({fx: (t) => t, fy: (t) => t, tmin: 0, tmax: 1}, {xmin: 0, xmax: 1, ymin: 0, ymax: 1, width: 10, height: 10}).lines.length // 1
 */
export function plotSpec(spec, view) {
  if (spec.f) return plotExplicit(spec, view);
  if (spec.fx) return plotParametric(spec, view);
  return plotImplicit(spec, view);
}

/**
 * Pure function (if the spec's functions are pure). Points of interest inside the view.
 * Explicit y = f(x): kinds 'root' | 'max' | 'min' | 'yintercept'. For x = f(y) the roles swap: 'root' is a zero of
 * f (on the y axis), 'max'/'min' are extremes of x, and the intercept with y = 0 is an 'xintercept'.
 * Parametric and implicit: axis intercepts 'xintercept' | 'yintercept' from the polylines (refined for implicit).
 *
 * @param {object} spec
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number, width: number, height: number}} view
 * @param {{lines: Float64Array[]}} [geom] - the spec's plotted geometry, to avoid recomputing it
 * @returns {Array<{x: number, y: number, kind: string}>}
 *
 * @example
 * findPointsOfInterest({f: (x) => x * x - 1}, {xmin: -2, xmax: 2, ymin: -2, ymax: 2, width: 400, height: 400})
 * // [{x: -1, y: 0, kind: 'root'}, {x: 1, y: 0, kind: 'root'}, {x: 0, y: -1, kind: 'min'}, {x: 0, y: -1, kind: 'yintercept'}]
 */
export function findPointsOfInterest(spec, view, geom = null) {
  const scale = viewScale(view);
  let pts;
  if (spec.f && spec.axis === 'y') {
    pts = withoutRootRuns(explicitPoints(spec.f, spec.domain, swapView(view)).map((p) => ({
      x: p.y, y: p.x, kind: p.kind === 'yintercept' ? 'xintercept' : p.kind,
    })), scale);
  } else if (spec.f) pts = withoutRootRuns(explicitPoints(spec.f, spec.domain, view), scale);
  else pts = dropCoincident(axisIntercepts((geom || plotSpec(spec, view)).lines, residualOf(spec), view), scale);
  return dedupePoints(pts.filter((p) => inView(p, view)), scale, DEDUPE_PX);
}

/**
 * Pure function. The points without those in dense chains. Where two plotted curves lie on each other (a region's edge
 * on the curve it bounds, or on an axis) the polylines "cross" at every vertex; such a run is not a set of points of
 * interest. Points closer than RUN_LINK_PX on screen are linked, and a linked cluster of RUN_MIN_POINTS or more is dropped.
 *
 * @param {Array<{x: number, y: number, kind?: string}>} points
 * @param {{kx: number, ky: number}} scale - pixels per world unit
 * @returns {Array<{x: number, y: number, kind?: string}>}
 * @example dropCoincident([{x: 0, y: 0}, {x: 0.1, y: 0}, {x: 0.2, y: 0}, {x: 5, y: 5}], {kx: 10, ky: 10}) // [{x: 5, y: 5}]
 * @example dropCoincident([{x: 0, y: 0}, {x: 0.5, y: 0}], {kx: 10, ky: 10}) // both kept: two close points are a graze, not a run
 */
export function dropCoincident(points, scale) {
  const order = points.map((_, i) => i).sort((i, j) => points[i].x - points[j].x);
  const parent = points.map((_, i) => i);
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  const near = (a, b) => Math.hypot((a.x - b.x) * scale.kx, (a.y - b.y) * scale.ky) <= RUN_LINK_PX;
  for (let a = 0; a < order.length; a++) {
    for (let b = a + 1; b < order.length && (points[order[b]].x - points[order[a]].x) * scale.kx <= RUN_LINK_PX; b++) {
      if (near(points[order[a]], points[order[b]])) parent[root(order[a])] = root(order[b]);
    }
  }
  const size = new Map();
  for (let i = 0; i < points.length; i++) size.set(root(i), (size.get(root(i)) || 0) + 1);
  return points.filter((_, i) => size.get(root(i)) < RUN_MIN_POINTS);
}

/**
 * Pure function. The points without dense chains of roots: y = 0 (or y = a x with a = 0) has a root at every sample,
 * and a line of grey dots along the axis tells the user nothing. Other kinds are kept.
 *
 * @param {Array<{x: number, y: number, kind: string}>} points
 * @param {{kx: number, ky: number}} scale - pixels per world unit
 * @returns {Array<{x: number, y: number, kind: string}>}
 * @example withoutRootRuns([{x: 0, y: 0, kind: 'root'}, {x: 0.1, y: 0, kind: 'root'}, {x: 0.2, y: 0, kind: 'root'}, {x: 0, y: 1, kind: 'max'}], {kx: 10, ky: 10}) // [{x: 0, y: 1, kind: 'max'}]
 * @example withoutRootRuns([{x: -1, y: 0, kind: 'root'}, {x: 1, y: 0, kind: 'root'}], {kx: 10, ky: 10}) // both kept
 */
export function withoutRootRuns(points, scale) {
  const kept = new Set(dropCoincident(points.filter((p) => p.kind === 'root'), scale));
  return points.filter((p) => p.kind !== 'root' || kept.has(p));
}

/**
 * Pure function. Whether a point lies inside the view rectangle (edges included).
 *
 * @example inView({x: 0, y: 3}, {xmin: -1, xmax: 1, ymin: -1, ymax: 1}) // false
 */
function inView(p, view) {
  return p.x >= view.xmin && p.x <= view.xmax && p.y >= view.ymin && p.y <= view.ymax;
}

/**
 * Pure function (if f is pure). Roots, extrema and the y-intercept of y = f(x) over the view's x range.
 *
 * @param {(x: number) => number} f
 * @param {[number, number] | null | undefined} domain
 * @param {object} view
 * @returns {Array<{x: number, y: number, kind: string}>}
 *
 * @example explicitPoints((x) => x * x, null, {xmin: -1, xmax: 1, ymin: -1, ymax: 1, width: 100, height: 100})
 * // [{x: 0, y: 0, kind: 'min'}, {x: 0, y: 0, kind: 'root'}, {x: 0, y: 0, kind: 'yintercept'}] (x within 1e-8)
 */
export function explicitPoints(f, domain, view) {
  const lo = Math.max(view.xmin, domain ? domain[0] : -Infinity);
  const hi = Math.min(view.xmax, domain ? domain[1] : Infinity);
  if (!(lo <= hi)) return [];
  const { kx, ky } = viewScale(view);
  const xs = gridPoints(lo, hi, 1 / kx);
  const ys = xs.map(f);
  const out = zeros(f, xs, ys, ky, 'root');
  for (let i = 1; i + 1 < xs.length; i++) {
    const [a, b, c] = [ys[i - 1], ys[i], ys[i + 1]];
    if (!(Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c))) continue;
    const isMax = b > a && b > c, isMin = b < a && b < c;
    if (!isMax && !isMin) continue;
    const r = (isMax ? maximize : minimize)(f, xs[i - 1], xs[i + 1]);
    if (!(Math.abs(r.value - b) * ky < EXTREMUM_JUMP_PX)) continue;
    out.push({ x: r.x, y: r.value, kind: isMax ? 'max' : 'min' });
  }
  if (lo <= 0 && 0 <= hi && Number.isFinite(f(0))) out.push({ x: 0, y: f(0), kind: 'yintercept' });
  return out;
}

/**
 * Pure function (if h is pure). Zeros of h on sampled points xs (values ys): sign changes refined by Brent (poles
 * rejected) and tangent zeros found as local extrema of the samples whose refined value is within TANGENT_ROOT_PX.
 * Points are (x, 0) for kind 'root'; for 'intersection' the caller maps x to its point.
 *
 * @param {(x: number) => number} h
 * @param {number[]} xs
 * @param {number[]} ys
 * @param {number} ky - px per unit of h
 * @param {string} kind
 * @returns {Array<{x: number, y: number, kind: string}>}
 *
 * @example zeros((x) => x - 0.5, [0, 1], [-0.5, 0.5], 100, 'root') // [{x: 0.5, y: 0, kind: 'root'}]
 */
export function zeros(h, xs, ys, ky, kind) {
  const out = [];
  for (let i = 0; i < xs.length; i++) {
    if (ys[i] === 0) out.push({ x: xs[i], y: 0, kind });
    if (i + 1 < xs.length && Math.sign(ys[i]) * Math.sign(ys[i + 1]) < 0) {
      const r = findRoot(h, xs[i], xs[i + 1]);
      if (r !== null) out.push({ x: r, y: 0, kind });
    }
    if (i === 0 || i + 1 >= xs.length) continue;
    const [a, b, c] = [Math.abs(ys[i - 1]), Math.abs(ys[i]), Math.abs(ys[i + 1])];
    if (!(b < a && b < c) || Math.sign(ys[i - 1]) !== Math.sign(ys[i + 1]) || Math.sign(ys[i]) !== Math.sign(ys[i + 1])) continue;
    const r = minimize((x) => Math.abs(h(x)), xs[i - 1], xs[i + 1]);
    if (Math.abs(r.value) * ky < TANGENT_ROOT_PX) out.push({ x: r.x, y: 0, kind });
  }
  return out;
}

/**
 * Pure function. The residual R(x, y) whose zero set is the spec's curve, or null when there is none (parametric
 * curves, or implicit specs with several conditions).
 *
 * @example residualOf({f: (x) => x * x})(2, 4) // 0
 */
export function residualOf(spec) {
  if (spec.f) return spec.axis === 'y' ? (x, y) => x - spec.f(y) : (x, y) => y - spec.f(x);
  if (spec.conds && spec.conds.length === 1) return spec.conds[0].F;
  return null;
}

/**
 * Pure function (if R is pure). Where polylines cross the axes: 'yintercept' at x = 0, 'xintercept' at y = 0,
 * refined along the axis by Brent on the residual R when given.
 *
 * @param {Float64Array[]} lines
 * @param {((x: number, y: number) => number) | null} R
 * @param {object} view
 * @returns {Array<{x: number, y: number, kind: string}>}
 *
 * @example axisIntercepts([Float64Array.of(-1, 1, 1, 3)], null, {xmin: -5, xmax: 5, ymin: -5, ymax: 5, width: 100, height: 100})
 * // [{x: 0, y: 2, kind: 'yintercept'}]
 */
export function axisIntercepts(lines, R, view) {
  const { kx, ky } = viewScale(view);
  const out = [];
  for (const l of lines) {
    for (let i = 0; i + 3 < l.length; i += 2) {
      const [x0, y0, x1, y1] = [l[i], l[i + 1], l[i + 2], l[i + 3]];
      if (x0 === 0 || Math.sign(x0) * Math.sign(x1) < 0) {
        const y = y0 + (y1 - y0) * (x0 / (x0 - x1) || 0);
        out.push({ x: 0, y: R ? refineOnAxis((t) => R(0, t), y, 2 / ky) : y, kind: 'yintercept' });
      }
      if (y0 === 0 || Math.sign(y0) * Math.sign(y1) < 0) {
        const x = x0 + (x1 - x0) * (y0 / (y0 - y1) || 0);
        out.push({ x: R ? refineOnAxis((t) => R(t, 0), x, 2 / kx) : x, y: 0, kind: 'xintercept' });
      }
    }
  }
  return out;
}

/**
 * Pure function (if g is pure). A root of g within `radius` of the estimate t, or t itself when g has no sign change
 * there.
 *
 * @example refineOnAxis((t) => t * t - 2, 1.41, 0.01) // 1.4142135623730951
 */
function refineOnAxis(g, t, radius) {
  const r = findRoot(g, t - radius, t + radius);
  return r === null ? t : r;
}

/**
 * Pure function (if the specs' functions are pure). Intersections of two curves inside the view. Two explicit curves
 * over the same axis are solved on f - g directly; any other pair is intersected on the plotted polylines and refined
 * by Newton's method when both curves have residuals.
 *
 * @param {object} a - spec
 * @param {object} b - spec
 * @param {object} view
 * @param {{lines: Float64Array[]}} [geomA] - plotted geometry of a (computed when absent)
 * @param {{lines: Float64Array[]}} [geomB]
 * @returns {Array<{x: number, y: number, kind: 'intersection'}>}
 *
 * @example
 * findIntersections({f: (x) => x}, {f: (x) => -x}, {xmin: -1, xmax: 1, ymin: -1, ymax: 1, width: 100, height: 100})
 * // [{x: 0, y: 0, kind: 'intersection'}]
 */
export function findIntersections(a, b, view, geomA = null, geomB = null) {
  const scale = viewScale(view);
  let pts;
  if (a.f && b.f && (a.axis || 'x') === (b.axis || 'x')) {
    const swap = a.axis === 'y';
    pts = explicitIntersections(a, b, swap ? swapView(view) : view);
    if (swap) pts = pts.map((p) => ({ x: p.y, y: p.x, kind: p.kind }));
  } else {
    const la = (geomA || plotSpec(a, view)).lines, lb = (geomB || plotSpec(b, view)).lines;
    const raw = polylineIntersections(la, lb, BUCKET_PX / scale.kx, BUCKET_PX / scale.ky);
    const Ra = residualOf(a), Rb = residualOf(b);
    pts = dropCoincident(raw, scale).map((p) => ({ ...(Ra && Rb ? newton2(Ra, Rb, p, scale) : p), kind: 'intersection' }));
  }
  return dedupePoints(pts.filter((p) => inView(p, view)), scale, DEDUPE_PX);
}

/**
 * Pure function (if the functions are pure). Intersections of y = f(x) and y = g(x) as zeros of f - g.
 *
 * @example explicitIntersections({f: (x) => x * x}, {f: () => 1}, {xmin: -2, xmax: 2, ymin: -2, ymax: 2, width: 100, height: 100})
 * // [{x: -1, y: 1, kind: 'intersection'}, {x: 1, y: 1, kind: 'intersection'}]
 */
export function explicitIntersections(a, b, view) {
  const lo = Math.max(view.xmin, a.domain ? a.domain[0] : -Infinity, b.domain ? b.domain[0] : -Infinity);
  const hi = Math.min(view.xmax, a.domain ? a.domain[1] : Infinity, b.domain ? b.domain[1] : Infinity);
  if (!(lo <= hi)) return [];
  const { kx, ky } = viewScale(view);
  const h = (x) => a.f(x) - b.f(x);
  const xs = gridPoints(lo, hi, 1 / kx);
  return zeros(h, xs, xs.map(h), ky, 'intersection')
    .map((p) => ({ x: p.x, y: a.f(p.x), kind: 'intersection' }))
    .filter((p) => Number.isFinite(p.y));
}

/**
 * Pure function (if Ra and Rb are pure). Newton's method on Ra = Rb = 0 from p with a finite-difference Jacobian;
 * returns p unchanged unless it converges within NEWTON_MAX_MOVE_PX of p.
 *
 * @example newton2((x, y) => x - y, (x, y) => x + y - 2, {x: 1.01, y: 0.98}, {kx: 100, ky: 100}) // {x: 1, y: 1}
 */
export function newton2(Ra, Rb, p, scale) {
  const hx = FD_STEP_PX / scale.kx, hy = FD_STEP_PX / scale.ky;
  let { x, y } = p;
  for (let i = 0; i < NEWTON_STEPS; i++) {
    const fa = Ra(x, y), fb = Rb(x, y);
    const ax = (Ra(x + hx, y) - fa) / hx, ay = (Ra(x, y + hy) - fa) / hy;
    const bx = (Rb(x + hx, y) - fb) / hx, by = (Rb(x, y + hy) - fb) / hy;
    const det = ax * by - ay * bx;
    if (!Number.isFinite(det) || det === 0) return p;
    const dx = (fa * by - fb * ay) / det, dy = (ax * fb - bx * fa) / det;
    x -= dx;
    y -= dy;
    if (Math.hypot(dx * scale.kx, dy * scale.ky) < 1e-9) break; // converged far below a pixel
  }
  const moved = Math.hypot((x - p.x) * scale.kx, (y - p.y) * scale.ky);
  return moved < NEWTON_MAX_MOVE_PX && Number.isFinite(x + y) ? { x, y } : p;
}
