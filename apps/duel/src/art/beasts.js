/**
 * Land and shore animals: seal, walrus, fox, wolf, bear, skua (bird) and crab.
 * Each drawer returns a spec {inner, scale, half, height, lift?, head, mouth, shoulder, ...}; see creatures.js.
 */
import {
  n, mix, lighten, darken, path, strokePath, circle, ellipse, poly, smooth, ribbon,
  lin, body, xf,
} from './kit.js'
import { coatOf, eye, IVORY } from './gear.js'

const TAU = Math.PI * 2

/**
 * Near-pure function. Tapered limb: a smooth ribbon through points with widths, lit and rim-lit.
 *
 * @example limb(ctx, [[0, 0], [0, -20], [2, -40]], [8, 5, 4], ['#fff', '#888', '#222']) // svg string
 */
export function limb(ctx, pts, widths, cols, rim) {
  return body(ctx, ribbon(pts, widths), cols, rim)
}

// ---------------------------------------------------------------------------------------------- seal / walrus

/**
 * Near-pure function. Seal (slim, spotted, resting on ice) or walrus (bulky, tusked), facing right.
 *
 * @param {boolean} walrus - bulky body with tusks and a whisker pad
 * @returns {object} creature spec
 * @example drawSeal(ctx, false) // {inner, scale, half, height, ...}
 */
export function drawSeal(ctx, walrus) {
  const { rng } = ctx
  const c = coatOf(ctx.code)
  const k = walrus ? 1.25 : 1
  const cols = walrus ? [lighten(c.coat[0], 0.2), mix(c.coat[1], '#8a5a40', 0.35), c.coat[2]] : [lighten(c.coat[0], 0.15), c.coat[1], c.coat[2]]
  let out = ''
  out += body(ctx, `M-62,${-6 * k}C-80,${-20 * k} -86,${-14 * k} -92,-2C-80,-8 -74,0 -62,0Z`, cols)
  const bodyD = walrus
    ? 'M-64,-8C-62,-38 -34,-58 0,-58C16,-58 26,-68 34,-76C44,-84 62,-80 66,-66C70,-56 62,-48 54,-46C46,-42 44,-34 42,-24C38,-4 14,2 -10,2C-36,2 -58,0 -64,-8Z'
    : 'M-62,-6C-58,-24 -30,-34 -6,-34C14,-34 24,-44 34,-50C42,-56 56,-54 60,-46C64,-40 60,-34 52,-32C42,-30 38,-24 36,-18C30,-4 10,0 -10,0C-30,0 -46,0 -62,-6Z'
  out += body(ctx, bodyD, cols)
  out += path(
    walrus
      ? 'M-60,-6C-34,-14 14,-14 40,-24C38,-4 14,2 -10,2C-36,2 -56,0 -60,-6Z'
      : 'M-58,-6C-34,-12 14,-14 36,-18C30,-4 10,0 -10,0C-30,0 -46,0 -58,-6Z',
    lin(ctx, [`${c.belly[1]}@0.75`, `${c.belly[2]}@0.5`], 0, 0, 0, 1),
  )
  if (!walrus) for (let i = 0; i < 10; i++) out += ellipse(-52 + rng.range(0, 92), -8 - rng.range(0, 20), rng.range(2, 4), rng.range(1.4, 2.6), c.coat[2], 'opacity=".5"')
  else for (let i = 0; i < 12; i++) out += strokePath(`M${n(-50 + i * 9)},${n(-44 + Math.sin(i) * 4)}q4,8 ${n(rng.range(-3, 3))},14`, c.coat[2], 1, 'opacity=".3"')
  const hx = walrus ? 48 : 44
  const hy = walrus ? -66 : -45
  if (walrus) {
    out += ellipse(61, -58, 14, 10, lin(ctx, [lighten(cols[0], 0.2), cols[1]], 0, 0, 0, 1))
    for (let i = 0; i < 12; i++) out += circle(53 + (i % 4) * 5, -63 + Math.floor(i / 4) * 5, 0.9, c.coat[2], 'opacity=".6"')
    out += body(ctx, 'M54,-54C52,-44 54,-26 58,-18C60,-30 60,-44 60,-54Z', IVORY, '')
    out += body(ctx, 'M64,-52C64,-42 66,-26 71,-18C70,-30 70,-44 70,-54Z', IVORY, '')
  } else {
    for (const w of [-3, 0, 3]) out += strokePath(`M58,${-40 + w}q10,${w} 20,${w * 2}`, '#f4f4ff', 0.9, 'opacity=".8"')
  }
  out += circle(hx, hy, 5.6, c.coat[2], 'opacity=".6"') + eye(ctx, hx, hy, 3.2)
  out += ellipse(walrus ? 70 : 61, walrus ? -66 : -48, 3.6, 2.6, '#10141c') + circle(walrus ? 69 : 60, walrus ? -67 : -49, 0.9, '#ffffff')
  out += body(ctx, 'M22,-16C34,-10 40,2 36,6C26,2 16,-4 10,-14Z', cols)
  return { inner: out, scale: walrus ? 1.3 : 1.45, half: 70, height: walrus ? 80 : 56, head: [hx, hy], mouth: [walrus ? 66 : 60, walrus ? -52 : -40], shoulder: [-6, -36], wingsDrawn: false }
}

