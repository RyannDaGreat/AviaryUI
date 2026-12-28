/**
 * Spell and enchantment art: one effect picture per faction style (ice spear, wave, drain beams, fire burst, spore cloud ...),
 * chosen from the card name's wording, else by hash of the card id; enchantments get a glowing rune ring.
 */
import {
  n, mix, lighten, darken, path, strokePath, circle, ellipse, poly, ribbon, bezierPoints,
  lin, rad, glow, gem, group, xf,
} from './kit.js'
import { rays, sparks, puffs, pool, swirl, glint, TAU } from './fx.js'
import { symbolGlyph } from './symbols.js'

const CX = 160
const CY = 108
const GROUND = 196
const ICE = ['#ffffff', '#9fe6ff', '#2a7ab8']
const STAR_RADIUS = 0.62 // rune-ring star size as a fraction of the ring radius

/**
 * Pure function. Places art (local units) at a point with a rotation.
 *
 * @example at(10, 20, 30, '<path/>') // '<g transform="translate(10 20) rotate(30)"><path/></g>'
 */
const at = (x, y, deg, inner) => group(inner, xf(x, y, deg))

/**
 * Near-pure function. Six-armed snowflake glyph.
 *
 * @example snowflake(ctx, 50, 50, 14, '#fff') // svg string
 */
function snowflake(ctx, x, y, r, color) {
  let d = ''
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    const ex = x + Math.cos(a) * r
    const ey = y + Math.sin(a) * r
    d += `M${n(x)},${n(y)}L${n(ex)},${n(ey)}`
    for (const k of [0.5, 0.78]) {
      const bx = x + Math.cos(a) * r * k
      const by = y + Math.sin(a) * r * k
      d += `M${n(bx)},${n(by)}L${n(bx + Math.cos(a + 0.7) * r * 0.28)},${n(by + Math.sin(a + 0.7) * r * 0.28)}M${n(bx)},${n(by)}L${n(bx + Math.cos(a - 0.7) * r * 0.28)},${n(by + Math.sin(a - 0.7) * r * 0.28)}`
    }
  }
  return strokePath(d, color, Math.max(0.9, r * 0.1))
}

// ---------------------------------------------------------------------------------------------- Frost

/**
 * Near-pure function. Giant ice spear streaking down at an angle, with a frost trail and a burst of shards at the tip.
 *
 * @example effects.iceSpear(ctx) // svg string
 */
function iceSpear(ctx) {
  const { p, rng } = ctx
  let out = glow(ctx, CX, CY, 130, p.accent, 0.5)
  let inner = ''
  for (let i = 0; i < 9; i++) inner += strokePath(`M${n(-100 - rng.range(10, 70))},${n(rng.range(-26, 26))}H-70`, i % 2 ? '#ffffff' : p.accent, rng.range(1, 2.6), `opacity="${rng.range(0.3, 0.7).toFixed(2)}"`)
  inner += gem(ctx, [[-100, 0], [-70, -14], [72, -14], [122, 0], [72, 14], [-70, 14]], ICE, 0.55)
  inner += strokePath('M-90,0H110', '#ffffff', 2, 'opacity=".7"')
  for (const x of [-48, -6, 36]) inner += gem(ctx, [[x - 12, -13], [x + 4, -34], [x + 12, -13]], ICE, 0.55) + gem(ctx, [[x - 12, 13], [x + 4, 34], [x + 12, 13]], ICE, 0.35)
  inner += glow(ctx, 122, 0, 26, '#ffffff', 0.9)
  out += at(CX - 6, CY - 14, 24, inner)
  const tip = [CX - 6 + Math.cos(0.42) * 122, CY - 14 + Math.sin(0.42) * 122]
  out += rays(ctx, tip[0], tip[1], 14, 6, 44, '#e8fbff', 0.8) + sparks(ctx, tip[0], tip[1], 14, 14, 56, '#ffffff', true)
  for (let i = 0; i < 6; i++) out += snowflake(ctx, rng.range(20, 300), rng.range(20, 190), rng.range(5, 10), '#ffffff')
  return out
}

/**
 * Near-pure function. Blizzard: a spiral of wind ribbons around a bright eye, big snowflakes and drifting snow.
 *
 * @example effects.blizzard(ctx) // svg string
 */
function blizzard(ctx) {
  const { p, rng } = ctx
  let out = glow(ctx, CX, CY, 120, p.accent, 0.4)
  out += swirl(ctx, CX, CY, { arms: 5, turns: 1.2, r0: 10, r1: 110, squash: 0.78, width: 20, colors: ['#ffffff', p.light, p.accent], opacity: 0.8 })
  out += swirl(ctx, CX, CY, { arms: 3, turns: 1.6, r0: 6, r1: 80, squash: 0.78, width: 9, colors: ['#ffffff'], opacity: 0.95 })
  out += glow(ctx, CX, CY, 30, '#ffffff', 1)
  for (let i = 0; i < 7; i++) out += snowflake(ctx, rng.range(30, 290), rng.range(24, 190), rng.range(6, 13), '#ffffff')
  out += ellipse(CX, GROUND + 6, 100, 12, p.light, 'opacity=".35"')
  return out
}

