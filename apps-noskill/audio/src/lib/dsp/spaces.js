// Time-based space effects: Freeverb-style reverb and feedback echo.

import { dbToLin } from './util.js';

const COMB_TUNING = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const ALLPASS_TUNING = [556, 441, 341, 225];
const STEREO_SPREAD = 23;
const BLOCK = 4096;

function report(hooks, v) {
  if (hooks && hooks.progress) hooks.progress(v);
}

// RT60 (seconds) for a room size of 0..100.
export function reverbRT60(roomSize) {
  return 0.2 + 3.8 * Math.pow(roomSize / 100, 1.4);
}

function makeNet(sr, spread, rt60, damping01) {
  const scale = sr / 44100;
  const combs = COMB_TUNING.map((t) => {
    const d = Math.max(8, Math.round((t + spread) * scale));
    return {
      buf: new Float64Array(d), pos: 0, lp: 0, d,
      fb: Math.pow(10, (-3 * d) / (sr * rt60)),
    };
  });
  const aps = ALLPASS_TUNING.map((t) => {
    const d = Math.max(4, Math.round((t + spread) * scale));
    return { buf: new Float64Array(d), pos: 0, d };
  });
  const damp = damping01 * 0.5;
  let powerSum = 0;
  // power gain of each damped comb for white noise: mean over frequency of
  // 1 / (1 - fb^2 |LP(w)|^2), LP being the one-pole damping filter
  for (const c of combs) {
    let acc = 0;
    for (let k = 0; k < 64; k++) {
      const cw = Math.cos((Math.PI * (k + 0.5)) / 64);
      const h2 = ((1 - damp) * (1 - damp)) / (1 + damp * damp - 2 * damp * cw);
      acc += 1 / (1 - c.fb * c.fb * h2);
    }
    powerSum += acc / 64;
  }
  return { combs, aps, damp, norm: 1 / Math.sqrt(powerSum) };
}

// Process one block: input `inp` (len samples) -> `out` (overwritten).
function runNet(net, inp, out, len) {
  out.fill(0, 0, len);
  const damp = net.damp, keep = 1 - damp, g = net.norm;
  for (const c of net.combs) {
    const buf = c.buf, d = c.d, fb = c.fb;
    let pos = c.pos, lp = c.lp;
    for (let i = 0; i < len; i++) {
      const y = buf[pos];
      lp = y * keep + lp * damp;
      buf[pos] = inp[i] + lp * fb;
      if (++pos === d) pos = 0;
      out[i] += y;
    }
    c.pos = pos;
    c.lp = Math.abs(lp) < 1e-30 ? 0 : lp;
  }
  for (const a of net.aps) {
    const buf = a.buf, d = a.d;
    let pos = a.pos;
    for (let i = 0; i < len; i++) {
      const bo = buf[pos];
      const v = out[i];
      const w = v + bo * 0.5;
      buf[pos] = w;
      out[i] = bo - 0.5 * w; // Schroeder allpass: unity gain at every frequency
      if (++pos === d) pos = 0;
    }
    a.pos = pos;
  }
  for (let i = 0; i < len; i++) out[i] *= g;
}

