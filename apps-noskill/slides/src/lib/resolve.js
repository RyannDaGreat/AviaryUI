// Resolution helpers: theme tokens -> colors, fonts, fills, effective text style, shape geometry.
import { findLayout } from './model.js'

export const FALLBACK = '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

export function color(c, theme) {
  if (!c) return 'transparent'
  if (c[0] === '#' || c.startsWith('rgb') || c === 'transparent') return c
  return (theme && theme.colors[c]) || '#888888'
}

/** hex (#rrggbb, no '#') for exporters, alpha 0..1 */
export function hex6(c, theme) {
  const v = color(c, theme)
  if (v[0] === '#') {
    if (v.length === 4) return (v[1] + v[1] + v[2] + v[2] + v[3] + v[3]).toUpperCase()
    return v.slice(1, 7).toUpperCase()
  }
  const m = v.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const p = m[1].split(',').map((x) => parseFloat(x))
    return [p[0], p[1], p[2]].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('').toUpperCase()
  }
  return '888888'
}
export function alphaOf(c, theme) {
  const v = color(c, theme)
  const m = v.match(/rgba\(([^)]+)\)/)
  if (m) { const p = m[1].split(','); return p[3] !== undefined ? parseFloat(p[3]) : 1 }
  return v === 'transparent' ? 0 : 1
}

/** readable text color (#ffffff / #111827) on top of a given background color */
export function contrastOn(c, theme) {
  const h = hex6(c, theme)
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.42 ? '#111827' : '#ffffff'
}

export function fontName(f, theme) {
  if (!f || f === 'body') return theme.fonts.body
  if (f === 'head') return theme.fonts.head
  return f
}
export function fontCss(f, theme) {
  const n = fontName(f, theme)
  const generic = /Playfair|Lora/.test(n) ? 'Georgia, serif' : /Mono/.test(n) ? 'ui-monospace, monospace' : /Caveat/.test(n) ? 'cursive' : 'system-ui, sans-serif'
  return `"${n}", ${generic}`
}

export function fillCss(fill, theme) {
  if (!fill) return 'transparent'
  if (fill.t === 'grad') return `linear-gradient(${fill.a ?? 90}deg, ${color(fill.c, theme)}, ${color(fill.c2, theme)})`
  return color(fill.c, theme)
}

export const TEXT_DEFAULTS = { font: 'body', size: 28, color: 'tx1', align: 'left', valign: 'top', lh: 1.2, list: 'none', bold: false, italic: false, underline: false, ls: 0 }

export function layoutPh(deck, slideOrLayoutId, phId) {
  const { layout } = findLayout(deck, slideOrLayoutId)
  return layout.placeholders.find((p) => p.id === phId)
}

/** effective style of a text-bearing element: defaults < placeholder style < element style */
export function effStyle(el, deck, layoutId) {
  let ph = null
  if (el.ph && deck && layoutId) ph = layoutPh(deck, layoutId, el.ph)
  return { ...TEXT_DEFAULTS, ...(ph ? ph.style : {}), ...(el.style || {}) }
}

// ---------------------------------------------------------------- shapes --
export const SHAPES = [
  { id: 'rect', label: 'Rectangle', pptx: 'rect' },
  { id: 'roundRect', label: 'Rounded rectangle', pptx: 'roundRect' },
  { id: 'ellipse', label: 'Ellipse', pptx: 'ellipse' },
  { id: 'triangle', label: 'Triangle', pptx: 'triangle' },
  { id: 'rtTriangle', label: 'Right triangle', pptx: 'rtTriangle' },
  { id: 'diamond', label: 'Diamond', pptx: 'diamond' },
  { id: 'parallelogram', label: 'Parallelogram', pptx: 'parallelogram' },
  { id: 'trapezoid', label: 'Trapezoid', pptx: 'trapezoid' },
  { id: 'pentagon', label: 'Pentagon', pptx: 'pentagon' },
  { id: 'hexagon', label: 'Hexagon', pptx: 'hexagon' },
  { id: 'octagon', label: 'Octagon', pptx: 'octagon' },
  { id: 'star5', label: '5-point star', pptx: 'star5' },
  { id: 'star6', label: '6-point star', pptx: 'star6' },
  { id: 'arrowRight', label: 'Arrow right', pptx: 'rightArrow' },
  { id: 'arrowLeft', label: 'Arrow left', pptx: 'leftArrow' },
  { id: 'arrowUp', label: 'Arrow up', pptx: 'upArrow' },
  { id: 'arrowDown', label: 'Arrow down', pptx: 'downArrow' },
  { id: 'chevron', label: 'Chevron', pptx: 'chevron' },
  { id: 'homePlate', label: 'Pentagon arrow', pptx: 'homePlate' },
  { id: 'plus', label: 'Plus', pptx: 'mathPlus' },
  { id: 'heart', label: 'Heart', pptx: 'heart' },
  { id: 'cloud', label: 'Cloud', pptx: 'cloud' },
  { id: 'speech', label: 'Speech bubble', pptx: 'wedgeRoundRectCallout' },
  { id: 'donut', label: 'Ring', pptx: 'donut' },
  { id: 'moon', label: 'Moon', pptx: 'moon' },
  { id: 'lightning', label: 'Lightning', pptx: 'lightningBolt' }
]