/**
 * Near-pure function. Fan of tall ice crystals erupting from the ground, with a light core and flying shards.
 *
 * @example effects.crystals(ctx) // svg string
 */
function crystals(ctx) {
  const { p, rng } = ctx
  let out = glow(ctx, CX, 130, 140, p.accent, 0.55)
  const order = [-3, 3, -2, 2, -1, 1, 0]
  for (const k of order) {
    const L = 140 - Math.abs(k) * 16 + rng.range(-8, 8)
    const w = 20 - Math.abs(k) * 1.4
    const inner = gem(ctx, [[-w, 0], [-w * 0.8, -L * 0.7], [0, -L], [w * 0.85, -L * 0.64], [w, 0]], ICE, 0.5)
    out += at(CX + k * 20, GROUND + 4, k * 15 + rng.range(-4, 4), inner)
  }
  out += glow(ctx, CX, GROUND - 10, 50, '#ffffff', 0.8)
  for (let i = 0; i < 9; i++) {
    const x = rng.range(40, 280)
    const y = rng.range(30, 170)
    const s = rng.range(3, 7)
    out += gem(ctx, [[x - s, y], [x, y - s * 2], [x + s, y], [x, y + s]], ICE, 0.5)
  }
  return out + sparks(ctx, CX, 110, 18, 40, 130, '#ffffff')
}

// ---------------------------------------------------------------------------------------------- Tide

/**
 * Near-pure function. Giant curling wave with foam along the crest and spray.
 *
 * @example effects.wave(ctx) // svg string
 */
function wave(ctx) {
  const { p, rng } = ctx
  const water = lin(ctx, [lighten(p.light, 0.2), p.mid, darken(p.dark, 0.1)], 0, 0, 0.3, 1)
  const d = 'M-10,222L-10,150C30,148 70,112 110,72C140,44 192,36 228,58C254,74 264,100 252,118C244,104 230,98 216,102C200,108 196,124 206,138C216,152 236,158 252,156C240,176 200,172 170,170C130,168 92,192 70,222Z'
  let out = glow(ctx, 160, 100, 140, p.accent, 0.3)
  out += path(d, darken(p.dark, 0.1), `${xf(6, 6)} opacity=".5"`)
  out += path(d, water)
  out += path('M40,222C60,190 100,170 150,170C190,172 230,176 250,158C236,166 200,160 170,160C120,158 80,180 60,222Z', p.accent, 'opacity=".25"')
  out += strokePath('M-6,152C30,150 70,114 112,76C142,48 192,40 226,62C250,76 258,98 250,114', lighten(p.light, 0.6), 2.4, 'opacity=".9"')
  for (let i = 0; i < 6; i++) out += strokePath(`M${n(40 + i * 22)},${n(170 + i * 8)}C${n(80 + i * 20)},${n(130 + i * 6)} ${n(120 + i * 16)},${n(100 + i * 10)} ${n(170 + i * 8)},${n(90 + i * 14)}`, lighten(p.light, 0.4), 1.2, 'opacity=".35"')
  for (let i = 0; i < 22; i++) {
    const t = i / 21
    const x = 110 + t * 140
    out += circle(x + rng.range(-8, 8), 72 + (1 - Math.sin(Math.min(1, t * 1.1) * Math.PI)) * 40 - 30 + rng.range(-4, 6), rng.range(2.5, 7), '#ffffff', `opacity="${rng.range(0.6, 0.95).toFixed(2)}"`)
  }
  out += sparks(ctx, 230, 80, 30, 10, 60, '#ffffff')
  out += pool(ctx, 160, GROUND + 14, 150, 14, [lighten(p.light, 0.2), p.mid, p.dark], '#ffffff')
  return out
}

/**
 * Near-pure function. Whirlpool seen from a low angle: stacked ellipse rings, spiral arms, dark eye and spray.
 *
 * @example effects.vortex(ctx) // svg string
 */
function vortex(ctx) {
  const { p, rng } = ctx
  let out = ''
  for (let i = 0; i < 9; i++) {
    const rx = 120 - i * 12
    const ry = rx * 0.3
    out += ellipse(CX, 150 - i * 4, rx, ry, i % 2 ? mix(p.mid, p.light, 0.3 + i * 0.03) : mix(p.mid, p.dark, 0.1 + i * 0.04), 'opacity=".95"')
  }
  out += ellipse(CX, 112, 22, 7, '#02101c')
  out += swirl(ctx, CX, 134, { arms: 4, turns: 1.1, r0: 14, r1: 108, squash: 0.3, width: 12, colors: ['#ffffff', p.light], opacity: 0.7 })
  out += glow(ctx, CX, 112, 40, p.accent, 0.8)
  for (let i = 0; i < 16; i++) out += circle(rng.range(60, 260), rng.range(40, 160), rng.range(1, 3.4), '#ffffff', `opacity="${rng.range(0.5, 0.95).toFixed(2)}"`)
  out += strokePath(`M${CX},112C${CX - 30},70 ${CX - 20},40 ${CX},22`, lighten(p.light, 0.6), 5, 'opacity=".5"')
  return out
}

