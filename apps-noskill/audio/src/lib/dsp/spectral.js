// Spectral noise reduction (STFT, Hann analysis + Hann synthesis, 75% overlap)
// and noise profile capture.
//
// Two real frames are transformed with a single complex FFT (frame A in the
// real part, frame B in the imaginary part): for stereo the two channels are
// paired; mono input costs the same as stereo.

import { createFFT, hann } from './fft.js';
import { dbToLin } from './util.js';

const N = 2048;
const H = N / 2;
const HOP = N / 4;
const OLA_NORM = 1.5; // sum of squared periodic Hann windows at 75% overlap

// Mean / std of the FFT magnitude (Hann windowed, N = 2048) per bin.
export function getNoiseProfile(chans, sr) {
  const fft = createFFT(N);
  const win = hann(N);
  const sum = new Float64Array(H + 1);
  const sum2 = new Float64Array(H + 1);
  let frames = 0;
  const re = new Float64Array(N), im = new Float64Array(N);
  for (const x of chans) {
    const len = x.length;
    if (len === 0) continue;
    let src = x;
    if (len < N) { // tile short selections so one full frame exists
      src = new Float32Array(N);
      for (let i = 0; i < N; i++) src[i] = x[i % len];
    }
    for (let st = 0; st + N <= src.length; st += HOP) {
      for (let i = 0; i < N; i++) { re[i] = src[st + i] * win[i]; im[i] = 0; }
      fft.forward(re, im);
      for (let k = 0; k <= H; k++) {
        const m = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
        sum[k] += m;
        sum2[k] += m * m;
      }
      frames++;
    }
  }
  const mean = new Float32Array(H + 1), std = new Float32Array(H + 1);
  if (frames > 0) {
    for (let k = 0; k <= H; k++) {
      const mu = sum[k] / frames;
      mean[k] = mu;
      std[k] = Math.sqrt(Math.max(0, sum2[k] / frames - mu * mu));
    }
  }
  return { fftSize: N, mean, std, sr };
}

// Per-bin noise level (mean + 0.5 std) mapped onto our FFT grid / sample rate.
function profileLevels(profile, sr) {
  const Np = profile.fftSize || (profile.mean.length - 1) * 2;
  const Hp = Np / 2;
  const out = new Float64Array(H + 1);
  const mean = profile.mean, std = profile.std;
  const scale = Math.sqrt(N / Np);
  const psr = profile.sr || sr;
  const same = Np === N && psr === sr;
  for (let k = 0; k <= H; k++) {
    let m, s;
    if (same) {
      m = mean[k]; s = std ? std[k] : 0;
    } else {
      let pos = (k * sr * Np) / (N * psr);
      if (pos > Hp) pos = Hp;
      const i0 = Math.min(Math.floor(pos), Hp - 1 >= 0 ? Hp - 1 : 0);
      const f = pos - i0;
      const i1 = Math.min(i0 + 1, Hp);
      m = mean[i0] + (mean[i1] - mean[i0]) * f;
      s = std ? std[i0] + (std[i1] - std[i0]) * f : 0;
    }
    out[k] = (m + 0.5 * s) * scale;
  }
  return out;
}