function poly(pts) { return 'M' + pts.map((p) => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z' }
function scaled(d, w, h, vw, vh) {
  let i = 0
  return d.replace(/-?\d*\.?\d+/g, (n) => { const v = parseFloat(n); return ((i++ % 2 === 0) ? v * w / vw : v * h / vh).toFixed(2) })
}
function star(w, h, n, inner) {
  const pts = []
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n
    const r = i % 2 === 0 ? 1 : inner
    pts.push([w / 2 + (Math.cos(a) * r * w) / 2, h / 2 + (Math.sin(a) * r * h) / 2])
  }
  return poly(pts)
}
function ngon(w, h, n, rot = -Math.PI / 2) {
  const pts = []
  for (let i = 0; i < n; i++) { const a = rot + (i * 2 * Math.PI) / n; pts.push([w / 2 + (Math.cos(a) * w) / 2, h / 2 + (Math.sin(a) * h) / 2]) }
  return poly(pts)
}

export function shapePath(kind, w, h, adj) {
  const m = Math.min(w, h)
  switch (kind) {
    case 'roundRect': { const r = Math.min(m / 2, (adj ?? 0.18) * m); return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z` }
    case 'ellipse': return `M0 ${h / 2}A${w / 2} ${h / 2} 0 1 0 ${w} ${h / 2}A${w / 2} ${h / 2} 0 1 0 0 ${h / 2}Z`
    case 'triangle': return poly([[w / 2, 0], [w, h], [0, h]])
    case 'rtTriangle': return poly([[0, 0], [w, h], [0, h]])
    case 'diamond': return poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]])
    case 'parallelogram': { const o = (adj ?? 0.25) * w; return poly([[o, 0], [w, 0], [w - o, h], [0, h]]) }
    case 'trapezoid': { const o = (adj ?? 0.2) * w; return poly([[o, 0], [w - o, 0], [w, h], [0, h]]) }
    case 'pentagon': return ngon(w, h, 5)
    case 'hexagon': { const o = (adj ?? 0.25) * w; return poly([[o, 0], [w - o, 0], [w, h / 2], [w - o, h], [o, h], [0, h / 2]]) }
    case 'octagon': { const o = (adj ?? 0.29) * m; return poly([[o, 0], [w - o, 0], [w, o], [w, h - o], [w - o, h], [o, h], [0, h - o], [0, o]]) }
    case 'star5': return star(w, h, 5, adj ?? 0.42)
    case 'star6': return star(w, h, 6, adj ?? 0.55)
    case 'arrowRight': { const t = (adj ?? 0.5) * h, y0 = (h - t) / 2, hl = Math.min(w * 0.6, h * 0.55 + 0.0); return poly([[0, y0], [w - hl, y0], [w - hl, 0], [w, h / 2], [w - hl, h], [w - hl, h - y0], [0, h - y0]]) }
    case 'arrowLeft': { const t = (adj ?? 0.5) * h, y0 = (h - t) / 2, hl = Math.min(w * 0.6, h * 0.55); return poly([[w, y0], [hl, y0], [hl, 0], [0, h / 2], [hl, h], [hl, h - y0], [w, h - y0]]) }
    case 'arrowUp': { const t = (adj ?? 0.5) * w, x0 = (w - t) / 2, hl = Math.min(h * 0.6, w * 0.55); return poly([[x0, h], [x0, hl], [0, hl], [w / 2, 0], [w, hl], [w - x0, hl], [w - x0, h]]) }
    case 'arrowDown': { const t = (adj ?? 0.5) * w, x0 = (w - t) / 2, hl = Math.min(h * 0.6, w * 0.55); return poly([[x0, 0], [x0, h - hl], [0, h - hl], [w / 2, h], [w, h - hl], [w - x0, h - hl], [w - x0, 0]]) }
    case 'chevron': { const o = Math.min(w * 0.4, (adj ?? 0.5) * h); return poly([[0, 0], [w - o, 0], [w, h / 2], [w - o, h], [0, h], [o, h / 2]]) }
    case 'homePlate': { const o = Math.min(w * 0.6, (adj ?? 0.5) * h); return poly([[0, 0], [w - o, 0], [w, h / 2], [w - o, h], [0, h]]) }
    case 'plus': { const t = (adj ?? 0.33), a = w * t, b = h * t; return poly([[a, 0], [w - a, 0], [w - a, b], [w, b], [w, h - b], [w - a, h - b], [w - a, h], [a, h], [a, h - b], [0, h - b], [0, b], [a, b]]) }
    case 'heart': return scaled('M50 92C8 62 0 38 10 20C20 4 42 6 50 24C58 6 80 4 90 20C100 38 92 62 50 92Z', w, h, 100, 95)
    case 'cloud': return scaled('M22 58C6 58 0 42 10 33C4 20 20 10 33 15C40 2 60 0 68 13C82 6 99 19 92 33C103 43 95 58 80 58Z', w, h, 100, 60)
    case 'lightning': return scaled('M58 0L12 56H42L30 100L88 38H56Z', w, h, 100, 100)
    case 'moon': return scaled('M64 0C26 4 4 30 8 56C12 86 44 104 78 96C46 82 36 52 46 26C50 14 56 6 64 0Z', w, h, 80, 100)
    case 'speech': {
      const r = Math.min(24, m * 0.2), bh = h * 0.8
      return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${bh - r}Q${w} ${bh} ${w - r} ${bh}H${w * 0.38}L${w * 0.2} ${h}L${w * 0.24} ${bh}H${r}Q0 ${bh} 0 ${bh - r}V${r}Q0 0 ${r} 0Z`
    }
    case 'donut': {
      const t = (adj ?? 0.22) * m, rx = w / 2, ry = h / 2, ix = rx - t, iy = ry - t
      return `M0 ${ry}A${rx} ${ry} 0 1 0 ${w} ${ry}A${rx} ${ry} 0 1 0 0 ${ry}ZM${t} ${ry}A${ix} ${iy} 0 1 1 ${w - t} ${ry}A${ix} ${iy} 0 1 1 ${t} ${ry}Z`
    }
    case 'rect':
    default: return `M0 0H${w}V${h}H0Z`
  }
}

// ------------------------------------------------------------ connectors --
/** anchor sites of an element in slide-space: 0 top, 1 right, 2 bottom, 3 left (rotation aware) */
export function sitePoint(el, site, ox = 0, oy = 0) {
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2
  const pts = [[cx, el.y], [el.x + el.w, cy], [cx, el.y + el.h], [el.x, cy]]
  let [px, py] = pts[site] || pts[0]
  if (el.rot) {
    const a = (el.rot * Math.PI) / 180, dx = px - cx, dy = py - cy
    px = cx + dx * Math.cos(a) - dy * Math.sin(a)
    py = cy + dx * Math.sin(a) + dy * Math.cos(a)
  }
  return { x: px + ox, y: py + oy }
}

/** polyline / path for a connector in slide space; returns {d, pts:[...], mid} */
export function connectorPath(c) {
  const a = c.p1, b = c.p2
  if (c.kind === 'elbow') {
    const horizFirst = !c.from || c.from.site === 1 || c.from.site === 3 || c.from.site === undefined
    let pts
    if (horizFirst) { const mx = (a.x + b.x) / 2; pts = [a, { x: mx, y: a.y }, { x: mx, y: b.y }, b] }
    else { const my = (a.y + b.y) / 2; pts = [a, { x: a.x, y: my }, { x: b.x, y: my }, b] }
    return { d: 'M' + pts.map((p) => `${p.x} ${p.y}`).join('L'), pts }
  }
  if (c.kind === 'curve') {
    const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y)
    const horiz = !c.from || c.from.site === 1 || c.from.site === 3 || c.from.site === undefined
    const k = Math.max(40, (horiz ? dx : dy) * 0.5)
    let c1, c2
    if (horiz) { const s1 = b.x >= a.x ? 1 : -1; c1 = { x: a.x + k * s1, y: a.y }; c2 = { x: b.x - k * s1, y: b.y } }
    else { const s1 = b.y >= a.y ? 1 : -1; c1 = { x: a.x, y: a.y + k * s1 }; c2 = { x: b.x, y: b.y - k * s1 } }
    return { d: `M${a.x} ${a.y}C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${b.x} ${b.y}`, pts: [a, c1, c2, b] }
  }
  return { d: `M${a.x} ${a.y}L${b.x} ${b.y}`, pts: [a, b] }
}
