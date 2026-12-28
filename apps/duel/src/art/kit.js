/**
 * SVG string kit shared by every art module: number formatting, colour maths, primitives, smooth curves,
 * gradients (registered in the card's <defs>) and the lit-from-the-left body style.
 * Everything here is plain strings and numbers: no DOM, so it also runs in Node.
 */

/** Design canvas. Every scene is composed in these units; the <svg> viewBox is this box. */
export const DW = 320
export const DH = 240

const DECIMALS = 10 // coordinates are rounded to 0.1 units: smaller strings, no visible change
const HEX_RADIX = 16
const BYTE_MAX = 255
const RIM_OFFSET = 1.6 // how far (design units) the rim-light copy of a shape is pushed toward the light
const CATMULL_DIV = 6 // Catmull-Rom to cubic Bezier control point divisor
const COLOR_CACHE_MAX = 5000

/**
 * Pure function. Rounds a number to 0.1 and prints it.
 *
 * @example n(3.14159) // '3.1'
 * @example n(-0.04) // '0'
 */
export const n = (x) => String(Math.round(x * DECIMALS) / DECIMALS)

/**
 * Pure function. Clamps a number into [lo, hi].
 *
 * @example clamp(5, 0, 3) // 3
 */
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

// ---------------------------------------------------------------------------------------------- colour

const colorCache = new Map()

/**
 * Pure function. '#rrggbb' to [r, g, b] (0-255).
 *
 * @example hexToRgb('#ff8000') // [255, 128, 0]
 */
export function hexToRgb(hex) {
  const v = parseInt(hex.slice(1), HEX_RADIX)
  return [(v >> 16) & BYTE_MAX, (v >> 8) & BYTE_MAX, v & BYTE_MAX]
}

/**
 * Near-pure function (memoised in a module-level cache). Linear RGB mix of two '#rrggbb' colours: t=0 gives a, t=1 gives b.
 *
 * @example mix('#000000', '#ffffff', 0.5) // '#808080'
 * @example mix('#ff0000', '#0000ff', 0.25) // '#bf0040'
 */
export function mix(a, b, t) {
  const key = a + b + t
  const hit = colorCache.get(key)
  if (hit) return hit
  const [ar, ag, ab] = hexToRgb(a)
  const [br, bg, bb] = hexToRgb(b)
  const ch = (x, y) => Math.round(x + (y - x) * t).toString(HEX_RADIX).padStart(2, '0')
  const out = '#' + ch(ar, br) + ch(ag, bg) + ch(ab, bb)
  if (colorCache.size > COLOR_CACHE_MAX) colorCache.clear()
  colorCache.set(key, out)
  return out
}

/**
 * Pure function. Mixes a colour toward white.
 *
 * @example lighten('#000000', 0.5) // '#808080'
 */
export const lighten = (c, t) => mix(c, '#ffffff', t)

/**
 * Pure function. Mixes a colour toward black.
 *
 * @example darken('#ffffff', 0.5) // '#808080'
 */
export const darken = (c, t) => mix(c, '#000000', t)

// ---------------------------------------------------------------------------------------------- primitives

/**
 * Pure function. Prefixes a space when there are extra attributes, so they can be appended to a tag.
 *
 * @example at('opacity=".5"') // ' opacity=".5"'
 * @example at('') // ''
 */
const at = (extra) => (extra ? ' ' + extra : '')

/**
 * Pure function. <path> element.
 *
 * @example path('M0,0L10,10', '#fff') // '<path d="M0,0L10,10" fill="#fff"/>'
 */
export const path = (d, fill, extra) => `<path d="${d}" fill="${fill}"${at(extra)}/>`

/**
 * Pure function. Stroked, unfilled <path> with round caps and joins.
 *
 * @example strokePath('M0,0L5,5', '#fff', 2) // '<path d="M0,0L5,5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
 */
export const strokePath = (d, color, w, extra) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"${at(extra)}/>`

