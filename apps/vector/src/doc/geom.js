/**
 * Geometry for the document model: matrices, shape outlines as bezier subpaths, SVG path data, exact bounding boxes,
 * applying a transform to a node, and bezier splitting / nearest point. All pure unless labelled.
 * Matrices are SVG order [a, b, c, d, e, f]: x' = a·x + c·y + e, y' = b·x + d·y + f.
 */
import {pt} from "./model.js";

const KAPPA = 0.5522847498;  // cubic handle length for a quarter circle of radius 1
const EPS = 1e-9;
export const IDENTITY = Object.freeze([1, 0, 0, 1, 0, 0]);

// ---- Matrices --------------------------------------------------------------------------------------------------

/**
 * Pure function. Matrix product m·n (apply n first, then m).
 *
 * Examples:
 *     >>> mul([2, 0, 0, 2, 0, 0], [1, 0, 0, 1, 5, 0])
 *     [2, 0, 0, 2, 10, 0]
 */
export function mul(m, n) {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}

/**
 * Pure function. Inverse matrix.
 *
 * Examples:
 *     >>> invert([2, 0, 0, 2, 10, 0])
 *     [0.5, 0, 0, 0.5, -5, 0]
 */
export function invert(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(det) < EPS) throw new Error("Matrix is not invertible: " + JSON.stringify(m));
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
}

/** Pure function. Translation matrix. Examples: >>> translate(3, 4) → [1, 0, 0, 1, 3, 4] */
export const translate = (x, y) => [1, 0, 0, 1, x, y];
/** Pure function. Scale matrix about (cx, cy). Examples: >>> scaleAbout(2, 2, 1, 1) → [2, 0, 0, 2, -1, -1] */
export const scaleAbout = (sx, sy, cx = 0, cy = 0) => [sx, 0, 0, sy, cx - sx * cx, cy - sy * cy];

/**
 * Pure function. Rotation by `deg` degrees (clockwise on screen) about (cx, cy).
 *
 * Examples:
 *     >>> rotateAbout(90, 0, 0).map(Math.round)
 *     [0, 1, -1, 0, 0, 0]
 */
export function rotateAbout(deg, cx = 0, cy = 0) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
}

/**
 * Pure function. Applies a matrix to a point.
 *
 * Examples:
 *     >>> apply([2, 0, 0, 2, 1, 1], 3, 4)
 *     {x: 7, y: 9}
 */
export function apply(m, x, y) {
  return {x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5]};
}

/**
 * Pure function. Splits a matrix into translate · rotate · skewX · scale (the form SVG editors show).
 *
 * Returns:
 *     {tx, ty, rotation (deg), sx, sy, skew (deg)}
 *
 * Examples:
 *     >>> decompose([2, 0, 0, 3, 5, 6])
 *     {tx: 5, ty: 6, rotation: 0, sx: 2, sy: 3, skew: 0}
 */
export function decompose(m) {
  const [a, b, c, d, e, f] = m;
  const sx = Math.hypot(a, b);
  const rotation = Math.atan2(b, a);
  const det = a * d - b * c;
  const sy = det / sx;
  const skew = Math.atan2(a * c + b * d, sx * sx);
  return {tx: e, ty: f, rotation: rotation * 180 / Math.PI, sx, sy, skew: skew * 180 / Math.PI};
}

/**
 * Pure function. Inverse of decompose(): translate · rotate · skewX · scale.
 *
 * Examples:
 *     >>> compose({tx: 5, ty: 6, rotation: 0, sx: 2, sy: 3, skew: 0})
 *     [2, 0, 0, 3, 5, 6]
 */
export function compose({tx, ty, rotation, sx, sy, skew}) {
  const r = rotation * Math.PI / 180, k = Math.tan(skew * Math.PI / 180);
  const c = Math.cos(r), s = Math.sin(r);
  const rot = [c, s, -s, c, 0, 0];
  return mul(mul([1, 0, 0, 1, tx, ty], rot), mul([1, 0, k, 1, 0, 0], [sx, 0, 0, sy, 0, 0]));
}

