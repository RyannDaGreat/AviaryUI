// Tests for src/dsp/extra.js (wt, drum, pluck, scope, spectrum) + wavetables.js. Run: node test/extra-test.mjs
import { EXTRA } from '../src/dsp/extra.js';
import { MODULES, defaultParams } from '../src/lib/defs.js';
import { buildBank, getFrame, NFRAMES, TABLE_SIZE } from '../src/dsp/wavetables.js';
import { stats, spectrum, writeWav } from './offline.mjs';

const SR = 48000, BS = 128;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('  FAIL: ' + msg); } else console.log('  ok:   ' + msg); };
const mk = (type, params = {}, sr = SR) => {
  const m = new EXTRA[type]({ sr }, type + '1', MODULES[type], { ...defaultParams(type), ...params });
  m.type = type;
  m.ins = MODULES[type].inputs.map(() => new Float32Array(BS));
  m.outs = MODULES[type].outputs.map(() => new Float32Array(BS));
  return m;
};
// render n samples; fns = {inputIndex: (sampleIndex)=>value}
function run(m, n, fns = {}) {
  n = Math.ceil(n / BS) * BS;
  const outs = m.outs.map(() => new Float32Array(n));
  for (let o = 0; o < n; o += BS) {
    for (const k in fns) { const b = m.ins[k]; for (let i = 0; i < BS; i++) b[i] = fns[k](o + i); }
    m.process(m.ins, m.outs, BS);
    for (let j = 0; j < outs.length; j++) outs[j].set(m.outs[j], o);
  }
  return outs;
}
const pulse = (at, len = 128) => (n) => (n >= at && n < at + len ? 1 : 0);
const hzOf = (v) => 261.6255653 * Math.pow(2, v);
function peakHz(x, start, N = 8192) { // parabolic-interpolated spectral peak
  const s = spectrum(x, start, N); let k = 2; for (let i = 2; i < N / 2; i++) if (s[i] > s[k]) k = i;
  const a = s[k - 1], b = s[k], c = s[k + 1];
  return ((k + (0.5 * (a - c)) / (a - 2 * b + c)) * SR) / N;
}
function bandEnergy(x, start, N, f0, f1) {
  const s = spectrum(x, start, N); let e = 0;
  for (let i = Math.floor((f0 * N) / SR); i <= Math.min(N / 2 - 1, Math.ceil((f1 * N) / SR)); i++) e += Math.pow(10, s[i] / 10);
  return e;
}
const db = (x) => 10 * Math.log10(x + 1e-30);
function decayTime(x, thrDb, from = 0) { // time (s) after which the envelope (5 ms RMS windows) is below peak-thrDb
  const w = 240, e = []; for (let i = from; i + w < x.length; i += w) { let s = 0; for (let j = 0; j < w; j++) s += x[i + j] * x[i + j]; e.push(Math.sqrt(s / w)); }
  const pk = Math.max(...e); let last = 0; e.forEach((v, i) => { if (v > pk * Math.pow(10, -thrDb / 20)) last = i; });
  return ((last + 1) * w) / SR;
}

// ------------------------------------------------------------------ wavetables
console.log('== wavetables');
{
  const t0 = performance.now();
  let nan = 0, maxv = 0;
  for (let b = 0; b < 8; b++) { const T = buildBank(b); for (const a of T) for (const v of a) { if (v !== v) nan++; if (Math.abs(v) > maxv) maxv = Math.abs(v); } }
  const ms = performance.now() - t0;
  ok(nan === 0, 'no NaN'); ok(maxv < 1.2, 'bounded (max ' + maxv.toFixed(3) + ')');
  ok(ms < 150, 'build all 8 banks: ' + ms.toFixed(1) + ' ms');
  ok(buildBank(3) === buildBank(3), 'cached');
  const f = getFrame(0, 0.3, null, 256); ok(f.length === 256 && Math.abs(Math.max(...f.map(Math.abs)) - 1) < 1e-4, 'getFrame len/peak');
  // frames within a bank differ and each has peak 0.9
  for (let b = 0; b < 8; b++) {
    const T = buildBank(b)[0]; let minpk = 9, maxpk = 0, dist = 1e9;
    for (let fr = 0; fr < NFRAMES; fr++) { let pk = 0; for (let i = 0; i < TABLE_SIZE; i++) pk = Math.max(pk, Math.abs(T[fr * TABLE_SIZE + i])); minpk = Math.min(minpk, pk); maxpk = Math.max(maxpk, pk);
      if (fr) { let d = 0; for (let i = 0; i < TABLE_SIZE; i++) d += Math.pow(T[fr * TABLE_SIZE + i] - T[(fr - 1) * TABLE_SIZE + i], 2); dist = Math.min(dist, Math.sqrt(d / TABLE_SIZE)); } }
    ok(Math.abs(minpk - 0.9) < 0.01 && Math.abs(maxpk - 0.9) < 0.01 && dist > 0.01, `bank ${b} peaks ${minpk.toFixed(3)}..${maxpk.toFixed(3)}, min frame-to-frame rms diff ${dist.toFixed(3)}`);
  }
}

