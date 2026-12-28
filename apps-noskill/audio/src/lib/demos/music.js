// Instruments and drum one-shots shared by the music-ish demos.
import { rng, SVF, adsr, sawBL, squareBL, TWO_PI, midiToHz, biquad, clamp, whiteNoise, mixInto } from './synth.js';

/**
 * Subtractive synth note rendered additively into stereo buffers L,R.
 * p: wave ('saw'|'square'|'tri'|'sine'), voices [{cents, pan}], a d s r, cutoff0 (start Hz) cutoff1 (end Hz),
 *    cutDecay (s), q, gain, pan (-1..1), sub (gain of sine one octave below), pw
 */
export function synthNote(L, R, sr, t0, dur, freq, p = {}) {
  const {
    wave = 'saw', voices = [{ cents: 0, pan: 0 }], a = 0.005, d = 0.2, s = 0.6, r = 0.2,
    cutoff0 = 4000, cutoff1 = 1200, cutDecay = 0.2, q = 0.8, gain = 0.3, pan = 0, sub = 0, pw = 0.5,
    keytrack = 0, drive = 0,
  } = p;
  const start = Math.round(t0 * sr);
  const total = Math.round((dur + r) * sr);
  const nv = voices.length;
  const ph = voices.map((_, i) => (i * 0.37 + freq * 0.001) % 1);
  const dts = voices.map((v) => (freq * Math.pow(2, v.cents / 1200)) / sr);
  const pans = voices.map((v) => clamp((v.pan || 0) + pan, -1, 1));
  const gl = pans.map((x) => Math.cos(((x + 1) * Math.PI) / 4));
  const gr = pans.map((x) => Math.sin(((x + 1) * Math.PI) / 4));
  const fl = new SVF(sr), fr = new SVF(sr);
  let subPh = 0;
  const norm = gain / Math.sqrt(nv);
  const kt = keytrack ? Math.pow(freq / 261.6, keytrack) : 1;
  for (let i = 0; i < total; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= L.length) { if (idx >= L.length) break; continue; }
    const t = i / sr;
    if ((i & 15) === 0) {
      const c = (cutoff1 + (cutoff0 - cutoff1) * Math.exp(-t / cutDecay)) * kt;
      fl.set(c, q); fr.set(c, q);
    }
    const env = adsr(t, dur, a, d, s, r);
    let ml = 0, mr = 0;
    for (let v = 0; v < nv; v++) {
      let x;
      const ph0 = ph[v];
      if (wave === 'saw') x = sawBL(ph0, dts[v]);
      else if (wave === 'square') x = squareBL(ph0, dts[v], pw) - (2 * pw - 1);
      else if (wave === 'tri') x = 4 * Math.abs(ph0 - 0.5) - 1;
      else x = Math.sin(TWO_PI * ph0);
      ph[v] += dts[v];
      if (ph[v] >= 1) ph[v] -= 1;
      ml += x * gl[v];
      mr += x * gr[v];
    }
    if (sub) {
      subPh += (freq * 0.5) / sr;
      if (subPh >= 1) subPh -= 1;
      const sv = Math.sin(TWO_PI * subPh) * sub * 1.4;
      ml += sv; mr += sv;
    }
    fl.process(ml); fr.process(mr);
    let ol = fl.lp, or = fr.lp;
    if (drive) { ol = Math.tanh(ol * drive) / drive; or = Math.tanh(or * drive) / drive; }
    L[idx] += ol * env * norm;
    R[idx] += or * env * norm;
  }
}

/** FM bell / pluck: carrier sine modulated by sine at ratio, index decaying exponentially. */
export function fmTone(L, R, sr, t0, dur, freq, p = {}) {
  const { ratio = 2, index = 3, idxDecay = 0.2, decay = 0.5, gain = 0.3, pan = 0, attack = 0.002, fb = 0, harm = 0 } = p;
  const start = Math.round(t0 * sr);
  const total = Math.round(dur * sr);
  const gl = Math.cos(((pan + 1) * Math.PI) / 4), gr = Math.sin(((pan + 1) * Math.PI) / 4);
  let pc = 0, pm = 0, last = 0;
  for (let i = 0; i < total; i++) {
    const idx = start + i;
    if (idx >= L.length) break;
    if (idx < 0) continue;
    const t = i / sr;
    const env = Math.min(1, t / attack) * Math.exp(-t / decay) * Math.min(1, (dur - t) / 0.01);
    const ix = index * Math.exp(-t / idxDecay);
    pm += (TWO_PI * freq * ratio) / sr;
    pc += (TWO_PI * freq) / sr;
    let x = Math.sin(pc + ix * Math.sin(pm + fb * last));
    last = x;
    if (harm) x += harm * Math.sin(2 * pc + ix * 0.5 * Math.sin(pm));
    L[idx] += x * env * gain * gl;
    R[idx] += x * env * gain * gr;
  }
}

