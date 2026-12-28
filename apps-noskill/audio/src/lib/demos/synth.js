// Small self-contained DSP toolbox for the synthesized demo sessions.
// Pure JS, no DOM, deterministic (seeded PRNG). Nothing here imports effects.js.

export const TWO_PI = Math.PI * 2;

export const dbToLin = (db) => Math.pow(10, db / 20);
export const linToDb = (x) => 20 * Math.log10(Math.max(x, 1e-12));
export const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const smoothstep = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Yield to the event loop so a UI thread stays alive. */
export const tick = () => new Promise((r) => setTimeout(r, 0));

/** mulberry32 PRNG -> function returning [0,1). */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Approximately gaussian noise from a uniform source. */
export function gauss(r) {
  return (r() + r() + r() + r() - 2) * 1.7320508;
}

export const buf = (n) => new Float32Array(Math.max(0, Math.round(n)));

// ---------------------------------------------------------------- buffers

export function mixInto(dst, src, offset = 0, gain = 1) {
  const o = Math.round(offset);
  const n = Math.min(src.length, dst.length - o);
  for (let i = Math.max(0, -o); i < n; i++) dst[o + i] += src[i] * gain;
}

export function peakOf(a) {
  let p = 0;
  for (let i = 0; i < a.length; i++) {
    const v = Math.abs(a[i]);
    if (v > p) p = v;
  }
  return p;
}

export function rmsOf(a, from = 0, to = a.length) {
  from = Math.max(0, Math.round(from));
  to = Math.min(a.length, Math.round(to));
  let s = 0;
  for (let i = from; i < to; i++) s += a[i] * a[i];
  return Math.sqrt(s / Math.max(1, to - from));
}

export function scaleBuf(a, g) {
  for (let i = 0; i < a.length; i++) a[i] *= g;
  return a;
}

export function normalize(chans, peak = 0.9) {
  let p = 0;
  for (const c of chans) p = Math.max(p, peakOf(c));
  if (p > 0) for (const c of chans) scaleBuf(c, peak / p);
  return chans;
}

/** Raised-cosine fade-in/out in place (seconds). */
export function fadeEdges(a, sr, fin, fout) {
  const ni = Math.min(a.length, Math.round(fin * sr));
  for (let i = 0; i < ni; i++) a[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / ni);
  const no = Math.min(a.length, Math.round(fout * sr));
  for (let i = 0; i < no; i++) a[a.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / no);
  return a;
}

export function softClip(x) {
  return Math.tanh(x);
}

export function saturate(a, drive = 1.5) {
  const norm = 1 / Math.tanh(drive);
  for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * drive) * norm;
  return a;
}

/** Equal-power pan of a mono buffer -> [L, R]. pan -1..1 */
export function panStereo(mono, pan) {
  const th = ((clamp(pan, -1, 1) + 1) * Math.PI) / 4;
  const gl = Math.cos(th) * Math.SQRT2 * 0.7071067811865476 * 1.0;
  const gr = Math.sin(th) * Math.SQRT2 * 0.7071067811865476 * 1.0;
  const L = new Float32Array(mono.length);
  const R = new Float32Array(mono.length);
  for (let i = 0; i < mono.length; i++) {
    L[i] = mono[i] * gl;
    R[i] = mono[i] * gr;
  }
  return [L, R];
}

// ---------------------------------------------------------------- filters

/** RBJ biquad coefficients. type: lp hp bp notch peak lowshelf highshelf allpass */
export function biquadCoefs(type, f, q, gainDb, sr) {
  f = clamp(f, 10, sr * 0.49);
  const w0 = (TWO_PI * f) / sr;
  const cw = Math.cos(w0);
  const sw = Math.sin(w0);
  const alpha = sw / (2 * q);
  const A = Math.pow(10, (gainDb || 0) / 40);
  let b0, b1, b2, a0, a1, a2;
  switch (type) {
    case 'lp':
      b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; break;
    case 'hp':
      b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; break;
    case 'bp':
      b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; break;
    case 'notch':
      b0 = 1; b1 = -2 * cw; b2 = 1; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; break;
    case 'peak':
      b0 = 1 + alpha * A; b1 = -2 * cw; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cw; a2 = 1 - alpha / A; break;
    case 'lowshelf': {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) - (A - 1) * cw + s); b1 = 2 * A * ((A - 1) - (A + 1) * cw);
      b2 = A * ((A + 1) - (A - 1) * cw - s); a0 = (A + 1) + (A - 1) * cw + s;
      a1 = -2 * ((A - 1) + (A + 1) * cw); a2 = (A + 1) + (A - 1) * cw - s; break;
    }
    case 'highshelf': {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) + (A - 1) * cw + s); b1 = -2 * A * ((A - 1) + (A + 1) * cw);
      b2 = A * ((A + 1) + (A - 1) * cw - s); a0 = (A + 1) - (A - 1) * cw + s;
      a1 = 2 * ((A - 1) - (A + 1) * cw); a2 = (A + 1) - (A - 1) * cw - s; break;
    }
    default:
      b0 = 1 - alpha; b1 = -2 * cw; b2 = 1 + alpha; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/** Filter a whole buffer, returning a new Float32Array (or in place with inPlace=true). */
