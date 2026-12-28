// Sketch geometry helpers: entities -> curves -> polylines -> loops -> regions. Pure functions.
import { gearProfile } from './gear.js';

export const TAU = Math.PI * 2;

export const pt = (sk, id) => sk.entities.find((e) => e.id === id);
export function byId(sk) {
  const m = new Map();
  for (const e of sk.entities) m.set(e.id, e);
  return m;
}

export function arcInfo(m, arc) {
  const c = m.get(arc.c), a = m.get(arc.a), b = m.get(arc.b);
  const r = Math.hypot(a.x - c.x, a.y - c.y);
  const a0 = Math.atan2(a.y - c.y, a.x - c.x);
  let a1 = Math.atan2(b.y - c.y, b.x - c.x);
  while (a1 <= a0 + 1e-9) a1 += TAU;
  return { cx: c.x, cy: c.y, r, a0, a1 };
}

/** Catmull-Rom (centripetal) through points -> sampled polyline */
export function sampleSpline(P, closed, perSeg = 14) {
  const n = P.length;
  if (n < 2) return P.slice();
  const out = [];
  const get = (i) => {
    if (closed) return P[((i % n) + n) % n];
    if (i < 0) return [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]];
    if (i >= n) return [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]];
    return P[i];
  };
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const d = (a, b) => Math.pow(Math.hypot(a[0] - b[0], a[1] - b[1]) || 1e-6, 0.5);
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    for (let k = 0; k < perSeg; k++) {
      const t = t1 + ((t2 - t1) * k) / perSeg;
      const L = (a, b, ta, tb) => [
        ((tb - t) / (tb - ta)) * a[0] + ((t - ta) / (tb - ta)) * b[0],
        ((tb - t) / (tb - ta)) * a[1] + ((t - ta) / (tb - ta)) * b[1],
      ];
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
      out.push(L(B1, B2, t1, t2));
    }
  }
  if (!closed) out.push(P[n - 1].slice());
  return out;
}

export function arcPoints(cx, cy, r, a0, a1, maxStepDeg = 6) {
  const n = Math.max(2, Math.ceil(((a1 - a0) * 180) / Math.PI / maxStepDeg));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

/** Normalised curves for export / drawing. spline -> poly. gear -> poly. */
export function sketchCurves(sk, { construction = true } = {}) {
  const m = byId(sk);
  const out = [];
  for (const e of sk.entities) {
    if (e.ref) continue;
    if (e.construction && !construction) continue;
    const cons = !!e.construction;
    if (e.type === 'line') {
      const a = m.get(e.a), b = m.get(e.b);
      if (a && b) out.push({ kind: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, construction: cons, id: e.id });
    } else if (e.type === 'circle') {
      const c = m.get(e.c);
      if (c) out.push({ kind: 'circle', cx: c.x, cy: c.y, r: e.r, construction: cons, id: e.id });
    } else if (e.type === 'arc') {
      if (m.get(e.c) && m.get(e.a) && m.get(e.b)) {
        const ai = arcInfo(m, e);
        out.push({ kind: 'arc', cx: ai.cx, cy: ai.cy, r: ai.r, a0: ai.a0, a1: ai.a1, construction: cons, id: e.id });
      }
    } else if (e.type === 'spline') {
      const P = e.pts.map((i) => m.get(i)).filter(Boolean).map((p) => [p.x, p.y]);
      if (P.length >= 2) out.push({ kind: 'poly', pts: sampleSpline(P, !!e.closed), closed: !!e.closed, construction: cons, id: e.id });
    } else if (e.type === 'gear') {
      const c = m.get(e.c);
      if (c && e._poly) out.push({ kind: 'poly', pts: e._poly.map((p) => [p[0] + c.x, p[1] + c.y]), closed: true, construction: cons, id: e.id });
    }
  }
  return out;
}

/** Build closed loops (arrays of [x,y]) from sketch geometry. Returns {loops:[{pts,ids}], open:[ids]} */
export function sketchLoops(sk, tol = 1e-4) {
  const m = byId(sk);
  const loops = [];
  // chains: items {ids, pts, a: key of start, b: key of end}
  const items = [];
  // merge coincident points via union-find on positions (and coincident constraints)
  const keyOf = (() => {
    const cells = new Map();
    const reps = [];
    return (x, y) => {
      const kx = Math.round(x / tol), ky = Math.round(y / tol);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++) {
          const v = cells.get(`${kx + dx},${ky + dy}`);
          if (v !== undefined && Math.hypot(reps[v][0] - x, reps[v][1] - y) < tol * 2) return v;
        }
      reps.push([x, y]);
      cells.set(`${kx},${ky}`, reps.length - 1);
      return reps.length - 1;
    };
  })();
  for (const e of sk.entities) {
    if (e.ref || e.construction) continue;
    if (e.type === 'line') {
      const a = m.get(e.a), b = m.get(e.b);
      if (!a || !b) continue;
      items.push({ id: e.id, pts: [[a.x, a.y], [b.x, b.y]] });
    } else if (e.type === 'arc') {
      if (!m.get(e.c) || !m.get(e.a) || !m.get(e.b)) continue;
      const ai = arcInfo(m, e);
      items.push({ id: e.id, pts: arcPoints(ai.cx, ai.cy, ai.r, ai.a0, ai.a1, 5) });
    } else if (e.type === 'spline') {
      const P = e.pts.map((i) => m.get(i)).filter(Boolean).map((p) => [p.x, p.y]);
      if (P.length < 2) continue;
      const pts = sampleSpline(P, !!e.closed);
      if (e.closed) loops.push({ pts, ids: [e.id] });
      else items.push({ id: e.id, pts });
    } else if (e.type === 'circle') {
      const c = m.get(e.c);
      if (!c || !(e.r > 1e-9)) continue;
      const n = Math.max(48, Math.min(240, Math.ceil(e.r * 8)));
      const pts = [];
      for (let i = 0; i < n; i++) pts.push([c.x + e.r * Math.cos((TAU * i) / n), c.y + e.r * Math.sin((TAU * i) / n)]);
      loops.push({ pts, ids: [e.id] });
    } else if (e.type === 'gear') {
      const c = m.get(e.c);
      if (!c || !e._poly) continue;
      loops.push({ pts: e._poly.map((p) => [p[0] + c.x, p[1] + c.y]), ids: [e.id] });
    }
  }
  const open = new Set();
  // chain items into loops
  const ends = new Map(); // key -> list of {item, end}
  for (const it of items) {
    it.ka = keyOf(...it.pts[0]);
    it.kb = keyOf(...it.pts[it.pts.length - 1]);
    for (const [k, end] of [[it.ka, 0], [it.kb, 1]]) {
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k).push({ it, end });
    }
  }
  const used = new Set();
  for (const start of items) {
    if (used.has(start)) continue;
    used.add(start);
    let pts = start.pts.slice();
    const ids = [start.id];
    let cur = start.kb;
    const first = start.ka;
    let closed = false;
    let guard = 0;
    while (guard++ < 10000) {
      if (cur === first) { closed = true; break; }
      const cands = (ends.get(cur) || []).filter((c) => !used.has(c.it));
      if (!cands.length) break;
      const c = cands[0];
      used.add(c.it);
      ids.push(c.it.id);
      const seg = c.end === 0 ? c.it.pts : c.it.pts.slice().reverse();
      pts = pts.concat(seg.slice(1));
      cur = c.end === 0 ? c.it.kb : c.it.ka;
    }
    if (closed) {
      pts.pop();
      if (pts.length >= 3) loops.push({ pts, ids });
    } else for (const i of ids) open.add(i);
  }
  return { loops, open: [...open] };
}

