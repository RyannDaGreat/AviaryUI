// Penguin Motion - procedurally synthesised music and sound effects.
// Everything is rendered with an OfflineAudioContext (stereo, 44.1 kHz): oscillators, noise buffers,
// filters, envelopes, delay and a generated-impulse-response reverb. No samples, no imports.

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/*  Infrastructure                                                     */
/* ------------------------------------------------------------------ */

function makeNoise(ctx) {
  const len = Math.floor(ctx.sampleRate * 2);
  const b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  const r = mulberry32(90210);
  for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
  return b;
}

// stereo impulse response: decaying noise that gets darker over time
function makeIR(ctx, seconds, decay, seed) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const b = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    const r = mulberry32(seed * 7 + c * 131);
    let y = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const k = 0.85 * Math.pow(1 - t, 1.5) + 0.08; // one-pole lowpass coefficient shrinks as the tail ages
      y += ((r() * 2 - 1) - y) * k;
      const pre = i < sr * 0.012 ? i / (sr * 0.012) : 1;
      d[i] = y * Math.exp(-t * decay) * pre * (1 + 0.6 * (1 - t));
    }
  }
  return b;
}

function makeRig(ctx, o = {}) {
  const R = { ctx, nb: makeNoise(ctx), nbOff: 0, sched: !!o.sched, tasks: [] };
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = o.thr ?? -16;
  comp.knee.value = 10;
  comp.ratio.value = o.ratio ?? 3.5;
  comp.attack.value = 0.008;
  comp.release.value = 0.22;
  const master = ctx.createGain();
  master.gain.value = o.gain ?? 0.9;
  master.connect(comp);
  comp.connect(ctx.destination);
  R.master = master;
  // reverb
  const conv = ctx.createConvolver();
  conv.buffer = makeIR(ctx, o.revTime ?? 2.2, o.revDecay ?? 5.5, o.seed ?? 3);
  const revIn = ctx.createGain();
  const revOut = ctx.createGain();
  revOut.gain.value = o.revLevel ?? 0.5;
  const revHp = ctx.createBiquadFilter();
  revHp.type = 'highpass';
  revHp.frequency.value = 220;
  revIn.connect(revHp);
  revHp.connect(conv);
  conv.connect(revOut);
  revOut.connect(master);
  R.revIn = revIn;
  // ping-pong delay
  const dly = ctx.createGain();
  const dl = ctx.createDelay(2), dr = ctx.createDelay(2);
  const dt = o.delay ?? 0.35;
  dl.delayTime.value = dt;
  dr.delayTime.value = dt;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = o.delayLp ?? 3200;
  const fb1 = ctx.createGain(), fb2 = ctx.createGain();
  fb1.gain.value = o.fb ?? 0.62;
  fb2.gain.value = o.fb ?? 0.62;
  const pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner();
  pl.pan.value = -0.75;
  pr.pan.value = 0.75;
  const dOut = ctx.createGain();
  dOut.gain.value = o.delayLevel ?? 0.6;
  dly.connect(dl);
  dl.connect(pl);
  pl.connect(dOut);
  dl.connect(lp);
  lp.connect(fb1);
  fb1.connect(dr);
  dr.connect(pr);
  pr.connect(dOut);
  dr.connect(fb2);
  fb2.connect(dl);
  dOut.connect(master);
  dOut.connect(revIn);
  R.dlyIn = dly;
  // shared vibrato LFO (cents), connect R.vib to oscillator.detune
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5.3;
  const lg = ctx.createGain();
  lg.gain.value = 7;
  lfo.connect(lg);
  lfo.start(0);
  R.vib = lg;
  return R;
}

// mix bus with optional reverb / delay sends and optional ducking param (bus.gain)
function bus(R, o = {}) {
  const ctx = R.ctx;
  const g = ctx.createGain();
  g.gain.value = o.level ?? 1;
  g.connect(R.master);
  if (o.rev) {
    const s = ctx.createGain();
    s.gain.value = o.rev;
    g.connect(s);
    s.connect(R.revIn);
  }
  if (o.dly) {
    const s = ctx.createGain();
    s.gain.value = o.dly;
    g.connect(s);
    s.connect(R.dlyIn);
  }
  return g;
}

// sidechain-style ducking: call in time order
function duck(param, t, depth, rel, base = 1) {
  param.setValueAtTime(base * depth, t);
  param.linearRampToValueAtTime(base, t + rel);
}

// attack / decay-to-sustain / release envelope (exponential-ish via setTarget)
function env(p, t, a, d, s, dur, r, peak) {
  dur = Math.max(dur, a + 0.002);
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + a);
  p.setTargetAtTime(peak * s, t + a, Math.max(0.002, d / 3));
  p.setTargetAtTime(0, t + dur, Math.max(0.002, r / 4));
  return t + dur + r * 1.35;
}

function noiseSrc(R, t, end, seedOff = 0) {
  const s = R.ctx.createBufferSource();
  s.buffer = R.nb;
  s.loop = true;
  R.nbOff = (R.nbOff + 0.37 + seedOff) % 1.9;
  s.start(t, R.nbOff);
  s.stop(end);
  return s;
}
function osc(R, type, freq, t, end, detune = 0) {
  const o = R.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (detune) o.detune.value = detune;
  o.start(t);
  o.stop(end);
  return o;
}
function panTo(R, node, out, pan) {
  if (!pan) return node.connect(out);
  const p = R.ctx.createStereoPanner();
  p.pan.value = pan;
  node.connect(p);
  p.connect(out);
}

/* ------------------------------------------------------------------ */
/*  Instruments                                                        */
/* ------------------------------------------------------------------ */

function kick_(R, out, t, vel = 1, o = {}) {
  const ctx = R.ctx;
  const f0 = o.f0 ?? 165, f1 = o.f1 ?? 46, len = o.len ?? 0.5;
  const os = ctx.createOscillator();
  os.type = 'sine';
  os.frequency.setValueAtTime(f0, t);
  os.frequency.exponentialRampToValueAtTime(f1 * 1.25, t + 0.07);
  os.frequency.exponentialRampToValueAtTime(f1, t + 0.3);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.002);
  g.gain.setTargetAtTime(0, t + 0.03, len / 5.5);
  os.connect(g);
  g.connect(out);
  os.start(t);
  os.stop(t + len + 0.2);
  // beater click
  const n = noiseSrc(R, t, t + 0.03);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1800;
  const cg = ctx.createGain();
  cg.gain.setValueAtTime(0.32 * vel, t);
  cg.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
  n.connect(hp);
  hp.connect(cg);
  cg.connect(out);
}

function snare_(R, out, t, vel = 1, o = {}) {
  const ctx = R.ctx;
  const n = noiseSrc(R, t, t + 0.4);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = o.fc ?? 2200;
  bp.Q.value = 0.7;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 900;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.75 * vel, t + 0.002);
  g.gain.setTargetAtTime(0, t + 0.01, (o.len ?? 0.17) / 5);
  n.connect(bp);
  bp.connect(hp);
  hp.connect(g);
  g.connect(out);
  const os = osc(R, 'triangle', 205, t, t + 0.25);
  os.frequency.exponentialRampToValueAtTime(150, t + 0.1);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.55 * vel, t);
  og.gain.setTargetAtTime(0, t + 0.005, 0.03);
  os.connect(og);
  og.connect(out);
}

function clap_(R, out, t, vel = 1) {
  const ctx = R.ctx;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1500;
  bp.Q.value = 1.1;
  const g = ctx.createGain();
  bp.connect(g);
  g.connect(out);
  g.gain.setValueAtTime(0, t);
  const offs = [0, 0.011, 0.022, 0.034];
  offs.forEach((o, i) => {
    g.gain.setValueAtTime(0.9 * vel, t + o);
    g.gain.setTargetAtTime(0.0, t + o + 0.002, 0.005);
  });
  g.gain.setValueAtTime(0.9 * vel, t + 0.036);
  g.gain.setTargetAtTime(0, t + 0.038, 0.05);
  const n = noiseSrc(R, t, t + 0.4);
  n.connect(bp);
}

function hat_(R, out, t, vel = 0.5, open = false, pan = 0) {
  const ctx = R.ctx;
  const len = open ? 0.28 : 0.05;
  const n = noiseSrc(R, t, t + len + 0.1);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7500;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel * 0.5, t + 0.001);
  g.gain.setTargetAtTime(0, t + 0.002, len / 4);
  n.connect(hp);
  hp.connect(g);
  panTo(R, g, out, pan);
}

