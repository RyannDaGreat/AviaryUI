/**
 * Implicit curves F(x, y) = 0 and regions where every condition F_k op 0 holds.
 *
 * Algorithm:
 * 1. Quadtree, breadth first, from COARSE_PX cells down to ~LEAF_PX leaves. A cell is classified per condition as
 *    in / out / mixed: with the interval function Fi when given (conservative, so thin features survive), otherwise
 *    from 9 samples (mixed on a sign change, a partly undefined cell, or when the smallest |F| is below the spread of
 *    F, i.e. a zero may be within about one cell: this catches narrow loops and tangencies the corners miss).
 *    Cells out for any condition are dropped; cells in for all conditions become one fill box.
 * 2. Every mixed leaf is split into 4 triangles around its centre (no saddle ambiguity, and lines and fills use the
 *    same interpolation). Lines: marching triangles; each edge crossing is refined by bisection, and crossings where
 *    |F| does not shrink while bisecting (poles, jumps: tan(xy) = 1, 1/x = y) are dropped. A segment whose midpoint is
 *    visibly off the curve gets a vertex at the intersection of the tangents at its ends (exact corners of
 *    |x| + |y| = 1). Fills: each triangle is clipped by every condition (Sutherland-Hodgman with linear interpolation).
 * 3. Dangling line ends on a leaf edge pull in the neighbouring leaf (curve tracing), so pruning mistakes cannot cut
 *    a curve. Segments are joined into long polylines by their shared edge keys.
 */
import { viewScale, joinSegments } from './geometry.js';

const COARSE_PX = 32; // coarse cells: ~1600 cells for 1600 x 1000 px keeps the first pass cheap, 9 samples see 16 px detail
const LEAF_PX = 2; // leaf size; its 4 triangles give ~1 px resolution
const LEAF_BUDGET = 1 << 17; // performance budget (implicit <= 80 ms for dense curves): above this many leaves, stop one level coarser
const NEAR_FACTOR = 1; // mixed when min |F| < NEAR_FACTOR * (max F - min F) over a cell's samples
const CROSS_STEPS = 3; // bisection steps refining each edge crossing (error / 8 before the final linear interpolation)
const DISC_FACTOR = 0.35; // after bisection a root leaves |F| <~ 1/8 of the edge's |F| sum; a pole or jump keeps >= 1/2
const CORNER_TOL_PX = 0.3; // a segment whose midpoint is farther than this from the curve gets a corner vertex
const GRAD_STEP = 1 / 64; // finite-difference step for gradients, as a fraction of the leaf size
const DOMAIN_STEPS = 8; // bisection steps locating an undefined edge inside a leaf for fills (1/256 of a leaf)

const OUT = 0, IN = 1, MIXED = 2;

/**
 * Pure function (if every F and Fi is pure). Plots implicit curves and inequality regions.
 *
 * @param {{conds: Array<{F: (x: number, y: number) => number, Fi?: Function, op: '=' | '<' | '<=' | '>' | '>='}>}} spec
 *   The region is where ALL conditions hold. With any '=' condition only the '=' curves are drawn (restricted by the
 *   others) and there is no fill; otherwise lines are each condition's boundary where the others hold.
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number, width: number, height: number}} view
 * @returns {{lines: Float64Array[], fills: Float64Array[]}} polylines and non-overlapping counter-clockwise rings
 *
 * @example
 * const {lines} = plotImplicit({conds: [{F: (x, y) => x * x + y * y - 25, op: '='}]},
 *   {xmin: -10, xmax: 10, ymin: -10, ymax: 10, width: 400, height: 400});
 * lines.length // 1 (one closed polyline: first point === last point)
 */
