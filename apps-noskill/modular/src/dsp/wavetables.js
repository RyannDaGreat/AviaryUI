// Wavetable banks for the WT oscillator. Pure JS, no worklet globals.
// 8 banks x 16 frames x 3 mip levels (64 / 16 / 4 harmonics). Every frame is built additively as a set of
// complex harmonic coefficients and rendered with a 2048 point inverse FFT (fast: ~5 ms per bank, built lazily).
// Table layout: BANKS[bank][mip] = Float32Array(NFRAMES * TABLE_SIZE), frame f starts at f * TABLE_SIZE.

export const NFRAMES = 16;
export const TABLE_SIZE = 2048;
export const MAX_H = 64;
export const MIP_H = [64, 16, 4];
export const BANK_NAMES = ['Organ', 'Glass', 'Vocal', 'Bell', 'Digital', 'Strings', 'Sweep', 'Metal'];
const PEAK = 0.9;
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ inverse FFT (size 2048)
const N = TABLE_SIZE;
const LOGN = 11;
let COS = null, SIN = null, REV = null;
function fftInit() {
  COS = new Float64Array(N / 2);
  SIN = new Float64Array(N / 2);
  for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos((TAU * i) / N); SIN[i] = Math.sin((TAU * i) / N); }
  REV = new Uint16Array(N);
  for (let i = 0; i < N; i++) {
    let r = 0;
    for (let b = 0; b < LOGN; b++) if (i & (1 << b)) r |= 1 << (LOGN - 1 - b);
    REV[i] = r;
  }
}
// x[n] = sum_k X[k] e^{+i 2 pi k n / N}  (unnormalised), in place
function ifft(re, im) {
  for (let i = 0; i < N; i++) {
    const j = REV[i];
    if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const half = len >> 1, step = N / len;
    for (let i = 0; i < N; i += len) {
      for (let k = 0, w = 0; k < half; k++, w += step) {
        const wr = COS[w], wi = SIN[w];
        const a = i + k, b = a + half;
        const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
      }
    }
  }
}

