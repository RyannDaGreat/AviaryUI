/**
 * Parametric curves (x(t), y(t)), which also carry polar curves r(θ) as (r cos θ, r sin θ).
 *
 * Algorithm: uniform initial samples in t (more for long polar ranges), then recursive bisection of every interval
 * whose midpoint is more than FLAT_TOL_PX from the chord or turns by more than MAX_TURN. Undefined edges are bisected
 * to sub-nanopixel precision; long final segments are checked for jumps by bisecting towards the longer half (a jump
 * keeps its length to float precision, a continuous stretch shrinks).
 */
import { viewScale, expandedBox, clipPolyline } from './geometry.js';
import { segmentDistance, CLIP_MARGIN } from './explicit.js';

const MIN_SEGMENTS = 512; // initial t intervals: enough that the midpoint test cannot be fooled by a whole hidden loop
const SEGMENTS_PER_TURN = 128; // extra initial intervals per 2π of t, so 12π polar roses get as many per petal as 2π ones
const MAX_SEGMENTS = 16384; // performance budget (parametric <= 5 ms): cap on initial intervals for huge t ranges
const FLAT_TOL_PX = 0.2; // max distance of a midpoint from its chord, in px
const MAX_TURN = 0.15; // radians of turning allowed at a midpoint (smooth curvature for dashes and wide strokes)
const MIN_TURN_LEN_PX = 0.5; // shorter segments are not refined for turning (their angle is invisible)
// Intervals are split at this irrational fraction, not at 1/2, so round parameter steps cannot alias with round
// frequencies (the explicit plotter has the same rule).
const SPLIT = Math.SQRT2 - 1;
const MAX_DEPTH = 14; // 2^-14 of an initial interval: far below a pixel for any sensible curve
const SEGMENT_BUDGET = 64; // performance budget: evaluations per initial interval (dense pathological curves draw a band)
const JUMP_PX = 2; // a final segment longer than this is checked for a jump
const EDGE_STEPS = 48; // undefined-edge bisection: 2^-48 of an interval is below float precision for t near 1
const JUMP_STEPS = 64; // halvings of an interval reach float adjacency well before this

/**
 * Pure function (if fx and fy are pure). Plots the parametric curve (fx(t), fy(t)) for t in [tmin, tmax].
 *
 * @param {{fx: (t: number) => number, fy: (t: number) => number, tmin: number, tmax: number}} spec
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number, width: number, height: number}} view
 * @returns {{lines: Float64Array[]}}
 *
 * @example
 * plotParametric({fx: Math.cos, fy: Math.sin, tmin: 0, tmax: 2 * Math.PI},
 *   {xmin: -2, xmax: 2, ymin: -2, ymax: 2, width: 400, height: 400}).lines.length // 1 (a closed circle)
 */
export function plotParametric({ fx, fy, tmin, tmax }, view) {
  if (!(tmin <= tmax)) return { lines: [] };
  const { kx, ky } = viewScale(view);
  const box = expandedBox(view, CLIP_MARGIN);
  const c = { fx, fy, kx, ky, box, pieces: [], cur: null, evals: 0, budgetEnd: 0 };
  const turns = (tmax - tmin) / (2 * Math.PI);
  const n = Math.min(MAX_SEGMENTS, Math.max(MIN_SEGMENTS, Math.ceil(turns * SEGMENTS_PER_TURN)));
  const dt = (tmax - tmin) / n;
  let ta = tmin;
  let pa = [fx(ta), fy(ta)];
  if (finite(pa)) emit(c, pa);
  for (let i = 1; i <= n; i++) {
    const tb = i === n ? tmax : tmin + i * dt;
    const pb = [fx(tb), fy(tb)];
    c.budgetEnd = c.evals + SEGMENT_BUDGET;
    refine(c, ta, pa, tb, pb, 0);
    ta = tb;
    pa = pb;
  }
  endPiece(c);
  return { lines: c.pieces.flatMap((p) => clipPolyline(p, box)) };
}

/**
 * Pure function. Whether both coordinates of a point are finite numbers.
 *
 * @example finite([1, NaN]) // false
 */
function finite(p) {
  return Number.isFinite(p[0]) && Number.isFinite(p[1]);
}

/**
 * Command (appends to the sampler state `c`). Adds a point to the current piece, starting one if needed.
 */
function emit(c, p) {
  if (!c.cur) c.cur = [];
  c.cur.push(p[0], p[1]);
}

/**
 * Command (mutates the sampler state `c`). Ends the current piece; pieces of fewer than 2 points are dropped.
 */
function endPiece(c) {
  if (c.cur && c.cur.length >= 4) c.pieces.push(c.cur);
  c.cur = null;
}

