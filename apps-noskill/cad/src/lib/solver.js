// Penguin CAD 2D geometric constraint solver (pure ES module, no deps, no DOM).
//
// Method: every constraint is compiled into a residual function over one flat Float64Array X that holds
// all point coordinates (2 slots per point) and circle radii (1 slot). Fixed points are never perturbed.
// The constraint graph is split into connected components; each is solved with Levenberg-Marquardt using a
// sparse finite-difference Jacobian (only the slots a constraint touches are perturbed) and a skyline
// (envelope) LDL^T factorisation of J^T J on a reverse-Cuthill-McKee ordered variable list, so long chains
// stay cheap. DOF / redundancy / free-point detection uses the pivots of an LDL^T of J^T J at the solution
// (a pivot ~0 relative to the diagonal means a dependent column) and null-space vectors built from them.
//
// All residuals are scaled to be O(1) per unit displacement (angles are multiplied by a length) so one
// absolute tolerance (TOL, mm) works everywhere.

const TOL = 1e-6;          // a constraint with |residual| above this is unsatisfied (conflict)
const CONV = 1e-11;        // LM stops when max |residual| is below this
const DRAG_W = 0.3;        // weight of the soft drag residual
const LAM_MIN = 1e-13;     // LM damping floor
const TWO_PI = 2 * Math.PI;
const T1 = new Float64Array(16), T2 = new Float64Array(16); // scratch for residual evaluation

// ---------------------------------------------------------------------------------------------------------
// Public helpers
// ---------------------------------------------------------------------------------------------------------

/** Return the point entity (has .x/.y) with this id, or null. */
export function pointOf(sketch, id) {
  const es = sketch && sketch.entities;
  if (!es) return null;
  for (let i = 0; i < es.length; i++) if (es[i] && es[i].id === id && es[i].type === 'point') return es[i];
  return null;
}

/** Radius of an arc = |c - a|. NaN when the points are missing. */
export function arcRadius(sketch, arc) {
  const c = pointOf(sketch, arc.c), a = pointOf(sketch, arc.a);
  if (!c || !a) return NaN;
  return Math.hypot(c.x - a.x, c.y - a.y);
}

/**
 * Current residual magnitude of one constraint (mm, or degrees for `angle`), for display.
 * Returns Infinity when the constraint cannot be evaluated (bad refs).
 */
export function evalConstraintError(sketch, constraint) {
  try {
    const m = buildModel(sketch);
    const con = compile(m, constraint);
    if (!con) return Infinity;
    if (constraint.type === 'angle') {
      const [l1, l2] = con.R;
      const d = angleDiff(m.X, l1, l2, Number(constraint.value) * Math.PI / 180);
      return Math.abs(d) * 180 / Math.PI;
    }
    return maxRes(con, m.X);
  } catch (e) { return Infinity; }
}

// ---------------------------------------------------------------------------------------------------------
// Model: slots, entity descriptors
// ---------------------------------------------------------------------------------------------------------

function buildModel(sketch) {
  const ents = (sketch && sketch.entities) || [];
  const byId = new Map(), slot = new Map();
  let n = 0;
  for (const e of ents) if (e && e.id != null) byId.set(e.id, e);
  for (const e of ents) if (e && e.type === 'point' && slot.get(e.id) === undefined && byId.get(e.id) === e) { slot.set(e.id, n); n += 2; }
  for (const e of ents) if (e && e.type === 'circle' && byId.get(e.id) === e) { slot.set(e.id, n); n += 1; }
  const X = new Float64Array(n), fixed = new Uint8Array(n), idOf = new Array(n);
  for (const [id, s] of slot) {
    const e = byId.get(id);
    if (e.type === 'point') {
      X[s] = Number.isFinite(e.x) ? e.x : 0; X[s + 1] = Number.isFinite(e.y) ? e.y : 0;
      idOf[s] = idOf[s + 1] = id;
      if (e.fixed) fixed[s] = fixed[s + 1] = 1;
    } else { X[s] = Number.isFinite(e.r) && e.r > 0 ? e.r : 1; idOf[s] = id; }
  }
  const m = { byId, slot, X, fixed, idOf, n };
  const ptSlot = id => { const e = byId.get(id); return e && e.type === 'point' ? slot.get(id) : -1; };
  // Resolve an entity id to a descriptor {k:'p'|'l'|'c'|'a', slots...}; null when missing / malformed.
  m.ref = id => {
    const e = byId.get(id);
    if (!e) return null;
    if (e.type === 'point') return { k: 'p', s: slot.get(id) };
    if (e.type === 'line') { const a = ptSlot(e.a), b = ptSlot(e.b); return a < 0 || b < 0 ? null : { k: 'l', a, b }; }
    if (e.type === 'circle') { const c = ptSlot(e.c); return c < 0 ? null : { k: 'c', c, r: slot.get(id) }; }
    if (e.type === 'arc') {
      const c = ptSlot(e.c), a = ptSlot(e.a), b = ptSlot(e.b);
      return c < 0 || a < 0 || b < 0 ? null : { k: 'a', c, a, b };
    }
    return null;
  };
  return m;
}

