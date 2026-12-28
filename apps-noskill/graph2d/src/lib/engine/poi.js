// Points of interest: roots, extrema, intercepts and intersections of the selected curve.

import { bisect, golden } from '../math/numeric.js';
import { isArr } from '../math/values.js';
import { toWx, toWy, toPy, toPx } from './plot.js';

const fin = (v) => typeof v === 'number' && Number.isFinite(v);

function scalarFn(plot, c = 0) {
  const fr = new Array(plot.nslots).fill(NaN);
  const swap = plot.type === 'fy';
  return (t) => {
    fr[swap ? 1 : 0] = t;
    let v;
    try { v = plot.fn(fr); } catch (e) { return NaN; }
    if (isArr(v)) v = v[c];
    if (!fin(v)) return NaN;
    fr[swap ? 0 : 1] = v;
    if (plot.restrict) { try { if (!plot.restrict(fr)) return NaN; } catch (e) { return NaN; } }
    return v;
  };
}

function curveIndex(plot, wx, wy) {
  const fr = new Array(plot.nslots).fill(NaN);
  fr[plot.type === 'fy' ? 1 : 0] = plot.type === 'fy' ? wy : wx;
  try {
    const v = plot.fn(fr);
    if (!isArr(v)) return 0;
    const target = plot.type === 'fy' ? wx : wy;
    let best = 0, bd = Infinity;
    v.forEach((u, i) => { const d = Math.abs(u - target); if (d < bd) { bd = d; best = i; } });
    return best;
  } catch (e) { return 0; }
}

function scan(g, lo, hi, N) {
  const xs = new Float64Array(N + 1), ys = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) { xs[i] = lo + ((hi - lo) * i) / N; ys[i] = g(xs[i]); }
  return { xs, ys };
}

function fxPOIs(plot, c, view, others, out) {
  const g = scalarFn(plot, c);
  const lo = toWx(view, 0), hi = toWx(view, view.w);
  const N = Math.min(1600, Math.max(400, Math.round(view.w * 1.5)));
  const { xs, ys } = scan(g, lo, hi, N);
  const span = hi - lo;
  let scale = 0;
  for (let i = 0; i <= N; i++) if (fin(ys[i])) scale = Math.max(scale, Math.abs(ys[i]));
  scale = Math.min(scale, 1e6);
  // roots
  for (let i = 0; i < N; i++) {
    const a = ys[i], b = ys[i + 1];
    if (!fin(a) || !fin(b)) continue;
    if (a === 0) { out.push({ x: xs[i], y: 0, kind: 'root' }); continue; }
    if (a * b < 0) {
      const r = bisect(g, xs[i], xs[i + 1], a, b);
      const fr = g(r);
      if (fin(fr) && Math.abs(fr) < 1e-6 * (1 + Math.max(Math.abs(a), Math.abs(b)))) out.push({ x: Math.abs(r) < span * 1e-12 ? 0 : r, y: 0, kind: 'root' });
    }
  }
  // extrema
  for (let i = 1; i < N; i++) {
    const y0 = ys[i - 1], y1 = ys[i], y2 = ys[i + 1];
    if (!fin(y0) || !fin(y1) || !fin(y2)) continue;
    const d1 = y1 - y0, d2 = y2 - y1;
    let dir = 0;
    if (d1 > 0 && d2 < 0) dir = 1; else if (d1 < 0 && d2 > 0) dir = -1;
    else if (d1 === 0 && d2 !== 0 && i > 1) continue;
    if (!dir) continue;
    const x = golden(g, xs[i - 1], xs[i + 1], dir);
    const v = g(x);
    if (!fin(v) || Math.abs(v) > 1e7) continue;
    const dl = span * 1e-4;
    const vl = g(x - dl), vr = g(x + dl);
    if (!fin(vl) || !fin(vr)) continue;
    if (dir === 1 ? (v < vl - 1e-12 * (1 + Math.abs(v)) || v < vr - 1e-12 * (1 + Math.abs(v))) : (v > vl + 1e-12 * (1 + Math.abs(v)) || v > vr + 1e-12 * (1 + Math.abs(v)))) continue;
    if (Math.abs(v) < 1e-9 * (1 + scale)) { out.push({ x, y: 0, kind: 'root' }); continue; }
    // reject kinks that are not smooth extrema only if both neighbours are far away in value (poles)
    if (Math.abs(vl - v) > 0.5 * (1 + scale) && Math.abs(vr - v) > 0.5 * (1 + scale)) continue;
    out.push({ x, y: v, kind: dir === 1 ? 'max' : 'min' });
  }
  if (lo < 0 && hi > 0) {
    const v = g(0);
    if (fin(v)) out.push({ x: 0, y: v, kind: 'yint' });
  }
  // intersections with other explicit curves
  for (const o of others) {
    const co = o.index ?? 0;
    const g2 = scalarFn(o.plot, co);
    const h = (x) => { const a = g(x), b = g2(x); return fin(a) && fin(b) ? a - b : NaN; };
    const { xs: hx, ys: hy } = scan(h, lo, hi, N);
    for (let i = 0; i < N; i++) {
      const a = hy[i], b = hy[i + 1];
      if (!fin(a) || !fin(b)) continue;
      if (a === 0) { out.push({ x: hx[i], y: g(hx[i]), kind: 'int' }); continue; }
      if (a * b < 0) {
        const r = bisect(h, hx[i], hx[i + 1], a, b);
        const hr = h(r);
        if (fin(hr) && Math.abs(hr) < 1e-6 * (1 + Math.max(Math.abs(a), Math.abs(b)))) out.push({ x: r, y: g(r), kind: 'int' });
      }
    }
  }
}

