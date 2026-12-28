// Procedural "photographs": original layered landscapes drawn as SVG and returned as data URLs.
//   import art from './art.js';  art.dawnRidge(7)  ->  'data:image/svg+xml;base64,...'
// Every scene is deterministic for a given seed. Options: { portrait:true } renders a 1000x1400 crop-friendly
// frame instead of the default 1600x1000 (8:5) landscape.
// Techniques: seeded value-noise ridges, atmospheric gradients, vignette. NO SVG filters at all (they are very slow to
// rasterise on CPU): soft haze / glows / clouds are exact gaussian-blur profiles baked into gradients or stacks of
// feathered shapes, and the film grain is a small deterministic palette-PNG tile repeated with an SVG <pattern>.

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

// ------------------------------------------------- soft-edge (blur) maths --
const erf = (x) => {
  const s = x < 0 ? -1 : 1; x = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * x)
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x))
}
/** profile across a slab of half-thickness ry blurred with gaussian sigma s, at signed distance y from its centre line */
const slab = (y, ry, s) => 0.5 * (erf((y + ry) / (s * 1.41421)) - erf((y - ry) / (s * 1.41421)))
/** radial profile of a disc of radius r blurred with gaussian sigma s (numeric 2-D convolution) */
const GRID = (() => {
  const p = []; let tot = 0
  for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) { const x = i / 3.4, y = j / 3.4, w = Math.exp(-(x * x + y * y) / 2); p.push([x, y, w]); tot += w }
  return p.map((q) => [q[0], q[1], q[2] / tot])
})()
const discBlur = (rho, r, s) => {
  let a = 0
  for (const [x, y, w] of GRID) { const px = rho + x * s, py = y * s, d2 = px * px + py * py - r * r; if (d2 <= 0) a += w; else if (d2 < r * 0.4 + 1) a += w * (1 - d2 / (r * 0.4 + 1)) }
  return Math.min(1, a)
}
/** n nested contours of a slab (half-thickness ry) blurred by sigma s: [{y: half-thickness, A: cumulative alpha 0..peak}] outermost first */
const contours = (ry, s, n) => {
  const peak = slab(0, ry, s), top = ry + 3 * s, out = []
  for (let j = 0; j < n; j++) {
    const lvl = (peak * (j + 0.5)) / n
    let lo = 0, hi = top
    for (let it = 0; it < 18; it++) { const m = (lo + hi) / 2; if (slab(m, ry, s) > lvl) lo = m; else hi = m }
    out.push({ y: Math.max(1, lo), A: (peak * (j + 1)) / n })
  }
  return out
}
const F3 = (v) => String(Math.round(v * 1000) / 1000)

// ------------------------------------------------------ film-grain tile --
// A deterministic 128x128 4-bit palette PNG (stored deflate, no compression needed: ~9 KB). Palette 0..7 = black,
// 8..15 = white, alpha growing with the distance from the middle of the noise range - like the old feTurbulence grain.
const crcTable = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]
function pngChunk(type, data) {
  const t = [...type].map((ch) => ch.charCodeAt(0)), body = [...t, ...data]
  return [...u32(data.length), ...body, ...u32(crc32(body))]
}
let grainUrl = null
function grainTile() {
  if (grainUrl) return grainUrl
  const S = 128, r = mulberry32(0x9e3779b9)
  // white (approximately gaussian) noise, normalised; tiles seamlessly because it has no spatial correlation
  const g = new Float32Array(S * S)
  for (let i = 0; i < g.length; i++) g[i] = r() + r() + r() - 1.5
  const sm = new Float32Array(S * S)
  let sum = 0, sq = 0
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = g[y * S + x]
    sm[y * S + x] = v; sum += v; sq += v * v
  }
  const mean = sum / sm.length, sd = Math.sqrt(sq / sm.length - mean * mean)
  const raw = []
  for (let y = 0; y < S; y++) {
    raw.push(0)
    for (let x = 0; x < S; x += 2) {
      const q = (i) => { const z = (sm[y * S + i] - mean) / sd; const a = Math.min(7, Math.floor(Math.abs(z) * 3.2)); return z < 0 ? 7 - a : 8 + a }
      raw.push((q(x) << 4) | q(x + 1))
    }
  }
  const idat = [0x78, 0x01]
  for (let o = 0; o < raw.length; o += 65535) {
    const n = Math.min(65535, raw.length - o)
    idat.push(o + n >= raw.length ? 1 : 0, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255)
    for (let i = 0; i < n; i++) idat.push(raw[o + i])
  }
  let a = 1, b = 0
  for (const v of raw) { a = (a + v) % 65521; b = (b + a) % 65521 }
  idat.push(...u32(((b << 16) | a) >>> 0))
  const pal = [], trns = []
  for (let k = 0; k < 16; k++) {
    const white = k >= 8, lvl = white ? k - 8 : 7 - k
    pal.push(white ? 255 : 0, white ? 255 : 0, white ? 255 : 0)
    trns.push(Math.round(Math.min(0.9, 0.03 + lvl * 0.075) * 255))
  }
  const bytes = [137, 80, 78, 71, 13, 10, 26, 10, ...pngChunk('IHDR', [...u32(S), ...u32(S), 4, 3, 0, 0, 0]), ...pngChunk('PLTE', pal), ...pngChunk('tRNS', trns), ...pngChunk('IDAT', idat), ...pngChunk('IEND', [])]
  let bin = ''
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.slice(i, i + 8192))
  grainUrl = 'data:image/png;base64,' + b64(bin)
  return grainUrl
}

