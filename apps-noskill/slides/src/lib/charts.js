// Pure chart layout: chart element + theme -> list of SVG primitives
import { color } from './resolve.js'

export function niceScale(min, max, count = 5) {
  if (max === min) { max = min + 1 }
  const span = max - min
  const raw = span / count
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / pow
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * pow
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks = []
  for (let v = lo; v <= hi + step * 0.001; v += step) ticks.push(+v.toFixed(10))
  return { lo, hi, step, ticks }
}

export const fmt = (v) => {
  if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'
  if (Math.abs(v) >= 1e4) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k'
  const r = Math.round(v * 100) / 100
  return Math.abs(r) >= 1000 ? r.toLocaleString('en-US') : r.toString()
}

export function seriesColor(el, i) { return el.series[i]?.color || `accent${(i % 6) + 1}` }
export function sliceColor(el, i) { return el.colors?.[i] || `accent${(i % 6) + 1}` }

function smoothPath(pts) {
  if (pts.length < 2) return ''
  let d = `M${pts[0].x} ${pts[0].y}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6
    d += `C${c1x} ${c1y} ${c2x} ${c2y} ${p2.x} ${p2.y}`
  }
  return d
}

export function layoutChart(el, theme, prog = 1) {
  const W = el.w, H = el.h, fs = el.size || 16
  const tx = color('tx1', theme), tx2 = color('tx2', theme)
  const prims = []
  const cats = el.cats || [], series = (el.series || []).filter((s) => s)
  const isPie = el.ctype === 'pie' || el.ctype === 'donut'
  let top = 8, bottom = 8, left = 8, right = 8
  if (el.title) { prims.push({ k: 'text', x: W / 2, y: fs * 1.5, t: el.title, size: fs * 1.25, fill: tx, anchor: 'middle', bold: true }); top = fs * 2.6 }
  const showLegend = el.legend && (isPie || series.length > 1 || el.legendAlways)
  if (showLegend) {
    // legend along the bottom
    const items = isPie ? cats.map((c, i) => ({ t: c, c: sliceColor(el, i) })) : series.map((s, i) => ({ t: s.name, c: seriesColor(el, i) }))
    const wEst = items.map((it) => it.t.length * fs * 0.56 + fs * 2.2)
    const total = wEst.reduce((a, b) => a + b, 0)
    let x = Math.max(8, (W - total) / 2), y = H - fs * 0.9
    items.forEach((it, i) => {
      prims.push({ k: 'rect', x, y: y - fs * 0.72, w: fs * 0.8, h: fs * 0.8, fill: color(it.c, theme), rx: 2 })
      prims.push({ k: 'text', x: x + fs * 1.1, y, t: it.t, size: fs * 0.9, fill: tx2, anchor: 'start' })
      x += wEst[i]
    })
    bottom = fs * 2.2
  }

  if (isPie) {
    const vals = (series[0]?.vals || []).map((v) => Math.max(0, +v || 0))
    const sum = vals.reduce((a, b) => a + b, 0) || 1
    const cx = W / 2, cy = top + (H - top - bottom) / 2
    const R = Math.max(10, Math.min((W - 16) / 2, (H - top - bottom) / 2) - (el.labels ? fs * 1.6 : 4))
    const r0 = el.ctype === 'donut' ? R * 0.58 : 0
    let a = -Math.PI / 2
    const total = Math.PI * 2 * prog
    vals.forEach((v, i) => {
      const da = (v / sum) * total
      if (da <= 0) return
      const a2 = a + da
      const big = da > Math.PI ? 1 : 0
      const p = (r, ang) => [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]
      const [x1, y1] = p(R, a), [x2, y2] = p(R, a2)
      let d
      if (r0) { const [x3, y3] = p(r0, a2), [x4, y4] = p(r0, a); d = `M${x1} ${y1}A${R} ${R} 0 ${big} 1 ${x2} ${y2}L${x3} ${y3}A${r0} ${r0} 0 ${big} 0 ${x4} ${y4}Z` }
      else d = `M${cx} ${cy}L${x1} ${y1}A${R} ${R} 0 ${big} 1 ${x2} ${y2}Z`
      prims.push({ k: 'path', d, fill: color(sliceColor(el, i), theme), stroke: color('bg1', theme), sw: 2 })
      if (el.labels && prog >= 1) {
        const mid = (a + a2) / 2
        const inside = r0 ? (R + r0) / 2 : R * 0.65
        const pct = Math.round((v / sum) * 100)
        if (el.labelsOutside) {
          const [lx, ly] = p(R + fs * 0.9, mid)
          prims.push({ k: 'text', x: lx, y: ly + fs * 0.3, t: `${pct}%`, size: fs * 0.95, fill: tx, anchor: Math.cos(mid) > 0.2 ? 'start' : Math.cos(mid) < -0.2 ? 'end' : 'middle' })
        } else if (pct >= 4) {
          const [lx, ly] = p(inside, mid)
          prims.push({ k: 'text', x: lx, y: ly + fs * 0.32, t: `${pct}%`, size: fs * 0.95, fill: '#ffffff', anchor: 'middle', bold: true })
        }
      }
      a = a2
    })
    return prims
  }

  // cartesian ------------------------------------------------------------
  const horizontal = el.ctype === 'bar'
  const n = cats.length
  const stacked = !!el.stacked && (el.ctype === 'column' || el.ctype === 'bar' || el.ctype === 'area')
  let min = 0, max = -Infinity
  if (stacked) {
    for (let i = 0; i < n; i++) { const s = series.reduce((a, se) => a + (+se.vals[i] || 0), 0); max = Math.max(max, s) }
  } else for (const s of series) for (const v of s.vals) max = Math.max(max, +v || 0)
  if (el.ctype === 'line' || el.ctype === 'area') {
    for (const s of series) for (const v of s.vals) min = Math.min(min, +v || 0)
    if (el.yMin !== undefined) min = el.yMin
  } else for (const s of series) for (const v of s.vals) min = Math.min(min, +v || 0)
  if (el.yMin !== undefined) min = el.yMin
  if (!isFinite(max)) max = 1
  const sc = niceScale(min, el.yMax !== undefined ? el.yMax : max, 5)
  const labW = Math.max(...sc.ticks.map((t) => fmt(t).length), 2) * fs * 0.6 + 10
  const catW = horizontal ? Math.max(...cats.map((c) => c.length), 2) * fs * 0.55 + 10 : 0
  const px0 = left + (horizontal ? catW : labW) + (el.yTitle ? fs * 1.2 : 0)
  const px1 = W - right - 8
  const py0 = top + 6
  const py1 = H - bottom - (horizontal ? fs * 1.6 : fs * 1.9) - (el.xTitle ? fs * 1.2 : 0)
  const pw = px1 - px0, ph = py1 - py0
  const vx = (v) => px0 + ((v - sc.lo) / (sc.hi - sc.lo)) * pw
  const vy = (v) => py1 - ((v - sc.lo) / (sc.hi - sc.lo)) * ph

  // grid + value axis labels
  for (const t of sc.ticks) {
    if (horizontal) {
      const x = vx(t)
      if (el.grid) prims.push({ k: 'line', x1: x, y1: py0, x2: x, y2: py1, stroke: tx2, op: 0.22, sw: 1 })
      prims.push({ k: 'text', x, y: py1 + fs * 1.3, t: fmt(t), size: fs * 0.85, fill: tx2, anchor: 'middle' })
    } else {
      const y = vy(t)
      if (el.grid) prims.push({ k: 'line', x1: px0, y1: y, x2: px1, y2: y, stroke: tx2, op: t === 0 ? 0.5 : 0.22, sw: 1 })
      prims.push({ k: 'text', x: px0 - 8, y: y + fs * 0.3, t: fmt(t), size: fs * 0.85, fill: tx2, anchor: 'end' })
    }
  }
  prims.push(horizontal ? { k: 'line', x1: vx(Math.max(0, sc.lo)), y1: py0, x2: vx(Math.max(0, sc.lo)), y2: py1, stroke: tx2, op: 0.6, sw: 1.5 } : { k: 'line', x1: px0, y1: vy(Math.max(0, sc.lo)), x2: px1, y2: vy(Math.max(0, sc.lo)), stroke: tx2, op: 0.6, sw: 1.5 })
  if (el.yTitle) prims.push({ k: 'text', x: fs * 0.9, y: py0 + ph / 2, t: el.yTitle, size: fs * 0.9, fill: tx2, anchor: 'middle', rot: -90 })
  if (el.xTitle) prims.push({ k: 'text', x: px0 + pw / 2, y: H - bottom - 4, t: el.xTitle, size: fs * 0.9, fill: tx2, anchor: 'middle' })

  const ns = series.length
  if (el.ctype === 'column' || el.ctype === 'bar') {
    const band = (horizontal ? ph : pw) / Math.max(1, n)
    const gap = band * 0.22
    const barW = stacked ? band - gap * 2 : (band - gap * 2) / Math.max(1, ns)
    for (let i = 0; i < n; i++) {
      const c0 = (horizontal ? py0 : px0) + band * i
      // category label
      if (horizontal) prims.push({ k: 'text', x: px0 - 8, y: c0 + band / 2 + fs * 0.3, t: cats[i] ?? '', size: fs * 0.9, fill: tx, anchor: 'end' })
      else prims.push({ k: 'text', x: c0 + band / 2, y: py1 + fs * 1.4, t: cats[i] ?? '', size: fs * 0.9, fill: tx, anchor: 'middle' })
      let acc = 0
      series.forEach((s, j) => {
        const v = (+s.vals[i] || 0) * prog
        const col = color(seriesColor(el, j), theme)
        let rect
        if (stacked) {
          const a = vx0(acc), b = vx0(acc + v)
          acc += v
          rect = horizontal ? { x: Math.min(a, b), y: c0 + gap, w: Math.abs(b - a), h: barW } : { x: c0 + gap, y: Math.min(vy(acc), vy(acc - v)), w: barW, h: Math.abs(vy(acc) - vy(acc - v)) }
        } else {
          const z = horizontal ? vx(Math.max(0, sc.lo)) : vy(Math.max(0, sc.lo))
          if (horizontal) { const e = vx(v); rect = { x: Math.min(z, e), y: c0 + gap + barW * j, w: Math.abs(e - z), h: barW - 2 } }
          else { const e = vy(v); rect = { x: c0 + gap + barW * j, y: Math.min(z, e), w: barW - 2, h: Math.abs(e - z) } }
        }
        prims.push({ k: 'rect', ...rect, fill: col, rx: Math.min(4, barW / 4) })
        if (el.labels && prog >= 1) {
          const lab = fmt(+s.vals[i] || 0)
          if (stacked) prims.push({ k: 'text', x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 + fs * 0.3, t: lab, size: fs * 0.8, fill: '#ffffff', anchor: 'middle', bold: true })
          else if (horizontal) prims.push({ k: 'text', x: rect.x + rect.w + 6, y: rect.y + rect.h / 2 + fs * 0.3, t: lab, size: fs * 0.85, fill: tx, anchor: 'start' })
          else prims.push({ k: 'text', x: rect.x + rect.w / 2, y: rect.y - 6, t: lab, size: fs * 0.85, fill: tx, anchor: 'middle' })
        }
      })
    }
  } else {
    // line / area
    const centered = el.ctype === 'line' // line points sit mid-band (like column charts); areas run edge to edge
    const step = centered ? pw / n : n > 1 ? pw / (n - 1) : pw
    const xAt = (i) => px0 + (centered ? step * (i + 0.5) : n > 1 ? step * i : pw / 2)
    for (let i = 0; i < n; i++) prims.push({ k: 'text', x: xAt(i), y: py1 + fs * 1.4, t: cats[i] ?? '', size: fs * 0.9, fill: tx, anchor: 'middle' })
    const stack = new Array(n).fill(0)
    const drawn = []
    series.forEach((s, j) => {
      const col = color(seriesColor(el, j), theme)
      const base = stack.slice()
      const pts = s.vals.slice(0, n).map((v, i) => {
        const val = (+v || 0)
        const top = stacked ? stack[i] + val : val
        if (stacked) stack[i] = top
        return { x: xAt(i), y: vy(sc.lo + (top - sc.lo) * prog) }
      })
      drawn.push({ j, pts, col, base, s })
    })
    for (const dline of (el.ctype === 'area' ? [...drawn].reverse() : drawn)) {
      const { pts, col, base, s, j } = dline
      const d = el.smooth ? smoothPath(pts) : 'M' + pts.map((p) => `${p.x} ${p.y}`).join('L')
      if (el.ctype === 'area') {
        const low = stacked ? base.map((v, i) => ({ x: xAt(i), y: vy(v) })) : pts.map((p) => ({ x: p.x, y: vy(Math.max(0, sc.lo)) }))
        const back = [...low].reverse().map((p) => `L${p.x} ${p.y}`).join('')
        prims.push({ k: 'path', d: d + back + 'Z', fill: col, op: 0.55, stroke: 'none', sw: 0 })
      }
      prims.push({ k: 'path', d, fill: 'none', stroke: col, sw: 3.5, cap: 'round' })
      if (el.ctype === 'line') pts.forEach((p, i) => {
        prims.push({ k: 'circle', x: p.x, y: p.y, r: 5, fill: color('bg1', theme), stroke: col, sw: 3 })
        if (el.labels && prog >= 1) prims.push({ k: 'text', x: p.x, y: p.y - 12, t: fmt(+s.vals[i] || 0), size: fs * 0.85, fill: tx, anchor: 'middle' })
      })
    }
  }
  return prims

  function vx0(v) { return vx(v) }
}
