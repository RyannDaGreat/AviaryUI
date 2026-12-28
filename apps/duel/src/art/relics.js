/**
 * Relic art: one handcrafted object (lantern, compass, harpoon, bell, chalice, mirror, crown, orb, hourglass, horn)
 * floating in a spotlight above a stone plinth. The object is chosen from the card name, else by hash; its metal follows the faction.
 */
import {
  n, mix, lighten, darken, path, strokePath, circle, ellipse, poly, smooth, ribbon, bezierPoints,
  lin, rad, glow, gem, group, xf,
} from './kit.js'
import { sparks, swirl, glint, TAU } from './fx.js'

const CX = 160
const CY = 104
const GROUND = 198
const WOODEN = ['#d8aa74', '#8a5a30', '#4a2c14']

/** Metal swatches [light, mid, dark] per faction: ice-silver, verdigris bronze, violet iron, copper gold, green bronze, brass. */
const METALS = {
  F: ['#ffffff', '#b8d6ea', '#4e6f8c'], T: ['#d8fff4', '#58b4ae', '#17475a'], A: ['#e0d0fa', '#7c5cb4', '#281848'],
  E: ['#fff0b0', '#e8903a', '#661e0c'], K: ['#f2ffcc', '#8cba52', '#26441e'], N: ['#fff2b8', '#e0aa3c', '#6a4410'],
}

/**
 * Pure function. Metal swatch for a faction.
 *
 * @example metalOf('N')[1] // '#e0aa3c'
 */
const metalOf = (code) => METALS[code] || METALS.N

/**
 * Near-pure function. Lantern: caged glass with a flame, cap, handle and foot.
 *
 * @example objects.lantern(ctx, metal) // svg string
 */
function lantern(ctx, m) {
  const { p } = ctx
  let out = glow(ctx, 0, -6, 90, p.accent, 0.7) + strokePath('M-14,-56C-20,-92 20,-92 14,-56', m[1], 3.6) + strokePath('M-14,-56C-20,-92 20,-92 14,-56', m[0], 1, 'opacity=".7"')
  out += path('M-22,-50L22,-50L20,34L-20,34Z', darken(p.dark, 0.2), 'opacity=".55"') + path('M-22,-50L22,-50L20,34L-20,34Z', lin(ctx, [`${p.accent}@0.55`, `${p.light}@0.2`], 0, 0, 0, 1))
  out += path('M0,-30C10,-14 12,0 8,12C4,20 -4,20 -8,12C-12,0 -10,-14 0,-30Z', '#ffe9a0') + path('M0,-14C5,-4 5,6 2,12C-2,12 -4,4 0,-14Z', '#ffffff')
  out += glow(ctx, 0, 2, 30, '#ffffff', 0.7)
  for (const x of [-21, -7, 7, 21]) out += strokePath(`M${x},-50V34`, m[1], 2.4)
  out += strokePath('M-22,-8H22', m[1], 2)
  out += gem(ctx, [[-26, -50], [26, -50], [14, -64], [-14, -64]], m, 0.55) + circle(0, -66, 3.6, m[0])
  out += gem(ctx, [[-26, 34], [26, 34], [20, 50], [-20, 50]], m, 0.5) + gem(ctx, [[-14, 50], [14, 50], [18, 58], [-18, 58]], m, 0.4)
  return out
}

/**
 * Near-pure function. Compass: ringed case with a dark dial, ticks, a two-tone needle and a hanging loop.
 *
 * @example objects.compass(ctx, metal) // svg string
 */
