/**
 * Spring (resource card) art: a wide faction scene with one focal spring in the middle: frozen geyser, fountain,
 * black smoker, lava fountain, living sprout pool, or a stone well. The backdrop scene is drawn by scene.js; this adds the focal point.
 */
import { n, mix, lighten, darken, path, strokePath, circle, ellipse, poly, smooth, ribbon, bezierPoints, lin, rad, glow, gem } from './kit.js'
import { sparks, puffs, pool, rays, glint, TAU } from './fx.js'

const CX = 160
const POOL_Y = 192
const POOL_RX = 88
const POOL_RY = 17
const ICE = ['#ffffff', '#a8e6ff', '#3a86c0']

/**
 * Near-pure function. Water jet: a thin ribbon along an arch from (x0, y0) up to a peak and down to (x1, y1), with a bright core line.
 *
 * @example jet(ctx, 160, 184, 120, 60, 200, ['#bff', '#fff']) // svg string
 */
function jet(ctx, x0, y0, x1, y1, peak, cols, w = 5) {
  const pts = bezierPoints([x0, y0], [x0 + (x1 - x0) * 0.1, peak - 24], [x0 + (x1 - x0) * 0.7, peak - 24], [x1, y1], 16)
  return path(ribbon(pts, pts.map((_, i) => w * Math.sin((i / 15) * Math.PI) ** 0.5 + 0.8)), cols[0], 'opacity=".75"') + strokePath(smooth(pts), cols[1], 1.2, 'opacity=".9"')
}

/**
 * Near-pure function. Frozen geyser: a tall faceted ice fountain with frozen water strands, a steaming pool and ice chunks.
 *
 * @example springs.frost(ctx) // svg string
 */
function frost(ctx) {
  const { p } = ctx
  let out = glow(ctx, CX, 120, 130, p.accent, 0.5) + pool(ctx, CX, POOL_Y, POOL_RX, POOL_RY, [lighten(p.light, 0.3), p.accent, mix(p.mid, p.dark, 0.3)], '#ffffff')
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const dx = s * (22 + k * 20)
    out += jet(ctx, CX, POOL_Y - 28, CX + dx * 1.8, POOL_Y - 2, 96 + k * 20, [`${p.accent}`, '#ffffff'], 4)
  }
  out += gem(ctx, [[CX - 16, POOL_Y - 4], [CX - 10, 100], [CX, 60], [CX + 10, 96], [CX + 16, POOL_Y - 4]], ICE, 0.55)
  out += gem(ctx, [[CX + 14, POOL_Y - 4], [CX + 22, 134], [CX + 34, 116], [CX + 38, POOL_Y - 4]], ICE, 0.45) + gem(ctx, [[CX - 38, POOL_Y - 4], [CX - 30, 128], [CX - 22, 142], [CX - 14, POOL_Y - 4]], ICE, 0.5)
  out += glow(ctx, CX, 90, 26, '#ffffff', 0.9)
  out += puffs(ctx, CX, 52, { count: 6, w: 22, h: 20, rMin: 12, rMax: 24, colors: ['#ffffff', p.light], opacity: 0.5 })
  for (const x of [CX - 96, CX + 94]) out += gem(ctx, [[x - 14, POOL_Y + 8], [x - 6, POOL_Y - 22], [x + 4, POOL_Y - 8], [x + 14, POOL_Y + 8]], ICE, 0.5)
  return out + sparks(ctx, CX, 100, 20, 30, 120, '#ffffff') + glint(ctx, CX, 58, 5, '#ffffff')
}

/**
 * Near-pure function. Fountain: five arcing water jets falling into a pool ringed by splashes.
 *
 * @example springs.tide(ctx) // svg string
 */
function tide(ctx) {
  const { p, rng } = ctx
  let out = glow(ctx, CX, 110, 130, p.accent, 0.35) + pool(ctx, CX, POOL_Y, POOL_RX, POOL_RY, [lighten(p.light, 0.3), p.mid, p.dark], '#ffffff')
  out += gem(ctx, [[CX - 18, POOL_Y - 2], [CX - 12, POOL_Y - 22], [CX + 12, POOL_Y - 22], [CX + 18, POOL_Y - 2]], [lighten(p.mid, 0.3), mix(p.mid, p.dark, 0.5), p.dark], 0.5)
  for (const [dx, peak] of [[-70, 100], [-40, 74], [0, 40], [40, 74], [70, 100]]) out += jet(ctx, CX, POOL_Y - 22, CX + dx * 1.2, POOL_Y, peak, [lighten(p.light, 0.3), '#ffffff'], 6)
  out += glow(ctx, CX, 50, 40, '#ffffff', 0.5)
  for (let i = 0; i < 26; i++) out += circle(CX + rng.range(-100, 100), rng.range(40, 190), rng.range(1, 2.6), '#ffffff', `opacity="${rng.range(0.5, 1).toFixed(2)}"`)
  for (const dx of [-60, -30, 30, 60]) out += ellipse(CX + dx * 1.2, POOL_Y + 1, 14, 3.4, 'none', 'stroke="#ffffff" stroke-width="1.2" opacity=".8"')
  return out
}

