/**
 * Backgrounds: sky, distant terrain, ground, foreground framing and weather for every faction.
 * `buildScene` returns { back, front, groundY, lightX, lightY }: draw `back`, then the subject, then `front`.
 */
import {
  DW, DH, n, clamp, mix, lighten, darken, path, strokePath, circle, ellipse, rect, poly, smooth, ribbon,
  lin, glow, body,
} from './kit.js'

export const GROUND_Y = 198 // y where subjects' feet touch the ground
const HORIZON_Y = 150
const SKY_PAD = 80 // backgrounds overdraw the design box by this much so a cropped (slice) viewBox never shows an edge
const TAU = Math.PI * 2

// ---------------------------------------------------------------------------------------------- small generators

/**
 * Pure function. Full-bleed vertical gradient rectangle spanning the design box (plus padding).
 *
 * @example skyRect(ctx, ['#000', '#fff']) // '<rect .../>' black at y=0, white at y=240
 */
function skyRect(ctx, stops) {
  return rect(-SKY_PAD, -SKY_PAD, DW + SKY_PAD * 2, DH + SKY_PAD * 2, lin(ctx, stops, 0, 0, 0, DH, true))
}

/**
 * Near-pure function (consumes ctx RNG, registers gradients). Row of mountain peaks with a lit left face, shaded right face and optional snow caps.
 *
 * @param {object} o - {y: base line, hMin, hMax, count, lit, shade, snow: colour or '', wMin, wMax}
 * @example mountains(ctx, {y: 150, hMin: 30, hMax: 70, count: 6, lit: '#fff', shade: '#88a', snow: '#fff'}) // svg string
 */
function mountains(ctx, o) {
  const { rng } = ctx
  const { y, hMin, hMax, count, lit, shade, snow, wMin = 40, wMax = 80 } = o
  let out = ''
  const span = DW + 120
  for (let i = 0; i < count; i++) {
    const cx = -60 + (span * (i + rng.range(0.1, 0.9))) / count
    const w = rng.range(wMin, wMax)
    const h = rng.range(hMin, hMax)
    const top = [cx + rng.range(-6, 6), y - h]
    const kinkL = [cx - w * rng.range(0.35, 0.6), y - h * rng.range(0.35, 0.55)]
    const kinkR = [cx + w * rng.range(0.4, 0.65), y - h * rng.range(0.3, 0.5)]
    out += path(poly([[cx - w, y + 4], kinkL, top, kinkR, [cx + w, y + 4]]), shade)
    const ridge = [top[0] + rng.range(-3, 8), top[1] + h * 0.2]
    out += path(poly([[cx - w, y + 4], kinkL, top, ridge, [top[0] - w * 0.1, top[1] + h * 0.55], [cx + w * 0.05, y + 4]]), lit)
    if (snow) {
      const s = 0.28
      const sl = [top[0] + (kinkL[0] - top[0]) * s, top[1] + (kinkL[1] - top[1]) * s]
      const sr = [top[0] + (kinkR[0] - top[0]) * s, top[1] + (kinkR[1] - top[1]) * s]
      out += path(poly([top, sl, [sl[0] + 5, sl[1] - 3], [(sl[0] + sr[0]) / 2, sl[1] + 5], [sr[0] - 4, sr[1] - 2], sr]), snow, 'opacity=".92"')
    }
  }
  return out
}

/**
 * Near-pure function. Wave band: a smooth wavy top edge filled down to the bottom of the canvas, with a thin crest highlight line.
 *
 * @param {object} o - {y, amp, wl: wavelength, color, crest: highlight colour or ''}
 * @example waveBand(ctx, {y: 170, amp: 4, wl: 40, color: '#136', crest: '#9ef'}) // svg string
 */
function waveBand(ctx, o) {
  const { y, amp, wl, color, crest } = o
  const phase = ctx.rng.range(0, TAU)
  const pts = []
  for (let x = -SKY_PAD; x <= DW + SKY_PAD; x += wl / 2) pts.push([x, y + Math.sin(phase + (x / wl) * TAU) * amp * ctx.rng.range(0.6, 1.2)])
  const top = smooth(pts)
  const fill = path(top + `L${DW + SKY_PAD},${DH + SKY_PAD}L${-SKY_PAD},${DH + SKY_PAD}Z`, color)
  return fill + (crest ? strokePath(top, crest, 1, 'opacity=".55"') : '')
}

/**
 * Near-pure function. Sun, moon or glow disc with a halo.
 *
 * @example sunDisc(ctx, 80, 90, 16, '#fff6d8', '#ffd890') // svg string
 */
function sunDisc(ctx, x, y, r, core, halo) {
  return glow(ctx, x, y, r * 5, halo, 0.55) + glow(ctx, x, y, r * 2.2, halo, 0.7) + circle(x, y, r, core)
}

/**
 * Near-pure function. Soft aurora ribbons across the sky.
 *
 * @example aurora(ctx, ['#7fffd0', '#8f8fff'], 20, 70) // svg string
 */