/** Pure function. True if the matrix is (nearly) identity. Examples: >>> isIdentity([1,0,0,1,0,0]) → true */
export const isIdentity = m => !m || (Math.abs(m[0] - 1) < EPS && Math.abs(m[1]) < EPS && Math.abs(m[2]) < EPS && Math.abs(m[3] - 1) < EPS && Math.abs(m[4]) < EPS && Math.abs(m[5]) < EPS);

/** Pure function. A node's own matrix (identity when absent). Examples: >>> nodeMatrix({}) → [1,0,0,1,0,0] */
export const nodeMatrix = n => n.m ?? IDENTITY;

// ---- Shapes as subpaths ----------------------------------------------------------------------------------------

/**
 * Pure function. The outline of a rectangle (corner radius r, clamped to half the shorter side) as one closed subpath.
 *
 * Examples:
 *     >>> rectSubpaths(0, 0, 10, 10, 0)[0].pts.length
 *     4
 */
export function rectSubpaths(x, y, w, h, r = 0) {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  if (rr < EPS) return [{closed: true, pts: [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)]}];
  const k = rr * (1 - KAPPA);
  const sx = Math.sign(w) || 1, sy = Math.sign(h) || 1;
  const rx = rr * sx, ry = rr * sy, kx = k * sx, ky = k * sy;
  const x2 = x + w, y2 = y + h;
  /** Pure function. A smooth anchor with explicit handles. @example P(1, 2, 0, 2, 2, 2) // {x: 1, y: 2, ix: 0, iy: 2, ox: 2, oy: 2, k: "smooth"} */
  const P = (px, py, ix, iy, ox, oy) => ({x: px, y: py, ix, iy, ox, oy, k: "smooth"});
  return [{closed: true, pts: [
    P(x + rx, y, x + kx, y, x + rx, y), P(x2 - rx, y, x2 - rx, y, x2 - kx, y),
    P(x2, y + ry, x2, y + ky, x2, y + ry), P(x2, y2 - ry, x2, y2 - ry, x2, y2 - ky),
    P(x2 - rx, y2, x2 - kx, y2, x2 - rx, y2), P(x + rx, y2, x + rx, y2, x + kx, y2),
    P(x, y2 - ry, x, y2 - ky, x, y2 - ry), P(x, y + ry, x, y + ry, x, y + ky),
  ]}];
}

/**
 * Pure function. An ellipse as one closed subpath of four cubic arcs, starting at the top.
 *
 * Examples:
 *     >>> ellipseSubpaths(0, 0, 10, 5)[0].pts[0]
 *     {x: 0, y: -5, ix: -5.52…, iy: -5, ox: 5.52…, oy: -5, k: "sym"}
 */
export function ellipseSubpaths(cx, cy, rx, ry) {
  const kx = rx * KAPPA, ky = ry * KAPPA;
  /** Pure function. A symmetric anchor with explicit handles. @example P(1, 2, 0, 2, 2, 2) // {x: 1, y: 2, ix: 0, iy: 2, ox: 2, oy: 2, k: "sym"} */
  const P = (x, y, ix, iy, ox, oy) => ({x, y, ix, iy, ox, oy, k: "sym"});
  return [{closed: true, pts: [
    P(cx, cy - ry, cx - kx, cy - ry, cx + kx, cy - ry),
    P(cx + rx, cy, cx + rx, cy - ky, cx + rx, cy + ky),
    P(cx, cy + ry, cx + kx, cy + ry, cx - kx, cy + ry),
    P(cx - rx, cy, cx - rx, cy + ky, cx - rx, cy - ky),
  ]}];
}

/**
 * Pure function. Vertices of a regular polygon (first straight up) as a closed subpath.
 *
 * Examples:
 *     >>> polygonSubpaths(0, 0, 10, 4)[0].pts.map(p => [Math.round(p.x), Math.round(p.y)])
 *     [[0, -10], [10, 0], [0, 10], [-10, 0]]
 */