function slotsOf(d) {
  switch (d.k) {
    case 'p': return [d.s, d.s + 1];
    case 'l': return [d.a, d.a + 1, d.b, d.b + 1];
    case 'c': return [d.c, d.c + 1, d.r];
    default: return [d.c, d.c + 1, d.a, d.a + 1, d.b, d.b + 1];
  }
}

const d2 = (X, i, j) => { const dx = X[i] - X[j], dy = X[i + 1] - X[j + 1]; return dx * dx + dy * dy; };
const dist = (X, i, j) => Math.sqrt(d2(X, i, j) + 1e-24);
const rad = (X, d) => d.k === 'c' ? X[d.r] : dist(X, d.c, d.a);
const llen = (X, l) => Math.max(Math.hypot(X[l.b] - X[l.a], X[l.b + 1] - X[l.a + 1]), 1e-9);
// signed perpendicular distance of point slot p from the (infinite) line l (left side positive)
const sdist = (X, l, p) => ((X[l.b] - X[l.a]) * (X[p + 1] - X[l.a + 1]) - (X[l.b + 1] - X[l.a + 1]) * (X[p] - X[l.a])) / llen(X, l);
const isCA = d => d.k === 'c' || d.k === 'a';
// slot of the first point in list A that coincides (same slot or within 1e-6) with a point in list B, else -1
function sharedPt(X, A, B) {
  for (const a of A) for (const b of B) if (a === b || d2(X, a, b) < 1e-12) return a;
  return -1;
}
const sgn = v => (v < 0 ? -1 : 1);

// wrapped angle error (rad) of line2 relative to line1 versus target v (rad), in (-pi, pi]
function angleDiff(X, l1, l2, v) {
  const x1 = X[l1.b] - X[l1.a], y1 = X[l1.b + 1] - X[l1.a + 1], x2 = X[l2.b] - X[l2.a], y2 = X[l2.b + 1] - X[l2.a + 1];
  let r = Math.atan2(x1 * y2 - y1 * x2, x1 * x2 + y1 * y2) - v;
  return r - TWO_PI * Math.round(r / TWO_PI);
}

// ---------------------------------------------------------------------------------------------------------
// Constraint compilation. Returns {id, nr, fn(X,out,o), slots, R} or null if invalid.
// Signs (tangent side, signed distance) are frozen from the geometry at compile time.
// ---------------------------------------------------------------------------------------------------------