function aurora(ctx, colors, y0, y1) {
  const { rng } = ctx
  let out = ''
  const bands = rng.int(2, 3)
  for (let b = 0; b < bands; b++) {
    const c = colors[b % colors.length]
    const base = rng.range(y0, y1)
    const pts = []
    const amp = rng.range(8, 20)
    const ph = rng.range(0, TAU)
    for (let x = -40; x <= DW + 40; x += 36) pts.push([x, base + Math.sin(ph + x / 55) * amp])
    const edge = smooth(pts)
    const h = rng.range(36, 70)
    out += path(`${edge}L${DW + 40},${base + h}L-40,${base + h}Z`, lin(ctx, [`${c}@0.0`, `${c}@0.5`, `${c}@0`], 0, 0, 0, 1), `opacity="${rng.range(0.5, 0.9).toFixed(2)}"`)
    for (let x = 0; x < DW; x += rng.range(10, 20)) {
      const hy = base + Math.sin(ph + x / 55) * amp
      out += rect(x, hy, rng.range(1, 3), rng.range(18, h), lin(ctx, [`${c}@0.55`, `${c}@0`]), 'opacity=".55"')
    }
  }
  return out
}

/**
 * Near-pure function. Slanted light shafts falling from the top of the frame.
 *
 * @example lightShafts(ctx, 5, '#fff', 0.3, 40) // svg string
 */
function lightShafts(ctx, count, color, strength, slant) {
  const { rng } = ctx
  let out = ''
  const fill = lin(ctx, [`${color}@${strength}`, `${color}@0`], 0, 0, 0, 1)
  for (let i = 0; i < count; i++) {
    const x = rng.range(-20, DW + 20)
    const w1 = rng.range(4, 14)
    const w2 = w1 * rng.range(2, 4)
    out += path(poly([[x - w1, -10], [x + w1, -10], [x + slant + w2, GROUND_Y], [x + slant - w2, GROUND_Y]]), fill, `opacity="${rng.range(0.4, 1).toFixed(2)}"`)
  }
  return out
}

/**
 * Near-pure function. Specks of weather: snow, marine snow, spores or embers (cheap dots, no filters).
 *
 * @param {object} o - {count, color, rMin, rMax, glowing: add a halo to the biggest, rise: embers are drawn as short streaks}
 * @example specks(ctx, {count: 30, color: '#fff', rMin: 0.6, rMax: 1.8}) // svg string
 */
function specks(ctx, o) {
  const { rng } = ctx
  const { count, color, rMin, rMax, glowing, rise } = o
  let out = ''
  for (let i = 0; i < count; i++) {
    const x = rng.range(-10, DW + 10)
    const y = rng.range(-10, DH)
    const r = rng.range(rMin, rMax)
    const op = rng.range(0.35, 1).toFixed(2)
    if (rise) out += ellipse(x, y, r * 0.7, r * 1.6, color, `opacity="${op}" transform="rotate(${n(rng.range(-20, 20))} ${n(x)} ${n(y)})"`)
    else out += circle(x, y, r, color, `opacity="${op}"`)
    if (glowing && r > (rMin + rMax) / 2 + (rMax - rMin) * 0.25) out += glow(ctx, x, y, r * 4, color, 0.5)
  }
  return out
}

/**
 * Near-pure function. Ring bubbles with a highlight, drifting upward.
 *
 * @example bubbles(ctx, 12, '#cff') // svg string
 */
function bubbles(ctx, count, color) {
  const { rng } = ctx
  let out = ''
  for (let i = 0; i < count; i++) {
    const x = rng.range(0, DW)
    const y = rng.range(0, DH)
    const r = rng.range(1.5, 6) * rng.range(0.5, 1)
    out += circle(x, y, r, 'none', `stroke="${color}" stroke-width="0.9" opacity="${rng.range(0.4, 0.85).toFixed(2)}"`)
    out += circle(x - r * 0.35, y - r * 0.35, r * 0.22, color, 'opacity=".8"')
  }
  return out
}

/**
 * Near-pure function. Leaf-shaped kelp blade swaying up from (x, baseY).
 *
 * @param {number[]} cols - [light, mid, dark]
 * @example frond(ctx, 100, 200, 120, 14, 12, ['#9d5', '#3a4', '#164']) // svg string
 */
function frond(ctx, x, baseY, h, w, sway, cols) {
  const { rng } = ctx
  const steps = 9
  const ph = rng.range(0, TAU)
  const pts = []
  const ws = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    pts.push([x + Math.sin(t * 3.2 + ph) * sway * t, baseY - t * h])
    ws.push(w * (0.22 + Math.sin(Math.PI * Math.min(1, t * 1.05)) * 0.78) * (1 - t ** 4))
  }
  const d = ribbon(pts, ws)
  const rib = strokePath(smooth(pts), cols[0], Math.max(0.6, w * 0.07), 'opacity=".55"')
  return path(d, lin(ctx, cols, 0, 0, 1, 0.3)) + rib
}

/**
 * Near-pure function. Row of kelp fronds at varied x positions.
 *
 * @param {object} o - {count, y: base line, hMin, hMax, wMin, wMax, sway, cols: [light, mid, dark], x0, x1}
 * @example kelpRow(ctx, {count: 6, y: 210, hMin: 90, hMax: 160, wMin: 10, wMax: 18, sway: 14, cols: ['#9d5', '#3a4', '#164']}) // svg string
 */
function kelpRow(ctx, o) {
  const { rng } = ctx
  const { count, y, hMin, hMax, wMin, wMax, sway, cols, x0 = -10, x1 = DW + 10 } = o
  let out = ''
  for (let i = 0; i < count; i++) {
    const x = x0 + ((x1 - x0) * (i + rng.range(0.1, 0.9))) / count
    out += frond(ctx, x, y + rng.range(0, 10), rng.range(hMin, hMax), rng.range(wMin, wMax), rng.range(-sway, sway), cols)
  }
  return out
}