export function plotImplicit({ conds }, view) {
  const g = makeGrid(view, conds);
  const hasEq = conds.some((c) => c.op === '=');
  g.lineConds = conds.map((c, k) => k).filter((k) => !hasEq || conds[k].op === '=');
  g.fill = !hasEq;
  const leaves = quadtree(g);
  if (globalThis.__plotDebug) globalThis.__plotDebug.leaves = leaves.length / 3;
  for (let i = 0; i < leaves.length; i += 3) processLeaf(g, leaves[i], leaves[i + 1], leaves[i + 2]);
  traceDangling(g);
  const lines = g.lineConds.flatMap((k) => joinSegments(g.segments[k], g.crossings[k]));
  return { lines, fills: g.fills };
}

/**
 * Pure function. Sets up the sampling lattice: coarse cells tile the view exactly, and lattice units are one level
 * finer than leaves so that leaf centres are lattice points.
 *
 * @returns {object} grid state (caches start empty)
 */
function makeGrid(view, conds) {
  const nx = Math.max(1, Math.ceil(view.width / COARSE_PX));
  const ny = Math.max(1, Math.ceil(view.height / COARSE_PX));
  const levels = Math.max(0, Math.ceil(Math.log2(COARSE_PX / (view.leafPx ?? LEAF_PX))));  // view.leafPx: optional coarser leaves for live (animated) updates
  const unit = 2 ** (levels + 1); // lattice units per coarse cell
  const NX = nx * unit, NY = ny * unit;
  return {
    view, conds, nx, ny, levels, unit, NX, NY,
    ux: (view.xmax - view.xmin) / NX, uy: (view.ymax - view.ymin) / NY,
    scale: viewScale(view),
    values: conds.map(() => new Map()),
    crossings: conds.map(() => new Map()),
    segments: conds.map(() => []),
    fills: [],
    leafSize: unit,
    leafStatus: new Map(),
  };
}

/**
 * Pure function. World x of lattice column ix (exact at the view edges).
 */
function X(g, ix) {
  return ix === g.NX ? g.view.xmax : g.view.xmin + ix * g.ux;
}

/**
 * Pure function. World y of lattice row iy (exact at the view edges).
 */
function Y(g, iy) {
  return iy === g.NY ? g.view.ymax : g.view.ymin + iy * g.uy;
}

/**
 * Pure function. Unique integer key of lattice point (ix, iy).
 */
function key(g, ix, iy) {
  return ix * (g.NY + 1) + iy;
}

/**
 * Near-pure function (memoises into g.values). F_k at lattice point (ix, iy).
 */
function val(g, k, ix, iy) {
  const cache = g.values[k];
  const kk = key(g, ix, iy);
  let v = cache.get(kk);
  if (v === undefined) {
    v = g.conds[k].F(X(g, ix), Y(g, iy));
    cache.set(kk, v);
  }
  return v;
}

/**
 * Pure function. Whether a value satisfies `F op 0`, treating strict and non-strict alike (the boundary is drawn
 * either way) and undefined as false.
 *
 * @example holds('<', -1) // true
 * @example holds('>=', NaN) // false
 */
export function holds(op, v) {
  return op === '<' || op === '<=' ? v <= 0 : op === '>' || op === '>=' ? v >= 0 : v === 0;
}

/**
 * Pure function. Signed distance-like value that is >= 0 exactly where `F op 0` holds (NaN stays NaN).
 *
 * @example insideValue('<', 3) // -3
 */
function insideValue(op, v) {
  return op === '<' || op === '<=' ? -v : v;
}

/**
 * Near-pure function (memoises samples). Classifies the cell with lower-left lattice point (ix, iy) and side s for
 * condition k as OUT, IN or MIXED.
 */