/**
 * Near-pure function. Black smoker: a chimney of dark rock on a glowing pool with a rising plume of smoke and tube worms.
 *
 * @example springs.abyss(ctx) // svg string
 */
function abyss(ctx) {
  const { p, rng } = ctx
  const stone = [mix(p.mid, p.light, 0.1), mix(p.dark, p.mid, 0.3), darken(p.dark, 0.3)]
  let out = glow(ctx, CX, 150, 140, p.accent, 0.5) + pool(ctx, CX, POOL_Y, POOL_RX, POOL_RY, [lighten(p.accent, 0.2), p.mid, darken(p.dark, 0.2)], p.accent)
  out += puffs(ctx, CX, 70, { count: 10, w: 26, h: 40, rMin: 14, rMax: 28, colors: [darken(p.dark, 0.2), mix(p.dark, p.mid, 0.2)], opacity: 0.85 })
  out += puffs(ctx, CX - 6, 56, { count: 5, w: 20, h: 26, rMin: 10, rMax: 20, colors: [p.accent], opacity: 0.25 })
  out += gem(ctx, [[CX - 26, POOL_Y], [CX - 14, 140], [CX - 10, 100], [CX + 10, 100], [CX + 16, 140], [CX + 28, POOL_Y]], stone, 0.5)
  out += ellipse(CX, 100, 12, 4, p.accent) + glow(ctx, CX, 100, 30, p.accent, 0.8)
  for (let i = 0; i < 7; i++) {
    const x = CX + rng.range(-84, 84)
    const h = rng.range(8, 20)
    out += strokePath(`M${n(x)},${POOL_Y + 2}q${n(rng.range(-4, 4))},${n(-h / 2)} ${n(rng.range(-3, 3))},${n(-h)}`, '#f4f0ea', 2.4) + circle(x, POOL_Y - h, 2.4, '#ff4a5a')
  }
  for (const x of [CX - 70, CX + 74]) out += gem(ctx, [[x - 10, POOL_Y + 6], [x - 4, POOL_Y - 22], [x + 6, POOL_Y - 6], [x + 12, POOL_Y + 6]], stone, 0.45)
  return out + sparks(ctx, CX, 100, 24, 20, 120, p.light)
}

/**
 * Near-pure function. Lava spring: a bubbling lava pool with a fountain of molten spray and arcing bombs.
 *
 * @example springs.ember(ctx) // svg string
 */
function ember(ctx) {
  const { rng } = ctx
  let out = glow(ctx, CX, 130, 150, '#ff6a14', 0.65) + pool(ctx, CX, POOL_Y, POOL_RX, POOL_RY, ['#fff0a0', '#ff8a24', '#a82008'], '#ffe08a')
  for (const [dx, peak] of [[-70, 90], [-36, 62], [0, 30], [36, 62], [70, 90]]) out += jet(ctx, CX, POOL_Y - 6, CX + dx * 1.3, POOL_Y + 2, peak, ['#ff7a1a', '#ffe27a'], 6)
  out += glow(ctx, CX, 150, 44, '#ffffff', 0.7) + ellipse(CX, POOL_Y - 4, 16, 6, '#ffffff', 'opacity=".9"')
  for (let i = 0; i < 20; i++) {
    const x = CX + rng.range(-90, 90)
    const y = rng.range(30, 170)
    out += glow(ctx, x, y, 8, '#ffb030', 0.7) + circle(x, y, rng.range(1.4, 3.6), i % 3 ? '#ff6a14' : '#ffe27a')
  }
  for (let i = 0; i < 6; i++) out += path(poly([[CX - 92 + i * 36, POOL_Y + 2], [CX - 88 + i * 36, POOL_Y - 10], [CX - 80 + i * 36, POOL_Y + 2]]), '#1a0804')
  return out + puffs(ctx, CX, 30, { count: 5, w: 40, h: 12, rMin: 14, rMax: 26, colors: ['#2a1410', '#4a2418'], opacity: 0.5 })
}

/**
 * Near-pure function. Living spring: a green pool with lily pads and a glowing sprout rising in a column of light.
 *
 * @example springs.kelp(ctx) // svg string
 */