// ------------------------------------------------------------------ wt module
console.log('== wt');
{
  for (const [bank, pos, v] of [[0, 0.5, -1], [4, 0.4, 0], [4, 0.45, 0.5], [7, 0.9, 1], [2, 0.5, 0.25], [5, 1, 1.5], [6, 0.7, 2]]) {
    const m = mk('wt', { bank, pos }); const hz = hzOf(v);
    const [y] = run(m, 48000, { 0: () => v });
    const st = stats(y);
    const pk = peakHz(y, 4096, 16384);
    // energy not at harmonics of hz (within +-1.5% tolerance of each harmonic) vs total => aliasing / inharmonic energy
    const N = 16384, s = spectrum(y, 8192, N); let tot = 0, bad = 0;
    for (let i = 1; i < N / 2; i++) { const f = (i * SR) / N, e = Math.pow(10, s[i] / 10); tot += e; const h = Math.round(f / hz); const dd = Math.abs(f - h * hz); if (h < 1 || dd > Math.max(0.01 * hz, 10 * SR / N)) bad += e; }
    const alias = 10 * Math.log10(bad / tot + 1e-30);
    ok(st.nan === 0 && st.peak < 1.2 && st.rms > 0.05, `bank ${bank} pos ${pos} pitch ${v}V (${hz.toFixed(0)} Hz): peak ${st.peak.toFixed(2)} rms ${st.rms.toFixed(2)} inharmonic energy ${alias.toFixed(0)} dB`);
    if (hz < 2000) ok(alias < -45, '   low aliasing');
  }
  // pitch accuracy of oct/semi/fine
  { const m = mk('wt', { bank: 4, pos: 0, oct: 1, semi: 3, fine: 25 }); const [y] = run(m, 32768, {}); const f = peakHz(y, 8192); const want = 261.6256 * 2 * Math.pow(2, 3 / 12 + 25 / 1200);
    ok(Math.abs(1200 * Math.log2(f / want)) < 1.5, `wt pitch offsets ${f.toFixed(2)} vs ${want.toFixed(2)}`); }
  // pos CV and fm
  { const m = mk('wt', { bank: 4, pos: 0, posmod: 1 }); m.conn[1] = true; const [y] = run(m, 24000, { 1: (n) => n / 24000, 0: () => 0 });
    ok(stats(y).nan === 0, 'pos CV sweep OK'); ok(m.getState().pos > 0.95, 'getState pos ' + m.getState().pos.toFixed(2)); }
  { const m = mk('wt', { bank: 0, pos: 0.2, fm: 0.5 }); m.conn[2] = true; const [y] = run(m, 24000, { 2: (n) => Math.sin(n * 0.05) });
    ok(stats(y).nan === 0 && stats(y).peak < 1.2, 'FM OK'); }
  // click check on large pos jump: max sample delta
  { const m = mk('wt', { bank: 4, pos: 0 }); const o1 = run(m, 4800)[0]; m.setParam('pos', 1); const o2 = run(m, 4800)[0];
    let md = 0; for (let i = 1; i < o2.length; i++) md = Math.max(md, Math.abs(o2[i] - o2[i - 1])); let ms = 0; for (let i = 4000; i < o2.length; i++) ms = Math.max(ms, Math.abs(o2[i] - o2[i - 1])); ok(md < ms * 1.3, 'smooth pos change, max step ' + md.toFixed(3) + ' vs static ' + ms.toFixed(3)); }
}

