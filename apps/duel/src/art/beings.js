/**
 * Standing figures and monsters: golem, spirit, imp, shaman, wyrm. Each drawer returns a creature spec (see creatures.js).
 */
import {
  n, mix, lighten, darken, path, strokePath, circle, ellipse, poly, smooth, ribbon, bezierPoints,
  lin, glow, body, gem, xf,
} from './kit.js'
import { coatOf, eye, wingPair, spear, staff, STEEL, IVORY, WOOD, scarfCols } from './gear.js'

const TAU = Math.PI * 2

// ---------------------------------------------------------------------------------------------- golem

/**
 * Pure function. Surface colours and crack colour of a golem for a faction: ice, magma rock, obsidian, mossy stone, wet slate, brass.
 *
 * @returns {{cols:string[], crack:string}}
 * @example golemSurface('E').crack // '#ff7a1a'
 */
function golemSurface(code, p) {
  const table = {
    F: { cols: ['#d4f0ff', '#5eaee6', '#1d4f8f'], crack: '#bff3ff' },
    T: { cols: ['#7ab8d8', '#2f78a4', '#0f3652'], crack: '#5af0e0' },
    A: { cols: ['#8a6ab8', '#32205e', '#0a0516'], crack: p.accent },
    E: { cols: ['#8a5038', '#3a1a10', '#120604'], crack: '#ff7a1a' },
    K: { cols: ['#9ab898', '#516e56', '#1e2e22'], crack: p.accent },
    N: { cols: ['#f0d890', '#a8843a', '#40300c'], crack: p.accent },
  }
  return table[code] || table.N
}

/**
 * Near-pure function. Golem: blocky faceted figure of ice, rock, obsidian, moss, slate or brass, with glowing cracks and core.
 *
 * @example drawGolem(ctx) // creature spec
 */
export function drawGolem(ctx) {
  const { p, rng } = ctx
  const { cols, crack } = golemSurface(ctx.code, p)
  const dark = cols.map((x) => darken(x, 0.2))
  let out = ''
  const foot = (s) => gem(ctx, [[s * 6, 0], [s * 34, 0], [s * 34, -12], [s * 6, -14]], cols, 0.4)
  out += foot(-1) + foot(1)
  out += gem(ctx, [[-30, -10], [-6, -10], [-8, -44], [-28, -46]], cols, 0.45) + gem(ctx, [[6, -10], [30, -10], [28, -46], [8, -44]], dark, 0.45)
  out += gem(ctx, [[-32, -40], [32, -40], [28, -56], [-28, -56]], cols, 0.45)
  const arm = (s, shade) => gem(ctx, [[s * 38, -104], [s * 60, -96], [s * 64, -50], [s * 40, -48]], shade, 0.45) + gem(ctx, [[s * 38, -52], [s * 66, -50], [s * 70, -24], [s * 52, -16], [s * 34, -28]], shade, 0.4)
  out += arm(-1, cols) + arm(1, dark)
  out += gem(ctx, [[-40, -108], [40, -108], [48, -80], [32, -52], [-32, -52], [-48, -80]], cols, 0.5)
  out += gem(ctx, [[-22, -100], [22, -100], [26, -78], [8, -60], [-8, -60], [-26, -78]], cols, 0.62, '')
  const sh = (s) => gem(ctx, [[s * 30, -118], [s * 52, -116], [s * 62, -100], [s * 50, -88], [s * 30, -92]], s < 0 ? cols : dark, 0.5)
  out += sh(-1) + sh(1)
  out += gem(ctx, [[-15, -132], [15, -132], [18, -108], [-18, -108]], cols, 0.5)
  out += path(poly([[-12, -121], [12, -121], [10, -117], [-10, -117]]), crack) + glow(ctx, 0, -119, 14, crack, 0.7)
  out += glow(ctx, 0, -80, 36, crack, 0.7) + circle(0, -80, 7, lighten(crack, 0.5)) + circle(0, -80, 11, 'none', `stroke="${crack}" stroke-width="1.6" opacity=".8"`)
  for (let i = 0; i < 4; i++) {
    const x = rng.range(-26, 26)
    const y = -rng.range(60, 100)
    const pts = [[x, y]]
    for (let k = 0; k < 4; k++) pts.push([pts[k][0] + rng.range(-8, 8), pts[k][1] + rng.range(5, 12)])
    out += strokePath(poly(pts, false), crack, 1.4, 'opacity=".85"')
  }
  if (ctx.code === 'F') for (const s of [-1, 1]) out += gem(ctx, [[s * 40, -112], [s * 44, -140], [s * 52, -112]], ['#ffffff', '#bfeaff', '#4a90c8'], 0.6) + gem(ctx, [[s * 52, -108], [s * 62, -132], [s * 60, -104]], ['#ffffff', '#bfeaff', '#4a90c8'], 0.6)
  if (ctx.code === 'K') {
    for (let i = 0; i < 9; i++) out += circle(rng.range(-52, 52), -rng.range(84, 118), rng.range(3, 7), i % 2 ? '#5ea84a' : '#3a8a3a', 'opacity=".95"')
    for (const s of [-1, 1]) out += strokePath(`M${n(s * 50)},-96q${n(s * 6)},20 ${n(-s * 2)},44`, '#4aa04a', 2.4) + path(`M${n(s * 52)},-60q${n(s * 10)},-4 ${n(s * 12)},-12q${n(-s * 8)},2 ${n(-s * 12)},12Z`, '#7ac85a')
  }
  if (ctx.code === 'T') for (let i = 0; i < 7; i++) out += path(`M${n(rng.range(-50, 50))},${n(-rng.range(20, 90))}q-2,5 0,9q2,-4 0,-9Z`, '#aef3ff', 'opacity=".8"')
  if (ctx.code === 'N') for (const [x, y] of [[-34, -100], [34, -100], [-24, -56], [24, -56]]) out += circle(x, y, 2.2, '#4a3410') + circle(x - 0.6, y - 0.6, 0.8, '#fff0b0')
  return { inner: out, scale: 1.12, half: 66, height: 132, head: [0, -120], mouth: [0, -112], shoulder: [-34, -100], wingsDrawn: false, biped: true }
}

