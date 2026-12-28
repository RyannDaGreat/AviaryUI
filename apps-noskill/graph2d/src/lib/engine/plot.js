// Geometry generation: turns plot descriptors into drawing primitives in screen pixels.

import { P, Poly, isArr } from '../math/values.js';

export function makeView(cx, cy, sx, sy, w, h) {
  return { cx, cy, sx, sy, w, h };
}
export const toPx = (v, x) => v.w / 2 + (x - v.cx) * v.sx;
export const toPy = (v, y) => v.h / 2 - (y - v.cy) * v.sy;
export const toWx = (v, px) => v.cx + (px - v.w / 2) / v.sx;
export const toWy = (v, py) => v.cy - (py - v.h / 2) / v.sy;
export const viewKey = (v) => `${v.cx.toPrecision(12)},${v.cy.toPrecision(12)},${v.sx.toPrecision(10)},${v.sy.toPrecision(10)},${v.w}x${v.h}`;

const CLAMP = 1e6;

// Per-node time budget so a pathological expression can never freeze the page.
let deadline = Infinity;
let evalCount = 0;
function guard() {
  if ((++evalCount & 255) === 0 && performance.now() > deadline) throw new Error('Plotting this took too long and was stopped. Try a simpler expression or zoom in.');
}
export function setDeadline(ms) { deadline = performance.now() + ms; evalCount = 0; }
const cl = (v) => (v > CLAMP ? CLAMP : v < -CLAMP ? -CLAMP : v);

export function makeCanvas(w, h) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  throw new Error('No canvas available');
}

// ---------- adaptive polyline builder ----------

/**
 * pt(t) -> [px, py] | null. Returns an array of polylines (flat [x0,y0,x1,y1,...]).
 */
export function buildCurve(pt, t0, t1, n0, view, maxDepth = 10, tol = 0.25) {
  const out = [];
  let cur = null;
  let budget = 30000;
  const { w, h } = view;
  const M = 150;
  const farOff = (a, b) =>
    (a[0] < -M && b[0] < -M) || (a[0] > w + M && b[0] > w + M) || (a[1] < -M && b[1] < -M) || (a[1] > h + M && b[1] > h + M);

  const start = (p) => { cur = [p[0], p[1]]; out.push(cur); };
  const add = (p) => { if (!cur) start(p); else cur.push(p[0], p[1]); };
  const brk = () => { cur = null; };

  const seg = (ta, pa, tb, pb, depth) => {
    if (pa && pb) {
      if (!cur) start(pa);
      if (depth >= maxDepth || budget <= 0 || farOff(pa, pb)) {
        if (depth >= maxDepth) {
          const d = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
          if (d > 12 && budget > 0) { brk(); add(pb); return; }
        }
        add(pb);
        return;
      }
      const tm = (ta + tb) / 2;
      const pm = pt(tm); budget--;
      if (!pm) { seg(ta, pa, tm, null, depth + 1); seg(tm, null, tb, pb, depth + 1); return; }
      const dx = pm[0] - (pa[0] + pb[0]) / 2, dy = pm[1] - (pa[1] + pb[1]) / 2;
      if (dx * dx + dy * dy > tol * tol) {
        seg(ta, pa, tm, pm, depth + 1);
        seg(tm, pm, tb, pb, depth + 1);
      } else add(pb);
      return;
    }
    if (pa && !pb) {
      // valid -> invalid : bisect for the boundary
      if (!cur) start(pa);
      let lo = ta, hi = tb, plo = pa;
      for (let i = 0; i < 28; i++) {
        const m = (lo + hi) / 2;
        const pm = pt(m);
        if (pm) { lo = m; plo = pm; } else hi = m;
        if (Math.abs(hi - lo) < 1e-13 * Math.max(1, Math.abs(m))) break;
      }
      budget -= 28;
      if (plo !== pa) add(plo);
      brk();
      return;
    }
    if (!pa && pb) {
      let lo = ta, hi = tb, phi = pb;
      for (let i = 0; i < 28; i++) {
        const m = (lo + hi) / 2;
        const pm = pt(m);
        if (pm) { hi = m; phi = pm; } else lo = m;
        if (Math.abs(hi - lo) < 1e-13 * Math.max(1, Math.abs(m))) break;
      }
      budget -= 28;
      brk();
      start(phi);
      if (phi !== pb) add(pb);
      return;
    }
    brk();
  };

  let tPrev = t0, pPrev = pt(t0);
  for (let i = 1; i <= n0; i++) {
    const t = t0 + ((t1 - t0) * i) / n0;
    const p = pt(t);
    seg(tPrev, pPrev, t, p, 0);
    tPrev = t; pPrev = p;
  }
  return out.filter((l) => l.length >= 4 || false);
}