// ------------------------------------------------------------------ drums
console.log('== drum');
const TYPES = ['Kick', 'Snare', 'C-Hat', 'O-Hat', 'Clap', 'Tom', 'Rim'];
const drumOut = [];
{
  for (let t = 0; t < 7; t++) {
    const m = mk('drum', { type: t });
    const [y] = run(m, 48000, { 0: pulse(1000) });
    const st = stats(y); const seg = y.slice(1000, 1000 + 12000);
    drumOut.push(y);
    const pkI = y.reduce((b, v, i) => (Math.abs(v) > Math.abs(y[b]) ? i : b), 0);
    const e = (f0, f1) => bandEnergy(y, 1000 - 4096, 8192, f0, f1);
    const lo = e(20, 150), mid = e(150, 2000), hi = e(5000, 20000);
    console.log(`  ${TYPES[t].padEnd(6)} peak ${st.peak.toFixed(2)} rms ${st.rms.toFixed(3)} peak@${((pkI - 1000) / 48).toFixed(1)}ms  -40dB@${(decayTime(y, 40, 1000) * 1000).toFixed(0)}ms  -20dB@${(decayTime(y, 20, 1000) * 1000).toFixed(0)}ms  bands(<150/150-2k/>5k) ${db(lo).toFixed(0)}/${db(mid).toFixed(0)}/${db(hi).toFixed(0)} dB`);
    ok(st.nan === 0 && st.peak > 0.5 && st.peak < 1.05, `${TYPES[t]} peak in range`);
    ok(Math.abs(y[999]) < 1e-9, '   silent before trigger');
  }
  // spectral expectations
  { const y = drumOut[0]; const f = peakHz(y.slice(1000 + 2400), 0, 4096); console.log('  kick body freq after sweep ~' + f.toFixed(1)); ok(f > 40 && f < 75, 'kick fundamental ~50 Hz'); }
  { const y = drumOut[2]; const lo = bandEnergy(y, 1000 - 2048, 4096, 20, 3000), hi = bandEnergy(y, 1000 - 2048, 4096, 5000, 20000); ok(hi > lo * 30, 'c-hat mostly >5 kHz'); }
  { const y = drumOut[3]; const lo = bandEnergy(y, 1000 - 2048, 4096, 20, 3000), hi = bandEnergy(y, 1000 - 2048, 4096, 5000, 20000); ok(hi > lo * 30, 'o-hat mostly >5 kHz'); }
  { const a = decayTime(drumOut[2], 40, 1000), b = decayTime(drumOut[3], 40, 1000); ok(b > a * 3, `open hat much longer than closed (${(a * 1000).toFixed(0)} vs ${(b * 1000).toFixed(0)} ms)`); }
  { const y = drumOut[4]; const mid = bandEnergy(y, 1000 - 2048, 4096, 500, 3000), lo = bandEnergy(y, 1000 - 2048, 4096, 20, 250); ok(mid > lo * 10, 'clap centred in mids'); 
    // 3-4 re-triggers: count local env maxima in first 40 ms
    const w = 48, e = []; for (let i = 1000; i < 1000 + 2400; i += w) { let s = 0; for (let j = 0; j < w; j++) s += y[i + j] ** 2; e.push(Math.sqrt(s / w)); }
    let peaks = 0; for (let i = 1; i < e.length - 1; i++) if (e[i] > e[i - 1] && e[i] >= e[i + 1] && e[i] > 0.1 * Math.max(...e)) peaks++; ok(peaks >= 3, 'clap has ' + peaks + ' bursts in first 50 ms'); }
  { const f = peakHz(drumOut[5].slice(1000 + 4800), 0, 4096); ok(f > 80 && f < 150, 'tom pitch ~' + f.toFixed(0)); }
  { const y = drumOut[6]; ok(decayTime(y, 40, 1000) < 0.06, 'rim very short ' + (decayTime(y, 40, 1000) * 1000).toFixed(0) + ' ms'); }
  // params extremes: no NaN, bounded
  for (let t = 0; t < 7; t++) for (const pr of [{ decay: 0, tone: 0, punch: 0, drive: 0, tune: -12 }, { decay: 1, tone: 1, punch: 1, drive: 1, tune: 12, level: 1 }]) {
    const m = mk('drum', { type: t, ...pr }); const [y] = run(m, 24000, { 0: pulse(500) }); const st = stats(y);
    if (!(st.nan === 0 && st.peak < 1.6)) ok(false, `${TYPES[t]} extreme params ${JSON.stringify(pr)} peak ${st.peak}`);
  }
  ok(true, 'extreme params checked');
  // retrigger click test: kick retriggered quickly, find max sample-to-sample step vs. no retrigger
  for (let t = 0; t < 7; t++) {
    const m = mk('drum', { type: t }); const [y] = run(m, 12000, { 0: (n) => (n % 1500 < 100 ? 1 : 0) });
    const m2 = mk('drum', { type: t }); const [y2] = run(m2, 12000, { 0: pulse(0) });
    let md = 0; for (let i = 1; i < y.length; i++) md = Math.max(md, Math.abs(y[i] - y[i - 1]));
    let md2 = 0; for (let i = 1; i < y2.length; i++) md2 = Math.max(md2, Math.abs(y2[i] - y2[i - 1]));
    // discontinuity at retrigger instants
    let jump = 0; for (let k = 1; k < 8; k++) jump = Math.max(jump, Math.abs(y[k * 1500] - y[k * 1500 - 1]));
    console.log(`  ${TYPES[t].padEnd(6)} retrigger: max step at retrig ${jump.toFixed(3)} (max step in single hit ${md2.toFixed(3)})`);
    ok(jump < Math.max(0.35, md2 * 1.1), '   no jump at retrigger');
  }
  // accent
  { const m = mk('drum', { type: 0 }); m.conn[1] = true; const [a] = run(m, 6000, { 0: pulse(100), 1: () => 0 });
    const m2 = mk('drum', { type: 0 }); m2.conn[1] = true; const [b] = run(m2, 6000, { 0: pulse(100), 1: () => 1 });
    const r = stats(a).peak / stats(b).peak; ok(Math.abs(r - 0.55) < 0.12, 'accent: low/high peak ratio ' + r.toFixed(2)); }
  // write a demo pattern
  const N = 48000 * 8, L = new Float32Array(N), R = new Float32Array(N);
  const pat = { 0: [0, 4, 6, 8, 12], 1: [4, 12], 2: [0, 2, 4, 6, 8, 10, 12, 14], 3: [7, 15], 4: [12], 5: [13, 14], 6: [10] };
  const mixes = [];
  for (let t = 0; t < 7; t++) { const m = mk('drum', { type: t }); const [y] = run(m, N, { 0: (n) => { const s = n / 6000; const bar = Math.floor(s) % 16, ph = n % 6000; return Math.floor(s) < 32 && pat[t].includes(bar) && ph < 200 ? 1 : 0; } }); mixes.push(y); }
  for (let i = 0; i < N; i++) { let s = 0; for (const y of mixes) s += y[i] * 0.6; L[i] = R[i] = Math.tanh(s); }
  const seq = new Float32Array(48000 * 7 * 1.0); // one-shots in sequence
  drumOut.forEach((y, t) => seq.set(y.slice(900, 900 + 48000), t * 48000));
  writeWav('/tmp/drums.wav', seq, seq);
  writeWav('/tmp/drum_pattern.wav', L, R);
  console.log('  wrote /tmp/drums.wav (one shots) and /tmp/drum_pattern.wav');
}

