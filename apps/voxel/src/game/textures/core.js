/**
 * Drawing tools for the tile painters: seeded random numbers, tileable noise, a 16x16 pixmap and a few painters every
 * material family shares. Nothing here touches the disk or the DOM.
 *
 * House rules the tools enforce: noise is turned into a few shade levels by rank (so every tile spends the same share of
 * pixels on each shade, whatever the noise did), there is no ordered dither, and shades come from OKLab ramps in color.js.
 */
import {requireInteger} from "../finite.js";
import {darken, lighten, mix, ramp, shade} from "./color.js";
import {spectralField, stdDev} from "./spectral.js";

export const TILE_SIZE = 16;
export const N = TILE_SIZE;
export const PX = N * N;
export const TILE_BYTES = PX * 4;
export const OPAQUE = 255;
export const CLEAR = 0;

/* -------------------------------------------------------------------------------------------------------------- random */

/**
 * Pure function. 32-bit hash of a string (seeds a tile from its name).
 *
 * @example hashString("stone") === hashString("stone") // true
 */
export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Near-pure function (the returned generator advances its own state). Seeded float generator in [0, 1).
 *
 * @example const r = makeRng(1); r() === makeRng(1)() // true
 */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Near-pure function (advances r). Integer in [0, n). */
export const ri = (r, n) => Math.floor(r() * n);
/** Near-pure function (advances r). One element of an array. */
export const pick = (r, arr) => arr[ri(r, arr.length)];
/** Pure function. @example clamp(5, 0, 3) // 3 */
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Pure function. Positive modulo. @example wrap(-1, 16) // 15 */
export const wrap = (v, n = N) => ((v % n) + n) % n;

/* --------------------------------------------------------------------------------------------------------------- noise */

const smooth = u => u * u * (3 - 2 * u);

/**
 * Near-pure function (advances r). Tileable value noise: px x py random lattice values interpolated across the tile with
 * wrap-around. px = 16 is plain white noise. Unequal px, py stretch the grain (px 2, py 16 gives horizontal streaks).
 *
 * @returns {Float32Array} 256 values in 0..1, row-major
 */
export function noise(r, px, py = px) {
  const g = Float32Array.from({length: px * py}, () => r()), f = new Float32Array(PX);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const gx = x * px / N, gy = y * py / N, x0 = Math.floor(gx), y0 = Math.floor(gy);
    const u = smooth(gx - x0), v = smooth(gy - y0), x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const top = g[y0 * px + x0] + (g[y0 * px + x1] - g[y0 * px + x0]) * u;
    const bottom = g[y1 * px + x0] + (g[y1 * px + x1] - g[y1 * px + x0]) * u;
    f[y * N + x] = top + (bottom - top) * v;
  }
  return f;
}

/** Octave lists: [lattice x, lattice y, weight]. No 16 x 16 lattice anywhere in the calm lists: that is salt-and-pepper noise. */
export const OCT_CALM = [[2, 2, 0.8], [4, 4, 1], [8, 8, 0.5]];
export const OCT_FINE = [[4, 4, 0.6], [8, 8, 1]];
export const OCT_SOFT = [[2, 2, 1], [4, 4, 0.6]];

/**
 * Near-pure function (advances r). Fractal noise: weighted sum of octaves, stretched to 0..1.
 *
 * @returns {Float32Array} 256 values in 0..1
 */
export function fbm(r, oct = OCT_CALM) {
  const f = new Float32Array(PX);
  for (const [px, py, w] of oct) { const g = noise(r, px, py); for (let i = 0; i < PX; i++) f[i] += g[i] * w; }
  let lo = Infinity, hi = -Infinity;
  for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let i = 0; i < PX; i++) f[i] = (f[i] - lo) / (hi - lo || 1);
  return f;
}

/**
 * Pure function. Turns any field into shade levels by rank: the lowest shares[0] of the pixels become level 0, the next
 * shares[1] level 1, and so on. Every tile therefore uses its ramp in the same proportions.
 *
 * @param {Float32Array} f - field, 256 values
 * @param {number[]} shares - fraction of pixels per level, summing to 1
 * @returns {Uint8Array} 256 levels
 *
 * @example Array.from(rankLevels(Float32Array.from({length: 256}, (_, i) => i), [0.5, 0.5])).filter(v => v === 0).length // 128
 */