export function polyArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
}

export function pointInPoly(x, y, p) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const xi = p[i][0], yi = p[i][1], xj = p[j][0], yj = p[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Group loops into regions: outer loop + direct hole loops. Returns [{outer, holes:[], area, id}] */
export function sketchRegions(sk) {
  const { loops, open } = sketchLoops(sk);
  const L = loops.map((l, i) => ({ ...l, i, area: Math.abs(polyArea(l.pts)) }));
  // depth by containment of first vertex (use a robust interior-ish test: loop vertex)
  const parent = new Array(L.length).fill(-1);
  for (let i = 0; i < L.length; i++) {
    let best = -1;
    for (let j = 0; j < L.length; j++) {
      if (i === j || L[j].area <= L[i].area) continue;
      // test several vertices of i inside j
      const P = L[i].pts;
      let inCount = 0;
      const step = Math.max(1, Math.floor(P.length / 5));
      let tested = 0;
      for (let k = 0; k < P.length; k += step) {
        tested++;
        if (pointInPoly(P[k][0], P[k][1], L[j].pts)) inCount++;
      }
      if (inCount >= Math.ceil(tested / 2) && (best < 0 || L[j].area < L[best].area)) best = j;
    }
    parent[i] = best;
  }
  const depth = L.map((_, i) => { let d = 0, p = parent[i]; while (p >= 0) { d++; p = parent[p]; } return d; });
  const regions = [];
  L.forEach((l, i) => {
    if (depth[i] % 2 === 0) {
      const holes = L.filter((h, j) => parent[j] === i && depth[j] % 2 === 1);
      regions.push({ id: regions.length, outer: l.pts, holes: holes.map((h) => h.pts), area: l.area - holes.reduce((s, h) => s + h.area, 0), ids: l.ids });
    }
  });
  regions.sort((a, b) => b.area - a.area);
  regions.forEach((r, k) => (r.id = k));
  return { regions, open, loops };
}

/** Polygons for manifold: array of arrays of [x,y]; orientation fixed (outer CCW, holes CW) */
export function regionPolygons(region) {
  const out = [];
  let o = region.outer.map((p) => [p[0], p[1]]);
  if (polyArea(o) < 0) o.reverse();
  out.push(o);
  for (const h of region.holes) {
    const hh = h.map((p) => [p[0], p[1]]);
    if (polyArea(hh) > 0) hh.reverse();
    out.push(hh);
  }
  return out;
}

export function distPtSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export { gearProfile };
