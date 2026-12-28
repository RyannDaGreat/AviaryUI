// Document model helpers (pure functions over plain objects).
//
// Doc:  { v:1, name, artboards:[{id,name,x,y,w,h,bg}], layers:[{id,type:'layer',name,visible,locked,children:[Node]}] }
// Children arrays are in paint order (index 0 = bottom).
// Nodes: path | rect | ellipse | polygon | star | text | group
// Paint: null | {t:'solid',c:'#rrggbb',a:1}
//             | {t:'linear',stops:[{o,c,a}],x1,y1,x2,y2}        (objectBoundingBox units)
//             | {t:'radial',stops:[{o,c,a}],cx,cy,r,fx,fy}
// Stroke: null | {paint, w, cap, join, miter, dash:[], start:'none', end:'none', as:1}
import { uid, clone, deg, rad } from './util.js';
import {
  nodeSubs, subsBounds, transformSubs, mApplyVec, mApply, unionRect, rectsIntersect, M_ID,
} from './geom.js';

export const solid = (c, a = 1) => ({ t: 'solid', c, a });
export const linear = (stops, x1 = 0, y1 = 0.5, x2 = 1, y2 = 0.5) => ({
  t: 'linear', stops: stops.map(normStop), x1, y1, x2, y2,
});
export const radial = (stops, cx = 0.5, cy = 0.5, r = 0.5, fx = cx, fy = cy) => ({
  t: 'radial', stops: stops.map(normStop), cx, cy, r, fx, fy,
});
function normStop(s, i, arr) {
  if (Array.isArray(s)) return { o: s[0], c: s[1], a: s[2] ?? 1 };
  if (typeof s === 'string') return { o: arr.length > 1 ? i / (arr.length - 1) : 0, c: s, a: 1 };
  return { o: s.o, c: s.c, a: s.a ?? 1 };
}
export const mkStroke = (c = '#000000', w = 1, o = {}) => ({
  paint: typeof c === 'string' ? solid(c) : c, w, cap: 'butt', join: 'miter', miter: 4, dash: [], start: 'none', end: 'none', as: 1, ...o,
});

let nameCounters = {};
export function resetNames() { nameCounters = {}; }
const NAMES = { path: 'Path', rect: 'Rectangle', ellipse: 'Ellipse', polygon: 'Polygon', star: 'Star', text: 'Text', group: 'Group' };

export function mkNode(type, props = {}) {
  nameCounters[type] = (nameCounters[type] || 0) + 1;
  const base = { id: uid('o'), type, name: `${NAMES[type] || type} ${nameCounters[type]}`, visible: true, locked: false, opacity: 1 };
  const defaults =
    type === 'group' ? { children: [] } :
    type === 'text' ? { x: 0, y: 0, text: 'Text', font: 'Inter', size: 32, weight: 400, italic: false, align: 'left', ls: 0, lh: 1.2, rot: 0, tpath: null, offset: 0 } :
    type === 'path' ? { subs: [], rule: 'nonzero' } :
    type === 'rect' ? { x: 0, y: 0, w: 100, h: 100, r: 0, rot: 0 } :
    { x: 0, y: 0, w: 100, h: 100, rot: 0 };
  const n = { ...base, ...defaults, ...props };
  if (type !== 'group') {
    if (n.fill === undefined) n.fill = solid('#4aa3ff');
    if (n.stroke === undefined) n.stroke = null;
  }
  return n;
}
export function mkLayer(name = 'Layer 1') {
  return { id: uid('l'), type: 'layer', name, visible: true, locked: false, children: [] };
}
export function mkArtboard(name, x, y, w, h, bg = '#ffffff') {
  return { id: uid('a'), name, x, y, w, h, bg };
}
export function mkDoc(name = 'Untitled') {
  resetNames();
  return { v: 1, name, artboards: [mkArtboard('Artboard 1', 0, 0, 1000, 700)], layers: [mkLayer('Layer 1')] };
}