export function rankLevels(f, shares) {
  const order = Array.from({length: PX}, (_, i) => i).sort((a, b) => f[a] - f[b] || a - b), lv = new Uint8Array(PX);
  const edges = shares.map((_, i) => Math.round(PX * shares.slice(0, i + 1).reduce((s, v) => s + v, 0)));
  order.forEach((px, rank) => { lv[px] = edges.findIndex(e => rank < e); });
  return lv;
}

/**
 * Near-pure function (advances r). Voronoi cells on a torus from a jittered k x k grid.
 *
 * @returns {{id: Uint8Array, d1: Float32Array, d2: Float32Array, pts: number[][]}} per pixel: nearest cell, distance to the
 *   nearest and to the second nearest point (d2 - d1 is small along cell borders)
 */
export function cells(r, k) {
  const size = N / k, pts = [];
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) pts.push([(i + 0.15 + 0.7 * r()) * size, (j + 0.15 + 0.7 * r()) * size]);
  const id = new Uint8Array(PX), d1 = new Float32Array(PX), d2 = new Float32Array(PX);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let best = Infinity, second = Infinity, who = 0;
    pts.forEach(([px, py], n) => {
      let dx = Math.abs(x + 0.5 - px), dy = Math.abs(y + 0.5 - py);
      dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy);
      const d = Math.hypot(dx, dy);
      if (d < best) { second = best; best = d; who = n; } else if (d < second) second = d;
    });
    id[y * N + x] = who; d1[y * N + x] = best; d2[y * N + x] = second;
  }
  return {id, d1, d2, pts};
}

/* ------------------------------------------------------------------------------------------------------------ pixmap */

/**
 * A 16x16 RGBA drawing surface over a byte array (also used by icons.js). With wrap on, coordinates wrap at the edges
 * (tiles); with wrap off, drawing outside is ignored (icons). Colours are [r, g, b] arrays, alpha is 0..255.
 */
export class Pixmap {
  /**
   * Command (wraps the given bytes, does not copy).
   *
   * @param {Uint8ClampedArray} data - 16*16*4 RGBA bytes
   * @param {boolean} wrapEdges - wrap coordinates (tile) or clip them (icon)
   */
  constructor(data = new Uint8ClampedArray(TILE_BYTES), wrapEdges = true) { this.d = data; this.wrapEdges = wrapEdges; }

  /** Pure function. Byte offset of a pixel, or -1 when clipped. */
  at(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    if (this.wrapEdges) return (wrap(y) * N + wrap(x)) * 4;
    return x < 0 || y < 0 || x >= N || y >= N ? -1 : (y * N + x) * 4;
  }

  /**
   * Command. Paints the material of one texel next to its colour (the per-texel material system, textures/materials.js): how metallic it is
   * and how smooth. A tile whose painter never calls this gets its material from the tile name (tileMaterial); one that calls it owns the
   * whole mask (texels it does not paint are matt). The mask is allocated on the first call and read back by paintLayer. Clipped texels are ignored.
   *
   * @param {number} x - texel column (wraps on tiles)
   * @param {number} y - texel row, top to bottom
   * @param {number} metal - 0 (not a metal) to 1 (bare metal: tinted by its own colour)
   * @param {number} smooth - 0 (fully matt, no highlight at all) to 1 (mirror-sharp highlight)
   * @example t.material(3, 4, 1, 0.6) // an iron fleck at column 3, row 4
   */
  material(x, y, metal, smooth = 0) {
    const i = this.at(x, y);
    if (i < 0) return;
    this.m ??= new Uint8Array(PX * 2);
    this.m[i / 2] = Math.round(clamp(metal, 0, 1) * OPAQUE); this.m[i / 2 + 1] = Math.round(clamp(smooth, 0, 1) * OPAQUE);
  }