export function polygonSubpaths(cx, cy, r, sides) {
  const n = Math.max(3, Math.round(sides));  // fewer than 3 vertices encloses no area
  return [{closed: true, pts: Array.from({length: n}, (_, i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / n;
    return pt(cx + r * Math.cos(a), cy + r * Math.sin(a));
  })}];
}

/**
 * Pure function. A star: `points` outer vertices at radius r alternating with inner ones at r·inner.
 *
 * Examples:
 *     >>> starSubpaths(0, 0, 10, 5, 0.5)[0].pts.length
 *     10
 */
export function starSubpaths(cx, cy, r, points, inner) {
  const n = Math.max(2, Math.round(points));  // a star needs at least two outer points to have a shape
  return [{closed: true, pts: Array.from({length: n * 2}, (_, i) => {
    const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * inner : r;
    return pt(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  })}];
}

/**
 * Pure function. A node's own outline in local coordinates (no matrix), or null for text and groups.
 *
 * Examples:
 *     >>> nodeSubpaths({type: "rect", x: 0, y: 0, w: 2, h: 2, r: 0})[0].pts.length
 *     4
 */
export function nodeSubpaths(n) {
  switch (n.type) {
    case "rect": return rectSubpaths(n.x, n.y, n.w, n.h, n.r);
    case "ellipse": return ellipseSubpaths(n.cx, n.cy, n.rx, n.ry);
    case "polygon": return polygonSubpaths(n.cx, n.cy, n.r, n.sides);
    case "star": return starSubpaths(n.cx, n.cy, n.r, n.points, n.inner);
    case "path": return n.subpaths;
    default: return null;
  }
}

/**
 * Pure function. Transforms every anchor and handle of the subpaths by m.
 *
 * Examples:
 *     >>> transformSubpaths([{closed: false, pts: [pt(1, 1)]}], [2, 0, 0, 2, 0, 0])[0].pts[0].x
 *     2
 */
export function transformSubpaths(subpaths, m) {
  if (isIdentity(m)) return subpaths;
  return subpaths.map(sp => ({...sp, pts: sp.pts.map(p => {
    const a = apply(m, p.x, p.y), i = apply(m, p.ix, p.iy), o = apply(m, p.ox, p.oy);
    return {...p, x: a.x, y: a.y, ix: i.x, iy: i.y, ox: o.x, oy: o.y};
  })}));
}

// ---- Path data -------------------------------------------------------------------------------------------------

/** Pure function. Rounds for SVG output: 3 decimals, no trailing zeros. Examples: >>> fmt(1.23456) → "1.235" */
export const fmt = v => String(Math.round(v * 1000) / 1000);

/** Pure function. True when a segment from p to q is straight (no handles). */
const straight = (p, q) => Math.abs(p.ox - p.x) < EPS && Math.abs(p.oy - p.y) < EPS && Math.abs(q.ix - q.x) < EPS && Math.abs(q.iy - q.y) < EPS;

/**
 * Pure function. SVG path data for subpaths.
 *
 * Examples:
 *     >>> subpathsToD([{closed: true, pts: [pt(0, 0), pt(10, 0), pt(10, 10)]}])
 *     "M0 0L10 0L10 10Z"
 */
export function subpathsToD(subpaths) {
  let d = "";
  for (const sp of subpaths) {
    const ps = sp.pts;
    if (!ps.length) continue;
    d += "M" + fmt(ps[0].x) + " " + fmt(ps[0].y);
    const count = sp.closed ? ps.length : ps.length - 1;
    for (let i = 0; i < count; i++) {
      const p = ps[i], q = ps[(i + 1) % ps.length];
      if (sp.closed && i === ps.length - 1 && straight(p, q)) break;  // Z draws the straight closing side
      d += straight(p, q)
        ? "L" + fmt(q.x) + " " + fmt(q.y)
        : "C" + [p.ox, p.oy, q.ix, q.iy, q.x, q.y].map(fmt).join(" ");
    }
    if (sp.closed) d += "Z";
  }
  return d;
}

/**
 * Pure function. The bezier segments of subpaths as arrays of 4 points [p0, c1, c2, p3].
 *
 * Examples:
 *     >>> segments([{closed: false, pts: [pt(0, 0), pt(3, 0)]}]).length
 *     1
 */
export function segments(subpaths) {
  const out = [];
  for (const sp of subpaths) {
    const ps = sp.pts, count = sp.closed ? ps.length : ps.length - 1;
    for (let i = 0; i < count; i++) {
      const p = ps[i], q = ps[(i + 1) % ps.length];
      out.push([{x: p.x, y: p.y}, {x: p.ox, y: p.oy}, {x: q.ix, y: q.iy}, {x: q.x, y: q.y}]);
    }
  }
  return out;
}

// ---- Bounding boxes --------------------------------------------------------------------------------------------

/**
 * Pure function. Parameters t in (0, 1) where one coordinate of a cubic has a turning point.
 *
 * Examples:
 *     >>> cubicExtrema(0, 1, 1, 0)
 *     [0.5]
 */
export function cubicExtrema(p0, p1, p2, p3) {
  const a = -p0 + 3 * p1 - 3 * p2 + p3, b = 2 * (p0 - 2 * p1 + p2), c = p1 - p0;
  const ts = [];
  if (Math.abs(a) < EPS) { if (Math.abs(b) > EPS) ts.push(-c / b); }
  else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) { const s = Math.sqrt(disc); ts.push((-b + s) / (2 * a), (-b - s) / (2 * a)); }
  }
  return ts.filter(t => t > 0 && t < 1);
}