/**
 * Near-pure function. Glass bubble ward: a big translucent sphere with highlights, small bubbles and ripples.
 *
 * @example effects.bubble(ctx) // svg string
 */
function bubble(ctx) {
  const { p, rng } = ctx
  let out = glow(ctx, CX, CY, 120, p.accent, 0.35)
  out += circle(CX, CY, 70, rad(ctx, [`${p.light}@0.05`, [0.7, `${p.accent}@0.2`], `${p.accent}@0.7`], CX - 10, CY - 10, 76))
  out += circle(CX, CY, 70, 'none', `stroke="${lighten(p.light, 0.5)}" stroke-width="2" opacity=".9"`)
  out += path('M108,84C116,54 148,38 176,40C150,46 128,62 120,88Z', '#ffffff', 'opacity=".85"')
  out += ellipse(200, 150, 22, 8, '#ffffff', 'opacity=".25"') + circle(206, 66, 4, '#ffffff', 'opacity=".8"')
  for (let i = 0; i < 9; i++) {
    const r = rng.range(2, 9)
    const x = CX + rng.range(-40, 40)
    const y = CY + rng.range(-36, 44)
    out += circle(x, y, r, 'none', `stroke="#ffffff" stroke-width="1" opacity=".7"`) + circle(x - r * 0.3, y - r * 0.3, r * 0.2, '#ffffff', 'opacity=".8"')
  }
  out += pool(ctx, CX, GROUND + 8, 100, 12, [lighten(p.light, 0.2), p.mid, p.dark], '#ffffff')
  return out
}

// ---------------------------------------------------------------------------------------------- Abyss

/**
 * Near-pure function. Drain: curved beams of energy flowing from the corners into a dark orb with a slit eye.
 *
 * @example effects.drain(ctx) // svg string
 */
function drain(ctx) {
  const { p, rng } = ctx
  const orb = [CX, 86]
  let out = glow(ctx, orb[0], orb[1], 130, p.accent, 0.5)
  const sources = [[10, 200], [60, 232], [160, 236], [260, 232], [310, 200], [20, 120], [300, 120]]
  for (const [sx, sy] of sources) {
    const pts = bezierPoints([sx, sy], [sx + (orb[0] - sx) * 0.1, sy - 80], [orb[0] + (sx - orb[0]) * 0.3, orb[1] + 60], orb, 12)
    const ws = pts.map((_, i) => 1 + (i / 11) * 9)
    out += path(ribbon(pts, ws), lin(ctx, [`${p.accent}@0`, `${p.accent}@0.9`], 0, 0, 1, 1), 'opacity=".85"')
    for (let k = 3; k < 12; k += 3) out += glow(ctx, pts[k][0], pts[k][1], 7, '#ffffff', 0.9)
  }
  out += circle(orb[0], orb[1], 34, rad(ctx, ['#000000', [0.7, darken(p.dark, 0.2)], p.mid], orb[0], orb[1], 36))
  out += circle(orb[0], orb[1], 34, 'none', `stroke="${p.light}" stroke-width="1.6" opacity=".9"`)
  out += path(`M${orb[0] - 22},${orb[1]}C${orb[0] - 8},${orb[1] - 16} ${orb[0] + 8},${orb[1] - 16} ${orb[0] + 22},${orb[1]}C${orb[0] + 8},${orb[1] + 14} ${orb[0] - 8},${orb[1] + 14} ${orb[0] - 22},${orb[1]}Z`, p.accent)
  out += ellipse(orb[0], orb[1], 3.4, 12, '#05010a') + glow(ctx, orb[0], orb[1], 20, '#ffffff', 0.5)
  out += sparks(ctx, orb[0], orb[1], 24, 40, 120, p.light)
  return out
}

/**
 * Near-pure function. A huge slit-pupil eye opening in the dark, ringed by rays and thin tendrils.
 *
 * @example effects.voidEye(ctx) // svg string
 */
function voidEye(ctx) {
  const { p, rng } = ctx
  let out = glow(ctx, CX, CY, 150, p.mid, 0.6) + rays(ctx, CX, CY, 20, 50, 130, p.accent, 0.35)
  for (let i = 0; i < 6; i++) {
    const a = rng.range(0, TAU)
    const pts = bezierPoints([CX + Math.cos(a) * 60, CY + Math.sin(a) * 40], [CX + Math.cos(a) * 90, CY + Math.sin(a) * 70], [CX + Math.cos(a + 1) * 120, CY + Math.sin(a + 1) * 80], [CX + Math.cos(a + 0.6) * 150, CY + Math.sin(a + 0.6) * 100], 8)
    out += path(ribbon(pts, pts.map((_, k) => 6 * (1 - k / 8))), darken(p.dark, 0.2), 'opacity=".8"')
  }
  const eyeD = `M${CX - 88},${CY}C${CX - 50},${CY - 62} ${CX + 50},${CY - 62} ${CX + 88},${CY}C${CX + 50},${CY + 62} ${CX - 50},${CY + 62} ${CX - 88},${CY}Z`
  out += path(eyeD, '#f4eaff') + path(eyeD, rad(ctx, ['#ffffff@0', [0.7, `${p.mid}@0.1`], `${darken(p.dark, 0.1)}@0.8`], CX, CY, 90))
  out += circle(CX, CY, 44, rad(ctx, [p.accent, [0.6, p.mid], p.dark], CX, CY, 46)) + circle(CX, CY, 44, 'none', `stroke="${darken(p.dark, 0.2)}" stroke-width="2"`)
  out += ellipse(CX, CY, 8, 40, '#05010a') + circle(CX - 16, CY - 16, 6, '#ffffff', 'opacity=".85"')
  out += strokePath(`M${CX - 88},${CY}C${CX - 50},${CY - 62} ${CX + 50},${CY - 62} ${CX + 88},${CY}`, p.light, 2.4)
  return out
}