function compile(m, c) {
  if (!c || !Array.isArray(c.refs)) return null;
  const X = m.X, R = c.refs.map(id => m.ref(id));
  if (R.some(r => !r)) return null;
  const k = R.map(r => r.k).join('');
  const v = Number(c.value), vOk = c.value != null && c.value !== '' && Number.isFinite(v);
  let nr = 1, fn = null;
  switch (c.type) {
    case 'coincident': {
      if (k !== 'pp') return null;
      const a = R[0].s, b = R[1].s; nr = 2;
      fn = (X, o, i) => { o[i] = X[a] - X[b]; o[i + 1] = X[a + 1] - X[b + 1]; };
      break;
    }
    case 'pointOn': {
      if (k[0] !== 'p' || k.length !== 2) return null;
      const p = R[0].s, t = R[1];
      if (t.k === 'l') fn = (X, o, i) => { o[i] = sdist(X, t, p); };
      else if (t.k === 'p') return null;
      else fn = (X, o, i) => { o[i] = dist(X, p, t.c) - rad(X, t); };
      break;
    }
    case 'horizontal': case 'vertical': {
      let a, b;
      if (k === 'l') { a = R[0].a; b = R[0].b; } else if (k === 'pp') { a = R[0].s; b = R[1].s; } else return null;
      const q = c.type === 'horizontal' ? 1 : 0;
      fn = (X, o, i) => { o[i] = X[a + q] - X[b + q]; };
      break;
    }
    case 'parallel': case 'perpendicular': {
      if (k !== 'll') return null;
      const [p, q] = R, par = c.type === 'parallel';
      fn = (X, o, i) => {
        const x1 = X[p.b] - X[p.a], y1 = X[p.b + 1] - X[p.a + 1], x2 = X[q.b] - X[q.a], y2 = X[q.b + 1] - X[q.a + 1];
        const L = Math.max(Math.hypot(x1, y1), Math.hypot(x2, y2), 1e-9);
        o[i] = (par ? x1 * y2 - y1 * x2 : x1 * x2 + y1 * y2) / L;
      };
      break;
    }
    case 'collinear': {
      if (k !== 'll') return null;
      const [p, q] = R; nr = 2;
      fn = (X, o, i) => { o[i] = sdist(X, p, q.a); o[i + 1] = sdist(X, p, q.b); };
      break;
    }
    case 'tangent': {
      if (R.length !== 2) return null;
      const [p, q] = R;
      const l = p.k === 'l' ? p : q.k === 'l' ? q : null;
      if (l) {
        const ci = l === p ? q : p;
        if (!isCA(ci)) return null;
        // Shared endpoint (arc end == line end, same slot or coincident): the generic residual has a zero
        // Jacobian row there (first-order degenerate), so use the equivalent "radius at P is perpendicular
        // to the line" form: dot(c - P, dir)/|dir| = 0.
        const P = ci.k === 'a' ? sharedPt(X, [ci.a, ci.b], [l.a, l.b]) : -1;
        if (P >= 0) {
          fn = (X, o, i) => {
            const dx = X[l.b] - X[l.a], dy = X[l.b + 1] - X[l.a + 1];
            o[i] = ((X[ci.c] - X[P]) * dx + (X[ci.c + 1] - X[P + 1]) * dy) / llen(X, l);
          };
          break;
        }
        const sg = sgn(sdist(X, l, ci.c));
        fn = (X, o, i) => { o[i] = sg * sdist(X, l, ci.c) - rad(X, ci); };
      } else if (isCA(p) && isCA(q)) {
        // arc-arc meeting at a shared endpoint P: centres and P are collinear (cross product form)
        const P = p.k === 'a' && q.k === 'a' ? sharedPt(X, [p.a, p.b], [q.a, q.b]) : -1;
        if (P >= 0) {
          fn = (X, o, i) => {
            const ax = X[p.c] - X[P], ay = X[p.c + 1] - X[P + 1], bx = X[q.c] - X[P], by = X[q.c + 1] - X[P + 1];
            o[i] = (ax * by - ay * bx) / Math.max(Math.hypot(ax, ay), Math.hypot(bx, by), 1e-9);
          };
          break;
        }
        const d0 = Math.sqrt(d2(X, p.c, q.c)), r1 = rad(X, p), r2 = rad(X, q);
        const ext = Math.abs(d0 - (r1 + r2)) <= Math.abs(d0 - Math.abs(r1 - r2)), sg = r1 >= r2 ? 1 : -1;
        fn = ext ? (X, o, i) => { o[i] = dist(X, p.c, q.c) - rad(X, p) - rad(X, q); }
                 : (X, o, i) => { o[i] = dist(X, p.c, q.c) - sg * (rad(X, p) - rad(X, q)); };
      } else return null;
      break;
    }
    case 'equal': {
      if (k === 'll') { const [p, q] = R; fn = (X, o, i) => { o[i] = llen(X, p) - llen(X, q); }; }
      else if (R.length === 2 && isCA(R[0]) && isCA(R[1])) { const [p, q] = R; fn = (X, o, i) => { o[i] = rad(X, p) - rad(X, q); }; }
      else return null;
      break;
    }
    case 'symmetric': {
      if (k === 'ppl') {
        const a = R[0].s, b = R[1].s, l = R[2]; nr = 2;
        fn = (X, o, i) => {
          const dx = X[l.b] - X[l.a], dy = X[l.b + 1] - X[l.a + 1], L = llen(X, l);
          const mx = (X[a] + X[b]) / 2 - X[l.a], my = (X[a + 1] + X[b + 1]) / 2 - X[l.a + 1];
          o[i] = (dx * my - dy * mx) / L;                                   // midpoint on mirror line
          o[i + 1] = ((X[b] - X[a]) * dx + (X[b + 1] - X[a + 1]) * dy) / L; // connection ⟂ mirror line
        };
      } else if (k === 'ppp') {
        const a = R[0].s, b = R[1].s, cc = R[2].s; nr = 2;
        fn = (X, o, i) => { o[i] = X[a] + X[b] - 2 * X[cc]; o[i + 1] = X[a + 1] + X[b + 1] - 2 * X[cc + 1]; };
      } else return null;
      break;
    }
    case 'midpoint': {
      if (k !== 'pl') return null;
      const p = R[0].s, l = R[1]; nr = 2;
      fn = (X, o, i) => { o[i] = X[p] - (X[l.a] + X[l.b]) / 2; o[i + 1] = X[p + 1] - (X[l.a + 1] + X[l.b + 1]) / 2; };
      break;
    }
    case 'concentric': {
      if (R.length !== 2 || !isCA(R[0]) || !isCA(R[1])) return null;
      const a = R[0].c, b = R[1].c; nr = 2;
      fn = (X, o, i) => { o[i] = X[a] - X[b]; o[i + 1] = X[a + 1] - X[b + 1]; };
      break;
    }
    case 'fixed': {
      if (k !== 'p') return null;
      nr = 0; fn = () => {};
      break;
    }
    case 'distance': {
      if (!vOk) return null;
      const val = Math.abs(v);
      if (k === 'pp') {
        const a = R[0].s, b = R[1].s;
        if (val < 1e-12) { nr = 2; fn = (X, o, i) => { o[i] = X[a] - X[b]; o[i + 1] = X[a + 1] - X[b + 1]; }; }
        else fn = (X, o, i) => { o[i] = dist(X, a, b) - val; };
      } else if (k === 'l') { const l = R[0]; fn = (X, o, i) => { o[i] = llen(X, l) - val; }; }
      else if (k === 'pl' || k === 'lp') {
        const p = (k === 'pl' ? R[0] : R[1]).s, l = k === 'pl' ? R[1] : R[0];
        const sg = sgn(sdist(X, l, p));
        fn = (X, o, i) => { o[i] = sg * sdist(X, l, p) - val; };
      } else return null;
      break;
    }
    case 'hdist': case 'vdist': {
      if (k !== 'pp' || !vOk) return null;
      const a = R[0].s, b = R[1].s, q = c.type === 'hdist' ? 0 : 1;
      fn = (X, o, i) => { o[i] = X[b + q] - X[a + q] - v; };
      break;
    }
    case 'radius': case 'diameter': {
      if (R.length !== 1 || !isCA(R[0]) || !vOk) return null;
      const t = R[0], f = c.type === 'radius' ? 1 : 2;
      fn = (X, o, i) => { o[i] = f * rad(X, t) - v; };
      break;
    }
    case 'angle': {
      if (k !== 'll' || !vOk) return null;
      const [p, q] = R, rv = v * Math.PI / 180;
      fn = (X, o, i) => { o[i] = angleDiff(X, p, q, rv) * Math.min(llen(X, p), llen(X, q)); };
      break;
    }
    default: return null;
  }
  return { id: c.id, nr, fn, slots: R.flatMap(slotsOf), R };
}