export function noisereduction(chans, sr, p, hooks) {
  const profile = p.profile;
  if (!profile || !profile.mean) throw new Error('Noise profile required');
  const nch = chans.length;
  const len = chans[0].length;
  const sens = dbToLin(p.sensitivity);
  const base = profileLevels(profile, sr);
  const T2 = new Float64Array(H + 1);
  for (let k = 0; k <= H; k++) { const t = base[k] * sens; T2[k] = t * t; }
  const floor = dbToLin(-p.reductionDb);
  const radius = Math.max(0, Math.round(p.smoothing));

  const fft = createFFT(N);
  const win = hann(N);
  const re = new Float64Array(N), im = new Float64Array(N);
  const powA = new Float64Array(H + 1), powB = new Float64Array(H + 1);
  const gA = new Float64Array(H + 1), gB = new Float64Array(H + 1); // time-smoothed gains (0..1)
  const fA = new Float64Array(H + 1), fB = new Float64Array(H + 1); // final gains
  const csum = new Float64Array(H + 2);
  const ATTACK = 0.6, RELEASE = 0.25;

  const outs = chans.map(() => new Float32Array(len));
  const pairs = [];
  for (let c = 0; c < nch; c += 2) pairs.push([c, c + 1 < nch ? c + 1 : -1]);

  // frame f starts at f*HOP - (N - HOP): every sample is covered by 4 frames
  const frames = Math.ceil((len + N - HOP) / HOP) + 1;

  const gainsFor = (pow, g, f) => {
    // box-smooth the power spectrum across frequency
    csum[0] = 0;
    for (let k = 0; k <= H; k++) csum[k + 1] = csum[k] + pow[k];
    for (let k = 0; k <= H; k++) {
      const lo = k - radius < 0 ? 0 : k - radius;
      const hi = k + radius > H ? H : k + radius;
      const ps = (csum[hi + 1] - csum[lo]) / (hi - lo + 1);
      const t2 = T2[k];
      const target = ps > t2 ? Math.sqrt(1 - t2 / ps) : 0;
      const gp = g[k];
      const ng = gp + (target - gp) * (target > gp ? ATTACK : RELEASE);
      g[k] = ng;
      f[k] = floor + (1 - floor) * ng;
    }
  };

  let done = 0;
  const total = pairs.length * frames;
  for (const [ca, cb] of pairs) {
    const a = chans[ca], b = cb >= 0 ? chans[cb] : null;
    const oa = outs[ca], ob = cb >= 0 ? outs[cb] : null;
    gA.fill(0); gB.fill(0);
    for (let fr = 0; fr < frames; fr++) {
      const st = fr * HOP - (N - HOP);
      for (let i = 0; i < N; i++) {
        const t = st + i;
        if (t >= 0 && t < len) {
          const w = win[i];
          re[i] = a[t] * w;
          im[i] = b ? b[t] * w : 0;
        } else { re[i] = 0; im[i] = 0; }
      }
      fft.forward(re, im);
      // split the two real spectra and measure power
      for (let k = 0; k <= H; k++) {
        const j = (N - k) & (N - 1);
        const ar = 0.5 * (re[k] + re[j]), ai = 0.5 * (im[k] - im[j]);
        powA[k] = ar * ar + ai * ai;
        if (b) {
          const br = 0.5 * (im[k] + im[j]), bi = -0.5 * (re[k] - re[j]);
          powB[k] = br * br + bi * bi;
        }
      }
      gainsFor(powA, gA, fA);
      if (b) gainsFor(powB, gB, fB);
      // apply gains, recombine into one spectrum Z = A' + i B'
      for (let k = 0; k <= H; k++) {
        const j = (N - k) & (N - 1);
        const rk = re[k], ik = im[k], rj = re[j], ij = im[j];
        const ar = 0.5 * (rk + rj), ai = 0.5 * (ik - ij);
        const br = 0.5 * (ik + ij), bi = -0.5 * (rk - rj);
        const ga = fA[k], gb = b ? fB[k] : 0;
        re[k] = ar * ga - bi * gb;
        im[k] = ai * ga + br * gb;
        if (j !== k) {
          re[j] = ar * ga + bi * gb;
          im[j] = -ai * ga + br * gb;
        }
      }
      fft.inverse(re, im);
      const s = 1 / OLA_NORM;
      for (let i = 0; i < N; i++) {
        const t = st + i;
        if (t < 0 || t >= len) continue;
        const w = win[i] * s;
        oa[t] += re[i] * w;
        if (ob) ob[t] += im[i] * w;
      }
      done++;
      if (hooks && hooks.progress && (fr & 31) === 0) hooks.progress(done / total);
    }
  }
  return outs;
}