// ---------------------------------------------------------------------------------------------- spirit

/**
 * Near-pure function. Spirit: a floating hooded wisp in three glowing layers, hollow eyes, trailing arms and orbiting motes.
 *
 * @example drawSpirit(ctx) // creature spec
 */
export function drawSpirit(ctx) {
  const { p, rng } = ctx
  const shape = (w, h, y) => smooth([[0, y - h], [w * 0.55, y - h * 0.86], [w, y - h * 0.5], [w * 0.8, y - h * 0.14], [w * 0.5, y + 6], [w * 0.22, y - 6], [0, y + 8], [-w * 0.22, y - 6], [-w * 0.5, y + 6], [-w * 0.8, y - h * 0.14], [-w, y - h * 0.5], [-w * 0.55, y - h * 0.86]], true)
  let out = glow(ctx, 0, -70, 120, p.accent, 0.45)
  out += path(shape(52, 120, -6), p.accent, 'opacity=".2"')
  out += path(shape(42, 112, -8), lin(ctx, [`${p.light}@0.55`, `${p.accent}@0.3`, `${p.mid}@0.0`], 0.2, 0, 0.8, 1))
  for (const s of [-1, 1]) {
    const arm = bezierPoints([s * 26, -80], [s * 52, -78], [s * 62, -50], [s * 50, -28], 9)
    out += path(ribbon(arm, arm.map((_, i) => 12 * (1 - i / 8) + 1)), lin(ctx, [`${p.light}@0.7`, `${p.accent}@0.05`], 0, 0, 0, 1))
  }
  out += body(ctx, shape(34, 104, -10), [lighten(p.light, 0.65), lighten(p.light, 0.2), mix(p.mid, p.light, 0.3)], lighten(p.light, 0.8))
  out += path(shape(20, 70, -22), '#ffffff', 'opacity=".5"')
  out += ellipse(0, -84, 17, 15, darken(p.dark, 0.2), 'opacity=".9"')
  for (const s of [-1, 1]) out += glow(ctx, s * 7, -86, 11, p.accent, 0.9) + ellipse(s * 7, -86, 3, 4.6, '#ffffff') + ellipse(s * 7, -86, 1.4, 2.6, p.accent)
  out += strokePath('M-5,-74q5,4 10,0', p.accent, 1.4, 'opacity=".8"')
  for (let i = 0; i < 12; i++) {
    const a = rng.range(0, TAU)
    const r = rng.range(46, 76)
    const x = Math.cos(a) * r
    const y = -66 + Math.sin(a) * r * 0.85
    out += glow(ctx, x, y, rng.range(5, 9), p.accent, 0.8) + circle(x, y, rng.range(0.9, 1.8), '#ffffff')
  }
  return { inner: out, scale: 1.05, half: 50, height: 122, lift: 14, head: [0, -90], mouth: [0, -74], shoulder: [0, -80], flyer: true, wingsDrawn: false }
}

