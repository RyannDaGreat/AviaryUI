/**
 * Sea creatures: orca, whale, squid, krill swarm and eel. Each drawer returns a creature spec (see creatures.js);
 * all of them float above the ground line (`lift`) and force the underwater backdrop.
 */
import {
  n, mix, lighten, darken, path, strokePath, circle, ellipse, poly, ribbon, bezierPoints, clamp,
  lin, glow, body, xf,
} from './kit.js'
import { coatOf, eye } from './gear.js'

const TAU = Math.PI * 2
const SWARM_SIZE = 14 // small krill around the big one
const SWARM_TRIES = 300 // random placements attempted before giving up on a full swarm
const SWARM_HALF_W = 135
const SWARM_SPACING = 30 // min distance between small krill so none overlap

// ---------------------------------------------------------------------------------------------- orca / whale

/**
 * Near-pure function. Orca (black and white, tall dorsal fin) or whale (broad, long flippers, belly grooves), side view facing right, tilted up.
 *
 * @param {boolean} whale - false for orca
 * @example drawCetacean(ctx, false) // creature spec
 */
export function drawCetacean(ctx, whale) {
  const { p, rng } = ctx
  const c = coatOf(ctx.code)
  const cols = whale ? [mix(p.mid, p.dark, 0.3), darken(p.dark, 0.05), darken(p.dark, 0.4)] : [lighten(darken(c.coat[2], 0.2), 0.3), darken(c.coat[2], 0.3), '#05060a']
  const belly = whale ? [lighten(p.light, 0.4), mix(p.light, p.mid, 0.4), p.mid] : c.belly
  let out = ''
  if (whale) {
    out += body(ctx, 'M40,-10C46,10 34,34 4,50C10,30 14,10 18,-6Z', cols)
    out += body(ctx, 'M92,-14C86,-40 56,-58 20,-58C-20,-58 -56,-44 -78,-24C-90,-30 -100,-46 -114,-52C-108,-38 -106,-26 -110,-18C-112,-6 -100,-14 -88,-12C-60,-6 -20,0 20,0C56,0 84,-2 92,-14Z', cols)
    out += path('M-84,-12C-60,-6 -20,0 20,0C56,0 84,-2 92,-14C80,-20 50,-22 20,-22C-20,-22 -60,-20 -84,-12Z', lin(ctx, [`${belly[1]}@0.85`, `${belly[2]}@0.7`], 0, 0, 0, 1))
    for (let i = 0; i < 6; i++) out += strokePath(`M86,${-14 + i * 0.8}C50,${-18 + i * 3} -10,${-20 + i * 3.6} -70,${-14 + i * 1.6}`, belly[2], 0.9, 'opacity=".5"')
    out += body(ctx, 'M-44,-50C-40,-60 -30,-62 -24,-56C-30,-56 -36,-54 -44,-50Z', cols)
    for (let i = 0; i < 9; i++) out += circle(64 + (i % 3) * 8, -38 + Math.floor(i / 3) * 8, 1.4, lighten(cols[0], 0.3), 'opacity=".6"')
    out += strokePath('M92,-14C74,-14 56,-14 40,-18', cols[2], 1.6, 'opacity=".7"')
    out += eye(ctx, 56, -22, 3)
  } else {
    out += body(ctx, 'M46,-14C54,4 44,20 22,28C28,12 32,-2 34,-14Z', cols)
    out += body(ctx, 'M92,-20C82,-42 56,-54 28,-56C-4,-58 -38,-48 -62,-28C-74,-22 -82,-30 -100,-40C-96,-26 -92,-20 -96,-12C-100,-2 -86,-10 -74,-8C-56,-2 -30,2 0,2C30,2 60,-2 78,-10C86,-13 90,-16 92,-20Z', cols)
    out += path('M-64,-10C-30,-10 10,-14 40,-14C60,-14 78,-14 90,-20C88,-16 84,-12 76,-10C60,-4 30,0 0,0C-30,0 -56,-2 -64,-10Z', lin(ctx, belly, 0.2, 0, 0.8, 1))
    out += path('M-8,-47C-4,-38 -14,-31 -32,-35C-26,-42 -18,-46 -8,-47Z', lighten(cols[1], 0.25), 'opacity=".75"')
    out += body(ctx, 'M0,-54C8,-66 18,-76 26,-86C30,-74 36,-62 38,-52Z', cols)
    out += `<g ${xf(54, -31, -24)}>${ellipse(0, 0, 11, 4.4, '#f8fdff')}</g>`
    out += eye(ctx, 66, -24, 2.6)
    out += strokePath('M90,-20C80,-18 70,-16 62,-18', cols[2], 1.4, 'opacity=".8"')
  }
  if (rng.chance(0.5)) for (let i = 0; i < 5; i++) out += circle(rng.range(-60, 60), rng.range(-30, -5), rng.range(0.8, 1.6), cols[0], 'opacity=".25"')
  const tilt = whale ? -14 : -18
  return { inner: `<g ${xf(0, -36, tilt)}>${out}</g>`, scale: whale ? 1.0 : 1.05, half: 90, height: 70, lift: 54, head: [60, -60], mouth: [80, -52], shoulder: [20, -50], aquatic: true, wingsDrawn: false }
}

