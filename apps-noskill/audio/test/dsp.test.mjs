// DSP library tests. Run with: node test/dsp.test.mjs
import assert from 'node:assert/strict';
import {
  EFFECTS, EFFECT_ORDER, runEffect, defaultParams, getNoiseProfile, eqResponse,
  dbToLin, linToDb, peakOf, rmsOf, resampleLinear, resampleCubic, timeStretchWSOLA,
} from '../src/lib/dsp/effects.js';
import { createFFT, hann } from '../src/lib/dsp/fft.js';

const SR = 44100;
let passed = 0, failed = 0;
const pending = [];
function test(name, fn) { pending.push([name, fn]); }

// ---- helpers -----------------------------------------------------------------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(rand) {
  return Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
}
function sine(freq, dur, amp = 0.5, sr = SR, phase = 0) {
  const n = Math.round(dur * sr);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = amp * Math.sin(2 * Math.PI * freq * i / sr + phase);
  return x;
}
function noise(dur, sigma, seed = 1, sr = SR) {
  const r = rng(seed);
  const n = Math.round(dur * sr);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = sigma * gauss(r);
  return x;
}
function add(a, b) {
  const y = new Float32Array(Math.max(a.length, b.length));
  for (let i = 0; i < y.length; i++) y[i] = (a[i] || 0) + (b[i] || 0);
  return y;
}
const rms = (x, a = 0, b = x.length) => { a = Math.round(a); b = Math.round(b); let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
const db = (x) => 20 * Math.log10(x);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} +-${tol}, got ${a}`);

// magnitude spectrum peak frequency (Hann + parabolic interpolation), returns {freq, amp}
function peakFreq(x, sr, start, size = 65536) {
  const n = Math.min(size, 1 << Math.floor(Math.log2(x.length - start)));
  const fft = createFFT(n);
  const w = hann(n);
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = x[start + i] * w[i];
  fft.forward(re, im);
  let best = 1, bm = 0;
  const mag = new Float64Array(n / 2);
  for (let k = 1; k < n / 2 - 1; k++) { mag[k] = Math.hypot(re[k], im[k]); if (mag[k] > bm) { bm = mag[k]; best = k; } }
  const a = Math.log(mag[best - 1] + 1e-30), b = Math.log(mag[best]), c = Math.log(mag[best + 1] + 1e-30);
  const d = 0.5 * (a - c) / (a - 2 * b + c);
  return { freq: (best + d) * sr / n, amp: bm / (n / 4) };
}
// amplitude of a given frequency via single-bin DFT (works for any length)
function toneAmp(x, freq, sr = SR, a = 0, b = x.length) {
  let re = 0, im = 0;
  for (let i = a; i < b; i++) { const ph = 2 * Math.PI * freq * i / sr; re += x[i] * Math.cos(ph); im += x[i] * Math.sin(ph); }
  return 2 * Math.hypot(re, im) / (b - a);
}
const cents = (f, f0) => 1200 * Math.log2(f / f0);

// ---- registry / contract -----------------------------------------------------
test('registry and runEffect contract', () => {
  assert.deepEqual(EFFECT_ORDER, ['amplify', 'normalize', 'fadein', 'fadeout', 'eq', 'filter', 'compressor', 'limiter', 'noisegate',
    'noisereduction', 'reverb', 'echo', 'pitchshift', 'tempo', 'changespeed', 'reverse', 'invert', 'dcremove']);
  for (const id of EFFECT_ORDER) {
    const e = EFFECTS[id];
    assert.equal(e.id, id);
    assert.ok(e.name && e.description && ['same', 'tail', 'change'].includes(e.lengthMode), id);
    assert.equal(typeof e.process, 'function');
    const d = defaultParams(id);
    for (const p of e.params) assert.ok(p.key in d, id + '.' + p.key);
  }
  assert.deepEqual(defaultParams('eq').bands, new Array(10).fill(0));
  assert.equal(defaultParams('echo').delayMs, 350);
  // defaults/mutation/mono/stereo/empty for every effect that needs no profile
  const prof = getNoiseProfile([noise(1, 0.01)], SR);
  for (const id of EFFECT_ORDER) {
    for (const nch of [1, 2]) {
      const chans = Array.from({ length: nch }, (_, c) => add(sine(300 + 100 * c, 0.5, 0.4), noise(0.5, 0.01, c + 3)));
      const copy = chans.map((c) => new Float32Array(c));
      const params = id === 'noisereduction' ? { profile: prof } : {};
      const out = runEffect(id, chans, SR, params);
      assert.equal(out.length, nch, id);
      for (let c = 0; c < nch; c++) {
        assert.notEqual(out[c], chans[c], id + ' must return new arrays');
        assert.deepEqual(chans[c], copy[c], id + ' mutated input');
        assert.ok(out[c].length === out[0].length, id);
        for (let i = 0; i < out[c].length; i += 97) assert.ok(Number.isFinite(out[c][i]), id + ' non-finite');
      }
      const mode = EFFECTS[id].lengthMode;
      if (mode === 'same') assert.equal(out[0].length, chans[0].length, id);
      if (mode === 'tail') assert.ok(out[0].length >= chans[0].length, id);
      // empty input
      const e = runEffect(id, Array.from({ length: nch }, () => new Float32Array(0)), SR, params);
      assert.equal(e.length, nch); assert.equal(e[0].length, 0);
    }
  }
  // clamping + unknown id
  const out = runEffect('amplify', [new Float32Array([0.001])], SR, { gainDb: 1000, allowClip: true });
  near(out[0][0], 0.001 * dbToLin(40), 1e-6, 'clamped to +40 dB');
  assert.throws(() => runEffect('nope', [new Float32Array(1)], SR, {}));
  // hooks
  let last = -1, calls = 0;
  runEffect('reverb', [noise(0.5, 0.1)], SR, {}, { progress: (v) => { last = v; calls++; } });
  assert.equal(last, 1); assert.ok(calls > 1);
});

test('helpers', () => {
  near(dbToLin(-6.0206), 0.5, 1e-4); near(linToDb(0.5), -6.0206, 1e-3);
  assert.equal(peakOf([new Float32Array([0.1, -0.7]), new Float32Array([0.5, 0.2])]), Math.fround(0.7));
  near(rmsOf([sine(100, 1, 1)]), Math.SQRT1_2, 1e-3);
  assert.equal(resampleLinear(new Float32Array(100), 2).length, 50);
  const s = sine(1000, 0.2, 0.5);
  const c = resampleCubic(s, 1.5);
  near(peakFreq(c, SR, 0, 4096).freq / 1.5, 1000, 20);
  const st = timeStretchWSOLA([sine(440, 1, 0.5)], 1.5, SR);
  assert.equal(st[0].length, Math.round(SR * 1.5));
});

// ---- simple gain effects -------------------------------------------------------
test('amplify', () => {
  const x = sine(440, 0.2, 0.25);
  let y = runEffect('amplify', [x], SR, { gainDb: 6 })[0];
  near(peakOf([y]) / peakOf([x]), dbToLin(6), 1e-3);
  const loud = sine(440, 0.2, 0.8);
  y = runEffect('amplify', [loud], SR, { gainDb: 12, allowClip: false })[0];
  near(peakOf([y]), 1, 1e-6, 'peak limited to 1.0');
  assert.ok(Math.abs(y[100] / loud[100] - 1 / peakOf([loud])) < 1e-3 || loud[100] === 0, 'pure scaling not clipping');
  y = runEffect('amplify', [loud], SR, { gainDb: 12, allowClip: true })[0];
  near(peakOf([y]), 0.8 * dbToLin(12), 1e-3);
  y = runEffect('amplify', [loud], SR, { gainDb: -6 })[0];
  near(peakOf([y]), 0.8 * dbToLin(-6), 1e-4);
});

test('normalize', () => {
  const l = sine(440, 0.5, 0.2), r = sine(660, 0.5, 0.1);
  for (let i = 0; i < l.length; i++) { l[i] += 0.05; r[i] += 0.05; }
  let y = runEffect('normalize', [l, r], SR, { peakDb: -1, removeDC: true })[0];
  let o = runEffect('normalize', [l, r], SR, { peakDb: -1, removeDC: true });
  near(peakOf(o), dbToLin(-1), 1e-4);
  near(peakOf([o[0]]), dbToLin(-1), 1e-4); // louder channel hits target
  assert.ok(peakOf([o[1]]) < peakOf([o[0]]) * 0.6, 'linked: quieter channel stays quieter');
  near(o[0].reduce((a, b) => a + b, 0) / o[0].length, 0, 1e-4, 'DC removed');
  o = runEffect('normalize', [l, r], SR, { peakDb: -3, removeDC: false, stereoIndependent: true });
  near(peakOf([o[0]]), dbToLin(-3), 1e-4); near(peakOf([o[1]]), dbToLin(-3), 1e-4);
  o = runEffect('normalize', [new Float32Array(1000)], SR, {});
  assert.equal(peakOf(o), 0, 'silence stays silent');
});

// ---- EQ ----------------------------------------------------------------------
test('eq', () => {
  const bands = new Array(10).fill(0); bands[5] = 12; // 1 kHz
  const resp = eqResponse(bands, SR, new Float32Array([1000, 100, 10000, 20]));
  near(resp[0], 12, 0.05, 'centre gain'); assert.ok(Math.abs(resp[1]) < 1 && Math.abs(resp[2]) < 1, 'far bands flat');
  for (const f of [1000, 125, 8000]) {
    const x = sine(f, 0.6, 0.1);
    const y = runEffect('eq', [x], SR, { bands })[0];
    const g = db(toneAmp(y, f, SR, 10000, y.length) / toneAmp(x, f, SR, 10000, x.length));
    near(g, eqResponse(bands, SR, new Float32Array([f]))[0], 0.15, 'measured vs response at ' + f);
  }
  // shelves
  const sh = new Array(10).fill(0); sh[0] = 10; sh[9] = -10;
  const r2 = eqResponse(sh, SR, new Float32Array([20, 1000, 20000]));
  assert.ok(r2[0] > 8 && Math.abs(r2[1]) < 0.5 && r2[2] < -8, 'shelves ' + Array.from(r2));
  // flat = bit-exact-ish passthrough
  const x = sine(500, 0.1, 0.5);
  const y = runEffect('eq', [x], SR, {})[0];
  for (let i = 0; i < x.length; i++) assert.equal(y[i], x[i]);
  // low sample rate: bands above Nyquist are clamped and stay finite/stable
  const lo = new Array(10).fill(6);
  const z = runEffect('eq', [sine(500, 0.5, 0.2, 8000)], 8000, { bands: lo })[0];
  assert.ok(Number.isFinite(peakOf([z])) && peakOf([z]) < 2);
});

// ---- dynamics ----------------------------------------------------------------
test('compressor', () => {
  const x = sine(1000, 1.5, 0.5); // -6 dBFS
  let y = runEffect('compressor', [x], SR, { thresholdDb: -18, ratio: 4, kneeDb: 0, attackMs: 5, releaseMs: 100, autoMakeup: false, makeupDb: 0 })[0];
  const lvl = db(rms(y, SR, y.length) / rms(x, SR, x.length));
  near(lvl, -9, 0.3, 'steady-state gain reduction (12 dB over / 4 -> 9 dB)');
  y = runEffect('compressor', [x], SR, { thresholdDb: -18, ratio: 4, kneeDb: 0, autoMakeup: false, makeupDb: 6 })[0];
  near(db(rms(y, SR, y.length) / rms(x, SR, x.length)), -3, 0.3, 'manual make-up');
  // auto make-up: full-scale stays at full-scale
  const full = sine(1000, 1.5, 1.0);
  y = runEffect('compressor', [full], SR, { thresholdDb: -18, ratio: 3, kneeDb: 0, autoMakeup: true })[0];
  near(peakOf([y.subarray(SR)]), 1, 0.02, 'auto makeup preserves full scale');
  // below threshold: unchanged
  const quiet = sine(1000, 0.5, 0.02);
  y = runEffect('compressor', [quiet], SR, { thresholdDb: -18, kneeDb: 6, autoMakeup: false })[0];
  near(db(rms(y) / rms(quiet)), 0, 0.01);
  // stereo link: both channels receive the same gain
  const l = sine(1000, 1, 0.8), r = sine(1000, 1, 0.1);
  const o = runEffect('compressor', [l, r], SR, { autoMakeup: false });
  const k = 30000;
  near(o[0][k] / l[k], o[1][k] / r[k], 1e-4, 'linked gain');
  // attack / release shape: a loud burst after silence-ish settles within a few ms of attack
  const burst = new Float32Array(SR);
  burst.set(sine(1000, 0.5, 0.9), SR / 4);
  y = runEffect('compressor', [burst], SR, { thresholdDb: -20, ratio: 10, attackMs: 1, releaseMs: 50, kneeDb: 0, autoMakeup: false })[0];
  assert.ok(peakOf([y.subarray(SR / 4 + 441 * 3, SR / 4 + 441 * 5)]) < 0.2, 'reduced after attack');
});

test('limiter', () => {
  const r = rng(7);
  const x = new Float32Array(SR * 2);
  for (let i = 0; i < x.length; i++) x[i] = 0.3 * Math.sin(i * 0.05) + (r() < 0.0005 ? 3 * (r() - 0.5) : 0) + 0.8 * Math.sin(i * 0.0013) * (i > SR ? 2 : 0.5);
  for (const lookaheadMs of [0, 1, 3, 10]) {
    for (const ceilingDb of [-1, -6, 0]) {
      const y = runEffect('limiter', [x, x.map((v) => -v)], SR, { ceilingDb, lookaheadMs, releaseMs: 30 });
      assert.ok(peakOf(y) <= dbToLin(ceilingDb) + 0.001, `ceiling ${ceilingDb} look ${lookaheadMs}: ${peakOf(y)}`);
    }
  }
  // quiet material untouched
  const q = sine(300, 0.5, 0.2);
  const y = runEffect('limiter', [q], SR, { ceilingDb: -1 })[0];
  for (let i = 0; i < q.length; i += 13) near(y[i], q[i], 1e-6);
  // a single over-ceiling sine burst is smoothly reduced to the ceiling, not hard clipped:
  const b = sine(200, 0.5, 2.0);
  const yb = runEffect('limiter', [b], SR, { ceilingDb: -3, lookaheadMs: 5, releaseMs: 100 })[0];
  near(peakOf([yb]), dbToLin(-3), 0.002, 'reaches ceiling');
  let corr = 0, e1 = 0, e2 = 0;
  for (let i = 2205; i < b.length; i++) { corr += b[i] * yb[i]; e1 += b[i] * b[i]; e2 += yb[i] * yb[i]; }
  assert.ok(corr / Math.sqrt(e1 * e2) > 0.9995, 'waveform shape preserved (no hard clipping)');
  // release: gain recovers after loud part
  const mix = new Float32Array(SR * 2);
  mix.set(sine(200, 0.2, 2.0), 0); mix.set(sine(200, 1.5, 0.1), SR * 0.3);
  const ym = runEffect('limiter', [mix], SR, { ceilingDb: -1, releaseMs: 50 })[0];
  near(rms(ym, SR, SR + 20000) / rms(mix, SR, SR + 20000), 1, 0.01, 'recovered gain');
});

test('noisegate', () => {
  const x = new Float32Array(SR * 3);
  const tone = sine(500, 1, 0.5);
  x.set(tone, SR); // loud 1..2 s
  const nz = noise(3, 0.001, 5); // -60 dBFS floor
  const inp = add(x, nz);
  const y = runEffect('noisegate', [inp], SR, { thresholdDb: -40, reductionDb: 40, attackMs: 2, holdMs: 50, releaseMs: 100 })[0];
  // noise-only region reduced by ~40 dB
  near(db(rms(y, SR * 2.5, SR * 3) / rms(inp, SR * 2.5, SR * 3)), -40, 1.5, 'closed attenuation');
  near(db(rms(y, SR * 0.2, SR * 0.8) / rms(inp, SR * 0.2, SR * 0.8)), -40, 1.5, 'closed at start');
  near(db(rms(y, SR * 1.1, SR * 1.9) / rms(inp, SR * 1.1, SR * 1.9)), 0, 0.2, 'open passes');
  // onset not chopped (look-ahead): first 5 ms of the tone preserved
  near(db(rms(y, SR + 220, SR + 440) / rms(inp, SR + 220, SR + 440)), 0, 3);
  // no clicks: gain changes slowly -> max sample jump on the gated signal comparable to input's
  let maxJ = 0, maxJi = 0;
  for (let i = 1; i < y.length; i++) { maxJ = Math.max(maxJ, Math.abs(y[i] - y[i - 1])); maxJi = Math.max(maxJi, Math.abs(inp[i] - inp[i - 1])); }
  assert.ok(maxJ <= maxJi * 1.05, 'no clicks ' + maxJ + ' vs ' + maxJi);
  // hold keeps gate open through a short dip
  const dip = new Float32Array(SR);
  dip.set(sine(500, 0.3, 0.5), 0); dip.set(sine(500, 0.3, 0.5), Math.round(SR * 0.35));
  const yd = runEffect('noisegate', [dip], SR, { thresholdDb: -30, holdMs: 100, releaseMs: 50, reductionDb: 60 })[0];
  near(db(rms(yd, Math.round(SR * 0.31), Math.round(SR * 0.33)) + 1e-12), -120, 200); // sanity: finite
  near(rms(yd, Math.round(SR * 0.4), Math.round(SR * 0.6)) / rms(dip, Math.round(SR * 0.4), Math.round(SR * 0.6)), 1, 0.02, 'reopens');
});

// ---- noise reduction ---------------------------------------------------------
test('noisereduction', () => {
  const sigma = 0.02;
  const profile = getNoiseProfile([noise(1.5, sigma, 11)], SR);
  assert.equal(profile.fftSize, 2048); assert.equal(profile.mean.length, 1025); assert.equal(profile.std.length, 1025);
  assert.equal(profile.sr, SR);
  // white noise only
  const nz = noise(4, sigma, 12);
  const y = runEffect('noisereduction', [nz], SR, { profile, reductionDb: 12, sensitivity: 6 })[0];
  const red = db(rms(nz, 8192, nz.length - 8192) / rms(y, 8192, y.length - 8192));
  assert.ok(red >= 8 && red < 16, 'noise reduction dB ' + red);
  const y24 = runEffect('noisereduction', [nz], SR, { profile, reductionDb: 24, sensitivity: 6 })[0];
  const red24 = db(rms(nz, 8192, nz.length - 8192) / rms(y24, 8192, y24.length - 8192));
  assert.ok(red24 > red + 6 && red24 < 28, 'more reduction asked: ' + red24);
  // tone + noise: tone retained within 2 dB, noise reduced
  const tone = sine(440, 4, 0.3);
  const mix = add(tone, noise(4, sigma, 13));
  const ym = runEffect('noisereduction', [mix], SR, { profile, reductionDb: 12, sensitivity: 6 })[0];
  const ta = toneAmp(mix, 440, SR, 8192, mix.length - 8192), tb = toneAmp(ym, 440, SR, 8192, ym.length - 8192);
  near(db(tb / ta), 0, 1, 'tone retained');
  // residual (everything not the tone) reduced
  const resIn = new Float32Array(mix.length), resOut = new Float32Array(mix.length);
  for (let i = 0; i < mix.length; i++) { resIn[i] = mix[i] - tone[i]; resOut[i] = ym[i] - tone[i]; }
  assert.ok(db(rms(resIn, 8192, resIn.length - 8192) / rms(resOut, 8192, resOut.length - 8192)) > 8, 'residual noise reduced around tone');
  // speech-like: tone with amplitude modulation + harmonics keeps its level
  const sp = new Float32Array(SR * 3);
  for (let i = 0; i < sp.length; i++) {
    const env = 0.5 + 0.5 * Math.sin(2 * Math.PI * 3 * i / SR);
    sp[i] = env * 0.25 * (Math.sin(2 * Math.PI * 200 * i / SR) + 0.5 * Math.sin(2 * Math.PI * 400 * i / SR) + 0.3 * Math.sin(2 * Math.PI * 1200 * i / SR));
  }
  const sin_ = add(sp, noise(3, sigma, 14));
  const so = runEffect('noisereduction', [sin_], SR, { profile })[0];
  near(db(rms(so, 8192, so.length - 8192) / rms(sp, 8192, sp.length - 8192)), 0, 1.5, 'speech-like level preserved');
  // stereo & different sample rate profile
  const o2 = runEffect('noisereduction', [nz, noise(4, sigma, 15)], SR, { profile });
  near(db(rms(nz, 8192, nz.length - 8192) / rms(o2[0], 8192, o2[0].length - 8192)), red, 1.5, 'stereo channel = mono result');
  const sr2 = 22050;
  const prof2 = getNoiseProfile([noise(1.5, sigma, 21, sr2)], sr2);
  const n3 = noise(3, sigma, 22, SR);
  const o3 = runEffect('noisereduction', [n3], SR, { profile: prof2 })[0]; // profile resampled
  assert.ok(db(rms(n3, 8192, n3.length - 8192) / rms(o3, 8192, o3.length - 8192)) > 6, 'resampled profile works');
  // errors
  assert.throws(() => runEffect('noisereduction', [nz], SR, {}), /Noise profile required/);
  // length preserved, short input ok
  assert.equal(runEffect('noisereduction', [nz.subarray(0, 700)], SR, { profile })[0].length, 700);
  // perfect reconstruction when nothing is removed
  const flat = runEffect('noisereduction', [mix], SR, { profile, reductionDb: 0 })[0];
  for (let i = 5000; i < 6000; i++) near(flat[i], mix[i], 1e-4, 'transparent at 0 dB');
});

// ---- reverb / echo -----------------------------------------------------------
test('reverb', () => {
  const imp = new Float32Array(SR); imp[0] = 1;
  const stereoImp = [imp, new Float32Array(imp)];
  let y = runEffect('reverb', stereoImp, SR, { roomSize: 60, dryDb: 0, wetDb: -6, tail: true });
  assert.ok(y[0].length > SR + SR && y[0].length <= SR + 5 * SR, 'tail added: ' + y[0].length);
  assert.equal(y[0][0] !== 0, true);
  const z = runEffect('reverb', stereoImp, SR, { tail: false });
  assert.equal(z[0].length, SR);
  // energy decays: late energy << early energy, and ends near silence
  const e = (a, b) => rms(y[0], a, b);
  assert.ok(e(2000, 12000) > e(SR, SR + 10000) * 3 && e(SR, SR + 10000) > 0, 'decaying');
  assert.ok(e(y[0].length - 4000, y[0].length) < 0.001 * e(1000, 10000), 'tail ends quietly');
  // larger room = longer tail
  const small = runEffect('reverb', stereoImp, SR, { roomSize: 10 })[0].length;
  const big = runEffect('reverb', stereoImp, SR, { roomSize: 100 })[0].length;
  assert.ok(big > small + SR);
  // wet gain staging: white noise through wet only has comparable level at 0 dB
  const nz = noise(3, 0.1, 31);
  const wet = runEffect('reverb', [nz], SR, { dryDb: -40, wetDb: 0, roomSize: 50, tail: false })[0];
  const lvl = db(rms(wet, SR, 3 * SR) / rms(nz, SR, 3 * SR));
  assert.ok(Math.abs(lvl) < 1.5, 'wet level vs input ' + lvl);
  // dry only passes through unchanged
  const d = runEffect('reverb', [nz], SR, { dryDb: 0, wetDb: -40, tail: false })[0];
  for (let i = 0; i < 2000; i += 7) near(d[i], nz[i], 1e-6);
  // width 0 -> identical channels when dry off
  const w0 = runEffect('reverb', [nz, nz.map((v) => v * 0.5)], SR, { dryDb: -40, stereoWidth: 0, tail: false });
  for (let i = 5000; i < 5100; i++) near(w0[0][i], w0[1][i], 1e-6);
  const w1 = runEffect('reverb', [nz, new Float32Array(nz)], SR, { dryDb: -40, stereoWidth: 100, tail: false });
  let diff = 0; for (let i = 5000; i < 20000; i++) diff += Math.abs(w1[0][i] - w1[1][i]);
  assert.ok(diff > 1, 'stereo decorrelated');
  // pre-delay
  const pd = runEffect('reverb', [imp], SR, { dryDb: -40, preDelayMs: 100, tail: false })[0];
  let first = 0; while (first < pd.length && Math.abs(pd[first]) < 1e-9) first++;
  assert.ok(first >= 4400, 'pre-delay respected ' + first);
});

test('echo', () => {
  const imp = new Float32Array(SR); imp[10] = 1;
  const D = Math.round(0.1 * SR);
  let y = runEffect('echo', [imp], SR, { delayMs: 100, decay: 50, tail: true })[0];
  near(y[10], 1, 1e-6); near(y[10 + D], 0.5, 1e-6); near(y[10 + 2 * D], 0.25, 1e-6); near(y[10 + 3 * D], 0.125, 1e-6);
  assert.equal(y[11], 0);
  assert.ok(y.length > SR && y.length <= SR + 8 * SR);
  assert.ok(Math.abs(y[y.length - 1]) < 1e-3 && peakOf([y.subarray(y.length - D)]) < 0.0011, 'tail decays below -60 dB');
  assert.ok(y.length < SR + 12 * D, 'tail not excessively long: ' + y.length);
  y = runEffect('echo', [imp], SR, { delayMs: 100, decay: 50, tail: false })[0];
  assert.equal(y.length, SR);
  // cap
  y = runEffect('echo', [imp], SR, { delayMs: 2000, decay: 95 })[0];
  assert.ok(y.length <= SR + 8 * SR);
  // ping-pong: dry in both, echoes alternate R, L, R
  const L = new Float32Array(SR); L[0] = 1;
  const pp = runEffect('echo', [L, new Float32Array(SR)], SR, { delayMs: 100, decay: 50, pingPong: true });
  near(pp[0][0], 1, 1e-6); near(pp[1][0], 0, 1e-6);
  assert.equal(pp[0][D], 0); near(pp[1][D], 0.25, 1e-6);
  near(pp[0][2 * D], 0.125, 1e-6); assert.equal(pp[1][2 * D], 0);
  near(pp[1][3 * D], 0.0625, 1e-6);
  // plain stereo echo is per channel
  const st = runEffect('echo', [L, new Float32Array(SR)], SR, { delayMs: 100, decay: 50 });
  near(st[0][D], 0.5, 1e-6); near(st[1][D], 0, 1e-9);
  // zero decay adds nothing
  const z = runEffect('echo', [imp], SR, { decay: 0 })[0];
  assert.equal(z.length, SR); near(peakOf([z]), 1, 1e-6);
});

// ---- time / pitch ------------------------------------------------------------
test('pitchshift', () => {
  const f0 = 440;
  for (const st of [3, -5, 12, -12, 0.5, 7.3]) {
    const x = sine(f0, 3, 0.5);
    const y = runEffect('pitchshift', [x], SR, { semitones: st })[0];
    assert.equal(y.length, x.length);
    const want = f0 * Math.pow(2, st / 12);
    const got = peakFreq(y, SR, SR / 2).freq;
    assert.ok(Math.abs(cents(got, want)) < 3, `pitch ${st}: want ${want} got ${got} (${cents(got, want)} cents)`);
    near(db(rms(y, SR / 2, y.length - SR / 2) / rms(x, SR / 2, x.length - SR / 2)), 0, 0.7, 'level ' + st);
  }
  // stereo: same alignment -> inter-channel level ratio preserved
  const l = add(sine(220, 2, 0.5), sine(1760, 2, 0.1)), r = l.map((v) => v * 0.5);
  const o = runEffect('pitchshift', [l, r], SR, { semitones: 4 });
  for (let i = 20000; i < 20200; i++) near(o[1][i], o[0][i] * 0.5, 1e-5, 'image preserved');
  // harmonic signal stays clean: dominant partials at shifted frequencies
  const h = new Float32Array(SR * 2);
  for (let k = 1; k <= 5; k++) for (let i = 0; i < h.length; i++) h[i] += (0.3 / k) * Math.sin(2 * Math.PI * 200 * k * i / SR);
  const hy = runEffect('pitchshift', [h], SR, { semitones: -3 })[0];
  const r1 = Math.pow(2, -3 / 12);
  assert.ok(Math.abs(cents(peakFreq(hy, SR, SR / 2).freq, 200 * r1)) < 5);
  // tiny input does not crash
  assert.equal(runEffect('pitchshift', [new Float32Array(50).fill(0.1)], SR, { semitones: 5 })[0].length, 50);
});

test('tempo and changespeed', () => {
  const x = add(sine(440, 4, 0.4), sine(880, 4, 0.2));
  for (const pct of [20, -30, 100, -50, 5]) {
    const y = runEffect('tempo', [x], SR, { percent: pct })[0];
    near(y.length / x.length, 1 / (1 + pct / 100), 0.0005, 'tempo length ' + pct);
    const f = peakFreq(y, SR, Math.floor(y.length / 4), 32768).freq;
    assert.ok(Math.abs(cents(f, 440)) < 3, `pitch kept at tempo ${pct}: ${f}`);
    near(db(rms(y, SR / 2, y.length - SR / 2) / rms(x, SR / 2, x.length - SR / 2)), 0, 0.7, 'level ' + pct);
  }
  // stereo lengths equal, image preserved
  const l = sine(300, 2, 0.4), r = l.map((v) => -v);
  const o = runEffect('tempo', [l, r], SR, { percent: 30 });
  assert.equal(o[0].length, o[1].length);
  for (let i = 10000; i < 10100; i++) near(o[1][i], -o[0][i], 1e-6);
  // speech-like transient material: no level blow-ups
  const t = noise(2, 0.05, 41);
  for (let i = 0; i < t.length; i += 11025) for (let j = 0; j < 200; j++) t[i + j] += 0.5 * Math.sin(j / 3);
  const ty = runEffect('tempo', [t], SR, { percent: 50 })[0];
  assert.ok(peakOf([ty]) < 1.2 * peakOf([t]) + 0.1);

  for (const pct of [25, -40, 100, -50]) {
    const ratio = 1 + pct / 100;
    const y = runEffect('changespeed', [x], SR, { percent: pct })[0];
    near(y.length, Math.round(x.length / ratio), 1);
    const f = peakFreq(y, SR, Math.floor(y.length / 4), 32768).freq;
    near(cents(f, 440 * ratio), 0, 2, 'speed freq ' + pct);
    near(db(rms(y, 5000, y.length - 5000) / rms(x, 5000, x.length - 5000)), 0, 0.3, 'speed level');
  }
  // anti-aliasing when speeding up: 15 kHz tone at 2x would alias to 29k -> must vanish
  const hf = sine(15000, 0.5, 0.5);
  const hy = runEffect('changespeed', [hf], SR, { percent: 100 })[0];
  assert.ok(rms(hy, 2000, hy.length - 2000) < 0.01, 'aliasing suppressed');
});

// ---- trivial effects ---------------------------------------------------------
test('reverse, invert, dcremove, fades', () => {
  const x = add(sine(300, 0.3, 0.5), noise(0.3, 0.1, 51));
  const r = runEffect('reverse', [x], SR, {})[0];
  assert.equal(r.length, x.length);
  assert.equal(r[0], x[x.length - 1]); assert.equal(r[5], x[x.length - 6]);
  assert.deepEqual(runEffect('reverse', [r], SR, {})[0], x);
  const inv = runEffect('invert', [x], SR, {})[0];
  for (let i = 0; i < x.length; i++) assert.equal(inv[i], -x[i]);
  const dcx = x.map((v) => v + 0.2);
  const dc = runEffect('dcremove', [dcx], SR, {})[0];
  near(dc.reduce((a, b) => a + b, 0) / dc.length, 0, 1e-5);
  near(rms(dc), rms(x), 0.01);
  const ones = new Float32Array(1000).fill(1);
  for (const shape of ['linear', 'exponential', 'logarithmic', 'scurve']) {
    const fi = runEffect('fadein', [ones], SR, { shape })[0];
    const fo = runEffect('fadeout', [ones], SR, { shape })[0];
    near(fi[0], 0, 1e-6, shape); near(fi[999], 1, 1e-6, shape); near(fo[0], 1, 1e-6, shape); near(fo[999], 0, 1e-6, shape);
    for (let i = 1; i < 1000; i++) { assert.ok(fi[i] >= fi[i - 1] - 1e-7, shape + ' monotonic in'); assert.ok(fo[i] <= fo[i - 1] + 1e-7, shape + ' monotonic out'); }
  }
  const lin = runEffect('fadein', [ones], SR, {})[0];
  near(lin[500], 500 / 999, 1e-6);
  const ex = runEffect('fadein', [ones], SR, { shape: 'exponential' })[0];
  const lg = runEffect('fadein', [ones], SR, { shape: 'logarithmic' })[0];
  assert.ok(ex[500] < lin[500] && lg[500] > lin[500]);
  const sc = runEffect('fadein', [ones], SR, { shape: 'scurve' })[0];
  near(sc[500], 0.5, 0.01);
  assert.equal(runEffect('fadein', [new Float32Array(1).fill(1)], SR, {})[0][0], 1);
});

// ---- performance (informational, loose bound) ------------------------------
test('performance', () => {
  const dur = 30;
  const l = add(sine(220, dur, 0.4), noise(dur, 0.02, 61)), r = add(sine(330, dur, 0.4), noise(dur, 0.02, 62));
  const prof = getNoiseProfile([noise(1, 0.02, 63)], SR);
  const lines = [];
  for (const id of EFFECT_ORDER) {
    const t0 = performance.now();
    runEffect(id, [l, r], SR, id === 'noisereduction' ? { profile: prof } : {});
    const ms = performance.now() - t0;
    lines.push(`${id} ${(dur * 1000 / ms).toFixed(0)}x`);
    assert.ok(ms < dur * 1000 / 4, `${id} too slow: ${ms.toFixed(0)} ms for ${dur}s stereo`);
  }
  console.log('  realtime factors (30 s stereo): ' + lines.join(', '));
});

for (const [name, fn] of pending) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n     ') : e));
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