function maxRes(con, X) {
  if (con.nr === 0) return 0;
  con.fn(X, T1, 0);
  let mx = 0;
  for (let i = 0; i < con.nr; i++) { const a = Math.abs(T1[i]); if (!(a <= mx)) mx = a; }
  return mx; // NaN-propagating: NaN compares false -> becomes NaN
}

// ---------------------------------------------------------------------------------------------------------
// Linear algebra: skyline (envelope) LDL^T. A is stored by rows, row i holds columns first[i]..i at off[i].
// ---------------------------------------------------------------------------------------------------------

// In-place factorisation F = L D L^T (D on the diagonal slots); used for the (damped, hence SPD) LM system.
function ldl(F, n, first, off, tmp) {
  for (let i = 0; i < n; i++) {
    const fi = first[i], oi = off[i];
    for (let j = fi; j < i; j++) {
      const fj = first[j], oj = off[j];
      let s = F[oi + j - fi];
      for (let k = Math.max(fi, fj); k < j; k++) s -= tmp[k] * F[oj + k - fj];
      tmp[j] = s;
      F[oi + j - fi] = s / F[oj + j - fj];
    }
    let d = F[oi + i - fi];
    for (let k = fi; k < i; k++) d -= tmp[k] * F[oi + k - fi];
    F[oi + i - fi] = d > 1e-300 ? d : 1e-300;
  }
}

// Solve (L D L^T) x = b; result written to x (b is left untouched).
function ldlSolve(F, n, first, off, b, x) {
  for (let i = 0; i < n; i++) {
    const fi = first[i], oi = off[i];
    let s = b[i];
    for (let k = fi; k < i; k++) s -= F[oi + k - fi] * x[k];
    x[i] = s;
  }
  for (let i = 0; i < n; i++) x[i] /= F[off[i] + i - first[i]];
  for (let i = n - 1; i >= 0; i--) {
    const fi = first[i], oi = off[i], xi = x[i];
    for (let k = fi; k < i; k++) x[k] -= F[oi + k - fi] * xi;
  }
}