/**
 * Pure function. A point on a cubic at t.
 *
 * Examples:
 *     >>> cubicAt([{x:0,y:0},{x:0,y:0},{x:2,y:0},{x:2,y:0}], 0.5)
 *     {x: 1, y: 0}
 */
export function cubicAt(s, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return {x: a * s[0].x + b * s[1].x + c * s[2].x + d * s[3].x, y: a * s[0].y + b * s[1].y + c * s[2].y + d * s[3].y};
}

/** Pure function. The empty box (union identity). */
export const EMPTY_BOX = Object.freeze({x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity});
/** Pure function. True for the empty box. Examples: >>> isEmptyBox(EMPTY_BOX) → true */
export const isEmptyBox = b => !(b.x2 >= b.x1 && b.y2 >= b.y1);

/**
 * Pure function. Union of two boxes {x1, y1, x2, y2}.
 *
 * Examples:
 *     >>> union({x1: 0, y1: 0, x2: 1, y2: 1}, {x1: 2, y1: -1, x2: 3, y2: 0})
 *     {x1: 0, y1: -1, x2: 3, y2: 1}
 */
export function union(a, b) {
  return {x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1), x2: Math.max(a.x2, b.x2), y2: Math.max(a.y2, b.y2)};
}

/**
 * Pure function. Exact bounding box of subpaths (anchors plus curve turning points).
 *
 * Examples:
 *     >>> subpathsBox(ellipseSubpaths(0, 0, 10, 5))
 *     {x1: -10, y1: -5, x2: 10, y2: 5}
 */
export function subpathsBox(subpaths) {
  let box = {...EMPTY_BOX};
  /** Command. Grows `box` (mutates it) to include the point (x, y). */
  const add = (x, y) => { box.x1 = Math.min(box.x1, x); box.y1 = Math.min(box.y1, y); box.x2 = Math.max(box.x2, x); box.y2 = Math.max(box.y2, y); };
  for (const sp of subpaths) for (const p of sp.pts) add(p.x, p.y);
  for (const s of segments(subpaths)) {
    for (const t of [...cubicExtrema(s[0].x, s[1].x, s[2].x, s[3].x), ...cubicExtrema(s[0].y, s[1].y, s[2].y, s[3].y)]) {
      const q = cubicAt(s, t); add(q.x, q.y);
    }
  }
  return box;
}