/* ---------------- tree ---------------- */
export function walk(children, fn, parent = null) {
  for (const n of children) {
    if (fn(n, children, parent) === false) return false;
    if (n.type === 'group' && walk(n.children, fn, n) === false) return false;
  }
}
export function walkDoc(doc, fn) {
  for (const l of doc.layers) {
    if (walk(l.children, (n, arr, parent) => fn(n, arr, parent || l, l)) === false) return;
  }
}
export function findNode(doc, id) {
  let res = null;
  walkDoc(doc, (n, arr, parent, layer) => {
    if (n.id === id) { res = { node: n, arr, parent, layer, index: arr.indexOf(n) }; return false; }
  });
  return res;
}
export function findLayer(doc, id) {
  return doc.layers.find((l) => l.id === id) || null;
}
export function isLockedDeep(doc, id) {
  const f = findNode(doc, id);
  if (!f) return false;
  return !!(f.node.locked || f.layer.locked || isAncestorLocked(doc, f.node));
}
function isAncestorLocked(doc, node) {
  let cur = node, guard = 0;
  while (guard++ < 50) {
    const f = findNode(doc, cur.id);
    if (!f || !f.parent || f.parent.type === 'layer') return false;
    if (f.parent.locked) return true;
    cur = f.parent;
  }
  return false;
}
export function cloneNode(n) {
  const c = clone(n);
  const fresh = (x) => { x.id = uid('o'); if (x.type === 'group') x.children.forEach(fresh); };
  fresh(c);
  return c;
}

/* ---------------- text measure hook ---------------- */
let textMeasurer = (n) => {
  const lines = String(n.text).split('\n');
  const w = Math.max(...lines.map((l) => l.length)) * n.size * 0.55;
  return { w, h: lines.length * n.size * n.lh, ascent: n.size * 0.9, lines: lines.map((l) => l.length * n.size * 0.55) };
};
export function setTextMeasurer(fn) { textMeasurer = fn; }
export function measureText(n) { return textMeasurer(n); }

