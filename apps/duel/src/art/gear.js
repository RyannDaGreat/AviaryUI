/**
 * Shared creature parts: coat colours, eyes, wings, weapons, role gear, and keyword effects (glide wings, venom drips,
 * warmth glow, rush streaks, veil mist, permafrost crystals, steady rune).
 * Everything is in a creature's local units: facing right, feet on y=0, lit from the upper left.
 */
import {
  n, clamp, mix, lighten, darken, path, strokePath, circle, ellipse, poly, smooth,
  lin, glow, body, litGrad, xf,
} from './kit.js'

/** Coat colours per faction: [light, mid, dark] for fur or skin and for the belly, plus a scarf colour that contrasts with the backdrop. */
const COATS = {
  F: { coat: ['#6d8fbf', '#2e4d7a', '#142744'], belly: ['#ffffff', '#e6f4ff', '#a8cce8'], scarf: '#d94b3d' },
  T: { coat: ['#3a78ab', '#1a4573', '#0a2142'], belly: ['#f4ffff', '#bfebf1', '#7fb8cc'], scarf: '#f2c14a' },
  A: { coat: ['#6d48a0', '#2c1a55', '#0f0821'], belly: ['#c9b0f4', '#7e60bd', '#432a72'], scarf: '#f04fe0' },
  E: { coat: ['#7a443a', '#3a1912', '#170805'], belly: ['#ffdcae', '#f29b58', '#a64a22'], scarf: '#fff0c0' },
  K: { coat: ['#4a8a58', '#1f5030', '#0a2417'], belly: ['#f6ffdc', '#cdee9e', '#88ba64'], scarf: '#e9a23b' },
  N: { coat: ['#8a8a92', '#4a4a52', '#202026'], belly: ['#f6f1e2', '#d3c9ad', '#90866e'], scarf: '#e2b44c' },
}
export const BEAK = ['#ffe08a', '#ff9a2a', '#c4581a']
export const STEEL = ['#f2f6fa', '#9aa8b8', '#4a5666']
export const WOOD = ['#c89a64', '#8a5a30', '#4a2c14']
export const IVORY = ['#ffffff', '#f2e8cc', '#b8a880']
const GLOW_EYE_FACTIONS = 'AE'
const TAU = Math.PI * 2

/**
 * Pure function. Coat table for a faction letter (neutral for unknown letters).
 *
 * @example coatOf('F').scarf // '#d94b3d'
 */
export const coatOf = (code) => COATS[code] || COATS.N

/**
 * Pure function. Three-step [light, mid, dark] body colours straight from the faction art colours (for skin, shells, ice, stone).
 *
 * @example tone({light: '#fff', mid: '#888', dark: '#000'}) // ['#ffffff'-ish, '#888', '#000'-ish]
 */
export const tone = (p, lightMix = 0.25, darkMix = 0.15) => [lighten(p.mid, lightMix), p.mid, darken(p.dark, darkMix)]

/**
 * Near-pure function (registers gradients). Eye: pale socket, dark pupil, highlight; glows for the Abyss and Ember.
 *
 * @param {number} r - eye radius
 * @example eye(ctx, 10, -90, 3.4) // svg string
 */
export function eye(ctx, x, y, r, tint) {
  const glowing = GLOW_EYE_FACTIONS.includes(ctx.code)
  const iris = tint || (glowing ? ctx.p.accent : '#10141c')
  let out = glowing ? glow(ctx, x, y, r * 3.6, iris, 0.7) : ''
  out += circle(x, y, r, glowing ? lighten(iris, 0.5) : '#f4f8ff')
  out += circle(x + r * 0.18, y, r * 0.62, iris)
  out += circle(x - r * 0.2, y - r * 0.3, r * 0.24, '#ffffff')
  return out
}

/**
 * Near-pure function. Feathered wing, shoulder at (0,0), tip toward the upper left. Mirror it with a transform for the other side.
 *
 * @param {number} size - overall scale (1 is about 85 units long)
 * @param {string[]} cols - [light, mid, dark]
 * @param {number} lift - 0 flat spread, 1 raised
 * @example wing(ctx, 1, ['#fff', '#888', '#222'], 0.5) // svg string
 */