function classify(g, k, ix, iy, s) {
  const cond = g.conds[k];
  if (cond.Fi) {
    const r = cond.Fi(X(g, ix), X(g, ix + s), Y(g, iy), Y(g, iy + s));
    if (!r.some) return OUT;
    if (r.def && (r.lo > 0 || r.hi < 0)) return cond.op !== '=' && holds(cond.op, r.lo > 0 ? 1 : -1) ? IN : OUT;
    return MIXED;
  }
  const h = s / 2;
  let nan = 0, pos = 0, neg = 0, minAbs = Infinity, lo = Infinity, hi = -Infinity;
  for (let a = 0; a <= 2; a++) {
    for (let b = 0; b <= 2; b++) {
      const v = val(g, k, ix + a * h, iy + b * h);
      if (Number.isNaN(v)) {
        nan++;
        continue;
      }
      if (v >= 0) pos++;
      else neg++;
      minAbs = Math.min(minAbs, Math.abs(v));
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  }
  if (nan === 9) return OUT;
  if (nan > 0 || (pos && neg) || minAbs < NEAR_FACTOR * (hi - lo)) return MIXED;
  return cond.op !== '=' && holds(cond.op, pos ? 1 : -1) ? IN : OUT;
}

/**
 * Command (pushes fill boxes into g.fills, sets g.leafSize). Breadth-first quadtree; returns the mixed leaves as a flat
 * [ix, iy, mixedMask, ...] array, where bit k of mixedMask says condition k is mixed in that leaf.
 */
function quadtree(g) {
  let cells = [];
  for (let i = 0; i < g.nx; i++) for (let j = 0; j < g.ny; j++) cells.push(i * g.unit, j * g.unit);
  let s = g.unit;
  for (let level = 0; ; level++) {
    const mixed = [];
    for (let c = 0; c < cells.length; c += 2) {
      const ix = cells[c], iy = cells[c + 1];
      let mask = 0, out = false;
      for (let k = 0; k < g.conds.length && !out; k++) {
        const st = classify(g, k, ix, iy, s);
        if (st === OUT) out = true;
        else if (st === MIXED) mask |= 1 << k;
      }
      if (out) continue;
      if (mask === 0) {
        if (g.fill) g.fills.push(boxRing(X(g, ix), Y(g, iy), X(g, ix + s), Y(g, iy + s)));
        continue;
      }
      mixed.push(ix, iy, mask);
    }
    if (level === g.levels || (mixed.length / 3) * 4 > LEAF_BUDGET) {
      g.leafSize = s;
      return mixed;
    }
    const h = s / 2;
    cells = [];
    for (let c = 0; c < mixed.length; c += 3) {
      const ix = mixed[c], iy = mixed[c + 1];
      cells.push(ix, iy, ix + h, iy, ix, iy + h, ix + h, iy + h);
    }
    s = h;
  }
}

/**
 * Pure function. Counter-clockwise axis-aligned rectangle ring.
 *
 * @example boxRing(0, 0, 2, 1) // Float64Array [0, 0, 2, 0, 2, 1, 0, 1]
 */
export function boxRing(x0, y0, x1, y1) {
  return Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1);
}

/**
 * Pure function. The leaf's 4 corners (counter-clockwise from lower left) and centre as lattice coordinates, plus the
 * keys of its 4 boundary edges (bottom, right, top, left) and of the 4 centre-to-corner diagonals.
 */
function leafLayout(g, ix, iy) {
  const s = g.leafSize, h = s / 2;
  const pts = [[ix, iy], [ix + s, iy], [ix + s, iy + s], [ix, iy + s], [ix + h, iy + h]];
  const kc = key(g, ix + h, iy + h);
  const edges = [key(g, ix, iy) * 8, key(g, ix + s, iy) * 8 + 1, key(g, ix, iy + s) * 8, key(g, ix, iy) * 8 + 1];
  const diags = [0, 1, 2, 3].map((m) => kc * 8 + 2 + m);
  return { pts, edges, diags };
}

/**
 * Command (appends to g.segments, g.crossings and g.fills). Lines and fills of one mixed leaf.
 */
function processLeaf(g, ix, iy, mask) {
  g.leafStatus.set(key(g, ix, iy), mask);
  const lay = leafLayout(g, ix, iy);
  const world = lay.pts.map(([a, b]) => [X(g, a), Y(g, b)]);
  for (const k of g.lineConds) if (mask & (1 << k)) leafLines(g, k, lay, world, mask);
  if (g.fill) leafFills(g, lay, world, mask);
}

