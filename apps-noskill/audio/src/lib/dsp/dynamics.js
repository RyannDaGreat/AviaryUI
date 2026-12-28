// Dynamics: compressor, look-ahead limiter, noise gate.
// All detectors are stereo-linked (max |x| over channels). The gain envelope
// is computed into one Float32Array and then applied to every channel, so
// the stereo image is never disturbed.

import { dbToLin, maxAbs } from './util.js';

const LN10_20 = Math.LN10 / 20;

function report(hooks, v) {
  if (hooks && hooks.progress) hooks.progress(v);
}

function applyGain(chans, gain, offset = 0) {
  const n = chans[0].length;
  const outs = [];
  for (let c = 0; c < chans.length; c++) {
    const x = chans[c];
    const y = new Float32Array(n);
    if (offset === 0) {
      for (let i = 0; i < n; i++) y[i] = x[i] * gain[i];
    } else {
      const last = n - 1;
      for (let i = 0; i < n; i++) {
        const j = i + offset;
        y[i] = x[i] * gain[j > last ? last : j];
      }
    }
    outs.push(y);
  }
  return outs;
}

// ---- compressor ------------------------------------------------------------
export function compressor(chans, sr, p, hooks) {
  const n = chans[0].length;
  const T = p.thresholdDb, R = p.ratio, K = p.kneeDb;
  const slope = 1 / R - 1; // <= 0

  // static curve: input level (dB) -> gain change (dB, <= 0)
  const gainChange = (x) => {
    const over = x - T;
    if (2 * over <= -K) return 0;
    if (2 * over < K) {
      const t = over + K / 2;
      return (slope * t * t) / (2 * K);
    }
    return slope * over;
  };

  const makeup = p.autoMakeup ? -gainChange(0) : p.makeupDb;
  const atk = Math.exp(-1 / (sr * Math.max(p.attackMs, 0.01) / 1000));
  const rel = Math.exp(-1 / (sr * Math.max(p.releaseMs, 0.01) / 1000));
  const lowLin = dbToLin(T - K / 2); // below this level nothing happens

  const env = maxAbs(chans);
  let s = 0; // smoothed gain change in dB (<= 0)
  const mk = makeup;
  // peak detector: instant attack, ~5 ms decay, so the level of a steady tone
  // is its peak rather than a rectified ripple (which would under-compress)
  const pkC = Math.exp(-1 / (sr * 0.005));
  let pk = 0;
  for (let i = 0; i < n; i++) {
    const ai = env[i];
    pk = ai > pk ? ai : pk * pkC;
    if (pk < 1e-15) pk = 0; // avoid denormals in long silence
    const a = pk;
    let target = 0;
    if (a > lowLin) target = gainChange(Math.log(a) / LN10_20);
    if (target < s) s = atk * s + (1 - atk) * target;
    else s = rel * s + (1 - rel) * target;
    if (s > -1e-9 && target === 0) s = 0;
    env[i] = Math.exp((s + mk) * LN10_20);
    if ((i & 0x3ffff) === 0) report(hooks, i / n);
  }
  return applyGain(chans, env);
}