function crash_(R, out, t, len = 2, vol = 0.5) {
  const ctx = R.ctx;
  const n = noiseSrc(R, t, t + len + 0.2);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 4800;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.003);
  g.gain.setTargetAtTime(0, t + 0.02, len / 5);
  n.connect(hp);
  hp.connect(g);
  g.connect(out);
}

// noise sweep that swells up to time t1
function riser_(R, out, t0, t1, o = {}) {
  const ctx = R.ctx;
  const n = noiseSrc(R, t0, t1 + 0.05);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = o.q ?? 1.6;
  bp.frequency.setValueAtTime(o.f0 ?? 300, t0);
  bp.frequency.exponentialRampToValueAtTime(o.f1 ?? 9000, t1);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(o.vol ?? 0.5, t1);
  g.gain.linearRampToValueAtTime(0, t1 + 0.04);
  n.connect(bp);
  bp.connect(g);
  g.connect(out);
  if (o.tone !== false) {
    const os = osc(R, 'sawtooth', o.p0 ?? 110, t0, t1 + 0.05);
    os.frequency.exponentialRampToValueAtTime(o.p1 ?? 1800, t1);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(400, t0);
    lp.frequency.exponentialRampToValueAtTime(6000, t1);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t0);
    og.gain.exponentialRampToValueAtTime((o.vol ?? 0.5) * 0.25, t1);
    og.gain.linearRampToValueAtTime(0, t1 + 0.04);
    os.connect(lp);
    lp.connect(og);
    og.connect(out);
  }
}

// general subtractive voice: n detuned oscillators -> lowpass -> envelope
function synth_(R, out, t, dur, freq, o = {}) {
  const ctx = R.ctx;
  const type = o.type ?? 'sawtooth', n = o.n ?? 2, det = o.det ?? 8;
  const r = o.r ?? 0.2;
  const g = ctx.createGain();
  const end = env(g.gain, t, o.a ?? 0.01, o.d ?? 0.2, o.s ?? 0.7, dur, r, o.vol ?? 0.2);
  const f = ctx.createBiquadFilter();
  f.type = o.ftype ?? 'lowpass';
  f.Q.value = o.fq ?? 0.7;
  const fc = o.fc ?? 3000;
  if (o.fenv) {
    f.frequency.setValueAtTime(fc * o.fenv, t);
    f.frequency.setTargetAtTime(fc, t, (o.fdec ?? 0.15) / 3);
  } else f.frequency.value = fc;
  for (let i = 0; i < n; i++) {
    const os = osc(R, type, freq * (o.mult ?? 1), t, end, n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * det);
    if (o.vib) R.vib.connect(os.detune);
    os.connect(f);
  }
  if (o.sub) {
    const so = osc(R, 'sine', freq * (o.mult ?? 1), t, end);
    const sg = ctx.createGain();
    sg.gain.value = o.sub;
    so.connect(sg);
    sg.connect(f);
  }
  f.connect(g);
  panTo(R, g, out, o.pan ?? 0);
  return g;
}

// wide pad chord: detuned saws split left / right, shared slow filter
function padChord_(R, out, t, dur, notes, o = {}) {
  const ctx = R.ctx;
  const end = t + dur + (o.r ?? 0.8) * 1.4;
  const L = ctx.createGain(), Rg = ctx.createGain();
  env(L.gain, t, o.a ?? 0.6, 0.5, 0.85, dur, o.r ?? 0.8, o.vol ?? 0.12);
  env(Rg.gain, t, o.a ?? 0.6, 0.5, 0.85, dur, o.r ?? 0.8, o.vol ?? 0.12);
  const fl = ctx.createBiquadFilter(), fr = ctx.createBiquadFilter();
  for (const f of [fl, fr]) {
    f.type = 'lowpass';
    f.Q.value = o.fq ?? 0.5;
    if (o.fc1 !== undefined) {
      f.frequency.setValueAtTime(o.fc0, t);
      f.frequency.exponentialRampToValueAtTime(o.fc1, t + (o.fdur ?? dur));
    } else f.frequency.value = o.fc0 ?? 1800;
  }
  const pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner();
  pl.pan.value = -(o.width ?? 0.6);
  pr.pan.value = o.width ?? 0.6;
  fl.connect(L);
  fr.connect(Rg);
  L.connect(pl);
  Rg.connect(pr);
  pl.connect(out);
  pr.connect(out);
  const det = o.det ?? 10;
  for (const m of notes) {
    const f = mtof(m);
    const a = osc(R, o.type ?? 'sawtooth', f, t, end, -det);
    const b = osc(R, o.type ?? 'sawtooth', f, t, end, det);
    if (o.vib) {
      R.vib.connect(a.detune);
      R.vib.connect(b.detune);
    }
    a.connect(fl);
    b.connect(fr);
  }
}

// FM electric piano (Rhodes-ish)
function epiano_(R, out, t, dur, midi, vel = 0.7, pan = 0) {
  const ctx = R.ctx;
  const f = mtof(midi);
  const g = ctx.createGain();
  const end = env(g.gain, t, 0.004, 0.9 + 0.5 * (1 - clamp((midi - 40) / 50, 0, 1)), 0.0001 + 0.12, dur, 0.35, 0.28 * vel);
  const car = osc(R, 'sine', f, t, end);
  const m1 = osc(R, 'sine', f * 1.0, t, end);
  const m2 = osc(R, 'sine', f * 14, t, end);
  const g1 = ctx.createGain(), g2 = ctx.createGain();
  g1.gain.setValueAtTime(f * (1.3 + vel), t);
  g1.gain.setTargetAtTime(f * 0.35, t, 0.35);
  g2.gain.setValueAtTime(f * 1.6 * vel, t);
  g2.gain.setTargetAtTime(0, t + 0.001, 0.03);
  m1.connect(g1);
  m2.connect(g2);
  g1.connect(car.frequency);
  g2.connect(car.frequency);
  // gentle second partial for body
  const c2 = osc(R, 'sine', f * 2.003, t, end);
  const c2g = ctx.createGain();
  c2g.gain.value = 0.18;
  c2.connect(c2g);
  c2g.connect(g);
  car.connect(g);
  panTo(R, g, out, pan);
}

function pluck_(R, out, t, dur, midi, vel = 0.6, o = {}) {
  return synth(R, out, t, dur, mtof(midi), {
    type: o.type ?? 'triangle',
    n: 2,
    det: 6,
    vol: 0.3 * vel,
    a: 0.004,
    d: o.d ?? 0.18,
    s: 0.05,
    r: o.r ?? 0.12,
    fc: o.fc ?? 3200,
    fenv: 2.6,
    fdec: 0.12,
    pan: o.pan ?? 0,
  });
}

function bass_(R, out, t, dur, midi, vel = 0.8, o = {}) {
  const f = mtof(midi);
  synth(R, out, t, dur, f, {
    type: o.type ?? 'sawtooth',
    n: 1,
    vol: 0.34 * vel,
    a: 0.006,
    d: o.d ?? 0.25,
    s: o.s ?? 0.6,
    r: o.r ?? 0.06,
    fc: o.fc ?? 520,
    fq: o.fq ?? 1.2,
    fenv: o.fenv ?? 3.2,
    fdec: o.fdec ?? 0.1,
    sub: o.sub ?? 1.0,
  });
}

function taiko_(R, out, t, vel = 1, o = {}) {
  const ctx = R.ctx;
  const f = o.f ?? 78;
  const os = osc(R, 'sine', f * 1.7, t, t + 1.4);
  os.frequency.exponentialRampToValueAtTime(f, t + 0.09);
  os.frequency.exponentialRampToValueAtTime(f * 0.78, t + 0.8);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.95 * vel, t + 0.003);
  g.gain.setTargetAtTime(0, t + 0.02, o.len ?? 0.2);
  os.connect(g);
  g.connect(out);
  const n = noiseSrc(R, t, t + 0.3);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.5 * vel, t);
  ng.gain.setTargetAtTime(0, t, 0.025);
  n.connect(lp);
  lp.connect(ng);
  ng.connect(out);
}