  /**
   * Command. Paints the material of every texel that `fn(x, y, rgba)` accepts, by what the texel looks like right now (call after the colour is painted).
   * `fn` returns [metal, smooth], or null to leave the texel matt.
   * @example t.materialWhere((x, y, c) => c[0] > 150 ? [1, 0.7] : null) // every bright texel is a polished metal fleck
   */
  materialWhere(fn) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const m = fn(x, y, this.get(x, y));
      if (m) this.material(x, y, m[0], m[1]);
    }
  }

  /** Command. Paints the same material on every texel of the tile (a plate of metal, a slab of polished stone). */
  materialAll(metal, smooth = 0) { this.materialWhere(() => [metal, smooth]); }

  /** Command. Overwrites one pixel. */
  set(x, y, c, a = OPAQUE) {
    const i = this.at(x, y);
    if (i < 0) return;
    this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a;
  }

  /** Query. [r, g, b, a] of a pixel, or null outside a clipped pixmap. */
  get(x, y) {
    const i = this.at(x, y);
    return i < 0 ? null : [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]];
  }

  /** Command. Source-over blend of colour c at coverage a (0..255) onto one pixel. */
  over(x, y, c, a) {
    const p = this.get(x, y);
    if (!p) return;
    const sa = a / 255, oa = sa + p[3] / 255 * (1 - sa);
    if (oa <= 0) return;
    this.set(x, y, [0, 1, 2].map(k => (c[k] * sa + p[k] * (p[3] / 255) * (1 - sa)) / oa), oa * 255);
  }

  /** Command. Sets every pixel from fn(x, y) -> [r, g, b] or [r, g, b, a] (or null to leave it). */
  each(fn) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const c = fn(x, y);
      if (c) this.set(x, y, c, c[3] ?? OPAQUE);
    }
  }

  /** Command. Fills the whole pixmap. */
  fill(c, a = OPAQUE) { this.each(() => [c[0], c[1], c[2], a]); }

  /** Command. Filled rectangle (w x h from the top-left pixel). */
  rect(x, y, w, h, c, a = OPAQUE) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a); }

  /**
   * Command. Mirrors the pixmap left to right in place. The mesher runs texture u along +z on x faces and along +x on z faces, so text
   * and pictures read mirrored on the +x and -z faces; blocks give those faces a twin tile painted and then mirrored with this.
   */
  mirrorX() {
    for (let y = 0; y < N; y++) for (let x = 0; x < N / 2; x++) {
      const a = this.get(x, y), b = this.get(N - 1 - x, y);
      this.set(x, y, b, b[3]); this.set(N - 1 - x, y, a, a[3]);
    }
  }

  /** Command. One pixel wide line, ends included. */
  line(x0, y0, x1, y1, c, a = OPAQUE) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    requireInteger("Texture.line", x0, y0, x1, y1); // NaN or Infinity ends are never reached by the loop below
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c, a);
      if (x0 === x1 && y0 === y1) return;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /**
   * Command. Paints the pixels inside an ellipse; fn(nd, dx, dy) -> colour or null, where nd is the squared normalised
   * distance from the centre (0 centre, 1 rim) and dx, dy the offset in pixels. Pixel centres are tested.
   */
  ellipse(cx, cy, rx, ry, fn, a = OPAQUE) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, nd = (dx / rx) ** 2 + (dy / ry) ** 2;
      if (nd > 1) continue;
      const c = fn(nd, dx, dy);
      if (c) this.set(x, y, c, c[3] ?? a);
    }
  }

  /** Command. Darkens every opaque pixel that touches a clear pixel (4-neighbourhood), giving cutouts a crisp rim. */
  rim(amount) {
    const hits = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (this.get(x, y)[3] === CLEAR) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => x + dx >= 0 && x + dx < N && y + dy >= 0 && y + dy < N && this.get(x + dx, y + dy)[3] === CLEAR)) hits.push([x, y]);
    }
    for (const [x, y] of hits) this.set(x, y, darken(this.get(x, y), amount));
  }

  /** Query. Mean colour of the opaque pixels. */
  mean() {
    const s = [0, 0, 0]; let n = 0;
    for (let i = 0; i < TILE_BYTES; i += 4) if (this.d[i + 3]) { n++; for (let k = 0; k < 3; k++) s[k] += this.d[i + k]; }
    return n ? s.map(v => v / n) : [128, 128, 128];
  }
}

/* ---------------------------------------------------------------------------------------------------- shared painters */

/** Tone offsets of a fill material (dark clump, base, light, highlight) as shade() steps, and the share of the tile each gets. */
export const FILL_D = [-0.55, 0, 0.38, 0.7];
export const FILL_SHARES = [0.1, 0.6, 0.2, 0.1];

/**
 * Pure function. The tones of c at the shade steps ds (scaled by amp): a ramp whose middle is exactly c.
 *
 * @example tones([100, 100, 100], [-0.5, 0, 0.5], 1).length // 3
 */
export const tones = (c, ds, amp = 1) => ds.map(d => shade(c, d * amp));