// ------------------------------------------------------------------ pluck
console.log('== pluck');
{
  const notes = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
  for (const v of notes) {
    for (const damp of [0.1, 0.4, 0.8]) {
      const m = mk('pluck', { damp, decay: 0.7 }); m.conn[0] = true; m.conn[1] = true;
      const [y] = run(m, 48000, { 0: () => v, 1: pulse(100) });
      const hz = hzOf(v), P = Math.round(SR / hz);
      // autocorrelation with parabolic refinement
      const s0 = 6000, W = 8192; let best = 0, bl = 0;
      const ac = (lag) => { let s = 0; for (let i = 0; i < W; i++) s += y[s0 + i] * y[s0 + i + lag]; return s; };
      for (let lag = Math.floor(P * 0.8); lag <= Math.ceil(P * 1.2); lag++) { const a = ac(lag); if (a > best) { best = a; bl = lag; } }
      const a = ac(bl - 1), b = ac(bl), c = ac(bl + 1); const lag = bl + (0.5 * (a - c)) / (a - 2 * b + c);
      const cents = 1200 * Math.log2(SR / lag / hz);
      const st = stats(y);
      if (damp === 0.4 || Math.abs(cents) > 3) ok(Math.abs(cents) < 3 && st.nan === 0, `pitch ${v}V ${hz.toFixed(1)} Hz damp ${damp}: ${cents.toFixed(2)} cents, peak ${st.peak.toFixed(2)} rms ${st.rms.toFixed(3)}`);
    }
  }
  // decay times
  for (const dc of [0, 0.3, 0.6, 1]) {
    const m = mk('pluck', { damp: 0, decay: dc, bright: 0.5 }); m.conn[0] = true; m.conn[1] = true;
    const [y] = run(m, 48000 * 16, { 0: () => 0, 1: pulse(100) });
    console.log(`  decay ${dc}: -40dB after ${decayTime(y, 40, 0).toFixed(2)} s (expected RT60 ${(0.2 * Math.pow(60, dc)).toFixed(2)} s => -40dB at ${(0.2 * Math.pow(60, dc) * 40 / 60).toFixed(2)} s)`);
  }
  // brightness
  { const cen = (br, damp) => { const m = mk('pluck', { bright: br, damp }); m.conn[0] = true; m.conn[1] = true; const [y] = run(m, 24000, { 0: () => 0, 1: pulse(100) }); const lo = bandEnergy(y, 500, 8192, 100, 1000), hi = bandEnergy(y, 500, 8192, 3000, 12000); return db(hi / lo); };
    const b0 = cen(0, 0.4), b1 = cen(1, 0.4), d0 = cen(0.6, 0), d1 = cen(0.6, 1); ok(b1 > b0 + 6 && d0 > d1 + 6, `bright ${b0.toFixed(0)}->${b1.toFixed(0)} dB, damp ${d0.toFixed(0)}->${d1.toFixed(0)} dB (hi/lo)`); }
  // retrigger click + pitch change at retrigger
  { const m = mk('pluck'); m.conn[0] = true; m.conn[1] = true; const [y] = run(m, 48000, { 0: (n) => (n < 12000 ? 0 : n < 24000 ? 0.5 : -0.3), 1: (n) => (n % 12000 < 100 ? 1 : 0) });
    let md = 0; for (let i = 1; i < y.length; i++) md = Math.max(md, Math.abs(y[i] - y[i - 1])); const st = stats(y);
    const mr = mk('pluck'); mr.conn[0] = true; mr.conn[1] = true; const [y1] = run(mr, 12000, { 0: () => 0, 1: pulse(100) }); let md1 = 0; for (let i = 1; i < y1.length; i++) md1 = Math.max(md1, Math.abs(y1[i] - y1[i - 1]));
    ok(st.nan === 0 && md < md1 * 1.3, `retrigger (single pluck max step ${md1.toFixed(3)}) max step ${md.toFixed(3)} peak ${st.peak.toFixed(2)}`); }
  // vibrato tracking
  { const m = mk('pluck', { decay: 0.9, damp: 0.1 }); m.conn[0] = true; m.conn[1] = true; const [y] = run(m, 48000, { 0: (n) => 0.02 * Math.sin(n / 3000), 1: pulse(100) });
    const st = stats(y); let md = 0; for (let i = 1; i < y.length; i++) md = Math.max(md, Math.abs(y[i] - y[i - 1])); ok(st.nan === 0 && st.peak < 1.3, `vibrato tracking stable peak ${st.peak.toFixed(2)} max step ${md.toFixed(3)}`); }
  // extremes
  for (const pr of [{ decay: 1, damp: 0, bright: 1 }, { decay: 0, damp: 1, bright: 0 }, { oct: -3 }, { oct: 3 }]) {
    const m = mk('pluck', { ...pr, level: 1 }); m.conn[0] = true; m.conn[1] = true; const [y] = run(m, 48000, { 0: () => 1, 1: pulse(100) }); const st = stats(y);
    ok(st.nan === 0 && st.peak < 1.5, `pluck extreme ${JSON.stringify(pr)} peak ${st.peak.toFixed(2)}`); }
  // render a demo
  { const m = mk('pluck', { decay: 0.6, damp: 0.4, bright: 0.6 }); m.conn[0] = true; m.conn[1] = true; const seq = [0, 4, 7, 12, 7, 4, 0, -5].map((s) => s / 12);
    const [y] = run(m, 48000 * 4, { 0: (n) => seq[Math.floor(n / 12000) % 8], 1: (n) => (n % 12000 < 100 ? 1 : 0) }); writeWav('/tmp/pluck.wav', y, y); }
}