// Voices are created lazily: scheduled notes are queued and their nodes are only built a fraction
// of a second before they sound (via OfflineAudioContext.suspend). Idle, not-yet-started nodes are
// surprisingly expensive in a long offline render, so this makes the render several times faster.
function at(R, t, fn) {
  if (R.sched) R.tasks.push({ t, fn });
  else fn();
}
function deferred(fn) {
  return function (R, out, t, ...rest) {
    if (R.sched) {
      R.tasks.push({ t, fn: () => fn(R, out, t, ...rest) });
      return undefined;
    }
    return fn(R, out, t, ...rest);
  };
}
const kick = deferred(kick_), snare = deferred(snare_), clap = deferred(clap_), hat = deferred(hat_), crash = deferred(crash_);
const riser = deferred(riser_), synth = deferred(synth_), padChord = deferred(padChord_), epiano = deferred(epiano_);
const pluck = deferred(pluck_), bass = deferred(bass_), taiko = deferred(taiko_);

async function runScheduled(R) {
  const ctx = R.ctx;
  const dur = ctx.length / ctx.sampleRate;
  const step = 0.5;
  const tasks = R.tasks.map((x, i) => ({ t: x.t, fn: x.fn, i })).sort((a, b) => a.t - b.t || a.i - b.i);
  let idx = 0;
  const runUntil = (lim) => {
    R.sched = false;
    try {
      while (idx < tasks.length && tasks[idx].t < lim) {
        tasks[idx].fn();
        idx++;
      }
    } finally {
      R.sched = true;
    }
  };
  runUntil(step + 0.01);
  const waits = [];
  for (let k = 1; k * step < dur - 0.02; k++) {
    const s = k * step;
    waits.push(
      ctx.suspend(s).then(() => {
        runUntil(s + step + 0.01);
        return ctx.resume();
      })
    );
  }
  const buf = await ctx.startRendering();
  await Promise.all(waits);
  return buf;
}

/* ------------------------------------------------------------------ */
/*  Final stage                                                        */
/* ------------------------------------------------------------------ */

async function renderAndFinish(arg, o = {}) {
  const buf = arg.tasks ? await runScheduled(arg) : await arg.startRendering();
  const n = buf.length, sr = buf.sampleRate;
  const chans = [];
  for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
  const fadeIn = Math.floor(sr * 0.004);
  const fadeOut = Math.floor(sr * (o.fadeOut ?? 0.05));
  let peak = 0;
  for (const d of chans) {
    for (let i = 0; i < n; i++) {
      let v = d[i];
      if (v !== v || v === Infinity || v === -Infinity) v = 0;
      if (i < fadeIn) v *= i / fadeIn;
      const k = n - 1 - i;
      if (k < fadeOut) {
        const x = k / fadeOut;
        v *= x * x * (3 - 2 * x);
      }
      d[i] = v;
      const a = v < 0 ? -v : v;
      if (a > peak) peak = a;
    }
  }
  const target = o.peak ?? 0.9;
  const sc = peak > 1e-6 ? target / peak : 1;
  for (const d of chans) for (let i = 0; i < n; i++) d[i] *= sc;
  return buf;
}

function newCtx(dur, sr) {
  const OAC = typeof OfflineAudioContext !== 'undefined' ? OfflineAudioContext : globalThis.webkitOfflineAudioContext;
  return new OAC(2, Math.ceil(dur * sr), sr);
}

/* ------------------------------------------------------------------ */
/*  1. Bright Intro Anthem  (128 bpm, C major)                         */
/* ------------------------------------------------------------------ */

async function renderIntro(sr = 44100) {
  const dur = 14;
  const ctx = newCtx(dur, sr);
  const bpm = 128, beat = 60 / bpm, step = beat / 4, bar = beat * 4;
  const R = makeRig(ctx, { delay: beat * 0.75, revTime: 2.4, revLevel: 0.5, delayLevel: 0.5, sched: true, seed: 5 });
  const drums = bus(R, { level: 1.0, rev: 0.07 });
  const bassB = bus(R, { level: 0.95 });
  const padB = bus(R, { level: 0.55, rev: 0.25 });
  const leadB = bus(R, { level: 0.8, rev: 0.28, dly: 0.34 });
  const arpB = bus(R, { level: 0.6, rev: 0.22, dly: 0.4 });
  const fxB = bus(R, { level: 0.8, rev: 0.3 });
  padB.gain.setValueAtTime(1 * 0.55, 0);
  bassB.gain.setValueAtTime(0.95, 0);
  const dropT = 2 * bar; // 3.75 s
  const hitT = 6 * bar; // 11.25 s
  const CH = { C: [60, 64, 67], G: [59, 62, 67], Am: [57, 60, 64], F: [57, 60, 65] };
  const ROOT = { C: 36, G: 43, Am: 45, F: 41 };
  // ---- build (2 bars): Am | F G
  const build = [['Am', 0, bar], ['F', bar, bar / 2], ['G', bar * 1.5, bar / 2]];
  for (const [name, t0, d] of build) {
    padChord(R, padB, t0, d, [...CH[name], CH[name][0] - 12], { fc0: 500 + t0 * 500, fc1: 500 + (t0 + d) * 1700, a: 0.3, r: 0.1, vol: 0.06 + 0.07 * (t0 / dropT) });
  }
  // arpeggio, opening up
  for (let s = 0; s < 32; s++) {
    const t = s * step;
    const name = t < bar ? 'Am' : t < bar * 1.5 ? 'F' : 'G';
    const ch = CH[name];
    const pat = [0, 1, 2, 3, 2, 1, 2, 3][s % 8];
    const m = pat === 3 ? ch[0] + 24 : ch[pat] + 12;
    const prog = s / 32;
    pluck(R, arpB, t, step * 0.9, m, 0.12 + 0.8 * prog * prog, { fc: 1200 + 6000 * prog, pan: (s % 2 ? 0.3 : -0.3) });
  }
  // hats enter at bar 1
  for (let s = 0; s < 16; s++) hat(R, drums, bar + s * step, 0.2 + 0.4 * (s / 16), false, 0);
  // snare roll in the last bar of the build
  {
    const times = [];
    for (let k = 0; k < 4; k++) times.push(bar + (k * beat) / 2);
    for (let k = 0; k < 4; k++) times.push(bar + 2 * beat + (k * beat) / 4);
    for (let k = 0; k < 8; k++) times.push(bar + 3 * beat + (k * beat) / 8);
    times.forEach((t, i) => snare(R, drums, t, 0.18 + 0.8 * (i / (times.length - 1)), { len: 0.13 }));
  }
  riser(R, fxB, 0, dropT - 0.01, { vol: 0.55, f0: 250, f1: 9500, p0: 140, p1: 2200 });
  // reverse-cymbal style swell
  at(R, bar, () => {
    const n = noiseSrc(R, bar, dropT, 3);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, bar);
    g.gain.exponentialRampToValueAtTime(0.5, dropT - 0.02);
    g.gain.linearRampToValueAtTime(0, dropT);
    n.connect(hp);
    hp.connect(g);
    g.connect(fxB);
  });
  // ---- drop (4 bars): C G Am F
  const prog = ['C', 'G', 'Am', 'F'];
  const melody = {
    C: [[0, 76, 3], [3, 79, 3], [6, 76, 2], [8, 74, 2], [10, 72, 2], [12, 76, 4]],
    G: [[0, 74, 3], [3, 79, 3], [6, 74, 2], [8, 71, 2], [10, 74, 2], [12, 79, 4]],
    Am: [[0, 72, 3], [3, 76, 3], [6, 81, 2], [8, 79, 2], [10, 76, 2], [12, 72, 2], [14, 74, 2]],
    F: [[0, 72, 2], [2, 77, 2], [4, 81, 4], [8, 79, 2], [10, 81, 2], [12, 79, 4]],
  };
  crash(R, drums, dropT, 2.4, 0.55);
  kick(R, drums, dropT, 1.1, { len: 0.55 });
  for (let b = 0; b < 4; b++) {
    const name = prog[b];
    const t0 = dropT + b * bar;
    const ch = CH[name];
    // pad / supersaw chords (sidechained)
    padChord(R, padB, t0, bar * 0.98, [...ch, ch[0] + 12, ch[1] + 12], { fc0: 5200, a: 0.02, r: 0.15, vol: 0.1, det: 14, type: 'sawtooth' });
    // lead
    for (const [s, m, len] of melody[name]) {
      const t = t0 + s * step;
      synth(R, leadB, t, len * step * 0.95, mtof(m), { type: 'sawtooth', n: 2, det: 9, vol: 0.2, a: 0.008, d: 0.15, s: 0.7, r: 0.16, fc: 4200, fenv: 1.6, fdec: 0.2, vib: true });
      synth(R, leadB, t, len * step * 0.95, mtof(m), { type: 'square', n: 1, vol: 0.07, a: 0.01, d: 0.1, s: 0.6, r: 0.12, fc: 2400, mult: 0.5 });
    }
    for (let s = 0; s < 16; s++) {
      const t = t0 + s * step;
      if (s % 4 === 0) {
        kick(R, drums, t, 1.0);
        duck(padB.gain, t, 0.12, beat * 0.78, 0.55);
        duck(bassB.gain, t, 0.35, beat * 0.5, 0.95);
      }
      if (s === 4 || s === 12) clap(R, drums, t, 0.85);
      if (s % 4 === 2) hat(R, drums, t, 0.7, true, 0.2);
      else if (s % 2 === 1) hat(R, drums, t, 0.28, false, -0.2);
      else if (s % 4 === 0) hat(R, drums, t, 0.18, false, 0);
      // off-beat bass
      if (s % 4 === 2) bass(R, bassB, t, step * 1.7, ROOT[name], 0.9, { fc: 700, fenv: 3 });
      if (s === 15 && (b === 1 || b === 3)) bass(R, bassB, t, step * 0.9, ROOT[name] + 12, 0.7);
      // sparkly 16th arp
      const pat = [0, 1, 2, 1][s % 4];
      pluck(R, arpB, t, step * 0.8, ch[pat] + 24, 0.2, { fc: 5200, pan: s % 2 ? 0.45 : -0.45 });
    }
  }
  // ---- final hit
  {
    const t = hitT;
    kick(R, drums, t, 1.15, { len: 0.7 });
    clap(R, drums, t, 0.9);
    crash(R, drums, t, 2.8, 0.7);
    padChord(R, padB, t, 0.5, [48, 52, 55, 60, 64, 67, 72, 76], { fc0: 7500, a: 0.01, r: 1.9, vol: 0.13, det: 16, width: 0.8 });
    synth(R, fxB, t, 0.4, mtof(84), { type: 'sawtooth', n: 2, det: 8, vol: 0.17, a: 0.005, d: 0.3, s: 0.4, r: 1.6, fc: 5000, vib: true });
    synth(R, fxB, t, 0.3, mtof(88), { type: 'triangle', n: 1, vol: 0.12, a: 0.005, d: 0.3, s: 0.3, r: 1.4, fc: 7000 });
    at(R, t, () => {
      const sub = osc(R, 'sine', mtof(36), t, t + 2.4);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0, t);
      sg.gain.linearRampToValueAtTime(0.5, t + 0.005);
      sg.gain.setTargetAtTime(0, t + 0.5, 0.4);
      sub.connect(sg);
      sg.connect(bassB);
      // boom
      const bo = osc(R, 'sine', 90, t, t + 2);
      bo.frequency.exponentialRampToValueAtTime(30, t + 1.2);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.6, t);
      bg.gain.setTargetAtTime(0, t + 0.05, 0.4);
      bo.connect(bg);
      bg.connect(bassB);
    });
  }
  return renderAndFinish(R, { fadeOut: 0.5, peak: 0.9 });
}