/**
 * Near-pure function. Lumpy rock / ice blob with a lit gradient and rim.
 *
 * @example rock(ctx, 60, 200, 30, 18, ['#ccc', '#888', '#333'], '#fff') // svg string
 */
function rock(ctx, cx, cy, rx, ry, cols, rim) {
  const { rng } = ctx
  const pts = []
  const count = 9
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU
    const k = rng.range(0.75, 1.1)
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k * (Math.sin(a) > 0 ? 0.55 : 1)])
  }
  return body(ctx, smooth(pts, true), cols, rim)
}

/**
 * Near-pure function. Jagged crystal/spire cluster growing from (cx, baseY): facets lit on the left.
 *
 * @param {object} o - {count, hMin, hMax, w, lit, mid, shade, spread}
 * @example spires(ctx, 40, 230, {count: 3, hMin: 40, hMax: 90, w: 14, lit: '#cff', mid: '#6ad', shade: '#136', spread: 30}) // svg string
 */
function spires(ctx, cx, baseY, o) {
  const { rng } = ctx
  const { count, hMin, hMax, w, lit, mid, shade, spread } = o
  let out = ''
  const order = Array.from({ length: count }, (_, i) => i).sort(() => rng.f() - 0.5)
  for (const i of order) {
    const x = cx + (count === 1 ? 0 : (i / (count - 1) - 0.5) * spread * 2) + rng.range(-4, 4)
    const h = rng.range(hMin, hMax)
    const lean = rng.range(-0.18, 0.18) * h
    const ww = w * rng.range(0.7, 1.2)
    const tip = [x + lean, baseY - h]
    out += path(poly([[x - ww, baseY], [x - ww * 0.75 + lean * 0.5, baseY - h * 0.7], tip, [x + ww * 0.7 + lean * 0.5, baseY - h * 0.65], [x + ww, baseY]]), shade)
    out += path(poly([[x - ww, baseY], [x - ww * 0.75 + lean * 0.5, baseY - h * 0.7], tip, [x + lean * 0.4, baseY - h * 0.45], [x - ww * 0.1, baseY]]), mid)
    out += path(poly([[x - ww * 0.75 + lean * 0.5, baseY - h * 0.7], tip, [x + lean * 0.5, baseY - h * 0.55]]), lit, 'opacity=".85"')
  }
  return out
}

/**
 * Near-pure function. Jagged dark cliff silhouette hugging the left or right edge, with a rim-lit inner edge.
 *
 * @param {number} side - -1 left edge, 1 right edge
 * @param {object} o - {inset: average width, jitter, base: fill colour, rim: edge colour, top, bottom}
 * @example cliff(ctx, -1, {inset: 60, jitter: 25, base: '#120a20', rim: '#6a3', top: -20, bottom: 260}) // svg string
 */
function cliff(ctx, side, o) {
  const { rng } = ctx
  const { inset, jitter, base, rim, top = -20, bottom = DH + 20 } = o
  const edge = side < 0 ? -SKY_PAD : DW + SKY_PAD
  const pts = [[edge, top]]
  const edgePts = []
  for (let y = top; y <= bottom; y += rng.range(14, 26)) {
    const taper = 0.35 + 0.65 * Math.sin((clamp((y - top) / (bottom - top), 0, 1) * Math.PI) * 0.9 + 0.2)
    const x = (side < 0 ? 0 : DW) + side * (inset * taper + rng.range(-jitter, jitter))
    pts.push([x, y])
    edgePts.push([x, y])
  }
  pts.push([edge, bottom])
  return path(poly(pts), base) + strokePath(poly(edgePts, false), rim, 1.4, 'opacity=".5"')
}

/**
 * Near-pure function. Glowing vent: cone with hot mouth, halo and a plume of rising specks.
 *
 * @example vent(ctx, 90, 205, 16, '#ff8', '#222') // svg string
 */
function vent(ctx, x, y, size, hot, stone) {
  const { rng } = ctx
  let out = glow(ctx, x, y - size * 0.4, size * 3.4, hot, 0.55)
  out += path(poly([[x - size, y], [x - size * 0.35, y - size * 0.95], [x + size * 0.35, y - size * 0.95], [x + size, y]]), stone)
  out += ellipse(x, y - size * 0.95, size * 0.38, size * 0.12, hot)
  for (let i = 0; i < 6; i++) out += circle(x + rng.range(-size * 0.5, size * 0.5) * (i / 4), y - size - i * size * 0.5, size * 0.09 * (6 - i) * 0.5 + 0.6, hot, `opacity="${(0.8 - i * 0.12).toFixed(2)}"`)
  return out
}

/**
 * Near-pure function. Vignette-free flat ground plane with a lit top edge, used by scenes that stand subjects on a plateau.
 *
 * @param {object} o - {y: top edge, amp, cols: [light, mid, dark], edge: highlight colour}
 * @example plain(ctx, {y: 190, amp: 3, cols: ['#fff', '#cde', '#89b'], edge: '#fff'}) // svg string
 */
function plain(ctx, o) {
  const { rng } = ctx
  const { y, amp, cols, edge } = o
  const pts = []
  for (let x = -SKY_PAD; x <= DW + SKY_PAD; x += 40) pts.push([x, y + rng.range(-amp, amp)])
  const top = smooth(pts)
  const shape = path(`${top}L${DW + SKY_PAD},${DH + SKY_PAD}L${-SKY_PAD},${DH + SKY_PAD}Z`, lin(ctx, cols, 0, 0, 0, 1, false))
  return shape + strokePath(top, edge, 1.6, 'opacity=".7"')
}