export function biquad(x, type, f, q, sr, gainDb = 0, inPlace = false) {
  const [b0, b1, b2, a1, a2] = biquadCoefs(type, f, q, gainDb, sr);
  const y = inPlace ? x : new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = yi;
    y[i] = yi;
  }
  return y;
}

/** Zero-phase-ish convenience: cascade of two identical biquads for steeper slopes. */
export function biquad2(x, type, f, q, sr) {
  return biquad(biquad(x, type, f, q, sr), type, f, q, sr, 0, true);
}

/** TPT state-variable filter, stable under fast modulation. After process(): lp, bp (unit-peak), hp. */
export class SVF {
  constructor(sr) {
    this.sr = sr; this.s1 = 0; this.s2 = 0;
    this.lp = 0; this.bp = 0; this.hp = 0;
    this.set(1000, 0.7);
  }
  set(f, q) {
    f = clamp(f, 10, this.sr * 0.45);
    const g = Math.tan((Math.PI * f) / this.sr);
    const k = 1 / q;
    this.k = k;
    this.a1 = 1 / (1 + g * (g + k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }
  process(v0) {
    const v3 = v0 - this.s2;
    const v1 = this.a1 * this.s1 + this.a2 * v3;
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1;
    this.s2 = 2 * v2 - this.s2;
    this.lp = v2;
    this.bp = this.k * v1;
    this.hp = v0 - this.k * v1 - v2;
    return v2;
  }
}

/** Klatt-style 2-pole digital resonator with unity DC gain. */
export class Resonator {
  constructor(sr) { this.sr = sr; this.y1 = 0; this.y2 = 0; this.a = 1; this.b = 0; this.c = 0; }
  set(f, bw) {
    f = Math.min(f, this.sr * 0.45);
    const r = Math.exp((-Math.PI * bw) / this.sr);
    this.c = -r * r;
    this.b = 2 * r * Math.cos((TWO_PI * f) / this.sr);
    this.a = 1 - this.b - this.c;
  }
  process(x) {
    const y = this.a * x + this.b * this.y1 + this.c * this.y2;
    this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

/** One-pole lowpass over whole buffer (in place). */
export function onePole(x, f, sr) {
  const a = 1 - Math.exp((-TWO_PI * f) / sr);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] = y; }
  return x;
}

// ---------------------------------------------------------------- oscillators / noise

/** PolyBLEP correction for saw/square. t in [0,1), dt = f/sr */
export function polyBlep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
export function sawBL(ph, dt) { return 2 * ph - 1 - polyBlep(ph, dt); }
export function squareBL(ph, dt, pw = 0.5) {
  let v = ph < pw ? 1 : -1;
  v += polyBlep(ph, dt);
  v -= polyBlep((ph + 1 - pw) % 1, dt);
  return v;
}

export function whiteNoise(n, r) {
  const o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = r() * 2 - 1;
  return o;
}

/** Voss-ish pink noise via Paul Kellet filter, unit-ish RMS. */
export function pinkNoise(n, r) {
  const o = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    o[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.22;
    b6 = w * 0.115926;
  }
  return o;
}

// ---------------------------------------------------------------- envelopes

/** ADSR value at time t for a note that is held for `dur` seconds and then released. */
export function adsr(t, dur, a, d, s, r) {
  if (t < 0) return 0;
  if (t < dur) {
    if (t < a) return t / a;
    if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
    return s;
  }
  const lvl = dur < a ? dur / a : dur < a + d ? 1 - (1 - s) * ((dur - a) / d) : s;
  const x = (t - dur) / r;
  return x >= 1 ? 0 : lvl * (1 - x);
}

/** Piecewise-linear gain curve from [{t,g}] evaluated at t (seconds). */
export function envAt(env, t) {
  if (!env.length) return 1;
  if (t <= env[0].t) return env[0].g;
  for (let i = 1; i < env.length; i++) {
    if (t <= env[i].t) {
      const a = env[i - 1], b = env[i];
      return a.g + ((b.g - a.g) * (t - a.t)) / Math.max(1e-9, b.t - a.t);
    }
  }
  return env[env.length - 1].g;
}

// ---------------------------------------------------------------- effects

/**
 * Schroeder/Freeverb-style stereo reverb with RT60 control. Returns [L,R] of length n + tail.
 * opts: rt60 (s), damp 0..1, wet (linear vs dry 1), predelay (s), tail (s), width 0..1, dry (default 1), lowcut, highcut
 */
export function reverb(inL, inR, sr, opts = {}) {
  const { rt60 = 1.5, damp = 0.35, wet = 0.25, predelay = 0.01, tail = 0, width = 1, dry = 1, lowcut = 160, highcut = 7500 } = opts;
  inR = inR || inL;
  const n = inL.length + Math.round(tail * sr);
  const k = sr / 44100;
  const combLens = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const apLens = [556, 441, 341, 225];
  const spread = 23;
  const pd = Math.round(predelay * sr);

  const feed = new Float32Array(n);
  for (let i = 0; i < inL.length && i + pd < n; i++) feed[i + pd] += 0.5 * (inL[i] + inR[i]);

  const wets = [new Float32Array(n), new Float32Array(n)];
  for (let ch = 0; ch < 2; ch++) {
    const out = wets[ch];
    let norm = 0;
    const gains = [];
    for (let c = 0; c < combLens.length; c++) {
      const len = Math.max(8, Math.round((combLens[c] + ch * spread) * k));
      const fb = Math.pow(10, (-3 * len) / (sr * rt60));
      gains.push(fb);
      norm += 1 / (1 - fb * fb);
      const line = new Float32Array(len);
      let idx = 0, filt = 0;
      for (let i = 0; i < n; i++) {
        const o = line[idx];
        filt = o * (1 - damp) + filt * damp;
        line[idx] = feed[i] + filt * fb;
        if (++idx >= len) idx = 0;
        out[i] += o;
      }
    }
    const sc = 1 / Math.sqrt(norm);
    for (let i = 0; i < n; i++) out[i] *= sc;
    for (let a = 0; a < apLens.length; a++) {
      const len = Math.max(8, Math.round((apLens[a] + ch * spread) * k));
      const line = new Float32Array(len);
      let idx = 0;
      for (let i = 0; i < n; i++) {
        const x = out[i];
        const b = line[idx];
        line[idx] = x + b * 0.5;
        out[i] = b - x;
        if (++idx >= len) idx = 0;
      }
    }
    if (lowcut) biquad(out, 'hp', lowcut, 0.7, sr, 0, true);
    if (highcut) biquad(out, 'lp', highcut, 0.7, sr, 0, true);
  }
  const L = new Float32Array(n), R = new Float32Array(n);
  const w1 = wet * (0.5 + 0.5 * width), w2 = wet * (0.5 - 0.5 * width);
  for (let i = 0; i < n; i++) {
    const dl = i < inL.length ? inL[i] : 0;
    const dr = i < inR.length ? inR[i] : 0;
    L[i] = dry * dl + w1 * wets[0][i] + w2 * wets[1][i];
    R[i] = dry * dr + w1 * wets[1][i] + w2 * wets[0][i];
  }
  return [L, R];
}

/** Stereo (ping-pong) feedback delay. opts: time (s), feedback, mix, tone (Hz lowpass in loop), pingpong(bool), tail (s) */
export function delay(inL, inR, sr, opts = {}) {
  const { time = 0.3, feedback = 0.4, mix = 0.35, tone = 5000, pingpong = true, tail = 0 } = opts;
  inR = inR || inL;
  const n = inL.length + Math.round(tail * sr);
  const d = Math.max(1, Math.round(time * sr));
  const eL = new Float32Array(n), eR = new Float32Array(n);
  const a = 1 - Math.exp((-TWO_PI * tone) / sr);
  let fL = 0, fR = 0;
  for (let i = d; i < n; i++) {
    const j = i - d;
    fL += a * (eL[j] - fL);
    fR += a * (eR[j] - fR);
    const xl = j < inL.length ? inL[j] : 0;
    const xr = j < inR.length ? inR[j] : 0;
    if (pingpong) {
      eL[i] = 0.5 * (xl + xr) + feedback * fR;
      eR[i] = feedback * fL;
    } else {
      eL[i] = xl + feedback * fL;
      eR[i] = xr + feedback * fR;
    }
  }
  const oL = new Float32Array(n), oR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    oL[i] = (i < inL.length ? inL[i] : 0) + eL[i] * mix;
    oR[i] = (i < inR.length ? inR[i] : 0) + eR[i] * mix;
  }
  return [oL, oR];
}

/** Feed-forward peak compressor in place. */
export function compress(x, sr, { threshold = -18, ratio = 3, attack = 0.005, release = 0.12, makeup = 0 } = {}) {
  const aA = Math.exp(-1 / (attack * sr));
  const aR = Math.exp(-1 / (release * sr));
  const th = dbToLin(threshold);
  const mk = dbToLin(makeup);
  let env = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    env = a > env ? aA * env + (1 - aA) * a : aR * env + (1 - aR) * a;
    let g = 1;
    if (env > th) g = Math.pow(env / th, 1 / ratio - 1);
    x[i] *= g * mk;
  }
  return x;
}

/** Simple chorus-less stereo widener: mid/side gain. */
export function widen(L, R, amount = 1.3) {
  for (let i = 0; i < L.length; i++) {
    const m = (L[i] + R[i]) * 0.5, s = (L[i] - R[i]) * 0.5 * amount;
    L[i] = m + s; R[i] = m - s;
  }
}