/**
 * Near-pure function. Grasping tendrils climbing out of a glowing crack in the ground.
 *
 * @example effects.tendrils(ctx) // svg string
 */
function tendrils(ctx) {
  const { p, rng } = ctx
  let out = glow(ctx, CX, GROUND, 120, p.accent, 0.55) + ellipse(CX, GROUND + 4, 70, 9, p.accent, 'opacity=".7"') + ellipse(CX, GROUND + 4, 56, 5, '#ffffff', 'opacity=".5"')
  for (let i = 0; i < 8; i++) {
    const x0 = CX + (i - 3.5) * 14
    const lean = (i - 3.5) * 26 + rng.range(-20, 20)
    const h = rng.range(110, 175)
    const pts = bezierPoints([x0, GROUND + 4], [x0 + lean * 0.2, GROUND - h * 0.4], [x0 + lean + rng.range(-30, 30), GROUND - h * 0.7], [x0 + lean * 1.2, GROUND - h], 12)
    out += path(ribbon(pts, pts.map((_, k) => 14 * (1 - k / 11) ** 0.8 + 1)), lin(ctx, [lighten(p.mid, 0.2), darken(p.dark, 0.1)], 0, 0, 1, 0))
    const tip = pts[11]
    out += glow(ctx, tip[0], tip[1], 16, p.accent, 0.9) + circle(tip[0], tip[1], 2.4, '#ffffff')
  }
  return out + sparks(ctx, CX, 100, 22, 30, 120, p.light)
}

// ---------------------------------------------------------------------------------------------- Ember

/**
 * Near-pure function. Layered flame teardrop pointing along +x (for comets and torches).
 *
 * @example flameDrop(ctx, 40, 14, ['#ff4a10', '#ffb030', '#fff6c0']) // svg string
 */
function flameDrop(ctx, len, w, cols) {
  let out = ''
  cols.forEach((c, i) => {
    const k = 1 - i * 0.28
    out += path(`M${n(len * k)},0C${n(len * 0.3 * k)},${n(-w * k)} ${n(-len * 0.4 * k)},${n(-w * 0.9 * k)} ${n(-len * k)},0C${n(-len * 0.4 * k)},${n(w * 0.9 * k)} ${n(len * 0.3 * k)},${n(w * k)} ${n(len * k)},0Z`, c)
  })
  return out
}

/**
 * Near-pure function. Fireball: a white-hot core with a flame tail streaking from the upper left, sparks and smoke.
 *
 * @example effects.fireball(ctx) // svg string
 */
function fireball(ctx) {
  const { rng } = ctx
  let out = glow(ctx, 200, 140, 130, '#ff7a1a', 0.6)
  let inner = ''
  inner += puffs(ctx, -90, 0, { count: 7, w: 50, h: 14, rMin: 10, rMax: 20, colors: ['#3a1a14', '#5a2a1a'], opacity: 0.6 })
  for (let i = 0; i < 4; i++) inner += `<g ${xf(-40 - i * 18, rng.range(-8, 8), 0, 1, 1)}>${flameDrop(ctx, 70 - i * 8, 22 - i * 3, ['#c2300c', '#ff7a1a', '#ffd060'])}</g>`
  inner += `<g ${xf(10, 0)}>${flameDrop(ctx, 70, 34, ['#e8420c', '#ff9a24', '#ffe27a', '#ffffff'])}</g>`
  inner += glow(ctx, 36, 0, 40, '#ffffff', 0.9)
  out += at(190, 138, 32, inner)
  out += sparks(ctx, 190, 138, 36, 20, 150, '#ffc060', true)
  return out
}

/**
 * Near-pure function. Lava fountain: a column of flame from a glowing crack with arcing lava bombs and a bright pool.
 *
 * @example effects.eruption(ctx) // svg string
 */