export function reverb(chans, sr, p, hooks) {
  const nch = chans.length;
  const n = chans[0].length;
  const rt60 = reverbRT60(p.roomSize);
  const pd = Math.round((p.preDelayMs * sr) / 1000);
  const tailN = p.tail ? Math.min(Math.round(rt60 * sr) + pd, Math.round(5 * sr)) : 0;
  const outLen = n + tailN;
  const damping01 = p.damping / 100;
  const wet = p.wetDb <= -40 ? 0 : dbToLin(p.wetDb);
  const dry = p.dryDb <= -40 ? 0 : dbToLin(p.dryDb);
  const width = p.stereoWidth / 100;
  const w1 = (1 + width) / 2, w2 = (1 - width) / 2;

  const netL = makeNet(sr, 0, rt60, damping01);
  const netR = makeNet(sr, STEREO_SPREAD, rt60, damping01);
  const inL = new Float64Array(BLOCK), inR = new Float64Array(BLOCK);
  const wl = new Float64Array(BLOCK), wr = new Float64Array(BLOCK);
  const outs = chans.map(() => new Float32Array(outLen));
  const srcL = chans[0], srcR = nch > 1 ? chans[1] : chans[0];
  const fadeN = tailN > 0 ? Math.min(Math.round(0.05 * sr), tailN) : 0;

  for (let start = 0; start < outLen; start += BLOCK) {
    const len = Math.min(BLOCK, outLen - start);
    for (let i = 0; i < len; i++) {
      const t = start + i - pd;
      if (t >= 0 && t < n) { inL[i] = srcL[t]; inR[i] = srcR[t]; } else { inL[i] = 0; inR[i] = 0; }
    }
    runNet(netL, inL, wl, len);
    runNet(netR, inR, wr, len);
    if (nch === 1) {
      const o = outs[0];
      for (let i = 0; i < len; i++) {
        const t = start + i;
        o[t] = (t < n ? srcL[t] * dry : 0) + wet * Math.SQRT1_2 * (wl[i] + wr[i]);
      }
    } else {
      const oL = outs[0], oR = outs[1];
      for (let i = 0; i < len; i++) {
        const t = start + i;
        const mixL = w1 * wl[i] + w2 * wr[i];
        const mixR = w1 * wr[i] + w2 * wl[i];
        oL[t] = (t < n ? srcL[t] * dry : 0) + wet * mixL;
        oR[t] = (t < n ? srcR[t] * dry : 0) + wet * mixR;
      }
      for (let c = 2; c < nch; c++) { // extra channels: dry only
        const o = outs[c];
        for (let i = 0; i < len; i++) { const t = start + i; if (t < n) o[t] = chans[c][t] * dry; }
      }
    }
    report(hooks, (start + len) / outLen);
  }
  // short fade at the very end of the tail (it is ~ -60 dB there anyway)
  for (let c = 0; c < nch; c++) {
    const o = outs[c];
    for (let i = 0; i < fadeN; i++) {
      const g = i / fadeN;
      o[outLen - 1 - i] *= g;
    }
  }
  return outs;
}

// ---- echo ------------------------------------------------------------------
export function echo(chans, sr, p, hooks) {
  const nch = chans.length;
  const n = chans[0].length;
  const D = Math.max(1, Math.round((p.delayMs * sr) / 1000));
  const fb = p.decay / 100;
  const pingPong = p.pingPong && nch === 2;

  let tailN = 0, capped = false;
  if (p.tail && fb > 0) {
    const repeats = Math.max(1, Math.ceil(Math.log(1e-3) / Math.log(fb)));
    tailN = repeats * D;
    const cap = Math.round(8 * sr);
    if (tailN > cap) { tailN = cap; capped = true; }
  }
  const outLen = n + tailN;
  const outs = chans.map(() => new Float32Array(outLen));

  if (!pingPong) {
    for (let c = 0; c < nch; c++) {
      const x = chans[c], y = outs[c];
      // y[i] = x[i] + fb * y[i - D]
      const m = Math.min(n, outLen);
      for (let i = 0; i < m; i++) y[i] = x[i];
      for (let i = D; i < outLen; i++) y[i] += fb * y[i - D];
      report(hooks, (c + 1) / nch);
    }
  } else {
    const xl = chans[0], xr = chans[1], yl = outs[0], yr = outs[1];
    // dry is kept; echoes come from the mono sum and bounce R, L, R, ...
    const wl = new Float32Array(outLen), wr = new Float32Array(outLen);
    for (let i = D; i < outLen; i++) {
      const j = i - D;
      const m = j < n ? 0.5 * (xl[j] + xr[j]) : 0;
      wr[i] = fb * (m + wl[j]);
      wl[i] = fb * wr[j];
    }
    for (let i = 0; i < outLen; i++) {
      yl[i] = (i < n ? xl[i] : 0) + wl[i];
      yr[i] = (i < n ? xr[i] : 0) + wr[i];
    }
    report(hooks, 1);
  }
  if (capped) {
    const fadeN = Math.min(Math.round(0.1 * sr), tailN);
    for (let c = 0; c < nch; c++) {
      for (let i = 0; i < fadeN; i++) outs[c][outLen - 1 - i] *= i / fadeN;
    }
  }
  return outs;
}
