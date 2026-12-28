/**
 * SVG path data → subpaths: every command (M L H V C S Q T A Z, absolute and relative). Quadratics are raised to
 * cubics and arcs split into cubics of at most 90°, so the model only ever holds cubic beziers.
 */
import {pt} from "./model.js";

/**
 * Pure function. Splits path data into commands with their numbers.
 *
 * Examples:
 *     >>> tokenize("M0 0l10-5z")
 *     [["M", [0, 0]], ["l", [10, -5]], ["z", []]]
 */
export function tokenize(d) {
  const out = [];
  const re = /([MmLlHhVvCcSsQqTtAaZz])|(-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g;
  let m, cur = null;
  while ((m = re.exec(d))) {
    if (m[1]) { cur = [m[1], []]; out.push(cur); }
    else if (cur) cur[1].push(parseFloat(m[2]));
    else throw new Error("Path data starts with a number: " + d.slice(0, 40));
  }
  return out;
}

/**
 * Pure function. An elliptical arc (SVG endpoint form) as cubic segments [[c1x, c1y, c2x, c2y, x, y], …].
 *
 * Examples:
 *     >>> arcToCubics(0, 0, 10, 10, 0, 0, 1, 20, 0).length
 *     2
 */
export function arcToCubics(x1, y1, rx, ry, angle, largeArc, sweep, x2, y2) {
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) return [[x1, y1, x2, y2, x2, y2]];
  const phi = angle * Math.PI / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = cos * dx + sin * dy, yp = -sin * dx + cos * dy;
  rx = Math.abs(rx); ry = Math.abs(ry);
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
  const sign = largeArc === sweep ? -1 : 1;
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const coef = sign * Math.sqrt(Math.max(0, num / (rx * rx * yp * yp + ry * ry * xp * xp)));
  const cxp = coef * rx * yp / ry, cyp = -coef * ry * xp / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  /** Pure function. Signed angle in radians from vector u to vector v. @example ang(1, 0, 0, 1) // 1.5708 (PI / 2) */
  const ang = (ux, uy, vx, vy) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const n = Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9);
  const step = dt / n, k = 4 / 3 * Math.tan(step / 4);
  const out = [];
  /** Pure function. The point on the ellipse at parameter t (radians). @example // unit circle at the origin: point(0) // {x: 1, y: 0} */
  const point = (t) => ({x: cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, y: cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos});
  /** Pure function. The tangent (derivative of `point`) at parameter t. @example // unit circle at the origin: deriv(0) // {x: 0, y: 1} */
  const deriv = (t) => ({x: -rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, y: -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos});
  for (let i = 0; i < n; i++) {
    const a = t1 + i * step, b = a + step;
    const p0 = point(a), p3 = point(b), d0 = deriv(a), d3 = deriv(b);
    out.push([p0.x + k * d0.x, p0.y + k * d0.y, p3.x - k * d3.x, p3.y - k * d3.y, p3.x, p3.y]);
  }
  out[out.length - 1][4] = x2; out[out.length - 1][5] = y2;
  return out;
}

/**
 * Pure function. Splits an arc command's numbers, where flags may be glued to the next number ("0110 10").
 *
 * Examples:
 *     >>> splitArcArgs("5 5 0 1110 10")
 *     [5, 5, 0, 1, 1, 10, 10]
 */
export function splitArcArgs(text) {
  const out = [];
  const re = /-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;
  let i = 0, index = 0;
  /** Command. Advances the read position i past spaces and commas. */
  const skip = () => { while (i < text.length && /[\s,]/.test(text[i])) i++; };
  while (skip(), i < text.length) {
    const slot = index % 7;
    if (slot === 3 || slot === 4) { out.push(Number(text[i])); i++; }
    else { re.lastIndex = i; const m = re.exec(text); if (!m) throw new Error("Bad arc arguments: " + text); out.push(parseFloat(m[0])); i = re.lastIndex; }
    index++;
  }
  return out;
}

/**
 * Pure function. SVG path data → subpaths (cubic only).
 *
 * Args:
 *     d (string): path data
 *
 * Returns:
 *     Subpath[]
 *
 * Examples:
 *     >>> fromD("M0 0H10V10Z")[0].pts.map(p => [p.x, p.y])
 *     [[0, 0], [10, 0], [10, 10]]
 *     >>> fromD("M0 0Q5 10 10 0")[0].pts[1].ix
 *     6.666…
 */
