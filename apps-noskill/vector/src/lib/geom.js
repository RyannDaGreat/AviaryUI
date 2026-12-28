// Geometry: matrices, beziers, path data, shapes.
// Path model: subs = [{closed:boolean, pts:[{x,y,ix,iy,ox,oy}]}]
//   (ix,iy) = in-handle offset from anchor, (ox,oy) = out-handle offset from anchor.
import { rad, fmt } from './util.js';

export const KAPPA = 0.5522847498307936;

/* ---------------- matrices [a,b,c,d,e,f] ---------------- */
export const M_ID = [1, 0, 0, 1, 0, 0];
export const mMul = (m, n) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
export const mApply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export const mApplyVec = (m, x, y) => [m[0] * x + m[2] * y, m[1] * x + m[3] * y];
export function mInv(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  if (!det) return [1, 0, 0, 1, 0, 0];
  const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}
export const mTranslate = (x, y) => [1, 0, 0, 1, x, y];
export const mScale = (sx, sy = sx, cx = 0, cy = 0) => [sx, 0, 0, sy, cx - sx * cx, cy - sy * cy];
export function mRotate(deg, cx = 0, cy = 0) {
  const r = rad(deg), c = Math.cos(r), s = Math.sin(r);
  return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
}
export const mIsIdentity = (m) => m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && m[4] === 0 && m[5] === 0;
export const mToSvg = (m) => `matrix(${m.map(fmt).join(' ')})`;

/* ---------------- points / subs ---------------- */
export const P = (x, y, ix = 0, iy = 0, ox = 0, oy = 0) => ({ x, y, ix, iy, ox, oy });
export const cloneSubs = (subs) => subs.map((s) => ({ closed: s.closed, pts: s.pts.map((p) => ({ ...p })) }));

export function transformSubs(subs, m) {
  return subs.map((s) => ({
    closed: s.closed,
    pts: s.pts.map((p) => {
      const [x, y] = mApply(m, p.x, p.y);
      const [ix, iy] = mApplyVec(m, p.ix, p.iy);
      const [ox, oy] = mApplyVec(m, p.ox, p.oy);
      return { x, y, ix, iy, ox, oy };
    }),
  }));
}

export function segCount(sub) {
  const n = sub.pts.length;
  return sub.closed ? n : Math.max(0, n - 1);
}
export function segBez(sub, i) {
  const p = sub.pts[i], q = sub.pts[(i + 1) % sub.pts.length];
  return [p.x, p.y, p.x + p.ox, p.y + p.oy, q.x + q.ix, q.y + q.iy, q.x, q.y];
}
export const segIsLine = (b) => b[2] === b[0] && b[3] === b[1] && b[4] === b[6] && b[5] === b[7];