// ---------------------------------------------------------------------------------------------- imp

/**
 * Near-pure function. Imp: hunched horned goblin with bat wings, a spade tail and a grin; carries a spear or torch.
 *
 * @param {object} gear - flags from gearFlags (spear, crown, scarf)
 * @example drawImp(ctx, {spear: true}) // creature spec
 */
export function drawImp(ctx, gear) {
  const { p, rng } = ctx
  const skin = ctx.code === 'E' ? ['#ff8a5a', '#c8321c', '#5a1208'] : ctx.code === 'K' ? ['#b8f070', '#4fa040', '#14401c'] : [lighten(p.mid, 0.35), p.mid, darken(p.dark, 0.05)]
  let out = ''
  const tail = bezierPoints([-16, -14], [-40, -6], [-46, -34], [-60, -46], 9)
  out += body(ctx, ribbon(tail, tail.map((_, i) => 6 * (1 - i / 9) + 1.4)), skin)
  out += body(ctx, 'M-60,-46L-70,-52L-62,-38L-52,-36Z', skin)
  out += wingPair(ctx, [-2, -52], 0.8, skin.map((x) => mix(x, p.dark, 0.2)))
  out += body(ctx, ribbon([[-6, -20], [-12, -10], [-12, 0]], [14, 9, 8]), skin) + body(ctx, ribbon([[10, -20], [16, -10], [24, 0]], [14, 9, 8]), skin)
  out += path('M-14,0l-4,2l6,0M-8,0l-1,3l5,-1M20,0l-2,3l6,0M26,0l0,3l5,-2', '#f4f0e0', 'opacity=".9"')
  out += body(ctx, 'M-18,-20C-22,-46 -6,-60 8,-56C26,-52 28,-32 22,-14C20,-4 14,-2 6,-2L-10,-2C-16,-4 -18,-12 -18,-20Z', skin)
  out += path('M14,-52C26,-46 26,-28 20,-14C14,-18 12,-34 14,-52Z', lighten(skin[0], 0.4), 'opacity=".5"')
  const hold = gear.spear
  if (hold) out += spear(ctx, 30, 0, 42, -112)
  else out += strokePath('M38,-6L38,-56', WOOD[2], 3.4) + path('M38,-56c-8,-8 -4,-18 0,-24c4,6 8,16 0,24Z', '#ff9a30') + glow(ctx, 38, -66, 22, '#ffb040', 0.7)
  out += body(ctx, ribbon([[16, -44], [28, -50], [38, -44]], [8, 6, 6]), skin)
  out += circle(38, -44, 4.4, skin[1])
  out += body(ctx, 'M-2,-70C-22,-72 -28,-84 -24,-90C-14,-84 -6,-82 4,-82Z', skin, '')
  out += body(ctx, 'M20,-76C14,-96 8,-102 2,-104C0,-92 2,-82 6,-76Z', STEEL.map((x, i) => [IVORY[0], IVORY[1], IVORY[2]][i]), '')
  out += body(ctx, 'M28,-72C32,-90 38,-98 44,-100C44,-88 40,-78 36,-72Z', IVORY, '')
  out += body(ctx, 'M12,-84C-2,-84 -4,-62 8,-56C20,-50 34,-56 32,-70C30,-80 22,-84 12,-84Z', skin)
  out += path('M6,-58C12,-52 26,-52 30,-60C26,-50 12,-46 6,-58Z', '#1a0a0a')
  for (let i = 0; i < 4; i++) out += path(poly([[9 + i * 5, -56], [11 + i * 5, -50.5], [13 + i * 5, -56]]), '#ffffff')
  out += glow(ctx, 21, -70, 9, '#ffe24a', 0.8) + glow(ctx, 8, -70, 9, '#ffe24a', 0.8)
  out += path('M16,-72l8,-2l-1,5l-6,0Z', '#ffe24a') + path('M3,-72l8,-1l-1,5l-6,0Z', '#ffe24a') + path('M19,-71l1.5,0l0,3l-1.5,0Z', '#10080a') + path('M6,-70l1.5,0l0,3l-1.5,0Z', '#10080a')
  if (gear.crown) out += path('M4,-84L6,-94L10,-88L14,-96L18,-88L22,-94L24,-84Z', '#f0c040')
  return { inner: out, scale: 1.45, half: 50, height: 104, head: [14, -96], mouth: [20, -54], shoulder: [-2, -52], wingsDrawn: true, biped: true }
}

