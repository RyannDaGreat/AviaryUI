/**
 * Frequency tools for 16 x 16 tiles: the power spectrum of a luminance field, its split into low, mid and high bands, and
 * the reverse, a tileable noise field built from band weights. A tile wraps at its edges, so the plain DFT is exact (no
 * window needed) and a field made from a spectrum wraps by construction.
 *
 * Frequencies are in cycles per tile. Bin (fx, fy) of the spectrum has radius hypot(fx, fy), at most 8 * sqrt(2) = 11.3.
 */

/** Band edges in cycles per tile: low is (0, LOW_MAX], mid is (LOW_MAX, MID_MAX], high is everything above. DC is dropped. */
export const LOW_MAX = 2;
export const MID_MAX = 5;
export const BAND_NAMES = ["low", "mid", "high"];

const N = 16;
const PX = N * N;
const HALF = N / 2;

/** Pure function. Signed frequency of an index along one axis: 0..7 then -8..-1. @example signedFreq(15) // -1 */
export const signedFreq = i => (i < HALF ? i : i - N);

/** Pure function. Radius in cycles per tile of the bin at flat index i (row fy, column fx). @example binRadius(1) // 1 */
export const binRadius = i => Math.hypot(signedFreq(i % N), signedFreq(Math.floor(i / N)));

/** Pure function. Band number of a radius: 0 low, 1 mid, 2 high. @example bandOf(1.4) // 0 */
export const bandOf = k => (k <= LOW_MAX ? 0 : k <= MID_MAX ? 1 : 2);

const COS = Float64Array.from({length: N}, (_, k) => Math.cos(2 * Math.PI * k / N));
const SIN = Float64Array.from({length: N}, (_, k) => Math.sin(2 * Math.PI * k / N));
/** Bin indices of each band, and how many bins each has (the DC bin 0 is in none). */
const BAND_BINS = [[], [], []];
for (let i = 1; i < PX; i++) BAND_BINS[bandOf(binRadius(i))].push(i);

/**
 * Pure function. 2D DFT of a 16 x 16 real field, as two arrays (real, imaginary), index fy * 16 + fx.
 *
 * @param {ArrayLike<number>} f - 256 values, row-major
 * @returns {{re: Float64Array, im: Float64Array}}
 *
 * @example dft2(new Float64Array(256).fill(2)).re[0] // 512 (all the energy is at DC)
 */
export function dft2(f) {
  const re1 = new Float64Array(PX), im1 = new Float64Array(PX), re = new Float64Array(PX), im = new Float64Array(PX);
  for (let y = 0; y < N; y++) for (let fx = 0; fx < N; fx++) {
    let a = 0, b = 0;
    for (let x = 0; x < N; x++) { const c = COS[(fx * x) % N], s = SIN[(fx * x) % N]; a += f[y * N + x] * c; b -= f[y * N + x] * s; }
    re1[y * N + fx] = a; im1[y * N + fx] = b;
  }
  for (let fy = 0; fy < N; fy++) for (let fx = 0; fx < N; fx++) {
    let a = 0, b = 0;
    for (let y = 0; y < N; y++) {
      const c = COS[(fy * y) % N], s = -SIN[(fy * y) % N], r1 = re1[y * N + fx], i1 = im1[y * N + fx];
      a += r1 * c - i1 * s; b += r1 * s + i1 * c;
    }
    re[fy * N + fx] = a; im[fy * N + fx] = b;
  }
  return {re, im};
}

/** Pure function. Power per bin (re^2 + im^2) of a field. Parseval: the sum over all bins is 256 times the sum of squares. */
export function powerSpectrum(f) {
  const {re, im} = dft2(f);
  return Float64Array.from(re, (v, i) => v * v + im[i] * im[i]);
}

/**
 * Pure function. Share of the non-DC energy in the low, mid and high band.
 *
 * @param {ArrayLike<number>} f - 256 luminance values
 * @returns {number[]} [low, mid, high], summing to 1 (all zeros for a flat field)
 *
 * @example bandShares(Float64Array.from({length: 256}, (_, i) => Math.sin(2 * Math.PI * (i % 16) / 16)))[0] // 1 (one cycle per tile is low)
 * @example bandShares(Float64Array.from({length: 256}, (_, i) => i % 2 ? 1 : -1))[2] // 1 (a 1 px checker line is the highest band)
 */
export function bandShares(f) {
  const p = powerSpectrum(f), e = BAND_BINS.map(bins => bins.reduce((s, i) => s + p[i], 0)), total = e[0] + e[1] + e[2];
  return total > 0 ? e.map(v => v / total) : [0, 0, 0];
}

/**
 * Pure function. Which way the energy points: (E_x - E_y) / (E_x + E_y), where E_x sums the bins with |fx| > |fy| (variation along
 * a row) and E_y those with |fy| > |fx| (variation down a column). Horizontal streaks (planks) are negative, vertical streaks
 * (bark, grass blades) positive, isotropic noise near 0.
 *
 * @example directionality(Float64Array.from({length: 256}, (_, i) => Math.floor(i / 16) % 2 ? 1 : -1)) // -1 (rows alternate: a column sees it)
 */