// ---- limiter ---------------------------------------------------------------
// Pipeline: required gain -> sliding minimum over the look-ahead window ->
// release envelope -> box smoothing across the window (applied "in the future"
// so the gain is already down when the peak arrives). The output is finally
// clamped to the ceiling, which guarantees it.
export function limiter(chans, sr, p, hooks) {
  const n = chans[0].length;
  const ceil = dbToLin(p.ceilingDb);
  const ceilF = Math.fround(ceil);
  const L = Math.max(1, Math.round((p.lookaheadMs * sr) / 1000));
  const rel = Math.exp(-1 / (sr * Math.max(p.releaseMs, 0.1) / 1000));

  const g = maxAbs(chans);
  // stage 1: required gain
  for (let i = 0; i < n; i++) g[i] = g[i] > ceil ? ceil / g[i] : 1;
  report(hooks, 0.1);

  // stage 2: sliding min over [j-L+1, j] (monotonic deque), then release
  const dqIdx = new Int32Array(L + 1);
  const dqVal = new Float64Array(L + 1);
  const cap = L + 1;
  let head = 0, tail = 0, count = 0;
  let r = 1;
  for (let j = 0; j < n; j++) {
    const v = g[j];
    while (count > 0) {
      const lastPos = tail === 0 ? cap - 1 : tail - 1;
      if (dqVal[lastPos] >= v) { tail = lastPos; count--; } else break;
    }
    dqIdx[tail] = j; dqVal[tail] = v;
    tail = tail + 1 === cap ? 0 : tail + 1;
    count++;
    while (dqIdx[head] <= j - L) { head = head + 1 === cap ? 0 : head + 1; count--; }
    const m = dqVal[head];
    r = m < r ? m : rel * r + (1 - rel) * m;
    g[j] = r;
  }
  report(hooks, 0.5);

  // stage 3: out gain for sample i = mean(r[i .. i+L-1]) (held at last value past the end)
  let S = 0;
  const tailR = g[n - 1]; // the gain envelope is held at its last value past the end
  for (let k = 0; k < L; k++) S += k < n ? g[k] : tailR;
  const inv = 1 / L;
  const outs = chans.map(() => new Float32Array(n));
  const nch = chans.length;
  for (let i = 0; i < n; i++) {
    const gain = S * inv;
    for (let c = 0; c < nch; c++) {
      let v = chans[c][i] * gain;
      if (v > ceilF) v = ceilF; else if (v < -ceilF) v = -ceilF;
      outs[c][i] = v;
    }
    const nxt = i + L;
    S += (nxt < n ? g[nxt] : tailR) - g[i];
    if ((i & 0x3ffff) === 0) report(hooks, 0.5 + 0.5 * (i / n));
  }
  return outs;
}

// ---- noise gate ------------------------------------------------------------
export function noisegate(chans, sr, p, hooks) {
  const n = chans[0].length;
  const thr = dbToLin(p.thresholdDb);
  const closeThr = thr * dbToLin(-3); // hysteresis
  const floor = dbToLin(-p.reductionDb);
  const holdN = Math.round((p.holdMs * sr) / 1000);
  const rmsC = Math.exp(-1 / (sr * 0.005));
  const pkC = Math.exp(-1 / (sr * 0.01));
  const look = Math.round((Math.min(p.attackMs, 10) * sr) / 1000);

  const env = maxAbs(chans);
  // The gain moves linearly in dB: attack / release are the times needed to
  // travel the whole reduction range, so the gate always fully closes/opens
  // within the stated times.
  const R = p.reductionDb;
  const stepUp = R / Math.max(1, (p.attackMs * sr) / 1000);
  const stepDown = R / Math.max(1, (p.releaseMs * sr) / 1000);
  let gdb = -R; // current gain in dB
  let open = false, hold = 0, ms = 0, pk = 0;
  for (let i = 0; i < n; i++) {
    const a = env[i];
    pk = a > pk ? a : pk * pkC;
    if (pk < 1e-15) pk = 0;
    ms = ms * rmsC + a * a * (1 - rmsC);
    if (ms < 1e-30) ms = 0;
    const level = 0.5 * (pk + 1.4142 * Math.sqrt(ms));
    if (open) {
      if (level >= closeThr) hold = holdN;
      else if (hold > 0) hold--;
      else open = false;
    } else if (level > thr) {
      open = true;
      hold = holdN;
    }
    if (open) { gdb += stepUp; if (gdb > 0) gdb = 0; }
    else { gdb -= stepDown; if (gdb < -R) gdb = -R; }
    env[i] = gdb === 0 ? 1 : gdb === -R ? floor : Math.exp(gdb * LN10_20);
    if ((i & 0x3ffff) === 0) report(hooks, i / n);
  }
  return applyGain(chans, env, look);
}