/**
 * Pure function. Box of a box's four corners after a matrix.
 *
 * Examples:
 *     >>> transformBox({x1: 0, y1: 0, x2: 2, y2: 1}, [1, 0, 0, 1, 5, 5])
 *     {x1: 5, y1: 5, x2: 7, y2: 6}
 */
export function transformBox(b, m) {
  if (isEmptyBox(b) || isIdentity(m)) return b;
  const ps = [apply(m, b.x1, b.y1), apply(m, b.x2, b.y1), apply(m, b.x2, b.y2), apply(m, b.x1, b.y2)];
  return {x1: Math.min(...ps.map(p => p.x)), y1: Math.min(...ps.map(p => p.y)), x2: Math.max(...ps.map(p => p.x)), y2: Math.max(...ps.map(p => p.y))};
}

/**
 * Query (text boxes read font metrics through `measure`). The node's box in its parent's coordinates: exact for
 * shapes and paths, from measured lines for text, the union of children for groups (a clipping group: its clip shape).
 *
 * Args:
 *     n (Node)
 *     measure (function): (textNode) → {x1, y1, x2, y2} box in the text's local coordinates
 *     m (number[]): extra matrix applied after the node's own (parent → world)
 *
 * Returns:
 *     {x1, y1, x2, y2}
 *
 * Examples:
 *     >>> nodeBox({type: "rect", x: 0, y: 0, w: 4, h: 2, r: 0}, null)
 *     {x1: 0, y1: 0, x2: 4, y2: 2}
 */
export function nodeBox(n, measure, m = IDENTITY) {
  const full = mul(m, nodeMatrix(n));
  if (n.type === "group") {
    const kids = n.clip && n.children.length ? [n.children[0]] : n.children;
    return kids.filter(c => c.visible !== false).reduce((box, c) => union(box, nodeBox(c, measure, full)), {...EMPTY_BOX});
  }
  if (n.type === "text") return transformBox(measure(n), full);
  const sps = nodeSubpaths(n);
  return subpathsBox(isIdentity(full) ? sps : transformSubpaths(sps, full));
}

/**
 * Query (text, through `measure`). The node's box in its own local coordinates (no matrix): what gradients span.
 *
 * Examples:
 *     >>> localBox({type: "ellipse", cx: 0, cy: 0, rx: 2, ry: 1}, null)
 *     {x1: -2, y1: -1, x2: 2, y2: 1}
 */
export function localBox(n, measure) {
  if (n.type === "text") return measure(n);
  if (n.type === "group") return n.children.reduce((box, c) => union(box, nodeBox(c, measure)), {...EMPTY_BOX});
  return subpathsBox(nodeSubpaths(n));
}

/** Pure function. {x, y, w, h} from a box. Examples: >>> boxRect({x1:1,y1:2,x2:4,y2:6}) → {x:1,y:2,w:3,h:4} */
export const boxRect = b => ({x: b.x1, y: b.y1, w: b.x2 - b.x1, h: b.y2 - b.y1});

/** Pure function. True if two boxes overlap. Examples: >>> boxesOverlap({x1:0,y1:0,x2:2,y2:2},{x1:1,y1:1,x2:3,y2:3}) → true */
export const boxesOverlap = (a, b) => a.x1 <= b.x2 && b.x1 <= a.x2 && a.y1 <= b.y2 && b.y1 <= a.y2;

// ---- Applying a transform to a node ----------------------------------------------------------------------------