export function wing(ctx, size, cols, lift = 0.5) {
  const s = size
  const up = lift * 18
  const P = (x, y) => [x * s, y * s]
  const wrist = P(-36, -30 - up * 0.5)
  const tip = P(-96, -26 - up)
  const feathers = [P(-92, -6 - up * 0.6), P(-80, 8 - up * 0.3), P(-64, 17), P(-48, 21), P(-32, 21), P(-16, 16)]
  let d = `M0,0C${n(-12 * s)},${n((-20 - up * 0.3) * s)} ${n(wrist[0] + 10 * s)},${n(wrist[1] - 6 * s)} ${n(wrist[0])},${n(wrist[1])}C${n(-58 * s)},${n((-44 - up) * s)} ${n(-84 * s)},${n((-42 - up) * s)} ${n(tip[0])},${n(tip[1])}`
  let prev = tip
  for (const f of feathers) {
    const dx = f[0] - prev[0]
    const dy = f[1] - prev[1]
    const len = Math.hypot(dx, dy) || 1
    let nx = dy / len
    let ny = -dx / len
    if (ny < 0) { nx = -nx; ny = -ny }
    d += `Q${n((prev[0] + f[0]) / 2 + nx * 7 * s)},${n((prev[1] + f[1]) / 2 + ny * 7 * s)} ${n(f[0])},${n(f[1])}`
    prev = f
  }
  d += 'Z'
  let out = body(ctx, d, cols)
  for (const f of feathers.slice(0, 5)) out += strokePath(`M${n(wrist[0] * 0.6)},${n(wrist[1] * 0.5)}L${n(f[0] * 0.92)},${n(f[1] * 0.9)}`, cols[2], 1, 'opacity=".45"')
  return out + strokePath(`M0,0C${n(-12 * s)},${n((-20 - up * 0.3) * s)} ${n(wrist[0] + 10 * s)},${n(wrist[1] - 6 * s)} ${n(wrist[0])},${n(wrist[1])}`, cols[2], 1.4, 'opacity=".5"')
}

/**
 * Near-pure function. A wing pair behind a body: far wing (darker, mirrored) and near wing, both raised.
 *
 * @param {number[]} at - shoulder [x, y]
 * @param {number} spread - degrees each wing is raised
 * @example wingPair(ctx, [-10, -62], 1, ['#fff', '#888', '#222']) // svg string
 */
export function wingPair(ctx, at, size, cols, spread = 24) {
  const dark = cols.map((c) => darken(c, 0.25))
  return (
    `<g ${xf(at[0] + 4, at[1] - 4, -spread, -size * 0.92, size * 0.92)}>${wing(ctx, 1, dark, 0.5)}</g>` +
    `<g ${xf(at[0], at[1], spread, size, size)}>${wing(ctx, 1, cols, 0.4)}</g>`
  )
}

/**
 * Pure function. Spear with steel head from (x0, y0) to (x1, y1).
 *
 * @example spear(ctx, -30, -10, 40, -120) // svg string
 */
export function spear(ctx, x0, y0, x1, y1, headCol = STEEL) {
  const ang = Math.atan2(y1 - y0, x1 - x0)
  const ux = Math.cos(ang)
  const uy = Math.sin(ang)
  const hx = x1 + ux * 16
  const hy = y1 + uy * 16
  const nx = -uy * 4.5
  const ny = ux * 4.5
  let out = strokePath(`M${n(x0)},${n(y0)}L${n(x1)},${n(y1)}`, WOOD[2], 3.4)
  out += strokePath(`M${n(x0 - 0.8)},${n(y0 - 0.8)}L${n(x1 - 0.8)},${n(y1 - 0.8)}`, WOOD[0], 1.5)
  out += path(poly([[x1 + nx, y1 + ny], [hx, hy], [x1 - nx, y1 - ny], [x1 - ux * 4, y1 - uy * 4]]), litGrad(ctx, headCol))
  out += path(poly([[x1 + nx * 0.4, y1 + ny * 0.4], [hx - ux * 3, hy - uy * 3], [x1, y1]]), '#ffffff', 'opacity=".7"')
  return out
}

/**
 * Near-pure function. Round shield with rim, boss and a cross in the faction light colour.
 *
 * @example shield(ctx, 28, -34, 20) // svg string
 */