/**
 * Command. Fills t with calm noise: the noise becomes shade levels by rank (about 60% of the tile is the base tone, the rest
 * is dark clumps and light clumps) and the levels index the tones of c.
 *
 * @param {Pixmap} t
 * @param {Function} r - rng
 * @param {number[]} c - base colour
 * @param {object} o - oct (octaves), ds (shade steps), amp (scales ds, lower is calmer), shares (pixels per tone)
 * @returns {{lv: Uint8Array, sh: number[][]}} the level map and the tones, so callers can add details that match
 */
export function surface(t, r, c, {oct = OCT_CALM, ds = FILL_D, amp = 1, shares = FILL_SHARES} = {}) {
  const lv = rankLevels(fbm(r, oct), shares), sh = tones(c, ds, amp);
  t.each((x, y) => sh[lv[y * N + x]]);
  return {lv, sh};
}

/** Band shares [low, mid, high] of the families (families.js states the targets; these are the recipes the painters build to). */
export const BANDS_FINE = [0.06, 0.24, 0.70];
export const BANDS_ROCK = [0.14, 0.38, 0.48];
export const BANDS_BARK = [0.34, 0.36, 0.30];
export const STD_BARK = 12; // bark contrast: grooves and grain direction carry it (families.js: bark 9..20)

const GRAIN_LEVELS = 7; // tones per grain tile: 3 either side of the base, so a tile stays a limited palette
const GRAIN_LEVEL_SIGMA = 0.7; // one tone step in standard deviations of the noise field
const luma = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/**
 * Command. Fills t with grain whose spectrum and contrast are chosen, not left to chance: a tileable field with the given
 * energy in the low, mid and high band (spectral.js) is cut into GRAIN_LEVELS tones of c, and the tone spacing is scaled so the
 * tile's luminance standard deviation is `std`. Fine grain (BANDS_FINE) with a low std is smooth, calm ground; rock bands with
 * a bigger std are stone. Level GRAIN_LEVELS / 2 (index 3) is c itself.
 *
 * @param {Pixmap} t
 * @param {Function} r - rng
 * @param {number[]} c - base colour
 * @param {object} o - bands ([low, mid, high] energy), std (luma 0..255), dir (-1 horizontal streaks .. 1 vertical), levels (tone count)
 * @returns {{lv: Uint8Array, sh: number[][]}} level map and tones (index 0 darkest), as surface() returns, for the details painters add
 */
export function grain(t, r, c, {bands = BANDS_FINE, std = 5, dir = 0, levels = GRAIN_LEVELS} = {}) {
  const f = spectralField(r, bands, dir), mid = (levels - 1) / 2;
  const lv = Uint8Array.from(f, v => clamp(Math.round(v / GRAIN_LEVEL_SIGMA + mid), 0, levels - 1));
  const slope = (luma(shade(c, 0.25)) - luma(shade(c, -0.25))) / 0.5; // luma per shade step
  const tonesFor = unit => Array.from({length: levels}, (_, i) => shade(c, (i - mid) * unit));
  let unit = std / slope * GRAIN_LEVEL_SIGMA, sh = tonesFor(unit);
  const got = stdDev(Array.from(lv, v => luma(sh[v])));
  if (got > 0) { unit *= std / got; sh = tonesFor(unit); }
  t.each((x, y) => sh[lv[y * N + x]]);
  return {lv, sh};
}

/**
 * Command. Same as grain(), but returns the 4-tone shape of surface() so a painter written for surface() can switch with one word:
 * sh = [dark, base, light, highlight] (the grain tones 1, 3, 5, 6) and lv = the grain level folded onto those four.
 *
 * @returns {{lv: Uint8Array, sh: number[][]}}
 */
export function grainSurface(t, r, c, opts) {
  const g = grain(t, r, c, opts);
  return {lv: Uint8Array.from(g.lv, v => (v <= 1 ? 0 : v <= 4 ? 1 : v === 5 ? 2 : 3)), sh: [1, 3, 5, 6].map(i => g.sh[i])};
}

/** Command. Moves n random pixels of a surface by `step` ramp levels (positive lighter). Keeps details inside the ramp. */
export function nudge(t, r, surf, n, step) {
  const top = surf.sh.length - 1;
  for (let i = 0; i < n; i++) {
    const x = ri(r, N), y = ri(r, N);
    t.set(x, y, surf.sh[clamp(surf.lv[y * N + x] + step, 0, top)]);
  }
}

