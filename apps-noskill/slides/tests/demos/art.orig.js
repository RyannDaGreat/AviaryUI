// Procedural "photographs": original layered landscapes drawn as SVG and returned as data URLs.
//   import art from './art.js';  art.dawnRidge(7)  ->  'data:image/svg+xml;base64,...'
// Every scene is deterministic for a given seed. Options: { portrait:true } renders a 1000x1400 crop-friendly
// frame instead of the default 1600x1000 (8:5) landscape.
// Techniques: seeded value-noise ridges, atmospheric gradients, blurred haze/glow, feTurbulence film grain, vignette.

// ----------------------------------------------------------------- utils --
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return h >>> 0 }
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const R = Math.round
const N1 = (v) => Math.round(v * 10) / 10
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
const rgb = (h) => { h = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) }
const hex = (c) => '#' + c.map((v) => clamp(R(v), 0, 255).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => lerp(v, y[i], t))) }

/** smooth 1-D value noise in [0,1] */
function makeNoise(r) {
  const v = Array.from({ length: 256 }, r)
  return (x) => {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f)
    return v[i & 255] * (1 - u) + v[(i + 1) & 255] * u
  }
}

/** relative-coordinate polygon / polyline path (compact) */
function poly(pts, close = true) {
  let d = '', px = 0, py = 0
  pts.forEach((p, i) => {
    const x = R(p[0]), y = R(p[1])
    d += i ? `l${x - px} ${y - py}` : `M${x} ${y}`
    px = x; py = y
  })
  return d + (close ? 'z' : '')
}
const rectP = (x, y, w, h) => `M${R(x)} ${R(y)}h${R(w)}v${R(h)}h${-R(w)}z`

// ----------------------------------------------------------- scene frame --
const COMMON_DEFS = [2, 4, 8, 16, 32, 64].map((s) => `<filter id="b${s}" x="-25%" y="-60%" width="150%" height="220%"><feGaussianBlur stdDeviation="${s}"/></filter>`).join('')

function toUrl(svg) {
  const b64 = typeof btoa === 'function' ? btoa(svg) : Buffer.from(svg).toString('base64')
  return 'data:image/svg+xml;base64,' + b64
}