/* ------------------------------------------------------------------ */
/*  2. Golden Hour Drift  (96 bpm, C major, lofi / laid back)          */
/* ------------------------------------------------------------------ */

async function renderChill(sr = 44100) {
  const dur = 32;
  const ctx = newCtx(dur, sr);
  const bpm = 96, beat = 60 / bpm, step = beat / 4, bar = beat * 4; // 2.5 s per bar
  const R = makeRig(ctx, { delay: beat * 0.75, fb: 0.55, delayLevel: 0.4, revTime: 2.0, revLevel: 0.5, sched: true, seed: 11, thr: -18, ratio: 2.5 });
  const drums = bus(R, { level: 0.9, rev: 0.1 });
  const bassB = bus(R, { level: 0.9 });
  const keys = bus(R, { level: 0.8, rev: 0.25, dly: 0.12 });
  const padB = bus(R, { level: 0.5, rev: 0.3 });
  const mel = bus(R, { level: 0.65, rev: 0.3, dly: 0.35 });
  const hissB = bus(R, { level: 0.012 });
  // vinyl hiss
  {
    const n = noiseSrc(R, 0, dur + 0.1);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 5000;
    f.Q.value = 0.4;
    n.connect(f);
    f.connect(hissB);
  }
  const swing = (s) => (s % 2 ? step * 0.34 : 0); // laid-back swung 16ths
  // I vi ii V (Cmaj9 Am9 Dm9 G13), rootless voicings
  const VO = [[55, 59, 62, 64], [55, 60, 64, 71], [60, 64, 65, 69], [59, 62, 64, 65]];
  const BR = [36, 33, 38, 31 + 12]; // C2 A1 D2 G2
  const BN = [[36, 43], [33, 40], [38, 45], [43, 41]]; // alternate root / fifth-ish
  const MEL = [
    [[0, 76, 3], [4, 79, 2], [6, 81, 4], [11, 79, 2], [13, 76, 3]],
    [[0, 72, 3], [3, 76, 2], [6, 81, 6], [13, 79, 3]],
    [[0, 74, 2], [2, 77, 2], [4, 81, 4], [10, 79, 2], [12, 76, 4]],
    [[0, 74, 3], [3, 76, 1], [4, 79, 5], [10, 76, 2], [12, 74, 4]],
  ];
  const nBars = 12;
  for (let b = 0; b < nBars; b++) {
    const t0 = b * bar;
    const ci = b % 4;
    const section = b < 2 ? 0 : b < 4 ? 1 : b < 8 ? 2 : 3;
    const last = b === nBars - 1;
    // pad (soft, wide)
    padChord(R, padB, t0, bar * 0.99, [...VO[ci].map((m) => m - 12), VO[ci][3]], { fc0: 900, a: 0.7, r: 0.8, vol: 0.11, det: 9, width: 0.7 });
    // e-piano comping: chord on 1, syncopated stabs
    const stabs = section === 0 ? [[0, 4.6]] : [[0, 3.2], [7, 1], [10, 1.2], [13, 0.8]];
    for (const [s, len] of stabs) {
      const t = t0 + s * step + swing(s);
      VO[ci].forEach((m, k) => epiano(R, keys, t + k * 0.012, len * step * 1.5, m, 0.5 + 0.12 * (s === 0), (k - 1.5) * 0.18));
    }
    // soft arpeggio ghost notes in intro
    if (section === 0) {
      for (let s = 2; s < 16; s += 4) epiano(R, keys, t0 + s * step, step * 3, VO[ci][s % 4] + 12, 0.22, 0.3);
    }
    // drums
    if (section >= 1 && !last) {
      for (let s = 0; s < 16; s++) {
        const t = t0 + s * step + swing(s);
        if (s % 2 === 0) hat(R, drums, t, s % 4 === 0 ? 0.32 : 0.2, false, 0.15);
        else if (section >= 2 && (s === 7 || s === 15)) hat(R, drums, t, 0.1, false, -0.15);
        if (s === 14 && section >= 2) hat(R, drums, t, 0.36, true, 0.1);
      }
    }
    if (section >= 2 && !last) {
      const ks = b % 2 ? [0, 7, 10] : [0, 10];
      for (const s of ks) {
        const t = t0 + s * step + swing(s);
        kick(R, drums, t, 0.85, { f0: 120, f1: 50, len: 0.4 });
        duck(padB.gain, t, 0.6, 0.3, 0.5);
      }
      for (const s of [4, 12]) {
        const t = t0 + s * step;
        snare(R, drums, t, 0.45, { fc: 1800, len: 0.14 });
        if (s === 12) snare(R, drums, t + step * 1.9, 0.12, { len: 0.06 });
      }
    } else if (section === 1) {
      for (const s of [0, 10]) {
        kick(R, drums, t0 + s * step + swing(s), 0.65, { f0: 110, f1: 52, len: 0.35 });
      }
    }
    // bass
    if (section >= 2 && !last) {
      const [r, f] = BN[ci];
      bass(R, bassB, t0, beat * 1.4, r, 0.75, { type: 'triangle', fc: 380, fenv: 2.2, sub: 0.9, s: 0.75, d: 0.5, r: 0.15 });
      bass(R, bassB, t0 + 7 * step + swing(7), beat * 0.6, f, 0.55, { type: 'triangle', fc: 380, fenv: 2, sub: 0.8, r: 0.1 });
      bass(R, bassB, t0 + 10 * step + swing(10), beat * 1.1, r, 0.65, { type: 'triangle', fc: 380, fenv: 2.2, sub: 0.9, r: 0.12 });
      if (b % 4 === 3) bass(R, bassB, t0 + 14 * step, beat * 0.5, r + 2, 0.5, { type: 'triangle', fc: 380, sub: 0.7 });
    } else if (section === 1) {
      bass(R, bassB, t0, bar * 0.7, BR[ci], 0.55, { type: 'sine', fc: 300, fenv: 1.2, sub: 0.2, s: 0.8, d: 0.8, r: 0.3 });
    }
    // melody: pentatonic pluck, from bar 4
    if (section >= 2 && !last) {
      const phrase = MEL[ci];
      for (const [s, m, len] of phrase) {
        if (section === 2 && b % 2 === 1 && s > 8) continue; // leave space in the first run
        const t = t0 + s * step + swing(s);
        pluck(R, mel, t, len * step, m, 0.62, { d: 0.4, r: 0.25, fc: 2800, pan: 0.15 });
        if (section === 3) pluck(R, mel, t, len * step, m + 12 - (ci === 0 ? 0 : 0), 0.2, { d: 0.25, r: 0.2, fc: 4200, type: 'sine', pan: -0.2 });
      }
    }
    // final bar: one long chord with melody tag
    if (last) {
      VO[0].forEach((m, k) => epiano(R, keys, t0 + k * 0.02, bar * 0.8, m, 0.6, (k - 1.5) * 0.2));
      pluck(R, mel, t0 + 0.04, beat * 2, 76, 0.6, { d: 0.8, r: 0.5, fc: 3000 });
      pluck(R, mel, t0 + beat * 1.5, beat * 2, 79, 0.5, { d: 0.9, r: 0.6, fc: 3000 });
      bass(R, bassB, t0, beat * 2.5, 36, 0.7, { type: 'triangle', fc: 380, sub: 0.9, r: 0.6, d: 1 });
    }
  }
  // soft ending tail chord for the remaining 2 s
  VO[0].forEach((m, k) => epiano(R, keys, nBars * bar + 0.02 * k, 1.2, m, 0.34, (k - 1.5) * 0.2));
  return renderAndFinish(R, { fadeOut: 1.0, peak: 0.88 });
}