function eruption(ctx) {
  const { rng } = ctx
  let out = glow(ctx, CX, 150, 150, '#ff6a14', 0.6) + pool(ctx, CX, GROUND + 6, 100, 14, ['#fff0a0', '#ff8a24', '#a82008'], '#ffe08a')
  out += `<g ${xf(CX, GROUND)}>` + `<g ${xf(0, 0, -90)}>${flameDrop(ctx, 90, 30, ['#c2300c', '#ff7a1a', '#ffd060', '#ffffff'])}</g></g>`
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const spread = 40 + k * 30
      out += strokePath(`M${CX},${GROUND - 40}C${CX + s * spread * 0.5},${GROUND - 160 + k * 12} ${CX + s * spread},${GROUND - 120 + k * 20} ${CX + s * (spread + 16)},${GROUND - 10}`, '#ff7a1a', 4 - k, 'opacity=".85"')
      out += strokePath(`M${CX},${GROUND - 40}C${CX + s * spread * 0.5},${GROUND - 160 + k * 12} ${CX + s * spread},${GROUND - 120 + k * 20} ${CX + s * (spread + 16)},${GROUND - 10}`, '#ffe08a', 1.4)
    }
  }
  for (let i = 0; i < 14; i++) {
    const x = rng.range(70, 250)
    const y = rng.range(26, 150)
    out += glow(ctx, x, y, 9, '#ffb030', 0.7) + circle(x, y, rng.range(2, 5), i % 3 ? '#ff6a14' : '#2a0e08')
  }
  return out + puffs(ctx, CX, 40, { count: 6, w: 50, h: 14, rMin: 16, rMax: 30, colors: ['#2a1410', '#4a2418'], opacity: 0.6 })
}

/**
 * Near-pure function. Fire burst: a spiked explosion in four layers from red to white with a shock ring and sparks.
 *
 * @example effects.fireBurst(ctx) // svg string
 */
function fireBurst(ctx) {
  const { rng } = ctx
  let out = glow(ctx, CX, CY, 150, '#ff6a14', 0.7)
  out += ellipse(CX, CY, 118, 112, 'none', 'stroke="#ffb040" stroke-width="2" opacity=".5"')
  const layers = [['#a81c08', 100], ['#ff4a10', 84], ['#ff9a24', 66], ['#ffe27a', 46], ['#ffffff', 28]]
  layers.forEach(([c, r], li) => {
    const pts = []
    const spikes = 12 + li
    const off = rng.range(0, TAU)
    for (let i = 0; i < spikes * 2; i++) {
      const a = off + (i / (spikes * 2)) * TAU
      const rr = i % 2 ? r * rng.range(0.52, 0.66) : r * rng.range(0.9, 1.08)
      pts.push([CX + Math.cos(a) * rr, CY + Math.sin(a) * rr])
    }
    out += path(poly(pts), c)
  })
  return out + sparks(ctx, CX, CY, 40, 70, 150, '#ffd060', true) + puffs(ctx, CX, CY + 30, { count: 5, w: 80, h: 40, rMin: 14, rMax: 26, colors: ['#2a1410'], opacity: 0.35 })
}

// ---------------------------------------------------------------------------------------------- Kelp

/**
 * Near-pure function. Leaf-shaped petal/leaf from (0,0) pointing up, length L, width w (local units).
 *
 * @example petal(ctx, 60, 20, ['#fff', '#8c4', '#264']) // svg string
 */
function petal(ctx, L, w, cols) {
  return gem(ctx, [[0, 0], [-w, -L * 0.45], [0, -L], [w, -L * 0.45]], cols, 0.5, '')
}

/**
 * Near-pure function. Spore cloud: overlapping green puffs lit from within, drifting spores and a few small caps.
 *
 * @example effects.spores(ctx) // svg string
 */
function spores(ctx) {
  const { p, rng } = ctx
  let out = glow(ctx, CX, CY + 10, 150, p.accent, 0.5)
  const puffsList = []
  for (let i = 0; i < 15; i++) puffsList.push([CX + rng.range(-84, 84) * (1 - (i % 5) * 0.1), CY + 20 + rng.range(-40, 44) - (i % 3) * 8, rng.range(22, 40)])
  puffsList.sort((a, b) => a[1] - b[1])
  for (const [x, y, r] of puffsList) {
    out += circle(x, y, r, rad(ctx, [lighten(p.light, 0.3), p.accent, mix(p.mid, p.dark, 0.25), darken(p.dark, 0.05)], x - r * 0.35, y - r * 0.4, r * 1.5))
    out += circle(x, y, r, 'none', `stroke="${darken(p.dark, 0.1)}" stroke-width="1" opacity=".35"`)
  }
  out += puffs(ctx, CX - 14, CY - 10, { count: 6, w: 50, h: 24, rMin: 12, rMax: 22, colors: ['#ffffff'], opacity: 0.3 })
  for (let i = 0; i < 46; i++) {
    const x = rng.range(20, 300)
    const y = rng.range(16, 200)
    out += glow(ctx, x, y, rng.range(4, 8), p.accent, 0.8) + circle(x, y, rng.range(0.9, 2), '#ffffff', 'opacity=".9"')
  }
  for (let i = 0; i < 4; i++) {
    const x = rng.range(40, 280)
    out += path(`M${n(x - 3)},${GROUND + 8}L${n(x - 2)},${GROUND - 6}L${n(x + 2)},${GROUND - 6}L${n(x + 3)},${GROUND + 8}Z`, '#e8e0b8') + ellipse(x, GROUND - 7, 9, 5, p.light)
  }
  return out
}

/**
 * Near-pure function. Giant bloom: eight petals around a glowing heart, with leaves and floating pollen.
 *
 * @example effects.bloom(ctx) // svg string
 */
