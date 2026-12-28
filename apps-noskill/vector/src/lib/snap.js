// Smart guides & snapping (pure helpers).
import { getBounds } from './model.js';

// Build snap lines from visible nodes (excluding ids) and artboards.
export function buildTargets(doc, excludeIds, contextChildren) {
  const ex = new Set(excludeIds);
  const boxes = [];
  const push = (n) => {
    if (ex.has(n.id) || n.visible === false) return;
    boxes.push({ id: n.id, ...getBounds(n) });
  };
  if (contextChildren) contextChildren.forEach(push);
  else for (const l of doc.layers) if (l.visible !== false) l.children.forEach(push);
  const abs = doc.artboards.map((a) => ({ id: a.id, x: a.x, y: a.y, w: a.w, h: a.h, ab: true }));
  return { boxes: boxes.slice(0, 600), abs };
}

function lines(b) {
  return {
    xs: [b.x, b.x + b.w / 2, b.x + b.w],
    ys: [b.y, b.y + b.h / 2, b.y + b.h],
  };
}

// Snap a moving box. Returns {dx,dy,guides:[{x1,y1,x2,y2}]}
export function snapBox(box, targets, th, { xOnly, yOnly } = {}) {
  const mine = lines(box);
  let bestX = null, bestY = null;
  const all = [...targets.boxes, ...targets.abs];
  for (const t of all) {
    const tl = lines(t);
    if (!yOnly) {
      for (const mx of mine.xs) for (const tx of tl.xs) {
        const d = tx - mx;
        if (Math.abs(d) <= th && (!bestX || Math.abs(d) < Math.abs(bestX.d) - 1e-6)) bestX = { d, v: tx };
      }
    }
    if (!xOnly) {
      for (const my of mine.ys) for (const ty of tl.ys) {
        const d = ty - my;
        if (Math.abs(d) <= th && (!bestY || Math.abs(d) < Math.abs(bestY.d) - 1e-6)) bestY = { d, v: ty };
      }
    }
  }
  const dx = bestX ? bestX.d : 0, dy = bestY ? bestY.d : 0;
  const moved = { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h };
  const ml = lines(moved);
  const guides = [];
  const eps = 0.5;
  if (bestX) {
    let y0 = moved.y, y1 = moved.y + moved.h;
    for (const t of all) {
      const tl = lines(t);
      if (tl.xs.some((v) => Math.abs(v - bestX.v) < eps) && ml.xs.some((v) => Math.abs(v - bestX.v) < eps)) {
        y0 = Math.min(y0, t.y); y1 = Math.max(y1, t.y + t.h);
      }
    }
    guides.push({ x1: bestX.v, y1: y0, x2: bestX.v, y2: y1 });
  }
  if (bestY) {
    let x0 = moved.x, x1 = moved.x + moved.w;
    for (const t of all) {
      const tl = lines(t);
      if (tl.ys.some((v) => Math.abs(v - bestY.v) < eps) && ml.ys.some((v) => Math.abs(v - bestY.v) < eps)) {
        x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x + t.w);
      }
    }
    guides.push({ x1: x0, y1: bestY.v, x2: x1, y2: bestY.v });
  }
  // equal-spacing hint: gaps to nearest neighbours left/right when horizontally aligned vertically overlapping
  const gaps = gapLabels(moved, targets.boxes);
  return { dx, dy, guides, gaps };
}

function gapLabels(b, boxes) {
  const out = [];
  let left = null, right = null, above = null, below = null;
  for (const t of boxes) {
    const vOverlap = t.y < b.y + b.h && t.y + t.h > b.y;
    const hOverlap = t.x < b.x + b.w && t.x + t.w > b.x;
    if (vOverlap) {
      if (t.x + t.w <= b.x && (!left || t.x + t.w > left.x + left.w)) left = t;
      if (t.x >= b.x + b.w && (!right || t.x < right.x)) right = t;
    }
    if (hOverlap) {
      if (t.y + t.h <= b.y && (!above || t.y + t.h > above.y + above.h)) above = t;
      if (t.y >= b.y + b.h && (!below || t.y < below.y)) below = t;
    }
  }
  const cy = b.y + b.h / 2, cx = b.x + b.w / 2;
  if (left && b.x - (left.x + left.w) < 300) out.push({ x1: left.x + left.w, y1: cy, x2: b.x, y2: cy, label: Math.round(b.x - (left.x + left.w)) });
  if (right && right.x - (b.x + b.w) < 300) out.push({ x1: b.x + b.w, y1: cy, x2: right.x, y2: cy, label: Math.round(right.x - (b.x + b.w)) });
  if (above && b.y - (above.y + above.h) < 300) out.push({ x1: cx, y1: above.y + above.h, x2: cx, y2: b.y, label: Math.round(b.y - (above.y + above.h)) });
  if (below && below.y - (b.y + b.h) < 300) out.push({ x1: cx, y1: b.y + b.h, x2: cx, y2: below.y, label: Math.round(below.y - (b.y + b.h)) });
  return out;
}

// Snap a point to anchors/edges/centres of targets (and optional grid)
export function snapPointTo(p, targets, th, grid) {
  let bx = null, by = null;
  const all = [...targets.boxes, ...targets.abs];
  for (const t of all) {
    const l = lines(t);
    for (const v of l.xs) { const d = v - p.x; if (Math.abs(d) <= th && (!bx || Math.abs(d) < Math.abs(bx.d))) bx = { d, v }; }
    for (const v of l.ys) { const d = v - p.y; if (Math.abs(d) <= th && (!by || Math.abs(d) < Math.abs(by.d))) by = { d, v }; }
  }
  let x = p.x, y = p.y;
  const guides = [];
  if (bx) { x = bx.v; guides.push({ x1: x, y1: y - 40, x2: x, y2: y + 40 }); }
  else if (grid) x = Math.round(x / grid) * grid;
  if (by) { y = by.v; guides.push({ x1: x - 40, y1: y, x2: x + 40, y2: y }); }
  else if (grid) y = Math.round(y / grid) * grid;
  return { x, y, guides };
}