// ---------------------------------------------------------------------------------------------------------
// Components and Jacobian
// ---------------------------------------------------------------------------------------------------------

// Group constraints (with >=1 free slot) into connected components; compute RCM variable order + skyline.
function buildComponents(cons, nSlots) {
  const parent = new Int32Array(nSlots).map((_, i) => i);
  const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (const c of cons) for (let q = 1; q < c.free.length; q++) { const a = find(c.free[0]), b = find(c.free[q]); if (a !== b) parent[a] = b; }
  const groups = new Map();
  for (const c of cons) {
    if (!c.free.length) continue;
    const r = find(c.free[0]);
    let g = groups.get(r);
    if (!g) groups.set(r, g = { cons: [] });
    g.cons.push(c);
  }
  const comps = [], loc = new Int32Array(nSlots).fill(-1);
  for (const g of groups.values()) {
    // unique variables
    const vars = [];
    for (const c of g.cons) for (const s of c.free) if (loc[s] < 0) { loc[s] = vars.length; vars.push(s); }
    const n = vars.length, vc = Array.from({ length: n }, () => []);
    g.cons.forEach((c, ci) => { for (const s of c.free) vc[loc[s]].push(ci); });
    // reverse Cuthill-McKee order from a min-degree start
    let start = 0;
    for (let i = 1; i < n; i++) if (vc[i].length < vc[start].length) start = i;
    const order = [start], seenV = new Uint8Array(n), seenC = new Uint8Array(g.cons.length);
    seenV[start] = 1;
    for (let h = 0; h < order.length; h++) {
      for (const ci of vc[order[h]]) {
        if (seenC[ci]) continue; seenC[ci] = 1;
        for (const s of g.cons[ci].free) { const l = loc[s]; if (!seenV[l]) { seenV[l] = 1; order.push(l); } }
      }
    }
    order.reverse();
    const pos = new Int32Array(n);
    order.forEach((l, p) => { pos[l] = p; });
    const ovars = order.map(l => vars[l]);
    for (const s of vars) loc[s] = -1;
    ovars.forEach((s, p) => { loc[s] = p; });
    const first = new Int32Array(n).map((_, i) => i), off = new Int32Array(n);
    for (const c of g.cons) {
      c.cols = Int32Array.from(c.free, s => loc[s]);
      c.jb = new Float64Array(c.nr * c.cols.length);
      let mn = n; for (const x of c.cols) if (x < mn) mn = x;
      for (const x of c.cols) if (mn < first[x]) first[x] = mn;
    }
    let tot = 0;
    for (let i = 0; i < n; i++) { off[i] = tot; tot += i - first[i] + 1; }
    for (const s of ovars) loc[s] = -1;
    comps.push({ cons: g.cons, vars: ovars, n, first, off, size: tot });
  }
  return comps;
}

function evalAll(cons, X, r) {
  let o = 0;
  for (const c of cons) { c.fn(X, r, o); o += c.nr; }
}

// Finite-difference Jacobian blocks (forward using base residuals r, or central when r==null).
function fillJac(cons, X, r) {
  for (const c of cons) {
    const nv = c.free.length, nr = c.nr, jb = c.jb;
    for (let q = 0; q < nv; q++) {
      const s = c.free[q], v0 = X[s], h = (r ? 1e-7 : 1e-6) * Math.max(1, Math.abs(v0));
      X[s] = v0 + h; c.fn(X, T1, 0);
      if (r) { for (let w = 0; w < nr; w++) jb[w * nv + q] = (T1[w] - r[c.ro + w]) / h; }
      else { X[s] = v0 - h; c.fn(X, T2, 0); for (let w = 0; w < nr; w++) jb[w * nv + q] = (T1[w] - T2[w]) / (2 * h); }
      X[s] = v0;
    }
  }
}