/**
 * Command (appends to g.segments[k] and g.crossings[k]). Marching triangles for condition k on one leaf. Segments
 * are kept only where every other mixed condition holds at their midpoint.
 */
function leafLines(g, k, lay, world, mask) {
  const F = g.conds[k].F;
  const v = lay.pts.map(([a, b]) => val(g, k, a, b));
  for (let t = 0; t < 4; t++) {
    const u = (t + 1) % 4;
    // Triangle edges as [key, from index, to index]; lattice edges run in canonical direction (lower point first).
    const tri = [[lay.edges[t], t === 2 ? 3 : t === 3 ? 0 : t, t === 2 ? 2 : t === 3 ? 3 : u], [lay.diags[u], u, 4], [lay.diags[t], t, 4]];
    const hits = [];
    for (const [ek, ia, ib] of tri) {
      const va = v[ia], vb = v[ib];
      if (Number.isNaN(va) || Number.isNaN(vb) || (va >= 0) === (vb >= 0)) continue;
      hits.push([ek, crossing(g, k, ek, world[ia], va, world[ib], vb)]);
    }
    if (hits.length !== 2 || !hits[0][1] || !hits[1][1]) continue;
    const p = hits[0][1], q = hits[1][1];
    const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (!othersHold(g, k, mask, mid)) continue;
    const corner = cornerVertex(F, p, q, mid, [world[t], world[u], world[4]], [v[t], v[u], v[4]], g);
    g.segments[k].push([hits[0][0], hits[1][0], corner]);
  }
}

/**
 * Query (evaluates the conditions). Whether every other inequality that is mixed in this leaf holds at point p
 * (other '=' conditions do not restrict a curve).
 */
function othersHold(g, k, mask, p) {
  for (let j = 0; j < g.conds.length; j++) {
    const { op, F } = g.conds[j];
    if (j !== k && mask & (1 << j) && op !== '=' && !holds(op, F(p[0], p[1]))) return false;
  }
  return true;
}

/**
 * Near-pure function (memoises into g.crossings[k]). The zero of F_k on the edge a -> b (values va, vb of opposite
 * signs), refined by CROSS_STEPS bisections, or null when the sign change is a pole or jump.
 *
 * @returns {[number, number] | null}
 */
function crossing(g, k, ek, a, va, b, vb) {
  const cache = g.crossings[k];
  if (cache.has(ek)) return cache.get(ek);
  const p = refineCrossing(g.conds[k].F, a, va, b, vb);
  cache.set(ek, p);
  return p;
}

/**
 * Pure function (if F is pure). Zero of F on the segment a -> b given end values of opposite signs: a few bisection
 * steps then linear interpolation. Returns null for a pole or jump: there |F| fails to shrink while bisecting.
 *
 * @param {(x: number, y: number) => number} F
 * @param {[number, number]} a
 * @param {number} va
 * @param {[number, number]} b
 * @param {number} vb
 * @returns {[number, number] | null}
 *
 * @example refineCrossing((x, y) => x - 0.3, [0, 0], -0.3, [1, 0], 0.7) // [0.3, 0] (approximately)
 * @example refineCrossing((x, y) => 1 / (x - 0.5), [0, 0], -2, [1, 0], 2) // null (pole)
 */
export function refineCrossing(F, a, va, b, vb) {
  if (!Number.isFinite(va) || !Number.isFinite(vb)) return null;
  const total = Math.abs(va) + Math.abs(vb);
  let [ax, ay] = a, [bx, by] = b;
  for (let i = 0; i < CROSS_STEPS; i++) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    const vm = F(mx, my);
    if (Number.isNaN(vm)) return null;
    if ((vm >= 0) === (va >= 0)) [ax, ay, va] = [mx, my, vm];
    else [bx, by, vb] = [mx, my, vm];
  }
  if (!(Math.max(Math.abs(va), Math.abs(vb)) <= DISC_FACTOR * total)) return null;
  const t = va / (va - vb);
  return [ax + t * (bx - ax), ay + t * (by - ay)];
}