function kelp(ctx) {
  const { p, rng } = ctx
  let out = path(poly([[CX - 26, 0], [CX + 26, 0], [CX + 70, POOL_Y], [CX - 70, POOL_Y]]), lin(ctx, [`${p.accent}@0.45`, `${p.accent}@0`], 0, 0, 0, 1), 'opacity=".8"')
  out += glow(ctx, CX, 130, 130, p.accent, 0.5) + pool(ctx, CX, POOL_Y, POOL_RX, POOL_RY, [lighten(p.light, 0.2), mix(p.mid, p.light, 0.3), darken(p.mid, 0.2)], p.light)
  for (const [dx, dy, r] of [[-60, 2, 12], [-30, 6, 9], [50, 3, 13], [74, 5, 8], [24, 7, 7]]) out += `<g>${ellipse(CX + dx, POOL_Y + dy, r, r * 0.38, p.mid)}${ellipse(CX + dx - 1, POOL_Y + dy - 1, r * 0.8, r * 0.28, lighten(p.mid, 0.3))}</g>`
  const stem = bezierPoints([CX, POOL_Y], [CX - 10, 160], [CX + 10, 120], [CX + 2, 88], 12)
  out += path(ribbon(stem, stem.map((_, i) => 9 * (1 - i / 11) + 2)), lin(ctx, [lighten(p.mid, 0.3), p.mid, darken(p.dark, 0.1)], 0, 0, 1, 0))
  for (const [t, s] of [[0.35, -1], [0.55, 1], [0.7, -1]]) {
    const [x, y] = stem[Math.round(t * 11)]
    out += `<path d="M${n(x)},${n(y)}C${n(x + s * 20)},${n(y - 24)} ${n(x + s * 46)},${n(y - 14)} ${n(x + s * 50)},${n(y - 2)}C${n(x + s * 30)},${n(y + 4)} ${n(x + s * 10)},${n(y + 2)} ${n(x)},${n(y)}Z" fill="${lin(ctx, [p.light, p.mid, darken(p.dark, 0.1)], 0, 0, 1, 1)}"/>`
  }
  out += glow(ctx, CX + 2, 84, 40, '#ffffff', 0.9) + circle(CX + 2, 84, 11, rad(ctx, ['#ffffff', p.accent, p.mid], CX, 80, 14)) + rays(ctx, CX + 2, 84, 10, 12, 36, '#ffffff', 0.6)
  for (let i = 0; i < 34; i++) out += glow(ctx, CX + rng.range(-100, 100), rng.range(30, 190), rng.range(3, 6), p.accent, 0.8)
  return out
}

/**
 * Near-pure function. Stone well: a ring of cut stones around glowing water with a column of light and rays.
 *
 * @example springs.neutral(ctx) // svg string
 */
function neutral(ctx) {
  const { p, rng } = ctx
  const stone = [mix(p.light, p.mid, 0.4), p.mid, darken(p.dark, 0.1)]
  let out = path(poly([[CX - 30, 0], [CX + 30, 0], [CX + 60, POOL_Y], [CX - 60, POOL_Y]]), lin(ctx, [`${p.light}@0.6`, `${p.light}@0`], 0, 0, 0, 1), 'opacity=".8"')
  out += glow(ctx, CX, 130, 130, p.accent, 0.4) + ellipse(CX, POOL_Y + 8, 90, 20, darken(p.dark, 0.2))
  out += ellipse(CX, POOL_Y + 4, 88, 22, lin(ctx, stone, 0, 0, 0, 1)) + ellipse(CX, POOL_Y, 76, 16, lin(ctx, [lighten(p.light, 0.3), p.accent, mix(p.mid, p.dark, 0.3)], 0, 0, 0, 1))
  out += ellipse(CX, POOL_Y - 1, 76, 16, 'none', `stroke="${p.light}" stroke-width="1.4" opacity=".8"`)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU
    const x = CX + Math.cos(a) * 82
    const y = POOL_Y + 4 + Math.sin(a) * 19
    if (Math.sin(a) > -0.2) out += gem(ctx, [[x - 8, y - 5], [x + 8, y - 5], [x + 8, y + 8], [x - 8, y + 8]], stone, 0.5)
  }
  out += rays(ctx, CX, 100, 14, 10, 90, p.accent, 0.35) + glow(ctx, CX, 110, 36, '#ffffff', 0.8)
  for (let i = 0; i < 22; i++) out += glow(ctx, CX + rng.range(-50, 50), rng.range(30, 180), rng.range(2.5, 5), '#ffffff', 0.9)
  return out + glint(ctx, CX, 70, 5, '#ffffff')
}

const SPRINGS = { F: frost, T: tide, A: abyss, E: ember, K: kelp, N: neutral }

/**
 * Near-pure function. Spring art: the focal spring for the card's faction.
 *
 * @example drawSpring(ctx, {faction: 'T', type: 'spring'}, scene) // svg string
 */
export function drawSpring(ctx) {
  return (SPRINGS[ctx.code] || neutral)(ctx)
}