export function shield(ctx, cx, cy, r) {
  const { p } = ctx
  const face = lin(ctx, [lighten(p.mid, 0.25), p.mid, p.dark], 0.1, 0, 0.9, 1)
  const steel = lin(ctx, STEEL, 0.1, 0, 0.9, 1)
  let out = circle(cx, cy, r + 2.4, darken(p.dark, 0.2)) + circle(cx, cy, r + 1.2, steel) + circle(cx, cy, r - 1.5, face)
  out += strokePath(`M${n(cx)},${n(cy - r + 3)}V${n(cy + r - 3)}M${n(cx - r + 3)},${n(cy)}H${n(cx + r - 3)}`, p.light, 2.4, 'opacity=".55"')
  return out + circle(cx, cy, r * 0.22, steel) + circle(cx - 1, cy - 1, r * 0.08, '#ffffff')
}

/**
 * Near-pure function. Small crown with three points and gems.
 *
 * @example crown(ctx, 4, -100, 13) // svg string
 */
export function crown(ctx, cx, cy, w) {
  const gold = ['#fff0a8', '#e8b838', '#8a5e10']
  const d = poly([[cx - w, cy], [cx - w, cy - w * 0.9], [cx - w * 0.5, cy - w * 0.45], [cx, cy - w * 1.15], [cx + w * 0.5, cy - w * 0.45], [cx + w, cy - w * 0.9], [cx + w, cy]])
  return (
    body(ctx, d, gold, '#fff8d0') +
    circle(cx, cy - w * 0.55, w * 0.14, ctx.p.accent) + circle(cx - w * 0.6, cy - w * 0.35, w * 0.1, '#ff5a5a') + circle(cx + w * 0.6, cy - w * 0.35, w * 0.1, '#5aa8ff')
  )
}

/**
 * Near-pure function. Staff with a glowing orb on top, hanging beads and a feather.
 *
 * @example staff(ctx, 40, 0, 120) // svg string
 */
export function staff(ctx, x, y, h) {
  const { p } = ctx
  let out = strokePath(`M${n(x)},${n(y)}C${n(x + 3)},${n(y - h * 0.4)} ${n(x - 3)},${n(y - h * 0.7)} ${n(x)},${n(y - h)}`, WOOD[2], 4)
  out += strokePath(`M${n(x - 1)},${n(y)}C${n(x + 2)},${n(y - h * 0.4)} ${n(x - 4)},${n(y - h * 0.7)} ${n(x - 1)},${n(y - h)}`, WOOD[0], 1.6)
  out += glow(ctx, x, y - h - 6, 30, p.accent, 0.9) + circle(x, y - h - 6, 7, lin(ctx, ['#ffffff', p.accent, p.light], 0.2, 0, 0.8, 1))
  out += strokePath(`M${n(x - 8)},${n(y - h + 2)}q-3,10 -2,16`, p.light, 1.6) + circle(x - 10, y - h + 18, 2, p.accent) + circle(x - 8.4, y - h + 28, 1.6, p.light)
  return out
}

/**
 * Pure function. Faction scarf as [light, mid, dark].
 *
 * @example scarfCols('F') // ['#e8...', '#d94b3d', '#...']
 */
export function scarfCols(code) {
  const c = coatOf(code).scarf
  return [lighten(c, 0.3), c, darken(c, 0.4)]
}

/**
 * Near-pure function. Role and keyword gear for a standing biped (penguin anchor points: head top (4,-98), neck y=-74).
 *
 * @param {object} gear - flags from gearFlags
 * @param {object} anchors - optional overrides {headX, headY, neckY, neckW}
 * @returns {{behind:string, front:string, hat:string}} layers: behind the body, in front of it, on top of the head
 * @example gearFor(ctx, {scarf: true}).front // svg string
 */