function build(name, seed, opt, draw, finish = {}) {
  const portrait = !!(opt && opt.portrait)
  const W = portrait ? 1000 : 1600, H = portrait ? 1400 : 1000
  const sd = (seed | 0) || 1
  const r = mulberry32((hash(name) ^ Math.imul(sd, 2654435761)) >>> 0)
  let n = 0
  const c = {
    W, H, r, portrait, defs: [COMMON_DEFS], out: [],
    id: (p = 'g') => p + n++,
    add(s) { this.out.push(s) },
    def(s) { this.defs.push(s) },
    rr: (a, b) => a + (b - a) * r(),
    pick: (arr) => arr[Math.floor(r() * arr.length)],
    stops: (st) => st.map(([o, col, op = 1]) => `<stop offset="${o}" stop-color="${col}"${op < 1 ? ` stop-opacity="${op}"` : ''}/>`).join(''),
    /** linear gradient; box coords (0..1) unless user=true */
    lin(st, x1 = 0, y1 = 0, x2 = 0, y2 = 1, user = false) {
      const id = this.id('l')
      this.def(`<linearGradient id="${id}" x1="${N1(x1)}" y1="${N1(y1)}" x2="${N1(x2)}" y2="${N1(y2)}"${user ? ' gradientUnits="userSpaceOnUse"' : ''}>${this.stops(st)}</linearGradient>`)
      return `url(#${id})`
    },
    /** radial gradient in user space, optionally elliptical (sx, sy scale the unit circle) */
    rad(cx, cy, rx, ry, st) {
      const id = this.id('r')
      this.def(`<radialGradient id="${id}" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(${R(cx)} ${R(cy)}) scale(${R(rx)} ${R(ry)})">${this.stops(st)}</radialGradient>`)
      return `url(#${id})`
    },
    /** a ridge line made of fbm; returns {pts, line, closed, y(x)} */
    ridge(o) {
      const { base, amp, freq = 0.004, oct = 5, sharp = 0, step = 10, bottom = H + 6, tilt = 0, x0 = -10, x1 = W + 10 } = o
      const nz = makeNoise(r), nz2 = makeNoise(r), ph = r() * 200
      const f = (x) => {
        let a = 1, s = 0, tot = 0, fr = freq
        for (let k = 0; k < oct; k++) {
          let v = nz(x * fr + ph + k * 37)
          if (sharp) v = lerp(v, 1 - Math.abs(2 * v - 1), sharp)
          s += v * a; tot += a; a *= 0.5; fr *= 2.07
        }
        s = s / tot
        const t = clamp((s - 0.28) / 0.46, 0, 1.15)
        return base - amp * t + tilt * (x / W - 0.5) + nz2(x * 0.05) * (amp * 0.03)
      }
      const pts = []
      for (let x = x0; x <= x1 + 0.1; x += step) pts.push([x, f(x)])
      return { pts, f, y: f, line: poly(pts, false), closed: poly([[x0, bottom], ...pts, [x1, bottom]]) }
    },
    pine(x, yb, h, w, tiers = 4) {
      const top = yb - h, dy = h / tiers
      const right = [], left = []
      for (let k = 0; k < tiers; k++) {
        const yk = top + dy * (k + 1) * 0.94
        const wk = w * (0.3 + 0.7 * ((k + 1) / tiers)) * (0.86 + r() * 0.28)
        right.push([x + wk, yk]); left.push([x - wk, yk])
        if (k < tiers - 1) { right.push([x + wk * 0.5, yk - dy * 0.26]); left.push([x - wk * 0.5, yk - dy * 0.26]) }
      }
      const yl = top + dy * tiers * 0.94, tw = Math.max(1.5, w * 0.09)
      const pts = [[x, top], ...right, [x + tw, yl], [x + tw, yb], [x - tw, yb], [x - tw, yl], ...left.reverse()]
      return poly(pts)
    },
    bird(x, y, s) { return `M${R(x - s)} ${R(y)}q${R(s * 0.5)} ${R(-s * 0.7)} ${R(s)} ${R(s * 0.1)}q${R(s * 0.5)} ${R(-s * 0.8)} ${R(s)} ${R(-s * 0.1)}` },
    /** blobby rock: jagged upper outline of an ellipse, flat bottom at y+ry*0.3 */
    rock(cx, cy, rx, ry, n = 14) {
      const pts = [[cx - rx, cy + ry * 0.4]]
      for (let k = 0; k <= n; k++) {
        const a = Math.PI - (k / n) * Math.PI
        const j = 0.82 + r() * 0.3
        pts.push([cx + Math.cos(a) * rx * j, cy - Math.sin(a) * ry * j * (0.85 + r() * 0.25)])
      }
      pts.push([cx + rx, cy + ry * 0.4])
      return pts
    }
  }
  draw(c)

  // ---- finishing: vignette + film grain --------------------------------
  const vig = finish.vignette ?? 0.5, grain = finish.grain ?? 0.32
  const vg = c.rad(W / 2, H * 0.5, W * 0.78, H * 0.82, [[0.5, '#000', 0], [1, '#000', vig]])
  c.add(`<rect width="${W}" height="${H}" fill="${vg}"/>`)
  if (finish.tint) c.add(`<rect width="${W}" height="${H}" fill="${finish.tint[0]}" opacity="${finish.tint[1]}"/>`)
  c.def(`<filter id="grn" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="${(sd % 97) + 1}" stitchTiles="stitch"/><feColorMatrix values="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0"/><feComponentTransfer><feFuncR type="discrete" tableValues="0 1"/><feFuncG type="discrete" tableValues="0 1"/><feFuncB type="discrete" tableValues="0 1"/><feFuncA type="table" tableValues="0.9 0 0.9"/></feComponentTransfer></filter>`)
  c.add(`<rect width="${W}" height="${H}" filter="url(#grn)" opacity="${grain}"/>`)

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${c.defs.join('')}</defs>${c.out.join('')}</svg>`
  return toUrl(svg)
}

const stars = (c, count, top, bottom, band) => {
  const { W, r } = c
  const pS = [], pM = [], pL = []
  for (let i = 0; i < count; i++) {
    let x = r() * W, y = top + Math.pow(r(), 1.3) * (bottom - top)
    if (band && r() < 0.5) { // cluster along a diagonal band
      const t = r(), off = (r() + r() + r() - 1.5) * band.w
      x = band.x0 + (band.x1 - band.x0) * t - off * Math.sin(band.a); y = band.y0 + (band.y1 - band.y0) * t + off * Math.cos(band.a)
      if (y < top || y > bottom || x < 0 || x > W) continue
    }
    const q = r(), seg = `M${R(x)} ${R(y)}h0`
    ;(q < 0.78 ? pS : q < 0.96 ? pM : pL).push(seg)
  }
  c.add(`<g stroke="#fff" stroke-linecap="round" fill="none"><path d="${pS.join('')}" stroke-width="1.3" opacity=".6"/><path d="${pM.join('')}" stroke-width="2" opacity=".8"/><path d="${pL.join('')}" stroke-width="3" opacity=".95"/></g>`)
}

// ================================================================ SCENES ==

/** Misty mountain ridges at dawn, sun behind the far hills. */
function dawnRidge(seed = 1, opt) {
  return build('dawn', seed, opt, (c) => {
    const { W, H, r } = c
    const hz = H * 0.5
    c.add(`<rect width="${W}" height="${H}" fill="${c.lin([[0, '#1f2f62'], [0.28, '#58599b'], [0.5, '#c58aa6'], [0.72, '#f4b08c'], [1, '#ffe2ac']], 0, 0, 0, hz * 1.08, true)}"/>`)
    const sx = W * c.rr(0.28, 0.68), sy = hz - H * 0.015
    c.add(`<ellipse cx="${R(sx)}" cy="${R(sy)}" rx="${R(W * 0.55)}" ry="${R(H * 0.4)}" fill="${c.rad(sx, sy, W * 0.55, H * 0.4, [[0, '#fff3cf', 0.95], [0.12, '#ffdca4', 0.6], [0.45, '#ff9f8c', 0.2], [1, '#ff9f8c', 0]])}"/>`)
    // crepuscular rays
    let rays = ''
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.22 + c.rr(-0.05, 0.05), L = W * 0.9, wd = c.rr(0.03, 0.07)
      rays += `<path d="${poly([[sx, sy], [sx + Math.cos(a - wd) * L, sy + Math.sin(a - wd) * L], [sx + Math.cos(a + wd) * L, sy + Math.sin(a + wd) * L]])}"/>`
    }
    c.add(`<g fill="#fff0cc" opacity=".11" filter="url(#b16)">${rays}</g>`)
    // clouds
    let cl = '', cd = ''
    for (let i = 0; i < 9; i++) {
      const cx = c.rr(0, W), cy = c.rr(H * 0.1, hz * 0.8), rx = c.rr(120, 420), ry = c.rr(7, 20), a = c.rr(-3, 3)
      cd += `<ellipse cx="${R(cx)}" cy="${R(cy + ry * 1.3)}" rx="${R(rx)}" ry="${R(ry)}" transform="rotate(${N1(a)} ${R(cx)} ${R(cy)})"/>`
      cl += `<ellipse cx="${R(cx)}" cy="${R(cy)}" rx="${R(rx)}" ry="${R(ry)}" transform="rotate(${N1(a)} ${R(cx)} ${R(cy)})"/>`
    }
    c.add(`<g fill="#5a4a8c" opacity=".38" filter="url(#b16)">${cd}</g><g fill="#ffc7a6" opacity=".7" filter="url(#b16)">${cl}</g>`)
    c.add(`<circle cx="${R(sx)}" cy="${R(sy)}" r="${R(W * 0.03)}" fill="#fffbea" filter="url(#b4)"/>`)
    let birds = ''
    for (let i = 0; i < 6; i++) birds += c.bird(sx + c.rr(-260, 260), hz - H * c.rr(0.22, 0.34), c.rr(7, 14))
    c.add(`<path d="${birds}" stroke="#3a3358" stroke-width="2" fill="none" opacity=".6" stroke-linecap="round"/>`)

    const n = 8
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      const base = hz + H * (0.04 + 0.42 * Math.pow(t, 1.1)), amp = H * (0.07 + 0.2 * t)
      const col = mix('#d6a0b4', '#0f1e2c', Math.pow(t, 0.8))
      const haze = mix('#f9c9a6', '#56688a', t)
      const rd = c.ridge({ base, amp, freq: 0.0022 + 0.0011 * t, oct: 5, sharp: 0.62 - 0.3 * t, step: 8 + (1 - t) * 6 })
      const g = c.lin([[0, col], [1, mix(col, haze, 0.84 - 0.2 * t)]], 0, base - amp, 0, base + H * 0.1, true)
      c.add(`<path d="${rd.closed}" fill="${g}"/>`)
      if (t < 0.7) c.add(`<path d="${rd.line}" fill="none" stroke="#ffe3bd" stroke-width="1.6" opacity="${N1(0.38 * (1 - t))}"/>`)
      if (i >= n - 3) {
        let trees = ''
        const cnt = i === n - 1 ? 70 : i === n - 2 ? 110 : 100, sz = i === n - 1 ? 1.7 : i === n - 2 ? 0.95 : 0.55
        for (let k = 0; k < cnt; k++) {
          const x = r() * W, h = c.rr(46, 100) * sz
          trees += c.pine(x, rd.y(x) + 6, h, h * 0.17, i === n - 1 ? 5 : 4)
        }
        c.add(`<path d="${trees}" fill="${mix(col, '#050c14', 0.3)}"${i < n - 1 ? ' filter="url(#b2)"' : ''}/>`)
      }
      if (i < n - 1) {
        c.add(`<ellipse cx="${R(W * c.rr(0.3, 0.7))}" cy="${R(base + H * 0.04)}" rx="${R(W * 0.7)}" ry="${R(H * 0.035)}" fill="${haze}" opacity="${N1(0.62 - 0.25 * t)}" filter="url(#b32)"/>`)
      }
    }
  }, { vignette: 0.55, grain: 0.28 })
}

/** A lighthouse on sea cliffs at golden hour. */
function lighthouse(seed = 1, opt) {
  return build('light', seed, opt, (c) => {
    const { W, H, r, portrait } = c
    const hz = H * 0.56
    c.add(`<rect width="${W}" height="${H}" fill="${c.lin([[0, '#34487a'], [0.3, '#7e7aa4'], [0.55, '#e59d82'], [0.8, '#ffc98a'], [1, '#ffe6b0']], 0, 0, 0, hz * 1.04, true)}"/>`)
    const sx = W * (portrait ? 0.26 : 0.3), sy = hz - H * 0.035
    c.add(`<ellipse cx="${R(sx)}" cy="${R(sy)}" rx="${R(W * 0.6)}" ry="${R(H * 0.45)}" fill="${c.rad(sx, sy, W * 0.6, H * 0.45, [[0, '#fff0c0', 0.98], [0.1, '#ffd991', 0.7], [0.4, '#ff9d7a', 0.22], [1, '#ff9d7a', 0]])}"/>`)
    let cl = ''
    for (let i = 0; i < 8; i++) {
      const cx = c.rr(0, W), cy = c.rr(H * 0.12, hz * 0.85), rx = c.rr(140, 420), ry = c.rr(6, 18)
      cl += `<ellipse cx="${R(cx)}" cy="${R(cy)}" rx="${R(rx)}" ry="${R(ry)}"/>`
    }
    c.add(`<g fill="#ffb98a" opacity=".6" filter="url(#b16)">${cl}</g>`)
    c.add(`<circle cx="${R(sx)}" cy="${R(sy)}" r="${R(W * 0.026)}" fill="#fff9e0" filter="url(#b4)"/>`)
    // far headlands
    const h1 = c.ridge({ base: hz + 3, amp: H * 0.05, freq: 0.003, oct: 4, sharp: 0.3, step: 12 })
    c.add(`<path d="${h1.closed}" fill="${c.lin([[0, '#b58aa0'], [1, '#e3a98f']], 0, hz - 50, 0, hz + 6, true)}"/>`)
    // sea
    c.add(`<rect y="${R(hz)}" width="${W}" height="${R(H - hz)}" fill="${c.lin([[0, '#f6bb80'], [0.1, '#c98a8a'], [0.4, '#48628c'], [1, '#14233d']], 0, hz, 0, H, true)}"/>`)
    let refA = '', refB = ''
    for (let k = 0; k < 46; k++) {
      const y = hz + 4 + Math.pow(k, 1.45) * 2.6, w = 16 + k * 7.5 * c.rr(0.6, 1.3), x = sx + (r() - 0.5) * (14 + k * 3.2) - w / 2
      const rc = rectP(x, y, w, 2 + k * 0.28 * c.rr(0.6, 1.2))
      if (y > H) break
      if (k % 3) refA += rc; else refB += rc
    }
    c.add(`<g filter="url(#b4)"><path d="${refA}" fill="#ffe2a2" opacity=".62"/><path d="${refB}" fill="#fff4cc" opacity=".4"/></g>`)
    let wd = '', wl = ''
    for (let k = 0; k < 140; k++) {
      const y = hz + 8 + Math.pow(r(), 1.6) * (H - hz), len = 20 + (y - hz) * 0.18 * c.rr(0.5, 1.6), x = r() * W
      if (r() < 0.65) wd += `M${R(x)} ${R(y)}h${R(len)}`; else if (Math.abs(x - sx) < 340 + (y - hz)) wl += `M${R(x)} ${R(y)}h${R(len)}`
    }
    c.add(`<path d="${wd}" stroke="#0c1a34" stroke-width="2" opacity=".28" stroke-linecap="round"/><path d="${wl}" stroke="#ffd9a0" stroke-width="2" opacity=".3" stroke-linecap="round"/>`)
    c.add(`<rect y="${R(hz - 3)}" width="${W}" height="14" fill="#ffe3b0" opacity=".45" filter="url(#b4)"/>`)

    // cliff with lighthouse
    const lx = W * (portrait ? 0.62 : 0.77), plY = H * (portrait ? 0.68 : 0.66)
    const plx = lx - W * (portrait ? 0.22 : 0.17), cx0 = plx - W * (portrait ? 0.34 : 0.22)
    const nz = makeNoise(r), cliff = []
    for (let x = cx0; x <= W + 12; x += 10) {
      let y
      if (x < plx) { const t = (x - cx0) / (plx - cx0); y = lerp(H + 14, plY, Math.pow(smooth(t), 0.8)) + (nz(x * 0.06) - 0.5) * 46 * smooth(1 - Math.abs(t - 0.5) * 2) }
      else y = plY + (nz(x * 0.012) - 0.5) * 26 - ((x - plx) / (W - plx)) * H * 0.03
      cliff.push([x, y])
    }
    const clY = (x) => { let best = cliff[0]; for (const p of cliff) if (Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p; return best[1] }
    const ly = clY(lx)
    // light beams (behind tower)
    const th = H * (portrait ? 0.24 : 0.3), bw = th * 0.2, tw = bw * 0.6
    const lcx = lx, lcy = ly - th - th * 0.075
    c.add(`<g filter="url(#b16)"><path d="${poly([[lcx, lcy], [lcx - W * 1.1, lcy - H * 0.05], [lcx - W * 1.1, lcy + H * 0.1]])}" fill="${c.lin([[0, '#fff1b8', 0.7], [1, '#fff1b8', 0]], lcx, 0, lcx - W, 0, true)}"/></g>`)
    c.add(`<path d="${poly([...cliff, [W + 12, H + 14]])}" fill="${c.lin([[0, '#3b3240'], [0.35, '#241b2d'], [1, '#0f0a16']], 0, plY, 0, H, true)}"/>`)
    // lit facets, clipped to the cliff
    {
      const cid = c.id('c')
      c.def(`<clipPath id="${cid}"><path d="${poly([...cliff, [W + 12, H + 14]])}"/></clipPath>`)
      let fl = '', fd = ''
      for (let k = 0; k < 34; k++) {
        const x = c.rr(cx0 - 20, plx + 200), y = c.rr(plY - 20, H), sz = c.rr(30, 120)
        const tri = poly([[x, y], [x + sz * c.rr(0.5, 1.2), y + sz * c.rr(-0.4, 0.4)], [x + sz * c.rr(0, 0.6), y + sz * c.rr(0.6, 1.4)]])
        if (k % 2) fl += tri; else fd += tri
      }
      c.add(`<g clip-path="url(#${cid})"><path d="${fl}" fill="#e08a58" opacity=".07"/><path d="${fd}" fill="#000" opacity=".12"/><rect x="${R(cx0)}" y="${R(plY - 30)}" width="${R(W - cx0)}" height="${R(H - plY + 40)}" fill="${c.lin([[0, '#e58a52', 0.5], [0.3, '#8a4a52', 0.18], [0.7, '#000', 0]], cx0, 0, W, 0, true)}"/></g>`)
    }
    // strata
    let st = ''
    for (let k = 0; k < 26; k++) { const x = c.rr(cx0 + 30, plx + 40), y = c.rr(plY + 20, H); st += `M${R(x)} ${R(y)}l${R(c.rr(40, 150))} ${R(c.rr(-10, 14))}` }
    c.add(`<path d="${st}" stroke="#ffb98a" stroke-width="2" opacity=".1" fill="none"/>`)
    c.add(`<path d="${poly(cliff.filter((p) => p[0] < plx + 40), false)}" stroke="#f6b27a" stroke-width="3" fill="none" opacity=".75" filter="url(#b2)"/>`)
    // grass cap
    c.add(`<path d="${poly([...cliff.filter((p) => p[0] >= plx - 60), ...cliff.filter((p) => p[0] >= plx - 60).reverse().map((p) => [p[0], p[1] + 12 + (p[0] % 7)])])}" fill="#53562f" opacity=".85"/>`)
    // keeper's house
    const hx = lx + bw * 1.0, hw = bw * 2.2, hh = th * 0.17, hy = clY(hx) + 3
    c.add(`<path d="${rectP(hx, hy - hh, hw, hh)}" fill="#8b6c7a"/><path d="${poly([[hx - 6, hy - hh], [hx + hw / 2, hy - hh - hh * 0.55], [hx + hw + 6, hy - hh]])}" fill="#2f2540"/><path d="${rectP(hx + hw * 0.18, hy - hh * 0.62, hw * 0.16, hh * 0.3)}" fill="#ffd27a"/><path d="${rectP(hx + hw * 0.62, hy - hh * 0.62, hw * 0.16, hh * 0.3)}" fill="#ffd27a"/>`)
    // tower
    const bx = (t) => lerp(bw, tw, t) / 2
    const tower = poly([[lx - bx(0), ly + 2], [lx + bx(0), ly + 2], [lx + bx(1), ly - th], [lx - bx(1), ly - th]])
    const band = (t0, t1) => poly([[lx - bx(t0), ly - th * t0], [lx + bx(t0), ly - th * t0], [lx + bx(t1), ly - th * t1], [lx - bx(t1), ly - th * t1]])
    c.add(`<path d="${tower}" fill="#fff0d2"/><path d="${band(0.22, 0.4)}" fill="#bf4650"/><path d="${band(0.62, 0.8)}" fill="#bf4650"/>`)
    c.add(`<path d="${tower}" fill="${c.lin([[0, '#fff', 0], [0.45, '#7a5a78', 0.15], [1, '#2a1c3c', 0.78]], lx - bw / 2, 0, lx + bw / 2, 0, true)}"/>`)
    c.add(`<path d="${rectP(lx - tw * 0.85, ly - th - 7, tw * 1.7, 8)}" fill="#2a2338"/><path d="${rectP(lx - tw * 0.85, ly - th - 17, tw * 1.7, 2)}" fill="#2a2338"/>`)
    const lh = th * 0.12
    c.add(`<ellipse cx="${R(lcx)}" cy="${R(lcy)}" rx="${R(th * 0.9)}" ry="${R(th * 0.5)}" fill="${c.rad(lcx, lcy, th * 0.9, th * 0.5, [[0, '#fff2b0', 0.8], [0.3, '#ffd37a', 0.35], [1, '#ffd37a', 0]])}"/>`)
    c.add(`<path d="${rectP(lx - tw * 0.38, ly - th - 7 - lh, tw * 0.76, lh)}" fill="#ffeaa0"/><path d="M${R(lx - tw * 0.13)} ${R(ly - th - 7 - lh)}v${R(lh)}M${R(lx + tw * 0.13)} ${R(ly - th - 7 - lh)}v${R(lh)}" stroke="#3a2f45" stroke-width="2"/>`)
    c.add(`<path d="${poly([[lx - tw * 0.5, ly - th - 7 - lh], [lx, ly - th - 7 - lh * 2.2], [lx + tw * 0.5, ly - th - 7 - lh]])}" fill="#2a2338"/><circle cx="${R(lx)}" cy="${R(ly - th - 7 - lh * 2.35)}" r="3" fill="#2a2338"/>`)
    // foam at cliff foot + foreground rocks
    let foam = ''
    for (let k = 0; k < 9; k++) foam += `<ellipse cx="${R(cx0 + c.rr(-30, 160))}" cy="${R(H * c.rr(0.9, 0.99))}" rx="${R(c.rr(40, 130))}" ry="${R(c.rr(5, 12))}"/>`
    c.add(`<g fill="#fff3e0" opacity=".55" filter="url(#b8)">${foam}</g>`)
    const rk1 = c.rock(W * 0.12, H * 0.97, W * 0.2, H * 0.11, 16), rk2 = c.rock(W * 0.3, H * 1.0, W * 0.12, H * 0.07, 12)
    for (const [rk, col] of [[rk2, '#241b2c'], [rk1, '#150f1c']]) {
      c.add(`<path d="${poly(rk)}" fill="${col}"/><path d="${poly(rk.slice(1, -1), false)}" fill="none" stroke="#f6a468" stroke-width="2.4" opacity=".55" filter="url(#b2)"/>`)
    }
    let gulls = ''
    for (let i = 0; i < 5; i++) gulls += c.bird(sx + c.rr(-300, 220), hz - H * c.rr(0.12, 0.3), c.rr(9, 17))
    c.add(`<path d="${gulls}" stroke="#2b2238" stroke-width="2.2" fill="none" opacity=".7" stroke-linecap="round"/>`)
  }, { vignette: 0.5, grain: 0.3, tint: ['#ff9a4a', 0.05] })
}

/** Pine forest in morning fog with shafts of sun. */
function pineFog(seed = 1, opt) {
  return build('pine', seed, opt, (c) => {
    const { W, H, r, portrait } = c
    const fog = '#e2e8e2'
    c.add(`<rect width="${W}" height="${H}" fill="${c.lin([[0, '#b9cbc8'], [0.5, '#e9ede4'], [1, '#f3efdc']], 0, 0, 0, 1)}"/>`)
    const sx = W * c.rr(0.2, 0.36), sy = -H * 0.08
    c.add(`<ellipse cx="${R(sx)}" cy="${R(sy + H * 0.1)}" rx="${R(W * 0.7)}" ry="${R(H * 0.6)}" fill="${c.rad(sx, sy + H * 0.1, W * 0.7, H * 0.6, [[0, '#fffbe2', 1], [0.25, '#fff1c4', 0.8], [0.6, '#fff1c4', 0.3], [1, '#fff1c4', 0]])}"/>`)
    const rays = (op, n, blur) => {
      let s = ''
      for (let i = 0; i < n; i++) {
        const xt = sx + (i - n / 2) * (W / n) * c.rr(0.9, 1.5) + W * 0.25, wd = c.rr(26, 110), top = c.rr(0, 80)
        const g = c.lin([[0, '#fffbe0', 0.85], [0.75, '#fffbe0', 0.18], [1, '#fffbe0', 0]], sx, sy, xt, H, true)
        s += `<path d="${poly([[sx - 20 + top, sy], [sx + 40 + top, sy], [xt + wd, H], [xt - wd, H]])}" fill="${g}"/>`
      }
      c.add(`<g opacity="${op}" filter="url(#b${blur})">${s}</g>`)
    }
    const n = 6
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), tt = Math.pow(t, 1.1)
      const ground = H * (portrait ? 0.46 : 0.5) + H * 0.4 * tt
      const col = mix('#a9bab5', '#0a1713', Math.pow(t, 0.85))
      const rd = c.ridge({ base: ground, amp: H * (0.03 + 0.03 * t), freq: 0.003, oct: 3, step: 8, bottom: H + H * 0.25 })
      let trees = ''
      const spacing = [18, 22, 28, 40, 60, 90][i] * (portrait ? 1.0 : 1)
      const hMax = H * [0.1, 0.14, 0.22, 0.34, 0.52, 0.7][i], hMin = hMax * 0.6
      for (let x = -20; x < W + 20; x += spacing * c.rr(0.6, 1.4)) {
        if (i === 5 && x > W * 0.2 && x < W * 0.78) continue
        if (i === 4 && x > W * 0.4 && x < W * 0.62 && r() < 0.8) continue
        const h = c.rr(hMin, hMax)
        trees += c.pine(x, rd.y(x) + 8, h, h * 0.17, i < 2 ? 4 : i < 4 ? 5 : 6)
      }
      c.add(`<g fill="${col}"${i < 4 ? ` filter="url(#b2)"` : ''}><path d="${rd.closed}" transform="translate(0 ${R(-hMax * 0.16)})"/><path d="${trees}"/></g>`)
      if (i === 2) rays(0.5, 8, 8)
      if (i === 3) rays(0.38, 6, 16)
      if (i < n - 1) {
        const fy = ground - H * 0.2
        c.add(`<rect y="${R(fy)}" width="${W}" height="${R(H * 0.5)}" fill="${c.lin([[0, fog, 0], [0.45, fog, 0.72 - 0.4 * t], [1, fog, 0]])}"/>`)
      }
    }
    rays(0.5, 6, 16)
    // foreground trunks
    const trunk = (x, w, lean) => {
      const g = c.lin([[0, '#5a6a5e'], [0.22, '#212c27'], [1, '#070d0b']], x - w / 2, 0, x + w / 2, 0, true)
      let bark = ''
      for (let k = 0; k < 14; k++) { const bx = x + c.rr(-w * 0.45, w * 0.45); bark += `M${R(bx)} -10l${R(lean * 0.2 + c.rr(-5, 5))} ${H + 20}` }
      c.add(`<path d="${poly([[x - w / 2 * 0.8, -20], [x + w / 2 * 0.8 + lean, -20], [x + w / 2 + lean * 0.2, H + 20], [x - w / 2, H + 20]])}" fill="${g}"/><path d="${bark}" stroke="#000" opacity=".28" stroke-width="2" fill="none"/>`)
    }
    const tk = portrait ? 0.6 : 1
    trunk(W * 0.05, W * 0.07 * tk, 6)
    trunk(W * 0.96, W * 0.055 * tk, -8)
    // foreground ground fog + motes
    c.add(`<rect y="${R(H * 0.78)}" width="${W}" height="${R(H * 0.3)}" fill="${c.lin([[0, fog, 0], [0.7, '#cfd9d2', 0.55], [1, '#bccbc3', 0.65]])}"/>`)
    let motes = ''
    for (let k = 0; k < 46; k++) motes += `<circle cx="${R(r() * W)}" cy="${R(c.rr(H * 0.05, H * 0.85))}" r="${N1(c.rr(1.5, 5))}"/>`
    c.add(`<g fill="#fffbe8" opacity=".45" filter="url(#b2)">${motes}</g>`)
  }, { vignette: 0.42, grain: 0.3, tint: ['#6d8f86', 0.06] })
}

/** Starry night with aurora curtains over a mirror lake. */
function aurora(seed = 1, opt) {
  return build('aurora', seed, opt, (c) => {
    const { W, H, r, portrait } = c
    const hz = H * (portrait ? 0.66 : 0.66)
    const scn = []
    const add = (s) => scn.push(s)
    add(`<rect width="${W}" height="${hz + 20}" fill="${c.lin([[0, '#01030b'], [0.45, '#06142a'], [0.8, '#0c3340'], [1, '#14575a']], 0, 0, 0, hz, true)}"/>`)
    // milky way
    const a = portrait ? -62 : -26
    add(`<g transform="rotate(${a} ${R(W / 2)} ${R(H * 0.28)})"><ellipse cx="${R(W / 2)}" cy="${R(H * 0.28)}" rx="${R(W * 0.85)}" ry="${R(H * 0.1)}" fill="#8fa8ff" opacity=".2" filter="url(#b64)"/><ellipse cx="${R(W / 2)}" cy="${R(H * 0.28)}" rx="${R(W * 0.7)}" ry="${R(H * 0.035)}" fill="#dfe6ff" opacity=".16" filter="url(#b32)"/><ellipse cx="${R(W * 0.45)}" cy="${R(H * 0.3)}" rx="${R(W * 0.3)}" ry="${R(H * 0.012)}" fill="#02040a" opacity=".4" filter="url(#b16)"/></g>`)
    // stars
    const sc = { out: [], W, r, add(s) { this.out.push(s) } }
    const rad = (a * Math.PI) / 180
    stars(sc, portrait ? 700 : 900, 0, hz - 10, { x0: W * 0.05, y0: H * 0.28 - Math.sin(rad) * W * 0.45, x1: W * 0.95, y1: H * 0.28 + Math.sin(rad) * W * 0.45, w: H * 0.1, a: rad })
    add(sc.out.join(''))
    for (let i = 0; i < 6; i++) {
      const x = c.rr(W * 0.05, W * 0.95), y = c.rr(H * 0.04, hz * 0.7), s = c.rr(1.8, 3.2)
      add(`<circle cx="${R(x)}" cy="${R(y)}" r="${N1(s * 7)}" fill="#bcd0ff" opacity=".4" filter="url(#b8)"/><circle cx="${R(x)}" cy="${R(y)}" r="${N1(s)}" fill="#fff"/>`)
    }
    // aurora curtains
    const mask = c.id('m'), pat = c.id('p')
    let rects = '', xx = 0
    while (xx < 80) { rects += `<rect x="${R(xx)}" width="${N1(c.rr(1.5, 6))}" height="20" fill="#fff" opacity="${N1(c.rr(0.35, 1))}"/>`; xx += c.rr(5, 15) }
    c.def(`<pattern id="${pat}" width="83" height="20" patternUnits="userSpaceOnUse">${rects}</pattern><mask id="${mask}"><rect width="${W}" height="${H}" fill="url(#${pat})"/></mask>`)
    const curtains = [
      { y: hz * 0.58, A: H * 0.08, L: H * 0.34, c: ['#7a4cff', '#26e0b4', '#7dffb4', '#d6ffe6'], op: 1, f: 0.0042 },
      { y: hz * 0.5, A: H * 0.06, L: H * 0.26, c: ['#d04cff', '#3fb0ff', '#4dffd0', '#b8fff0'], op: 0.7, f: 0.0057 },
      { y: hz * 0.7, A: H * 0.05, L: H * 0.2, c: ['#5a62ff', '#19c9a0', '#5dff9c', '#c2ffdc'], op: 0.8, f: 0.0035 }
    ]
    curtains.forEach((k, i) => {
      const nz = makeNoise(r), nz2 = makeNoise(r), ph = r() * 50
      const bot = [], top = []
      for (let x = -20; x <= W + 20; x += 14) {
        const yb = k.y + Math.sin(x * k.f * (portrait ? 1.6 : 1) + ph) * k.A + (nz(x * 0.004 + ph) - 0.5) * k.A
        const L = k.L * (0.3 + 0.9 * nz2(x * 0.006 + ph * 2)) * (0.5 + 0.5 * Math.sin(x / W * 3 + i))
        bot.push([x, yb]); top.push([x + 30, yb - L])
      }
      const d = poly([...bot, ...top.reverse()])
      const g = c.lin([[0, k.c[0], 0], [0.4, k.c[1], 0.3], [0.8, k.c[2], 0.78], [1, k.c[3], 0.95]], 0, k.y - k.L * 1.2, 0, k.y + k.A * 1.3, true)
      add(`<g opacity="${k.op}"><path d="${d}" fill="${g}" filter="url(#b16)"/><path d="${d}" fill="${g}" mask="url(#${mask})" filter="url(#b4)" opacity=".5"/></g>`)
    })
    // mountains
    const m1 = c.ridge({ base: hz + 4, amp: H * 0.09, freq: 0.0028, oct: 5, sharp: 0.7, step: 10, bottom: hz + 6 })
    const m2 = c.ridge({ base: hz + 6, amp: H * 0.06, freq: 0.0045, oct: 5, sharp: 0.5, step: 10, bottom: hz + 6 })
    add(`<path d="${m1.closed}" fill="${c.lin([[0, '#0c2230'], [1, '#14474c']], 0, hz - H * 0.1, 0, hz, true)}"/><path d="${m1.line}" fill="none" stroke="#6af0c8" stroke-width="1.5" opacity=".18"/>`)
    add(`<path d="${m2.closed}" fill="#04101a"/>`)
    c.add(`<g id="scn">${scn.join('')}</g>`)
    // lake with reflection
    const lk = c.id('c')
    c.def(`<clipPath id="${lk}"><rect y="${R(hz)}" width="${W}" height="${R(H - hz)}"/></clipPath><filter id="rp" filterUnits="userSpaceOnUse" x="0" y="${R(hz)}" width="${W}" height="${R(H - hz)}"><feTurbulence type="fractalNoise" baseFrequency="0.003 0.1" numOctaves="2" seed="4" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="30" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="2 4"/></filter>`)
    c.add(`<rect y="${R(hz)}" width="${W}" height="${R(H - hz)}" fill="#02080e"/>`)
    c.add(`<g clip-path="url(#${lk})"><g filter="url(#rp)" opacity=".9"><use xlink:href="#scn" transform="translate(0 ${R(2 * hz)}) scale(1 -1)"/></g></g>`)
    c.add(`<rect y="${R(hz)}" width="${W}" height="${R(H - hz)}" fill="${c.lin([[0, '#06232a', 0.1], [0.5, '#030c14', 0.5], [1, '#010408', 0.88]])}"/>`)
    let rip = ''
    for (let k = 0; k < 90; k++) { const y = hz + 6 + Math.pow(r(), 1.5) * (H - hz), x = r() * W; rip += `M${R(x)} ${R(y)}h${R(c.rr(30, 160))}` }
    c.add(`<path d="${rip}" stroke="#9fffe0" stroke-width="1.5" opacity=".1" stroke-linecap="round"/><rect y="${R(hz - 2)}" width="${W}" height="16" fill="#58e8c0" opacity=".25" filter="url(#b4)"/>`)
    // shore: ground + pines + tent
    const sh = c.ridge({ base: H * 0.985, amp: H * 0.05, freq: 0.004, oct: 3, step: 16 })
    let pines = ''
    for (let i = 0; i < 18; i++) {
      const side = r() < 0.5 ? 0 : 1, x = side ? W - Math.pow(r(), 1.8) * W * 0.3 : Math.pow(r(), 1.8) * W * 0.3
      const h = c.rr(H * 0.14, H * 0.42), y0 = sh.y(x) + 10
      pines += c.pine(x, y0, h, h * 0.18, 5)
    }
    const tx = W * (portrait ? 0.62 : 0.7), ty = H * 0.972
    c.add(`<ellipse cx="${R(tx)}" cy="${R(ty - 10)}" rx="150" ry="70" fill="${c.rad(tx, ty - 10, 150, 70, [[0, '#ffb35a', 0.55], [1, '#ffb35a', 0]])}"/>`)
    c.add(`<path d="${sh.closed}" fill="#020609"/><path d="${pines}" fill="#020609"/>`)
    c.add(`<path d="${poly([[tx - 52, ty + 4], [tx, ty - 56], [tx + 52, ty + 4]])}" fill="#1c2431"/><path d="${poly([[tx - 14, ty + 4], [tx + 2, ty - 34], [tx + 22, ty + 4]])}" fill="#ffbb62"/>`)
  }, { vignette: 0.55, grain: 0.34 })
}

/** A harbour town at dusk with lit windows and reflections. */
function harbor(seed = 1, opt) {
  return build('harbor', seed, opt, (c) => {
    const { W, H, r, portrait } = c
    const qy = H * (portrait ? 0.62 : 0.66)
    c.add(`<rect width="${W}" height="${H}" fill="${c.lin([[0, '#161a48'], [0.3, '#4c3478'], [0.55, '#b4557f'], [0.8, '#f2946e'], [1, '#ffd08a']], 0, 0, 0, qy, true)}"/>`)
    c.add(`<ellipse cx="${R(W * 0.64)}" cy="${R(qy * 0.9)}" rx="${R(W * 0.5)}" ry="${R(H * 0.26)}" fill="${c.rad(W * 0.64, qy * 0.9, W * 0.5, H * 0.26, [[0, '#ffc98a', 0.8], [0.5, '#ff8f78', 0.25], [1, '#ff8f78', 0]])}"/>`)
    stars(Object.assign({ W, r }, { out: [], add(s) { c.add(s) } }), 130, 0, qy * 0.5)
    // moon
    const mx = W * 0.82, my = H * 0.13, mm = c.id('m')
    c.def(`<mask id="${mm}"><circle cx="${R(mx)}" cy="${R(my)}" r="34" fill="#fff"/><circle cx="${R(mx + 15)}" cy="${R(my - 8)}" r="30" fill="#000"/></mask>`)
    c.add(`<circle cx="${R(mx)}" cy="${R(my)}" r="90" fill="#ffe9c0" opacity=".25" filter="url(#b32)"/><rect x="${R(mx - 40)}" y="${R(my - 40)}" width="80" height="80" fill="#fff2d6" mask="url(#${mm})"/>`)
    // hill
    const hill = c.ridge({ base: qy - H * (portrait ? 0.26 : 0.3), amp: H * 0.07, freq: 0.0018, oct: 3, step: 14, tilt: H * 0.1 })
    // make it slope: left high, right low via tilt (negative on right)
    c.add(`<path d="${hill.closed}" fill="${c.lin([[0, '#3a2a5a'], [1, '#241a3c']], 0, qy * 0.4, 0, qy, true)}"/>`)
    // houses
    const bodies = [[], [], [], []], roofs = [[], [], []], wins = [], lit = []
    const rows = portrait ? 9 : 8, rowH = (qy - 14 - hill.y(W * 0.5) + H * 0.04) / rows
    for (let j = rows - 1; j >= 0; j--) {
      const yb = qy - 18 - j * rowH * 0.88
      const back = j / rows
      for (let x = -20; x < W; x += c.rr(34, 66)) {
        const top = hill.y(x)
        if (yb - 24 < top) continue
        const w = c.rr(34, 62), h = c.rr(26, 46) * (1 - back * 0.25), bi = Math.min(3, Math.floor(back * 4 + r() * 0.9))
        bodies[bi].push(rectP(x, yb - h, w, h))
        const rf = c.rr(10, 20)
        roofs[Math.min(2, Math.floor(back * 3))].push(poly([[x - 3, yb - h], [x + w / 2, yb - h - rf], [x + w + 3, yb - h]]))
        const cols = Math.max(2, Math.floor(w / 15))
        for (let k = 0; k < cols; k++) for (let rw = 0; rw < (h > 36 ? 2 : 1); rw++) {
          const wx = x + 6 + k * ((w - 12) / cols), wy = yb - h + 7 + rw * 17
          if (r() < 0.42) { lit.push([wx + 3, wy + 4]); wins.push(rectP(wx, wy, 6, 9)) }
        }
      }
    }
    const bc = ['#4a3568', '#3a2a58', '#2c2046', '#1e1634']
    c.add(bodies.map((b, i) => `<path d="${b.join('')}" fill="${bc[i]}"/>`).join(''))
    const rc = ['#2e2250', '#241a40', '#160f2a']
    c.add(roofs.map((b, i) => `<path d="${b.join('')}" fill="${rc[i]}"/>`).join(''))
    // church
    const chx = W * (portrait ? 0.3 : 0.36), chy = hill.y(chx) + 4
    c.add(`<path d="${rectP(chx - 13, chy - 110, 26, 112)}" fill="#2a1f46"/><path d="${poly([[chx - 17, chy - 110], [chx, chy - 170], [chx + 17, chy - 110]])}" fill="#190f30"/><circle cx="${R(chx)}" cy="${R(chy - 90)}" r="7" fill="#ffe0a0"/><path d="${rectP(chx - 4, chy - 60, 8, 16)}" fill="#ffc866"/>`)
    c.add(`<path d="${wins.join('')}" fill="#ffc866"/>`)
    c.add(`<g fill="#ffb450" opacity=".5" filter="url(#b4)">${lit.filter((_, i) => i % 2 === 0).map((p) => `<circle cx="${R(p[0])}" cy="${R(p[1])}" r="7"/>`).join('')}</g>`)
    // quay wall
    c.add(`<path d="${rectP(-5, qy - 6, W + 10, 22)}" fill="#120c22"/>`)
    const lamps = []
    for (let x = W * 0.08; x < W; x += W * 0.17) lamps.push(x + c.rr(-20, 20))
    c.add(lamps.map((x) => `<ellipse cx="${R(x)}" cy="${R(qy - 40)}" rx="52" ry="52" fill="${c.rad(x, qy - 40, 52, 52, [[0, '#ffd88a', 0.95], [0.3, '#ffbb60', 0.4], [1, '#ffbb60', 0]])}"/><path d="M${R(x)} ${R(qy - 4)}v-34" stroke="#0a0616" stroke-width="3"/><circle cx="${R(x)}" cy="${R(qy - 40)}" r="4.5" fill="#fff0c0"/>`).join(''))
    // water
    c.add(`<rect y="${R(qy + 14)}" width="${W}" height="${R(H - qy)}" fill="${c.lin([[0, '#a14d78'], [0.14, '#523a7a'], [0.5, '#1c1a4a'], [1, '#0b0c26']], 0, qy + 14, 0, H, true)}"/>`)
    let sk = ''
    for (let k = 0; k < 16; k++) sk += `<ellipse cx="${R(W * c.rr(0.3, 0.9))}" cy="${R(qy + 26 + k * 11 + r() * 8)}" rx="${R(c.rr(80, 340))}" ry="3"/>`
    c.add(`<g fill="#ffb27a" opacity=".24" filter="url(#b4)">${sk}</g>`)
    // reflections of windows & lamps (rippled)
    let rf = '', rfl = ''
    lit.forEach((p, i) => { if (i % 2) return; const ry = qy + 14 + (qy - p[1]) * 0.75; rf += rectP(p[0] - 3, ry, c.rr(4, 8), c.rr(12, 40)) })
    lamps.forEach((x) => { rfl += rectP(x - 5, qy + 18, 10, c.rr(110, 170)) })
    c.add(`<g filter="url(#rpl)" opacity=".8"><path d="${rf}" fill="#ffbf5c" opacity=".55"/><path d="${rfl}" fill="#ffd98c" opacity=".35"/></g>`)
    c.def(`<filter id="rpl" filterUnits="userSpaceOnUse" x="0" y="${R(qy)}" width="${W}" height="${R(H - qy)}"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.2" numOctaves="2" seed="9" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="18" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="1.2 2.4"/></filter>`)
    // boats
    for (let i = 0; i < 5; i++) {
      const bx = W * (0.12 + i * 0.19) + c.rr(-40, 40), by = qy + H * c.rr(0.07, 0.2), bw = c.rr(140, 220) * (1 + (by - qy) / H * 1.2), bh = bw * 0.16, mh = bw * 0.85
      const hull = poly([[bx, by], [bx + bw, by - bh * 0.3], [bx + bw * 0.88, by + bh], [bx + bw * 0.12, by + bh]])
      c.add(`<path d="${hull}" fill="#07051a" opacity=".4" transform="translate(0 ${R(bh * 2.2)}) scale(1 -1) translate(0 ${R(-2 * by)})" filter="url(#b4)"/>`)
      c.add(`<path d="${hull}" fill="#09061c"/><path d="M${R(bx + bw * 0.45)} ${R(by)}V${R(by - mh)}M${R(bx + bw * 0.45)} ${R(by - mh * 0.8)}L${R(bx + bw * 0.05)} ${R(by - bh * 0.4)}M${R(bx + bw * 0.45)} ${R(by - mh * 0.8)}L${R(bx + bw * 0.95)} ${R(by - bh * 0.3)}" stroke="#09061c" stroke-width="3" fill="none"/><circle cx="${R(bx + bw * 0.45)}" cy="${R(by - mh)}" r="4" fill="#ffd27a"/>`)
    }
  }, { vignette: 0.5, grain: 0.3 })
}