/**
 * Pure function. Applies the world-space matrix M to a node, keeping the model clean: paths bake it into their
 * points; groups pass it to their children; shapes and text fold an unskewed scale into their size and keep only
 * rotation (and a flip) in their matrix. Stroke widths do not change (as in most vector editors' default).
 *
 * Args:
 *     n (Node)
 *     M (number[]): matrix in the node's parent coordinates
 *
 * Returns:
 *     Node
 *
 * Examples:
 *     >>> applyMatrix({type: "rect", x: 0, y: 0, w: 10, h: 10, r: 2}, [2, 0, 0, 2, 0, 0])
 *     {type: "rect", x: 0, y: 0, w: 20, h: 20, r: 4, m: undefined}
 */
export function applyMatrix(n, M) {
  if (isIdentity(M)) return n;
  if (n.type === "group") {
    // A group with its own matrix keeps it (rare: imported SVG); compose instead of distributing.
    if (n.m && !isIdentity(n.m)) return {...n, m: mul(M, n.m)};
    return {...n, children: n.children.map(c => applyMatrix(c, M))};
  }
  if (n.type === "path") {
    const full = mul(M, nodeMatrix(n));
    return {...n, subpaths: transformSubpaths(n.subpaths, full), m: undefined, ...flipFill(full, n)};
  }
  if (n.type === "text" && n.onPath) {
    const full = mul(M, nodeMatrix(n));
    const d = decompose(full);
    if (Math.abs(d.skew) < 1e-6 && Math.abs(Math.abs(d.sx) - Math.abs(d.sy)) < 1e-6 && d.sx > 0 && d.sy > 0) {
      // Uniform scale and rotation bake into the guide path; the glyphs scale with it.
      const s = d.sx;
      return {...n, onPath: {...n.onPath, subpaths: transformSubpaths(n.onPath.subpaths, full)}, size: n.size * s, m: undefined};
    }
    return {...n, m: full};
  }
  const full = mul(M, nodeMatrix(n));
  const d = decompose(full);
  if (Math.abs(d.skew) > 1e-6) return {...n, m: full};
  const sx = Math.abs(d.sx), sy = Math.abs(d.sy);
  const flip = Math.sign(d.sy) < 0 ? -1 : 1;
  const rest = compose({...d, sx: 1, sy: flip});  // rotation, translation and a vertical flip stay in the matrix
  /** Pure function. A matrix [a, b, c, d, e, f] rounded to 9 decimals, or undefined for the identity. @example keep([1, 0, 0, 1, 0, 0]) // undefined; keep([1, 0, 0, 1, 5, 7]) // [1, 0, 0, 1, 5, 7] */
  const keep = m => (isIdentity(m) ? undefined : m.map(v => Math.round(v * 1e9) / 1e9));
  switch (n.type) {
    case "rect": return {...n, x: n.x * sx, y: n.y * sy, w: n.w * sx, h: n.h * sy, r: n.r * Math.min(sx, sy), m: keep(rest)};
    case "ellipse": return {...n, cx: n.cx * sx, cy: n.cy * sy, rx: n.rx * sx, ry: n.ry * sy, m: keep(rest)};
    case "polygon":
    case "star":
      if (Math.abs(sx - sy) < 1e-6) return {...n, cx: n.cx * sx, cy: n.cy * sy, r: n.r * sx, m: keep(rest)};
      return {...n, m: full};
    case "text":
      if (Math.abs(sx - sy) < 1e-6) return {...n, x: n.x * sx, y: n.y * sy, size: n.size * sx, m: keep(rest)};
      return {...n, m: full};
    default: return {...n, m: full};
  }
}

/** Pure function. Nothing to change on a path's fill when a matrix mirrors it (SVG fill rules are orientation-free for display). */
function flipFill() { return {}; }

// ---- Bezier editing --------------------------------------------------------------------------------------------

/**
 * Pure function. Splits a cubic at t (de Casteljau) into two cubics.
 *
 * Examples:
 *     >>> splitCubic([{x:0,y:0},{x:0,y:0},{x:4,y:0},{x:4,y:0}], 0.5)[0][3]
 *     {x: 2, y: 0}
 */