export function fromD(d) {
  const subs = [];
  let cur = null, x = 0, y = 0, sx = 0, sy = 0, lastC = null, lastQ = null;
  const commands = [];
  const re = /([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)/g;
  let m;
  while ((m = re.exec(d))) {
    const type = m[1], body = m[2];
    const nums = /[Aa]/.test(type) ? splitArcArgs(body) : (body.match(/-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []).map(parseFloat);
    commands.push([type, nums]);
  }
  /** Command. Begins a new open subpath at the current point (x, y). */
  const start = () => { cur = {closed: false, pts: [pt(x, y)]}; subs.push(cur); };
  /** Query. The last point of the subpath being built (reads `cur`). */
  const last = () => cur.pts[cur.pts.length - 1];
  /** Command. Appends a corner point at (nx, ny) and moves the current point there. */
  const lineTo = (nx, ny) => { if (!cur) start(); cur.pts.push(pt(nx, ny)); x = nx; y = ny; };
  /** Command. Appends a cubic segment (out handle c1, in handle c2, end n) and moves the current point to the end. */
  const curveTo = (c1x, c1y, c2x, c2y, nx, ny) => {
    if (!cur) start();
    const p = last(); p.ox = c1x; p.oy = c1y; if (p.k === "corner" && (c1x !== p.x || c1y !== p.y)) p.k = "smooth";
    cur.pts.push({x: nx, y: ny, ix: c2x, iy: c2y, ox: nx, oy: ny, k: "smooth"});
    x = nx; y = ny;
  };
  for (const [type, nums] of commands) {
    const rel = type === type.toLowerCase() && type !== "z" ? true : false;
    const T = type.toUpperCase();
    /** Query. The x (ox) or y (oy) offset for the command's coordinates: the current point for lowercase commands, else 0. */
    const ox = () => (rel ? x : 0), oy = () => (rel ? y : 0);
    /** Command (any side effects come from fn). Calls fn(chunk, offset) for each full chunk of n numbers of the command. */
    const take = (n, fn) => { for (let i = 0; i + n <= nums.length; i += n) fn(nums.slice(i, i + n), i); if (nums.length === 0 && n === 0) fn([], 0); };
    switch (T) {
      case "M": take(2, ([a, b], i) => { if (i === 0) { x = a + ox(); y = b + oy(); sx = x; sy = y; start(); } else lineTo(a + ox(), b + oy()); }); lastC = lastQ = null; break;
      case "L": take(2, ([a, b]) => lineTo(a + ox(), b + oy())); lastC = lastQ = null; break;
      case "H": take(1, ([a]) => lineTo(a + (rel ? x : 0), y)); lastC = lastQ = null; break;
      case "V": take(1, ([b]) => lineTo(x, b + (rel ? y : 0))); lastC = lastQ = null; break;
      case "C": take(6, n => { const bx = ox(), by = oy(); curveTo(n[0] + bx, n[1] + by, n[2] + bx, n[3] + by, n[4] + bx, n[5] + by); lastC = [n[2] + bx, n[3] + by]; }); lastQ = null; break;
      case "S": take(4, n => {
        const bx = ox(), by = oy(), c1 = lastC ? [2 * x - lastC[0], 2 * y - lastC[1]] : [x, y];
        curveTo(c1[0], c1[1], n[0] + bx, n[1] + by, n[2] + bx, n[3] + by); lastC = [n[0] + bx, n[1] + by];
      }); lastQ = null; break;
      case "Q": take(4, n => {
        const bx = ox(), by = oy(), qx = n[0] + bx, qy = n[1] + by, ex = n[2] + bx, ey = n[3] + by;
        curveTo(x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y), ex + 2 / 3 * (qx - ex), ey + 2 / 3 * (qy - ey), ex, ey); lastQ = [qx, qy];
      }); lastC = null; break;
      case "T": take(2, n => {
        const bx = ox(), by = oy(), q = lastQ ? [2 * x - lastQ[0], 2 * y - lastQ[1]] : [x, y], ex = n[0] + bx, ey = n[1] + by;
        curveTo(x + 2 / 3 * (q[0] - x), y + 2 / 3 * (q[1] - y), ex + 2 / 3 * (q[0] - ex), ey + 2 / 3 * (q[1] - ey), ex, ey); lastQ = q;
      }); lastC = null; break;
      case "A": take(7, n => {
        const ex = n[5] + ox(), ey = n[6] + oy();
        for (const c of arcToCubics(x, y, n[0], n[1], n[2], n[3], n[4], ex, ey)) curveTo(...c);
      }); lastC = lastQ = null; break;
      case "Z":
        if (cur) {
          cur.closed = true;
          const f = cur.pts[0], e = last();
          if (cur.pts.length > 1 && Math.abs(f.x - e.x) < 1e-6 && Math.abs(f.y - e.y) < 1e-6) { f.ix = e.ix; f.iy = e.iy; if (f.ix !== f.x || f.iy !== f.y) f.k = "smooth"; cur.pts.pop(); }
          x = sx; y = sy; cur = null;
        }
        lastC = lastQ = null; break;
    }
  }
  return subs.filter(s => s.pts.length > 0);
}