function compass(ctx, m) {
  const { p, rng } = ctx
  let out = glow(ctx, 0, 0, 90, p.accent, 0.4) + circle(0, -64, 9, 'none', `stroke="${m[1]}" stroke-width="3.6"`) + path('M-5,-56h10l3,8h-16Z', m[1])
  out += circle(0, 0, 54, lin(ctx, m, 0.1, 0, 0.9, 1)) + circle(0, 0, 54, 'none', `stroke="${m[0]}" stroke-width="1.4" opacity=".8"`)
  out += circle(0, 0, 45, lin(ctx, [m[2], darken(m[2], 0.4)], 0.2, 0, 0.8, 1)) + circle(0, 0, 41, rad(ctx, [mix(p.dark, p.mid, 0.4), darken(p.dark, 0.2)], -8, -10, 50))
  let ticks = ''
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU
    const r0 = i % 9 === 0 ? 28 : 34
    ticks += `M${n(Math.cos(a) * r0)},${n(Math.sin(a) * r0)}L${n(Math.cos(a) * 40)},${n(Math.sin(a) * 40)}`
  }
  out += strokePath(ticks, p.light, 1.2, 'opacity=".8"')
  for (let i = 0; i < 4; i++) out += `<g ${xf(0, 0, i * 90)}>${path('M0,-40L4,-30L0,-26L-4,-30Z', p.accent)}</g>`
  const ang = rng.range(-70, 70)
  out += `<g ${xf(0, 0, ang)}>${path('M0,-34L7,0L-7,0Z', p.accent)}${path('M0,34L7,0L-7,0Z', '#e8e8f0')}${glow(ctx, 0, -20, 16, p.accent, 0.9)}</g>`
  out += circle(0, 0, 4.4, m[0]) + circle(0, 0, 1.6, m[2])
  out += path('M-30,-30C-18,-42 10,-44 28,-32C10,-36 -14,-34 -30,-26Z', '#ffffff', 'opacity=".4"')
  return out
}

/**
 * Near-pure function. Harpoon: long shaft with a barbed steel head, brass bands and a coil of rope; drawn on a diagonal.
 *
 * @example objects.harpoon(ctx, metal) // svg string
 */
function harpoon(ctx, m) {
  const { p } = ctx
  let inner = ''
  inner += path('M-96,-4L72,-4L72,4L-96,4Z', lin(ctx, WOODEN, 0, 0, 0, 1))
  inner += strokePath('M-96,-2H72', lighten(WOODEN[0], 0.3), 1, 'opacity=".7"')
  for (const x of [-40, 10, 56]) inner += gem(ctx, [[x, -6], [x + 8, -6], [x + 8, 6], [x, 6]], m, 0.55)
  inner += gem(ctx, [[72, -6], [90, -6], [124, 0], [90, 6], [72, 6]], ['#ffffff', '#b8c4d4', '#4a5666'], 0.55)
  inner += gem(ctx, [[72, -6], [88, -26], [98, -5]], ['#ffffff', '#b8c4d4', '#4a5666'], 0.55) + gem(ctx, [[72, 6], [88, 26], [98, 5]], ['#ffffff', '#b8c4d4', '#4a5666'], 0.35)
  inner += glow(ctx, 124, 0, 20, p.accent, 0.8)
  for (let i = 0; i < 4; i++) inner += ellipse(-62 + i * 3, 0, 10, 13 - i * 0.5, 'none', `stroke="#d8c8a0" stroke-width="3" opacity=".95"`)
  inner += strokePath('M-52,8C-40,30 -20,40 0,52C20,64 20,80 0,82', '#d8c8a0', 3)
  return glow(ctx, 10, 0, 100, p.accent, 0.35) + group(inner, xf(-4, -2, -34, 0.95))
}

/**
 * Near-pure function. Bell: flared brass bell with a lip band, crown loop, clapper and faint sound rings.
 *
 * @example objects.bell(ctx, metal) // svg string
 */