// ------------------------------------------------------------------ scope
console.log('== scope');
{
  const m = mk('scope', { time: 9 }); m.conn[0] = true; m.conn[1] = true; m.conn[2] = true;
  run(m, 48000 * 3, { 0: (n) => Math.sin(n * 0.01), 1: (n) => (n % 1000) / 1000, 2: (n) => (n % 5000 === 0 ? 1 : 0) });
  const s = m.getState();
  ok(s.a.length === 4096 && s.b.length === 4096 && s.slowA.length === 4096 && s.slowB.length === 4096, 'shapes');
  const n = 48000 * 3;
  ok(Math.abs(s.a[4095] - Math.sin((n - 1) * 0.01)) < 1e-5 && Math.abs(s.a[0] - Math.sin((n - 4096) * 0.01)) < 1e-5, 'raw chronological');
  const at = s.trigAt, absIdx = n - 4096 + at; ok(at >= 0 && absIdx % 5000 === 0 && absIdx + 5000 > n - 1 - 0 - 0 || at >= 0 && absIdx % 5000 === 0, `trigAt ${at} (abs ${absIdx})`);
  ok(s.sr === SR && s.T === 1 && s.time === 9, 'sr/T/time'); console.log('  colSamples', s.colSamples);
  // slow: 1 s window / 2048 columns = 23 samples. last column partial; check min/max of sine in column
  const col = 2040; let mn = 9, mx = -9; const start = n - (2048 - col) * s.colSamples; // approx
  ok(s.slowA[col * 2] <= s.slowA[col * 2 + 1] && Math.abs(s.slowA[2047 * 2 + 1]) <= 1, 'slow min<=max');
  let span = 0; for (let k = 1; k < 2048; k++) span += 1; ok(s.slowB[4094] >= 0, 'slowB values');
  // slowB: sawtooth 0..1 min/max
  ok(s.slowB[2 * 1000 + 1] - s.slowB[2 * 1000] >= 0 && s.slowB[2 * 1000 + 1] <= 1, 'slowB envelope');
  const m2 = mk('scope', { time: 3 }); m2.conn[0] = true; run(m2, 1000, { 0: () => 0.5 }); const s2 = m2.getState();
  ok(s2.trigAt === -1 && s2.trig === null, 'no trig when unconnected'); ok(s2.a[4095] === 0.5 && s2.a[0] === 0, 'partial fill ok');
  m2.setParam('time', 11); ok(m2.getState().T === 4, 'time change');
}