function segInt(ax, ay, bx, by, cx, cy, dx, dy) {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(d) < 1e-12) return null;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [ax + t * (bx - ax), ay + t * (by - ay)];
}

function bbox(l) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < l.length; i += 2) { x0 = Math.min(x0, l[i]); x1 = Math.max(x1, l[i]); y0 = Math.min(y0, l[i + 1]); y1 = Math.max(y1, l[i + 1]); }
  return [x0, y0, x1, y1];
}

function polyPairs(linesA, linesB, view, out, kind) {
  let work = 0;
  for (const la of linesA) {
    const ba = bbox(la);
    for (const lb of linesB) {
      const bb = bbox(lb);
      if (ba[2] < bb[0] || bb[2] < ba[0] || ba[3] < bb[1] || bb[3] < ba[1]) continue;
      for (let i = 0; i + 3 < la.length; i += 2) {
        const ax = la[i], ay = la[i + 1], bx = la[i + 2], by = la[i + 3];
        const sx0 = Math.min(ax, bx), sx1 = Math.max(ax, bx), sy0 = Math.min(ay, by), sy1 = Math.max(ay, by);
        if (sx1 < bb[0] || sx0 > bb[2] || sy1 < bb[1] || sy0 > bb[3]) continue;
        for (let j = 0; j + 3 < lb.length; j += 2) {
          if (++work > 6e6) return;
          const cx = lb[j], cy = lb[j + 1], dx = lb[j + 2], dy = lb[j + 3];
          if (Math.max(cx, dx) < sx0 || Math.min(cx, dx) > sx1 || Math.max(cy, dy) < sy0 || Math.min(cy, dy) > sy1) continue;
          const p = segInt(ax, ay, bx, by, cx, cy, dx, dy);
          if (p && p[0] >= 0 && p[0] <= view.w && p[1] >= 0 && p[1] <= view.h) out.push({ x: toWx(view, p[0]), y: toWy(view, p[1]), kind });
        }
      }
    }
  }
}

/**
 * @param hit  {prim, ...} the hit-test result for the selected curve
 * @param prims scene prims
 * @param wx, wy click position in world coords
 */
export function computePOIs(engine, items, prims, hit, view, wx, wy) {
  const out = [];
  const sel = hit.prim;
  const plot = sel.plot;
  if (!plot) return out;
  const hiddenIds = new Set(items.filter((i) => i.hidden).map((i) => i.id));
  const otherFx = [];
  for (const node of engine.nodes) {
    if (hiddenIds.has(node.id) || node.error) continue;
    for (const p of node.plots) {
      if (p === plot) continue;
      if (p.type === 'fx' && plot.type === 'fx') otherFx.push({ plot: p, index: 0 });
    }
  }
  if (plot.type === 'fx') {
    const c = curveIndex(plot, wx, wy);
    fxPOIs(plot, c, view, otherFx, out);
  }
  // generic polyline intersections (everything except fx-vs-fx, which is handled precisely above)
  const selLines = sel.k === 'poly' ? sel.lines : [];
  const others = prims.filter((p) => p.k === 'poly' && p !== sel && p.plot && p.plot !== plot && !(plot.type === 'fx' && p.plot.type === 'fx'));
  const w = view.w, h = view.h;
  const y0 = toPy(view, 0), x0 = toPx(view, 0);
  if (plot.type !== 'fx') {
    if (y0 >= 0 && y0 <= h) polyPairs(selLines, [[-5, y0, w + 5, y0]], view, out, 'root');
    if (x0 >= 0 && x0 <= w) polyPairs(selLines, [[x0, -5, x0, h + 5]], view, out, 'yint');
  }
  for (const o of others) polyPairs(selLines, o.lines, view, out, 'int');
  // fx vs fy/other: also vertical lines etc. are handled by polylines above

  // finalise: snap, dedupe
  const res = [];
  const px = (p) => [toPx(view, p.x), toPy(view, p.y)];
  for (const p of out) {
    if (!fin(p.x) || !fin(p.y)) continue;
    const q = { ...p };
    if (Math.abs(q.x) < 1e-10) q.x = 0;
    if (Math.abs(q.y) < 1e-10) q.y = 0;
    const [sx, sy] = px(q);
    if (sx < -2 || sx > w + 2 || sy < -2 || sy > h + 2) continue;
    if (res.some((r) => { const [rx, ry] = px(r); return Math.hypot(rx - sx, ry - sy) < 3; })) continue;
    res.push(q);
    if (res.length >= 60) break;
  }
  return res;
}