// ---------------------------------------------------------------------------------------------- fox / wolf

/**
 * Near-pure function. Fox (slim, big tail, tall ears) or wolf (bigger, ruff, long snout) in side view, facing right.
 *
 * @param {boolean} wolf
 * @example drawCanine(ctx, false) // creature spec
 */
export function drawCanine(ctx, wolf) {
  const { p, rng } = ctx
  const c = coatOf(ctx.code)
  const cols = wolf ? [lighten(c.coat[0], 0.3), mix(c.coat[0], c.coat[1], 0.4), c.coat[2]] : [lighten(c.coat[0], 0.6), lighten(c.coat[0], 0.25), mix(c.coat[0], c.coat[1], 0.3)]
  const far = cols.map((x) => darken(x, 0.28))
  const lift = wolf ? 8 : 0
  const dark = darken(c.coat[2], 0.3)
  let out = ''
  // far legs, then tail, then body, then near legs
  out += limb(ctx, [[14, -28 - lift], [13, -14], [15, -2]], [9, 6, 5], far, '')
  out += limb(ctx, [[-26, -30 - lift], [-34, -14], [-28, -2]], [11, 6, 5], far, '')
  const tailTip = wolf ? [-100, -22] : [-106, -34]
  out += body(ctx, smooth([[-48, -42 - lift], [-70, -50 - lift], [-92, -48], tailTip, [-92, -20], [-70, -26 - lift], [-52, -30 - lift]], true), cols)
  out += ellipse(tailTip[0] + 8, tailTip[1] + 2, 10, 8, wolf ? dark : '#f4fbff', 'opacity=".55"')
  const bodyPts = [[-52, -36 - lift], [-34, -50 - lift], [-2, -52 - lift], [24, -50 - lift], [38, -40 - lift], [36, -26 - lift], [14, -22 - lift], [-16, -23 - lift], [-40, -24 - lift], [-54, -28 - lift]]
  out += body(ctx, smooth(bodyPts, true), cols)
  out += path(smooth([[14, -22 - lift], [-16, -23 - lift], [-40, -24 - lift], [-54, -28 - lift], [-30, -34 - lift], [0, -36 - lift], [30, -34 - lift]], true), darken(cols[2], 0.1), 'opacity=".4"')
  out += ellipse(-38, -32 - lift, 15, 17, lin(ctx, [cols[0], cols[1], cols[2]], 0.1, 0, 0.9, 1), 'opacity=".9"')
  // near legs
  out += limb(ctx, [[-32, -22 - lift], [-42, -12], [-36, -2]], [14, 7, 5], cols)
  out += limb(ctx, [[26, -30 - lift], [27, -14], [29, -2]], [11, 7, 5.5], cols)
  for (const x of [-34, 30]) out += ellipse(x, -1, 6, 2.6, dark)
  // neck, head, snout
  const hx = wolf ? 50 : 46
  const hy = -64 - lift
  out += body(ctx, smooth([[26, -50 - lift], [32, -62 - lift], [hx - 4, hy - 8], [hx + 6, hy - 6], [hx + 10, hy + 6], [36, -42 - lift]], true), cols)
  const snoutLen = wolf ? 32 : 28
  out += body(ctx, `M${hx + 4},${hy - 6}L${hx + 4 + snoutLen},${hy + 4}C${hx + 6 + snoutLen},${hy + 7} ${hx + 2 + snoutLen},${hy + 9} ${hx - 2 + snoutLen},${hy + 9}L${hx + 6},${hy + 12}Z`, cols)
  out += ellipse(hx, hy, 12, 11, lin(ctx, cols, 0.1, 0, 0.9, 1))
  out += path(`M${hx + 8},${hy + 6}L${hx + 4 + snoutLen},${hy + 8}L${hx + 6},${hy + 12}Z`, lighten(cols[0], 0.5), 'opacity=".6"')
  out += circle(hx + snoutLen + 2, hy + 4, 2.8, '#10141c') + circle(hx + snoutLen + 1, hy + 3, 0.8, '#fff')
  const earH = wolf ? 20 : 26
  out += path(poly([[hx - 8, hy - 6], [hx - 8, hy - 6 - earH], [hx + 4, hy - 9]]), mix(cols[1], '#000', 0.25))
  out += body(ctx, `M${hx - 4},${hy - 7}L${hx - 2},${hy - 8 - earH}L${hx + 10},${hy - 7}Z`, cols)
  out += path(poly([[hx, hy - 8], [hx, hy - earH + 2], [hx + 6, hy - 8]]), '#e89aa0', 'opacity=".55"')
  out += `<g ${xf(hx + 11, hy - 1, -18)}>${ellipse(0, 0, 3.4, 1.9, '#10141c')}${circle(-1, -0.4, 0.7, p.accent)}</g>`
  if (wolf) for (let i = 0; i < 6; i++) out += path(poly([[22 + i * 2, -52 - i * 3 - lift], [14 + i * 3, -42 - i * 4 - lift], [30 + i * 2, -48 - i * 3 - lift]]), cols[0], 'opacity=".9"')
  return { inner: out, scale: wolf ? 1.25 : 1.4, half: 60, height: wolf ? 90 : 72, head: [hx, hy - 14], mouth: [hx + snoutLen, hy + 8], shoulder: [14, -50 - lift], wingsDrawn: false }
}