/**
 * Near-pure function (counts evaluations in `c`). The curve point at t.
 */
function at(c, t) {
  c.evals++;
  return [c.fx(t), c.fy(t)];
}

/**
 * Pure function. Whether both points lie beyond the same side of the box (the segment between them is invisible).
 *
 * @example offBox([5, 0], [6, 1], {xmin: 0, xmax: 2, ymin: 0, ymax: 2}) // true
 */
function offBox(p, q, box) {
  return (p[0] > box.xmax && q[0] > box.xmax) || (p[0] < box.xmin && q[0] < box.xmin)
    || (p[1] > box.ymax && q[1] > box.ymax) || (p[1] < box.ymin && q[1] < box.ymin);
}

/**
 * Command (mutates the sampler state `c`: appends points, ends pieces, counts evaluations). Emits the curve on
 * (ta, tb]. Invariant: if pa is finite, it is already the last point of the current piece.
 */
function refine(c, ta, pa, tb, pb, depth) {
  const okA = finite(pa);
  const okB = finite(pb);
  if (!okA && !okB) return;
  if (okA !== okB) {
    const [td, pd] = domainEdge(c, okA ? ta : tb, okA ? pa : pb, okA ? tb : ta);
    if (okA) {
      refine(c, ta, pa, td, pd, depth + 1);
      endPiece(c);
    } else {
      endPiece(c);
      emit(c, pd);
      refine(c, td, pd, tb, pb, depth + 1);
    }
    return;
  }
  const withinBudget = c.evals < c.budgetEnd;
  if (offBox(pa, pb, c.box)) {
    emit(c, pb);
    return;
  }
  if (depth < MAX_DEPTH && withinBudget) {
    const tm = ta + SPLIT * (tb - ta);
    const pm = at(c, tm);
    if (!finite(pm) || needsSplit(c, pa, pm, pb)) {
      refine(c, ta, pa, tm, pm, depth + 1);
      refine(c, tm, pm, tb, pb, depth + 1);
      return;
    }
  }
  if (withinBudget && screenDist(c, pa, pb) > JUMP_PX) {
    const jump = findJump(c, ta, pa, tb, pb);
    if (jump) {
      emit(c, jump[0]);
      endPiece(c);
      emit(c, jump[1]);
      if (jump[1] !== pb) emit(c, pb);
      return;
    }
  }
  emit(c, pb);
}

/**
 * Pure function. Screen distance in px between two world points.
 */
function screenDist(c, p, q) {
  return Math.hypot((q[0] - p[0]) * c.kx, (q[1] - p[1]) * c.ky);
}

/**
 * Pure function. Whether the midpoint pm is too far from the chord pa-pb or the path turns too sharply at it.
 */
function needsSplit(c, pa, pm, pb) {
  const ux = (pm[0] - pa[0]) * c.kx, uy = (pm[1] - pa[1]) * c.ky;
  const vx = (pb[0] - pm[0]) * c.kx, vy = (pb[1] - pm[1]) * c.ky;
  if (segmentDistance(ux, uy, ux + vx, uy + vy) > FLAT_TOL_PX) return true;
  const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
  if (lu < MIN_TURN_LEN_PX || lv < MIN_TURN_LEN_PX) return false;
  return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)))) > MAX_TURN;
}

/**
 * Near-pure function (counts evaluations in `c`). Bisects between a defined parameter td and an undefined tu.
 *
 * @returns {[number, number[]]} [t, point] at the last defined parameter found
 */
function domainEdge(c, td, pd, tu) {
  for (let i = 0; i < EDGE_STEPS; i++) {
    const tm = (td + tu) / 2;
    if (tm === td || tm === tu) break;
    const pm = at(c, tm);
    if (finite(pm)) [td, pd] = [tm, pm];
    else tu = tm;
  }
  return [td, pd];
}

/**
 * Near-pure function (counts evaluations in `c`). Tests a long segment for a jump by bisecting towards its longer half.
 *
 * @returns {[number[], number[]] | null} the points either side of the jump, or null when the stretch is continuous
 */
function findJump(c, ta, pa, tb, pb) {
  for (let i = 0; i < JUMP_STEPS; i++) {
    const tm = (ta + tb) / 2;
    if (tm === ta || tm === tb) break;
    const pm = at(c, tm);
    if (!finite(pm)) return [pa, pb];
    const left = screenDist(c, pa, pm);
    const right = screenDist(c, pm, pb);
    if (Math.max(left, right) <= JUMP_PX) return null;
    if (left >= right) [tb, pb] = [tm, pm];
    else [ta, pa] = [tm, pm];
  }
  return [pa, pb];
}