/**
 * Near-pure function. A few thin crack lines across the ground, optionally glowing.
 *
 * @example cracks(ctx, 6, '#245', 0.3) // svg string
 */
function cracks(ctx, count, color, opacity, y0 = GROUND_Y - 6) {
  const { rng } = ctx
  let out = ''
  for (let i = 0; i < count; i++) {
    let x = rng.range(0, DW)
    let y = rng.range(y0, DH)
    const pts = [[x, y]]
    for (let k = 0; k < rng.int(3, 6); k++) {
      x += rng.range(-22, 22)
      y += rng.range(2, 12)
      pts.push([x, y])
    }
    out += strokePath(poly(pts, false), color, rng.range(0.6, 1.4), `opacity="${opacity}"`)
  }
  return out
}

// ---------------------------------------------------------------------------------------------- land scenes

/**
 * Near-pure function. Frost land: pale sky, aurora or low sun, ice mountains, ice shelf, crystals and snowfall.
 *
 * @returns {{back:string, front:string, lightX:number, lightY:number}}
 * @example frostLand(ctx) // { back, front, lightX, lightY }
 */
function frostLand(ctx) {
  const { p, rng } = ctx
  const skies = [
    [mix(p.mid, p.dark, 0.55), p.mid, lighten(p.mid, 0.6), '#f6fcff'],
    ['#27407f', '#7c8fd0', '#f1b9c4', '#fff3e0'],
    [p.dark, mix(p.dark, p.mid, 0.5), lighten(p.mid, 0.45), lighten(p.light, 0.2)],
  ]
  const night = rng.chance(0.35)
  const lightX = rng.range(60, 120)
  const lightY = rng.range(100, 135)
  let back = skyRect(ctx, night ? [darken(p.dark, 0.35), p.dark, mix(p.dark, p.mid, 0.6), lighten(p.mid, 0.5)] : skies[rng.int(0, 2)])
  if (night || rng.chance(0.5)) back += aurora(ctx, [p.accent, '#9aa8ff', '#a8ffc8'], 10, 50)
  back += sunDisc(ctx, lightX, lightY, rng.range(9, 15), '#ffffff', night ? p.accent : '#fff4d0')
  back += mountains(ctx, { y: HORIZON_Y + 6, hMin: 38, hMax: 76, count: 6, lit: lighten(p.mid, 0.62), shade: mix(p.mid, p.dark, 0.18), snow: '#ffffff', wMin: 38, wMax: 74 })
  back += rect(-SKY_PAD, HORIZON_Y - 26, DW + 160, 34, lin(ctx, [`${lighten(p.light, 0.4)}@0`, `${lighten(p.light, 0.6)}@0.7`], 0, 0, 0, 1))
  back += mountains(ctx, { y: HORIZON_Y + 24, hMin: 26, hMax: 52, count: 7, lit: lighten(p.mid, 0.78), shade: mix(p.mid, p.dark, 0.38), snow: '', wMin: 30, wMax: 60 })
  back += plain(ctx, { y: HORIZON_Y + 26, amp: 3, cols: [lighten(p.mid, 0.82), lighten(p.mid, 0.55), mix(p.mid, p.dark, 0.35)], edge: '#fff' })
  back += plain(ctx, { y: GROUND_Y - 14, amp: 4, cols: ['#ffffff', lighten(p.mid, 0.72), lighten(p.mid, 0.3)], edge: '#fff' })
  back += cracks(ctx, 5, mix(p.mid, p.dark, 0.5), 0.35, GROUND_Y - 6)
  back += rock(ctx, rng.range(20, 60), GROUND_Y + 2, 26, 12, ['#ffffff', lighten(p.mid, 0.6), p.mid], '#ffffff')
  let front = ''
  front += spires(ctx, rng.range(10, 40), DH + 4, { count: rng.int(3, 4), hMin: 34, hMax: 74, w: 14, lit: '#ffffff', mid: lighten(p.mid, 0.35), shade: mix(p.dark, p.mid, 0.25), spread: 26 })
  front += spires(ctx, rng.range(280, 312), DH + 4, { count: rng.int(2, 3), hMin: 26, hMax: 58, w: 12, lit: '#ffffff', mid: lighten(p.mid, 0.3), shade: mix(p.dark, p.mid, 0.25), spread: 22 })
  front += specks(ctx, { count: 34, color: '#ffffff', rMin: 0.6, rMax: 1.9 })
  return { back, front, lightX, lightY }
}

/**
 * Near-pure function. Tide land: dusk or moonlit sea with layered waves breaking on a rocky shore.
 *
 * @example tideLand(ctx) // { back, front, lightX, lightY }
 */
