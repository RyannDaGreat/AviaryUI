/**
 * Bear, skua and crab. Each drawer returns a creature spec (see creatures.js).
 */
import { n, mix, lighten, darken, path, strokePath, circle, ellipse, poly, smooth, lin, body, xf } from './kit.js'
import { coatOf, eye, wing } from './gear.js'
import { limb } from './beasts.js'

// ---------------------------------------------------------------------------------------------- bear

/**
 * Near-pure function. Bear: broad body with a shoulder hump, thick legs, round ears and a short snout, facing right.
 *
 * @example drawBear(ctx) // creature spec
 */
export function drawBear(ctx) {
  const c = coatOf(ctx.code)
  const pale = 'FTN'.includes(ctx.code)
  const cols = pale ? [lighten(c.coat[0], 0.7), lighten(c.coat[0], 0.4), mix(c.coat[0], c.coat[1], 0.1)] : [lighten(c.coat[0], 0.3), c.coat[0], c.coat[2]]
  const far = cols.map((x) => darken(x, 0.28))
  const dark = '#14161c'
  let out = ''
  out += limb(ctx, [[20, -40], [20, -18], [22, -2]], [22, 17, 15], far, '')
  out += limb(ctx, [[-38, -40], [-42, -18], [-38, -2]], [26, 19, 16], far, '')
  out += body(ctx, smooth([[-70, -48], [-58, -84], [-26, -98], [10, -92], [38, -78], [50, -54], [44, -32], [10, -28], [-30, -28], [-64, -30]], true), cols)
  out += path(smooth([[44, -32], [10, -28], [-30, -28], [-64, -30], [-40, -38], [0, -42], [34, -42]], true), darken(cols[2], 0.1), 'opacity=".4"')
  out += limb(ctx, [[-42, -38], [-48, -16], [-44, -2]], [30, 21, 17], cols)
  out += limb(ctx, [[30, -50], [32, -22], [34, -2]], [24, 18, 16], cols)
  for (const x of [-44, 34]) out += ellipse(x, -1.5, 12, 3.8, cols[2]) + path(poly([[x + 5, -2], [x + 13, 0], [x + 5, 1.5]]), '#e8e2d2')
  const hx = 66
  const hy = -76
  out += body(ctx, smooth([[34, -84], [46, -100], [hx, hy - 16], [hx + 12, hy - 6], [hx + 8, hy + 14], [42, -50]], true), cols)
  out += circle(hx - 13, hy - 16, 7, cols[1]) + circle(hx - 13, hy - 16, 3.8, darken(cols[2], 0.2))
  out += body(ctx, `M${hx + 6},${hy - 6}C${hx + 22},${hy - 8} ${hx + 34},${hy} ${hx + 36},${hy + 6}C${hx + 36},${hy + 12} ${hx + 22},${hy + 16} ${hx + 8},${hy + 14}Z`, cols)
  out += ellipse(hx - 2, hy, 19, 17, lin(ctx, cols, 0.1, 0, 0.9, 1))
  out += circle(hx + 6, hy - 17, 6.5, cols[0]) + circle(hx + 6, hy - 17, 3.4, darken(cols[2], 0.2))
  out += ellipse(hx + 31, hy + 5, 4.6, 3.6, dark) + circle(hx + 30, hy + 4, 1, '#fff')
  out += strokePath(`M${hx + 32},${hy + 9}q-8,6 -18,4`, dark, 1.4)
  out += circle(hx + 10, hy - 4, 3, dark) + circle(hx + 10.8, hy - 4.8, 1, ctx.p.accent) + circle(hx + 9.4, hy - 5.2, 0.7, '#fff')
  return { inner: out, scale: 1.0, half: 80, height: 104, head: [hx, hy - 22], mouth: [hx + 32, hy + 8], shoulder: [-10, -90], wingsDrawn: false }
}

// ---------------------------------------------------------------------------------------------- skua

/**
 * Near-pure function. Skua: a dark seabird mid-flight, wings raised, hooked black bill, facing right. Floats above the ground.
 *
 * @example drawSkua(ctx) // creature spec with lift > 0
 */