/* ---------------- bezier math ---------------- */
export function bezPoint(b, t) {
  const u = 1 - t;
  const a = u * u * u, bb = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * b[0] + bb * b[2] + c * b[4] + d * b[6], a * b[1] + bb * b[3] + c * b[5] + d * b[7]];
}
export function bezTangent(b, t) {
  const u = 1 - t;
  let dx = 3 * u * u * (b[2] - b[0]) + 6 * u * t * (b[4] - b[2]) + 3 * t * t * (b[6] - b[4]);
  let dy = 3 * u * u * (b[3] - b[1]) + 6 * u * t * (b[5] - b[3]) + 3 * t * t * (b[7] - b[5]);
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) {
    dx = b[6] - b[0]; dy = b[7] - b[1];
  }
  return [dx, dy];
}
export function bezSplit(b, t) {
  const lerp2 = (ax, ay, bx, by) => [ax + (bx - ax) * t, ay + (by - ay) * t];
  const p01 = lerp2(b[0], b[1], b[2], b[3]);
  const p12 = lerp2(b[2], b[3], b[4], b[5]);
  const p23 = lerp2(b[4], b[5], b[6], b[7]);
  const p012 = lerp2(...p01, ...p12);
  const p123 = lerp2(...p12, ...p23);
  const m = lerp2(...p012, ...p123);
  return [
    [b[0], b[1], ...p01, ...p012, ...m],
    [...m, ...p123, ...p23, b[6], b[7]],
  ];
}
export function bezBounds(b) {
  const xs = [b[0], b[6]], ys = [b[1], b[7]];
  for (const k of [0, 1]) {
    const p0 = b[k], p1 = b[2 + k], p2 = b[4 + k], p3 = b[6 + k];
    const a = -p0 + 3 * p1 - 3 * p2 + p3;
    const bb = 2 * (p0 - 2 * p1 + p2);
    const c = p1 - p0;
    const roots = [];
    if (Math.abs(a) < 1e-12) {
      if (Math.abs(bb) > 1e-12) roots.push(-c / bb);
    } else {
      const disc = bb * bb - 4 * a * c;
      if (disc >= 0) {
        const sq = Math.sqrt(disc);
        roots.push((-bb + sq) / (2 * a), (-bb - sq) / (2 * a));
      }
    }
    for (const t of roots) {
      if (t > 0 && t < 1) {
        const v = bezPoint(b, t)[k];
        (k ? ys : xs).push(v);
      }
    }
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
export function bezLength(b, n = 24) {
  let len = 0, [px, py] = [b[0], b[1]];
  for (let i = 1; i <= n; i++) {
    const [x, y] = bezPoint(b, i / n);
    len += Math.hypot(x - px, y - py);
    px = x; py = y;
  }
  return len;
}
export function bezNearest(b, x, y) {
  let best = { t: 0, d2: Infinity };
  const N = 24;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const [px, py] = bezPoint(b, t);
    const d2 = (px - x) ** 2 + (py - y) ** 2;
    if (d2 < best.d2) best = { t, d2 };
  }
  let lo = Math.max(0, best.t - 1 / N), hi = Math.min(1, best.t + 1 / N);
  for (let it = 0; it < 18; it++) {
    const t1 = lo + (hi - lo) / 3, t2 = hi - (hi - lo) / 3;
    const [x1, y1] = bezPoint(b, t1), [x2, y2] = bezPoint(b, t2);
    const d1 = (x1 - x) ** 2 + (y1 - y) ** 2, d2 = (x2 - x) ** 2 + (y2 - y) ** 2;
    if (d1 < d2) hi = t2; else lo = t1;
  }
  const t = (lo + hi) / 2;
  const [px, py] = bezPoint(b, t);
  return { t, d2: (px - x) ** 2 + (py - y) ** 2, x: px, y: py };
}

export function subsBounds(subs) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of subs) {
    if (s.pts.length === 1) {
      const p = s.pts[0];
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    for (let i = 0, n = segCount(s); i < n; i++) {
      const bb = bezBounds(segBez(s, i));
      x0 = Math.min(x0, bb[0]); y0 = Math.min(y0, bb[1]); x1 = Math.max(x1, bb[2]); y1 = Math.max(y1, bb[3]);
    }
  }
  if (x0 === Infinity) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function flattenSub(sub, tol = 0.5) {
  const out = [];
  const n = sub.pts.length;
  if (!n) return out;
  out.push([sub.pts[0].x, sub.pts[0].y]);
  for (let i = 0, c = segCount(sub); i < c; i++) {
    const b = segBez(sub, i);
    if (segIsLine(b)) { out.push([b[6], b[7]]); continue; }
    const len = bezLength(b, 8);
    const steps = Math.max(4, Math.min(80, Math.ceil(Math.sqrt(len / tol) * 1.2)));
    for (let k = 1; k <= steps; k++) out.push(bezPoint(b, k / steps));
  }
  return out;
}

/* path length utilities (for text-on-path, arrowhead trimming) */
export function subLengths(sub) {
  const arr = [];
  for (let i = 0, n = segCount(sub); i < n; i++) arr.push(bezLength(segBez(sub, i), 32));
  return arr;
}
export function subLength(sub) {
  return subLengths(sub).reduce((a, b) => a + b, 0);
}
// point + angle at arclength s
export function pointAtLength(sub, s, lens) {
  lens = lens || subLengths(sub);
  let acc = 0;
  for (let i = 0; i < lens.length; i++) {
    if (s <= acc + lens[i] || i === lens.length - 1) {
      const b = segBez(sub, i);
      const local = lens[i] ? Math.min(1, Math.max(0, (s - acc) / lens[i])) : 0;
      // refine: map arclength to t with a few Newton-free bisection iterations
      let lo = 0, hi = 1;
      for (let k = 0; k < 14; k++) {
        const mid = (lo + hi) / 2;
        const part = bezSplit(b, mid)[0];
        if (bezLength(part, 12) < local * lens[i]) lo = mid; else hi = mid;
      }
      const t = (lo + hi) / 2;
      const [x, y] = bezPoint(b, t);
      const [dx, dy] = bezTangent(b, t);
      return { x, y, angle: Math.atan2(dy, dx) };
    }
    acc += lens[i];
  }
  const p = sub.pts[0] || { x: 0, y: 0 };
  return { x: p.x, y: p.y, angle: 0 };
}

// Split bezier seg i at t, inserting a new point. Returns the new point's index.
export function insertPointAt(sub, i, t) {
  const b = segBez(sub, i);
  const [l, r] = bezSplit(b, t);
  const j = (i + 1) % sub.pts.length;
  const p = sub.pts[i], q = sub.pts[j];
  const np = {
    x: l[6], y: l[7],
    ix: l[4] - l[6], iy: l[5] - l[7],
    ox: r[2] - r[0], oy: r[3] - r[1],
  };
  p.ox = l[2] - l[0]; p.oy = l[3] - l[1];
  q.ix = r[4] - r[6]; q.iy = r[5] - r[7];
  sub.pts.splice(i + 1, 0, np);
  return i + 1;
}

// Compute smooth handles for point i from neighbours (Catmull-Rom style)
export function autoSmooth(sub, i, k = 0.25) {
  const n = sub.pts.length;
  const p = sub.pts[i];
  const hasPrev = sub.closed || i > 0, hasNext = sub.closed || i < n - 1;
  const a = hasPrev ? sub.pts[(i - 1 + n) % n] : p;
  const c = hasNext ? sub.pts[(i + 1) % n] : p;
  let dx = c.x - a.x, dy = c.y - a.y;
  if (!hasPrev || !hasNext) {
    dx = c.x - a.x; dy = c.y - a.y;
  }
  const dPrev = Math.hypot(p.x - a.x, p.y - a.y), dNext = Math.hypot(c.x - p.x, c.y - p.y);
  const dl = Math.hypot(dx, dy) || 1;
  const ux = dx / dl, uy = dy / dl;
  p.ix = hasPrev ? -ux * dPrev * (1 / 3) : 0;
  p.iy = hasPrev ? -uy * dPrev * (1 / 3) : 0;
  p.ox = hasNext ? ux * dNext * (1 / 3) : 0;
  p.oy = hasNext ? uy * dNext * (1 / 3) : 0;
}

/* ---------------- path data (SVG d) ---------------- */
export function subsToD(subs, m) {
  let d = '';
  const T = (x, y) => (m ? mApply(m, x, y) : [x, y]);
  const V = (x, y) => (m ? mApplyVec(m, x, y) : [x, y]);
  for (const s of subs) {
    const n = s.pts.length;
    if (!n) continue;
    const p0 = s.pts[0];
    const [sx, sy] = T(p0.x, p0.y);
    d += `M${fmt(sx)} ${fmt(sy)}`;
    const cnt = segCount(s);
    for (let i = 0; i < cnt; i++) {
      const p = s.pts[i], q = s.pts[(i + 1) % n];
      const [qx, qy] = T(q.x, q.y);
      if (!p.ox && !p.oy && !q.ix && !q.iy) {
        d += `L${fmt(qx)} ${fmt(qy)}`;
      } else {
        const [ax, ay] = T(p.x, p.y);
        const [o1, o2] = V(p.ox, p.oy), [i1, i2] = V(q.ix, q.iy);
        d += `C${fmt(ax + o1)} ${fmt(ay + o2)} ${fmt(qx + i1)} ${fmt(qy + i2)} ${fmt(qx)} ${fmt(qy)}`;
      }
    }
    if (s.closed) d += 'Z';
  }
  return d;
}

function arcToBeziers(x1, y1, rx, ry, phi, fa, fs, x2, y2) {
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) return [[x1, y1, x2, y2, x2, y2]];
  rx = Math.abs(rx); ry = Math.abs(ry);
  const cp = Math.cos(rad(phi)), sp = Math.sin(rad(phi));
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) { const s = Math.sqrt(lam); rx *= s; ry *= s; }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let co = Math.sqrt(Math.max(0, num / den));
  if (fa === fs) co = -co;
  const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
  const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const th1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dth = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!fs && dth > 0) dth -= 2 * Math.PI;
  if (fs && dth < 0) dth += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dth) / (Math.PI / 2) - 1e-9));
  const delta = dth / n;
  const t = (4 / 3) * Math.tan(delta / 4);
  const out = [];
  let a = th1;
  for (let i = 0; i < n; i++) {
    const c1 = Math.cos(a), s1 = Math.sin(a), c2 = Math.cos(a + delta), s2 = Math.sin(a + delta);
    const pt = (x, y) => [cp * rx * x - sp * ry * y + cx, sp * rx * x + cp * ry * y + cy];
    const e1 = pt(c1 - t * s1, s1 + t * c1);
    const e2 = pt(c2 + t * s2, s2 - t * c2);
    const e = pt(c2, s2);
    out.push([e1[0], e1[1], e2[0], e2[1], e[0], e[1]]);
    a += delta;
  }
  return out;
}

