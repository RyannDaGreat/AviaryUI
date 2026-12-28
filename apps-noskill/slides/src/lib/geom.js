// geometry helpers: rotated boxes, bounds, local<->slide transforms
export const rad = (d) => (d * Math.PI) / 180

export function center(el) { return { x: el.x + el.w / 2, y: el.y + el.h / 2 } }

export function rotPoint(px, py, cx, cy, deg) {
  const a = rad(deg), c = Math.cos(a), s = Math.sin(a), dx = px - cx, dy = py - cy
  return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c }
}

export function corners(el) {
  const c = center(el), r = el.rot || 0
  return [[el.x, el.y], [el.x + el.w, el.y], [el.x + el.w, el.y + el.h], [el.x, el.y + el.h]].map(([x, y]) => rotPoint(x, y, c.x, c.y, r))
}

export function bounds(el) {
  if (!el.rot) return { x: el.x, y: el.y, w: el.w, h: el.h, r: el.x + el.w, b: el.y + el.h }
  const cs = corners(el)
  const xs = cs.map((p) => p.x), ys = cs.map((p) => p.y)
  const x = Math.min(...xs), y = Math.min(...ys), r = Math.max(...xs), b = Math.max(...ys)
  return { x, y, w: r - x, h: b - y, r, b }
}

export function unionBounds(els) {
  let x = Infinity, y = Infinity, r = -Infinity, b = -Infinity
  for (const e of els) { const k = bounds(e); x = Math.min(x, k.x); y = Math.min(y, k.y); r = Math.max(r, k.r); b = Math.max(b, k.b) }
  if (!els.length) return { x: 0, y: 0, w: 0, h: 0, r: 0, b: 0 }
  return { x, y, w: r - x, h: b - y, r, b }
}

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)) }
export const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n

/** snapping: compute best delta for moving box `b` against candidate lines. returns {dx, dy, gx:[x lines], gy:[y lines]} */
export function snapBox(b, others, slideW, slideH, thr, grid = 0) {
  const xs = [slideW / 2, 0, slideW], ys = [slideH / 2, 0, slideH]
  for (const o of others) {
    xs.push(o.x, o.x + o.w / 2, o.r)
    ys.push(o.y, o.y + o.h / 2, o.b)
  }
  const mine = { x: [b.x, b.x + b.w / 2, b.r], y: [b.y, b.y + b.h / 2, b.b] }
  let bx = null, by = null
  for (const m of mine.x) for (const t of xs) { const d = t - m; if (Math.abs(d) <= thr && (bx === null || Math.abs(d) < Math.abs(bx.d))) bx = { d, line: t } }
  for (const m of mine.y) for (const t of ys) { const d = t - m; if (Math.abs(d) <= thr && (by === null || Math.abs(d) < Math.abs(by.d))) by = { d, line: t } }
  let dx = bx ? bx.d : 0, dy = by ? by.d : 0
  if (grid) {
    if (!bx) { const g = Math.round(b.x / grid) * grid; if (Math.abs(g - b.x) <= thr) dx = g - b.x }
    if (!by) { const g = Math.round(b.y / grid) * grid; if (Math.abs(g - b.y) <= thr) dy = g - b.y }
  }
  const nb = { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h }
  nb.r = nb.x + nb.w; nb.b = nb.y + nb.h
  const gx = [], gy = []
  if (bx) for (const t of xs) for (const m of [nb.x, nb.x + nb.w / 2, nb.r]) if (Math.abs(t - m) < 0.5) gx.push(t)
  if (by) for (const t of ys) for (const m of [nb.y, nb.y + nb.h / 2, nb.b]) if (Math.abs(t - m) < 0.5) gy.push(t)
  return { dx, dy, gx: [...new Set(gx)], gy: [...new Set(gy)], box: nb }
}

/** 1-D snap of a single coordinate list against targets (used by resize / connector) */
export function snap1(vals, targets, thr) {
  let best = null
  for (const v of vals) for (const t of targets) { const d = t - v; if (Math.abs(d) <= thr && (best === null || Math.abs(d) < Math.abs(best.d))) best = { d, line: t } }
  return best
}
