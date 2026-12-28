/**
 * Explicit curves y = f(x) (or x = f(y)) and the inequalities y op f(x).
 *
 * Algorithm: one sample per CSS pixel on a world-aligned grid (stable while panning), then recursive bisection of each
 * pixel column where the midpoint leaves the chord by more than FLAT_TOL_PX. Undefined edges are found by bisection to
 * sub-nanopixel precision (so y = sqrt(x) reaches (0, 0)). Steep segments are tested for jumps by bisecting towards the
 * larger rise: a jump keeps its height down to float precision (tan, floor, 1/x), a continuous rise shrinks. Columns
 * that do not settle within COLUMN_BUDGET evaluations (sin(1/x) near 0) keep their zigzag, which draws a dense band.
 */
import { viewScale, expandedBox, swapView, swapXY, clipPolyline, clampPolylineY, ccwRing } from './geometry.js';

const FLAT_TOL_PX = 0.2; // max distance of a midpoint from its chord before a column is subdivided (sub-pixel smooth)
const MAX_DEPTH = 10; // ~2^-10 px columns: far below anything visible
// Columns are split at this irrational fraction, not at 1/2: a pixel grid and its dyadic midpoints are round numbers in
// world space and alias exactly with round frequencies (sin(1000x) at 0.0125 px steps looks like a slow, smooth wave).
const SPLIT = Math.SQRT2 - 1;
const COLUMN_BUDGET = 40; // performance budget (explicit <= 3 ms smooth, <= 10 ms pathological at 1600 px): evaluations per pixel column
const JUMP_PX = 2; // a final segment rising more than this is checked for a jump
const EDGE_TOL_PX = 1e-9; // undefined-edge bisection stops at this column width: sqrt(1 - x^2) then ends within 1e-3 px of y = 0
const JUMP_STEPS = 64; // halvings of a <= 1 px interval reach float adjacency well before this
const SPIKE_PX = 3; // interval bounds poking this far past a column's chord reveal a spike narrower than a pixel
export const CLIP_MARGIN = 0.5; // lines are clipped to the view grown by this fraction (room for panning and wide strokes)

/**
 * Pure function (if f and fi are pure). Plots y = f(x) (axis 'x') or x = f(y) (axis 'y') and, for an inequality,
 * the region between the curve and the view edge.
 *
 * @param {{f: (v: number) => number, fi?: Function, axis?: 'x' | 'y', domain?: [number, number] | null,
 *          ineq?: '<' | '<=' | '>' | '>=' | null}} spec
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number, width: number, height: number}} view
 * @returns {{lines: Float64Array[], fills: Float64Array[]}} world-coordinate polylines and counter-clockwise rings
 *
 * @example
 * plotExplicit({f: (x) => 2 * x}, {xmin: -1, xmax: 1, ymin: -1, ymax: 1, width: 4, height: 4}).lines
 * // [Float64Array [-1, -2, -0.5, -1, 0, 0, 0.5, 1, 1, 2]] (clipped to the view grown by CLIP_MARGIN)
 */
export function plotExplicit({ f, fi = null, axis = 'x', domain = null, ineq = null }, view) {
  const v = axis === 'y' ? swapView(view) : view;
  const pieces = sampleExplicit(f, fi, v, domain);
  const box = expandedBox(v, CLIP_MARGIN);
  let lines = pieces.flatMap((p) => clipPolyline(p, box));
  let fills = ineq ? pieces.map((p) => fillUnderOrOver(p, ineq[0] === '>', box)) : [];
  if (axis === 'y') {
    lines = lines.map(swapXY);
    fills = fills.map((r) => ccwRing(swapXY(r)));
  }
  return { lines, fills };
}

/**
 * Pure function. The fill ring between a curve piece and the top (above = true) or bottom of a box.
 *
 * @param {number[]} piece - [x0, y0, ...] increasing in x
 * @param {boolean} above
 * @param {{ymin: number, ymax: number}} box
 * @returns {Float64Array} counter-clockwise ring
 *
 * @example fillUnderOrOver([0, 0, 1, 1], false, {ymin: -1, ymax: 2}) // Float64Array [1, -1, 1, 1, 0, 0, 0, -1] (CCW)
 */
export function fillUnderOrOver(piece, above, box) {
  const edge = above ? box.ymax : box.ymin;
  const ring = clampPolylineY(piece, box.ymin, box.ymax);
  ring.push(ring[ring.length - 2], edge, ring[0], edge);
  return ccwRing(ring);
}