// ------------------------------------------------------------------ spectrum
console.log('== spectrum');
{
  for (const f of [100, 1000, 10000]) for (const tilt of [0, 3]) {
    const m = mk('spectrum', { tilt, smooth: 0.5 }); m.conn[0] = true;
    // amplitude 0.25 so the tilt does not clip at 0
    let s; for (let k = 0; k < 6; k++) { run(m, 4800, { 0: (n) => 0.25 * Math.sin((2 * Math.PI * f * (n + k * 4800)) / SR) }); s = m.getState(); }
    const mag = s.mag; let bi = 0; for (let j = 0; j < 1024; j++) if (mag[j] > mag[bi]) bi = j;
    const fb = 20 * Math.pow(1000, bi / 1023), want = Math.round(1023 * Math.log(f / 20) / Math.log(1000));
    const expDb = 20 * Math.log10(0.25) + tilt * Math.log2(f / 1000);
    ok(mag.length === 1024 && Math.abs(bi - want) <= 3, `${f} Hz tilt ${tilt}: peak bin ${bi} (${fb.toFixed(0)} Hz), expected ${want}; level ${mag[bi].toFixed(1)} dB (expect ~${expDb.toFixed(1)}), floor ${Math.min(...mag).toFixed(0)}`);
  }
  { const m = mk('spectrum', { tilt: 0, smooth: 0 }); m.conn[0] = true; run(m, 9600, { 0: (n) => Math.sin(n * 2 * Math.PI * 1000 / SR) }); const s = m.getState(); const mx = Math.max(...s.mag); ok(Math.abs(mx) < 1.0, 'full scale sine reads ' + mx.toFixed(2) + ' dB'); }
  { const m = mk('spectrum'); run(m, 128); const s = m.getState(); ok(s.mag.every((v) => v === -80 || Math.abs(v + 80) < 40), 'unconnected input safe'); }
  // release smoothing
  { const m = mk('spectrum', { tilt: 0, smooth: 0.8 }); m.conn[0] = true; run(m, 9600, { 0: (n) => 0.5 * Math.sin(n * 2 * Math.PI * 1000 / SR) }); m.getState(); run(m, 9600, { 0: () => 0 }); const a = Math.max(...m.getState().mag); const b = Math.max(...m.getState().mag); ok(a > -80 && b < a, 'release is gradual ' + a.toFixed(1) + ' -> ' + b.toFixed(1)); }
}