// A = J^T J (profile storage), g = J^T r
function assemble(cons, comp, r, A, g) {
  A.fill(0); g.fill(0);
  const { first, off } = comp;
  for (const c of cons) {
    const cols = c.cols, nv = cols.length, jb = c.jb;
    for (let w = 0; w < c.nr; w++) {
      const rw = r ? r[c.ro + w] : 0, b = w * nv;
      for (let p = 0; p < nv; p++) {
        const jp = jb[b + p]; if (jp === 0) continue;
        const cp = cols[p]; g[cp] += jp * rw;
        for (let q = 0; q < nv; q++) {
          const cq = cols[q], jq = jb[b + q]; if (cq > cp || jq === 0) continue;
          A[off[cp] + cq - first[cp]] += jp * jq;
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// Levenberg-Marquardt on one component. cons may contain an extra drag pseudo-constraint.
// ---------------------------------------------------------------------------------------------------------

function lm(cons, comp, X, maxIter, isR, stepTol) {
  const { n, vars, first, off, size } = comp;
  let rows = 0;
  for (const c of cons) { c.ro = rows; rows += c.nr; }
  let r = new Float64Array(rows), r2 = new Float64Array(rows);
  const A = new Float64Array(size), F = new Float64Array(size), g = new Float64Array(n), d = new Float64Array(n);
  const xo = new Float64Array(n), tmp = new Float64Array(n);
  const cost = rr => { let s = 0; for (let i = 0; i < rr.length; i++) s += rr[i] * rr[i]; return 0.5 * s; };
  const maxAbs = rr => { let s = 0; for (let i = 0; i < rr.length; i++) { const a = Math.abs(rr[i]); if (!(a <= s)) s = a; } return s; };
  evalAll(cons, X, r);
  let f = cost(r), lam = 1e-3, it = 0, step = 0;
  for (; it < maxIter; it++) {
    // converged when residual is tiny AND the last step was tiny (double roots, e.g. tangent endpoints,
    // converge linearly: a small residual alone does not mean small position error)
    if (!(maxAbs(r) > CONV) && step < 1e-9) break;
    fillJac(cons, X, r);
    assemble(cons, comp, r, A, g);
    for (let i = 0; i < n; i++) g[i] = -g[i];
    let ok = false;
    for (let t = 0; t < 14 && !ok; t++) {
      F.set(A);
      for (let i = 0; i < n; i++) F[off[i] + i - first[i]] += lam; // Levenberg (identity) damping: Jacobian entries are O(1) by construction
      ldl(F, n, first, off, tmp);
      ldlSolve(F, n, first, off, g, d);
      step = 0;
      for (let i = 0; i < n; i++) {
        const s = vars[i]; xo[i] = X[s];
        let nv = xo[i] + d[i];
        if (isR[s] && nv < 1e-6) nv = 1e-6;       // radius stays positive
        X[s] = nv;
        const a = Math.abs(nv - xo[i]); if (a > step) step = a;
      }
      evalAll(cons, X, r2);
      const f2 = cost(r2);
      if (f2 < f) { ok = true; f = f2; const t0 = r; r = r2; r2 = t0; lam = Math.max(lam / 4, LAM_MIN); }
      else { for (let i = 0; i < n; i++) X[vars[i]] = xo[i]; lam *= 6; }
    }
    if (!ok || step < (stepTol || 1e-11)) break;
  }
  return it;
}

// ---------------------------------------------------------------------------------------------------------
// Analysis at the solution: rank, null-space support, redundant constraints.
// Sparse Givens QR of J (rows inserted in constraint order, columns in RCM order, R kept in profile form).
// Orthogonal transforms avoid the squared condition number of J^T J, which matters for long chains.
//  - a column that never gets a pivot is dependent  -> dof = #such columns
//  - a row that rotates away to zero is redundant   -> its constraint is reported (later ones first)
//  - null vector of dependent column j: e_j minus the back-substituted pivot part; the union of their
//    supports is the set of variables that still have freedom.
// ---------------------------------------------------------------------------------------------------------

const QTOL = 1e-8; // matrix entries below this (relative to O(1) Jacobian entries) are treated as zero

function analyze(comp, X) {
  const { cons, n } = comp;
  fillJac(cons, X, null);
  // R row j occupies columns j..last[j]
  const mxAt = new Int32Array(n).fill(-1);
  for (const c of cons) {
    let mn = n, mx = -1;
    for (const x of c.cols) { if (x < mn) mn = x; if (x > mx) mx = x; }
    if (mx > mxAt[mn]) mxAt[mn] = mx;
  }
  const last = new Int32Array(n), offR = new Int32Array(n);
  let cur = -1, tot = 0;
  for (let j = 0; j < n; j++) {
    if (mxAt[j] > cur) cur = mxAt[j];
    last[j] = Math.max(j, cur); offR[j] = tot; tot += last[j] - j + 1;
  }
  const R = new Float64Array(tot), piv = new Uint8Array(n), w = new Float64Array(n);
  const redundant = [];
  for (const c of cons) {
    const nv = c.cols.length;
    for (let r = 0; r < c.nr; r++) {
      let mn = n, mx = -1;
      for (let p = 0; p < nv; p++) {
        const v = c.jb[r * nv + p], col = c.cols[p];
        if (Math.abs(v) >= QTOL) { w[col] = v; if (col < mn) mn = col; if (col > mx) mx = col; }
      }
      let indep = false, hi = mx;
      for (let j = mn; j <= hi; j++) {
        const wj = w[j];
        if (wj === 0) continue;
        if (Math.abs(wj) < QTOL) { w[j] = 0; continue; }
        const oj = offR[j], lj = last[j];
        if (!piv[j]) { // new pivot: row becomes R row j
          for (let k = j; k <= lj; k++) { R[oj + k - j] = w[k]; w[k] = 0; }
          piv[j] = 1; indep = true; break;
        }
        const a = R[oj], rr = Math.hypot(a, wj), cs = a / rr, sn = wj / rr;
        for (let k = j; k <= lj; k++) { const t = R[oj + k - j], u = w[k]; R[oj + k - j] = cs * t + sn * u; w[k] = cs * u - sn * t; }
        w[j] = 0; if (lj > hi) hi = lj;
      }
      if (!indep) { if (c.id != null) redundant.push(c.id); for (let k = Math.max(mn, 0); k <= Math.min(hi, n - 1); k++) w[k] = 0; }
    }
  }
  let nullity = 0;
  const freeLocal = new Uint8Array(n), x = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    if (piv[j]) continue;
    nullity++;
    x.fill(0, 0, j + 1);
    // R_II x_I = R[I, j]  (pivot rows/cols only, back substitution)
    for (let i = j - 1; i >= 0; i--) {
      if (!piv[i] || last[i] < j) continue;
      const oi = offR[i];
      let s = R[oi + j - i];
      const hiK = Math.min(last[i], j - 1);
      for (let k = i + 1; k <= hiK; k++) if (piv[k]) s -= R[oi + k - i] * x[k];
      x[i] = s / R[oi];
    }
    let nn = 1;
    for (let i = 0; i < j; i++) nn += x[i] * x[i];
    nn = Math.sqrt(nn);
    freeLocal[j] = 1;
    for (let i = 0; i < j; i++) if (Math.abs(x[i]) > 1e-5 * nn) freeLocal[i] = 1;
  }
  return { rank: n - nullity, nullity, freeLocal, redundant };
}

// ---------------------------------------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------------------------------------

/**
 * Solve the sketch in place. See docs/SPEC.md. result = {ok, dof, status, conflicts, free, iterations, residual}
 * `residual` is the max absolute residual over all real constraints (drag excluded). When status is
 * 'conflict' the geometry holds the least-squares compromise; callers may revert to their own snapshot.
 */
export function solveSketch(sketch, opts) {
  opts = opts || {};
  const bad = { ok: false, dof: 0, status: 'conflict', conflicts: [], free: [], iterations: 0, residual: NaN };
  let m;
  try { m = buildModel(sketch); } catch (e) { return bad; }
  try { return run(sketch, m, opts); } catch (e) { return bad; } // sketch untouched until write-back
}

function run(sketch, m, opts) {
  const X = m.X, n = m.n, fixed = m.fixed;
  const maxIter = opts.maxIter > 0 ? opts.maxIter : 100;
  const conflicts = [], invalid = [];
  const list = Array.isArray(sketch.constraints) ? sketch.constraints : [];
  // pass 1: `fixed` constraints lock their points
  for (const c of list) {
    if (c && c.type === 'fixed' && Array.isArray(c.refs)) {
      const d = c.refs.length === 1 ? m.ref(c.refs[0]) : null;
      if (d && d.k === 'p') fixed[d.s] = fixed[d.s + 1] = 1;
    }
  }
  // pass 2: compile. Arc implicit constraints first so real constraints are flagged redundant before them.
  const cons = [];
  const addCon = con => {
    const fs = [...new Set(con.slots)].filter(s => !fixed[s]);
    con.free = fs; cons.push(con);
  };
  for (const e of m.byId.values()) {
    if (e.type !== 'arc') continue;
    const d = m.ref(e.id); if (!d) continue;
    addCon({ id: null, nr: 1, slots: [d.c, d.c + 1, d.a, d.a + 1, d.b, d.b + 1],
             fn: (X, o, i) => { o[i] = dist(X, d.c, d.a) - dist(X, d.c, d.b); } });
  }
  for (const c of list) {
    const con = c && compile(m, c);
    if (!con) { if (c && c.id != null) invalid.push(c.id); continue; }
    if (con.nr > 0) addCon(con);
  }
  const isR = new Uint8Array(n);
  for (const e of m.byId.values()) if (e.type === 'circle') isR[m.slot.get(e.id)] = 1;

  // components
  const comps = buildComponents(cons, n);
  const compOf = new Int32Array(n).fill(-1);
  comps.forEach((cp, i) => { for (const s of cp.vars) compOf[s] = i; });

  // drag
  let dragSlot = -1, dc = null;
  const dg = opts.drag;
  if (dg && dg.id != null && Number.isFinite(dg.x) && Number.isFinite(dg.y)) {
    const d = m.ref(dg.id);
    if (d && d.k === 'p' && !fixed[d.s]) dragSlot = d.s;
  }
  let dragComp = -1;
  if (dragSlot >= 0) {
    if (compOf[dragSlot] < 0) { X[dragSlot] = dg.x; X[dragSlot + 1] = dg.y; } // unconstrained point
    else {
      dragComp = compOf[dragSlot];
      const s = dragSlot, loc = comps[dragComp].vars;
      dc = { id: null, nr: 2, free: [s, s + 1], slots: [s, s + 1], tx: dg.x, ty: dg.y,
             fn: (X, o, i) => { o[i] = DRAG_W * (X[s] - dc.tx); o[i + 1] = DRAG_W * (X[s + 1] - dc.ty); } };
      dc.cols = Int32Array.from([loc.indexOf(s), loc.indexOf(s + 1)]);
      dc.jb = new Float64Array(4);
    }
  }

  let iterations = 0;
  comps.forEach((cp, i) => {
    if (i !== dragComp) { iterations += lm(cp.cons, cp, X, maxIter, isR); return; }
    // Drag: first follow the mouse with a soft pull (phase 1, loose tolerance), then satisfy the real
    // constraints exactly without the pull (phase 2). If that fails (very large jump on a stiff sketch),
    // retry walking the target in 8 sub-steps from the start, and finally give up on the drag.
    const dcons = cp.cons.concat([dc]), snap = cp.vars.map(v => X[v]);
    const feasible = () => cp.cons.every(c => !(maxRes(c, X) > TOL));
    const x0 = X[dragSlot], y0 = X[dragSlot + 1], gx = dg.x, gy = dg.y;
    for (const steps of [1, 8, 0]) {
      cp.vars.forEach((v, k) => { X[v] = snap[k]; });
      for (let k = 1; k <= steps; k++) {
        dc.tx = x0 + (gx - x0) * k / steps; dc.ty = y0 + (gy - y0) * k / steps;
        iterations += lm(dcons, cp, X, k < steps ? 30 : maxIter, isR, 1e-5);
      }
      iterations += lm(cp.cons, cp, X, maxIter, isR);
      if (feasible()) break;
    }
  });

  // NaN guard: restore previous geometry
  for (let i = 0; i < n; i++) if (!Number.isFinite(X[i])) {
    return { ok: false, dof: 0, status: 'conflict', conflicts: cons.filter(c => c.id != null).map(c => c.id).concat(invalid),
             free: [], iterations, residual: NaN };
  }

  // residuals / conflicts
  let residual = 0;
  const bad = [];
  for (const c of cons) {
    const r = maxRes(c, X);
    if (r > residual) residual = r;
    if (c.id != null && r > TOL) bad.push([c.id, r]);
  }
  let status;
  let redundant = [];
  const freeIds = new Set();
  let dof = 0;
  // DOF / null space per component (+ isolated variables)
  const inComp = new Uint8Array(n);
  for (const cp of comps) {
    const an = analyze(cp, X);
    dof += an.nullity;
    cp.vars.forEach((s, i) => { inComp[s] = 1; if (an.freeLocal[i]) freeIds.add(m.idOf[s]); });
    if (!bad.length) for (const id of an.redundant) redundant.push(id);
  }
  for (let s = 0; s < n; s++) if (!fixed[s] && !inComp[s]) { dof++; freeIds.add(m.idOf[s]); }
  // constraints with no free variable (all geometry fixed): redundant when satisfied
  if (!bad.length) for (const c of cons) if (c.id != null && !c.free.length) redundant.push(c.id);

  if (bad.length || invalid.length) {
    status = 'conflict';
    const mx = bad.reduce((a, b) => Math.max(a, b[1]), 0);
    bad.sort((a, b) => b[1] - a[1]);
    for (const [id, r] of bad) if (r >= 0.01 * mx) conflicts.push(id);
    for (const id of invalid) conflicts.push(id);
  } else if (redundant.length) {
    status = 'over';
    for (const id of redundant) conflicts.push(id);
  } else status = dof === 0 ? 'full' : 'under';

  // write back
  for (const [id, s] of m.slot) {
    const e = m.byId.get(id);
    if (e.type === 'point') { if (!m.fixed[s]) { e.x = X[s]; e.y = X[s + 1]; } }
    else e.r = X[s];
  }
  const free = [...freeIds].filter(id => id != null);
  return { ok: status !== 'conflict', dof, status, conflicts: [...new Set(conflicts)], free, iterations, residual };
}