// ----------------------------------------------------------------- drum one-shots (mono)

export function kick(sr, { f0 = 48, fSweep = 120, sweepT = 0.03, decay = 0.2, click = 0.25, len = 0.5, drive = 1.6 } = {}) {
  const n = Math.round(len * sr);
  const o = new Float32Array(n);
  let ph = 0;
  const r = rng(5);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = f0 + fSweep * Math.exp(-t / sweepT);
    ph += (TWO_PI * f) / sr;
    let x = Math.sin(ph) * Math.exp(-t / decay) * Math.min(1, t / 0.0015);
    x += click * (r() * 2 - 1) * Math.exp(-t / 0.002);
    o[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  return o;
}

export function snare(sr, { tone = 185, decay = 0.13, noiseDecay = 0.11, len = 0.4, seed = 7 } = {}) {
  const n = Math.round(len * sr);
  const r = rng(seed);
  const nz = biquad(whiteNoise(n, r), 'bp', 2200, 0.6, sr);
  const hp = biquad(whiteNoise(n, r), 'hp', 6000, 0.7, sr);
  const o = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (TWO_PI * (tone + 60 * Math.exp(-t / 0.02))) / sr;
    const body = Math.sin(ph) * Math.exp(-t / 0.07) * 0.6;
    const nse = (nz[i] * 2.2 + hp[i] * 0.5) * Math.exp(-t / noiseDecay) * Math.min(1, t / 0.0008);
    o[i] = Math.tanh((body + nse) * 1.2);
  }
  return o;
}

export function clap(sr, { len = 0.35, seed = 9 } = {}) {
  const n = Math.round(len * sr);
  const r = rng(seed);
  const nz = biquad(whiteNoise(n, r), 'bp', 1400, 0.8, sr);
  const o = new Float32Array(n);
  const bursts = [0, 0.011, 0.023, 0.036];
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let e = 0;
    for (let b = 0; b < bursts.length; b++) {
      const dt = t - bursts[b];
      if (dt >= 0) e += (b < 3 ? Math.exp(-dt / 0.006) : Math.exp(-dt / 0.1)) * (b < 3 ? 0.7 : 1);
    }
    o[i] = nz[i] * 3 * e;
  }
  return o;
}

export function hat(sr, { open = false, len, seed = 3 } = {}) {
  len = len || (open ? 0.3 : 0.09);
  const n = Math.round(len * sr);
  const r = rng(seed + (open ? 1 : 0));
  // metallic: noise + a few inharmonic square tones, high passed
  const nz = whiteNoise(n, r);
  const o = new Float32Array(n);
  const freqs = [263, 400, 421, 474, 587, 845].map((f) => f * 8.7);
  const ph = freqs.map(() => 0);
  const dec = open ? 0.09 : 0.018;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let m = 0;
    for (let k = 0; k < freqs.length; k++) { ph[k] += freqs[k] / sr; if (ph[k] >= 1) ph[k] -= 1; m += ph[k] < 0.5 ? 1 : -1; }
    o[i] = (nz[i] * 0.8 + m * 0.12) * Math.exp(-t / dec) * Math.min(1, t / 0.0005) * Math.min(1, (len - t) / 0.01);
  }
  return biquad(biquad(o, 'hp', 7000, 0.7, sr), 'hp', 5000, 0.7, sr, 0, true);
}

export function crash(sr, { len = 2.5, seed = 4 } = {}) {
  const n = Math.round(len * sr);
  const r = rng(seed);
  const o = biquad(whiteNoise(n, r), 'hp', 4500, 0.7, sr);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    o[i] *= (0.6 * Math.exp(-t / 0.18) + 0.4 * Math.exp(-t / 0.9)) * Math.min(1, t / 0.001) * Math.min(1, (len - t) / 0.3);
  }
  return o;
}

/** Sidechain-style duck curve (Float32Array of gains) from event times. */
export function duckCurve(n, sr, times, { depth = 0.45, release = 0.14, attack = 0.004 } = {}) {
  const g = new Float32Array(n).fill(1);
  const len = Math.round(release * 5 * sr);
  for (const tm of times) {
    const s0 = Math.round(tm * sr);
    for (let i = 0; i < len; i++) {
      const j = s0 + i;
      if (j < 0 || j >= n) continue;
      const dt = i / sr;
      const v = 1 - depth * Math.exp(-dt / release) * Math.min(1, dt / attack);
      if (v < g[j]) g[j] = v;
    }
  }
  return g;
}

export { midiToHz, mixInto };
