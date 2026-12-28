// Time/pitch effects: WSOLA time stretching, pitch shifting, tempo, speed.

import { copyChans, resampleLinear, resampleSinc } from './util.js';
import { hann } from './fft.js';

function report(hooks, v) {
  if (hooks && hooks.progress) hooks.progress(v);
}

// Time-stretch without changing pitch. factor = outputLength / inputLength
// (> 1 slower/longer, < 1 faster/shorter). All channels use the same segment
// alignment, derived from the mono sum, so the stereo image is preserved.
// `progress` is an optional function(0..1).
export function timeStretchWSOLA(chans, factor, sr, progress) {
  const nch = chans.length;
  const n = nch ? chans[0].length : 0;
  if (n === 0 || Math.abs(factor - 1) < 1e-9) return copyChans(chans);
  const outLen = Math.max(1, Math.round(n * factor));
  if (n < 256) return chans.map((c) => resampleLinear(c, 1 / factor));

  let W = Math.round(0.04 * sr) & ~1;
  if (n < 4 * W) W = Math.max(64, (n >> 2) & ~1);
  const Hs = W >> 1;
  const Ha = Hs / factor;
  const delta = Math.max(4, Math.min(Math.round(0.01 * sr), W >> 2));
  const D = Math.max(1, Math.min(8, Math.floor(sr / 8000)));
  const pad = 2 * W + delta + 64;
  const total = n + 2 * pad;

  // padded copies of the input
  const xp = chans.map((c) => {
    const a = new Float32Array(total);
    a.set(c, pad);
    return a;
  });
  // decimated mono sum (box filtered) for the coarse search
  const dl = Math.floor(total / D);
  const md = new Float32Array(dl);
  for (let j = 0; j < dl; j++) {
    let s = 0;
    const b = j * D;
    for (let c = 0; c < nch; c++) { const x = xp[c]; for (let k = 0; k < D; k++) s += x[b + k]; }
    md[j] = s;
  }

  const win = hann(W);
  const outs = chans.map(() => new Float32Array(outLen + W));
  const tpl = new Float32Array(Hs);
  const L = Math.max(1, Math.floor(Hs / D));

  const overlapAdd = (s, p, firstFrame) => {
    const base = pad + p;
    for (let c = 0; c < nch; c++) {
      const x = xp[c], o = outs[c];
      if (firstFrame) {
        for (let j = 0; j < Hs; j++) o[s + j] += x[base + j];
        for (let j = Hs; j < W; j++) o[s + j] += win[j] * x[base + j];
      } else {
        for (let j = 0; j < W; j++) o[s + j] += win[j] * x[base + j];
      }
    }
  };

  overlapAdd(0, 0, true);
  let prevP = 0;
  let frame = 0;
  for (let m = 1; m * Hs < outLen; m++) {
    const s = m * Hs;
    const center = Math.round(m * Ha);
    const tp = prevP + Hs; // natural continuation of the previous segment
    // template (mono sum) at full rate
    {
      const b = pad + tp;
      for (let j = 0; j < Hs; j++) {
        let v = 0;
        for (let c = 0; c < nch; c++) v += xp[c][b + j];
        tpl[j] = v;
      }
    }
    // coarse search on the decimated signal
    const tq = ((pad + tp) / D) | 0;
    const qLo = ((pad + center - delta) / D) | 0;
    const qHi = ((pad + center + delta) / D) | 0;
    let e = 0;
    for (let j = 0; j < L; j++) { const v = md[qLo + j]; e += v * v; }
    let bestQ = qLo, bestScore = -Infinity;
    for (let q = qLo; q <= qHi; q++) {
      let corr = 0;
      for (let j = 0; j < L; j++) corr += md[tq + j] * md[q + j];
      const score = corr / Math.sqrt(e + 1e-9);
      if (score > bestScore) { bestScore = score; bestQ = q; }
      const o = md[q], a = md[q + L];
      e += a * a - o * o;
      if (e < 0) e = 0;
    }
    // fine search at full rate around the coarse optimum
    const pc = bestQ * D - pad;
    let bestP = pc;
    if (D > 1) {
      bestScore = -Infinity;
      for (let p = pc - D; p <= pc + D; p++) {
        const b = pad + p;
        let corr = 0, en = 0;
        if (nch === 1) {
          const x = xp[0];
          for (let j = 0; j < Hs; j++) { const v = x[b + j]; corr += tpl[j] * v; en += v * v; }
        } else if (nch === 2) {
          const x0 = xp[0], x1 = xp[1];
          for (let j = 0; j < Hs; j++) { const v = x0[b + j] + x1[b + j]; corr += tpl[j] * v; en += v * v; }
        } else {
          for (let j = 0; j < Hs; j++) {
            let v = 0;
            for (let c = 0; c < nch; c++) v += xp[c][b + j];
            corr += tpl[j] * v; en += v * v;
          }
        }
        const score = corr / Math.sqrt(en + 1e-9);
        if (score > bestScore) { bestScore = score; bestP = p; }
      }
    }
    prevP = bestP;
    overlapAdd(s, bestP, false);
    if (progress && (++frame & 63) === 0) progress(Math.min(1, s / outLen));
  }
  return outs.map((o) => o.slice(0, outLen));
}

// Pitch shift keeping duration: WSOLA stretch by r, then resample by r.
export function pitchShift(chans, sr, semitones, hooks) {
  const n = chans[0].length;
  if (n === 0 || Math.abs(semitones) < 1e-6) return copyChans(chans);
  const r = Math.pow(2, semitones / 12);
  const stretched = timeStretchWSOLA(chans, r, sr, (v) => report(hooks, 0.6 * v));
  const outs = [];
  for (let c = 0; c < stretched.length; c++) {
    const y = resampleSinc(stretched[c], r, (v) => report(hooks, 0.6 + 0.4 * ((c + v) / stretched.length)));
    if (y.length === n) outs.push(y);
    else { const z = new Float32Array(n); z.set(y.subarray(0, Math.min(n, y.length))); outs.push(z); }
  }
  return outs;
}

export function tempo(chans, sr, percent, hooks) {
  const factor = 1 / (1 + percent / 100);
  return timeStretchWSOLA(chans, factor, sr, (v) => report(hooks, v));
}

export function changeSpeed(chans, percent, hooks) {
  const ratio = 1 + percent / 100;
  return chans.map((c, i) => resampleSinc(c, ratio, (v) => report(hooks, (i + v) / chans.length)));
}