function bell(ctx, m) {
  const { p } = ctx
  let out = glow(ctx, 0, 0, 100, p.accent, 0.35)
  for (let i = 1; i <= 2; i++) out += strokePath(`M${-50 - i * 12},${-10 + i * 6}Q${-60 - i * 14},10 ${-48 - i * 12},30M${50 + i * 12},${-10 + i * 6}Q${60 + i * 14},10 ${48 + i * 12},30`, p.accent, 2, `opacity="${0.7 - i * 0.2}"`)
  out += gem(ctx, [[-12, -62], [12, -62], [10, -52], [-10, -52]], m, 0.5) + circle(0, -66, 7, 'none', `stroke="${m[1]}" stroke-width="3.4"`)
  out += path('M-34,36C-34,6 -26,-18 -20,-36C-16,-50 16,-50 20,-36C26,-18 34,6 34,36Z', lin(ctx, [m[0], m[1], m[2], darken(m[2], 0.3)], 0.05, 0, 0.95, 0.4))
  out += path('M-26,36C-26,10 -20,-14 -14,-34C-10,-30 -12,-4 -16,36Z', '#ffffff', 'opacity=".35"')
  out += gem(ctx, [[-40, 36], [40, 36], [42, 46], [-42, 46]], m, 0.5)
  out += strokePath('M-30,-8C-12,-2 12,-2 30,-8M-33,14C-12,20 12,20 33,14', m[2], 2, 'opacity=".6"')
  out += ellipse(0, 52, 9, 6, m[1]) + circle(-2, 50, 2.4, m[0], 'opacity=".8"')
  return out
}

/**
 * Near-pure function. Chalice: faceted bowl, stem with a knob, flared foot, gems and a column of light from the liquid.
 *
 * @example objects.chalice(ctx, metal) // svg string
 */
function chalice(ctx, m) {
  const { p, rng } = ctx
  let out = glow(ctx, 0, -50, 90, p.accent, 0.55) + path(poly([[-24, -44], [24, -44], [34, -110], [-34, -110]]), lin(ctx, [`${p.accent}@0.5`, `${p.accent}@0`], 0, 1, 0, 0), 'opacity=".75"')
  out += path('M-34,-44C-34,-10 -18,6 0,6C18,6 34,-10 34,-44Z', lin(ctx, [m[0], m[1], m[2]], 0.05, 0, 0.95, 1))
  out += path('M-26,-40C-24,-16 -14,-2 -4,2C-12,-10 -16,-24 -18,-40Z', '#ffffff', 'opacity=".4"')
  out += ellipse(0, -44, 34, 8, m[2]) + ellipse(0, -45, 30, 6, lin(ctx, [lighten(p.accent, 0.5), p.accent], 0, 0, 0, 1)) + ellipse(0, -46, 20, 3, '#ffffff', 'opacity=".6"')
  out += gem(ctx, [[-4, 6], [4, 6], [3, 40], [-3, 40]], m, 0.5) + ellipse(0, 22, 11, 5, m[1]) + ellipse(0, 21, 9, 3.4, m[0])
  out += path('M-28,54C-28,44 -14,40 0,40C14,40 28,44 28,54Z', lin(ctx, m, 0.1, 0, 0.9, 1))
  for (const x of [-18, 0, 18]) out += circle(x, -22 + Math.abs(x) * 0.5, 3.6, p.accent) + circle(x - 1, -23 + Math.abs(x) * 0.5, 1.2, '#ffffff')
  for (let i = 0; i < 10; i++) out += glow(ctx, rng.range(-26, 26), rng.range(-110, -50), rng.range(2.5, 5), '#ffffff', 0.9)
  return out
}

/**
 * Near-pure function. Hand mirror: ornate oval frame, glass with glints and a faint reflection, short handle.
 *
 * @example objects.mirror(ctx, metal) // svg string
 */