function numOrNaN(v) {
  return typeof v === 'number' ? v : (typeof v === 'boolean' ? (v ? 1 : 0) : NaN);
}

// ---------- explicit curves y=f(x) / x=f(y) ----------

export function explicitCurves(plot, view, quality) {
  const swap = plot.type === 'fy';
  const { w, h } = view;
  const fr = new Array(plot.nslots).fill(NaN);
  const fn = plot.fn, restrict = plot.restrict;
  const ia = swap ? 1 : 0, ib = swap ? 0 : 1; // ia: independent slot, ib: dependent slot
  // find number of curves (list-valued functions)
  const lo = swap ? toWy(view, h) : toWx(view, 0);
  const hi = swap ? toWy(view, 0) : toWx(view, w);
  let count = 1;
  for (let i = 0; i <= 8; i++) {
    fr[ia] = lo + ((hi - lo) * i) / 8;
    const v = fn(fr);
    if (isArr(v)) { count = Math.max(count, v.length); if (v.length) break; }
  }
  if (count > 200) throw new Error(`This list has ${count} items; at most 200 curves can be drawn at once`);
  const cache = new Map();
  const evalFn = (t) => {
    let v = cache.get(t);
    if (v === undefined) { fr[ia] = t; v = fn(fr); if (cache.size < 6000) cache.set(t, v); }
    return v;
  };
  const results = [];
  const clip = swap ? (hi - lo) : (hi - lo);
  for (let c = 0; c < count; c++) {
    const pick = (v) => (isArr(v) ? numOrNaN(v[c]) : (c === 0 ? numOrNaN(v) : NaN));
    const pt = (t) => {
      guard();
      const v = pick(count > 1 ? evalFn(t) : (fr[ia] = t, fn(fr)));
      fr[ia] = t;
      if (!Number.isFinite(v)) return null;
      fr[ib] = v;
      if (restrict && !restrict(fr)) return null;
      return swap ? [cl(toPx(view, v)), cl(toPy(view, t))] : [cl(toPx(view, t)), cl(toPy(view, v))];
    };
    const n0 = Math.max(10, Math.ceil((swap ? h : w) / (quality ? 1 : 2.5)));
    const lines = buildCurve(pt, lo - clip * 0.002, hi + clip * 0.002, n0, view, quality ? 11 : 6);
    results.push(...lines);
  }
  return results;
}

// ---------- parametric / polar ----------