function bloom(ctx) {
  const { p, rng } = ctx
  const cols = [lighten(p.light, 0.3), p.mid, darken(p.dark, 0.05)]
  const flower = [lighten(p.accent, 0.3), p.light, mix(p.light, p.mid, 0.6)]
  let out = glow(ctx, CX, CY, 140, p.accent, 0.5)
  for (const s of [-1, 1]) out += at(CX + s * 20, GROUND + 10, s * 52, petal(ctx, 90, 22, cols))
  out += strokePath(`M${CX},${GROUND + 14}C${CX - 8},${GROUND - 40} ${CX + 6},${CY + 40} ${CX},${CY + 10}`, darken(p.mid, 0.1), 6)
  for (let ring = 0; ring < 2; ring++) {
    const count = 8
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 360 + ring * 22.5
      out += at(CX, CY, a, petal(ctx, ring ? 76 : 100, ring ? 20 : 24, ring ? flower.map((c) => lighten(c, 0.15)) : flower))
    }
  }
  out += circle(CX, CY, 20, rad(ctx, ['#ffffff', p.accent, p.mid], CX, CY, 22)) + glow(ctx, CX, CY, 34, '#ffffff', 0.7)
  for (let i = 0; i < 30; i++) out += circle(rng.range(30, 290), rng.range(16, 190), rng.range(0.8, 2.4), p.accent, 'opacity=".9"')
  return out
}

/**
 * Near-pure function. Thorned vines whipping out of the ground, with leaves.
 *
 * @example effects.vines(ctx) // svg string
 */
function vines(ctx) {
  const { p, rng } = ctx
  let out = glow(ctx, CX, 130, 130, p.accent, 0.35)
  for (let i = 0; i < 6; i++) {
    const x0 = 50 + i * 44
    const dir = i % 2 ? 1 : -1
    const h = rng.range(110, 180)
    const pts = bezierPoints([x0, GROUND + 8], [x0 + dir * 60, GROUND - h * 0.3], [x0 - dir * 50, GROUND - h * 0.7], [x0 + dir * 30, GROUND - h], 16)
    out += path(ribbon(pts, pts.map((_, k) => 12 * (1 - k / 15) + 1.4)), lin(ctx, [lighten(p.mid, 0.2), p.mid, darken(p.dark, 0.1)], 0, 0, 1, 0))
    pts.forEach(([x, y], k) => {
      if (k % 3 === 1) out += at(x, y, dir * rng.range(40, 80) + (k % 2 ? 180 : 0), petal(ctx, 22, 8, [p.light, p.mid, darken(p.dark, 0.1)]))
      if (k % 4 === 2) out += path(poly([[x - 2, y], [x + dir * 7, y - 6], [x + 2, y + 2]]), '#f2f0c0')
    })
  }
  return out + sparks(ctx, CX, 100, 22, 40, 130, p.accent)
}

// ---------------------------------------------------------------------------------------------- Neutral

/**
 * Near-pure function. Faceted star with long rays and a bright heart (the colourless, neutral effect).
 *
 * @example effects.starburst(ctx) // svg string
 */
function starburst(ctx) {
  const { p } = ctx
  let out = glow(ctx, CX, CY, 150, p.accent, 0.5) + rays(ctx, CX, CY, 16, 20, 150, p.light, 0.5)
  const pts = []
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU - Math.PI / 2
    const r = i % 2 ? 26 : 70
    pts.push([CX + Math.cos(a) * r, CY + Math.sin(a) * r])
  }
  out += gem(ctx, pts, [lighten(p.light, 0.6), p.accent, mix(p.mid, p.dark, 0.3)], 0.55)
  return out + glow(ctx, CX, CY, 30, '#ffffff', 1) + sparks(ctx, CX, CY, 24, 60, 130, '#ffffff')
}

/**
 * Near-pure function. Runic burst: a double ring of glyph strokes with beams shooting from its centre.
 *
 * @example effects.runeBurst(ctx) // svg string
 */
function runeBurst(ctx) {
  const { p } = ctx
  let out = glow(ctx, CX, CY, 140, p.accent, 0.45) + rays(ctx, CX, CY, 10, 10, 140, p.accent, 0.3)
  out += runeRing(ctx, CX, CY, 76, 1)
  return out + glow(ctx, CX, CY, 28, '#ffffff', 1)
}

/**
 * Near-pure function (consumes ctx RNG). Glowing ring of rune glyphs: two rings, tick marks, a polygon star and random glyph strokes.
 *
 * @param {number} r - outer radius
 * @param {number} detail - 1 normal, 2 richer
 * @example runeRing(ctx, 160, 100, 70, 1) // svg string
 */