// ----------------------------------------------------------- scene frame --
function b64(s) { return typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64') }
function toUrl(svg) { return 'data:image/svg+xml;base64,' + b64(svg) }

function build(name, seed, opt, draw, finish = {}) {
  const portrait = !!(opt && opt.portrait)
  const W = portrait ? 1000 : 1600, H = portrait ? 1400 : 1000
  const sd = (seed | 0) || 1
  const r = mulberry32((hash(name) ^ Math.imul(sd, 2654435761)) >>> 0)
  let n = 0
  const c = {
    W, H, r, portrait, defs: [], out: [], cache: {},
    id: (p = 'g') => p + n++,
    /** cached gradient def: key -> id (make() returns the gradient markup given the new id) */
    cached(key, make) {
      if (!this.cache[key]) { const id = this.id('k'); this.cache[key] = id; this.def(make(id)) }
      return `url(#${this.cache[key]})`
    },
    /** full-width horizontal haze band == a gaussian-blurred slab (centre y, half-thickness ry, sigma s); exact profile */
    band(y, ry, s, col, op, x0 = -10, x1 = W + 10) {
      const E = ry + 2.7 * s, N = 11, st = []
      for (let k = 0; k < N; k++) st.push(`<stop offset="${F3(k / (N - 1))}" stop-color="${col}" stop-opacity="${F3(op * slab(-E + (2 * E * k) / (N - 1), ry, s))}"/>`)
      const f = this.cached('b' + col + op + R(ry * 4) + R(s * 4), (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${st.join('')}</linearGradient>`)
      return `<rect x="${R(x0)}" y="${R(y - E)}" width="${R(x1 - x0)}" height="${R(2 * E)}" fill="${f}"/>`
    },
    /** round glow == gaussian-blurred disc; cx,cy,r,sigma; colour + opacity (radial gradient shared by shape) */
    halo(cx, cy, r, s, col, op = 1, q = 4) {
      r = Math.max(1, Math.round((r / s) * q)) / q * s // quantised so that gradients can be shared
      const E = r + 2.8 * s, N = 12, st = []
      for (let k = 0; k < N; k++) { const u = k / (N - 1); st.push(`<stop offset="${F3(u)}" stop-color="${col}" stop-opacity="${F3(discBlur(u * E, r, s))}"/>`) }
      const f = this.cached('h' + col + R((r / s) * q), (id) => `<radialGradient id="${id}">${st.join('')}</radialGradient>`)
      return `<circle cx="${N1(cx)}" cy="${N1(cy)}" r="${N1(E)}" fill="${f}"${op < 1 ? ` fill-opacity="${F3(op)}"` : ''}/>`
    },
    /** blurred ellipse == stack of n feathered ellipses following the gaussian contour offsets (plain fills, no filters) */
    blob(cx, cy, rx, ry, s, col, op, rot = 0, n = 4) {
      let out = '', prev = 0
      for (const { y, A: A0 } of contours(ry, s, n)) {
        const A = op * A0, p = 1 - (1 - A) / (1 - prev); prev = A
        out += `<ellipse cx="${R(cx)}" cy="${R(cy)}" rx="${R(rx + y - ry)}" ry="${N1(y)}" fill-opacity="${F3(p)}"${rot ? ` transform="rotate(${N1(rot)} ${R(cx)} ${R(cy)})"` : ''}/>`
      }
      return `<g fill="${col}">${out}</g>`
    },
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
  const ph = (hash(name) + sd * 37) % 128, pv = (hash(name) * 7 + sd * 91) % 128
  c.def(`<pattern id="grp" width="128" height="128" patternUnits="userSpaceOnUse" patternTransform="translate(${ph} ${pv})"><image width="128" height="128" style="image-rendering:pixelated" xlink:href="${grainTile()}"/></pattern>`)
  c.add(`<rect width="${W}" height="${H}" fill="url(#grp)" fill-opacity="${F3(grain * 0.8)}"/>`)

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${c.defs.join('')}</defs>${c.out.join('')}</svg>`
  return toUrl(svg)
}

/** soft-edged polygon: n nested copies following the gaussian contours of a wedge/band of half-width ry blurred by s.
 *  mk(k) -> path data of the shape with its half-width scaled by k (k = contour half-width / ry) */
const feather = (mk, fill, op, ry, s, n = 6) => {
  let prev = 0
  return contours(ry, s, n).map(({ y, A: A0 }) => {
    const A = op * A0, p = 1 - (1 - A) / (1 - prev), was = prev; prev = A
    // fill may be a function (cumulative alpha now, before) -> paint, for gradients whose own alpha must be re-derived per layer
    if (typeof fill === 'function') return `<path d="${mk(y / ry)}" fill="${fill(A, was)}"/>`
    return `<path d="${mk(y / ry)}"${fill ? ` fill="${fill}"` : ''} fill-opacity="${F3(p)}"/>`
  }).join('')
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
    const q = r()
    // small stars are tiny filled squares (much cheaper than stroked round dots); only the few big ones are round dots
    if (q < 0.78) pS.push(`M${R(x)} ${R(y)}h1.3v1.3h-1.3z`); else if (q < 0.96) pM.push(`M${R(x) - 0.5} ${R(y) - 0.5}h2v2h-2z`); else pL.push(`M${R(x)} ${R(y)}h0`)
  }
  c.add(`<g fill="#fff"><path d="${pS.join('')}" fill-opacity=".6"/><path d="${pM.join('')}" fill-opacity=".8"/></g><path d="${pL.join('')}" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".95"/>`)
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
      // a blurred ray fades out towards the sun (it is narrower than the blur there)
      const gr = c.lin([0, 0.08, 0.16, 0.3, 0.5, 0.75, 1].map((u) => [u, '#fff0cc', F3(slab(0, u * L * wd, 16))]), sx, sy, sx + Math.cos(a) * L, sy + Math.sin(a) * L, true)
      rays += feather((k) => poly([[sx, sy], [sx + Math.cos(a - wd * k) * L, sy + Math.sin(a - wd * k) * L], [sx + Math.cos(a + wd * k) * L, sy + Math.sin(a + wd * k) * L]]), gr, 0.085, L * wd, 16, 5)
    }
    c.add(`<g fill="#fff0cc">${rays}</g>`)
    // clouds
    let cl = '', cd = ''
    for (let i = 0; i < 9; i++) {
      const cx = c.rr(0, W), cy = c.rr(H * 0.1, hz * 0.8), rx = c.rr(120, 420), ry = c.rr(7, 20), a = c.rr(-3, 3)
      cd += c.blob(cx, cy + ry * 1.3, rx, ry, 16, '#5a4a8c', 0.38, a, 5)
      cl += c.blob(cx, cy, rx, ry, 16, '#ffc7a6', 0.7, a, 5)
    }
    c.add(cd + cl)
    c.add(c.halo(sx, sy, W * 0.03, 4, '#fffbea'))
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
        c.add(`<path d="${trees}" fill="${mix(col, '#050c14', 0.3)}"/>`)
      }
      if (i < n - 1) {
        c.rr(0.3, 0.7) // (keeps the seed stream of the original blurred ellipse)
        c.add(c.band(base + H * 0.04, H * 0.035, 32, haze, N1(0.62 - 0.25 * t)))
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
      cl += c.blob(cx, cy, rx, ry, 16, '#ffb98a', 0.6, 0, 5)
    }
    c.add(cl)
    c.add(c.halo(sx, sy, W * 0.026, 4, '#fff9e0'))
    // far headlands
    const h1 = c.ridge({ base: hz + 3, amp: H * 0.05, freq: 0.003, oct: 4, sharp: 0.3, step: 12 })
    c.add(`<path d="${h1.closed}" fill="${c.lin([[0, '#b58aa0'], [1, '#e3a98f']], 0, hz - 50, 0, hz + 6, true)}"/>`)
    // sea
    c.add(`<rect y="${R(hz)}" width="${W}" height="${R(H - hz)}" fill="${c.lin([[0, '#f6bb80'], [0.1, '#c98a8a'], [0.4, '#48628c'], [1, '#14233d']], 0, hz, 0, H, true)}"/>`)
    let refA = '', refB = ''
    for (let k = 0; k < 46; k++) {
      const y = hz + 4 + Math.pow(k, 1.45) * 2.6, w = 16 + k * 7.5 * c.rr(0.6, 1.3), x = sx + (r() - 0.5) * (14 + k * 3.2) - w / 2
      const rh = 2 + k * 0.28 * c.rr(0.6, 1.2)
      if (y > H) break
      if (k % 3) refA += c.blob(x + w / 2, y + rh / 2, w / 2, rh / 2, 4, '#ffe2a2', 0.62, 0, 4); else refB += c.blob(x + w / 2, y + rh / 2, w / 2, rh / 2, 4, '#fff4cc', 0.4, 0, 4)
    }
    c.add(refA + refB)
    let wd = '', wl = ''
    for (let k = 0; k < 140; k++) {
      const y = hz + 8 + Math.pow(r(), 1.6) * (H - hz), len = 20 + (y - hz) * 0.18 * c.rr(0.5, 1.6), x = r() * W
      if (r() < 0.65) wd += `M${R(x)} ${R(y)}h${R(len)}`; else if (Math.abs(x - sx) < 340 + (y - hz)) wl += `M${R(x)} ${R(y)}h${R(len)}`
    }
    c.add(`<path d="${wd}" stroke="#0c1a34" stroke-width="2" opacity=".28" stroke-linecap="round"/><path d="${wl}" stroke="#ffd9a0" stroke-width="2" opacity=".3" stroke-linecap="round"/>`)
    c.add(c.band(hz + 4, 7, 4, '#ffe3b0', 0.45))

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
    {
      // light beam: feathered wedge that is faint near the lamp (narrower than the blur there)
      const bu = [0, 0.03, 0.07, 0.13, 0.25, 0.45, 0.7, 1]
      const bg = (A, was) => c.lin(bu.map((u) => { const g = 0.7 * (1 - u) * slab(0, H * 0.075 * (u / 1.1), 16); return [u, '#fff1b8', F3(1 - (1 - g * A) / (1 - g * was))] }), lcx, 0, lcx - W, 0, true)
      const my = lcy + H * 0.025
      c.add(feather((k) => poly([[lcx, my], [lcx - W * 1.1, my - H * 0.075 * k], [lcx - W * 1.1, my + H * 0.075 * k]]), bg, 1, H * 0.075, 16, 5))
    }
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
    c.add(`<path d="${poly(cliff.filter((p) => p[0] < plx + 40), false)}" stroke="#f6b27a" stroke-width="3" fill="none" opacity=".75"/>`)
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
    for (let k = 0; k < 9; k++) { const fx = cx0 + c.rr(-30, 160), fy = H * c.rr(0.9, 0.99), fw = c.rr(40, 130), fh = c.rr(5, 12); foam += c.blob(fx, fy, fw, fh, 8, '#fff3e0', 0.55, 0, 4) }
    c.add(foam)
    const rk1 = c.rock(W * 0.12, H * 0.97, W * 0.2, H * 0.11, 16), rk2 = c.rock(W * 0.3, H * 1.0, W * 0.12, H * 0.07, 12)
    for (const [rk, col] of [[rk2, '#241b2c'], [rk1, '#150f1c']]) {
      c.add(`<path d="${poly(rk)}" fill="${col}"/><path d="${poly(rk.slice(1, -1), false)}" fill="none" stroke="#f6a468" stroke-width="5" opacity=".18"/><path d="${poly(rk.slice(1, -1), false)}" fill="none" stroke="#f6a468" stroke-width="2.2" opacity=".5"/>`)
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
        s += feather((k) => poly([[sx + 10 + top - 30 - wd * (k - 1), sy], [sx + 10 + top + 30 + wd * (k - 1), sy], [xt + wd * k, H], [xt - wd * k, H]]), g, op * 0.88, wd, blur, blur > 8 ? 6 : 4)
      }
      c.add(s)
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
      c.add(`<g fill="${col}"><path d="${rd.closed}" transform="translate(0 ${R(-hMax * 0.16)})"/><path d="${trees}"/></g>`)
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
    for (let k = 0; k < 46; k++) { const mx = r() * W, my = c.rr(H * 0.05, H * 0.85); motes += c.halo(mx, my, c.rr(1.5, 5), 2, '#fffbe8', 0.45, 1.5) }
    c.add(motes)
  }, { vignette: 0.42, grain: 0.3, tint: ['#6d8f86', 0.06] })
}