export function paramCurves(plot, view, quality) {
  const fr = new Array(plot.nslots).fill(NaN);
  const tmin = plot.tmin(), tmax = plot.tmax();
  if (!Number.isFinite(tmin) || !Number.isFinite(tmax) || tmax < tmin) return [];
  const slot = plot.slot;
  const restrict = plot.restrict;
  const polar = plot.type === 'polar';
  const pt = (t) => {
    guard();
    fr[slot] = t;
    let x, y;
    if (polar) {
      const r = numOrNaN(plot.fn(fr));
      if (!Number.isFinite(r)) return null;
      x = r * Math.cos(t); y = r * Math.sin(t);
      fr[0] = x; fr[1] = y; fr[4] = r;
    } else {
      const v = plot.fn(fr);
      if (!(v instanceof P)) return null;
      x = v.x; y = v.y;
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (restrict && !restrict(fr)) return null;
    return [cl(toPx(view, x)), cl(toPy(view, y))];
  };
  const n0 = Math.min(6000, Math.max(quality ? 500 : 200, Math.ceil((tmax - tmin) * (quality ? 60 : 25))));
  return buildCurve(pt, tmin, tmax, n0, view, quality ? 12 : 7);
}

// ---------- implicit curves (marching squares with local refinement) ----------

export function implicitCurves(plot, view, quality) {
  const { w, h } = view;
  const cell = quality ? 4 : 8;
  const fr = new Array(plot.nslots).fill(NaN);
  const F = plot.fn;
  const sx = view.sx, sy = view.sy;
  const setXY = (px, py) => { fr[0] = view.cx + (px - w / 2) / sx; fr[1] = view.cy - (py - h / 2) / sy; };
  const ev = (px, py) => {
    guard();
    setXY(px, py);
    if (plot.polar) {
      const x = fr[0], y = fr[1];
      fr[4] = Math.hypot(x, y); fr[3] = Math.atan2(y, x);
    }
    const v = F(fr);
    return typeof v === 'number' ? v : NaN;
  };
  const nx = Math.ceil(w / cell) + 1, ny = Math.ceil(h / cell) + 1;
  const vals = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) vals[j * nx + i] = ev(i * cell, j * cell);
  const segs = [];

  const cross = (x0, y0, v0, x1, y1, v1, refine) => {
    // returns [x, y] or null (pole)
    let a = 0, b = 1, fa = v0, fb = v1;
    let t = fa / (fa - fb);
    if (!(t >= 0 && t <= 1)) t = 0.5;
    if (!refine) return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    let best = Infinity;
    for (let it = 0; it < 5; it++) {
      const px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
      const fv = ev(px, py);
      if (!Number.isFinite(fv)) return null;
      best = Math.min(best, Math.abs(fv));
      if (fv === 0) break;
      if ((fv > 0) === (fa > 0)) { a = t; fa = fv; } else { b = t; fb = fv; }
      const nt = a - (fa * (b - a)) / (fb - fa);
      t = (it % 2 === 1 || !(nt > a && nt < b)) ? (a + b) / 2 : nt;
    }
    if (best > Math.max(Math.abs(v0), Math.abs(v1))) return null;
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  };

  const doCell = (x0, y0, size, v00, v10, v11, v01, depth) => {
    if (!(Number.isFinite(v00) && Number.isFinite(v10) && Number.isFinite(v11) && Number.isFinite(v01))) return;
    const b = (v00 > 0 ? 1 : 0) | (v10 > 0 ? 2 : 0) | (v11 > 0 ? 4 : 0) | (v01 > 0 ? 8 : 0);
    if (b === 0 || b === 15) {
      if (depth < 2 && size > 3) {
        const mn = Math.min(Math.abs(v00), Math.abs(v10), Math.abs(v11), Math.abs(v01));
        const mx = Math.max(v00, v10, v11, v01), lo = Math.min(v00, v10, v11, v01);
        if (mn < 0.5 * (mx - lo) && mn > 0) {
          const vc = ev(x0 + size / 2, y0 + size / 2);
          if (Number.isFinite(vc) && (vc > 0) !== (b === 15)) subdivide(x0, y0, size, v00, v10, v11, v01, vc, depth);
        }
      }
      return;
    }
    const x1 = x0 + size, y1 = y0 + size;
    const refine = size > 2.5;
    const T = () => cross(x0, y0, v00, x1, y0, v10, refine);
    const R = () => cross(x1, y0, v10, x1, y1, v11, refine);
    const B = () => cross(x0, y1, v01, x1, y1, v11, refine);
    const L = () => cross(x0, y0, v00, x0, y1, v01, refine);
    const push = (p, q) => { if (p && q && (Math.abs(p[0] - q[0]) > 1e-6 || Math.abs(p[1] - q[1]) > 1e-6)) segs.push(p[0], p[1], q[0], q[1]); };
    switch (b) {
      case 1: case 14: push(L(), T()); break;
      case 2: case 13: push(T(), R()); break;
      case 3: case 12: push(L(), R()); break;
      case 4: case 11: push(R(), B()); break;
      case 6: case 9: push(T(), B()); break;
      case 7: case 8: push(L(), B()); break;
      case 5: case 10: {
        const vc = (v00 + v10 + v11 + v01) / 4;
        const pos = vc > 0;
        if ((b === 5) === pos) { push(T(), R()); push(L(), B()); }
        else { push(L(), T()); push(R(), B()); }
        break;
      }
      default: break;
    }
  };
  const subdivide = (x0, y0, size, v00, v10, v11, v01, vc, depth) => {
    const hs = size / 2, xm = x0 + hs, ym = y0 + hs;
    const vt = ev(xm, y0), vr = ev(x0 + size, ym), vb = ev(xm, y0 + size), vl = ev(x0, ym);
    doCell(x0, y0, hs, v00, vt, vc, vl, depth + 1);
    doCell(xm, y0, hs, vt, v10, vr, vc, depth + 1);
    doCell(xm, ym, hs, vc, vr, v11, vb, depth + 1);
    doCell(x0, ym, hs, vl, vc, vb, v01, depth + 1);
  };

  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const v00 = vals[j * nx + i], v10 = vals[j * nx + i + 1], v01 = vals[(j + 1) * nx + i], v11 = vals[(j + 1) * nx + i + 1];
      doCell(i * cell, j * cell, cell, v00, v10, v11, v01, 0);
    }
  }
  // restriction filter at segment midpoints
  let flat = segs;
  if (plot.restrict) {
    flat = [];
    for (let k = 0; k < segs.length; k += 4) {
      const mx = (segs[k] + segs[k + 2]) / 2, my = (segs[k + 1] + segs[k + 3]) / 2;
      setXY(mx, my);
      if (plot.polar) { fr[4] = Math.hypot(fr[0], fr[1]); fr[3] = Math.atan2(fr[1], fr[0]); }
      if (plot.restrict(fr)) flat.push(segs[k], segs[k + 1], segs[k + 2], segs[k + 3]);
    }
  }
  return chainSegments(flat).filter((l) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < l.length; i += 2) { x0 = Math.min(x0, l[i]); x1 = Math.max(x1, l[i]); y0 = Math.min(y0, l[i + 1]); y1 = Math.max(y1, l[i + 1]); }
    return Math.max(x1 - x0, y1 - y0) > 0.75;
  });
}