export function splitCubic(s, t) {
  /** Pure function. The point a fraction t of the way from a to b. @example // t=0.5: lerp({x: 0, y: 0}, {x: 4, y: 2}) // {x: 2, y: 1} */
  const lerp = (a, b) => ({x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t});
  const a = lerp(s[0], s[1]), b = lerp(s[1], s[2]), c = lerp(s[2], s[3]);
  const d = lerp(a, b), e = lerp(b, c), f = lerp(d, e);
  return [[s[0], a, d, f], [f, e, c, s[3]]];
}

/**
 * Pure function. The point on subpaths nearest to (x, y): its subpath, segment index, t, point and distance.
 * Samples each segment, then refines by bisection.
 *
 * Examples:
 *     >>> nearestOnSubpaths([{closed: false, pts: [pt(0, 0), pt(10, 0)]}], 5, 3).distance
 *     3
 */
export function nearestOnSubpaths(subpaths, x, y) {
  const SAMPLES = 24, REFINE = 12;  // coarse samples per segment, then bisection steps: sub-pixel at any editing zoom
  let best = {distance: Infinity};
  subpaths.forEach((sp, si) => {
    const ps = sp.pts, count = sp.closed ? ps.length : ps.length - 1;
    for (let i = 0; i < count; i++) {
      const p = ps[i], q = ps[(i + 1) % ps.length];
      const s = [{x: p.x, y: p.y}, {x: p.ox, y: p.oy}, {x: q.ix, y: q.iy}, {x: q.x, y: q.y}];
      /** Pure function. Distance from the segment's point at t to (x, y). @example // s = straight line (0,0)-(4,0), (x, y) = (0, 3): dist(0) // 3 */
      const dist = t => { const c = cubicAt(s, t); return Math.hypot(c.x - x, c.y - y); };
      let bt = 0, bd = Infinity;
      for (let k = 0; k <= SAMPLES; k++) { const d = dist(k / SAMPLES); if (d < bd) { bd = d; bt = k / SAMPLES; } }
      let step = 1 / SAMPLES;
      for (let r = 0; r < REFINE; r++) {
        step /= 2;
        for (const t of [bt - step, bt + step]) { if (t < 0 || t > 1) continue; const d = dist(t); if (d < bd) { bd = d; bt = t; } }
      }
      if (bd < best.distance) best = {subpath: si, segment: i, t: bt, point: cubicAt(s, bt), distance: bd};
    }
  });
  return best;
}

/**
 * Pure function. Inserts an anchor into a subpath at segment `i`, parameter t, keeping the curve's shape.
 *
 * Examples:
 *     >>> insertPoint({closed: false, pts: [pt(0, 0), pt(10, 0)]}, 0, 0.5).pts.length
 *     3
 */
export function insertPoint(sp, i, t) {
  const ps = sp.pts, j = (i + 1) % ps.length, p = ps[i], q = ps[j];
  const s = [{x: p.x, y: p.y}, {x: p.ox, y: p.oy}, {x: q.ix, y: q.iy}, {x: q.x, y: q.y}];
  const [l, r] = splitCubic(s, t);
  const isLine = straight(p, q);
  const mid = isLine ? pt(l[3].x, l[3].y) : {x: l[3].x, y: l[3].y, ix: l[2].x, iy: l[2].y, ox: r[1].x, oy: r[1].y, k: "smooth"};
  const pts = ps.slice();
  pts[i] = isLine ? p : {...p, ox: l[1].x, oy: l[1].y};
  pts[j] = isLine ? q : {...q, ix: r[2].x, iy: r[2].y};
  pts.splice(i + 1, 0, mid);
  return {...sp, pts};
}

/**
 * Pure function. Reverses a subpath's direction (swapping each point's handles).
 *
 * Examples:
 *     >>> reverseSubpath({closed: false, pts: [pt(0, 0), pt(1, 0)]}).pts[0].x
 *     1
 */