/**
 * Query (evaluates F). A corner vertex for the segment p-q, or null when the segment already follows the curve. The
 * vertex is the intersection of the curve's tangents at p and q, accepted only inside the triangle's bounding box and
 * when F is smaller there than at the segment midpoint.
 *
 * @returns {number[] | null} [x, y] or null
 */
function cornerVertex(F, p, q, mid, tri, tv, g) {
  const { kx, ky } = g.scale;
  // Gradient (per pixel) of the plane through the triangle's three samples.
  const x1 = (tri[1][0] - tri[0][0]) * kx, y1 = (tri[1][1] - tri[0][1]) * ky;
  const x2 = (tri[2][0] - tri[0][0]) * kx, y2 = (tri[2][1] - tri[0][1]) * ky;
  const d1 = tv[1] - tv[0], d2 = tv[2] - tv[0];
  const det = x1 * y2 - x2 * y1;
  const grad = Math.hypot((d1 * y2 - d2 * y1) / det, (x1 * d2 - x2 * d1) / det);
  const fm = F(mid[0], mid[1]);
  if (!(Math.abs(fm) / grad > CORNER_TOL_PX)) return null;
  const hx = g.leafSize * g.ux * GRAD_STEP, hy = g.leafSize * g.uy * GRAD_STEP;
  const gp = gradient(F, p, hx, hy), gq = gradient(F, q, hx, hy);
  const den = gp[0] * gq[1] - gp[1] * gq[0];
  if (!(Math.abs(den) > 1e-9 * Math.hypot(...gp) * Math.hypot(...gq))) return null; // parallel tangents: no corner
  const cp = gp[0] * p[0] + gp[1] * p[1], cq = gq[0] * q[0] + gq[1] * q[1];
  const x = (cp * gq[1] - cq * gp[1]) / den, y = (gp[0] * cq - gq[0] * cp) / den;
  const xs = tri.map((t) => t[0]), ys = tri.map((t) => t[1]);
  if (x < Math.min(...xs) || x > Math.max(...xs) || y < Math.min(...ys) || y > Math.max(...ys)) return null;
  return Math.abs(F(x, y)) < Math.abs(fm) ? [x, y] : null;
}

/**
 * Pure function (if F is pure). Central-difference gradient of F at p.
 *
 * @example gradient((x, y) => 3 * x + y * y, [1, 2], 1e-3, 1e-3) // [3, 4] (approximately)
 */
export function gradient(F, p, hx, hy) {
  return [(F(p[0] + hx, p[1]) - F(p[0] - hx, p[1])) / (2 * hx), (F(p[0], p[1] + hy) - F(p[0], p[1] - hy)) / (2 * hy)];
}

/**
 * Command (appends to g.fills). Fill polygons of one mixed leaf: the whole square when every sample of every mixed
 * condition holds, otherwise each of the 4 centre triangles clipped by every mixed condition.
 */
function leafFills(g, lay, world, mask) {
  const conds = g.conds.map((c, k) => k).filter((k) => mask & (1 << k));
  const ins = conds.map((k) => lay.pts.map(([a, b]) => insideValue(g.conds[k].op, val(g, k, a, b))));
  if (ins.every((vs) => vs.every((s) => s >= 0))) {
    g.fills.push(boxRing(world[0][0], world[0][1], world[2][0], world[2][1]));
    return;
  }
  if (ins.some((vs) => vs.every((s) => !(s >= 0)))) return;
  for (let t = 0; t < 4; t++) {
    const u = (t + 1) % 4;
    let poly = [world[t], world[u], world[4]];
    let first = [ins.map((vs) => vs[t]), ins.map((vs) => vs[u]), ins.map((vs) => vs[4])];
    conds.forEach((k, ci) => {
      if (poly.length < 3) return;
      const s = first ? first.map((vals) => vals[ci]) : poly.map((p) => insideValue(g.conds[k].op, g.conds[k].F(p[0], p[1])));
      poly = clipPolygon(poly, s, g.conds[k].F, g.conds[k].op);
      first = null;
    });
    if (poly.length >= 3) g.fills.push(Float64Array.from(poly.flat()));
  }
}