export function subsFromD(d) {
  const re = /([MmLlHhVvCcSsQqTtAaZz])|(-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g;
  const toks = [];
  let m;
  while ((m = re.exec(d))) toks.push(m[1] ? m[1] : parseFloat(m[2]));
  // arc flags can be packed without separators ("a1 1 0 011 1"): re-scan arcs specially
  // (rare; handled by splitting numbers like 011 below)
  let i = 0;
  const subs = [];
  let cur = null, cx = 0, cy = 0, sx = 0, sy = 0, cmd = '', lastC2 = null, lastQ = null;
  const num = () => toks[i++];
  const isNum = () => typeof toks[i] === 'number';
  const startSub = (x, y) => {
    cur = { closed: false, pts: [P(x, y)] };
    subs.push(cur);
    sx = x; sy = y;
  };
  const lineTo = (x, y) => {
    if (!cur) startSub(cx, cy);
    cur.pts.push(P(x, y));
  };
  const cubicTo = (x1, y1, x2, y2, x, y) => {
    if (!cur) startSub(cx, cy);
    const prev = cur.pts[cur.pts.length - 1];
    prev.ox = x1 - prev.x; prev.oy = y1 - prev.y;
    cur.pts.push(P(x, y, x2 - x, y2 - y));
  };
  while (i < toks.length) {
    if (typeof toks[i] === 'string') cmd = toks[i++];
    else if (cmd === 'M') cmd = 'L';
    else if (cmd === 'm') cmd = 'l';
    else if (!cmd) break;
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? cx : 0, oy = rel ? cy : 0;
    if (C === 'Z') {
      if (cur) {
        const f = cur.pts[0], l = cur.pts[cur.pts.length - 1];
        if (cur.pts.length > 1 && Math.abs(f.x - l.x) < 1e-6 && Math.abs(f.y - l.y) < 1e-6) {
          f.ix = l.ix; f.iy = l.iy;
          cur.pts.pop();
        }
        cur.closed = true;
      }
      cx = sx; cy = sy; cur = null; lastC2 = lastQ = null;
      continue;
    }
    if (C === 'M') {
      const x = num() + ox, y = num() + oy;
      startSub(x, y); cx = x; cy = y; lastC2 = lastQ = null;
    } else if (C === 'L') {
      const x = num() + ox, y = num() + oy; lineTo(x, y); cx = x; cy = y; lastC2 = lastQ = null;
    } else if (C === 'H') {
      const x = num() + (rel ? cx : 0); lineTo(x, cy); cx = x; lastC2 = lastQ = null;
    } else if (C === 'V') {
      const y = num() + (rel ? cy : 0); lineTo(cx, y); cy = y; lastC2 = lastQ = null;
    } else if (C === 'C') {
      const x1 = num() + ox, y1 = num() + oy, x2 = num() + ox, y2 = num() + oy, x = num() + ox, y = num() + oy;
      cubicTo(x1, y1, x2, y2, x, y); cx = x; cy = y; lastC2 = [x2, y2]; lastQ = null;
    } else if (C === 'S') {
      const x2 = num() + ox, y2 = num() + oy, x = num() + ox, y = num() + oy;
      const x1 = lastC2 ? 2 * cx - lastC2[0] : cx, y1 = lastC2 ? 2 * cy - lastC2[1] : cy;
      cubicTo(x1, y1, x2, y2, x, y); cx = x; cy = y; lastC2 = [x2, y2]; lastQ = null;
    } else if (C === 'Q') {
      const qx = num() + ox, qy = num() + oy, x = num() + ox, y = num() + oy;
      cubicTo(cx + (2 / 3) * (qx - cx), cy + (2 / 3) * (qy - cy), x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), x, y);
      cx = x; cy = y; lastQ = [qx, qy]; lastC2 = null;
    } else if (C === 'T') {
      const x = num() + ox, y = num() + oy;
      const qx = lastQ ? 2 * cx - lastQ[0] : cx, qy = lastQ ? 2 * cy - lastQ[1] : cy;
      cubicTo(cx + (2 / 3) * (qx - cx), cy + (2 / 3) * (qy - cy), x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), x, y);
      cx = x; cy = y; lastQ = [qx, qy]; lastC2 = null;
    } else if (C === 'A') {
      const rx = num(), ry = num(), phi = num();
      let fa = num(), fs = num();
      const x = num() + ox, y = num() + oy;
      const segs = arcToBeziers(cx, cy, rx, ry, phi, fa ? 1 : 0, fs ? 1 : 0, x, y);
      for (const s of segs) cubicTo(s[0], s[1], s[2], s[3], s[4], s[5]);
      cx = x; cy = y; lastC2 = lastQ = null;
    } else {
      break;
    }
    if (isNaN(cx) || isNaN(cy)) break;
  }
  return subs.filter((s) => s.pts.length > 0);
}