/* ------------------------------------------------------------------ */
/*  3. Cinematic Rise  (80 bpm, D minor -> D major)                    */
/* ------------------------------------------------------------------ */

async function renderCinematic(sr = 44100) {
  const dur = 24;
  const ctx = newCtx(dur, sr);
  const bpm = 80, beat = 60 / bpm, bar = beat * 4; // 3 s per bar
  const R = makeRig(ctx, { delay: beat * 0.75, fb: 0.5, delayLevel: 0.35, revTime: 3.8, revDecay: 4.2, revLevel: 0.7, sched: true, seed: 17, thr: -10, ratio: 2.2 });
  const lowB = bus(R, { level: 0.9, rev: 0.12 });
  const strB = bus(R, { level: 0.65, rev: 0.45 });
  const hornB = bus(R, { level: 0.55, rev: 0.4, dly: 0.2 });
  const drumB = bus(R, { level: 1, rev: 0.35 });
  const fxB = bus(R, { level: 0.8, rev: 0.5 });
  const finalT = 7 * bar; // 21 s
  // drone: D1 + D2 with slow swell, slightly detuned saws through a moving lowpass
  {
    const t0 = 0, end = finalT + 0.3;
    for (const [m, v] of [[26, 0.34], [38, 0.18], [45, 0.1]]) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(v * 0.45, 3);
      g.gain.linearRampToValueAtTime(v, 12);
      g.gain.linearRampToValueAtTime(v * 1.1, finalT - 0.05);
      g.gain.setTargetAtTime(0, finalT - 0.02, 0.05);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(120, 0);
      f.frequency.exponentialRampToValueAtTime(1400, finalT - 1);
      for (const d of [-7, 7]) {
        const o = osc(R, 'sawtooth', mtof(m), t0, end, d);
        o.connect(f);
      }
      f.connect(g);
      g.connect(lowB);
    }
  }
  // eerie high tone with wobble (bars 0-1)
  {
    const o = osc(R, 'sine', mtof(93), 0.5, 7);
    R.vib.connect(o.detune);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, 0.5);
    g.gain.linearRampToValueAtTime(0.03, 3);
    g.gain.linearRampToValueAtTime(0, 6.5);
    o.connect(g);
    g.connect(fxB);
    const o2 = osc(R, 'sine', mtof(92) * 1.012, 1.5, 7);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0, 1.5);
    g2.gain.linearRampToValueAtTime(0.025, 4);
    g2.gain.linearRampToValueAtTime(0, 6.8);
    o2.connect(g2);
    g2.connect(fxB);
  }
  // strings progression
  const PR = [
    { n: [50, 53, 57, 62, 65], bass: 38 }, // Dm
    { n: [46, 50, 53, 58, 62], bass: 34 }, // Bb
    { n: [43, 46, 50, 55, 58], bass: 31 }, // Gm
    { n: [45, 49, 52, 57, 61], bass: 33 }, // A (major, the dominant)
  ];
  // bars 0-1: thin, only the low strings and sparse; bars 2-5: full
  for (let b = 0; b < 6; b++) {
    const c = PR[b % 4];
    const t0 = b * bar;
    const lvl = [0.22, 0.3, 0.5, 0.55, 0.8, 0.85][b];
    const notes = b < 2 ? c.n.slice(0, 3) : c.n;
    padChord(R, strB, t0, bar * 1.02, notes, {
      type: 'sawtooth', a: b < 2 ? 1.6 : 1.1, r: 1.2, vol: 0.12 * lvl, det: 13, vib: true, width: 0.85,
      fc0: b < 2 ? 500 : 900 + 400 * b, fc1: b < 2 ? 1200 : 2800 + 500 * b, fdur: bar * 0.9, fq: 0.6,
    });
    if (b >= 2) padChord(R, strB, t0, bar * 1.02, notes.map((m) => m + 12), { type: 'sawtooth', a: 1.4, r: 1.2, vol: 0.07 * lvl, det: 15, vib: true, width: 0.95, fc0: 1100, fc1: 4200, fdur: bar * 0.9 });
    // cellos / low line
    synth(R, lowB, t0, bar * 0.98, mtof(c.bass), { type: 'sawtooth', n: 2, det: 6, vol: 0.2 * (0.35 + 0.65 * lvl), a: 0.5, d: 0.6, s: 0.85, r: 0.6, fc: 520, sub: 0.8, vib: true });
  }
  // bar 6: dominant swell (A major with a suspended D) rising into the finale
  {
    const t0 = 6 * bar;
    padChord(R, strB, t0, bar * 1.0, [45, 52, 57, 62, 64, 69], { type: 'sawtooth', a: 1.6, r: 0.1, vol: 0.19, det: 14, vib: true, width: 0.95, fc0: 1500, fc1: 7500, fdur: bar });
    synth(R, lowB, t0, bar, mtof(33), { type: 'sawtooth', n: 2, det: 6, vol: 0.22, a: 0.6, d: 0.6, s: 0.95, r: 0.05, fc: 600, sub: 0.9 });
  }
  // horn theme (bars 4-6): D4 F4 A4 | Bb4 A4 F4 | C#5 E5
  const horn = [
    [4, 0, 62, 2], [4, 2, 65, 1], [4, 3, 69, 1],
    [5, 0, 70, 2], [5, 2, 69, 1], [5, 3, 65, 1],
    [6, 0, 73, 2], [6, 2, 76, 2],
  ];
  for (const [bb, bt, m, len] of horn) {
    const t = bb * bar + bt * beat;
    const d = len * beat * 0.97;
    for (const mult of [1, 2]) {
      synth(R, hornB, t, d, mtof(m) * mult, { type: 'sawtooth', n: 2, det: 7, vol: mult === 1 ? 0.16 : 0.07, a: 0.09, d: 0.25, s: 0.85, r: 0.3, fc: 1900, fenv: 0.6, fdec: 0.5, vib: true });
    }
  }
  // drums: taiko hits (quarter-note pulse grows)
  const hits = [];
  hits.push([0, 3, 0.4], [1, 0, 0.5], [1, 2, 0.45], [1, 3.5, 0.35]); // sparse low hits in the first rise
  for (let b = 2; b < 4; b++) for (let k = 0; k < 4; k++) hits.push([b, k, k === 0 ? 0.6 : 0.34]);
  for (let b = 4; b < 6; b++) for (let k = 0; k < 8; k++) hits.push([b, k / 2, k % 2 === 0 ? (k === 0 ? 0.8 : 0.55) : 0.32]);
  for (const [b, k, v] of hits) {
    const t = b * bar + k * beat;
    if (t > 0.1 && t < finalT) taiko(R, drumB, t, v, { f: 70 + (b >= 4 ? 4 : 0), len: b >= 4 ? 0.16 : 0.22 });
  }
  // snare roll + riser through bar 6
  {
    const t0 = 6 * bar;
    const times = [];
    for (let k = 0; k < 8; k++) times.push(t0 + k * (beat / 2));
    for (let k = 0; k < 8; k++) times.push(t0 + 4 * beat + (k * beat) / 4);
    for (let k = 0; k < 8; k++) times.push(t0 + 6 * beat + (k * beat) / 8);
    times.forEach((t, i) => {
      snare(R, drumB, t, 0.1 + 0.9 * (i / (times.length - 1)), { len: 0.18, fc: 1700 });
      if (i % 2 === 0) taiko(R, drumB, t, 0.3 + 0.5 * (i / times.length), { f: 74, len: 0.1 });
    });
    riser(R, fxB, 5.0 * bar, finalT - 0.01, { vol: 0.6, f0: 200, f1: 11000, p0: 80, p1: 1500, q: 1.2 });
    // cymbal swell
    at(R, t0, () => {
      const n = noiseSrc(R, t0, finalT, 5);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 4000;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.6, finalT - 0.03);
      g.gain.linearRampToValueAtTime(0, finalT);
      n.connect(hp);
      hp.connect(g);
      g.connect(fxB);
    });
  }
  // finale: D major
  {
    const t = finalT;
    kick(R, drumB, t, 1.4, { len: 0.9, f0: 120, f1: 36 });
    taiko(R, drumB, t, 1.0, { f: 62, len: 0.45 });
    taiko(R, drumB, t + beat * 0.5, 0.8, { f: 66, len: 0.3 });
    crash(R, drumB, t, 3.2, 0.95);
    snare(R, drumB, t, 0.9, { len: 0.3 });
    padChord(R, strB, t, 0.9, [50, 57, 62, 66, 69, 74, 78], { type: 'sawtooth', a: 0.03, r: 2.4, vol: 0.26, det: 14, vib: true, width: 0.95, fc0: 6500 });
    padChord(R, strB, t, 0.9, [38, 45, 50, 57], { type: 'sawtooth', a: 0.03, r: 2.2, vol: 0.2, det: 9, fc0: 1600, width: 0.4 });
    for (const [m, dly] of [[74, 0], [78, 0.0], [81, 0.0], [86, 0.0]]) {
      synth(R, hornB, t + dly, 1.0, mtof(m), { type: 'sawtooth', n: 2, det: 8, vol: m === 86 ? 0.11 : 0.16, a: 0.03, d: 0.4, s: 0.7, r: 2.0, fc: 3800, vib: true });
    }
    at(R, t, () => {
      const sub = osc(R, 'sine', mtof(26), t, t + 3);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0, t);
      sg.gain.linearRampToValueAtTime(0.7, t + 0.01);
      sg.gain.setTargetAtTime(0, t + 0.6, 0.6);
      sub.connect(sg);
      sg.connect(lowB);
      const bo = osc(R, 'sine', 80, t, t + 2.5);
      bo.frequency.exponentialRampToValueAtTime(28, t + 1.5);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.7, t);
      bg.gain.setTargetAtTime(0, t + 0.05, 0.5);
      bo.connect(bg);
      bg.connect(lowB);
    });
  }
  return renderAndFinish(R, { fadeOut: 0.8, peak: 0.9 });
}