export function drawSkua(ctx) {
  const c = coatOf(ctx.code)
  const cols = [lighten(c.coat[0], 0.25), mix(c.coat[0], c.coat[1], 0.3), c.coat[2]]
  const wcols = [lighten(c.coat[0], 0.4), c.coat[0], c.coat[2]]
  const sh = [0, -66]
  let out = `<g ${xf(sh[0] + 8, sh[1] - 6, -32, -1.1, 1.1)}>${wing(ctx, 1, wcols.map((x) => darken(x, 0.3)), 0.5)}</g>`
  out += body(ctx, 'M-38,-42L-76,-34L-70,-48L-80,-54L-44,-58Z', wcols)
  out += body(ctx, 'M-40,-52C-36,-78 -4,-86 22,-78C40,-72 46,-56 40,-46C32,-34 4,-30 -16,-34C-30,-38 -38,-44 -40,-52Z', cols)
  out += path('M40,-48C32,-36 4,-30 -16,-34C-8,-42 20,-44 38,-52Z', c.belly[1], 'opacity=".55"')
  out += body(ctx, 'M24,-74C26,-90 44,-92 50,-82C54,-74 48,-64 38,-62C30,-62 24,-66 24,-74Z', cols)
  out += path('M48,-83C56,-82 63,-78 64,-70C58,-74 52,-74 48,-71Z', '#1c1e24') + path('M49,-82C55,-81 60,-79 63,-75', '#ffffff', 'opacity=".25"')
  out += eye(ctx, 40, -80, 3)
  out += strokePath('M-4,-36c2,8 6,14 14,18M10,-34c0,8 2,14 8,20', '#1c1e24', 2)
  out += `<g ${xf(sh[0], sh[1], 30, 1.3, 1.3)}>${wing(ctx, 1, wcols, 0.5)}</g>`
  return { inner: out, scale: 1.1, half: 70, height: 96, lift: 46, head: [44, -92], mouth: [62, -68], shoulder: sh, wingsDrawn: true, flyer: true }
}

// ---------------------------------------------------------------------------------------------- crab

/**
 * Near-pure function. Crab: spiny domed shell, two raised pincers, stalk eyes and jointed legs.
 *
 * @example drawCrab(ctx) // creature spec
 */
export function drawCrab(ctx) {
  const { p, rng } = ctx
  const cols = [lighten(p.mid, 0.45), p.mid, darken(p.dark, 0.1)]
  const leg = darken(p.mid, 0.15)
  let out = ''
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x0 = s * (20 + i * 6)
      const reach = 40 + i * 6
      const d = `M${n(x0)},${n(-18 + i * 2)}L${n(x0 + s * reach * 0.6)},${n(-26 - (2 - i) * 6)}L${n(s * (x0 + reach) * 0.78 + s * 14)},0`
      out += strokePath(d, darken(leg, 0.4), 6) + strokePath(d, s < 0 ? lighten(leg, 0.2) : leg, 3.8)
    }
  }
  const claw = (s) => {
    const arm = `M${n(s * 28)},-24L${n(s * 54)},-44L${n(s * 50)},-62`
    const pincers = `<g ${xf(0, 0, 0, s, 1)}>${body(ctx, 'M42,-64C40,-82 56,-94 72,-92C80,-90 80,-84 74,-80C66,-78 60,-74 58,-64Z', cols)}${body(ctx, 'M42,-60C56,-62 70,-68 80,-76C82,-66 76,-54 60,-50C50,-48 44,-52 42,-60Z', cols.map((x) => darken(x, 0.12)))}${path(poly([[60, -76], [64, -70], [67, -77], [70, -72], [73, -80]], false), '#ffffff', 'opacity=".65"')}</g>`
    return strokePath(arm, darken(p.mid, 0.4), 10) + strokePath(arm, p.mid, 7) + pincers
  }
  out += claw(-1) + claw(1)
  for (const s of [-1, 1]) out += strokePath(`M${n(s * 8)},-40L${n(s * 12)},-52`, darken(p.mid, 0.3), 2.2) + eye(ctx, s * 12, -54, 3.4)
  out += body(ctx, 'M-42,-14C-44,-40 -22,-52 0,-52C22,-52 44,-40 42,-14C30,-8 -30,-8 -42,-14Z', cols)
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.08 + (i / 6) * 0.84)
    const x = Math.cos(a) * 41
    const y = -14 + Math.sin(a) * 40
    out += path(poly([[x - 3, y + 2], [x * 1.12, y - 8], [x + 3, y + 2]]), lighten(p.mid, 0.3), 'opacity=".9"')
  }
  out += strokePath('M-30,-32C-14,-42 14,-42 30,-32', lighten(p.light, 0.1), 1.6, 'opacity=".5"')
  out += strokePath('M-22,-22C-10,-28 10,-28 22,-22', darken(p.dark, 0.1), 1.6, 'opacity=".5"')
  for (let i = 0; i < 6; i++) out += circle(rng.range(-26, 26), rng.range(-40, -18), rng.range(1, 2.4), lighten(p.light, 0.3), 'opacity=".35"')
  return { inner: out, scale: 1.5, half: 68, height: 74, head: [0, -60], mouth: [0, -26], shoulder: [0, -40], wingsDrawn: false }
}