function tideLand(ctx) {
  const { p, rng } = ctx
  const moon = rng.chance(0.5)
  const lightX = rng.range(70, 130)
  const lightY = rng.range(70, 100)
  const stops = moon
    ? [darken(p.dark, 0.4), p.dark, mix(p.mid, p.dark, 0.4), lighten(p.light, 0.2)]
    : [p.dark, mix(p.mid, p.dark, 0.35), '#e88a6a', '#ffd9a0']
  let back = skyRect(ctx, stops)
  if (moon) back += specks(ctx, { count: 28, color: '#ffffff', rMin: 0.4, rMax: 1.1 })
  back += sunDisc(ctx, lightX, lightY, rng.range(11, 17), moon ? '#f4fbff' : '#fff1c8', moon ? p.light : '#ffb070')
  for (let i = 0; i < 3; i++) {
    const cx = rng.range(0, DW)
    const cy = rng.range(40, 100)
    back += ellipse(cx, cy, rng.range(30, 60), rng.range(4, 8), moon ? mix(p.dark, p.light, 0.25) : '#ff9a78', `opacity="${rng.range(0.25, 0.5).toFixed(2)}"`)
  }
  const bands = 5
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1)
    const c = mix(mix(p.mid, p.dark, 0.2 + 0.4 * (1 - t)), p.dark, 0.1)
    back += waveBand(ctx, { y: HORIZON_Y + i * 11 + (i ? 4 : 0), amp: 1.5 + i * 1.3, wl: 28 + i * 14, color: mix(c, moon ? p.light : '#ff9a78', 0.18 * (1 - t)), crest: lighten(p.light, 0.3) })
  }
  back += glow(ctx, lightX, HORIZON_Y + 8, 70, moon ? p.light : '#ffd090', 0.35)
  back += rock(ctx, 160, GROUND_Y + 8, 150, 18, [mix(p.light, p.mid, 0.4), mix(p.mid, p.dark, 0.35), darken(p.dark, 0.2)], lighten(p.light, 0.4))
  back += waveBand(ctx, { y: DH - 6, amp: 3, wl: 60, color: `${p.light}`, crest: '' }).replace('/>', ' opacity=".18"/>')
  let front = ''
  front += rock(ctx, 26, DH - 2, 46, 24, [mix(p.mid, p.dark, 0.35), darken(p.dark, 0.1), darken(p.dark, 0.5)], lighten(p.light, 0.3))
  front += rock(ctx, 306, DH - 4, 40, 20, [mix(p.mid, p.dark, 0.35), darken(p.dark, 0.1), darken(p.dark, 0.5)], lighten(p.light, 0.3))
  for (let i = 0; i < 9; i++) front += circle(rng.range(0, DW), rng.range(DH - 20, DH), rng.range(2, 7), '#ffffff', `opacity="${rng.range(0.15, 0.4).toFixed(2)}"`)
  front += specks(ctx, { count: 10, color: lighten(p.light, 0.5), rMin: 0.5, rMax: 1.4 })
  return { back, front, lightX, lightY }
}

/**
 * Near-pure function. Ember land: ash sky, volcano cones with glowing craters, lava-cracked basalt plain and embers.
 *
 * @example emberLand(ctx) // { back, front, lightX, lightY }
 */
function emberLand(ctx) {
  const { p, rng } = ctx
  const lightX = rng.range(120, 200)
  const lightY = HORIZON_Y - 14
  let back = skyRect(ctx, [darken(p.dark, 0.5), p.dark, '#8a2410', '#f0801c'])
  back += glow(ctx, lightX, lightY, 150, '#ff9a30', 0.55)
  back += sunDisc(ctx, lightX, lightY, rng.range(12, 18), '#fff1b0', '#ff8a20')
  for (let i = 0; i < 6; i++) back += ellipse(rng.range(-20, DW + 20), rng.range(20, 110), rng.range(40, 90), rng.range(5, 12), darken(p.dark, 0.2), `opacity="${rng.range(0.25, 0.6).toFixed(2)}"`)
  for (const [x, h, w] of [[rng.range(20, 90), 70, 80], [rng.range(210, 290), 56, 70], [rng.range(110, 190), 38, 60]]) {
    const baseY = HORIZON_Y + 24
    back += path(poly([[x - w, baseY], [x - w * 0.18, baseY - h], [x + w * 0.18, baseY - h], [x + w, baseY]]), darken(p.dark, 0.25))
    back += path(poly([[x - w, baseY], [x - w * 0.18, baseY - h], [x - w * 0.02, baseY - h + 4], [x - w * 0.3, baseY]]), mix(p.mid, p.dark, 0.5), 'opacity=".7"')
    back += glow(ctx, x, baseY - h, 34, '#ff8a20', 0.8) + ellipse(x, baseY - h, w * 0.18, 3, '#ffd070')
    back += strokePath(`M${n(x)},${n(baseY - h + 3)}q${n(rng.range(-12, 12))},${n(h * 0.4)} ${n(rng.range(-16, 16))},${n(h * 0.85)}`, '#ff7a1a', 1.8, 'opacity=".85"')
  }
  back += plain(ctx, { y: HORIZON_Y + 26, amp: 3, cols: [mix(p.dark, p.mid, 0.3), p.dark, darken(p.dark, 0.4)], edge: '#ff7a1a' })
  back += plain(ctx, { y: GROUND_Y - 12, amp: 4, cols: [mix(p.dark, p.mid, 0.38), mix(p.dark, '#000', 0.1), darken(p.dark, 0.45)], edge: '#ffa040' })
  back += cracks(ctx, 9, '#ff6a14', 0.9, GROUND_Y - 6)
  back += cracks(ctx, 5, '#ffe080', 0.7, GROUND_Y - 4)
  back += glow(ctx, rng.range(40, 280), GROUND_Y + 22, 60, '#ff6a14', 0.5)
  let front = ''
  front += spires(ctx, rng.range(10, 36), DH + 4, { count: 3, hMin: 30, hMax: 64, w: 14, lit: '#ff9040', mid: '#3a1810', shade: '#120504', spread: 24 })
  front += spires(ctx, rng.range(284, 312), DH + 4, { count: 3, hMin: 24, hMax: 54, w: 12, lit: '#ff9040', mid: '#3a1810', shade: '#120504', spread: 22 })
  front += specks(ctx, { count: 36, color: '#ffb040', rMin: 0.7, rMax: 2, glowing: true, rise: true })
  return { back, front, lightX, lightY }
}