/* ------------------------------------------------------------------ */
/*  4. Playful Funk Jam  (108 bpm, E dorian)                           */
/* ------------------------------------------------------------------ */

async function renderFunk(sr = 44100) {
  const dur = 20;
  const ctx = newCtx(dur, sr);
  const bpm = 108, beat = 60 / bpm, step = beat / 4, bar = beat * 4; // 2.22 s per bar
  const R = makeRig(ctx, { delay: beat * 0.75, fb: 0.4, delayLevel: 0.3, revTime: 1.2, revDecay: 6, revLevel: 0.3, sched: true, seed: 23, thr: -15, ratio: 3.5 });
  const drums = bus(R, { level: 1, rev: 0.06 });
  const bassB = bus(R, { level: 0.95 });
  const gtr = bus(R, { level: 0.55, rev: 0.12, dly: 0.2 });
  const lead = bus(R, { level: 0.55, rev: 0.18, dly: 0.25 });
  const perc = bus(R, { level: 0.5, rev: 0.1 });
  const nBars = 8;
  const finalT = nBars * bar;
  // chord voicings (rootless): Em9, A13, Cmaj7#11-ish, B7#9
  const CH = {
    Em: [55, 59, 62, 66],
    A: [55, 61, 66, 71],
    C: [55, 59, 64, 66],
    B: [57, 63, 66, 70],
  };
  const progBar = ['Em', 'Em', 'A', 'A', 'Em', 'Em', 'C', 'B'];
  const BASS = {
    Em: [[0, 40, 2], [3, 52, 1], [5, 43, 1], [6, 45, 1], [7, 40, 1], [10, 50, 1], [11, 47, 1], [12, 45, 2], [15, 43, 1]],
    A: [[0, 45, 2], [3, 57, 1], [5, 52, 1], [6, 55, 1], [7, 45, 1], [10, 49, 1], [11, 52, 1], [12, 55, 2], [15, 49, 1]],
    C: [[0, 36, 2], [3, 48, 1], [5, 43, 1], [6, 40, 1], [7, 36, 1], [10, 43, 1], [11, 47, 1], [12, 48, 2], [15, 47, 1]],
    B: [[0, 47, 2], [3, 59, 1], [5, 54, 1], [6, 51, 1], [7, 47, 1], [10, 50, 1], [11, 51, 1], [12, 54, 2], [14, 57, 1], [15, 59, 1]],
  };
  const STAB = [2, 3, 6, 9, 11, 14];
  // lead riff (bars 4-7): E dorian
  const RIFF = [
    [[0, 64, 1], [2, 67, 1], [3, 69, 1], [5, 71, 2], [8, 69, 1], [10, 67, 1], [12, 64, 3]],
    [[0, 69, 1], [2, 71, 1], [3, 74, 1], [5, 76, 2], [8, 74, 1], [10, 71, 1], [12, 69, 3]],
  ];
  for (let b = 0; b < nBars; b++) {
    const t0 = b * bar;
    const name = progBar[b];
    const fill = b === 3 || b === 7;
    // ---- drums
    for (let s = 0; s < 16; s++) {
      const t = t0 + s * step;
      const hv = [0.5, 0.18, 0.32, 0.18, 0.5, 0.18, 0.32, 0.22, 0.5, 0.18, 0.32, 0.18, 0.5, 0.18, 0.3, 0.22][s];
      if (!(fill && s >= 12)) {
        if (s === 14 && !fill) hat(R, drums, t, 0.55, true, 0.2);
        else hat(R, drums, t, hv, false, s % 2 ? -0.2 : 0.2);
      }
      if (s === 0 || s === 7 || s === 10) {
        kick(R, drums, t, s === 0 ? 1.0 : 0.85, { f0: 150, f1: 52, len: 0.32 });
        duck(gtr.gain, t, 0.7, 0.12, 0.55);
      }
      if (s === 4 || s === 12) {
        if (!(fill && s === 12)) snare(R, drums, t, 0.9, { fc: 2400, len: 0.15 });
      }
      if (s === 9 || s === 15) snare(R, drums, t, 0.2, { fc: 2000, len: 0.07 });
    }
    if (fill) {
      for (let k = 0; k < 8; k++) {
        const t = t0 + 12 * step + k * (step / 2);
        snare(R, drums, t, 0.45 + 0.07 * k, { len: 0.1, fc: 2000 - k * 80 });
      }
    }
    if (b === 0) crash(R, drums, t0, 1.2, 0.25);
    // ---- bass
    for (const [s, m, len] of BASS[name]) {
      const t = t0 + s * step;
      const pop = m >= (name === 'Em' ? 52 : 55);
      bass(R, bassB, t, len * step * 0.85, m, pop ? 0.6 : 0.9, {
        type: 'sawtooth', fc: pop ? 1500 : 650, fq: 3, fenv: pop ? 1.6 : 3.4, fdec: 0.07, d: 0.18, s: 0.45, r: 0.05, sub: pop ? 0.2 : 0.9,
      });
    }
    // ---- wah-chord stabs (from bar 1 on, a little busier later)
    if (b >= 1 && !(b === nBars - 1 && false)) {
      const notes = CH[name];
      for (const s of STAB) {
        if (b < 4 && (s === 9 || s === 14) && b % 2 === 0) continue;
        const t = t0 + s * step;
        const acc = s === 2 || s === 11 ? 1 : 0.7;
        at(R, t, () => notes.forEach((m, k) => {
          const ctx2 = ctx;
          const f = ctx2.createBiquadFilter();
          f.type = 'bandpass';
          f.Q.value = 3.2;
          const fc = 600 + (k % 2) * 0;
          f.frequency.setValueAtTime(420, t);
          f.frequency.exponentialRampToValueAtTime(2300, t + 0.045);
          f.frequency.exponentialRampToValueAtTime(700, t + 0.15);
          const g = ctx2.createGain();
          const end = env(g.gain, t, 0.002, 0.07, 0.25, 0.09, 0.05, 0.2 * acc);
          const o1 = osc(R, 'sawtooth', mtof(m), t, end, -5);
          const o2 = osc(R, 'square', mtof(m), t, end, 5);
          o1.connect(f);
          o2.connect(f);
          f.connect(g);
          panTo(R, g, gtr, ((k % 2) - 0.5) * 1.3);
        }));
      }
    }
    // ---- lead riff + cowbell (bars 4-7)
    if (b >= 4) {
      const riff = RIFF[b % 2];
      if (b < 7) {
        for (const [s, m, len] of riff) {
          const t = t0 + s * step;
          synth(R, lead, t, len * step * 0.9, mtof(m), { type: 'square', n: 2, det: 6, vol: 0.14, a: 0.006, d: 0.1, s: 0.6, r: 0.08, fc: 1700, fenv: 2.2, fdec: 0.12, fq: 2.4, vib: len > 2 });
        }
      }
      for (let s = 0; s < 16; s += 2) {
        if (s % 4 === 2 || b >= 6) {
          const t = t0 + s * step;
          at(R, t, () => {
          const g = ctx.createGain();
          const o1 = osc(R, 'square', 587, t, t + 0.25);
          const o2 = osc(R, 'square', 845, t, t + 0.25);
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 800;
          bp.Q.value = 1.2;
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.12, t + 0.002);
          g.gain.setTargetAtTime(0, t + 0.004, 0.035);
          o1.connect(bp);
          o2.connect(bp);
          bp.connect(g);
          const pp = ctx.createStereoPanner();
          pp.pan.value = s % 4 === 2 ? 0.5 : -0.5;
          g.connect(pp);
          pp.connect(perc);
          });
        }
      }
    }
    // shaker
    if (b >= 2) {
      for (let s = 1; s < 16; s += 2) hat(R, perc, t0 + s * step + step * 0.02, 0.22, false, -0.4);
    }
  }
  // ---- final hit
  {
    const t = finalT;
    kick(R, drums, t, 1.1, { f0: 150, f1: 48, len: 0.5 });
    snare(R, drums, t, 1.0, { len: 0.3 });
    crash(R, drums, t, 2.2, 0.5);
    for (const m of [52, 55, 59, 62, 66]) {
      synth(R, gtr, t, 0.35, mtof(m), { type: 'sawtooth', n: 2, det: 8, vol: 0.14, a: 0.004, d: 0.2, s: 0.3, r: 1.2, fc: 2600, fenv: 2, fdec: 0.15 });
    }
    bass(R, bassB, t, 1.2, 40, 1.0, { type: 'sawtooth', fc: 600, fenv: 3, s: 0.5, d: 0.8, r: 0.3, sub: 1 });
    synth(R, lead, t + 0.0, 0.4, mtof(76), { type: 'square', n: 2, det: 6, vol: 0.12, a: 0.005, d: 0.3, s: 0.4, r: 1.0, fc: 2200, vib: true });
  }
  return renderAndFinish(R, { fadeOut: 0.6, peak: 0.9 });
}