// ---------------------------------------------------------------------------------------------- shaman

/**
 * Near-pure function. Shaman: tall hooded robe, glowing eyes in the hood, a pale bird-skull mask, feathers and a staff.
 *
 * @example drawShaman(ctx) // creature spec
 */
export function drawShaman(ctx) {
  const { p, rng } = ctx
  const c = coatOf(ctx.code)
  const cols = [lighten(p.mid, 0.2), mix(p.mid, p.dark, 0.5), darken(p.dark, 0.1)]
  const trim = scarfCols(ctx.code)
  let out = staff(ctx, 44, 0, 130)
  out += body(ctx, 'M-32,0C-36,-30 -26,-64 -12,-84C-6,-98 18,-100 26,-86C38,-66 48,-30 44,0Z', cols)
  out += path('M44,0C48,-30 38,-66 26,-86C20,-70 30,-30 30,0Z', darken(cols[2], 0.3), 'opacity=".45"')
  out += path('M-32,-4C-10,2 24,2 44,-4L44,0L-32,0Z', trim[1])
  for (let i = 0; i < 6; i++) out += circle(-24 + i * 11, -3, 1.8, trim[0])
  out += strokePath('M-14,-64C4,-56 24,-60 36,-70', trim[1], 3)
  for (let i = 0; i < 5; i++) out += circle(-14 + i * 12, -62 + Math.sin(i * 1.2) * 3 - (i > 2 ? 4 : 0), 2.6, p.accent) + glow(ctx, -14 + i * 12, -62, 6, p.accent, 0.3)
  out += body(ctx, ribbon([[28, -70], [38, -60], [44, -52]], [12, 9, 8]), cols)
  out += circle(44, -52, 4.4, c.belly[1])
  out += ellipse(10, -82, 15, 17, '#07070c')
  out += glow(ctx, 14, -84, 14, p.accent, 0.5)
  for (const s of [2, 14]) out += ellipse(s + 4, -86, 2.6, 3.6, p.accent) + ellipse(s + 4, -86, 1.1, 1.6, '#ffffff')
  out += body(ctx, 'M18,-90C34,-86 44,-80 48,-74C40,-74 28,-74 18,-72Z', IVORY, '#ffffff')
  out += path('M20,-86C34,-82 42,-78 46,-75', '#6a5a38', 'opacity=".5"')
  for (let i = 0; i < 3; i++) {
    const a = -0.5 + i * 0.5
    out += body(ctx, `M0,-94q${n(Math.sin(a) * 30 - 6)},${n(-34 - i * 2)} ${n(Math.sin(a) * 34 - 6)},${n(-44 - i * 4)}q${n(6)},${n(20)} ${n(-Math.sin(a) * 4 + 10)},${n(40)}Z`, [lighten(trim[1], 0.3), trim[1], darken(trim[1], 0.4)], '')
  }
  return { inner: out, scale: 1.05, half: 50, height: 130, head: [10, -96], mouth: [44, -76], shoulder: [0, -70], wingsDrawn: false, biped: true }
}

// ---------------------------------------------------------------------------------------------- wyrm

/**
 * Near-pure function. Breath cloud for a wyrm's open mouth at (0,0) pointing right: flame, frost, shadow mist, spores or spray.
 *
 * @example breath(ctx) // svg string
 */
function breath(ctx) {
  const { p, rng } = ctx
  const palettes = {
    E: ['#fff3b0', '#ffb030', '#ff5a14'], F: ['#ffffff', '#bff3ff', '#6ac0f0'], A: [p.light, p.mid, darken(p.dark, 0.1)],
    K: ['#f4ffb0', p.accent, p.mid], T: ['#ffffff', p.light, p.mid], N: ['#ffffff', p.light, p.accent],
  }
  const cols = palettes[ctx.code] || palettes.N
  let out = glow(ctx, 46, 0, 60, cols[1], 0.5)
  for (let i = 0; i < 9; i++) {
    const r = 5 + i * 2.2
    const x = 6 + i * 6.5
    out += circle(x + rng.range(-3, 3), rng.range(-4, 4) * (i / 4), r, cols[Math.min(2, Math.floor(i / 3))], `opacity="${(0.9 - i * 0.07).toFixed(2)}"`)
  }
  for (let i = 0; i < 8; i++) out += circle(rng.range(10, 70), rng.range(-14, 14), rng.range(0.8, 2), cols[0])
  return out
}