/**
 * Near-pure function. Neutral land: grey dusk, brass sun, mist, standing stones and a flagstone platform.
 *
 * @example neutralLand(ctx) // { back, front, lightX, lightY }
 */
function neutralLand(ctx) {
  const { p, rng } = ctx
  const lightX = rng.range(80, 140)
  const lightY = rng.range(80, 110)
  let back = skyRect(ctx, [darken(p.dark, 0.2), mix(p.dark, p.mid, 0.5), lighten(p.mid, 0.35), lighten(p.light, 0.2)])
  back += sunDisc(ctx, lightX, lightY, rng.range(14, 20), lighten(p.light, 0.6), p.accent)
  back += mountains(ctx, { y: HORIZON_Y + 8, hMin: 30, hMax: 60, count: 6, lit: mix(p.mid, p.light, 0.3), shade: mix(p.mid, p.dark, 0.3), snow: '', wMin: 40, wMax: 80 })
  back += rect(-SKY_PAD, HORIZON_Y - 10, DW + 160, 40, lin(ctx, [`${p.light}@0`, `${p.light}@0.6`], 0, 0, 0, 1))
  const arch = rng.range(180, 250)
  back += rect(arch - 40, HORIZON_Y - 36, 12, 56, mix(p.mid, p.dark, 0.5)) + rect(arch + 28, HORIZON_Y - 36, 12, 56, mix(p.mid, p.dark, 0.5))
  back += rect(arch - 46, HORIZON_Y - 44, 98, 12, mix(p.mid, p.dark, 0.35))
  back += plain(ctx, { y: HORIZON_Y + 30, amp: 3, cols: [mix(p.mid, p.light, 0.3), p.mid, mix(p.mid, p.dark, 0.5)], edge: p.light })
  back += plain(ctx, { y: GROUND_Y - 12, amp: 2, cols: [lighten(p.mid, 0.3), p.mid, darken(p.dark, 0.1)], edge: p.accent })
  back += cracks(ctx, 8, p.dark, 0.45, GROUND_Y - 6)
  let front = ''
  front += rock(ctx, 22, DH, 50, 28, [mix(p.mid, p.light, 0.2), mix(p.dark, p.mid, 0.3), darken(p.dark, 0.5)], p.light)
  front += rock(ctx, 304, DH, 44, 24, [mix(p.mid, p.light, 0.2), mix(p.dark, p.mid, 0.3), darken(p.dark, 0.5)], p.light)
  front += rect(-SKY_PAD, 150, DW + 160, 60, lin(ctx, [`${p.light}@0`, `${p.light}@0.25`, `${p.light}@0`], 0, 0, 0, 1), 'opacity=".6"')
  front += specks(ctx, { count: 18, color: p.accent, rMin: 0.5, rMax: 1.3, glowing: true })
  return { back, front, lightX, lightY }
}

// ---------------------------------------------------------------------------------------------- water scenes

/**
 * Near-pure function. Underwater backdrop shared by the Tide, Abyss, Kelp, Frost, Ember and neutral water scenes; faction decor is swapped in.
 *
 * @param {string} code - faction letter
 * @returns {{back:string, front:string, lightX:number, lightY:number}}
 * @example waterScene(ctx, 'K') // { back, front, lightX, lightY }
 */