/* ------------------------------------------------------------------ */
/*  SFX                                                                */
/* ------------------------------------------------------------------ */

async function renderWhoosh(sr = 44100) {
  const dur = 1.2;
  const ctx = newCtx(dur, sr);
  const R = makeRig(ctx, { revTime: 1.0, revLevel: 0.25, seed: 31 });
  const out = bus(R, { level: 1, rev: 0.3 });
  const n = noiseSrc(R, 0, dur);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.3;
  bp.frequency.setValueAtTime(220, 0);
  bp.frequency.exponentialRampToValueAtTime(5200, 0.55);
  bp.frequency.exponentialRampToValueAtTime(700, 1.15);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, 0);
  g.gain.exponentialRampToValueAtTime(1, 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, 1.15);
  const p = ctx.createStereoPanner();
  p.pan.setValueAtTime(-0.85, 0);
  p.pan.linearRampToValueAtTime(0.85, 1.1);
  n.connect(bp);
  bp.connect(g);
  g.connect(p);
  p.connect(out);
  // low body
  const n2 = noiseSrc(R, 0, dur, 1);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(300, 0);
  lp.frequency.exponentialRampToValueAtTime(1800, 0.5);
  lp.frequency.exponentialRampToValueAtTime(200, 1.1);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.0001, 0);
  g2.gain.exponentialRampToValueAtTime(0.5, 0.5);
  g2.gain.exponentialRampToValueAtTime(0.0001, 1.1);
  n2.connect(lp);
  lp.connect(g2);
  g2.connect(out);
  return renderAndFinish(ctx, { fadeOut: 0.08, peak: 0.85 });
}

async function renderImpact(sr = 44100) {
  const dur = 2.5;
  const ctx = newCtx(dur, sr);
  const R = makeRig(ctx, { revTime: 2.2, revDecay: 4, revLevel: 0.8, seed: 37, thr: -12 });
  const out = bus(R, { level: 1, rev: 0.55 });
  const dry = bus(R, { level: 1 });
  // sub boom
  const o = osc(R, 'sine', 95, 0, dur);
  o.frequency.exponentialRampToValueAtTime(30, 1.1);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, 0);
  g.gain.linearRampToValueAtTime(1, 0.004);
  g.gain.setTargetAtTime(0, 0.05, 0.42);
  o.connect(g);
  g.connect(dry);
  // body thump
  kick(R, dry, 0, 1.1, { f0: 200, f1: 42, len: 0.8 });
  // noise burst
  const n = noiseSrc(R, 0, 1.6);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(7000, 0);
  lp.frequency.exponentialRampToValueAtTime(160, 1.0);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.0, 0);
  ng.gain.linearRampToValueAtTime(0.9, 0.003);
  ng.gain.setTargetAtTime(0, 0.01, 0.2);
  n.connect(lp);
  lp.connect(ng);
  ng.connect(out);
  // dark metallic ring
  for (const [m, v] of [[38, 0.2], [45, 0.14], [50, 0.1], [57, 0.08]]) {
    const os = osc(R, 'sawtooth', mtof(m), 0, 2.4, (m % 3) * 4 - 4);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(2500, 0);
    f.frequency.exponentialRampToValueAtTime(250, 1.2);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0, 0);
    og.gain.linearRampToValueAtTime(v, 0.006);
    og.gain.setTargetAtTime(0, 0.03, 0.5);
    os.connect(f);
    f.connect(og);
    og.connect(out);
  }
  return renderAndFinish(ctx, { fadeOut: 0.3, peak: 0.92 });
}

async function renderRiser(sr = 44100) {
  const dur = 4;
  const ctx = newCtx(dur, sr);
  const R = makeRig(ctx, { revTime: 1.4, revLevel: 0.3, seed: 41 });
  const out = bus(R, { level: 1, rev: 0.25 });
  riser(R, out, 0.0, 3.85, { vol: 0.9, f0: 180, f1: 11000, p0: 90, p1: 2600, q: 1.1 });
  // second tonal layer: fifths climbing
  for (const [m0, m1, v] of [[45, 81, 0.07], [52, 88, 0.05]]) {
    const o = osc(R, 'triangle', mtof(m0), 0, 3.9);
    o.frequency.exponentialRampToValueAtTime(mtof(m1), 3.85);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, 0);
    g.gain.exponentialRampToValueAtTime(v, 3.8);
    g.gain.linearRampToValueAtTime(0, 3.88);
    o.connect(g);
    g.connect(out);
  }
  // tremolo-ish pulse via fast noise gating
  const n = noiseSrc(R, 0, 3.9, 2);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 6000;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, 0);
  g.gain.exponentialRampToValueAtTime(0.4, 3.8);
  g.gain.linearRampToValueAtTime(0, 3.9);
  n.connect(hp);
  hp.connect(g);
  g.connect(out);
  return renderAndFinish(ctx, { fadeOut: 0.12, peak: 0.88 });
}