// ------------------------------------------------------------------ CPU
console.log('== cpu (real-time factor = audio seconds per cpu second)');
{
  const bench = (name, type, params, fns, conn) => {
    const m = mk(type, params); conn.forEach((c) => (m.conn[c] = true));
    run(m, 48000, fns); // warm up
    const secs = 10, t0 = performance.now(); run(m, 48000 * secs, fns); const dt = (performance.now() - t0) / 1000;
    const pct = (100 * dt) / secs; console.log(`  ${name.padEnd(22)} ${(secs / dt).toFixed(0).padStart(5)}x realtime  (${pct.toFixed(2)}% of one core)`);
    return pct;
  };
  const trig = (n) => (n % 12000 < 100 ? 1 : 0);
  bench('wt (cubic, 2 frames)', 'wt', { bank: 4, pos: 0.37, fm: 0.3 }, { 0: () => 0.3 + 0.001, 1: (n) => Math.sin(n * 1e-4), 2: (n) => Math.sin(n * 0.01) }, [0, 1, 2]);
  for (let t = 0; t < 7; t++) bench('drum ' + TYPES[t], 'drum', { type: t }, { 0: trig }, [0]);
  bench('pluck', 'pluck', {}, { 0: () => 0, 1: trig }, [0, 1]);
  bench('scope', 'scope', {}, { 0: (n) => Math.sin(n * 0.01), 1: () => 0, 2: trig }, [0, 1, 2]);
  const sp = mk('spectrum'); sp.conn[0] = true; const t0 = performance.now(); run(sp, 48000 * 10, { 0: (n) => Math.sin(n * 0.05) }); let tt = performance.now() - t0;
  let gs = performance.now(); for (let i = 0; i < 300; i++) sp.getState(); gs = (performance.now() - gs) / 300;
  console.log(`  spectrum process ${(tt / 10 / 10).toFixed(2)}% + getState ${gs.toFixed(3)} ms x30/s = ${(gs * 30 / 10).toFixed(2)}%`);
}
console.log(fails ? `\n${fails} FAILURES` : '\nALL OK');
process.exit(fails ? 1 : 0);