/**
 * Near-pure function. Wyrm: an S-curved sea dragon rising from a coil, horned head with open jaws, spined back, belly plates and faction breath.
 *
 * @param {object} gear - flags (glide handled by wings if present)
 * @param {Set<string>} kws - keyword set; 'glide' adds wings
 * @example drawWyrm(ctx, {}, new Set()) // creature spec
 */
export function drawWyrm(ctx, gear, kws) {
  const { p, rng } = ctx
  const cols = [lighten(p.mid, 0.3), p.mid, darken(p.dark, 0.1)]
  const belly = [lighten(p.light, 0.5), p.light, mix(p.light, p.mid, 0.5)]
  const pts = [[-96, -8], [-66, -2], [-36, -12], [-8, -8], [20, -26], [34, -56], [18, -86], [-2, -108], [14, -128]]
  const ws = [2, 8, 14, 18, 20, 19, 17, 14, 12].map((w) => w * 1.25)
  const normals = pts.map((pt, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len]
  })
  let out = ''
  const wings = kws.has('glide')
  if (wings) out += wingPair(ctx, pts[5], 1.15, cols)
  for (let i = 1; i < pts.length - 1; i++) {
    const [nx, ny] = normals[i]
    const s = (ws[i] / 2 + 12 + rng.range(0, 6)) * (i > 6 ? 0.8 : 1)
    const base = [pts[i][0] - nx * ws[i] * 0.4, pts[i][1] - ny * ws[i] * 0.4]
    out += path(poly([[base[0] + ny * 4, base[1] - nx * 4], [pts[i][0] - nx * s, pts[i][1] - ny * s], [base[0] - ny * 4, base[1] + nx * 4]]), cols[2])
  }
  out += body(ctx, ribbon(pts, ws), cols)
  const front = pts.map(([x, y], i) => [x + normals[i][0] * ws[i] * 0.27, y + normals[i][1] * ws[i] * 0.27])
  out += path(ribbon(front, ws.map((w) => w * 0.42)), lin(ctx, belly, 0, 0, 1, 0), 'opacity=".92"')
  for (let i = 2; i < pts.length - 1; i++) {
    const [nx, ny] = normals[i]
    out += strokePath(`M${n(pts[i][0] + nx * ws[i] * 0.48)},${n(pts[i][1] + ny * ws[i] * 0.48)}L${n(pts[i][0] + nx * ws[i] * 0.06)},${n(pts[i][1] + ny * ws[i] * 0.06)}`, cols[2], 0.9, 'opacity=".45"')
  }
  const head = pts[pts.length - 1]
  out += `<g ${xf(head[0], head[1], -10, 1.25)}>`
  out += `<g ${xf(46, 6)}>${breath(ctx)}</g>`
  out += body(ctx, 'M-4,10C-6,-4 6,-12 30,-10C42,-8 52,-4 56,2L56,5L30,4Z', cols)
  out += body(ctx, 'M2,6C20,8 40,12 50,22C36,20 16,18 -2,16Z', cols.map((x) => darken(x, 0.15)), '')
  out += path('M2,6C20,4 40,5 56,5L50,22C40,12 20,8 2,6Z', '#2a0a10', 'opacity=".6"')
  for (let i = 0; i < 5; i++) out += path(poly([[22 + i * 6, 5], [24 + i * 6, 11], [26 + i * 6, 5]]), '#ffffff') + path(poly([[24 + i * 5, 12], [26 + i * 5, 7], [28 + i * 5, 12]]), '#ffffff')
  out += body(ctx, 'M0,-8C-10,-22 -26,-28 -40,-24C-28,-18 -18,-12 -6,-2Z', cols, '') + body(ctx, 'M6,-9C0,-20 -8,-30 -18,-36C-14,-24 -10,-16 -6,-4Z', belly, '')
  out += eye(ctx, 22, -4, 3.4, p.accent) + ellipse(52, -2, 1.5, 1, '#10080a')
  out += '</g>'
  return { inner: out, scale: 1.02, half: 100, height: 140, head: [head[0] + 20, head[1] - 4], mouth: [head[0] + 50, head[1]], shoulder: pts[5], wingsDrawn: wings, flyer: false }
}