function chainSegments(s) {
  const n = s.length / 4;
  if (!n) return [];
  const key = (x, y) => `${Math.round(x * 4)},${Math.round(y * 4)}`;
  const ends = new Map();
  for (let i = 0; i < n; i++) {
    for (let e = 0; e < 2; e++) {
      const k = key(s[i * 4 + e * 2], s[i * 4 + e * 2 + 1]);
      let l = ends.get(k);
      if (!l) { l = []; ends.set(k, l); }
      l.push(i * 2 + e);
    }
  }
  const used = new Uint8Array(n);
  const lines = [];
  const extend = (pts, forward) => {
    for (;;) {
      const x = forward ? pts[pts.length - 2] : pts[0];
      const y = forward ? pts[pts.length - 1] : pts[1];
      const l = ends.get(key(x, y));
      let found = -1;
      if (l) for (const code of l) { if (!used[code >> 1]) { found = code; break; } }
      if (found < 0) return;
      const si = found >> 1, e = found & 1;
      used[si] = 1;
      const ox = s[si * 4 + (1 - e) * 2], oy = s[si * 4 + (1 - e) * 2 + 1];
      if (forward) pts.push(ox, oy); else pts.unshift(ox, oy);
    }
  };
  for (let i = 0; i < n; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const pts = [s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3]];
    extend(pts, true);
    extend(pts, false);
    lines.push(pts);
  }
  return lines;
}

// ---------- region shading ----------