export function gearFor(ctx, gear, anchors = {}) {
  const a = { headX: 4, headY: -96, neckY: -74, neckW: 26, ...anchors }
  let behind = ''
  let front = ''
  let hat = ''
  if (gear.staff) behind += staff(ctx, 44, 2, 118)
  if (gear.scarf) {
    const cols = scarfCols(ctx.code)
    front += body(ctx, `M${n(-a.neckW)},${a.neckY - 2}C-8,${a.neckY + 8} 10,${a.neckY + 8} ${n(a.neckW)},${a.neckY - 2}L${n(a.neckW)},${a.neckY + 5}C10,${a.neckY + 15} -8,${a.neckY + 15} ${n(-a.neckW)},${a.neckY + 5}Z`, cols, '')
    front += body(ctx, `M-${a.neckW - 4},${a.neckY + 6}C-40,${a.neckY + 6} -52,${a.neckY + 2} -64,${a.neckY + 8}L-56,${a.neckY + 14}L-66,${a.neckY + 20}C-52,${a.neckY + 22} -38,${a.neckY + 20} -${a.neckW - 6},${a.neckY + 13}Z`, cols, '')
  }
  if (gear.helmet) {
    hat += body(ctx, `M${a.headX - 17},${a.headY + 8}C${a.headX - 17},${a.headY - 14} ${a.headX + 16},${a.headY - 14} ${a.headX + 18},${a.headY + 6}L${a.headX + 18},${a.headY + 9}L${a.headX - 17},${a.headY + 10}Z`, STEEL, '#ffffff')
    hat += path(poly([[a.headX - 17, a.headY + 6], [a.headX + 18, a.headY + 6], [a.headX + 18, a.headY + 10], [a.headX - 17, a.headY + 10]]), darken(STEEL[1], 0.2), 'opacity=".85"')
    if (gear.plume) {
      const cols = scarfCols(ctx.code)
      hat += body(ctx, smooth([[a.headX - 4, a.headY - 8], [a.headX - 14, a.headY - 22], [a.headX - 30, a.headY - 22], [a.headX - 40, a.headY - 12], [a.headX - 28, a.headY - 14], [a.headX - 14, a.headY - 12]], true), cols, '')
    }
  }
  if (gear.crown) hat += crown(ctx, a.headX + 2, a.headY - 4, 12)
  if (gear.spear) front += spear(ctx, -44, -8, 46, -122)
  if (gear.shield) front += shield(ctx, 30, -30, 21)
  return { behind, front, hat }
}

/**
 * Pure function. Canonical keyword set: maps rules-text synonyms onto the effect names this module draws.
 *
 * @example [...kwSet(['Flying', 'haste'])] // ['glide', 'rush']
 */
export function kwSet(kw) {
  const canon = []
  const table = [
    [/glide|flying|fly|wing/, 'glide'], [/lance|reach|pierce/, 'lance'], [/venom|deathtouch|poison|toxic/, 'venom'],
    [/warmth|lifelink|heal|ember|burn/, 'warmth'], [/rush|haste|charge|swift/, 'rush'], [/steady|vigilance|guard|ward|shield|defender/, 'steady'],
    [/veil|hexproof|shroud|ghost|elusive/, 'veil'], [/permafrost|freeze|frozen|frost|chill/, 'permafrost'],
  ]
  for (const k of kw) for (const [re, name] of table) if (re.test(String(k).toLowerCase())) canon.push(name)
  return new Set(canon)
}

/**
 * Near-pure function. Keyword effects drawn BEHIND a creature: rush streaks, warmth glow, glide wings, steady rune.
 *
 * @param {Set<string>} kws - from kwSet
 * @param {object} spec - {half, height, shoulder:[x,y], wingsDrawn:boolean, flyer:boolean}
 * @example behindFx(ctx, new Set(['rush']), {half: 40, height: 100}) // svg string of speed streaks
 */