/**
 * Pure function (if F is pure). Sutherland-Hodgman clip of a convex polygon to where s >= 0, with s given at its
 * vertices (NaN = undefined = outside). Cuts toward an undefined vertex are placed at the domain edge found by
 * bisection; other cuts interpolate s linearly. Orientation is preserved.
 *
 * @param {number[][]} poly - [[x, y], ...]
 * @param {number[]} s - inside values at the vertices
 * @param {(x: number, y: number) => number} F - used only to locate undefined edges
 * @param {string} op - comparison of the condition (maps F to inside values)
 * @returns {number[][]}
 *
 * @example clipPolygon([[0, 0], [2, 0], [0, 2]], [1, -1, 1], null, '>') // [[0, 0], [1, 0], [1, 1], [0, 2]]
 */
export function clipPolygon(poly, s, F, op) {
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const inI = s[i] >= 0, inJ = s[j] >= 0;
    if (inI) out.push(poly[i]);
    if (inI !== inJ) out.push(inI ? cutPoint(poly[i], s[i], poly[j], s[j], F, op) : cutPoint(poly[j], s[j], poly[i], s[i], F, op));
  }
  return out;
}

/**
 * Pure function (if F is pure). Boundary point between an inside point a (sa >= 0) and an outside point b.
 *
 * @example cutPoint([0, 0], 1, [4, 0], -3, null, '>') // [1, 0]
 */
function cutPoint(a, sa, b, sb, F, op) {
  if (Number.isNaN(sb)) {
    let lo = a, hi = b;
    for (let i = 0; i < DOMAIN_STEPS; i++) {
      const m = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
      if (Number.isNaN(F(m[0], m[1]))) hi = m;
      else lo = m;
    }
    const sl = insideValue(op, F(lo[0], lo[1]));
    if (sl >= 0) return lo;
    [b, sb] = [lo, sl];
  }
  const t = sa / (sa - sb);
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

/**
 * Command (processes more leaves, appending segments). Curve tracing: a segment end on a leaf edge that no other
 * segment shares pulls in the leaf across that edge, unless it was already processed. Repeats until nothing is added.
 */
function traceDangling(g) {
  const s = g.leafSize;
  const allMixed = (1 << g.conds.length) - 1;
  const done = new Set(g.leafStatus.keys());
  const counted = g.lineConds.map(() => new Map());
  let queue = [];
  const scan = (from) => {
    g.lineConds.forEach((k, li) => {
      const segs = g.segments[k];
      for (let i = from[li]; i < segs.length; i++) {
        for (const ek of [segs[i][0], segs[i][1]]) counted[li].set(ek, (counted[li].get(ek) || 0) + 1);
      }
    });
  };
  let from = g.lineConds.map(() => 0);
  for (;;) {
    scan(from);
    from = g.lineConds.map((k) => g.segments[k].length);
    queue = [];
    for (const m of counted) {
      for (const [ek, n] of m) {
        if (n !== 1 || ek % 8 >= 2) continue;
        const kk = Math.floor(ek / 8), ix = Math.floor(kk / (g.NY + 1)), iy = kk % (g.NY + 1);
        const across = ek % 8 === 0 ? [[ix, iy], [ix, iy - s]] : [[ix, iy], [ix - s, iy]];
        for (const [a, b] of across) {
          if (a < 0 || b < 0 || a + s > g.NX || b + s > g.NY) continue;
          const lk = key(g, a, b);
          if (done.has(lk)) continue;
          done.add(lk);
          queue.push(a, b);
        }
      }
    }
    if (!queue.length) return;
    for (let i = 0; i < queue.length; i += 2) {
      const lay = leafLayout(g, queue[i], queue[i + 1]);
      const world = lay.pts.map(([a, b]) => [X(g, a), Y(g, b)]);
      for (const k of g.lineConds) leafLines(g, k, lay, world, allMixed);
    }
  }
}