function waterScene(ctx, code) {
  const { p, rng } = ctx
  const lightX = rng.range(80, 240)
  let back = ''
  let front = ''
  let lightY = -10
  const floorCols = [mix(p.mid, p.light, 0.3), mix(p.mid, p.dark, 0.4), darken(p.dark, 0.25)]
  const rockCols = [mix(p.mid, p.light, 0.25), mix(p.mid, p.dark, 0.45), darken(p.dark, 0.45)]
  if (code === 'T') {
    back += skyRect(ctx, [lighten(p.mid, 0.25), p.mid, mix(p.mid, p.dark, 0.6), p.dark])
    back += lightShafts(ctx, 6, lighten(p.light, 0.5), 0.35, 40)
    back += glow(ctx, lightX, -20, 130, p.light, 0.6)
    back += strokePath(`M-20,8Q40,0 100,8T220,8T340,8`, lighten(p.light, 0.6), 1.4, 'opacity=".6"')
    for (let i = 0; i < 12; i++) { // distant fish school silhouettes
      const x = 20 + (i % 6) * 14 + rng.range(-3, 3)
      const y = 120 + Math.floor(i / 6) * 10 + rng.range(-3, 3)
      back += path(`M${n(x)},${n(y)}q5,-3 10,0q-5,3 -10,0m10,0l4,-3v6z`, mix(p.mid, p.dark, 0.65), 'opacity=".7"')
    }
    back += mountains(ctx, { y: HORIZON_Y + 10, hMin: 24, hMax: 52, count: 5, lit: mix(p.mid, p.dark, 0.4), shade: mix(p.mid, p.dark, 0.7), snow: '', wMin: 36, wMax: 70 })
    back += plain(ctx, { y: GROUND_Y - 10, amp: 4, cols: floorCols, edge: p.light })
    for (let i = 0; i < 5; i++) back += ellipse(rng.range(0, DW), rng.range(GROUND_Y, DH), rng.range(20, 50), 1.6, lighten(p.light, 0.5), 'opacity=".25"')
    back += rock(ctx, rng.range(20, 60), GROUND_Y + 4, 28, 13, rockCols, p.light)
    front += kelpRow(ctx, { count: 3, y: DH + 6, hMin: 50, hMax: 100, wMin: 8, wMax: 14, sway: 10, cols: [p.accent, mix(p.mid, p.dark, 0.3), p.dark], x0: -10, x1: 70 })
    front += rock(ctx, 300, DH, 44, 24, rockCols, p.light)
    front += bubbles(ctx, 14, lighten(p.light, 0.5))
  } else if (code === 'A') {
    back += skyRect(ctx, [darken(p.dark, 0.1), p.dark, mix(p.dark, p.mid, 0.3), mix(p.dark, p.mid, 0.55)])
    back += glow(ctx, lightX, 150, 180, p.mid, 0.4)
    back += cliff(ctx, -1, { inset: 80, jitter: 26, base: darken(p.dark, 0.35), rim: p.light })
    back += cliff(ctx, 1, { inset: 80, jitter: 26, base: darken(p.dark, 0.35), rim: p.light })
    back += cliff(ctx, -1, { inset: 40, jitter: 16, base: darken(p.dark, 0.6), rim: p.accent, top: 40 })
    back += cliff(ctx, 1, { inset: 40, jitter: 16, base: darken(p.dark, 0.6), rim: p.accent, top: 40 })
    back += mountains(ctx, { y: HORIZON_Y + 30, hMin: 20, hMax: 50, count: 6, lit: mix(p.dark, p.mid, 0.4), shade: darken(p.dark, 0.2), snow: '', wMin: 30, wMax: 60 })
    for (const x of [rng.range(60, 110), rng.range(210, 270)]) back += vent(ctx, x, GROUND_Y - 6, rng.range(8, 14), p.accent, darken(p.dark, 0.4))
    back += plain(ctx, { y: GROUND_Y - 10, amp: 4, cols: [mix(p.dark, p.mid, 0.35), darken(p.dark, 0.1), darken(p.dark, 0.5)], edge: p.accent })
    back += cracks(ctx, 7, p.accent, 0.55, GROUND_Y - 4)
    front += spires(ctx, rng.range(0, 30), DH + 4, { count: 3, hMin: 40, hMax: 90, w: 10, lit: p.accent, mid: darken(p.dark, 0.2), shade: '#050208', spread: 24 })
    front += spires(ctx, rng.range(290, 320), DH + 4, { count: 3, hMin: 30, hMax: 80, w: 10, lit: p.accent, mid: darken(p.dark, 0.2), shade: '#050208', spread: 24 })
    front += specks(ctx, { count: 34, color: p.light, rMin: 0.5, rMax: 1.4 })
    front += specks(ctx, { count: 12, color: p.accent, rMin: 0.8, rMax: 2, glowing: true })
  } else if (code === 'K') {
    back += skyRect(ctx, [lighten(p.mid, 0.2), mix(p.mid, p.dark, 0.2), mix(p.mid, p.dark, 0.65), p.dark])
    back += lightShafts(ctx, 7, p.accent, 0.35, 30)
    back += glow(ctx, lightX, -10, 140, p.accent, 0.35)
    back += kelpRow(ctx, { count: 9, y: HORIZON_Y + 40, hMin: 100, hMax: 170, wMin: 14, wMax: 24, sway: 12, cols: [mix(p.mid, p.dark, 0.5), mix(p.mid, p.dark, 0.7), p.dark] })
    back += rect(-SKY_PAD, 0, DW + 160, DH, lin(ctx, [`${p.mid}@0.35`, `${p.dark}@0.1`], 0, 0, 0, 1))
    back += kelpRow(ctx, { count: 7, y: GROUND_Y + 4, hMin: 90, hMax: 160, wMin: 14, wMax: 24, sway: 16, cols: [mix(p.light, p.mid, 0.4), p.mid, mix(p.mid, p.dark, 0.5)] })
    back += plain(ctx, { y: GROUND_Y - 8, amp: 3, cols: [mix(p.mid, p.light, 0.1), mix(p.dark, p.mid, 0.4), p.dark], edge: p.light })
    back += rock(ctx, rng.range(20, 60), GROUND_Y + 4, 26, 12, rockCols, p.light)
    front += kelpRow(ctx, { count: 3, y: DH + 8, hMin: 120, hMax: 190, wMin: 20, wMax: 30, sway: 18, cols: [p.mid, mix(p.dark, p.mid, 0.4), darken(p.dark, 0.3)], x0: -20, x1: 80 })
    front += kelpRow(ctx, { count: 3, y: DH + 8, hMin: 100, hMax: 170, wMin: 18, wMax: 26, sway: 18, cols: [p.mid, mix(p.dark, p.mid, 0.4), darken(p.dark, 0.3)], x0: 250, x1: 340 })
    front += specks(ctx, { count: 26, color: p.accent, rMin: 0.6, rMax: 1.9, glowing: true })
    front += bubbles(ctx, 6, lighten(p.light, 0.4))
  } else if (code === 'F') {
    back += skyRect(ctx, [lighten(p.mid, 0.55), lighten(p.mid, 0.15), p.mid, mix(p.mid, p.dark, 0.6)])
    back += lightShafts(ctx, 6, '#ffffff', 0.45, 24)
    for (let x = -10; x < DW + 20; x += rng.range(16, 30)) back += path(poly([[x, -10], [x + 10, -10], [x + 5 + rng.range(-3, 3), rng.range(12, 40)]]), lighten(p.mid, 0.6), 'opacity=".75"')
    back += rect(-SKY_PAD, -SKY_PAD, DW + 160, SKY_PAD + 6, lighten(p.mid, 0.7), 'opacity=".85"')
    back += mountains(ctx, { y: HORIZON_Y + 18, hMin: 26, hMax: 60, count: 6, lit: mix(p.mid, p.light, 0.4), shade: mix(p.mid, p.dark, 0.35), snow: '', wMin: 34, wMax: 68 })
    back += plain(ctx, { y: GROUND_Y - 10, amp: 4, cols: ['#ffffff', lighten(p.mid, 0.6), lighten(p.mid, 0.1)], edge: '#ffffff' })
    back += cracks(ctx, 4, p.mid, 0.3)
    back += rock(ctx, rng.range(20, 60), GROUND_Y + 4, 26, 12, ['#ffffff', lighten(p.mid, 0.5), p.mid], '#ffffff')
    front += spires(ctx, rng.range(10, 36), DH + 4, { count: 3, hMin: 40, hMax: 80, w: 14, lit: '#ffffff', mid: lighten(p.mid, 0.3), shade: mix(p.dark, p.mid, 0.3), spread: 24 })
    front += spires(ctx, rng.range(286, 312), DH + 4, { count: 3, hMin: 34, hMax: 70, w: 12, lit: '#ffffff', mid: lighten(p.mid, 0.3), shade: mix(p.dark, p.mid, 0.3), spread: 22 })
    front += bubbles(ctx, 12, '#ffffff')
  } else if (code === 'E') {
    back += skyRect(ctx, [darken(p.dark, 0.3), mix(p.dark, p.mid, 0.2), mix(p.mid, p.dark, 0.3), '#d85a18'])
    back += glow(ctx, lightX, GROUND_Y, 190, '#ff8a20', 0.5)
    back += lightShafts(ctx, 4, '#ff9a40', 0.18, -30)
    back += mountains(ctx, { y: HORIZON_Y + 24, hMin: 36, hMax: 72, count: 6, lit: mix(p.mid, p.dark, 0.4), shade: darken(p.dark, 0.2), snow: '', wMin: 30, wMax: 56 })
    for (const x of [rng.range(40, 110), rng.range(200, 280)]) back += vent(ctx, x, GROUND_Y - 6, rng.range(10, 16), '#ffb040', darken(p.dark, 0.2))
    back += plain(ctx, { y: GROUND_Y - 10, amp: 4, cols: [mix(p.dark, p.mid, 0.3), darken(p.dark, 0.1), darken(p.dark, 0.5)], edge: '#ff8a2a' })
    back += cracks(ctx, 8, '#ff6a14', 0.9, GROUND_Y - 4)
    front += spires(ctx, rng.range(10, 36), DH + 4, { count: 3, hMin: 30, hMax: 70, w: 14, lit: '#ff9040', mid: '#3a1810', shade: '#120504', spread: 24 })
    front += specks(ctx, { count: 22, color: '#ffc060', rMin: 0.8, rMax: 2, glowing: true })
    front += bubbles(ctx, 9, '#ffcf90')
  } else {
    back += skyRect(ctx, [mix(p.mid, p.light, 0.2), mix(p.mid, p.dark, 0.3), p.dark, darken(p.dark, 0.2)])
    back += lightShafts(ctx, 5, p.light, 0.25, 30)
    back += mountains(ctx, { y: HORIZON_Y + 14, hMin: 24, hMax: 50, count: 6, lit: mix(p.mid, p.light, 0.2), shade: mix(p.mid, p.dark, 0.5), snow: '', wMin: 34, wMax: 70 })
    back += plain(ctx, { y: GROUND_Y - 10, amp: 3, cols: floorCols, edge: p.light })
    back += rock(ctx, rng.range(20, 60), GROUND_Y + 4, 26, 12, rockCols, p.light)
    front += rock(ctx, 300, DH, 44, 24, rockCols, p.light)
    front += bubbles(ctx, 12, p.light)
  }
  return { back, front, lightX, lightY }
}

/**
 * Near-pure function. Builds the whole backdrop for a card.
 *
 * @param {object} ctx - drawing context
 * @param {string} code - faction letter
 * @param {boolean} aquatic - true for sea creatures: forces the underwater version
 * @returns {{back:string, front:string, groundY:number, lightX:number, lightY:number}}
 *
 * @example buildScene(ctx, 'F', false) // frost land scene, subject feet at groundY (198)
 * @example buildScene(ctx, 'K', false) // kelp is always underwater
 */
export function buildScene(ctx, code, aquatic) {
  const underwater = aquatic || code === 'A' || code === 'K'
  let s
  if (underwater) s = waterScene(ctx, code)
  else if (code === 'F') s = frostLand(ctx)
  else if (code === 'T') s = tideLand(ctx)
  else if (code === 'E') s = emberLand(ctx)
  else s = neutralLand(ctx)
  return { ...s, groundY: GROUND_Y }
}