/* ---------------- shapes ---------------- */
function rotSubs(subs, deg, cx, cy) {
  if (!deg) return subs;
  return transformSubs(subs, mRotate(deg, cx, cy));
}
export function rectSubs(x, y, w, h, r = 0) {
  r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  if (r <= 0.0001) {
    return [{ closed: true, pts: [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)] }];
  }
  const k = r * KAPPA;
  const pts = [
    P(x + r, y, 0, 0, 0, 0), P(x + w - r, y, 0, 0, k, 0),
    P(x + w, y + r, 0, -k, 0, 0), P(x + w, y + h - r, 0, 0, 0, k),
    P(x + w - r, y + h, k, 0, 0, 0), P(x + r, y + h, 0, 0, -k, 0),
    P(x, y + h - r, 0, k, 0, 0), P(x, y + r, 0, 0, 0, -k),
  ];
  return [{ closed: true, pts }];
}
export function ellipseSubs(x, y, w, h) {
  const cx = x + w / 2, cy = y + h / 2, rx = w / 2, ry = h / 2;
  const kx = rx * KAPPA, ky = ry * KAPPA;
  return [{
    closed: true,
    pts: [
      P(cx, y, -kx, 0, kx, 0), P(x + w, cy, 0, -ky, 0, ky),
      P(cx, y + h, kx, 0, -kx, 0), P(x, cy, 0, ky, 0, -ky),
    ],
  }];
}
export function polygonSubs(x, y, w, h, sides) {
  const cx = x + w / 2, cy = y + h / 2;
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / sides;
    pts.push(P(cx + Math.cos(a) * w / 2, cy + Math.sin(a) * h / 2));
  }
  return [{ closed: true, pts }];
}
export function starSubs(x, y, w, h, n, inner) {
  const cx = x + w / 2, cy = y + h / 2;
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const k = i % 2 ? inner : 1;
    pts.push(P(cx + Math.cos(a) * (w / 2) * k, cy + Math.sin(a) * (h / 2) * k));
  }
  return [{ closed: true, pts }];
}