// ---------------------------------------------------------------------------------------------- squid

/**
 * Near-pure function. Squid: finned mantle, big eyes, eight curling arms and two long feeding tentacles.
 *
 * @example drawSquid(ctx) // creature spec
 */
export function drawSquid(ctx) {
  const { p, rng } = ctx
  const cols = [lighten(p.mid, 0.5), p.mid, darken(p.dark, 0.1)]
  const sucker = lighten(p.light, 0.5)
  let out = ''
  const arm = (x0, y0, xe, ye, w, phase, long) => {
    const pts = bezierPoints([x0, y0], [x0 + (xe - x0) * 0.1, y0 + 34], [xe - (xe - x0) * 0.4, ye - 36], [xe, ye], 11).map(([x, y], i, a) => [x + Math.sin((i / (a.length - 1)) * TAU * (long ? 1.4 : 1) + phase) * (long ? 8 : 6), y])
    const ws = pts.map((_, i) => w * (1 - i / pts.length) ** 0.8 + 0.8 + (long && i > 8 ? 4 : 0))
    let s = body(ctx, ribbon(pts, ws), cols, '')
    for (let i = 2; i < pts.length - 1; i += 2) s += circle(pts[i][0], pts[i][1], Math.max(0.7, ws[i] * 0.2), sucker, 'opacity=".75"')
    return s
  }
  for (let i = 0; i < 8; i++) {
    const t = (i - 3.5) / 3.5
    out += arm(t * 18, -58, t * 54 + rng.range(-6, 6), -rng.range(1, 10), 9, i * 1.3, false)
  }
  out += arm(-12, -60, -80, -52 + rng.range(-8, 8), 6, 0.5, true) + arm(12, -60, 80, -48 + rng.range(-8, 8), 6, 2, true)
  const mantle = 'M0,-142C16,-126 26,-100 22,-70L-22,-70C-26,-100 -16,-126 0,-142Z'
  out += body(ctx, 'M0,-144C20,-142 34,-126 36,-108C24,-114 12,-112 0,-102Z', cols, '')
  out += body(ctx, 'M0,-144C-20,-142 -34,-126 -36,-108C-24,-114 -12,-112 0,-102Z', cols.map((x) => darken(x, 0.12)), '')
  out += body(ctx, mantle, cols)
  out += ellipse(0, -66, 25, 15, lin(ctx, cols, 0.1, 0, 0.9, 1))
  for (let i = 0; i < 11; i++) {
    const y = -74 - rng.range(0, 56)
    out += circle(rng.range(-12, 12) * (1 - (-y - 70) / 90), y, rng.range(1.2, 2.6), p.accent, `opacity="${rng.range(0.55, 0.95).toFixed(2)}"`)
    if (i % 3 === 0) out += glow(ctx, rng.range(-8, 8), y, 10, p.accent, 0.5)
  }
  out += strokePath('M-6,-128C-8,-110 -10,-90 -10,-72M6,-128C8,-110 10,-90 10,-72', darken(p.dark, 0.1), 1.2, 'opacity=".35"')
  for (const s of [-1, 1]) out += circle(s * 17, -66, 9.4, darken(p.dark, 0.3)) + eye(ctx, s * 17, -66, 7, p.accent) + `<path d="M${n(s * 17 - 5)},-66H${n(s * 17 + 5)}" stroke="#05060a" stroke-width="3" stroke-linecap="round"/>`
  return { inner: out, scale: 1.2, half: 70, height: 142, lift: 4, head: [0, -66], mouth: [0, -52], shoulder: [0, -100], aquatic: true, flyer: false, wingsDrawn: false }
}

