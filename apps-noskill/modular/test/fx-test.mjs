// Direct-instantiation tests for the fx modules. Run: node test/fx-test.mjs
import { MODULES, defaultParams } from '../src/lib/defs.js';
import { FX } from '../src/dsp/fx.js';
import { BS } from '../src/dsp/base.js';

const SR = Number(process.env.SR || 48000);
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('  FAIL: ' + msg); } else console.log('  ok:   ' + msg); };
const db = (x) => 20 * Math.log10(x + 1e-12);

function make(type, params = {}, sr = SR, conn = null) {
  const m = new FX[type]({ sr }, type + '1', MODULES[type], { ...defaultParams(type), ...params });
  if (conn) conn.forEach((c, i) => (m.conn[i] = c));
  m.nOut = MODULES[type].outputs.length;
  return m;
}
// drive a module; gen(i_abs, k) returns input sample for input port k; each(block) may change params. returns outs[] Float32Array(total)
function run(m, nBlocks, gen, each) {
  const nIn = m.def.inputs.length;
  const nOut = m.def.outputs.length;
  const ins = Array.from({ length: nIn }, () => new Float32Array(BS));
  const o = Array.from({ length: nOut }, () => new Float32Array(BS));
  const res = Array.from({ length: nOut }, () => new Float32Array(nBlocks * BS));
  for (let b = 0; b < nBlocks; b++) {
    if (each) each(b, m);
    for (let k = 0; k < nIn; k++) for (let i = 0; i < BS; i++) ins[k][i] = gen ? gen(b * BS + i, k) : 0;
    m.process(ins, o, BS);
    for (let k = 0; k < nOut; k++) res[k].set(o[k], b * BS);
  }
  return res;
}
const set = (m, o) => { for (const [k, v] of Object.entries(o)) m.setParam(k, v); };
function stat(x, a = 0, b = x.length) {
  let pk = 0, s = 0, nan = 0;
  for (let i = a; i < b; i++) { const v = x[i]; if (!Number.isFinite(v)) { nan++; continue; } pk = Math.max(pk, Math.abs(v)); s += v * v; }
  return { pk, rms: Math.sqrt(s / (b - a)), nan };
}
function maxDiff(x, a = 0, b = x.length) { let m = 0; for (let i = a + 1; i < b; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; }
let seed = 1;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const noise = () => rnd() * 2 - 1;
function fft(re, im) {
  const N = re.length;
  for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= N; len <<= 1) {
    const ang = -2 * Math.PI / len;
    for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
      const a = i + k, b = i + k + len / 2;
      const vr = re[b] * wr - im[b] * wi, vi = re[b] * wi + im[b] * wr;
      re[b] = re[a] - vr; im[b] = im[a] - vi; re[a] += vr; im[a] += vi;
    }
  }
}
function powSpec(x, start, N = 8192) {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = (x[start + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  fft(re, im);
  const p = new Float64Array(N / 2);
  for (let i = 0; i < N / 2; i++) p[i] = re[i] * re[i] + im[i] * im[i];
  return p;
}
const argmax = (x, a = 0, b = x.length) => { let bi = a; for (let i = a; i < b; i++) if (Math.abs(x[i]) > Math.abs(x[bi])) bi = i; return bi; };

// ---------------------------------------------------------------------------------------------- DELAY
console.log('DELAY');
{
  const imp = (i) => (i === 0 ? 1 : 0);
  for (const pp of [0, 1]) {
    const m = make('delay', { time: 0.1, fb: 0.5, mix: 1, mod: 0, pp, tone: 1 });
    const [L, R] = run(m, 200, imp);
    // first echo: search window around expected
    const T = Math.round(0.1 * SR);
    const pl = argmax(L, T - 50, T + 50);
    ok(Math.abs(pl - T) <= 2 && Math.abs(L[pl]) > 0.8, `pp=${pp}: L first echo at ${pl} (expect ${T}), amp ${L[pl].toFixed(3)}`);
    if (pp) {
      const pr = argmax(R, 2 * T - 80, 2 * T + 80);
      ok(Math.abs(pr - 2 * T) <= 2 && Math.abs(R[pr]) > 0.15, `ping-pong: R echo at ${pr} (expect ${2 * T}), amp ${R[pr].toFixed(3)}; R silent at T: ${Math.abs(R[T]).toExponential(1)}`);
    } else {
      const Tr = Math.round(0.1 * SR * 1.02);
      const pr = argmax(R, Tr - 50, Tr + 50);
      ok(Math.abs(pr - Tr) <= 2 && Math.abs(R[pr]) > 0.8, `stereo: R echo at ${pr} (expect ${Tr})`);
    }
  }
  // time CV: +1 halves
  {
    const m = make('delay', { time: 0.2, fb: 0, mix: 1, mod: 0, pp: 0 }, SR, [true, true]);
    const [L] = run(m, 100, (i, k) => (k === 0 ? (i === 0 ? 1 : 0) : 1));
    // dS slews towards the target from init 0.2 s, so it takes a while: feed impulse late
    const m2 = make('delay', { time: 0.2, fb: 0, mix: 1, mod: 0, pp: 0 }, SR, [true, true]);
    const t0 = 400 * BS;
    const [L2] = run(m2, 600, (i, k) => (k === 0 ? (i === t0 ? 1 : 0) : 1));
    const pk = argmax(L2, t0 + 100, t0 + 20000) - t0;
    ok(Math.abs(pk - 0.1 * SR) <= 3, `CV +1 halves time: echo at ${pk} (expect ${0.1 * SR})`);
  }
  // fb=0.95 stability with loud noise + random params, all CV extremes
  for (const [name, mk] of [['fb=.95 sustained loud noise', () => ({ fb: 0.95, tone: 1, mod: 1, time: 0.05 })], ['random params', null]]) {
    const m = make('delay', mk ? mk() : {}, SR, [true, true]);
    let r = 7;
    const [L, R] = run(m, 48000 * 20 / BS, (i, k) => (k === 0 ? 0.9 * Math.sin(i * 0.05) * (((i / 24000) | 0) % 2 ? 1 : noise()) : Math.sin(i * 1e-4) * 3), mk ? null : (b, mm) => {
      if (b % 3 === 0) set(mm, { time: 0.01 * Math.pow(200, rnd()), fb: rnd() * 0.95, tone: rnd(), mix: rnd(), mod: rnd(), pp: rnd() > 0.5 ? 1 : 0 });
    });
    const s = Math.max(stat(L).pk, stat(R).pk);
    ok(stat(L).nan + stat(R).nan === 0 && s < 4, `${name}: finite, peak ${s.toFixed(2)}`);
  }
  // click test on time change: sine in, jump time; max sample step must stay near sine slope
  {
    const m = make('delay', { time: 0.2, fb: 0.3, mix: 0.5, mod: 0, pp: 0 });
    const [L] = run(m, 600, (i) => 0.5 * Math.sin(2 * Math.PI * 220 * i / SR), (b, mm) => { if (b === 300) mm.setParam('time', 0.45); if (b === 450) mm.setParam('time', 0.05); });
    const slope = 0.5 * 2 * Math.PI * 220 / SR * 2;
    console.log(`  max step through time jumps: ${maxDiff(L, 128 * 200).toFixed(4)} (sine step ${slope.toFixed(4)})`);
    ok(maxDiff(L, 128 * 200) < slope * 2.2, 'no clicks on time jump');
  }
  // denormal/idle behaviour: long decay to silence then check state is zero-ish
  {
    const m = make('delay', { time: 0.05, fb: 0.9, mix: 1, mod: 0.5 });
    run(m, 10, (i) => (i < 100 ? 1 : 0));
    run(m, 48000 * 40 / BS, () => 0);
    ok(Math.abs(m.lpL) < 1e-15 || m.lpL === 0, 'feedback state decays to exact zero (no denormals): lpL=' + m.lpL);
  }
}

// ---------------------------------------------------------------------------------------------- REVERB
console.log('REVERB');
function edc(x, a, b) { // Schroeder backward integration in dB
  const e = new Float64Array(b - a);
  let s = 0;
  for (let i = b - 1; i >= a; i--) { s += x[i] * x[i]; e[i - a] = s; }
  return e.map((v) => 10 * Math.log10(v / e[0] + 1e-30));
}
function rt60(x, sr) { // T20 on EDC from -5 to -25 dB, extrapolated
  const L = Math.min(x.length, 25 * sr), c = edc(x, 0, L);
  let i5 = c.findIndex((v) => v < -5), i25 = c.findIndex((v) => v < -25);
  if (i5 < 0 || i25 < 0) return NaN;
  return (i25 - i5) / sr * 3;
}
{
  const imp = (i) => (i === 0 ? 0.5 : 0);
  for (const decay of [0.1, 0.3, 0.6, 0.8, 0.9]) {
    for (const damp of [0, 0.4]) {
      const m = make('reverb', { decay, damp, mix: 1, mod: 0.3, size: 0.6, pre: 0 });
      const secs = decay > 0.85 ? 40 : 15;
      const [L, R] = run(m, Math.ceil(secs * SR / BS), imp);
      const exp = 0.3 * Math.pow(20 / 0.3, decay);
      console.log(`  decay=${decay} damp=${damp}: measured RT60(T20) L=${rt60(L, SR).toFixed(2)}s R=${rt60(R, SR).toFixed(2)}s, nominal ${exp.toFixed(2)}s`);
      if (damp === 0) { const r = rt60(L, SR) / exp; ok(r > 0.7 && r < 1.4, `RT60 ratio ${r.toFixed(2)} (damp 0)`); }
    }
  }
  // density / metallic check + stereo decorrelation
  {
    const m = make('reverb', { decay: 0.6, damp: 0.4, mix: 1, mod: 0.3, size: 0.6, pre: 0 });
    const [L, R] = run(m, Math.ceil(5 * SR / BS), imp);
    const N = 16384, start = Math.round(0.4 * SR);
    const p = powSpec(L, start, N);
    const lo = Math.round(200 / (SR / N)), hi = Math.round(6000 / (SR / N));
    // std of log-spectrum (Gaussian noise ~5.6 dB); strong resonances raise it
    let s1 = 0, s2 = 0, c = 0;
    for (let i = lo; i < hi; i++) { const d = 10 * Math.log10(p[i] + 1e-30); s1 += d; s2 += d * d; c++; }
    const mean = s1 / c, sd = Math.sqrt(s2 / c - mean * mean);
    console.log(`  tail log-spectrum std (200-6k): ${sd.toFixed(1)} dB (white noise ~5.6 dB; slope from damping adds some)`);
    // flatten by removing a smooth trend (1/3 oct average) -> residual std
    let r1 = 0, r2 = 0, rc = 0;
    const lg = []; for (let i = lo; i < hi; i++) lg.push(10 * Math.log10(p[i] + 1e-30));
    const W = 60;
    for (let i = W; i < lg.length - W; i++) { let a = 0; for (let j = -W; j <= W; j++) a += lg[i + j]; a /= 2 * W + 1; const d = lg[i] - a; r1 += d; r2 += d * d; rc++; }
    const rsd = Math.sqrt(r2 / rc - (r1 / rc) ** 2);
    console.log(`  detrended std: ${rsd.toFixed(1)} dB`);
    ok(rsd < 8, 'tail spectrum noise-like (not metallic/resonant)');
    // correlation L/R in tail
    let sl = 0, sr_ = 0, slr = 0;
    for (let i = start; i < 4 * SR; i++) { sl += L[i] * L[i]; sr_ += R[i] * R[i]; slr += L[i] * R[i]; }
    const corr = slr / Math.sqrt(sl * sr_);
    console.log(`  L/R correlation: ${corr.toFixed(3)}`);
    ok(Math.abs(corr) < 0.3, 'wet stereo decorrelated');
    // echo density: fraction of 1 ms windows with energy in 100-200 ms
    let nz = 0, tot = 0;
    for (let a = Math.round(0.1 * SR); a < 0.2 * SR; a += 48) { let e = 0; for (let j = 0; j < 48; j++) e += L[a + j] ** 2; tot++; if (e > 1e-10) nz++; }
    console.log(`  echo density at 100-200ms: ${(100 * nz / tot).toFixed(0)}% of 1ms windows non-silent`);
  }
  // level: noise at -12 dBFS rms into default (mix 0.3)
  {
    const m = make('reverb', {});
    const amp = Math.pow(10, -12 / 20) * Math.sqrt(3);
    const [L, R] = run(m, Math.ceil(10 * SR / BS), () => amp * noise());
    const inRms = amp / Math.sqrt(3);
    const s = stat(L, 5 * SR);
    console.log(`  default mix 0.3, noise in rms ${db(inRms).toFixed(1)} dB -> out rms ${db(s.rms).toFixed(1)} dB (peak ${s.pk.toFixed(2)})`);
    const mw = make('reverb', { mix: 1 });
    const [Lw] = run(mw, Math.ceil(10 * SR / BS), () => amp * noise());
    console.log(`  wet only (mix=1): out rms ${db(stat(Lw, 5 * SR).rms).toFixed(1)} dB; with decay 0.2 / 0.95:`);
    for (const d of [0.2, 0.95]) { const mm = make('reverb', { mix: 1, decay: d }); const [x] = run(mm, Math.ceil(30 * SR / BS), () => amp * noise()); console.log(`    decay ${d}: wet rms ${db(stat(x, 20 * SR).rms).toFixed(1)} dB`); }
    ok(stat(L).nan === 0, 'no NaN');
  }
  // R normalled
  {
    const m = make('reverb', { mix: 1 }, SR, [true, false]);
    const [L, R] = run(m, 300, (i, k) => (k === 0 ? noise() * 0.3 : 0));
    ok(stat(R, 20000).rms > 0.01 && stat(L, 20000).rms > 0.01, 'normalled R works (both outputs active with only L patched)');
  }
  // freeze stability 60 s
  {
    const m = make('reverb', { decay: 0.9, mix: 1, size: 0.8, damp: 0.4, mod: 0.5 }, SR, [true, true]);
    const total = Math.ceil(60 * SR / BS);
    const burst = Math.ceil(1 * SR / BS);
    let ping = 0;
    const [L, R] = run(m, total, (i) => (i < 1 * SR ? 0.8 * noise() : 0), (b, mm) => { if (b === burst + 40) mm.setParam('decay', 1); });
    const r = [];
    for (const t of [3, 10, 20, 40, 59]) r.push(`${t}s: ${db(stat(L, t * SR, (t + 1) * SR).rms).toFixed(1)}dB`);
    console.log('  freeze rms over time: ' + r.join('  '));
    const a = stat(L, 3 * SR, 4 * SR).rms, bz = stat(L, 59 * SR, 60 * SR).rms;
    ok(stat(L).nan + stat(R).nan === 0 && stat(L).pk < 1.5 && bz > 0.3 * a && bz < 3 * a, `freeze stable 60 s (peak ${stat(L).pk.toFixed(2)}, 3s->59s ratio ${(bz / a).toFixed(2)})`);
    // freeze with continuous loud input from the start
    const m2 = make('reverb', { decay: 1, mix: 1, mod: 1, size: 1 }, SR, [true, true]);
    const [L2] = run(m2, total, (i) => 0.9 * noise());
    ok(stat(L2).nan === 0 && stat(L2).pk < 2, `freeze with continuous loud input: bounded (peak ${stat(L2).pk.toFixed(2)})`);
    // decay=0.99 (RT 19s) with loud input 60 s
    const m3 = make('reverb', { decay: 0.99, mix: 1, mod: 1, size: 1, damp: 0 }, SR, [true, true]);
    const [L3] = run(m3, total, (i) => 0.9 * noise());
    ok(stat(L3).nan === 0 && stat(L3).pk < 2, `decay .99 continuous loud input: bounded (peak ${stat(L3).pk.toFixed(2)})`);
  }
  // random param abuse + size/pre sweeps for clicks
  {
    const m = make('reverb', {}, SR, [true, true]);
    const [L, R] = run(m, 48000 * 30 / BS, (i) => 0.8 * noise() * (((i / 12000) | 0) % 2), (b, mm) => {
      if (b % 5 === 0) set(mm, { size: rnd(), decay: rnd() > 0.2 ? rnd() : 1, damp: rnd(), pre: rnd() * 0.25, mod: rnd(), mix: rnd() });
    });
    ok(stat(L).nan + stat(R).nan === 0 && Math.max(stat(L).pk, stat(R).pk) < 3, `random params 30 s: finite, peak ${Math.max(stat(L).pk, stat(R).pk).toFixed(2)}`);
  }
  {
    const m = make('reverb', { mix: 1, decay: 0.7 }, SR, [true, true]);
    const [L] = run(m, 1200, (i) => 0.2 * noise(), (b, mm) => { if (b === 600) mm.setParam('size', 1); if (b === 800) mm.setParam('size', 0); if (b === 1000) mm.setParam('pre', 0.2); });
    const pre = maxDiff(L, 128 * 400, 128 * 600), dur = maxDiff(L, 128 * 600);
    console.log(`  size/pre sweep with noise: max step before ${pre.toFixed(3)}, during ${dur.toFixed(3)}; rms before ${stat(L, 128*400, 128*600).rms.toFixed(3)} after ${stat(L, 128*1100).rms.toFixed(3)}`);
    ok(dur < 2 * pre, 'no clicks during size/pre-delay changes');
  }
}

// ---------------------------------------------------------------------------------------------- CHORUS
console.log('CHORUS');
{
  for (const mode of [0, 1, 2]) {
    const m = make('chorus', { mode, rate: 0.8, depth: 0.7, mix: 0.5 });
    const x = (i) => 0.5 * Math.sin(2 * Math.PI * 220 * i / SR) + 0.2 * (rnd() - 0.5);
    const [L, R] = run(m, 48000 * 5 / BS, x);
    const sL = stat(L, SR), sR = stat(R, SR);
    const mono = new Float32Array(L.length); for (let i = 0; i < L.length; i++) mono[i] = 0.5 * (L[i] + R[i]);
    console.log(`  mode ${mode}: L rms ${db(sL.rms).toFixed(1)} dB (in ~ -9.5 dB), R ${db(sR.rms).toFixed(1)} dB, mono-sum ${db(stat(mono, SR).rms).toFixed(1)} dB, peak ${Math.max(sL.pk, sR.pk).toFixed(2)}`);
    ok(sL.nan + sR.nan === 0 && Math.max(sL.pk, sR.pk) < 1.6 && sL.rms > 0.1, `mode ${mode} level sane`);
    // mono compat: mono sum should not collapse
    ok(stat(mono, SR).rms > 0.6 * sL.rms, `mode ${mode} mono-compatible (sum ${db(stat(mono, SR).rms / sL.rms).toFixed(1)} dB re L)`);
  }
  // mix=0 transparent, impulse for flanger delay range
  {
    const m = make('chorus', { mode: 2, rate: 0.05, depth: 0, mix: 1 });
    const [L] = run(m, 100, (i) => (i === 3000 ? 1 : 0));
    const first = argmax(L, 3000 + 5, 3000 + 600) - 3000;
    console.log(`  flanger static min delay: ${(first / SR * 1000).toFixed(2)} ms`);
  }
  // mode change clicks
  {
    const m = make('chorus', { mode: 0, rate: 1, depth: 1, mix: 0.5 });
    const [L] = run(m, 48000 * 6 / BS, (i) => 0.5 * Math.sin(2 * Math.PI * 200 * i / SR), (b, mm) => { if (b % 400 === 399) mm.setParam('mode', (mm.p.mode + 1) % 3); });
    console.log(`  mode switching: peak ${stat(L).pk.toFixed(2)}, max step ${maxDiff(L, 4000).toFixed(4)} (sine step ${(0.5 * 2 * Math.PI * 200 / SR).toFixed(4)})`);
    ok(maxDiff(L, 4000) < 0.06, 'no clicks on mode change');
  }
  // extreme random
  {
    const m = make('chorus', {});
    const [L, R] = run(m, 48000 * 20 / BS, (i) => 0.9 * noise(), (b, mm) => { if (b % 4 === 0) set(mm, { mode: (rnd() * 3) | 0, rate: 0.05 + rnd() * 8, depth: rnd(), mix: rnd() }); });
    ok(stat(L).nan + stat(R).nan === 0 && Math.max(stat(L).pk, stat(R).pk) < 4, `random params finite, peak ${Math.max(stat(L).pk, stat(R).pk).toFixed(2)}`);
  }
}

// ---------------------------------------------------------------------------------------------- DIST
console.log('DIST');
{
  const sine = (f, a) => (i) => a * Math.sin(2 * Math.PI * f * i / SR);
  // levels
  for (const type of [0, 1, 2, 3]) {
    const row = [];
    for (const drive of [0, 0.4, 0.8, 1]) {
      const m = make('dist', { type, drive, tone: 1, mix: 1, level: 0.7 });
      const [o] = run(m, 400, sine(440, 0.35));
      const s = stat(o, 20000);
      row.push(`d${drive}: ${db(s.rms).toFixed(1)}dB pk ${s.pk.toFixed(2)}`);
    }
    console.log(`  type ${type} (in 0.35 sine = ${db(0.35 / Math.SQRT2).toFixed(1)} dB rms): ` + row.join(' | '));
  }
  // dry path latency and mix=0
  {
    const m = make('dist', { mix: 0 });
    const [o] = run(m, 10, (i) => (i === 10 ? 1 : 0));
    const p = argmax(o);
    ok(p === 34 && Math.abs(o[p] - 1) < 1e-6, `mix=0 dry impulse at ${p} (latency 24), amp ${o[p].toFixed(4)}`);
  }
  // linear-ish at drive 0 hard: oversampler frequency response (type 1, drive 0 -> linear below clip)
  {
    const m = make('dist', { type: 1, drive: 0, tone: 1, mix: 1, level: 0.7 });
    const row = [];
    for (const f of [100, 1000, 5000, 10000, 15000, 18000, 20000]) {
      const m2 = make('dist', { type: 1, drive: 0, tone: 1, mix: 1, level: 0.7 });
      const [o] = run(m2, 200, sine(f, 0.1));
      row.push(`${f}:${db(stat(o, 12000).rms / (0.1 / Math.SQRT2) ).toFixed(2)}dB`);
    }
    console.log('  oversampler response (g~1.26 hard, below clip) ' + row.join(' '));
  }
  // aliasing: 3.1 kHz sine, soft drive 1; non-harmonic energy relative to fundamental
  {
    const f = 3137, N = 16384;
    const m = make('dist', { type: 0, drive: 1, tone: 1, mix: 1, level: 0.7 });
    const [o] = run(m, 400, sine(f, 0.5));
    const start = 20000;
    const p = powSpec(o, start, N);
    const bin = (hz) => Math.round(hz / (SR / N));
    // harmonic bins mask (+-6 bins)
    const mask = new Uint8Array(N / 2);
    for (let h = 1; h * f < SR / 2; h++) { const c = bin(h * f); for (let j = -8; j <= 8; j++) if (c + j >= 0 && c + j < N / 2) mask[c + j] = 1; }
    let eh = 0, ea = 0;
    for (let i = 3; i < N / 2; i++) (mask[i] ? (eh += p[i]) : (ea += p[i]));
    // reference: same chain in float64 at 8x with brute force is out of scope; report ratio
    console.log(`  soft d=1 @${f}Hz: non-harmonic (alias) energy ${db(Math.sqrt(ea / eh)).toFixed(1)} dB re harmonic energy`);
  }
  // fold & crush sanity: crush output only takes few levels
  {
    const m = make('dist', { type: 3, drive: 1, tone: 1, mix: 1, level: 0.7 });
    const [o] = run(m, 200, sine(200, 0.8));
    const levels = new Set(); for (let i = 12000; i < o.length; i++) levels.add(Math.round(o[i] * 1e4));
    console.log(`  crush d=1: distinct output values ${levels.size}`);
  }
  // type switching clicks / drive sweeps
  {
    const m = make('dist', { type: 0, drive: 0.4, tone: 1, mix: 1 });
    const [o] = run(m, 1000, sine(220, 0.4), (b, mm) => { if (b % 100 === 99) mm.setParam('type', (mm.p.type + 1) % 4); });
    console.log(`  type switching: peak ${stat(o).pk.toFixed(2)}, max step ${maxDiff(o, 2000).toFixed(3)}`);
  }
  // CV drive + random abuse
  {
    const m = make('dist', {}, SR, [true, true]);
    let r = 0;
    const [o] = run(m, 48000 * 20 / BS, (i, k) => (k === 0 ? 1.5 * noise() : Math.sin(i * 0.001) * 2), (b, mm) => { if (b % 3 === 0) set(mm, { type: (rnd() * 4) | 0, drive: rnd(), tone: rnd(), mix: rnd(), level: rnd() }); });
    ok(stat(o).nan === 0 && stat(o).pk < 3, `random params finite, peak ${stat(o).pk.toFixed(2)}`);
  }
  // tone sweep
  {
    const row = [];
    for (const tone of [0, 0.3, 0.6, 1]) {
      const m = make('dist', { type: 1, drive: 0, tone, mix: 1 });
      const [o] = run(m, 400, (i) => 0.3 * noise());
      const p = powSpec(o, 20000, 8192);
      let hi = 0, lo = 0; for (let i = 0; i < p.length; i++) (i * SR / 8192 > 6000 ? (hi += p[i]) : (lo += p[i]));
      row.push(`tone ${tone}: HF/LF ${db(Math.sqrt(hi / lo)).toFixed(1)} dB`);
    }
    console.log('  ' + row.join(' | '));
  }
}

// ---------------------------------------------------------------------------------------------- PERF
console.log('PERFORMANCE (10 s of audio each)');
for (const type of ['delay', 'reverb', 'chorus', 'dist']) {
  for (const variant of type === 'chorus' ? [0, 1, 2] : type === 'dist' ? [0, 3] : [0]) {
    const m = make(type, type === 'chorus' ? { mode: variant } : type === 'dist' ? { type: variant } : type === 'reverb' ? { mod: 0.5 } : { mod: 0.3 }, SR, [true, true]);
    const nB = Math.ceil(10 * SR / BS);
    const t0 = process.hrtime.bigint();
    run(m, nB, (i) => 0.3 * Math.sin(i * 0.03));
    const dt = Number(process.hrtime.bigint() - t0) / 1e9;
    console.log(`  ${type}${type === 'chorus' || type === 'dist' ? ' v' + variant : ''}: ${(dt / 10 * 100).toFixed(2)}% of real time`);
  }
}
console.log(fails ? `\n${fails} FAILED` : '\nall checks passed');
process.exit(fails ? 1 : 0);