export function textBounds(n) {
  if (n.tpath && n.tpath.length) {
    const b = subsBounds(n.tpath);
    const pad = n.size * 0.6;
    return { x: b.x - pad * 0.3, y: b.y - pad, w: b.w + pad * 0.6, h: b.h + pad * 1.2 };
  }
  const m = measureText(n);
  const asc = m.ascent;
  let x = n.x;
  if (n.align === 'center') x -= m.w / 2;
  else if (n.align === 'right') x -= m.w;
  const local = { x, y: n.y - asc, w: m.w, h: m.h };
  if (!n.rot) return local;
  const r = rad(n.rot), c = Math.cos(r), s = Math.sin(r);
  const pts = [[local.x, local.y], [local.x + local.w, local.y], [local.x + local.w, local.y + local.h], [local.x, local.y + local.h]].map(([px, py]) => {
    const dx = px - n.x, dy = py - n.y;
    return [n.x + dx * c - dy * s, n.y + dx * s + dy * c];
  });
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

export function getBounds(n) {
  if (n.type === 'group') {
    if (n.clip && n.children.length) return getBounds(n.children[n.children.length - 1]);
    let r = null;
    for (const c of n.children) if (c.visible !== false) r = unionRect(r, getBounds(c));
    return r || { x: 0, y: 0, w: 0, h: 0 };
  }
  if (n.type === 'text') return textBounds(n);
  return subsBounds(nodeSubs(n) || []);
}
export function getBoundsOf(nodes) {
  let r = null;
  for (const n of nodes) r = unionRect(r, getBounds(n));
  return r;
}

/* ---------------- transforms (baked) ---------------- */
export function toPathNode(n) {
  if (n.type === 'path') return n;
  const subs = nodeSubs(n);
  if (!subs) return n;
  const p = { ...clone(n), type: 'path', subs: clone(subs), rule: 'nonzero' };
  delete p.x; delete p.y; delete p.w; delete p.h; delete p.rot; delete p.r; delete p.sides; delete p.points; delete p.inner;
  return p;
}
// Apply matrix m to node in place (returns possibly a NEW node if converted to path; callers replace via returned value)
export function applyMatrix(n, m) {
  if (n.type === 'group') {
    n.children = n.children.map((c) => applyMatrix(c, m));
    return n;
  }
  if (n.type === 'path') {
    n.subs = transformSubs(n.subs, m);
    return n;
  }
  if (n.type === 'text') {
    const [nx, ny] = mApply(m, n.x, n.y);
    const r = rad(n.rot || 0);
    const [ux, uy] = mApplyVec(m, Math.cos(r), Math.sin(r));
    const [vx, vy] = mApplyVec(m, -Math.sin(r), Math.cos(r));
    n.x = nx; n.y = ny;
    n.size = Math.max(1, n.size * Math.hypot(vx, vy));
    n.rot = deg(Math.atan2(uy, ux));
    n.ls = (n.ls || 0) * Math.hypot(ux, uy);
    if (n.tpath) n.tpath = transformSubs(n.tpath, m);
    return n;
  }
  // parametric shapes
  const r = rad(n.rot || 0);
  const ux = Math.cos(r), uy = Math.sin(r);
  const [ax, ay] = mApplyVec(m, ux, uy);
  const [bx, by] = mApplyVec(m, -uy, ux);
  const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
  const dot = (ax * bx + ay * by) / ((la * lb) || 1);
  if (Math.abs(dot) > 1e-4) {
    const p = toPathNode(n);
    p.subs = transformSubs(p.subs, m);
    return p;
  }
  const [cx, cy] = mApply(m, n.x + n.w / 2, n.y + n.h / 2);
  const det = m[0] * m[3] - m[1] * m[2];
  n.w = n.w * la; n.h = n.h * lb;
  n.x = cx - n.w / 2; n.y = cy - n.h / 2;
  n.rot = deg(Math.atan2(ay, ax)) + (det < 0 ? 180 : 0);
  if (n.type === 'rect' && n.r) n.r = n.r * Math.min(la, lb);
  return n;
}

/* ---------------- align / distribute ---------------- */
export function alignNodes(nodes, mode, ref) {
  // ref: {x,y,w,h}; returns list of [node, dx, dy]
  const out = [];
  for (const n of nodes) {
    const b = getBounds(n);
    let dx = 0, dy = 0;
    if (mode === 'left') dx = ref.x - b.x;
    if (mode === 'hcenter') dx = ref.x + ref.w / 2 - (b.x + b.w / 2);
    if (mode === 'right') dx = ref.x + ref.w - (b.x + b.w);
    if (mode === 'top') dy = ref.y - b.y;
    if (mode === 'vcenter') dy = ref.y + ref.h / 2 - (b.y + b.h / 2);
    if (mode === 'bottom') dy = ref.y + ref.h - (b.y + b.h);
    out.push([n, dx, dy]);
  }
  return out;
}
export function distributeNodes(nodes, axis, mode = 'center') {
  if (nodes.length < 3) return [];
  const items = nodes.map((n) => ({ n, b: getBounds(n) }));
  const key = axis === 'h' ? 'x' : 'y', size = axis === 'h' ? 'w' : 'h';
  if (mode === 'space') {
    items.sort((a, b) => a.b[key] - b.b[key]);
    const first = items[0].b, last = items[items.length - 1].b;
    const total = last[key] + last[size] - first[key];
    const used = items.reduce((s, it) => s + it.b[size], 0);
    const gap = (total - used) / (items.length - 1);
    let pos = first[key];
    return items.map((it) => {
      const d = pos - it.b[key];
      pos += it.b[size] + gap;
      return axis === 'h' ? [it.n, d, 0] : [it.n, 0, d];
    });
  }
  const c = (it) => it.b[key] + it.b[size] / 2;
  items.sort((a, b) => c(a) - c(b));
  const a = c(items[0]), z = c(items[items.length - 1]);
  const step = (z - a) / (items.length - 1);
  return items.map((it, i) => {
    const d = a + step * i - c(it);
    return axis === 'h' ? [it.n, d, 0] : [it.n, 0, d];
  });
}
export function translateNode(n, dx, dy) {
  return applyMatrix(n, [1, 0, 0, 1, dx, dy]);
}

export function artboardOfPoint(doc, x, y) {
  for (let i = doc.artboards.length - 1; i >= 0; i--) {
    const a = doc.artboards[i];
    if (x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) return a;
  }
  return null;
}
export function nodesInArtboard(doc, ab) {
  const res = [];
  for (const l of doc.layers) for (const n of l.children) if (rectsIntersect(getBounds(n), ab)) res.push(n);
  return res;
}
export { M_ID };