export function behindFx(ctx, kws, spec) {
  const { p, rng } = ctx
  const { half, height } = spec
  let out = ''
  if (kws.has('warmth')) out += glow(ctx, 0, -height * 0.5, Math.max(half, height * 0.6) * 1.6, '#ff9a3a', 0.65)
  if (kws.has('steady') && !spec.flyer) {
    out += ellipse(0, 1, half * 1.25, half * 0.28, 'none', `stroke="${p.accent}" stroke-width="1.6" opacity=".8"`)
    out += ellipse(0, 1, half * 0.95, half * 0.2, 'none', `stroke="${p.light}" stroke-width="1" opacity=".55"`)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      out += circle(Math.cos(a) * half * 1.1, 1 + Math.sin(a) * half * 0.24, 1.6, p.accent, 'opacity=".9"')
    }
  }
  if (kws.has('rush')) {
    for (let i = 0; i < 7; i++) {
      const y = -height * rng.range(0.08, 0.95)
      const x0 = -half - rng.range(4, 12)
      const len = rng.range(30, 80)
      out += strokePath(`M${n(x0)},${n(y)}H${n(x0 - len)}`, i % 2 ? '#ffffff' : p.light, rng.range(0.8, 2.2), `opacity="${rng.range(0.25, 0.6).toFixed(2)}"`)
    }
  }
  if (kws.has('glide') && !spec.wingsDrawn && !spec.aquatic) out += wingPair(ctx, spec.shoulder || [-6, -height * 0.62], clamp(height / 125, 0.7, 1.05), tone(p, 0.5, 0.1), 30)
  return out
}

/**
 * Near-pure function. Keyword effects drawn IN FRONT of a creature: venom drips, warmth steam, veil mist, permafrost crystals.
 *
 * @param {object} spec - {half, height, mouth:[x,y], head:[x,y]}
 * @example frontFx(ctx, new Set(['venom']), {half: 40, height: 100, mouth: [40, -80], head: [10, -90]}) // svg string
 */
export function frontFx(ctx, kws, spec) {
  const { p, rng } = ctx
  const { half, height } = spec
  const mouth = spec.mouth || [half * 0.5, -height * 0.8]
  const head = spec.head || [0, -height * 0.9]
  let out = ''
  if (kws.has('venom')) {
    const tox = '#9dff3a'
    out += glow(ctx, mouth[0], mouth[1], 22, tox, 0.55)
    for (let i = 0; i < 3; i++) {
      const x = mouth[0] - 4 + i * 5
      const len = rng.range(6, 16)
      out += path(`M${n(x)},${n(mouth[1] + 2)}q-2,${n(len * 0.6)} 0,${n(len)}q2,-${n(len * 0.4)} 0,-${n(len)}Z`, tox, 'opacity=".95"')
      out += circle(x, mouth[1] + len + 3, 1.6, tox)
    }
    for (let i = 0; i < 5; i++) out += circle(mouth[0] + rng.range(-8, 22), mouth[1] + rng.range(-24, 6), rng.range(1, 2.6), tox, `opacity="${rng.range(0.5, 0.9).toFixed(2)}"`)
  }
  if (kws.has('warmth')) {
    for (let i = 0; i < 3; i++) {
      const x = head[0] + (i - 1) * 8
      out += strokePath(`M${n(x)},${n(head[1] - 12)}c-6,-8 6,-14 0,-22c-4,-6 4,-10 2,-16`, '#fff1d0', 2.2, 'opacity=".55"')
    }
  }
  if (kws.has('veil')) {
    for (let i = 0; i < 4; i++) {
      const y = -height * (0.05 + i * 0.22)
      out += ellipse(rng.range(-half * 0.3, half * 0.3), y, half * rng.range(0.5, 0.8), rng.range(4, 7), '#ffffff', 'opacity=".18"')
    }
    out += glow(ctx, 0, -height * 0.5, half * 1.4, p.light, 0.25)
  }
  if (kws.has('permafrost')) {
    const ice = ['#ffffff', '#9fe0ff', '#3a7fb8']
    for (let i = 0; i < 5; i++) {
      const x = (i / 4 - 0.5) * half * 2.2 + rng.range(-4, 4)
      const h = rng.range(10, 26)
      out += path(poly([[x - 4, 2], [x - 1, -h], [x + 5, 2]]), litGrad(ctx, ice))
      out += path(poly([[x - 4, 2], [x - 1, -h], [x, 2]]), '#ffffff', 'opacity=".7"')
    }
    out += glow(ctx, 0, -height * 0.4, half * 1.3, '#bff3ff', 0.18)
  }
  return out
}

/**
 * Pure function. Flat-colour variant helper: mix of two palette colours used for secondary markings.
 *
 * @example markColor('#ffffff', '#000000') // '#808080'
 */
export const markColor = (a, b) => mix(a, b, 0.5)