function mirror(ctx, m) {
  const { p } = ctx
  let out = glow(ctx, 0, -10, 90, p.accent, 0.4)
  out += path(ribbon([[0, 36], [0, 60], [0, 80]], [10, 8, 12]), lin(ctx, m, 0.1, 0, 0.9, 1)) + circle(0, 82, 7, m[1]) + circle(-1.4, 80.6, 2, m[0])
  out += ellipse(0, -12, 44, 56, lin(ctx, m, 0.1, 0, 0.9, 1)) + ellipse(0, -12, 44, 56, 'none', `stroke="${m[0]}" stroke-width="1.4" opacity=".8"`)
  out += ellipse(0, -12, 36, 48, lin(ctx, [m[2], darken(m[2], 0.4)], 0, 0, 0, 1))
  out += ellipse(0, -12, 33, 45, lin(ctx, [lighten(p.light, 0.5), mix(p.light, p.mid, 0.5), mix(p.mid, p.dark, 0.5)], 0.2, 0, 0.8, 1))
  out += path('M-24,-38C-12,-52 10,-52 22,-40L8,-6Z', '#ffffff', 'opacity=".35"') + path('M-30,-10L-20,-30L-16,-26L-26,-6Z', '#ffffff', 'opacity=".4"')
  out += path('M6,10C12,0 20,0 24,8C20,16 12,20 6,10Z', p.accent, 'opacity=".35"')
  for (const [x, y] of [[0, -68], [-42, -12], [42, -12], [-30, 30], [30, 30]]) out += circle(x, y, 4.4, p.accent) + circle(x - 1, y - 1, 1.4, '#ffffff') + circle(x, y, 4.4, 'none', `stroke="${m[2]}" stroke-width="1"`)
  return out + glint(ctx, 18, -44, 4, '#ffffff')
}

/**
 * Near-pure function. Crown: five-point band with jewels, lining and a velvet rim.
 *
 * @example objects.crownRelic(ctx, metal) // svg string
 */
function crownRelic(ctx, m) {
  const { p } = ctx
  let out = glow(ctx, 0, -10, 100, p.accent, 0.5)
  out += ellipse(0, 6, 50, 12, darken(p.dark, 0.1))
  out += gem(ctx, [[-48, 10], [-54, -34], [-30, -10], [-16, -48], [0, -12], [16, -48], [30, -10], [54, -34], [48, 10]], m, 0.55)
  out += gem(ctx, [[-48, 10], [48, 10], [44, 36], [-44, 36]], m, 0.5)
  for (const [x, y] of [[-54, -38], [-16, -52], [16, -52], [54, -38]]) out += glow(ctx, x, y, 12, p.accent, 0.9) + circle(x, y, 4.6, lighten(p.accent, 0.3))
  for (const [x, c] of [[-26, p.accent], [0, '#ff5a6a'], [26, p.accent]]) out += circle(x, 23, 7, c) + circle(x - 2, 21, 2.2, '#ffffff', 'opacity=".85"') + circle(x, 23, 7, 'none', `stroke="${m[2]}" stroke-width="1.2"`)
  out += ellipse(0, 36, 44, 6, lin(ctx, [m[1], m[2]], 0, 0, 0, 1))
  return out
}

/**
 * Near-pure function. Orb: glass sphere with a swirl of light inside, highlight and a clawed stand.
 *
 * @example objects.orb(ctx, metal) // svg string
 */
function orb(ctx, m) {
  const { p } = ctx
  let out = glow(ctx, 0, -14, 100, p.accent, 0.6)
  for (const s of [-1, 1]) out += strokePath(`M${s * 24},46C${s * 46},34 ${s * 46},12 ${s * 34},4`, m[1], 4.4) + strokePath(`M${s * 24},46C${s * 46},34 ${s * 46},12 ${s * 34},4`, m[0], 1.2, 'opacity=".7"')
  out += gem(ctx, [[-24, 34], [24, 34], [34, 56], [-34, 56]], m, 0.5) + ellipse(0, 56, 36, 6, m[2])
  out += circle(0, -14, 42, rad(ctx, [`${lighten(p.light, 0.6)}@0.95`, [0.5, `${p.accent}@0.85`], `${darken(p.dark, 0.1)}@0.95`], -12, -28, 58))
  out += swirl(ctx, 0, -14, { arms: 3, turns: 0.9, r0: 4, r1: 32, squash: 0.95, width: 10, colors: ['#ffffff', p.light], opacity: 0.55 })
  out += circle(0, -14, 42, 'none', `stroke="${p.light}" stroke-width="1.6" opacity=".9"`)
  out += path('M-26,-36C-16,-50 6,-52 18,-46C0,-44 -14,-38 -22,-26Z', '#ffffff', 'opacity=".75"') + circle(24, 8, 3, '#ffffff', 'opacity=".6"')
  return out + sparks(ctx, 0, -14, 12, 48, 80, p.accent)
}