// ------------------------------------------------------------------ helpers
function hash(n) { // deterministic pseudo random 0..1
  let x = (n * 374761393 + 668265263) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
const smooth = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;

// coefficient set: harmonic h (1..MAX_H) -> c_h = (cr, ci) meaning  x = sum Re(c_h e^{i h w})
function newCoef() { return { cr: new Float64Array(MAX_H + 1), ci: new Float64Array(MAX_H + 1) }; }
// A sin(h w + phi)
function addSin(c, h, A, phi = 0) {
  if (h < 1 || h > MAX_H) return;
  const ang = phi - Math.PI / 2;
  c.cr[h] += A * Math.cos(ang); c.ci[h] += A * Math.sin(ang);
}
// A cos(h w + theta)
function addCos(c, h, A, theta = 0) {
  if (h < 1 || h > MAX_H) return;
  c.cr[h] += A * Math.cos(theta); c.ci[h] += A * Math.sin(theta);
}
function mixCoef(a, b, t) {
  const c = newCoef();
  for (let h = 1; h <= MAX_H; h++) { c.cr[h] = lerp(a.cr[h], b.cr[h], t); c.ci[h] = lerp(a.ci[h], b.ci[h], t); }
  return c;
}

// Bessel J_k(x) via the integral representation (periodic integrand: trapezoid is spectrally accurate)
function besselJ(k, x) {
  const M = 64;
  let s = 0;
  for (let i = 0; i < M; i++) { const tau = (Math.PI * (i + 0.5)) / M; s += Math.cos(k * tau - x * Math.sin(tau)); }
  return s / M;
}

// ------------------------------------------------------------------ bank generators: (frame 0..15) -> coef
// Organ: drawbar-style. [harmonic, start t, level]; partials fade in one after another
const DRAWBARS = [
  [2, 0.05, 0.85], [3, 0.12, 0.75], [4, 0.2, 0.6], [6, 0.28, 0.5], [5, 0.34, 0.42], [8, 0.42, 0.4],
  [10, 0.5, 0.32], [12, 0.58, 0.3], [16, 0.66, 0.27], [7, 0.72, 0.2], [20, 0.78, 0.2], [24, 0.84, 0.16], [32, 0.9, 0.14],
];
function genOrgan(f) {
  const t = f / (NFRAMES - 1), c = newCoef();
  addSin(c, 1, 1);
  for (const [h, t0, lv] of DRAWBARS) {
    const a = smooth((t - t0) / 0.14) * lv;
    // upper partials get a "percussion" swell in the last third (3rd/4th/6th are pushed)
    const perc = t > 0.6 && (h === 3 || h === 4 || h === 6 || h === 8) ? 1 + 0.9 * smooth((t - 0.6) / 0.4) : 1;
    addSin(c, h, a * perc);
  }
  return c;
}

function genGlass(f) {
  const t = f / (NFRAMES - 1), c = newCoef();
  const cen = 3 + t * 26, wid = 2 + cen * 0.22;
  const cen2 = cen * 2.76, wid2 = wid * 1.6;
  for (let h = 1; h <= MAX_H; h++) {
    const odd = h & 1 ? 1 : 0.18;
    const b1 = Math.exp(-(((h - cen) / wid) ** 2));
    const b2 = Math.exp(-(((h - cen2) / wid2) ** 2)) * 0.55;
    const a = (odd * (0.1 + 2.4 * (b1 + b2)) + (h === 1 ? 0.8 : 0)) / Math.pow(h, 0.55);
    const ph = hash(h * 7 + 1) * TAU + 0.8 * Math.sin(TAU * (t + h * 0.137)); // shimmering phases
    addSin(c, h, a, ph);
  }
  return c;
}

const VOWELS = [ // F1,F2,F3 (Hz), relative amplitudes of the formants
  { f: [730, 1090, 2440], a: [1, 0.55, 0.25] }, // a
  { f: [530, 1840, 2480], a: [1, 0.4, 0.22] },  // e
  { f: [270, 2290, 3010], a: [1, 0.3, 0.3] },   // i
  { f: [570, 840, 2410], a: [1, 0.6, 0.18] },   // o
  { f: [300, 870, 2240], a: [1, 0.35, 0.12] },  // u
];
function genVocal(f) {
  const c = newCoef();
  const v = (f / (NFRAMES - 1)) * 4, i0 = Math.min(3, Math.floor(v)), fr = smooth(v - i0);
  const A = VOWELS[i0], B = VOWELS[i0 + 1];
  const f0 = 110; // the table is pitch relative; formants are laid out for a 110 Hz glottal source
  const F = [0, 1, 2].map((k) => lerp(A.f[k], B.f[k], fr));
  const G = [0, 1, 2].map((k) => lerp(A.a[k], B.a[k], fr));
  const BW = [70 + 0 * F[0], 90, 130];
  for (let h = 1; h <= MAX_H; h++) {
    const hz = h * f0;
    let env = 0.012;
    for (let k = 0; k < 3; k++) { const d = (hz - F[k]) / BW[k]; env += G[k] / (1 + d * d); }
    addSin(c, h, env / h, 0.3 * Math.sin(h * 0.9)); // 1/h glottal-like source tilt
  }
  return c;
}

function genBell(f) {
  const t = f / (NFRAMES - 1), c = newCoef();
  const I = 0.25 + t * 7.5, cc = 2, mm = 3;
  const A = new Float64Array(MAX_H + 1);
  for (let k = -24; k <= 24; k++) {
    const fr = cc + k * mm, a = besselJ(k, I);
    if (fr === 0) continue;
    const h = Math.abs(fr);
    if (h <= MAX_H) A[h] += fr < 0 ? -a : a;
  }
  for (let h = 1; h <= MAX_H; h++) {
    // decaying emphasis, brighter with t; a faint "hum" partial on the fundamental
    const rolloff = 1 / (1 + h / (5 + 26 * t));
    addSin(c, h, A[h] * rolloff, hash(h * 13 + 5) * 0.9);
  }
  addSin(c, 1, 0.35 * (1 - t) + 0.1);
  return c;
}

let DIGI = null;
function digitalKeys() {
  const sine = newCoef(); addSin(sine, 1, 1);
  const tri = newCoef(); for (let h = 1; h <= MAX_H; h += 2) addSin(tri, h, (((h - 1) >> 1) & 1 ? -1 : 1) / (h * h) * 1.0);
  const saw = newCoef(); for (let h = 1; h <= MAX_H; h++) addSin(saw, h, 1 / h);
  const sq = newCoef(); for (let h = 1; h <= MAX_H; h += 2) addSin(sq, h, 1 / h);
  const pulse = newCoef(), w = 0.14;
  for (let h = 1; h <= MAX_H; h++) addCos(pulse, h, (2 * Math.sin(Math.PI * h * w)) / (Math.PI * h), -Math.PI * h * w);
  const comb = newCoef();
  for (let h = 1; h <= MAX_H; h++) addSin(comb, h, (h % 3 === 1 ? 1 : 0.04) / Math.pow(h, 0.7), h % 2 ? 0 : Math.PI / 2);
  const noise = newCoef();
  for (let h = 1; h <= MAX_H; h++) { const r = hash(h * 31 + 9); addSin(noise, h, (0.15 + r * r * 1.5) / Math.pow(h, 0.45), hash(h * 17 + 2) * TAU); }
  // key frames (frame index, coef)
  return [[0, sine], [3, tri], [6, saw], [9, sq], [11, pulse], [13, comb], [15, noise]];
}
function genDigital(f) {
  if (!DIGI) DIGI = digitalKeys();
  for (let i = 0; i < DIGI.length - 1; i++) {
    const [f0, a] = DIGI[i], [f1, b] = DIGI[i + 1];
    if (f <= f1) return mixCoef(a, b, (f - f0) / (f1 - f0));
  }
  return DIGI[DIGI.length - 1][1];
}

function genStrings(f) {
  const t = f / (NFRAMES - 1), c = newCoef();
  const V = 5, spread = 0.012 + 0.2 * t, hc = 3 + 38 * t * t + 4 * t, expo = 1.7 - 0.7 * t;
  for (let h = 1; h <= MAX_H; h++) {
    let re = 0, im = 0;
    for (let j = 0; j < V; j++) { // each voice: saw with a phase offset (detune smeared over time) -> comb in the spectrum
      const off = (j - (V - 1) / 2) * spread * TAU * (1 + 0.15 * Math.sin(j * 2.1 + t * 3));
      re += Math.cos(h * off); im += Math.sin(h * off);
    }
    const lp = 1 / (1 + Math.pow(h / hc, 2));
    const a = (lp / Math.pow(h, expo)) / V;
    const pm = 0.6 * t * Math.sin(h * 1.7 + t * 5); // phase modulation of the partials
    const ang = Math.atan2(im, re) + pm - Math.PI / 2;
    const mag = Math.hypot(re, im) * a;
    c.cr[h] = mag * Math.cos(ang); c.ci[h] = mag * Math.sin(ang);
  }
  return c;
}

function genSweep(f) {
  const t = f / (NFRAMES - 1), c = newCoef();
  const fc = 1.4 * Math.pow(2, t * 5.2), Q = 7 - 2 * t;
  for (let h = 1; h <= MAX_H; h++) {
    const r = h / fc;
    const re = 1 - r * r, im = -r / Q; // 2-pole resonant lowpass
    const mag = 1 / Math.hypot(re, im);
    const ph = Math.atan2(im, re);
    addSin(c, h, mag / h, ph);
  }
  return c;
}

function genMetal(f) {
  const t = f / (NFRAMES - 1), c = newCoef();
  const gap = 8.5 - 5.2 * t, wid = 1 + 2.6 * t;
  const sk = 1 + 0.35 * Math.sin(f * 0.9);
  for (let h = 1; h <= MAX_H; h++) {
    let a = h & 1 ? 0.16 : 0; // odd-harmonic buzz bed
    // hard clusters with spectral gaps between them
    const pos = (h - 2) / (gap * sk);
    const d = Math.abs(pos - Math.round(pos)) * gap * sk;
    if (d <= wid / 2) a = Math.max(a, 1 - 0.35 * (d / (wid / 2)));
    if (h === 1) a = 0.5;
    a /= Math.pow(h, 0.18);
    addSin(c, h, a, hash(h * 5 + 3) * TAU);
  }
  return c;
}

const GEN = [genOrgan, genGlass, genVocal, genBell, genDigital, genStrings, genSweep, genMetal];

// ------------------------------------------------------------------ bank builder
const CACHE = [];
const reW = new Float64Array(N), imW = new Float64Array(N);

// Two real signals per complex inverse FFT: S = SA + i*SB with Hermitian SA, SB gives x = xA + i*xB.
function fill2(cA, hA, cB, hB) {
  reW.fill(0); imW.fill(0);
  const hm = Math.max(hA, hB);
  for (let h = 1; h <= hm; h++) {
    const ar = h <= hA ? cA.cr[h] * 0.5 : 0, ai = h <= hA ? cA.ci[h] * 0.5 : 0;
    const br = cB && h <= hB ? cB.cr[h] * 0.5 : 0, bi = cB && h <= hB ? cB.ci[h] * 0.5 : 0;
    reW[h] = ar - bi; imW[h] = ai + br;          // A + iB
    reW[N - h] = ar + bi; imW[N - h] = -ai + br; // conj(A) + i conj(B)
  }
  ifft(reW, imW);
}

export function buildBank(bankIndex) {
  bankIndex = bankIndex | 0;
  if (bankIndex < 0 || bankIndex >= GEN.length) bankIndex = 0;
  if (CACHE[bankIndex]) return CACHE[bankIndex];
  if (!COS) fftInit();
  const tables = MIP_H.map(() => new Float32Array(NFRAMES * TABLE_SIZE));
  const coefs = [], scales = new Float64Array(NFRAMES);
  for (let f = 0; f < NFRAMES; f++) coefs.push(GEN[bankIndex](f));
  // pass 1: mip 0 (real part) + mip 1 (imag part) of each frame; mip 0 sets the frame gain
  for (let f = 0; f < NFRAMES; f++) {
    fill2(coefs[f], MIP_H[0], coefs[f], MIP_H[1]);
    // fill2 used the same coef for both: A = full spectrum, B = truncated one
    let pk = 0;
    for (let i = 0; i < N; i++) { const a = Math.abs(reW[i]); if (a > pk) pk = a; }
    const sc = pk > 1e-9 ? PEAK / pk : 0;
    scales[f] = sc;
    const o = f * TABLE_SIZE, t0 = tables[0], t1 = tables[1];
    for (let i = 0; i < N; i++) { t0[o + i] = reW[i] * sc; t1[o + i] = imW[i] * sc; }
  }
  // pass 2: mip 2 of two frames per transform
  for (let f = 0; f < NFRAMES; f += 2) {
    fill2(coefs[f], MIP_H[2], coefs[f + 1], MIP_H[2]);
    const o = f * TABLE_SIZE, t2 = tables[2];
    for (let i = 0; i < N; i++) { t2[o + i] = reW[i] * scales[f]; t2[o + TABLE_SIZE + i] = imW[i] * scales[f + 1]; }
  }
  CACHE[bankIndex] = tables;
  return tables;
}

// Unaliased (64 harmonic) morphed frame resampled to `len` points, normalised to peak ~1. For UI drawing.
export function getFrame(bankIndex, pos, out, len = 256) {
  if (!out || out.length < len) out = new Float32Array(len);
  const t0 = buildBank(bankIndex)[0];
  pos = pos < 0 ? 0 : pos > 1 ? 1 : pos;
  const fp = pos * (NFRAMES - 1);
  const f0 = Math.min(NFRAMES - 2, Math.floor(fp)), fr = fp - f0;
  const o0 = f0 * TABLE_SIZE, o1 = o0 + TABLE_SIZE;
  let pk = 1e-9;
  for (let i = 0; i < len; i++) {
    const x = (i / len) * TABLE_SIZE, k = Math.floor(x), a = x - k, k1 = (k + 1) & (N - 1);
    const v0 = t0[o0 + k] * (1 - a) + t0[o0 + k1] * a;
    const v1 = t0[o1 + k] * (1 - a) + t0[o1 + k1] * a;
    const v = v0 + (v1 - v0) * fr;
    out[i] = v;
    const av = v < 0 ? -v : v;
    if (av > pk) pk = av;
  }
  const g = 1 / pk;
  for (let i = 0; i < len; i++) out[i] *= g;
  return out;
}