export function runeRing(ctx, cx, cy, r, detail) {
  const { p, rng } = ctx
  let out = circle(cx, cy, r, 'none', `stroke="${p.accent}" stroke-width="3" opacity=".95"`) + circle(cx, cy, r * 0.8, 'none', `stroke="${p.light}" stroke-width="1.4" opacity=".8"`)
  out += circle(cx, cy, r + 6, 'none', `stroke="${p.accent}" stroke-width="0.8" opacity=".5"`)
  let ticks = ''
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU
    ticks += `M${n(cx + Math.cos(a) * (r * 0.8))},${n(cy + Math.sin(a) * r * 0.8)}L${n(cx + Math.cos(a) * (r * (i % 3 ? 0.86 : 0.92)))},${n(cy + Math.sin(a) * r * (i % 3 ? 0.86 : 0.92))}`
  }
  out += strokePath(ticks, p.light, 1, 'opacity=".7"')
  const glyphs = 10 + detail * 2
  for (let i = 0; i < glyphs; i++) {
    const a = (i / glyphs) * TAU
    const gx = cx + Math.cos(a) * r * 0.9
    const gy = cy + Math.sin(a) * r * 0.9
    const kind = rng.int(0, 3)
    const s = r * 0.055
    let d
    if (kind === 0) d = `M${n(-s)},${n(-s * 1.4)}L${n(s)},${n(s * 1.4)}M${n(s)},${n(-s * 1.4)}L${n(-s)},${n(s * 1.4)}`
    else if (kind === 1) d = `M0,${n(-s * 1.5)}V${n(s * 1.5)}M${n(-s)},${n(-s * 0.4)}H${n(s)}`
    else if (kind === 2) d = `M${n(-s)},${n(s)}L0,${n(-s * 1.4)}L${n(s)},${n(s)}Z`
    else d = `M${n(-s)},0A${n(s)},${n(s)} 0 1 0 ${n(s)},0M0,${n(-s * 1.4)}V${n(s * 1.4)}`
    out += `<g ${xf(gx, gy, (a * 180) / Math.PI + 90)}>${strokePath(d, p.accent, 1.4)}</g>`
  }
  const points = 5 + (rng.int(0, 2) * 2)
  const star = []
  for (let i = 0; i < points; i++) {
    const ang = ((i * 2) / points) * TAU - Math.PI / 2 // every second vertex: a pentagram, heptagram or enneagram
    star.push([cx + Math.cos(ang) * r * STAR_RADIUS, cy + Math.sin(ang) * r * STAR_RADIUS])
  }
  out += strokePath(poly(star), p.light, 1.4, 'opacity=".85"')
  out += circle(cx, cy, r * 0.18, 'none', `stroke="${p.accent}" stroke-width="1.6"`) + glow(ctx, cx, cy, r * 0.4, p.accent, 0.6)
  return out
}

// ---------------------------------------------------------------------------------------------- selection

const EFFECTS = { iceSpear, blizzard, crystals, wave, vortex, bubble, drain, voidEye, tendrils, fireball, eruption, fireBurst, spores, bloom, vines, starburst, runeBurst }

/** Per faction: [projectile-style, swirl-style, burst-style] effect names. */
const FACTION_EFFECTS = {
  F: ['iceSpear', 'blizzard', 'crystals'], T: ['wave', 'vortex', 'bubble'], A: ['drain', 'voidEye', 'tendrils'],
  E: ['fireball', 'eruption', 'fireBurst'], K: ['vines', 'spores', 'bloom'], N: ['starburst', 'runeBurst', 'starburst'],
}
const NAME_HINTS = [
  [/spear|lance|shard|bolt|arrow|dart|javelin|harpoon|lash|spike|strike/, 0],
  [/vortex|whirl|maelstrom|storm|swirl|spiral|cyclone|blizzard|gale|current|cloud|fog|spore|mist/, 1],
  [/burst|blast|nova|bloom|explosion|eruption|flare|surge|wave|flood|nova|growth|erupt/, 2],
]

/**
 * Pure function. Chooses an effect name for a spell: wording in the name first, then the card seed.
 *
 * @param {string} code - faction letter
 * @param {string} name - card name
 * @param {number} pick - an integer from the card's RNG (used when the name has no hint)
 * @example pickEffect('F', 'Ice Lance', 7) // 'iceSpear'
 * @example pickEffect('E', 'Wither', 4) // 'eruption' (4 % 3 = 1)
 */
export function pickEffect(code, name, pick) {
  const list = FACTION_EFFECTS[code] || FACTION_EFFECTS.N
  const lower = String(name || '').toLowerCase()
  for (const [re, idx] of NAME_HINTS) if (re.test(lower)) return list[idx]
  return list[pick % list.length]
}

/**
 * Near-pure function. Spell art (instants and rituals): the effect picture, with a faint ground sigil under rituals.
 *
 * @example drawSpell(ctx, {name: 'Ice Lance', type: 'instant'}, scene) // svg string
 */
export function drawSpell(ctx, card) {
  const effect = pickEffect(ctx.code, card.name, ctx.rng.int(0, 99))
  let out = EFFECTS[effect](ctx)
  if (card.type === 'ritual') out = ellipse(CX, GROUND + 10, 120, 16, 'none', `stroke="${ctx.p.accent}" stroke-width="1.4" opacity=".6"`) + out
  return out
}


/**
 * Near-pure function. A faction symbol drawn big, as a glowing emblem.
 *
 * @example emblem(ctx, 160, 100, 50, '#fff') // svg string
 */
function emblem(ctx, cx, cy, size, color) {
  const s = size / 24
  return glow(ctx, cx, cy, size * 0.9, ctx.p.accent, 0.8) + `<g color="${color}" transform="translate(${n(cx - size / 2)} ${n(cy - size / 2)}) scale(${n(s)})">${symbolGlyph(ctx.code)}</g>`
}