/**
 * Near-pure function. Hourglass: two plates, pillars, glass bulbs with glowing sand and a thin falling stream.
 *
 * @example objects.hourglass(ctx, metal) // svg string
 */
function hourglass(ctx, m) {
  const { p } = ctx
  let out = glow(ctx, 0, 0, 90, p.accent, 0.4)
  const glass = 'M-26,-52C-26,-20 -4,-8 -3,0C-4,8 -26,20 -26,52L26,52C26,20 4,8 3,0C4,-8 26,-20 26,-52Z'
  out += path(glass, lin(ctx, [`${p.light}@0.55`, `${p.light}@0.15`], 0.1, 0, 0.9, 1)) + path(glass, 'none', `stroke="${lighten(p.light, 0.5)}" stroke-width="1.4" opacity=".8"`)
  out += path('M-16,-36C-14,-24 -6,-16 0,-12C6,-16 14,-24 16,-36Z', p.accent) + path('M-20,52C-18,40 -8,32 0,30C8,32 18,40 20,52Z', p.accent) + strokePath('M0,-12V30', p.accent, 1.8)
  out += glow(ctx, 0, 40, 26, p.accent, 0.5) + path('M-20,-46C-18,-24 -12,-14 -10,-6', 'none', 'stroke="#fff" stroke-width="2" opacity=".5"')
  for (const s of [-1, 1]) out += gem(ctx, [[s * 30 - 3, -54], [s * 30 + 3, -54], [s * 30 + 3, 54], [s * 30 - 3, 54]], m, 0.5)
  out += gem(ctx, [[-38, -62], [38, -62], [38, -52], [-38, -52]], m, 0.55) + gem(ctx, [[-38, 52], [38, 52], [38, 62], [-38, 62]], m, 0.45)
  return out
}

/**
 * Near-pure function. War horn: a curved horn that flares at the bell, brass bands and carved glowing marks.
 *
 * @example objects.horn(ctx, metal) // svg string
 */
function horn(ctx, m) {
  const { p } = ctx
  const pts = bezierPoints([-78, 34], [-60, -26], [10, -50], [78, -26], 14)
  const ws = pts.map((_, i) => 6 + (i / 13) ** 2.2 * 40)
  let out = glow(ctx, 0, -10, 100, p.accent, 0.4)
  out += path(ribbon(pts, ws), lin(ctx, [lighten(WOODEN[0], 0.4), '#f0e2c0', '#b8a47c', '#6a5838'], 0, 0, 0.3, 1))
  out += strokePath(smooth(pts.slice(1, 13)), '#ffffff', 2, 'opacity=".35"')
  for (const i of [3, 8, 12]) {
    const [x, y] = pts[i]
    out += `<g ${xf(x, y, ((Math.atan2(pts[i + 1][1] - pts[i - 1][1], pts[i + 1][0] - pts[i - 1][0]) * 180) / Math.PI) + 90)}>${gem(ctx, [[-ws[i] / 2 - 2, -3], [ws[i] / 2 + 2, -3], [ws[i] / 2 + 2, 3], [-ws[i] / 2 - 2, 3]], m, 0.55)}</g>`
  }
  out += ellipse(pts[13][0], pts[13][1], 8, ws[13] / 2, darken(WOODEN[2], 0.2), `transform="rotate(30 ${n(pts[13][0])} ${n(pts[13][1])})"`)
  for (let i = 0; i < 4; i++) out += circle(pts[5 + i][0] - 2, pts[5 + i][1] + 4, 1.8, p.accent) + glow(ctx, pts[5 + i][0] - 2, pts[5 + i][1] + 4, 7, p.accent, 0.8)
  out += strokePath(`M${n(pts[3][0])},${n(pts[3][1] + 4)}C-30,40 30,40 ${n(pts[10][0])},${n(pts[10][1] + 10)}`, m[1], 2.4, 'opacity=".9"')
  return out
}