/** Desert dunes with long shadows and a tiny caravan. */
function dunes(seed = 1, opt) {
  return build('dunes', seed, opt, (c) => {
    const { W, H, r, portrait } = c
    const hz = H * 0.46
    c.add(`<rect width="${W}" height="${H}" fill="${c.lin([[0, '#3f78a8'], [0.45, '#9dc3d0'], [0.8, '#f2d8b0'], [1, '#ffe2b0']], 0, 0, 0, hz * 1.05, true)}"/>`)
    const sx = W * (portrait ? 0.3 : 0.22), sy = H * 0.14
    c.add(`<ellipse cx="${R(sx)}" cy="${R(sy)}" rx="${R(W * 0.5)}" ry="${R(H * 0.5)}" fill="${c.rad(sx, sy, W * 0.5, H * 0.5, [[0, '#fffbe6', 1], [0.1, '#fff0c0', 0.7], [0.4, '#ffe0a8', 0.25], [1, '#ffe0a8', 0]])}"/>`)
    c.add(`<circle cx="${R(sx)}" cy="${R(sy)}" r="${R(W * 0.03)}" fill="#fffef2" filter="url(#b4)"/>`)
    const far = c.ridge({ base: hz + 4, amp: H * 0.03, freq: 0.004, oct: 4, step: 14 })
    c.add(`<path d="${far.closed}" fill="#c0a6a0" opacity=".55" filter="url(#b2)"/>`)
    const n = 6
    let camelCrest = null
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      const base = hz + H * (0.04 + 0.3 * Math.pow(t, 1.05)) + H * 0.04, amp = H * (0.05 + 0.1 * t)
      const rd = c.ridge({ base, amp, freq: 0.0012 + 0.0008 * (1 - t) * 0 + 0.0003 * i, oct: 3, sharp: 0.55, step: 8 })
      const lit = mix('#f6d3a2', '#d27a40', Math.pow(t, 0.85)), shade = mix('#d6a283', '#7c3a2c', t)
      c.add(`<path d="${rd.closed}" fill="${c.lin([[0, lit], [1, mix(lit, '#a8562e', 0.35)]], 0, base - amp, 0, base + H * 0.16, true)}"/>`)
      // ripples on near layers
      if (i >= 3) {
        let rp = ''
        for (let k = 0; k < 70; k++) { const x = r() * W, y = rd.y(x) + c.rr(8, 90); rp += `M${R(x)} ${R(y)}q${R(c.rr(14, 30))} ${R(c.rr(-5, -1))} ${R(c.rr(30, 60))} 0` }
        c.add(`<path d="${rp}" stroke="#8a4020" stroke-width="1.6" opacity="${N1(0.1 + t * 0.12)}" fill="none" stroke-linecap="round"/>`)
      }
      // leeward shadow wedges
      const p = rd.pts
      let wedges = ''
      for (let k = 2; k < p.length - 2; k++) {
        if (p[k][1] < p[k - 1][1] && p[k][1] <= p[k + 1][1] && p[k][1] < p[k - 2][1]) { // local crest
          let e = k; while (e < p.length - 1 && p[e + 1][1] >= p[e][1]) e++
          if (e - k < 3) continue
          const P = p[k], V = p[e], dx = V[0] - P[0]
          wedges += poly(p.slice(k, e + 1), false) + `Q${R(P[0] + dx * 0.14)} ${R(V[1] + (V[1] - P[1]) * 0.05)} ${R(P[0])} ${R(P[1])}z`
          k = e
        }
      }
      c.add(`<path d="${wedges}" fill="${c.lin([[0, shade], [1, mix(shade, lit, 0.55)]], 0, base - amp, 0, base + amp, true)}" opacity=".92" filter="url(#b2)"/>`)
      c.add(`<path d="${rd.line}" fill="none" stroke="#fff0cc" stroke-width="${N1(1 + t)}" opacity="${N1(0.55 - 0.25 * t)}"/>`)
      if (i < n - 1) c.add(`<ellipse cx="${R(W / 2)}" cy="${R(base + H * 0.02)}" rx="${R(W * 0.7)}" ry="${R(H * 0.03)}" fill="#ffe6bc" opacity="${N1(0.38 - 0.2 * t)}" filter="url(#b32)"/>`)
      if (i === 2) camelCrest = rd
    }
    // caravan on the third crest
    if (camelCrest) {
      const s = H * 0.024
      let d = ''
      const x0 = portrait ? W * 0.1 : W * c.rr(0.5, 0.62)
      for (let k = 0; k < 4; k++) {
        const x = x0 + k * s * 4.4, y = camelCrest.y(x) + 3
        d += `<ellipse cx="${R(x)}" cy="${N1(y - s * 2.1)}" rx="${N1(s * 1.25)}" ry="${N1(s * 0.5)}"/>` +
          `<ellipse cx="${N1(x - s * 0.15)}" cy="${N1(y - s * 2.75)}" rx="${N1(s * 0.38)}" ry="${N1(s * 0.42)}"/>` +
          `<path d="M${N1(x + s * 0.95)} ${N1(y - s * 2.3)}Q${N1(x + s * 1.5)} ${N1(y - s * 3)} ${N1(x + s * 1.55)} ${N1(y - s * 3.7)}" stroke-width="${N1(s * 0.34)}" fill="none"/>` +
          `<ellipse cx="${N1(x + s * 1.85)}" cy="${N1(y - s * 3.78)}" rx="${N1(s * 0.4)}" ry="${N1(s * 0.18)}" transform="rotate(12 ${N1(x + s * 1.85)} ${N1(y - s * 3.78)})"/>` +
          `<path d="M${N1(x - s * 0.9)} ${N1(y - s * 2)}v${N1(s * 2)}M${N1(x - s * 0.45)} ${N1(y - s * 1.8)}v${N1(s * 1.8)}M${N1(x + s * 0.5)} ${N1(y - s * 1.8)}v${N1(s * 1.8)}M${N1(x + s * 0.9)} ${N1(y - s * 2)}v${N1(s * 2)}M${N1(x - s * 1.2)} ${N1(y - s * 2.2)}q${N1(-s * 0.3)} ${N1(s * 0.5)} ${N1(-s * 0.2)} ${N1(s * 1)}" stroke-width="${N1(s * 0.16)}" fill="none"/>`
      }
      c.add(`<g fill="#2e1a14" stroke="#2e1a14" stroke-linecap="round">${d}</g>`)
    }
    c.add(`<rect y="${R(H * 0.7)}" width="${W}" height="${R(H * 0.3)}" fill="${c.lin([[0, '#6a2a10', 0], [1, '#6a2a10', 0.4]])}"/>`)
    // sun haze over everything
    c.add(`<rect width="${W}" height="${H}" fill="${c.rad(sx, sy, W * 0.8, H * 0.8, [[0, '#fff4d0', 0.28], [1, '#fff4d0', 0]])}"/>`)
  }, { vignette: 0.4, grain: 0.34, tint: ['#ff9a40', 0.05] })
}