async function renderClick(sr = 44100) {
  const dur = 0.3;
  const ctx = newCtx(dur, sr);
  const R = makeRig(ctx, { revTime: 0.4, revLevel: 0.15, seed: 43 });
  const out = bus(R, { level: 1, rev: 0.12 });
  const o = osc(R, 'sine', 2400, 0, 0.1);
  o.frequency.exponentialRampToValueAtTime(1500, 0.03);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, 0);
  g.gain.linearRampToValueAtTime(0.7, 0.001);
  g.gain.setTargetAtTime(0, 0.002, 0.008);
  o.connect(g);
  g.connect(out);
  const o2 = osc(R, 'triangle', 620, 0, 0.12);
  o2.frequency.exponentialRampToValueAtTime(380, 0.05);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0, 0);
  g2.gain.linearRampToValueAtTime(0.6, 0.001);
  g2.gain.setTargetAtTime(0, 0.004, 0.018);
  o2.connect(g2);
  g2.connect(out);
  const n = noiseSrc(R, 0, 0.05);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 5000;
  bp.Q.value = 1.4;
  const g3 = ctx.createGain();
  g3.gain.setValueAtTime(0.5, 0);
  g3.gain.setTargetAtTime(0, 0, 0.004);
  n.connect(bp);
  bp.connect(g3);
  g3.connect(out);
  return renderAndFinish(ctx, { fadeOut: 0.05, peak: 0.8 });
}

async function renderSparkle(sr = 44100) {
  const dur = 1.5;
  const ctx = newCtx(dur, sr);
  const R = makeRig(ctx, { delay: 0.17, fb: 0.5, delayLevel: 0.5, revTime: 1.6, revLevel: 0.6, seed: 47 });
  const out = bus(R, { level: 1, rev: 0.4, dly: 0.35 });
  const r = mulberry32(777);
  const scale = [84, 86, 88, 91, 93, 96, 98, 100]; // C major pentatonic-ish, high register
  const N = 18;
  for (let i = 0; i < N; i++) {
    const t = 0.02 + Math.pow(i / N, 1.15) * 0.8 + r() * 0.03;
    const m = scale[Math.floor(r() * scale.length)];
    const f = mtof(m);
    const o = osc(R, 'sine', f, t, t + 0.9);
    const o2 = osc(R, 'sine', f * 2.76, t, t + 0.4);
    const g = ctx.createGain();
    const v = 0.22 * (1 - i / N * 0.4);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.002);
    g.gain.setTargetAtTime(0, t + 0.004, 0.1 + r() * 0.08);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(v * 0.35, t);
    g2.gain.setTargetAtTime(0, t, 0.03);
    o.connect(g);
    o2.connect(g2);
    const p = ctx.createStereoPanner();
    p.pan.value = r() * 1.6 - 0.8;
    g.connect(p);
    g2.connect(p);
    p.connect(out);
  }
  // airy shimmer
  const n = noiseSrc(R, 0, 1.2);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(5000, 0);
  bp.frequency.exponentialRampToValueAtTime(11000, 0.8);
  bp.Q.value = 2;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0, 0);
  ng.gain.linearRampToValueAtTime(0.1, 0.3);
  ng.gain.linearRampToValueAtTime(0, 1.1);
  n.connect(bp);
  bp.connect(ng);
  ng.connect(out);
  return renderAndFinish(ctx, { fadeOut: 0.25, peak: 0.85 });
}

async function renderStinger(sr = 44100) {
  const dur = 3;
  const ctx = newCtx(dur, sr);
  const R = makeRig(ctx, { delay: 0.25, fb: 0.45, delayLevel: 0.35, revTime: 2.4, revDecay: 4.5, revLevel: 0.7, seed: 53 });
  const dry = bus(R, { level: 1, rev: 0.12 });
  const wet = bus(R, { level: 0.9, rev: 0.45, dly: 0.25 });
  const hitT = 0.55;
  // upward whoosh into the hit
  riser(R, wet, 0, hitT - 0.005, { vol: 0.7, f0: 300, f1: 7000, p0: 220, p1: 1760, q: 1.2 });
  // hit: kick + boom + chord (C add9) + bell
  kick(R, dry, hitT, 1.1, { f0: 150, f1: 48, len: 0.7 });
  const bo = osc(R, 'sine', 80, hitT, hitT + 2);
  bo.frequency.exponentialRampToValueAtTime(32, hitT + 1);
  const bg = ctx.createGain();
  bg.gain.setValueAtTime(0.55, hitT);
  bg.gain.setTargetAtTime(0, hitT + 0.04, 0.35);
  bo.connect(bg);
  bg.connect(dry);
  padChord(R, wet, hitT, 0.35, [48, 55, 60, 64, 67, 71, 74], { fc0: 7000, a: 0.005, r: 1.8, vol: 0.12, det: 12, width: 0.85 });
  crash(R, wet, hitT, 1.8, 0.35);
  // sparkling arpeggio C E G C E G
  const arp = [72, 76, 79, 84, 88, 91];
  arp.forEach((m, i) => {
    const t = hitT + 0.06 + i * 0.065;
    const f = mtof(m);
    const o = osc(R, 'sine', f, t, t + 1.4);
    const o2 = osc(R, 'triangle', f * 2, t, t + 1.0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.003);
    g.gain.setTargetAtTime(0, t + 0.005, 0.25);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.06, t);
    g2.gain.setTargetAtTime(0, t, 0.08);
    o.connect(g);
    o2.connect(g2);
    const p = ctx.createStereoPanner();
    p.pan.value = ((i % 2) - 0.5) * 0.9;
    g.connect(p);
    g2.connect(p);
    p.connect(wet);
  });
  // singing lead tail: G5 -> C6
  synth(R, wet, hitT + 0.02, 0.5, mtof(79), { type: 'sawtooth', n: 2, det: 8, vol: 0.12, a: 0.01, d: 0.3, s: 0.4, r: 1.2, fc: 4200, vib: true });
  synth(R, wet, hitT + 0.02, 0.5, mtof(84), { type: 'triangle', n: 1, vol: 0.12, a: 0.01, d: 0.3, s: 0.4, r: 1.2, fc: 6000, vib: true });
  return renderAndFinish(ctx, { fadeOut: 0.5, peak: 0.9 });
}

/* ------------------------------------------------------------------ */
/*  Registry                                                           */
/* ------------------------------------------------------------------ */

export const MUSIC = [
  { id: 'introAnthem', name: 'Bright Intro Anthem', kind: 'music', duration: 14, bpm: 128, render: renderIntro },
  { id: 'travelChill', name: 'Golden Hour Drift', kind: 'music', duration: 32, bpm: 96, render: renderChill },
  { id: 'cinematicRise', name: 'Cinematic Rise', kind: 'music', duration: 24, bpm: 80, render: renderCinematic },
  { id: 'funkJam', name: 'Playful Funk Jam', kind: 'music', duration: 20, bpm: 108, render: renderFunk },
  { id: 'whoosh', name: 'Whoosh', kind: 'sfx', duration: 1.2, render: renderWhoosh },
  { id: 'impact', name: 'Cinematic Impact', kind: 'sfx', duration: 2.5, render: renderImpact },
  { id: 'riser', name: 'Tension Riser', kind: 'sfx', duration: 4, render: renderRiser },
  { id: 'click', name: 'UI Click', kind: 'sfx', duration: 0.3, render: renderClick },
  { id: 'sparkle', name: 'Sparkle Chime', kind: 'sfx', duration: 1.5, render: renderSparkle },
  { id: 'stinger', name: 'Logo Stinger', kind: 'sfx', duration: 3, render: renderStinger },
];

export const MUSIC_BY_ID = Object.fromEntries(MUSIC.map((m) => [m.id, m]));

const _cache = new Map();
export function renderMusic(id, sampleRate = 44100) {
  const key = id + '@' + sampleRate;
  let p = _cache.get(key);
  if (!p) {
    const m = MUSIC_BY_ID[id];
    p = m ? m.render(sampleRate) : Promise.reject(new Error('Unknown music id: ' + id));
    _cache.set(key, p);
    p.catch(() => _cache.delete(key));
  }
  return p;
}