/**
 * Pure function (if f and fi are pure). Samples y = f(x) over the view into continuous pieces: each piece is a flat
 * [x, y, ...] array increasing in x that never crosses a jump, pole or undefined gap. Points may lie far outside the
 * view vertically; callers clip.
 *
 * @param {(x: number) => number} f
 * @param {Function | null} fi - optional interval version (lo, hi) -> {lo, hi, def, some, cont}
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number, width: number, height: number}} view
 * @param {[number, number] | null} domain - optional restriction of x
 * @returns {number[][]}
 *
 * @example
 * sampleExplicit((x) => 1 / x, null, {xmin: -1, xmax: 1, ymin: -1, ymax: 1, width: 4, height: 4}, null).length // 2
 */
export function sampleExplicit(f, fi, view, domain) {
  const lo = Math.max(view.xmin, domain ? domain[0] : -Infinity);
  const hi = Math.min(view.xmax, domain ? domain[1] : Infinity);
  if (!(lo <= hi)) return [];
  const { kx, ky } = viewScale(view);
  const box = expandedBox(view, CLIP_MARGIN);
  const c = { f, fi, kx, ky, ylo: box.ymin, yhi: box.ymax, vlo: view.ymin, vhi: view.ymax, pieces: [], cur: null, evals: 0, budgetEnd: 0 };
  const xs = gridPoints(lo, hi, 1 / kx);
  let xa = xs[0];
  let ya = f(xa);
  if (Number.isFinite(ya)) emit(c, xa, ya);
  for (let i = 1; i < xs.length; i++) {
    const xb = xs[i];
    const yb = f(xb);
    c.budgetEnd = c.evals + COLUMN_BUDGET;
    refine(c, xa, ya, xb, yb, 0);
    xa = xb;
    ya = yb;
  }
  endPiece(c);
  return c.pieces;
}

/**
 * Pure function. Sample positions covering [lo, hi]: both ends plus every multiple of `step` strictly between them.
 * Grid-aligned multiples keep the samples fixed in world space while the view pans.
 *
 * @param {number} lo
 * @param {number} hi
 * @param {number} step
 * @returns {number[]}
 *
 * @example gridPoints(0.25, 2.5, 1) // [0.25, 1, 2, 2.5]
 */
export function gridPoints(lo, hi, step) {
  const xs = [lo];
  for (let k = Math.floor(lo / step) + 1; k * step < hi; k++) if (k * step > lo) xs.push(k * step);
  if (hi > lo) xs.push(hi);
  return xs;
}

/**
 * Command (appends to the sampler state `c`). Adds a point to the current piece, starting one if needed.
 */
function emit(c, x, y) {
  if (!c.cur) c.cur = [];
  c.cur.push(x, y);
}

/**
 * Command (mutates the sampler state `c`). Ends the current piece; pieces of fewer than 2 points are dropped.
 */
function endPiece(c) {
  if (c.cur && c.cur.length >= 4) c.pieces.push(c.cur);
  c.cur = null;
}

/**
 * Command (mutates the sampler state `c`: appends points, ends pieces, counts evaluations). Emits the curve on
 * (a, b]. Invariant: if fa is finite, the point (a, fa) is already the last point of the current piece.
 */
function refine(c, a, fa, b, fb, depth) {
  const okA = Number.isFinite(fa);
  const okB = Number.isFinite(fb);
  const canSplit = depth < MAX_DEPTH && c.evals < c.budgetEnd;
  if (!okA && !okB) {
    if (canSplit && c.fi && c.fi(a, b).some) split(c, a, fa, b, fb, depth);
    return;
  }
  if (okA !== okB) {
    const [d, fd] = domainEdge(c, okA ? a : b, okA ? fa : fb, okA ? b : a);
    if (okA) {
      refine(c, a, fa, d, fd, depth + 1);
      endPiece(c);
    } else {
      endPiece(c);
      emit(c, d, fd);
      refine(c, d, fd, b, fb, depth + 1);
    }
    return;
  }
  const offView = (fa > c.yhi && fb > c.yhi) || (fa < c.ylo && fb < c.ylo);
  if (offView && !(c.fi && canSplit && reachesView(c, a, b))) {
    emit(c, b, fb);
    return;
  }
  if (canSplit) {
    const m = a + SPLIT * (b - a);
    const fm = c.f(m);
    c.evals++;
    if (!Number.isFinite(fm) || chordDistancePx(a, fa, m, fm, b, fb, c.kx, c.ky) > FLAT_TOL_PX
      || (depth === 0 && c.fi && spikes(c, a, fa, b, fb))) {
      refine(c, a, fa, m, fm, depth + 1);
      refine(c, m, fm, b, fb, depth + 1);
      return;
    }
  }
  const steep = Math.abs(fb - fa) * c.ky > JUMP_PX;
  if (steep && c.evals < c.budgetEnd && !(c.fi && c.fi(a, b).cont)) {
    const jump = findJump(c, a, fa, b, fb);
    if (jump) {
      emit(c, jump[0], jump[1]);
      endPiece(c);
      emit(c, jump[2], jump[3]);
      if (jump[2] !== b) emit(c, b, fb);
      return;
    }
  }
  emit(c, b, fb);
}