const OBJECTS = { lantern, compass, harpoon, bell, chalice, mirror, crown: crownRelic, orb, hourglass, horn }
const OBJECT_NAMES = Object.keys(OBJECTS)
const NAME_WORDS = { cup: 'chalice', goblet: 'chalice', grail: 'chalice', glass: 'hourglass', lamp: 'lantern', torch: 'lantern', gong: 'bell', spear: 'harpoon' }

/**
 * Pure function. Picks the relic object from the card name's words (exact object names and a few synonyms), else from a seed.
 *
 * @param {string} name
 * @param {number} pick - integer from the card RNG
 * @example pickRelic('Brass Lantern', 3) // 'lantern'
 * @example pickRelic('Odd Thing', 12) // OBJECT_NAMES[12 % 10] = 'mirror'
 */
export function pickRelic(name, pick) {
  for (const w of String(name || '').toLowerCase().split(/[^a-z]+/)) {
    if (OBJECTS[w]) return w
    if (NAME_WORDS[w]) return NAME_WORDS[w]
  }
  return OBJECT_NAMES[pick % OBJECT_NAMES.length]
}

/**
 * Near-pure function. Relic art: spotlight, plinth, soft shadow and the chosen object hovering above it.
 *
 * @example drawRelic(ctx, {name: 'Tide Bell', type: 'relic'}, scene) // svg string
 */
export function drawRelic(ctx, card) {
  const { p, rng } = ctx
  const kind = pickRelic(card.name, rng.int(0, 99))
  const stone = [mix(p.light, p.mid, 0.5), mix(p.mid, p.dark, 0.4), darken(p.dark, 0.3)]
  let out = path(poly([[CX - 16, 0], [CX + 16, 0], [CX + 96, GROUND], [CX - 96, GROUND]]), lin(ctx, [`${p.light}@0.4`, `${p.light}@0`], 0, 0, 0, 1), 'opacity=".7"')
  out += glow(ctx, CX, CY + 6, 120, darken(p.dark, 0.35), 0.6) + glow(ctx, CX, CY + 10, 130, p.accent, 0.35)
  out += ellipse(CX, GROUND + 10, 74, 16, darken(p.dark, 0.3)) + ellipse(CX, GROUND + 6, 74, 16, lin(ctx, stone, 0, 0, 0, 1)) + ellipse(CX, GROUND + 4, 62, 11, mix(p.mid, p.light, 0.3))
  out += ellipse(CX, GROUND + 4, 62, 11, 'none', `stroke="${p.accent}" stroke-width="1.4" opacity=".8"`) + ellipse(CX, GROUND + 3, 40, 7, p.accent, 'opacity=".35"')
  out += ellipse(CX, GROUND - 2, 34, 5, '#000', 'opacity=".4"')
  out += `<g ${xf(CX, CY - 4, 0, 1.05)}>${OBJECTS[kind](ctx, metalOf(ctx.code))}</g>`
  out += sparks(ctx, CX, CY, 18, 70, 130, p.light)
  return out + glint(ctx, CX + 62, CY - 56, 4, '#ffffff')
}

export { OBJECT_NAMES }