/** Command. Scatters n single pixels of colour col. */
export function specks(t, r, n, col, a = OPAQUE) { for (let i = 0; i < n; i++) t.set(ri(r, N), ri(r, N), col, a); }

/**
 * Command. A short crack: a dark line with a light pixel under it, n of them, each len pixels long.
 *
 * @param {number[]} dark - crack colour
 * @param {number[]} light - colour of the lit lip under the crack
 */
export function chips(t, r, dark, light, n, len = 3) {
  for (let i = 0; i < n; i++) {
    const x = ri(r, N), y = ri(r, N), dx = pick(r, [-1, 1]);
    for (let k = 0; k < len; k++) { t.set(x + k * dx, y + (k > 1 ? 1 : 0), dark); t.set(x + k * dx, y + (k > 1 ? 2 : 1), light); }
  }
}

/**
 * Command. Lights the top-left edges and shades the bottom-right edges of the shapes in a level map (a cheap emboss), so
 * lumps read as lit from the top left. Only moves a pixel one ramp step.
 *
 * @param {Pixmap} t
 * @param {Uint8Array} ids - region id per pixel (cells().id, or brick numbers)
 * @param {number[][]} sh - ramp
 * @param {Uint8Array} lv - current level per pixel
 */
export function emboss(t, ids, sh, lv) {
  const top = sh.length - 1;
  t.each((x, y) => {
    const i = y * N + x, id = ids[i];
    const lit = ids[wrap(y - 1) * N + x] !== id || ids[y * N + wrap(x - 1)] !== id, dim = ids[wrap(y + 1) * N + x] !== id || ids[y * N + wrap(x + 1)] !== id;
    return sh[clamp(lv[i] + (lit ? 1 : 0) - (dim ? 1 : 0), 0, top)];
  });
}

/**
 * Command. Paints a brick or block wall (also tiles, shingles by layout) with 1 px mortar on the bottom and right of each
 * brick, so the pattern lines up across the tile edge. Each brick has its own tone; the top and left edges catch light.
 *
 * @param {object} o - rows [[height, [widths summing to 16], x offset], ...] (heights sum to 16), mortar colour,
 *   amp (shade range), rough (noise strength), tone (brick-to-brick tone spread)
 */
export function brickWall(t, r, c, {rows, mortar, amp = 0.5, rough = 0.5, tone = 0.3}) {
  const f = fbm(r, OCT_FINE), steps = 7, sh = ramp(c, steps, amp);
  let y0 = 0;
  for (const [h, widths, off] of rows) {
    let x0 = off;
    for (const w of widths) {
      const brickTone = (r() - 0.5) * tone;
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
        const x = x0 + dx, y = y0 + dy, n = f[wrap(y) * N + wrap(x)];
        if (dx === w - 1 || dy === h - 1) { t.set(x, y, mortar); continue; }
        let v = 0.5 + brickTone + (n - 0.5) * rough;
        if (dy === 0) v += 0.14; else if (dx === 0) v += 0.07;
        if (dy === h - 2) v -= 0.1;
        t.set(x, y, sh[clamp(Math.floor(v * steps), 0, steps - 1)]);
      }
      x0 += w;
    }
    y0 += h;
  }
}

export const ROWS_BRICK = [[4, [8, 8], 0], [4, [8, 8], 4], [4, [8, 8], 0], [4, [8, 8], 4]];
export const ROWS_BLOCK = [[8, [8, 8], 0], [8, [8, 8], 4]];
export const ROWS_SQUARE = [[8, [8, 8], 0], [8, [8, 8], 0]];
export const ROWS_RUBBLE = [[5, [7, 9], 0], [6, [10, 6], 3], [5, [5, 11], 12]];

/** Command. Moss patches over whatever is already painted: where a noise field is high, shades of mossColor replace it. */
export function mossOverlay(t, r, mossColor, cover = 0.56) {
  const f = fbm(r, OCT_SOFT), g = fbm(r, OCT_FINE), sh = ramp(mossColor, 4, 0.4);
  t.each((x, y) => {
    const v = f[y * N + x];
    if (v < cover) return null;
    return sh[clamp(Math.floor(((v - cover) / (1 - cover) * 0.7 + g[y * N + x] * 0.4) * 4), 0, 3)];
  });
}

export {darken, lighten, mix, ramp, shade};
