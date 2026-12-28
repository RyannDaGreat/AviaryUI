/**
 * Effect building blocks shared by spells, enchantments, relics and springs: rays, sparks, soft puffs, pools, swirling ribbons.
 */
import { n, lighten, darken, path, strokePath, circle, ellipse, poly, ribbon, lin, glow, radBox } from './kit.js'

const TAU = Math.PI * 2

/**
 * Near-pure function (consumes ctx RNG). Alternating long and short triangular rays around a centre.
 *
 * @param {number} count - number of rays
 * @param {number} r0 - inner radius
 * @param {number} r1 - outer radius of the long rays (short ones reach 60% of it)
 * @example rays(ctx, 160, 100, 12, 10, 90, '#ffe27a', 0.8) // svg string
 */
export function rays(ctx, cx, cy, count, r0, r1, color, opacity = 0.8) {
  const spin = ctx.rng.range(0, TAU)
  let out = ''
  for (let i = 0; i < count; i++) {
    const a = spin + (i / count) * TAU
    const half = (TAU / count) * 0.28
    const r = i % 2 ? r1 * 0.6 : r1
    out += path(poly([[cx + Math.cos(a - half) * r0, cy + Math.sin(a - half) * r0], [cx + Math.cos(a) * r, cy + Math.sin(a) * r], [cx + Math.cos(a + half) * r0, cy + Math.sin(a + half) * r0]]), color, `opacity="${opacity}"`)
  }
  return out
}

/**
 * Near-pure function (consumes ctx RNG). Small dots and short streaks flying outward from a centre.
 *
 * @example sparks(ctx, 160, 100, 20, 30, 110, '#fff') // svg string
 */
export function sparks(ctx, cx, cy, count, r0, r1, color, streaks = false) {
  const { rng } = ctx
  let out = ''
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, TAU)
    const r = rng.range(r0, r1)
    const x = cx + Math.cos(a) * r
    const y = cy + Math.sin(a) * r
    if (streaks) out += strokePath(`M${n(x)},${n(y)}L${n(x + Math.cos(a) * rng.range(4, 12))},${n(y + Math.sin(a) * rng.range(4, 12))}`, color, rng.range(0.8, 1.8), `opacity="${rng.range(0.5, 1).toFixed(2)}"`)
    else out += circle(x, y, rng.range(0.8, 2.2), color, `opacity="${rng.range(0.5, 1).toFixed(2)}"`)
  }
  return out
}

/**
 * Near-pure function (consumes ctx RNG). Cluster of soft round puffs (clouds, smoke, steam, spore clouds).
 *
 * @param {object} o - {count, w, h: spread, rMin, rMax, colors: array of css colours, opacity}
 * @example puffs(ctx, 160, 120, {count: 8, w: 50, h: 30, rMin: 14, rMax: 28, colors: ['#fff'], opacity: 0.8}) // svg string
 */
export function puffs(ctx, cx, cy, o) {
  const { rng } = ctx
  let out = ''
  for (let i = 0; i < o.count; i++) {
    const r = rng.range(o.rMin, o.rMax)
    out += circle(cx + rng.range(-o.w, o.w), cy + rng.range(-o.h, o.h), r, radBox(ctx, [`${rng.pick(o.colors)}@${o.opacity}`, [0.6, `${rng.pick(o.colors)}@${o.opacity * 0.6}`], `${o.colors[0]}@0`]))
  }
  return out
}

/**
 * Near-pure function. Water/lava/ice pool seen at a shallow angle: ellipse with a lit gradient, bright rim and ripple rings.
 *
 * @param {string[]} cols - [surface light, surface mid, deep]
 * @example pool(ctx, 160, 196, 80, 15, ['#bff', '#3ac', '#146'], '#fff') // svg string
 */
export function pool(ctx, cx, cy, rx, ry, cols, rim) {
  let out = ellipse(cx, cy + ry * 0.35, rx * 1.06, ry * 1.1, darken(cols[2], 0.4), 'opacity=".6"')
  out += ellipse(cx, cy, rx, ry, lin(ctx, [cols[0], cols[1], cols[2]], 0, 0, 0, 1))
  out += ellipse(cx, cy - ry * 0.25, rx * 0.8, ry * 0.45, lighten(cols[0], 0.5), 'opacity=".22"')
  out += ellipse(cx, cy, rx, ry, 'none', `stroke="${rim}" stroke-width="1.6" opacity=".75"`)
  for (let i = 1; i <= 2; i++) out += ellipse(cx, cy + ry * 0.05, rx * (0.3 + i * 0.22), ry * (0.3 + i * 0.22), 'none', `stroke="${lighten(cols[0], 0.6)}" stroke-width="0.9" opacity="${0.6 - i * 0.2}"`)
  return out
}

/**
 * Near-pure function (consumes ctx RNG). Spiral of tapering ribbons around a centre: wind, water or energy swirl.
 *
 * @param {object} o - {arms, turns, r0, r1, squash: y/x ratio, width, colors: array, opacity}
 * @example swirl(ctx, 160, 110, {arms: 4, turns: 1.3, r0: 8, r1: 90, squash: 0.6, width: 8, colors: ['#fff'], opacity: 0.8}) // svg string
 */
export function swirl(ctx, cx, cy, o) {
  const { rng } = ctx
  let out = ''
  const steps = 14
  const spin = rng.range(0, TAU)
  for (let a = 0; a < o.arms; a++) {
    const pts = []
    const ws = []
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const ang = spin + (a / o.arms) * TAU + t * o.turns * TAU
      const r = o.r0 + (o.r1 - o.r0) * t
      pts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * o.squash])
      ws.push(o.width * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) * (0.4 + t * 0.6))
    }
    out += path(ribbon(pts, ws), o.colors[a % o.colors.length], `opacity="${o.opacity}"`)
  }
  return out
}

/**
 * Near-pure function. Four-point glint star.
 *
 * @example glint(ctx, 100, 50, 6, '#fff') // svg string
 */
export function glint(ctx, x, y, r, color) {
  return glow(ctx, x, y, r * 2.6, color, 0.6) + path(`M${n(x)},${n(y - r * 2)}Q${n(x)},${n(y)} ${n(x + r * 2)},${n(y)}Q${n(x)},${n(y)} ${n(x)},${n(y + r * 2)}Q${n(x)},${n(y)} ${n(x - r * 2)},${n(y)}Q${n(x)},${n(y)} ${n(x)},${n(y - r * 2)}Z`, color)
}

export { TAU }