// Geometry of a path/shape node in its parent (=world) coordinates. Text -> null
export function nodeSubs(n) {
  switch (n.type) {
    case 'path': return n.subs;
    case 'rect': return rotSubs(rectSubs(n.x, n.y, n.w, n.h, n.r || 0), n.rot, n.x + n.w / 2, n.y + n.h / 2);
    case 'ellipse': return rotSubs(ellipseSubs(n.x, n.y, n.w, n.h), n.rot, n.x + n.w / 2, n.y + n.h / 2);
    case 'polygon': return rotSubs(polygonSubs(n.x, n.y, n.w, n.h, n.sides || 5), n.rot, n.x + n.w / 2, n.y + n.h / 2);
    case 'star': return rotSubs(starSubs(n.x, n.y, n.w, n.h, n.points || 5, n.inner ?? 0.5), n.rot, n.x + n.w / 2, n.y + n.h / 2);
    default: return null;
  }
}
// Geometry in the node's unrotated local frame (for gradient bbox units & rendering w/ rotate())
export function nodeLocalSubs(n) {
  switch (n.type) {
    case 'path': return n.subs;
    case 'rect': return rectSubs(n.x, n.y, n.w, n.h, n.r || 0);
    case 'ellipse': return ellipseSubs(n.x, n.y, n.w, n.h);
    case 'polygon': return polygonSubs(n.x, n.y, n.w, n.h, n.sides || 5);
    case 'star': return starSubs(n.x, n.y, n.w, n.h, n.points || 5, n.inner ?? 0.5);
    default: return null;
  }
}