/**
 * Near-pure function. Enchantment, ring style: rune ring with the faction emblem in the middle.
 *
 * @example enchantRing(ctx) // svg string
 */
function enchantRing(ctx) {
  const { p } = ctx
  let out = circle(CX, CY, 78, 'none', `stroke="${darken(p.dark, 0.3)}" stroke-width="8" opacity=".45"`)
  out += runeRing(ctx, CX, CY, 78, 2)
  out += swirl(ctx, CX, CY, { arms: 3, turns: 0.5, r0: 20, r1: 70, squash: 1, width: 6, colors: [p.accent], opacity: 0.25 })
  return out + emblem(ctx, CX, CY, 30, '#ffffff')
}

/**
 * Near-pure function. Enchantment, pillar style: two carved obelisks with a beam and a floating emblem between them.
 *
 * @example enchantPillars(ctx) // svg string
 */
function enchantPillars(ctx) {
  const { p, rng } = ctx
  const stone = [mix(p.light, p.mid, 0.4), mix(p.mid, p.dark, 0.3), darken(p.dark, 0.2)]
  let out = path(poly([[CX - 76, 30], [CX + 76, 30], [CX + 60, GROUND], [CX - 60, GROUND]]), lin(ctx, [`${p.accent}@0.5`, `${p.accent}@0.05`], 0, 0, 0, 1), 'opacity=".8"')
  for (const s of [-1, 1]) {
    const x = CX + s * 84
    out += gem(ctx, [[x - 17, GROUND + 4], [x - 12, 46], [x, 28], [x + 12, 46], [x + 17, GROUND + 4]], stone, 0.5)
    for (let i = 0; i < 5; i++) out += strokePath(`M${n(x - 5)},${n(70 + i * 22)}h10`, p.accent, 2, 'opacity=".95"') + glow(ctx, x, 70 + i * 22, 8, p.accent, 0.6)
    out += glow(ctx, x, 30, 22, p.accent, 0.9)
  }
  out += runeRing(ctx, CX, CY + 6, 40, 1) + emblem(ctx, CX, CY + 6, 30, '#ffffff')
  out += ellipse(CX, GROUND + 6, 100, 12, p.accent, 'opacity=".3"')
  for (let i = 0; i < 12; i++) out += glow(ctx, CX + rng.range(-70, 70), rng.range(30, 190), rng.range(3, 6), p.accent, 0.9)
  return out
}

/**
 * Near-pure function. Enchantment, orbit style: a big emblem wrapped by three tilted rings carrying small crystals.
 *
 * @example enchantOrbit(ctx) // svg string
 */
function enchantOrbit(ctx) {
  const { p, rng } = ctx
  let out = glow(ctx, CX, CY, 90, p.accent, 0.7)
  for (let k = 0; k < 3; k++) {
    const rot = k * 60 - 30
    out += `<g ${xf(CX, CY, rot)}>${ellipse(0, 0, 100, 32, 'none', `stroke="${darken(p.dark, 0.3)}" stroke-width="5" opacity=".35"`)}${ellipse(0, 0, 100, 32, 'none', `stroke="${p.accent}" stroke-width="1.8" opacity=".95"`)}`
    for (let i = 0; i < 3; i++) {
      const a = rng.range(0, TAU)
      out += gem(ctx, [[Math.cos(a) * 100 - 6, Math.sin(a) * 32], [Math.cos(a) * 100, Math.sin(a) * 32 - 10], [Math.cos(a) * 100 + 6, Math.sin(a) * 32], [Math.cos(a) * 100, Math.sin(a) * 32 + 7]], [p.light, p.accent, p.mid], 0.6)
    }
    out += '</g>'
  }
  out += circle(CX, CY, 34, rad(ctx, [`${p.accent}@0.9`, `${p.mid}@0.8`, `${p.dark}@0.9`], CX - 8, CY - 10, 40)) + circle(CX, CY, 34, 'none', `stroke="${p.light}" stroke-width="1.6"`)
  out += emblem(ctx, CX, CY, 38, '#ffffff') + ellipse(CX, GROUND + 6, 80, 11, p.accent, 'opacity=".3"')
  return out
}

/**
 * Near-pure function. Enchantment art: one of three glowing sigil pictures (ring, pillars, orbit), chosen by the card seed, with motes.
 *
 * @example drawEnchantment(ctx, card, scene) // svg string
 */
export function drawEnchantment(ctx) {
  const { p, rng } = ctx
  const styles = [enchantRing, enchantPillars, enchantOrbit]
  let out = glow(ctx, CX, CY, 150, p.accent, 0.4) + ellipse(CX, GROUND + 6, 84, 12, p.accent, 'opacity=".35"')
  out += styles[rng.int(0, styles.length - 1)](ctx)
  for (let i = 0; i < 16; i++) {
    const a = rng.range(0, TAU)
    const r = rng.range(90, 140)
    out += glow(ctx, CX + Math.cos(a) * r, CY + Math.sin(a) * r * 0.8, rng.range(3, 6), p.accent, 0.9)
  }
  return out + glint(ctx, CX - 84, CY - 60, 4, '#ffffff')
}
