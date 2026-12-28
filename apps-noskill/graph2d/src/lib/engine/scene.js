// Scene assembly (with per-node caching) and hit-testing.

import { buildNodePrims, viewKey, toWx, toWy } from './plot.js';
import { buildGrid } from './draw.js';

export function buildScene(engine, items, view, settings, theme, quality = 1) {
  const prims = buildGrid(view, settings, theme);
  const errors = new Map();
  const vk = viewKey(view);
  for (const it of items) {
    if (it.hidden) continue;
    const node = engine.byId.get(it.id);
    if (!node || !node.plots.length || node.error) continue;
    const dep = engine.depSig(node) + '/' + node.declCells.map((c) => c.ver).join(',');
    const key = `${vk}|${quality}|${dep}|${node.sig}|${JSON.stringify([it.color, it.style])}`;
    if (!node.cache || node.cache.key !== key) {
      const r = buildNodePrims(node, it, view, quality);
      node.cache = { key, prims: r.prims, error: r.error };
    }
    if (node.cache.error) errors.set(node.id, node.cache.error);
    for (const p of node.cache.prims) prims.push(p);
  }
  return { prims, errors, view };
}

function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return { d: Math.hypot(px - cx, py - cy), x: cx, y: cy };
}

/** Find the nearest curve/point primitive within tol pixels. */
export function hitTest(prims, px, py, tol = 8) {
  let best = null;
  for (const p of prims) {
    if (p.nodeId === undefined) continue;
    if (p.k === 'poly') {
      for (const l of p.lines) {
        for (let i = 0; i + 3 < l.length; i += 2) {
          const ax = l[i], ay = l[i + 1], bx = l[i + 2], by = l[i + 3];
          if (Math.max(ax, bx) < px - tol || Math.min(ax, bx) > px + tol || Math.max(ay, by) < py - tol || Math.min(ay, by) > py + tol) continue;
          const r = distSeg(px, py, ax, ay, bx, by);
          if (r.d <= tol && (!best || (best.type !== 'dot' && r.d < best.d))) best ={ prim: p, d: r.d, x: r.x, y: r.y, type: 'curve' };
        }
      }
    } else if (p.k === 'dots') {
      for (let i = 0; i < p.pts.length; i += 2) {
        const d = Math.hypot(px - p.pts[i], py - p.pts[i + 1]);
        if (d <= p.r + 5 && (!best || best.type !== 'dot' || d < best.dd)) {
          best = { prim: p, d: d - 1000, dd: d, x: p.pts[i], y: p.pts[i + 1], type: 'dot', index: i / 2 };
        }
      }
    }
  }
  return best;
}

export function screenToWorld(view, px, py) {
  return [toWx(view, px), toWy(view, py)];
}