// ---------------------------------------------------------------------------------------------- krill

/**
 * Near-pure function. One krill: a curved, segmented body, black eye, antennae, legs and a tail fan; head on the right.
 *
 * @param {number} size - scale (1 is ~65 units long)
 * @param {number} rot - rotation in degrees
 * @param {string[]} cols - [light, mid, dark]
 * @example krillAt(ctx, 0, -60, 1, 0, ['#fff', '#fa8', '#a42']) // svg string
 */
function krillAt(ctx, x, y, size, rot, cols) {
  const { p } = ctx
  const pts = bezierPoints([30, -6], [16, -18], [-10, -16], [-32, 8], 8)
  const widths = [11, 13, 12, 11, 9, 7, 5, 2.5]
  let out = `<g ${xf(x, y, rot, size)}>`
  out += strokePath(`M30,-6c8,-4 14,-12 22,-16M30,-4c10,0 18,-4 26,-2`, cols[0], 0.8, 'opacity=".8"')
  for (let i = 1; i < 7; i++) out += strokePath(`M${n(pts[i][0] - 2)},${n(pts[i][1] + 6)}l-3,7`, cols[1], 1)
  out += body(ctx, ribbon(pts, widths), cols, lighten(cols[0], 0.5))
  for (let i = 1; i < 7; i++) {
    const a = pts[i - 1]
    const b = pts[i + 1]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = (-(b[1] - a[1]) / len) * (widths[i] / 2)
    const ny = ((b[0] - a[0]) / len) * (widths[i] / 2)
    out += strokePath(`M${n(pts[i][0] + nx)},${n(pts[i][1] + ny)}L${n(pts[i][0] - nx)},${n(pts[i][1] - ny)}`, cols[2], 0.8, 'opacity=".45"')
  }
  out += path('M-32,8l-12,-8l4,10l-8,8l14,-4l4,6Z', cols[1], 'opacity=".9"')
  out += circle(32, -4, 3.3, '#0a0a10') + circle(31, -5, 0.9, '#fff')
  for (let i = 2; i < 6; i++) out += circle(pts[i][0], pts[i][1] + 3, 1.1, p.accent, 'opacity=".9"')
  return out + '</g>'
}

/**
 * Near-pure function. Krill swarm: one big krill in front and a spiral stream of small ones around it.
 *
 * @example drawKrill(ctx) // creature spec
 */
export function drawKrill(ctx) {
  const { p, rng } = ctx
  const pink = ctx.code === 'E' ? '#ff8a60' : ctx.code === 'K' ? '#ffd070' : '#ff9ab0'
  const cols = [lighten(mix(p.light, pink, 0.5), 0.3), mix(p.light, pink, 0.6), mix(p.mid, pink, 0.4)]
  let out = glow(ctx, 0, -70, 110, p.accent, 0.35)
  const swarm = []
  for (let tries = 0; tries < SWARM_TRIES && swarm.length < SWARM_SIZE; tries++) {
    const x = rng.range(-SWARM_HALF_W, SWARM_HALF_W)
    const y = rng.range(-150, -14)
    const inHero = ((x / 90) ** 2 + ((y + 64) / 46) ** 2) < 1
    const crowded = swarm.some(([sx, sy]) => Math.hypot(sx - x, sy - y) < SWARM_SPACING)
    if (!inHero && !crowded) swarm.push([x, y, rng.range(-30, 5), rng.range(0.42, 0.62)])
  }
  for (const [x, y, r, s] of swarm) out += krillAt(ctx, x, y, s, r, cols.map((c) => darken(c, 0.1)))
  out += krillAt(ctx, 0, -64, 2.3, -8, cols)
  return { inner: out, scale: 0.95, half: 100, height: 120, lift: 6, head: [60, -80], mouth: [60, -70], shoulder: [0, -70], aquatic: true, wingsDrawn: false, swarm: true }
}