export function directionality(f) {
  const p = powerSpectrum(f);
  let ex = 0, ey = 0;
  for (let i = 1; i < PX; i++) {
    const ax = Math.abs(signedFreq(i % N)), ay = Math.abs(signedFreq(Math.floor(i / N)));
    if (ax > ay) ex += p[i]; else if (ay > ax) ey += p[i];
  }
  return ex + ey > 0 ? (ex - ey) / (ex + ey) : 0;
}

/** Pure function. Standard deviation. @example stdDev([1, 3]) // 1 */
export function stdDev(f) {
  const n = f.length;
  let m = 0, v = 0;
  for (let i = 0; i < n; i++) m += f[i];
  m /= n;
  for (let i = 0; i < n; i++) v += (f[i] - m) ** 2;
  return Math.sqrt(v / n);
}

/**
 * Pure function. A tileable zero-mean field with unit standard deviation whose energy has the given share in each band:
 * every bin of a band gets the same expected power, with a random amplitude and a random phase (random Hermitian spectrum).
 *
 * @param {Function} rng - uniform generator in [0, 1)
 * @param {number[]} weights - [low, mid, high] energy shares (any scale; they are normalised)
 * @param {number} [dir] - -1 .. 1 directionality as in directionality(): stretches energy toward fx (positive) or fy (negative) bins
 * @returns {Float32Array} 256 values, row-major
 *
 * @example bandShares(spectralField(makeRng(1), [0, 0, 1]))[2] > 0.95 // true: a pure high-band field
 */
export function spectralField(rng, weights, dir = 0) {
  const total = weights.reduce((s, v) => s + v, 0), re = new Float64Array(PX), im = new Float64Array(PX);
  const gain = i => {
    const ax = Math.abs(signedFreq(i % N)), ay = Math.abs(signedFreq(Math.floor(i / N)));
    return ax > ay ? 1 + dir : ay > ax ? 1 - dir : 1;
  };
  for (let b = 0; b < 3; b++) {
    const bins = BAND_BINS[b];
    if (!bins.length || !weights[b]) continue;
    const norm = bins.reduce((s, i) => s + gain(i), 0), amp = Math.sqrt(weights[b] / total / norm);
    for (const i of bins) {
      const mirror = ((N - (i % N)) % N) + ((N - Math.floor(i / N)) % N) * N;
      if (mirror < i) continue; // the mirror bin was set from this one
      const phase = 2 * Math.PI * rng(), a = amp * Math.sqrt(gain(i)) * (0.6 + 0.8 * rng());
      re[i] = a * Math.cos(phase); im[i] = a * Math.sin(phase);
      re[mirror] = re[i]; im[mirror] = -im[i];
    }
  }
  const out = new Float32Array(PX);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let s = 0;
    for (let i = 1; i < PX; i++) {
      const fx = signedFreq(i % N), fy = signedFreq(Math.floor(i / N)), ph = 2 * Math.PI * (fx * x + fy * y) / N;
      s += re[i] * Math.cos(ph) - im[i] * Math.sin(ph);
    }
    out[y * N + x] = s;
  }
  const sd = stdDev(out) || 1;
  return out.map(v => v / sd);
}

/**
 * Pure function. Luma (0..255) of pixel p of an RGBA byte array.
 *
 * @example luma(Uint8Array.of(255, 255, 255, 255), 0) // 255
 */
export const luma = (d, p) => 0.2126 * d[p * 4] + 0.7152 * d[p * 4 + 1] + 0.0722 * d[p * 4 + 2];

/**
 * Pure function. Everything the family check needs from one tile.
 *
 * @param {Uint8Array|Uint8ClampedArray} d - 16 x 16 x 4 RGBA bytes (alpha is ignored: cutout tiles carry a bled colour in clear pixels)
 * @param {number} nearBlack - luma below this counts as near-black
 * @param {number} nearWhite - luma above this counts as near-white
 * @returns {{bands: number[], dir: number, std: number, span: number, min: number, max: number, dark: number, bright: number}}
 *   band shares, directionality, luma standard deviation, 3rd to 97th percentile span, extremes, share of near-black and near-white pixels
 *
 * @example tileStats(new Uint8Array(1024).fill(128), 30, 238).std // 0
 */
export function tileStats(d, nearBlack, nearWhite) {
  const f = Float64Array.from({length: PX}, (_, p) => luma(d, p)), sorted = Array.from(f).sort((a, b) => a - b);
  const share = test => f.reduce((s, v) => s + (test(v) ? 1 : 0), 0) / PX;
  return {
    bands: bandShares(f), dir: directionality(f), std: stdDev(f), span: sorted[Math.floor(0.97 * PX)] - sorted[Math.floor(0.03 * PX)],
    min: sorted[0], max: sorted[PX - 1], dark: share(v => v < nearBlack), bright: share(v => v > nearWhite),
  };
}