/**
 * Pure function. <circle> element.
 *
 * @example circle(5, 5, 2, '#fff') // '<circle cx="5" cy="5" r="2" fill="#fff"/>'
 */
export const circle = (x, y, r, fill, extra) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${at(extra)}/>`

/**
 * Pure function. <ellipse> element.
 *
 * @example ellipse(5, 5, 4, 2, '#fff') // '<ellipse cx="5" cy="5" rx="4" ry="2" fill="#fff"/>'
 */
export const ellipse = (x, y, rx, ry, fill, extra) =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}"${at(extra)}/>`

/**
 * Pure function. <rect> element.
 *
 * @example rect(0, 0, 4, 2, '#fff') // '<rect x="0" y="0" width="4" height="2" fill="#fff"/>'
 */
export const rect = (x, y, w, h, fill, extra) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${at(extra)}/>`

/**
 * Pure function. <g> wrapper; `attrs` is raw attribute text such as 'opacity=".5"'.
 *
 * @example group('<path/>', 'opacity=".5"') // '<g opacity=".5"><path/></g>'
 */
export const group = (inner, attrs) => `<g${at(attrs)}>${inner}</g>`

/**
 * Pure function. Transform attribute text: translate, then rotate (degrees), then scale.
 *
 * @example xf(10, 20, 0, 2) // 'transform="translate(10 20) scale(2)"'
 * @example xf(0, 0, 45, 1, -1) // 'transform="rotate(45) scale(1 -1)"'
 */
export function xf(x, y, deg = 0, sx = 1, sy = sx) {
  const parts = []
  if (x || y) parts.push(`translate(${n(x)} ${n(y)})`)
  if (deg) parts.push(`rotate(${n(deg)})`)
  if (sx !== 1 || sy !== 1) parts.push(sx === sy ? `scale(${n(sx)})` : `scale(${n(sx)} ${n(sy)})`)
  return `transform="${parts.join(' ')}"`
}

// ---------------------------------------------------------------------------------------------- geometry

/**
 * Pure function. Polyline/polygon path through points.
 *
 * @example poly([[0, 0], [10, 0], [5, 8]], true) // 'M0,0L10,0L5,8Z'
 */
export function poly(pts, closed = true) {
  let d = ''
  for (let i = 0; i < pts.length; i++) d += (i ? 'L' : 'M') + n(pts[i][0]) + ',' + n(pts[i][1])
  return closed ? d + 'Z' : d
}

/**
 * Pure function. Smooth (Catmull-Rom as cubic Bezier) path through points.
 *
 * @param {number[][]} pts - [[x, y], ...]
 * @param {boolean} closed
 * @returns {string} path data
 *
 * @example smooth([[0, 0], [10, 10], [20, 0]], false) // 'M0,0C...' passing through all three points
 */
export function smooth(pts, closed = false) {
  const len = pts.length
  const get = (i) => (closed ? pts[(i + len) % len] : pts[clamp(i, 0, len - 1)])
  let d = 'M' + n(pts[0][0]) + ',' + n(pts[0][1])
  const segs = closed ? len : len - 1
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1)
    const p1 = get(i)
    const p2 = get(i + 1)
    const p3 = get(i + 2)
    d +=
      'C' + n(p1[0] + (p2[0] - p0[0]) / CATMULL_DIV) + ',' + n(p1[1] + (p2[1] - p0[1]) / CATMULL_DIV) +
      ' ' + n(p2[0] - (p3[0] - p1[0]) / CATMULL_DIV) + ',' + n(p2[1] - (p3[1] - p1[1]) / CATMULL_DIV) +
      ' ' + n(p2[0]) + ',' + n(p2[1])
  }
  return closed ? d + 'Z' : d
}

/**
 * Pure function. Closed, smooth ribbon around a centre line with a width per point (tapers to a point at width 0).
 *
 * @param {number[][]} pts - centre line [[x, y], ...]
 * @param {number[]} widths - full width at each point
 * @returns {string} path data
 *
 * @example ribbon([[0, 0], [0, 10], [0, 20]], [0, 6, 0]) // a leaf-shaped path 6 wide, 20 tall
 */
export function ribbon(pts, widths) {
  const left = []
  const right = []
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy) || 1
    const nx = (-dy / len) * (widths[i] / 2)
    const ny = (dx / len) * (widths[i] / 2)
    left.push([pts[i][0] + nx, pts[i][1] + ny])
    right.push([pts[i][0] - nx, pts[i][1] - ny])
  }
  return smooth(left.concat(right.reverse()), true)
}

/**
 * Pure function. Samples a cubic Bezier at `count` points (inclusive of both ends).
 *
 * @example bezierPoints([0, 0], [0, 10], [10, 10], [10, 0], 3) // [[0, 0], [5, 7.5]*, [10, 0]] roughly
 */
export function bezierPoints(p0, p1, p2, p3, count) {
  const out = []
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1)
    const u = 1 - t
    const a = u * u * u
    const b = 3 * u * u * t
    const c = 3 * u * t * t
    const d = t * t * t
    out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]])
  }
  return out
}

// ---------------------------------------------------------------------------------------------- context + gradients

/**
 * Near-pure function (allocates the mutable per-card drawing context). Context shared by every drawing function.
 *
 * @param {object} p - faction art colours {dark, mid, light, accent}
 * @param {object} rng - from makeRng
 * @param {string} prefix - unique id prefix for this card's gradients and clip paths
 * @returns {{p:object, rng:object, prefix:string, defs:string[], sf:number, serial:number, cache:Map}}
 *   sf is the subject facing: 1 faces right, -1 faces left (rim light and gradients follow it)
 *
 * @example makeCtx(FACTIONS.F.colors, makeRng(1), 'a1').defs // []
 */
export function makeCtx(p, rng, prefix) {
  return { p, rng, prefix, defs: [], sf: 1, serial: 0, cache: new Map() }
}

/**
 * Command. Reserves a fresh id for this card (appends nothing, bumps ctx.serial).
 *
 * @example newId({prefix: 'a1', serial: 0}) // 'a10'
 */
export function newId(ctx) {
  return ctx.prefix + (ctx.serial++).toString(36)
}

/**
 * Pure function. Splits a stop spec 'color@opacity' into [color, opacity] (opacity 1 when absent).
 *
 * @example parseStop('#fff@0.5') // ['#fff', 0.5]
 * @example parseStop('#fff') // ['#fff', 1]
 */
const parseStop = (s) => {
  const [color, op] = s.split('@')
  return [color, op === undefined ? 1 : +op]
}

/**
 * Pure function. <stop> elements. Each stop is 'color', 'color@opacity' or [offset, 'color@opacity']; plain ones are spread evenly.
 *
 * @example stopsMarkup(['#fff', '#000@0.5']) // '<stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000" stop-opacity="0.5"/>'
 */
export function stopsMarkup(stops) {
  return stops
    .map((s, i) => {
      const [offset, spec] = Array.isArray(s) ? s : [stops.length === 1 ? 0 : i / (stops.length - 1), s]
      const [color, op] = parseStop(spec)
      return `<stop offset="${n(offset * 100) / 100}" stop-color="${color}"${op === 1 ? '' : ` stop-opacity="${op}"`}/>`
    })
    .join('')
}

/**
 * Command. Registers a linear gradient in ctx.defs (reuses an identical one) and returns its `url(#id)`.
 * Coordinates are fractions of the painted shape's bounding box unless `userSpace` is true.
 *
 * @example lin(ctx, ['#fff', '#000'], 0, 0, 0, 1) // 'url(#a10)' (top to bottom)
 */
export function lin(ctx, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1, userSpace = false) {
  const body = stopsMarkup(stops)
  const attrs = `x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"${userSpace ? ' gradientUnits="userSpaceOnUse"' : ''}`
  const key = 'l' + attrs + body
  let id = ctx.cache.get(key)
  if (!id) {
    id = newId(ctx)
    ctx.cache.set(key, id)
    ctx.defs.push(`<linearGradient id="${id}" ${attrs}>${body}</linearGradient>`)
  }
  return `url(#${id})`
}

/**
 * Command. Registers a radial gradient in user space (centre cx,cy, radius r) and returns its `url(#id)`.
 *
 * @example rad(ctx, ['#fff', '#fff@0'], 10, 10, 5) // 'url(#a11)'
 */
export function rad(ctx, stops, cx, cy, r) {
  const body = stopsMarkup(stops)
  const attrs = `cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" gradientUnits="userSpaceOnUse"`
  const key = 'r' + attrs + body
  let id = ctx.cache.get(key)
  if (!id) {
    id = newId(ctx)
    ctx.cache.set(key, id)
    ctx.defs.push(`<radialGradient id="${id}" ${attrs}>${body}</radialGradient>`)
  }
  return `url(#${id})`
}

/**
 * Command (registers a gradient, reused for every glow of the same colour and strength). Radial gradient in bounding-box units:
 * centre colour fading to the edge. Cheap for many particles because one gradient serves them all.
 *
 * @example radBox(ctx, ['#fff', '#fff@0']) // 'url(#a14)'
 */
export function radBox(ctx, stops) {
  const body = stopsMarkup(stops)
  const key = 'b' + body
  let id = ctx.cache.get(key)
  if (!id) {
    id = newId(ctx)
    ctx.cache.set(key, id)
    ctx.defs.push(`<radialGradient id="${id}">${body}</radialGradient>`)
  }
  return `url(#${id})`
}

/**
 * Command (registers a shared gradient). Soft glow: a circle fading from `color@strength` at the centre to transparent.
 *
 * @example glow(ctx, 160, 100, 60, '#ffb347', 0.8) // '<circle cx="160" cy="100" r="60" fill="url(#a12)"/>'
 */
export function glow(ctx, cx, cy, r, color, strength = 1) {
  return circle(cx, cy, r, radBox(ctx, [`${color}@${strength}`, [0.45, `${color}@${strength * 0.4}`], `${color}@0`]))
}

/**
 * Command (registers a clip path). Clips `inner` markup to the shape `d`.
 *
 * @example clipTo(ctx, 'M0,0h10v10z', '<rect/>') // '<clipPath id=...>...</clipPath>' goes to defs; returns '<g clip-path="url(#...)"><rect/></g>'
 */
export function clipTo(ctx, d, inner) {
  const id = newId(ctx)
  ctx.defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`)
  return group(inner, `clip-path="url(#${id})"`)
}

// ---------------------------------------------------------------------------------------------- lit bodies

/**
 * Command (registers a gradient). Gradient for a lit body: light at the top toward the light side, dark at the bottom away from it.
 * `cols` is [light, mid, dark]. Follows ctx.sf so a mirrored subject is still lit from the same world side.
 *
 * @example litGrad(ctx, ['#fff', '#888', '#000']) // 'url(#a13)'
 */
export function litGrad(ctx, cols) {
  return lin(ctx, cols, ctx.sf > 0 ? 0.05 : 0.95, 0, ctx.sf > 0 ? 0.95 : 0.05, 1)
}

/**
 * Command (registers a gradient). Draws a body shape with a rim-light edge on the lit side and a lit gradient fill.
 *
 * @param {object} ctx
 * @param {string} d - closed path data
 * @param {string[]} cols - [light, mid, dark]
 * @param {string} rimColor - colour of the lit edge; pass '' for none
 * @returns {string} svg markup
 *
 * @example body(ctx, 'M0,0L10,0L5,8Z', ['#fff', '#888', '#222'], '#9ff') // two <path> elements: rim copy then body
 */
export function body(ctx, d, cols, rimColor = ctx.p.light) {
  const rim = rimColor ? path(d, rimColor, `${xf(-RIM_OFFSET * ctx.sf, -RIM_OFFSET)} opacity=".9"`) : ''
  return rim + path(d, litGrad(ctx, cols))
}

const LIGHT_DIR = [-0.6, -0.8] // unit vector pointing toward the light (upper left, y down)
const FACET_CONTRAST = 0.6 // how strongly a facet's angle to the light changes its shade
const GEM_EDGE_DARKEN = 0.4 // outline colour of a gem: its darkest tone, darkened by this much

/**
 * Near-pure function (reads ctx.sf for mirroring, advances nothing). Faceted gem: a convex polygon split into triangles around its centre,
 * each shaded by how much its edge faces the light. Gives stone, ice and crystal their hard-edged look.
 *
 * @param {number[][]} pts - polygon corners [[x, y], ...]
 * @param {string[]} cols - [light, mid, dark]
 * @param {number} bias - 0..1 shifts the whole shading brighter (default 0.5 neutral)
 * @returns {string} svg markup
 *
 * @example gem(ctx, [[0, 0], [20, 0], [20, 30], [0, 30]], ['#fff', '#888', '#222']) // 4 triangles, left/top lit
 */
export function gem(ctx, pts, cols, bias = 0.5, rimColor = ctx.p.light) {
  let cx = 0
  let cy = 0
  let area = 0
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[(i + 1) % pts.length]
    cx += x0
    cy += y0
    area += x0 * y1 - x1 * y0
  }
  cx = cx / pts.length + (pts[0][0] - cx / pts.length) * 0.15
  cy = cy / pts.length + (pts[0][1] - cy / pts.length) * 0.15
  const orient = area >= 0 ? 1 : -1
  let out = rimColor ? path(poly(pts), rimColor, `${xf(-RIM_OFFSET * ctx.sf, -RIM_OFFSET)} opacity=".85"`) : ''
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const ex = b[0] - a[0]
    const ey = b[1] - a[1]
    const len = Math.hypot(ex, ey) || 1
    const nx = (ey / len) * orient
    const ny = (-ex / len) * orient
    const lit = clamp(bias + FACET_CONTRAST * (nx * LIGHT_DIR[0] * ctx.sf + ny * LIGHT_DIR[1]), 0, 1)
    const color = lit < 0.5 ? mix(cols[2], cols[1], lit * 2) : mix(cols[1], cols[0], (lit - 0.5) * 2)
    out += path(`M${n(a[0])},${n(a[1])}L${n(b[0])},${n(b[1])}L${n(cx)},${n(cy)}Z`, color, `stroke="${color}" stroke-width="0.4" stroke-linejoin="round"`)
  }
  return out + path(poly(pts), 'none', `stroke="${darken(cols[2], GEM_EDGE_DARKEN)}" stroke-width="1" stroke-linejoin="round" opacity=".7"`)
}

const SHADOW_FLATTEN = 0.16 // shadow ellipse height as a fraction of its width: a flat disc seen at a low angle
const SHADOW_TINT = 0.45 // shadow colour: the faction's darkest swatch darkened by this much

/**
 * Command (registers a shared gradient). Soft ground shadow under a subject: a flat ellipse fading to nothing at its edge, tinted dark in the faction colour.
 *
 * @param {number} rx - half width
 * @param {number} opacity - strength at the centre
 * @example groundShadow(ctx, 160, 198, 50, 0.5) // '<ellipse .../>'
 */
export function groundShadow(ctx, cx, cy, rx, opacity = 0.5) {
  const color = darken(ctx.p.dark, SHADOW_TINT)
  return ellipse(cx, cy, rx, rx * SHADOW_FLATTEN, radBox(ctx, [`${color}@${opacity}`, [0.6, `${color}@${opacity * 0.6}`], `${color}@0`]))
}