export function reverseSubpath(sp) {
  return {...sp, pts: sp.pts.slice().reverse().map(p => ({...p, ix: p.ox, iy: p.oy, ox: p.ix, oy: p.iy}))};
}

/**
 * Pure function. Moves a handle and, for smooth or symmetric points, the opposite handle to keep the tangent.
 *
 * Args:
 *     p (Pt)
 *     which (string): "i" or "o"
 *     x, y (number): new handle position
 *     breakTangent (boolean): move only this handle and make the point a corner
 *
 * Examples:
 *     >>> moveHandle({x: 0, y: 0, ix: -1, iy: 0, ox: 1, oy: 0, k: "sym"}, "o", 2, 0).ix
 *     -2
 */
export function moveHandle(p, which, x, y, breakTangent = false) {
  const other = which === "o" ? "i" : "o";
  const next = {...p, [which + "x"]: x, [which + "y"]: y};
  if (breakTangent) return {...next, k: "corner"};
  if (p.k === "sym") return {...next, [other + "x"]: 2 * p.x - x, [other + "y"]: 2 * p.y - y};
  if (p.k === "smooth") {
    const len = Math.hypot(p[other + "x"] - p.x, p[other + "y"] - p.y), dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    if (d > EPS && len > EPS) return {...next, [other + "x"]: p.x - dx / d * len, [other + "y"]: p.y - dy / d * len};
  }
  return next;
}

/**
 * Pure function. Moves an anchor and both its handles by (dx, dy).
 *
 * Examples:
 *     >>> moveAnchor(pt(0, 0), 2, 3).ox
 *     2
 */
export function moveAnchor(p, dx, dy) {
  return {...p, x: p.x + dx, y: p.y + dy, ix: p.ix + dx, iy: p.iy + dy, ox: p.ox + dx, oy: p.oy + dy};
}

/**
 * Pure function. Toggles an anchor between corner (handles retracted) and smooth (handles along the neighbours'
 * chord, a third of the distance to each).
 *
 * Examples:
 *     >>> toggleSmooth({closed: false, pts: [pt(0, 0), pt(5, 5), pt(10, 0)]}, 1).pts[1].k
 *     "sym"
 */
export function toggleSmooth(sp, i) {
  const ps = sp.pts.slice(), p = ps[i];
  const hasHandles = p.ix !== p.x || p.iy !== p.y || p.ox !== p.x || p.oy !== p.y;
  if (hasHandles) { ps[i] = pt(p.x, p.y); return {...sp, pts: ps}; }
  const prev = ps[(i - 1 + ps.length) % ps.length], next = ps[(i + 1) % ps.length];
  const hasPrev = sp.closed || i > 0, hasNext = sp.closed || i < ps.length - 1;
  const a = hasPrev ? prev : p, b = hasNext ? next : p;
  let dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d; dy /= d;
  const len = Math.max(Math.hypot(p.x - a.x, p.y - a.y), Math.hypot(b.x - p.x, b.y - p.y)) / 3;
  ps[i] = {x: p.x, y: p.y, ix: p.x - dx * len, iy: p.y - dy * len, ox: p.x + dx * len, oy: p.y + dy * len, k: "sym"};
  return {...sp, pts: ps};
}

/**
 * Pure function. A node converted to an editable path (shapes become their outline; matrix baked in). Paths and
 * other types return unchanged.
 *
 * Examples:
 *     >>> toPath({type: "rect", id: "a", x: 0, y: 0, w: 2, h: 2, r: 0, name: "Rectangle"}).type
 *     "path"
 */
export function toPath(n) {
  if (!["rect", "ellipse", "polygon", "star"].includes(n.type)) return n;
  const {x, y, w, h, r, cx, cy, rx, ry, sides, points, inner, ...rest} = n;
  return {...rest, type: "path", fillRule: "nonzero", subpaths: transformSubpaths(nodeSubpaths(n), nodeMatrix(n)), m: undefined};
}
