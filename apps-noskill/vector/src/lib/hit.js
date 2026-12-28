// Hit testing against the document model.
import { nodeSubs, flattenSub, pointInSubs, subsBounds } from './geom.js';
import { getBounds, findNode } from './model.js';
import { rad } from './util.js';

function distToPoly(pts, closed, x, y) {
  let best = Infinity;
  const n = pts.length;
  const cnt = closed ? n : n - 1;
  for (let i = 0; i < cnt; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n];
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    const px = ax + t * dx, py = ay + t * dy;
    best = Math.min(best, Math.hypot(x - px, y - py));
  }
  if (n === 1) best = Math.hypot(x - pts[0][0], y - pts[0][1]);
  return best;
}

export function hitLeaf(n, x, y, tol) {
  if (n.type === 'text') {
    const b = getBounds(n);
    return x >= b.x - tol && x <= b.x + b.w + tol && y >= b.y - tol && y <= b.y + b.h + tol;
  }
  const subs = nodeSubs(n);
  if (!subs || !subs.length) return false;
  const sw = n.stroke && n.stroke.w > 0 ? n.stroke.w / 2 : 0;
  const m = sw + tol;
  // cheap reject using the control-point box (a superset of the curve bounds)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of subs) for (const p of s.pts) {
    const a = Math.min(p.x, p.x + p.ox, p.x + p.ix), b = Math.max(p.x, p.x + p.ox, p.x + p.ix);
    const c = Math.min(p.y, p.y + p.oy, p.y + p.iy), d = Math.max(p.y, p.y + p.oy, p.y + p.iy);
    if (a < x0) x0 = a; if (b > x1) x1 = b; if (c < y0) y0 = c; if (d > y1) y1 = d;
  }
  if (x < x0 - m || x > x1 + m || y < y0 - m || y > y1 + m) return false;
  const filled = n.fill && (n.fill.t !== 'solid' || (n.fill.a ?? 1) > 0.01);
  if (filled && pointInSubs(subs, x, y)) return true;
  // stroke (or thin line pick tolerance)
  const hasStroke = n.stroke && n.stroke.paint && n.stroke.w > 0;
  if (hasStroke || !filled) {
    for (const s of subs) {
      const pts = flattenSub(s, 0.5);
      if (pts.length && distToPoly(pts, s.closed, x, y) <= sw + tol) return true;
    }
  }
  return false;
}

// returns leaf node hit (deep) or null
export function hitDeep(children, x, y, tol) {
  for (let i = children.length - 1; i >= 0; i--) {
    const n = children[i];
    if (n.visible === false || n.locked) continue;
    if (n.type === 'group') {
      if (n.clip && n.children.length) {
        const clipper = n.children[n.children.length - 1];
        const cs = nodeSubs(clipper);
        if (cs && !pointInSubs(cs, x, y)) continue;
        const kids = n.children.slice(0, -1);
        const h = hitDeep(kids, x, y, tol);
        if (h) return h;
      } else {
        const h = hitDeep(n.children, x, y, tol);
        if (h) return h;
      }
    } else if (hitLeaf(n, x, y, tol)) return n;
  }
  return null;
}

// Hit test the whole doc. Returns {leaf, target} where target is the selectable object in current context.
export function hitTest(doc, x, y, tol, enterId = null, deep = false) {
  let leaf = null;
  if (enterId) {
    const f = findNode(doc, enterId);
    if (f && f.node.type === 'group') leaf = hitDeep(f.node.children, x, y, tol);
  }
  if (!leaf && !enterId) {
    for (let li = doc.layers.length - 1; li >= 0 && !leaf; li--) {
      const l = doc.layers[li];
      if (l.visible === false || l.locked) continue;
      leaf = hitDeep(l.children, x, y, tol);
    }
  }
  if (!leaf) return null;
  if (deep) return { leaf, target: leaf };
  // climb to the child of the context
  let cur = leaf;
  for (let guard = 0; guard < 40; guard++) {
    const f = findNode(doc, cur.id);
    if (!f) break;
    if (f.parent.type === 'layer' || f.parent.id === enterId) break;
    cur = f.parent;
  }
  return { leaf, target: cur };
}

export function pointInRotRect(px, py, cx, cy, w, h, rotDeg) {
  const r = rad(-rotDeg), c = Math.cos(r), s = Math.sin(r);
  const dx = px - cx, dy = py - cy;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2;
}