/** Sea stacks in long-exposure mist. */
function seaStacks(seed = 1, opt) {
  return build('stacks', seed, opt, (c) => {
    const { W, H, r, portrait } = c
    const hz = H * 0.6
    c.add(`<rect width="${W}" height="${H}" fill="${c.lin([[0, '#8fa2bf'], [0.45, '#d3d4da'], [0.78, '#f4d7c4'], [1, '#f8dfc4']], 0, 0, 0, hz, true)}"/>`)
    const sx = W * c.rr(0.5, 0.7), sy = hz - H * 0.06
    c.add(`<ellipse cx="${R(sx)}" cy="${R(sy)}" rx="${R(W * 0.55)}" ry="${R(H * 0.3)}" fill="${c.rad(sx, sy, W * 0.55, H * 0.3, [[0, '#fff7e6', 1], [0.25, '#fff0dc', 0.6], [1, '#fff0dc', 0]])}"/>`)
    let cl = '', cg = ''
    for (let i = 0; i < 9; i++) {
      const cx = c.rr(0, W), cy = c.rr(H * 0.06, hz * 0.8), rx = c.rr(180, 520), ry = c.rr(10, 26)
      cl += `<ellipse cx="${R(cx)}" cy="${R(cy)}" rx="${R(rx)}" ry="${R(ry)}"/>`
      cg += `<ellipse cx="${R(cx + 60)}" cy="${R(cy + ry * 1.5)}" rx="${R(rx * 0.8)}" ry="${R(ry * 0.7)}"/>`
    }
    c.add(`<g fill="#7b8498" opacity=".3" filter="url(#b16)">${cg}</g><g fill="#fff" opacity=".45" filter="url(#b16)">${cl}</g>`)
    // sea
    c.add(`<rect y="${R(hz)}" width="${W}" height="${R(H - hz)}" fill="${c.lin([[0, '#efd2c0'], [0.15, '#a4aabb'], [0.6, '#56637a'], [1, '#2f3a50']], 0, hz, 0, H, true)}"/>`)
    let sw = '', sd = ''
    for (let i = 0; i < 40; i++) {
      const y = hz + 6 + Math.pow(r(), 1.3) * (H - hz), rx = c.rr(120, 520), x = r() * W
      const e = `<ellipse cx="${R(x)}" cy="${R(y)}" rx="${R(rx)}" ry="${N1(c.rr(1.5, 5))}"/>`
      if (r() < 0.6) sw += e; else sd += e
    }
    c.add(`<g fill="#fff" opacity=".28" filter="url(#b4)">${sw}</g><g fill="#2a3448" opacity=".25" filter="url(#b4)">${sd}</g>`)
    const hzr = c.ridge({ base: hz + 2, amp: H * 0.02, freq: 0.004, oct: 3, step: 16 })
    c.add(`<path d="${hzr.closed}" fill="#b9b2c2" opacity=".5" filter="url(#b2)"/>`)
    // stacks
    const defs = [
      { x: 0.2, base: hz + H * 0.02, h: 0.2, w: 0.04, t: 0.82 },
      { x: 0.62, base: hz + H * 0.03, h: 0.27, w: 0.045, t: 0.62 },
      { x: 0.8, base: hz + H * 0.1, h: 0.42, w: 0.07, t: 0.3 },
      { x: 0.38, base: hz + H * 0.17, h: 0.58, w: 0.1, t: 0.05 }
    ]
    if (portrait) { defs[0].x = 0.22; defs[1].x = 0.8; defs[2].x = 0.7; defs[3].x = 0.3 }
    defs.forEach((d, i) => {
      const bx = d.x * W, bw = d.w * W * (portrait ? 1.6 : 1), h = d.h * H, base = d.base
      const nz = makeNoise(r)
      const left = [], right = []
      const K = 14
      for (let k = 0; k <= K; k++) {
        const u = k / K, y = base - h * u
        // wide foot, steep body, slightly leaning crown; right flank slopes more than left
        const lw = bw * (0.62 - 0.16 * Math.pow(u, 1.6)) + bw * 0.5 * Math.pow(1 - u, 6)
        const rw = bw * (0.55 - 0.3 * Math.pow(u, 1.2)) + bw * 0.9 * Math.pow(1 - u, 5)
        const lean = h * 0.04 * u
        left.push([bx - lw + lean + (nz(u * 7 + i * 3) - 0.5) * bw * 0.22, y])
        right.push([bx + rw + lean + (nz(u * 6 + 11 + i) - 0.5) * bw * 0.3, y])
      }
      const lt = left[K], rt = right[K]
      const topN = []
      const tn = 6
      for (let k = 1; k < tn; k++) { const u = k / tn; topN.push([lerp(lt[0], rt[0], u), base - h - (nz(u * 11 + i) * 0.045 + 0.01) * h * (k % 2 ? 1 : 0.55)]) }
      const pts = [...left, ...topN, ...right.reverse()]
      const d0 = poly(pts)
      const sid = c.id('s'), cid = c.id('c')
      const col = [mix('#8c8a9a', '#7a7788', d.t), mix('#3a3a48', '#6d6a7c', d.t), mix('#17171f', '#5a586a', d.t)]
      let strata = ''
      for (let k = 1; k < 14; k++) { const y = base - h * (k / 14) + c.rr(-6, 6); strata += `M${R(bx - bw)} ${R(y)}l${R(bw * 2)} ${R(c.rr(-14, 14))}` }
      const fpts = []
      for (let k = 0; k <= 8; k++) { const u = k / 8; fpts.push([bx + bw * (0.12 + (nz(u * 13 + 5) - 0.5) * 0.3) + h * 0.03 * u, base - h * u - h * 0.03]) }
      const facet = poly([[bx + bw * 3, base + 10], ...fpts, [bx + bw * 3, base - h - 20]])
      let cracks = ''
      for (let k = 0; k < 5; k++) { const cx = bx + bw * c.rr(-0.4, 0.4), cy = base - h * c.rr(0.3, 0.95); cracks += `M${R(cx)} ${R(cy)}l${R(c.rr(-8, 8))} ${R(h * c.rr(0.05, 0.2))}` }
      c.def(`<clipPath id="${cid}"><path d="${d0}"/></clipPath>`)
      c.add(`<use xlink:href="#${sid}" transform="translate(0 ${R(2 * base)}) scale(1 -1)" opacity=".2" filter="url(#b8)"/>`)
      c.add(`<g id="${sid}"><path d="${d0}" fill="${c.lin([[0, col[0]], [0.5, col[1]], [1, col[2]]], bx - bw / 2, 0, bx + bw / 2, 0, true)}"/><g clip-path="url(#${cid})"><path d="${strata}" stroke="#000" stroke-width="2" opacity="${N1(0.14 * (1 - d.t))}" fill="none"/><path d="${facet}" fill="#000" opacity="${N1(0.28 * (1 - d.t * 0.7))}"/><path d="${cracks}" stroke="#000" stroke-width="2" fill="none" opacity="${N1(0.3 * (1 - d.t))}"/><rect x="${R(bx - bw * 2)}" y="${R(base - h * 0.5)}" width="${R(bw * 4)}" height="${R(h * 0.5)}" fill="${c.lin([[0, '#fff', 0], [1, '#e6e2ec', 0.4 + d.t * 0.3]], 0, base - h * 0.5, 0, base, true)}"/></g><path d="${poly(left.concat(topN), false)}" fill="none" stroke="#fff3e6" stroke-width="2" opacity="${N1(0.4 * (1 - d.t * 0.6))}"/></g>`)
      c.add(`<ellipse cx="${R(bx)}" cy="${R(base)}" rx="${R(bw * 1.4)}" ry="${R(14 + h * 0.03)}" fill="#fff" opacity="${N1(0.55 + d.t * 0.2)}" filter="url(#b16)"/>`)
      if (i >= 2) {
        let sf = ''
        for (let k = 0; k < 6; k++) sf += `<ellipse cx="${R(bx + c.rr(-bw * 1.4, bw * 1.4))}" cy="${R(base + c.rr(2, 24))}" rx="${R(c.rr(30, 100))}" ry="${N1(c.rr(3, 8))}"/>`
        c.add(`<g fill="#fff" opacity=".7" filter="url(#b4)">${sf}</g>`)
      }
    })
    // low mist band
    c.add(`<rect y="${R(hz - H * 0.04)}" width="${W}" height="${R(H * 0.2)}" fill="${c.lin([[0, '#f4ece6', 0], [0.5, '#f4ece6', 0.4], [1, '#f4ece6', 0]])}"/>`)
    // foreground wet rocks
    const rk = c.rock(W * (portrait ? 0.85 : 0.1), H * 1.02, W * 0.26, H * 0.1, 18), rk2 = c.rock(W * (portrait ? 0.1 : 0.92), H * 1.03, W * 0.22, H * 0.085, 16)
    for (const q of [rk, rk2]) c.add(`<path d="${poly(q)}" fill="#13141c"/><path d="${poly(q.slice(1, -1), false)}" fill="none" stroke="#d8cfd8" stroke-width="2" opacity=".35" filter="url(#b2)"/>`)
    let g = ''
    for (let i = 0; i < 5; i++) g += c.bird(c.rr(W * 0.1, W * 0.9), c.rr(H * 0.1, hz * 0.7), c.rr(8, 15))
    c.add(`<path d="${g}" stroke="#4a4a5a" stroke-width="2" fill="none" opacity=".6" stroke-linecap="round"/>`)
  }, { vignette: 0.42, grain: 0.3 })
}