export function regionRaster(plot, view, quality, rgb) {
  // Hierarchical evaluation: a coarse grid classifies cells; only mixed cells are refined to the fine grid.
  const { w, h } = view;
  const fine = quality ? 1 : 6;
  const k = quality ? 8 : 2; // fine blocks per coarse cell side
  const coarse = fine * k;
  const cw = Math.max(1, Math.ceil(w / fine)), ch = Math.max(1, Math.ceil(h / fine));
  const mask = new Uint8Array(cw * ch);
  const fr = new Array(plot.nslots).fill(NaN);
  const pred = plot.pred;
  const sx = view.sx, sy = view.sy;
  const test = (px, py) => {
    guard();
    fr[0] = view.cx + (px - w / 2) / sx;
    fr[1] = view.cy - (py - h / 2) / sy;
    if (plot.polar) { fr[4] = Math.hypot(fr[0], fr[1]); fr[3] = Math.atan2(fr[1], fr[0]); }
    const ok = pred(fr);
    return ok === true || (isArr(ok) && ok.length > 0 && ok.every(Boolean));
  };
  const nx = Math.ceil(w / coarse) + 1, ny = Math.ceil(h / coarse) + 1;
  const corner = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) corner[j * nx + i] = test(i * coarse, j * coarse) ? 1 : 0;
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const s = corner[j * nx + i] + corner[j * nx + i + 1] + corner[(j + 1) * nx + i] + corner[(j + 1) * nx + i + 1];
      const fi0 = i * k, fj0 = j * k;
      const fi1 = Math.min(cw, fi0 + k), fj1 = Math.min(ch, fj0 + k);
      if (s === 4) {
        for (let fj = fj0; fj < fj1; fj++) for (let fi = fi0; fi < fi1; fi++) mask[fj * cw + fi] = 255;
      } else if (s > 0 || test(i * coarse + coarse / 2, j * coarse + coarse / 2)) {
        for (let fj = fj0; fj < fj1; fj++) {
          for (let fi = fi0; fi < fi1; fi++) {
            if (quality) {
              // 2x2 supersampling gives anti-aliased edges
              let c = 0;
              if (test(fi + 0.25, fj + 0.25)) c++;
              if (test(fi + 0.75, fj + 0.25)) c++;
              if (test(fi + 0.25, fj + 0.75)) c++;
              if (test(fi + 0.75, fj + 0.75)) c++;
              mask[fj * cw + fi] = c * 63.75;
            } else if (test((fi + 0.5) * fine, (fj + 0.5) * fine)) mask[fj * cw + fi] = 255;
          }
        }
      }
    }
  }
  let i0 = cw, i1 = -1, j0 = ch, j1 = -1;
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) if (mask[j * cw + i]) { if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
  if (i1 < 0) return null;
  const bw = i1 - i0 + 1, bh = j1 - j0 + 1;
  const canvas = makeCanvas(bw, bh);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(bw, bh);
  const data = img.data;
  for (let j = 0; j < bh; j++) {
    for (let i = 0; i < bw; i++) {
      const a = mask[(j + j0) * cw + i + i0];
      if (a) {
        const o = (j * bw + i) * 4;
        data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2]; data[o + 3] = a;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, x: i0 * fine, y: j0 * fine, w: bw * fine, h: bh * fine };
}

// ---------- points ----------

export function collectPoints(value) {
  if (value instanceof P) return [value];
  if (isArr(value)) return value.filter((p) => p instanceof P);
  return [];
}
export function isPointValue(v) {
  return v instanceof P || v instanceof Poly || (isArr(v) && v.length > 0 && v[0] instanceof P);
}

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return [60, 60, 60];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const DASHES = { solid: [], dashed: [9, 6], dotted: [2, 5] };

/**
 * Build primitives for one node. Returns { prims, error }.
 */
export function buildNodePrims(node, item, view, quality) {
  const prims = [];
  const style = item.style || {};
  const color = item.color || '#2d70b3';
  const width = style.width ?? 2.5;
  const dash = DASHES[style.dash || 'solid'] || [];
  const nodeId = node.id;
  let error = null;
  setDeadline(quality ? 3000 : 900);
  for (const plot of node.plots) {
    try {
      switch (plot.type) {
        case 'fx': case 'fy': {
          if (width <= 0) break;
          const lines = explicitCurves(plot, view, quality);
          if (lines.length) prims.push({ k: 'poly', lines, color, w: width, dash, nodeId, plot });
          break;
        }
        case 'param': case 'polar': {
          if (width <= 0) break;
          const lines = paramCurves(plot, view, quality);
          if (lines.length) prims.push({ k: 'poly', lines, color, w: width, dash, nodeId, plot });
          break;
        }
        case 'implicit': {
          if (width <= 0) break;
          const lines = implicitCurves(plot, view, quality);
          if (lines.length) prims.push({ k: 'poly', lines, color, w: width, dash: plot.dashed && !dash.length ? DASHES.dashed : dash, nodeId, plot });
          break;
        }
        case 'region': {
          const rgb = hexToRgb(color);
          const alpha = style.fill ?? 0.3;
          if (alpha > 0) {
            const r = regionRaster(plot, view, quality, rgb);
            if (r) prims.push({ k: 'raster', canvas: r.canvas, rx: r.x, ry: r.y, rw: r.w, rh: r.h, alpha, nodeId, plot, region: true });
          }
          if (width > 0) {
            for (const b of plot.boundaries) {
              const lines = implicitCurves(b, view, quality);
              if (lines.length) prims.push({ k: 'poly', lines, color, w: width, dash: b.dashed && !dash.length ? DASHES.dashed : dash, nodeId, plot: b });
            }
          }
          break;
        }
        case 'points': case 'value': {
          const v = plot.get();
          pointsPrims(prims, v, plot, item, view, nodeId, color, width, dash);
          break;
        }
        case 'tablecol': {
          const xs = plot.xs(), ys = plot.ys();
          const n = Math.min(xs.length, ys.length);
          const pts = [];
          const meta = [];
          for (let i = 0; i < n; i++) {
            if (Number.isFinite(xs[i]) && Number.isFinite(ys[i])) { pts.push(xs[i], ys[i]); meta.push(i); }
          }
          const screen = [];
          for (let i = 0; i < pts.length; i += 2) screen.push(toPx(view, pts[i]), toPy(view, pts[i + 1]));
          if (style.lines && screen.length >= 4) prims.push({ k: 'poly', lines: [screen], color: plot.color || color, w: Math.max(1, width), dash, nodeId, plot });
          if (style.points !== false) {
            prims.push({ k: 'dots', pts: screen, r: style.size ?? 5, color: plot.color || color, nodeId, plot, rows: meta, world: pts, draggable: true });
          }
          break;
        }
        default: break;
      }
    } catch (e) {
      error = e && e.message ? e.message : String(e);
    }
  }
  return { prims, error };
}

function pointsPrims(prims, v, plot, item, view, nodeId, color, width, dash) {
  const style = item.style || {};
  if (v instanceof Poly) {
    const s = [];
    for (const p of v.pts) s.push(toPx(view, p.x), toPy(view, p.y));
    if (s.length >= 4) {
      if ((style.fill ?? 0.3) > 0) prims.push({ k: 'fillpoly', pts: s, color, alpha: style.fill ?? 0.3, nodeId, plot });
      if (width > 0) prims.push({ k: 'poly', lines: [[...s, s[0], s[1]]], color, w: width, dash, nodeId, plot });
    }
    return;
  }
  const pts = collectPoints(v);
  if (!pts.length) return;
  const screen = [], world = [];
  for (const p of pts) {
    if (Number.isFinite(p.x) && Number.isFinite(p.y)) { screen.push(toPx(view, p.x), toPy(view, p.y)); world.push(p.x, p.y); }
  }
  if (!screen.length) return;
  if (style.lines && screen.length >= 4) prims.push({ k: 'poly', lines: [screen], color, w: Math.max(1, width), dash, nodeId, plot });
  if (style.points !== false) {
    prims.push({ k: 'dots', pts: screen, r: style.size ?? 5, color, nodeId, plot, world, draggable: !!plot.drag && pts.length === 1 });
  }
  if (style.label && style.label !== 'none') {
    for (let i = 0; i < screen.length; i += 2) {
      const wx = world[i], wy = world[i + 1];
      const txt = style.label === 'text' ? (style.labelText || '') : `(${fmtCoord(wx)}, ${fmtCoord(wy)})`;
      if (txt) prims.push({ k: 'text', x: screen[i] + 8, y: screen[i + 1] - 8, s: txt, color, align: 'left', font: '600 13px', halo: true, nodeId });
    }
  }
}

export function fmtCoord(v) {
  if (!Number.isFinite(v)) return String(v);
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-4) return v.toExponential(2).replace('e+', 'e');
  return String(parseFloat(v.toPrecision(5)));
}