// ---------------------------------------------------------------------------------------------- eel

/**
 * Near-pure function. Eel: a long S-curved body with a finned back, lit belly stripe, open-jawed head. Electric arcs for Tide and Frost, glow spots for Abyss.
 *
 * @example drawEel(ctx) // creature spec
 */
export function drawEel(ctx) {
  const { p, rng } = ctx
  const c = coatOf(ctx.code)
  const cols = [mix(p.mid, p.light, 0.1), mix(p.mid, p.dark, 0.6), darken(p.dark, 0.35)]
  const ph = rng.range(0, TAU)
  const count = 16
  const pts = []
  const ws = []
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1)
    pts.push([-118 + t * 186, -64 + Math.sin(t * TAU * 1.15 + ph) * 26 * (0.45 + t * 0.6)])
    ws.push(3 + 20 * Math.sin(clamp(t * 1.12, 0, 1) * Math.PI * 0.62) ** 0.8)
  }
  let out = ''
  const fin = pts.map(([x, y], i) => [x - 1, y - ws[i] / 2 - 4])
  out += path(ribbon(fin, ws.map((w) => w * 0.28)), lighten(p.light, 0.2), 'opacity=".5"')
  out += body(ctx, ribbon(pts, ws), cols)
  const belly = pts.map(([x, y], i) => [x + 0.8, y + ws[i] * 0.2])
  out += path(ribbon(belly, ws.map((w) => w * 0.4)), lin(ctx, [`${c.belly[1]}@0.6`, `${c.belly[2]}@0.2`], 0, 0, 0, 1), 'opacity=".9"')
  for (let i = 2; i < count - 1; i += 1) out += circle(pts[i][0], pts[i][1] - ws[i] * 0.1, 1.2, p.accent, 'opacity=".85"')
  if (ctx.code === 'A') for (let i = 3; i < count; i += 3) out += glow(ctx, pts[i][0], pts[i][1], 12, p.accent, 0.6)
  if ('TF'.includes(ctx.code)) {
    for (let k = 0; k < 3; k++) {
      const i = 3 + k * 4
      const zig = [[pts[i][0], pts[i][1] - ws[i] / 2]]
      for (let j = 1; j < 5; j++) zig.push([pts[i][0] + rng.range(-10, 10), pts[i][1] - ws[i] / 2 - j * 6])
      out += strokePath(poly(zig, false), '#ffffff', 2.6, 'opacity=".4"') + strokePath(poly(zig, false), p.accent, 1.2)
    }
  }
  const head = pts[count - 1]
  const before = pts[count - 3]
  const ang = (Math.atan2(head[1] - before[1], head[0] - before[0]) * 180) / Math.PI
  out += `<g ${xf(head[0], head[1], ang)}>`
  out += body(ctx, 'M-4,-9C10,-12 22,-9 32,-3L32,0L8,3L-4,9Z', cols)
  out += body(ctx, 'M6,2C16,2 26,6 30,14C20,12 10,12 -2,9Z', cols.map((x) => darken(x, 0.15)), '')
  for (let i = 0; i < 4; i++) out += path(poly([[12 + i * 5, 1], [14 + i * 5, 6], [16 + i * 5, 1]]), '#ffffff')
  out += eye(ctx, 8, -4, 2.6) + '</g>'
  return { inner: out, scale: 1.3, half: 100, height: 70, lift: 40, head, mouth: [head[0] + 28, head[1]], shoulder: [0, -60], aquatic: true, wingsDrawn: false, flyer: true }
}