/**
 * Crop fractions {l,t,r,b} that show the region of an image (aspect ar = w/h) centred on (cx,cy) in a w x h frame,
 * zoomed by `zoom` beyond "cover", without distortion (the renderer stretches the cropped area to the frame).
 */
function crop(ar, w, h, cx = 0.5, cy = 0.5, zoom = 1) {
  const fw = Math.max(w, h * ar) * zoom, fh = fw / ar
  const vw = Math.min(1, w / fw), vh = Math.min(1, h / fh)
  const l = clamp(cx - vw / 2, 0, 1 - vw), t = clamp(cy - vh / 2, 0, 1 - vh)
  return { l: N1(l * 1000) / 1000, t: N1(t * 1000) / 1000, r: N1((1 - vw - l) * 1000) / 1000, b: N1((1 - vh - t) * 1000) / 1000 }
}

const art = { crop, dawnRidge, lighthouse, pineFog, aurora, harbor, dunes, seaStacks, ASPECT_L: 1.6, ASPECT_P: 1000 / 1400 }
art.all = ['dawnRidge', 'lighthouse', 'pineFog', 'aurora', 'harbor', 'dunes', 'seaStacks']
export { dawnRidge, lighthouse, pineFog, aurora, harbor, dunes, seaStacks }
export default art