/**
 * Command (mutates the sampler state `c`). Refines both halves of [a, b].
 */
function split(c, a, fa, b, fb, depth) {
  const m = (a + b) / 2;
  const fm = c.f(m);
  c.evals++;
  if (Number.isFinite(fm) && !Number.isFinite(fa)) {
    // A defined island inside an undefined column: start a piece at its left edge.
    const [d, fd] = domainEdge(c, m, fm, a);
    endPiece(c);
    emit(c, d, fd);
    refine(c, d, fd, m, fm, depth + 1);
  } else refine(c, a, fa, m, fm, depth + 1);
  refine(c, m, fm, b, fb, depth + 1);
}

/**
 * Near-pure function (counts evaluations in `c`). Bisects between a defined point d and an undefined point u down to
 * EDGE_TOL_PX and returns the last defined point.
 *
 * @returns {[number, number]} [x, f(x)] at the domain edge
 */
function domainEdge(c, d, fd, u) {
  const tol = EDGE_TOL_PX / c.kx;
  while (Math.abs(u - d) > tol) {
    const m = (d + u) / 2;
    if (m === d || m === u) break;
    const fm = c.f(m);
    c.evals++;
    if (Number.isFinite(fm)) [d, fd] = [m, fm];
    else u = m;
  }
  return [d, fd];
}

/**
 * Near-pure function (counts evaluations in `c`). Tests a steep segment for a jump by bisecting towards the half with
 * the larger rise. A continuous function's rise shrinks below JUMP_PX; a jump or pole keeps it to float precision.
 *
 * @returns {[number, number, number, number] | null} [xLeft, yLeft, xRight, yRight] around the jump, or null
 */
function findJump(c, a, fa, b, fb) {
  for (let i = 0; i < JUMP_STEPS; i++) {
    const m = (a + b) / 2;
    if (m === a || m === b) break;
    const fm = c.f(m);
    c.evals++;
    if (!Number.isFinite(fm)) return [a, fa, b, fb];
    const left = Math.abs(fm - fa);
    const right = Math.abs(fb - fm);
    if (Math.max(left, right) * c.ky <= JUMP_PX) return null;
    if (left >= right) [b, fb] = [m, fm];
    else [a, fa] = [m, fm];
  }
  return [a, fa, b, fb];
}

/**
 * Query (calls the interval function). Whether f may enter the visible y range somewhere on [a, b].
 */
function reachesView(c, a, b) {
  const r = c.fi(a, b);
  return r.some && r.hi >= c.vlo && r.lo <= c.vhi;
}

/**
 * Query (calls the interval function). Whether the interval bounds of f on [a, b] reach visibly past the chord inside
 * the view, i.e. a spike narrower than the column may hide there.
 */
function spikes(c, a, fa, b, fb) {
  const r = c.fi(a, b);
  if (!r.def || !r.cont) return false;
  const top = Math.min(r.hi, c.vhi) - Math.max(fa, fb);
  const bottom = Math.min(fa, fb) - Math.max(r.lo, c.vlo);
  const chordPx = Math.abs(fb - fa) * c.ky;
  return Math.max(top, bottom) * c.ky > Math.max(SPIKE_PX, 2 * chordPx);
}

/**
 * Pure function. Screen distance in pixels from the point (xm, ym) to the segment (xa, ya)-(xb, yb).
 *
 * @example chordDistancePx(0, 0, 0.5, 1, 1, 0, 100, 100) // 100
 */
export function chordDistancePx(xa, ya, xm, ym, xb, yb, kx, ky) {
  return segmentDistance((xm - xa) * kx, (ym - ya) * ky, (xb - xa) * kx, (yb - ya) * ky);
}

/**
 * Pure function. Distance from point p to the segment from the origin to q.
 *
 * @example segmentDistance(1, 1, 2, 0) // 1
 * @example segmentDistance(-3, 4, 2, 0) // 5 (beyond the start)
 */
export function segmentDistance(px, py, qx, qy) {
  const len2 = qx * qx + qy * qy;
  const t = len2 > 0 ? Math.min(1, Math.max(0, (px * qx + py * qy) / len2)) : 0;
  return Math.hypot(px - t * qx, py - t * qy);
}