export const rectsIntersect = (a, b) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
export const rectContains = (a, b) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;
export function unionRect(a, b) {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}
export function pointInSubs(subs, x, y) {
  let inside = false;
  for (const s of subs) {
    const pts = flattenSub(s, 1);
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

// Sub-path between arclengths s0..s1 (open result). lens optional.
export function sliceSub(sub, s0, s1) {
  const lens = subLengths(sub);
  const total = lens.reduce((a, b) => a + b, 0);
  s0 = Math.max(0, s0); s1 = Math.min(total, s1);
  if (s1 <= s0) return { closed: false, pts: sub.pts.slice(0, 1).map((p) => ({ ...p, ix: 0, iy: 0, ox: 0, oy: 0 })) };
  const tAt = (b, len, s) => {
    if (len <= 0) return 0;
    const target = s / len;
    let lo = 0, hi = 1;
    for (let k = 0; k < 18; k++) {
      const mid = (lo + hi) / 2;
      if (bezLength(bezSplit(b, mid)[0], 16) < target * len) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const pts = [];
  let acc = 0;
  for (let i = 0; i < lens.length; i++) {
    const a = acc, z = acc + lens[i];
    acc = z;
    if (z <= s0 || a >= s1) continue;
    let b = segBez(sub, i);
    let ta = 0, tz = 1;
    if (s0 > a) ta = tAt(b, lens[i], s0 - a);
    if (s1 < z) tz = tAt(b, lens[i], s1 - a);
    let piece = b;
    if (tz < 1) piece = bezSplit(piece, tz)[0];
    if (ta > 0) piece = bezSplit(piece, tz < 1 ? ta / tz : ta)[1];
    if (!pts.length) pts.push({ x: piece[0], y: piece[1], ix: 0, iy: 0, ox: piece[2] - piece[0], oy: piece[3] - piece[1] });
    else { const l = pts[pts.length - 1]; l.ox = piece[2] - piece[0]; l.oy = piece[3] - piece[1]; }
    pts.push({ x: piece[6], y: piece[7], ix: piece[4] - piece[6], iy: piece[5] - piece[7], ox: 0, oy: 0 });
  }
  return { closed: false, pts };
}