/** Starry night with aurora curtains over a mirror lake. */
function aurora(seed = 1, opt) {
  return build('aurora', seed, opt, (c) => {
    const { W, H, r, portrait } = c
    const hz = H * (portrait ? 0.66 : 0.66)
    const lr = mulberry32(0x5eed + ((seed | 0) || 1)) // private stream for new decoration, keeps the scene's own stream intact
    // ---- sky + milky way (drawn once, re-used flipped in the lake)
    const a = portrait ? -62 : -26
    const sky = [`<rect width="${W}" height="${R(hz + 20)}" fill="${c.lin([[0, '#01030b'], [0.45, '#06142a'], [0.8, '#0c3340'], [1, '#14575a']], 0, 0, 0, hz, true)}"/>`]
    sky.push(`<g transform="rotate(${a} ${R(W / 2)} ${R(H * 0.28)})">${c.blob(W / 2, H * 0.28, W * 0.85, H * 0.1, 64, '#8fa8ff', 0.2, 0, 8)}${c.blob(W / 2, H * 0.28, W * 0.7, H * 0.035, 32, '#dfe6ff', 0.16, 0, 6)}${c.blob(W * 0.45, H * 0.3, W * 0.3, H * 0.012, 16, '#02040a', 0.4, 0, 4)}</g>`)
    c.def(`<g id="sk">${sky.join('')}</g>`)
    c.add('<use xlink:href="#sk"/>')
    // ---- stars
    const sc = { out: [], W, r, add(s) { this.out.push(s) } }
    const rad = (a * Math.PI) / 180
    stars(sc, portrait ? 700 : 900, 0, hz - 10, { x0: W * 0.05, y0: H * 0.28 - Math.sin(rad) * W * 0.45, x1: W * 0.95, y1: H * 0.28 + Math.sin(rad) * W * 0.45, w: H * 0.1, a: rad })
    c.add(sc.out.join(''))
    for (let i = 0; i < 6; i++) {
      const x = c.rr(W * 0.05, W * 0.95), y = c.rr(H * 0.04, hz * 0.7), s = c.rr(1.8, 3.2)
      c.add(`${c.halo(x, y, s * 7, 8, '#bcd0ff', 0.4, 1.5)}<circle cx="${R(x)}" cy="${R(y)}" r="${N1(s)}" fill="#fff"/>`)
    }
    // ---- aurora curtains
    // vertical streak pattern (same random stream as the former mask pattern): x offset, width, strength within an 83px period
    const streaks = []
    let xx = 0
    while (xx < 80) { streaks.push([xx, c.rr(1.5, 6), c.rr(0.35, 1)]); xx += c.rr(5, 15) }
    const curtains = [
      { y: hz * 0.58, A: H * 0.08, L: H * 0.34, c: ['#7a4cff', '#26e0b4', '#7dffb4', '#d6ffe6'], op: 1, f: 0.0042 },
      { y: hz * 0.5, A: H * 0.06, L: H * 0.26, c: ['#d04cff', '#3fb0ff', '#4dffd0', '#b8fff0'], op: 0.7, f: 0.0057 },
      { y: hz * 0.7, A: H * 0.05, L: H * 0.2, c: ['#5a62ff', '#19c9a0', '#5dff9c', '#c2ffdc'], op: 0.8, f: 0.0035 }
    ]
    const at = (pts, x) => { // y of a polyline (sorted by x) at x
      let i = 0
      while (i < pts.length - 2 && pts[i + 1][0] < x) i++
      const p = pts[i], q = pts[i + 1], t = clamp((x - p[0]) / (q[0] - p[0]), 0, 1)
      return lerp(p[1], q[1], t)
    }
    const curtMain = [], curtRefl = []
    curtains.forEach((k, i) => {
      const nz = makeNoise(r), nz2 = makeNoise(r), ph = r() * 50
      const bot = [], top = []
      for (let x = -20; x <= W + 20; x += 48) {
        const yb = k.y + Math.sin(x * k.f * (portrait ? 1.6 : 1) + ph) * k.A + (nz(x * 0.004 + ph) - 0.5) * k.A
        const L = k.L * (0.3 + 0.9 * nz2(x * 0.006 + ph * 2)) * (0.5 + 0.5 * Math.sin(x / W * 3 + i))
        bot.push([x, yb]); top.push([x + 30, yb - L])
      }
      const y0 = k.y - k.L * 1.2, y1 = k.y + k.A * 1.3
      const SA = [0, 0.3, 0.78, 0.95]
      // vertical rays + soft edges share the full gradient
      const gl = c.lin([0, 0.4, 0.8, 1].map((o, q) => [o, k.c[q], F3(SA[q] * k.op)]), 0, y0, 0, y1, true)
      // Soft edges (was blur 16): the body is inset from both edges and the feather is a set of non-overlapping thin rings
      // along the edge polylines; ring opacity follows the gaussian edge profile (equal alpha steps, no stacking error).
      const sig = 16, norm = (z) => 0.5 * (1 - erf(z / 1.41421))
      const off = (t) => { let lo = -4 * sig, hi = 4 * sig; for (let it = 0; it < 20; it++) { const m = (lo + hi) / 2; if (norm(m / sig) > t) lo = m; else hi = m } return lo } // offset where edge alpha == t
      const ring = (edge, nr, dirn, hi, lo2) => { // nr rings between alpha levels hi .. lo2 (outer boundary = lo2)
        let out = ''
        for (let j = 0; j < nr; j++) {
          const t0 = hi + ((lo2 - hi) * j) / nr, t1 = hi + ((lo2 - hi) * (j + 1)) / nr, o0 = off(t0), o1 = off(t1)
          out += `<path d="${poly([...edge.map((p) => [p[0], p[1] + dirn * o0]), ...edge.map((p) => [p[0], p[1] + dirn * o1]).reverse()])}" fill-opacity="${F3((t0 + t1) / 2)}"/>`
        }
        return out
      }
      const inB = off(0.985), inT = off(0.9) // inset of the body from the bottom / top edge
      const bodyPts = [...bot.map((p, q) => [p[0], Math.max(p[1] + inB, top[q][1] - inT)]), ...top.map((p) => [p[0], p[1] - inT]).reverse()]
      c.def(`<g id="cu${i}"><path d="${poly(bodyPts)}" fill="${gl}"/><g fill="${gl}">${ring(bot, 10, 1, 0.985, 0.015)}${ring(top, 3, -1, 0.9, 0.03)}</g></g>`)
      c.def(`<g id="cr${i}"><path d="${poly(bodyPts)}" fill="${gl}"/><g fill="${gl}">${ring(bot, 3, 1, 0.985, 0.015)}</g></g>`) // cheaper copy for the lake reflection
      let s = `<use xlink:href="#cu${i}"/>`
      const bins = [[], [], [], []]
      for (let x0 = 0; x0 < W + 83; x0 += 83) for (const [sx, sw, so] of streaks) {
        const x = x0 + sx + sw / 2
        if (x < 0 || x > W) continue
        const yb = at(bot, x) - 4, yt = at(top, x)
        const lw = sw > 3.5 ? 7 : 4
        bins[(sw > 3.5 ? 2 : 0) + (so > 0.65 ? 1 : 0)].push(`M${R(x - lw / 2)} ${R(yb)}h${lw}V${R(yt)}h${-lw}z`)
      }
      const lo = [0.2, 0.4, 0.2, 0.4]
      s += `<g fill="${gl}">${bins.map((b, j) => b.length ? `<path d="${b.join('')}" fill-opacity="${lo[j]}"/>` : '').join('')}</g>`
      curtMain.push(s)
      curtRefl.push(`<use xlink:href="#cr${i}"/>`)
    })
    // ---- mountains
    const m1 = c.ridge({ base: hz + 4, amp: H * 0.09, freq: 0.0028, oct: 5, sharp: 0.7, step: 10, bottom: hz + 6 })
    const m2 = c.ridge({ base: hz + 6, amp: H * 0.06, freq: 0.0045, oct: 5, sharp: 0.5, step: 10, bottom: hz + 6 })
    c.def(`<g id="mt"><path d="${m1.closed}" fill="${c.lin([[0, '#0c2230'], [1, '#14474c']], 0, hz - H * 0.1, 0, hz, true)}"/><path d="${m1.line}" fill="none" stroke="#6af0c8" stroke-width="1.5" opacity=".18"/><path d="${m2.closed}" fill="#04101a"/></g>`)
    c.add(curtMain.join('') + '<use xlink:href="#mt"/>')
    // ---- lake with reflection (was displacement-mapped + blurred copy of the whole scene)
    const lk = c.id('c'), flip = `translate(0 ${R(2 * hz)}) scale(1 -1)`
    c.def(`<clipPath id="${lk}"><rect y="${R(hz)}" width="${W}" height="${R(H - hz)}"/></clipPath>`)
    c.add(`<rect y="${R(hz)}" width="${W}" height="${R(H - hz)}" fill="#02080e"/>`)
    c.add(`<g clip-path="url(#${lk})"><g transform="${flip}"><use xlink:href="#sk"/>${curtRefl.join('')}<use xlink:href="#mt"/></g></g>`)
    // ripples: thin dark and light streaks across the reflection break it up like the old displacement did
    let rd = '', rl = ''
    for (let k = 0; k < 70; k++) {
      const y = hz + 4 + Math.pow(lr(), 1.4) * (H - hz), x = lr() * W * 1.1 - 60, w = 80 + lr() * 380, h = 1.5 + lr() * 3.5 * ((y - hz) / (H - hz) + 0.3)
      if (k % 3) rd += rectP(x, y, w, h); else rl += rectP(x, y, w * 0.6, h * 0.7)
    }
    c.add(`<path d="${rd}" fill="#02080e" fill-opacity=".3"/><path d="${rl}" fill="#2a8a86" fill-opacity=".18"/>`)
    c.add(`<rect y="${R(hz)}" width="${W}" height="${R(H - hz)}" fill="${c.lin([[0, '#06232a', 0.1], [0.5, '#030c14', 0.5], [1, '#010408', 0.88]])}"/>`)
    let rip = ''
    for (let k = 0; k < 90; k++) { const y = hz + 6 + Math.pow(r(), 1.5) * (H - hz), x = r() * W; rip += `M${R(x)} ${R(y)}h${R(c.rr(30, 160))}` }
    c.add(`<path d="${rip}" stroke="#9fffe0" stroke-width="1.5" opacity=".1" stroke-linecap="round"/>${c.band(hz + 6, 8, 4, '#58e8c0', 0.25)}`)
    // ---- shore: ground + pines + tent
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
    const mx = W * 0.82, my = H * 0.13
    // crescent = disc r34 minus disc r30 shifted by (15,-8), as one path (no mask)
    c.add(`${c.halo(mx, my, 90, 32, '#ffe9c0', 0.25)}<path d="M${N1(mx + 0.02)} ${N1(my - 33.97)}A34 34 0 1 0 ${N1(mx + 28.26)} ${N1(my + 18.9)}A30 30 0 0 1 ${N1(mx + 0.02)} ${N1(my - 33.97)}z" fill="#fff2d6"/>`)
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
    c.add(lit.filter((_, i) => i % 2 === 0).map((p) => c.halo(p[0], p[1], 7, 4, '#ffb450', 0.5)).join(''))
    // quay wall
    c.add(`<path d="${rectP(-5, qy - 6, W + 10, 22)}" fill="#120c22"/>`)
    const lamps = []
    for (let x = W * 0.08; x < W; x += W * 0.17) lamps.push(x + c.rr(-20, 20))
    c.add(lamps.map((x) => `<ellipse cx="${R(x)}" cy="${R(qy - 40)}" rx="52" ry="52" fill="${c.rad(x, qy - 40, 52, 52, [[0, '#ffd88a', 0.95], [0.3, '#ffbb60', 0.4], [1, '#ffbb60', 0]])}"/><path d="M${R(x)} ${R(qy - 4)}v-34" stroke="#0a0616" stroke-width="3"/><circle cx="${R(x)}" cy="${R(qy - 40)}" r="4.5" fill="#fff0c0"/>`).join(''))
    // water
    c.add(`<rect y="${R(qy + 14)}" width="${W}" height="${R(H - qy)}" fill="${c.lin([[0, '#a14d78'], [0.14, '#523a7a'], [0.5, '#1c1a4a'], [1, '#0b0c26']], 0, qy + 14, 0, H, true)}"/>`)
    let sk = ''
    for (let k = 0; k < 16; k++) { const kx = W * c.rr(0.3, 0.9), ky = qy + 26 + k * 11 + r() * 8, kw = c.rr(80, 340); sk += c.blob(kx, ky, kw, 3, 4, '#ffb27a', 0.24, 0, 3) }
    c.add(sk)
    // reflections of windows & lamps (rippled)
    let rf = '', rfl = ''
    // rippled reflection: a column is cut into short slices that wobble sideways (replaces feDisplacementMap)
    const ripple = (x, y, w, h) => {
      let d = ''
      for (let yy = y, k = 0; yy < y + h; yy += 6, k++) d += rectP(x - 1 + Math.sin(yy * 0.13 + x * 0.7) * 1.5, yy, w + 2 + 1.4 * Math.sin(k * 1.7 + x), 6.5)
      return d
    }
    lit.forEach((p, i) => { if (i % 2) return; const ry = qy + 14 + (qy - p[1]) * 0.75; rf += ripple(p[0] - 3, ry, c.rr(4, 8), c.rr(12, 40)) })
    lamps.forEach((x) => { rfl += ripple(x - 5, qy + 18, 10, c.rr(110, 170)) })
    c.add(`<g opacity=".8"><path d="${rf}" fill="#ffbf5c" fill-opacity=".5"/><path d="${rfl}" fill="#ffd98c" fill-opacity=".3"/></g>`)
    // boats
    for (let i = 0; i < 5; i++) {
      const bx = W * (0.12 + i * 0.19) + c.rr(-40, 40), by = qy + H * c.rr(0.07, 0.2), bw = c.rr(140, 220) * (1 + (by - qy) / H * 1.2), bh = bw * 0.16, mh = bw * 0.85
      const hull = poly([[bx, by], [bx + bw, by - bh * 0.3], [bx + bw * 0.88, by + bh], [bx + bw * 0.12, by + bh]])
      c.add(`<path d="${hull}" fill="#07051a" fill-opacity=".4" stroke="#07051a" stroke-opacity=".12" stroke-width="7" stroke-linejoin="round" paint-order="stroke" transform="translate(0 ${R(bh * 2.2)}) scale(1 -1) translate(0 ${R(-2 * by)})"/>`)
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
    c.add(c.halo(sx, sy, W * 0.03, 4, '#fffef2'))
    const far = c.ridge({ base: hz + 4, amp: H * 0.03, freq: 0.004, oct: 4, step: 14 })
    c.add(`<path d="${far.closed}" fill="#c0a6a0" opacity=".55"/>`)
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
      c.add(`<path d="${wedges}" fill="${c.lin([[0, shade], [1, mix(shade, lit, 0.55)]], 0, base - amp, 0, base + amp, true)}" opacity=".92"/>`)
      c.add(`<path d="${rd.line}" fill="none" stroke="#fff0cc" stroke-width="${N1(1 + t)}" opacity="${N1(0.55 - 0.25 * t)}"/>`)
      if (i < n - 1) c.add(c.band(base + H * 0.02, H * 0.03, 32, '#ffe6bc', N1(0.38 - 0.2 * t)))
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
      cl += c.blob(cx, cy, rx, ry, 16, '#fff', 0.45, 0, 6)
      cg += c.blob(cx + 60, cy + ry * 1.5, rx * 0.8, ry * 0.7, 16, '#7b8498', 0.3, 0, 6)
    }
    c.add(cg + cl)
    // sea
    c.add(`<rect y="${R(hz)}" width="${W}" height="${R(H - hz)}" fill="${c.lin([[0, '#efd2c0'], [0.15, '#a4aabb'], [0.6, '#56637a'], [1, '#2f3a50']], 0, hz, 0, H, true)}"/>`)
    let sw = '', sd = ''
    for (let i = 0; i < 40; i++) {
      const y = hz + 6 + Math.pow(r(), 1.3) * (H - hz), rx = c.rr(120, 520), x = r() * W
      const ry = c.rr(1.5, 5)
      if (r() < 0.6) sw += c.blob(x, y, rx, ry, 4, '#fff', 0.28, 0, 3); else sd += c.blob(x, y, rx, ry, 4, '#2a3448', 0.25, 0, 3)
    }
    c.add(sw + sd)
    const hzr = c.ridge({ base: hz + 2, amp: H * 0.02, freq: 0.004, oct: 3, step: 16 })
    c.add(`<path d="${hzr.closed}" fill="#b9b2c2" opacity=".5"/>`)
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
      c.add(`<path d="${d0}" fill="${c.lin([[0, col[1], 0.04], [0.5, col[1], 0.16], [1, col[1], 0.2]], 0, base, 0, base - h, true)}" transform="translate(0 ${R(2 * base)}) scale(1 -1)"/>`)
      c.add(`<g><path d="${d0}" fill="${c.lin([[0, col[0]], [0.5, col[1]], [1, col[2]]], bx - bw / 2, 0, bx + bw / 2, 0, true)}"/><g clip-path="url(#${cid})"><path d="${strata}" stroke="#000" stroke-width="2" opacity="${N1(0.14 * (1 - d.t))}" fill="none"/><path d="${facet}" fill="#000" opacity="${N1(0.28 * (1 - d.t * 0.7))}"/><path d="${cracks}" stroke="#000" stroke-width="2" fill="none" opacity="${N1(0.3 * (1 - d.t))}"/><rect x="${R(bx - bw * 2)}" y="${R(base - h * 0.5)}" width="${R(bw * 4)}" height="${R(h * 0.5)}" fill="${c.lin([[0, '#fff', 0], [1, '#e6e2ec', 0.4 + d.t * 0.3]], 0, base - h * 0.5, 0, base, true)}"/></g><path d="${poly(left.concat(topN), false)}" fill="none" stroke="#fff3e6" stroke-width="2" opacity="${N1(0.4 * (1 - d.t * 0.6))}"/></g>`)
      c.add(c.blob(bx, base, bw * 1.4, 14 + h * 0.03, 16, '#fff', N1(0.55 + d.t * 0.2), 0, 6))
      if (i >= 2) {
        let sf = ''
        for (let k = 0; k < 6; k++) { const fx = bx + c.rr(-bw * 1.4, bw * 1.4), fy = base + c.rr(2, 24), fw = c.rr(30, 100), fh = c.rr(3, 8); sf += c.blob(fx, fy, fw, fh, 4, '#fff', 0.7, 0, 3) }
        c.add(sf)
      }
    })
    // low mist band
    c.add(`<rect y="${R(hz - H * 0.04)}" width="${W}" height="${R(H * 0.2)}" fill="${c.lin([[0, '#f4ece6', 0], [0.5, '#f4ece6', 0.4], [1, '#f4ece6', 0]])}"/>`)
    // foreground wet rocks
    const rk = c.rock(W * (portrait ? 0.85 : 0.1), H * 1.02, W * 0.26, H * 0.1, 18), rk2 = c.rock(W * (portrait ? 0.1 : 0.92), H * 1.03, W * 0.22, H * 0.085, 16)
    for (const q of [rk, rk2]) c.add(`<path d="${poly(q)}" fill="#13141c"/><path d="${poly(q.slice(1, -1), false)}" fill="none" stroke="#d8cfd8" stroke-width="4.5" opacity=".1"/><path d="${poly(q.slice(1, -1), false)}" fill="none" stroke="#d8cfd8" stroke-width="2" opacity=".28"/>`)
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
