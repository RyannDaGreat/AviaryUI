// "Sound Design Lab" demo: lasers, impact, engine drone, glitch bells and a riser. Spectrogram candy.
import {
  rng, tick, reverb, delay, biquad, SVF, TWO_PI, normalize, fadeEdges, sawBL, whiteNoise, midiToHz, clamp, gauss, mixInto,
} from './synth.js';
import { fmTone } from './music.js';

const panGains = (p) => {
  const th = ((clamp(p, -1, 1) + 1) * Math.PI) / 4;
  return [Math.cos(th), Math.sin(th)];
};

/** One FM laser chirp rendered into L,R (additive). Exponential sweep f0 -> f1 with FM, pan moving panA -> panB. */
function laserShot(L, R, sr, t0, dur, { f0, f1, ratio = 1.5, idx0 = 4, idx1 = 0.3, panA = -0.9, panB = 0.9, gain = 0.5, decay = 0.35, grit = 0.25 }) {
  const start = Math.round(t0 * sr);
  const n = Math.round(dur * sr);
  let pc = 0, pm = 0;
  for (let i = 0; i < n; i++) {
    const j = start + i;
    if (j >= L.length) break;
    const x = i / n;
    const f = f0 * Math.pow(f1 / f0, x);
    pc += (TWO_PI * f) / sr;
    pm += (TWO_PI * f * ratio) / sr;
    const ix = idx0 + (idx1 - idx0) * x;
    let s = Math.sin(pc + ix * Math.sin(pm));
    s += grit * Math.sin(2 * pc + ix * 0.6 * Math.sin(pm * 1.01)); // brighter, slightly beating overtone
    const env = Math.min(1, i / (0.003 * sr)) * Math.exp(-x / decay) * Math.min(1, (n - i) / (0.01 * sr));
    const [gl, gr] = panGains(panA + (panB - panA) * x);
    L[j] += s * env * gain * gl * 1.2;
    R[j] += s * env * gain * gr * 1.2;
  }
}

function renderLaserClip(sr, shots, len, echo) {
  const n = Math.round(len * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  for (const s of shots) laserShot(L, R, sr, s.t, s.dur, s);
  const [oL, oR] = delay(L, R, sr, { time: echo.time, feedback: echo.fb, mix: echo.mix, tone: 3200, pingpong: true, tail: 0 });
  const [rL, rR] = reverb(oL, oR, sr, { rt60: 0.9, wet: 0.1, damp: 0.5, dry: 1 });
  fadeEdges(rL, sr, 0.002, 0.3); fadeEdges(rR, sr, 0.002, 0.3);
  return [rL, rR];
}

function renderBoom(sr, len = 5.5) {
  const n = Math.round(len * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  const r = rng(404);
  const nzL = whiteNoise(n, r), nzR = whiteNoise(n, r);
  const fl = new SVF(sr), fr = new SVF(sr);
  let ph = 0, ph2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if ((i & 7) === 0) { const fc = 180 + 7000 * Math.exp(-t / 0.12); fl.set(fc, 0.8); fr.set(fc * 1.03, 0.8); }
    const f = 34 + 150 * Math.exp(-t / 0.09) + 40 * Math.exp(-t / 0.5);
    ph += (TWO_PI * f) / sr;
    const body = Math.sin(ph + 1.2 * Math.sin(ph * 0.5)) * Math.exp(-t / 0.75);
    ph2 += (TWO_PI * 26) / sr;
    const sub = Math.sin(ph2) * Math.exp(-t / 1.8) * 0.5;
    const att = Math.min(1, t / 0.002);
    fl.process(nzL[i]); fr.process(nzR[i]);
    const crack = Math.exp(-t / 0.004) * 0.8;
    const nenv = Math.exp(-t / 0.35) * 1.3;
    L[i] = (body + sub) * att * 0.9 + fl.lp * nenv * att + nzL[i] * crack;
    R[i] = (body + sub) * att * 0.9 + fr.lp * nenv * att + nzR[i] * crack;
  }
  // saturate the transient a touch, then a long dark tail
  for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i] * 1.3); R[i] = Math.tanh(R[i] * 1.3); }
  const [rL, rR] = reverb(L, R, sr, { rt60: 4.2, wet: 0.55, damp: 0.7, dry: 1, predelay: 0.012, lowcut: 40, highcut: 4500 });
  fadeEdges(rL, sr, 0.0005, 1.2); fadeEdges(rR, sr, 0.0005, 1.2);
  return normalize([rL, rR], 0.9);
}

function renderEngine(sr, len = 18.5, revAt = 8.5) {
  const n = Math.round(len * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  const r = rng(808);
  const det = [[-0.4, -0.15, 0.1, 0.33, 0.62], [-0.55, -0.2, 0.05, 0.28, 0.5]]; // Hz offsets per channel
  const phs = [det[0].map(() => r()), det[1].map(() => r())];
  const chs = [L, R];
  const rumble = [new SVF(sr), new SVF(sr)];
  const lp = [new SVF(sr), new SVF(sr)];
  const nz = [rng(1), rng(2)];
  let wob1 = 0, wob2 = 0, drift = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const rev = 1 / (1 + Math.exp(-(t - revAt) * 2.2)); // smooth step up at the "drop"
    const settle = Math.exp(-Math.max(0, t - revAt - 1.5) / 3.0);
    const base = 41 + (rev * 16 * (0.4 + 0.6 * settle));
    drift += 0.002 * (gauss(nz[0]) - drift * 3);
    const f = base * (1 + 0.02 * Math.sin(TWO_PI * 0.13 * t) + 0.004 * drift * 10);
    wob1 += (TWO_PI * (6.2 + 3 * rev)) / sr;
    wob2 += (TWO_PI * 11.3) / sr;
    const amp = 1 - 0.22 * (0.5 + 0.5 * Math.sin(wob1)) - 0.08 * Math.sin(wob2) - 0.02;
    const cut = 260 + (240 + 700 * rev) * (0.5 + 0.5 * Math.sin(TWO_PI * t / 9.0 - 1.2)) + 800 * rev * settle;
    for (let c = 0; c < 2; c++) {
      if ((i & 15) === 0) { lp[c].set(cut * (c ? 1.07 : 1), 1.6); rumble[c].set(90, 0.7); }
      let s = 0;
      const d = det[c], p = phs[c];
      for (let v = 0; v < d.length; v++) {
        const dt = (f + d[v]) / sr;
        p[v] += dt; if (p[v] >= 1) p[v] -= 1;
        s += sawBL(p[v], dt);
      }
      s *= 0.2;
      lp[c].process(s);
      rumble[c].process((nz[c]() * 2 - 1) * 0.5);
      let y = lp[c].lp * 1.6 + rumble[c].lp * 0.7;
      // exhaust "put-put": amplitude chop gets deeper with the revs
      y *= amp;
      chs[c][i] = Math.tanh(y * 1.5) * 0.8;
    }
  }
  const [rL, rR] = reverb(L, R, sr, { rt60: 1.4, wet: 0.15, damp: 0.6, dry: 1, lowcut: 100 });
  return normalize([rL, rR], 0.7);
}

function bitcrushSection(x, from, to, hold, bits) {
  const q = Math.pow(2, bits - 1);
  let held = 0;
  for (let i = from; i < to && i < x.length; i++) {
    if ((i - from) % hold === 0) held = Math.round(x[i] * q) / q;
    x[i] = held * 0.9 + x[i] * 0.1;
  }
}

function renderBells(sr, seed, bars, tempo = 120, density = 0.75) {
  const step = 60 / tempo / 4;
  const len = bars * 16 * step + 1.5;
  const n = Math.round(len * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  const r = rng(seed);
  const scale = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84, 86]; // D minor pentatonic-ish
  const base = [1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1];
  for (let b = 0; b < bars; b++) {
    for (let s = 0; s < 16; s++) {
      let on = base[s];
      if (!on && r() < 0.12 * density) on = 1;
      if (on && r() > density + 0.2) on = 0;
      if (!on) continue;
      const m = scale[Math.floor(r() * scale.length)] + (r() < 0.2 ? 12 : 0);
      const ratio = [1.41, 2.76, 3.5, 1.5, 5.4][Math.floor(r() * 5)];
      const t = (b * 16 + s) * step;
      const pan = (r() * 2 - 1) * 0.95;
      const dec = 0.12 + r() * 0.35;
      fmTone(L, R, sr, t, dec * 4, midiToHz(m), { ratio, index: 2.5 + r() * 4, idxDecay: dec * 0.6, decay: dec, gain: 0.22 + r() * 0.1, pan });
      // a quick "tick" layer for metallic attack
      fmTone(L, R, sr, t, 0.05, midiToHz(m + 24), { ratio: 3.01, index: 5, idxDecay: 0.01, decay: 0.01, gain: 0.07, pan: -pan });
      if (r() < 0.12) { // rapid double hit (flam)
        fmTone(L, R, sr, t + step / 2, dec * 2, midiToHz(m + 7), { ratio, index: 3, idxDecay: 0.05, decay: dec * 0.6, gain: 0.16, pan: -pan });
      }
    }
  }
  // glitch: stutter repeats + bit-crushed fragments on a few beat boundaries
  const grain = Math.round(step * 2 * sr);
  for (let b = 0; b < bars; b++) {
    const slot = Math.floor(r() * 4) * 4 + 8;
    const p = Math.round((b * 16 + slot) * step * sr);
    if (b % 2 === 1 && p + grain * 4 < n) {
      for (const ch of [L, R]) {
        const g = ch.slice(p, p + grain);
        fadeEdges(g, sr, 0.002, 0.004);
        for (let k = 1; k < 4; k++) for (let i = 0; i < grain; i++) ch[p + k * grain + i] = g[i] * (1 - k * 0.12);
      }
    }
    if (b % 2 === 0) {
      const q = Math.round((b * 16 + 12) * step * sr);
      bitcrushSection(L, q, q + Math.round(step * 3 * sr), 6 + Math.floor(r() * 5), 5);
      bitcrushSection(R, q, q + Math.round(step * 3 * sr), 7 + Math.floor(r() * 5), 5);
    }
  }
  const [dL, dR] = delay(L, R, sr, { time: step * 3, feedback: 0.38, mix: 0.35, tone: 4500, pingpong: true, tail: 0.5 });
  const [rL, rR] = reverb(dL, dR, sr, { rt60: 1.6, wet: 0.2, damp: 0.4, dry: 1, width: 1 });
  const m = Math.min(rL.length, Math.round(len * sr));
  const a = rL.slice(0, m), c = rR.slice(0, m);
  fadeEdges(a, sr, 0.001, 0.4); fadeEdges(c, sr, 0.001, 0.4);
  return normalize([a, c], 0.8);
}

function renderRiser(sr, dur = 4.0, tail = 0) {
  const n = Math.round((dur + tail) * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  const r = rng(555);
  const f = [new SVF(sr), new SVF(sr)];
  const h = [new SVF(sr), new SVF(sr)];
  let pc = [0, 0], trem = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const x = Math.min(1, t / dur);
    const fc = 220 * Math.pow(40, Math.pow(x, 1.1));
    trem += (TWO_PI * (3 + 26 * x * x)) / sr;
    const amp = (0.08 + 0.92 * Math.pow(x, 2.0)) * (1 - 0.35 * (0.5 + 0.5 * Math.sin(trem)) * (1 - 0.6 * x));
    const fr = 110 * Math.pow(14, x);
    for (let c = 0; c < 2; c++) {
      if ((i & 15) === 0) { f[c].set(fc * (c ? 1.05 : 0.95), 3.2 - 1.8 * x); h[c].set(fc * 0.4, 0.7); }
      const nz = r() * 2 - 1;
      f[c].process(nz); h[c].process(nz);
      pc[c] += (TWO_PI * fr * (c ? 1.004 : 0.996)) / sr;
      const tone = (Math.sin(pc[c]) + 0.4 * Math.sin(2 * pc[c] + Math.sin(pc[c] * 0.5)) + 0.25 * Math.sin(3 * pc[c])) * 0.22 * x;
      const v = (f[c].bp * 2.2 + h[c].hp * 0.04) * amp + tone * amp;
      (c ? R : L)[i] = v;
    }
  }
  const [rL, rR] = reverb(L, R, sr, { rt60: 1.2, wet: 0.18, damp: 0.5, dry: 1 });
  const a = rL.slice(0, n), b = rR.slice(0, n);
  fadeEdges(a, sr, 0.05, 0.03); fadeEdges(b, sr, 0.05, 0.03);
  return normalize([a, b], 0.8);
}

export async function buildSoundDesign(sr, hooks = {}) {
  const prog = (v) => hooks.progress && hooks.progress(v);
  prog(0);

  const A = renderLaserClip(sr, [
    { t: 0.0, dur: 0.42, f0: 5200, f1: 220, ratio: 1.5, idx0: 3.5, idx1: 0.2, panA: -0.95, panB: -0.1, gain: 0.5 },
    { t: 0.32, dur: 0.42, f0: 5200, f1: 220, ratio: 1.5, idx0: 3.5, idx1: 0.2, panA: -0.5, panB: 0.4, gain: 0.5 },
    { t: 0.64, dur: 0.42, f0: 5200, f1: 220, ratio: 1.5, idx0: 3.5, idx1: 0.2, panA: 0.0, panB: 0.95, gain: 0.5 },
  ], 2.8, { time: 0.19, fb: 0.5, mix: 0.45 });
  prog(0.08); await tick();
  const B = renderLaserClip(sr, [
    { t: 0.0, dur: 1.3, f0: 7000, f1: 90, ratio: 0.5, idx0: 7, idx1: 0.5, panA: 0.95, panB: -0.95, gain: 0.55, decay: 0.55, grit: 0.35 },
  ], 3.6, { time: 0.26, fb: 0.5, mix: 0.4 });
  const C = renderLaserClip(sr, [
    { t: 0.0, dur: 0.28, f0: 380, f1: 4200, ratio: 2.01, idx0: 3, idx1: 1, panA: -0.8, panB: 0.8, gain: 0.45, decay: 0.8, grit: 0.15 },
    { t: 0.5, dur: 0.28, f0: 560, f1: 6200, ratio: 3.01, idx0: 3, idx1: 1, panA: 0.8, panB: -0.8, gain: 0.45, decay: 0.8, grit: 0.15 },
    { t: 1.0, dur: 0.6, f0: 6200, f1: 160, ratio: 1.5, idx0: 6, idx1: 0.3, panA: -0.9, panB: 0.9, gain: 0.5 },
  ], 3.6, { time: 0.19, fb: 0.5, mix: 0.45 });
  prog(0.2); await tick();

  const boom = renderBoom(sr);
  prog(0.35); await tick();
  const engine = renderEngine(sr);
  prog(0.55); await tick();
  const bellsA = renderBells(sr, 12345, 2);
  const bellsB = renderBells(sr, 777, 2, 120, 0.9);
  prog(0.8); await tick();
  const riser = renderRiser(sr);
  prog(0.95);

  const drop = 9.0;
  const riserStart = 5.15; // peaks at 9.15: intentionally late by 150 ms
  const spec = {
    name: 'Sound Design Lab',
    notes: [
      'Switch Laser sweep, Impact boom and Engine drone to the spectrogram view to see chirps, the boom and the harmonic sweeps.',
      'Time Shift: the Riser peaks about 0.15 s after the Drop label. Drag the clip left (or use Time Shift) until its peak lands on the Drop.',
      'The Glitch bells second clip is deliberately offset from the beat grid; nudge it to line up with the first.',
      'Try Effect > Reverse on a laser, Pitch Shift / Change Speed on the Impact boom, or Echo on the bells.',
      'The Engine drone has fade in/out and a rev-up near the Drop; solo it and try Effect > Filter (low-pass sweeps) or Reverb.',
      'Use Edit > Split and duplicate the boom to build a second hit; use the labels to jump between events.',
    ],
    tracks: [
      {
        name: 'Laser sweep', color: 5, gainDb: -3, pan: 0, view: 'multi', height: 220,
        clips: [
          { name: 'Pew pew pew', start: 0.8, channels: A },
          { name: 'Long sweep', start: 4.0, channels: B },
          { name: 'Zap zap sweep', start: 12.6, channels: C },
        ],
      },
      {
        name: 'Impact boom', color: 1, gainDb: -1, pan: 0, view: 'spec', height: 150,
        clips: [
          { name: 'Impact boom', start: drop, channels: boom },
          { name: 'Impact (soft)', start: 14.5, channels: [boom[0].slice(), boom[1].slice()], gain: 0.45 },
        ],
      },
      {
        name: 'Engine drone', color: 3, gainDb: -8, pan: 0, view: 'spec', height: 150,
        clips: [{ name: 'Engine idle > rev', start: 0.5, channels: engine, fadeIn: 3.0, fadeOut: 3.5 }],
      },
      {
        name: 'Glitch bells', color: 7, gainDb: -5, pan: 0, view: 'wave', height: 110,
        clips: [
          { name: 'Bells A', start: drop, channels: bellsA },
          { name: 'Bells B (offset)', start: drop + 4.5, channels: bellsB, fadeOut: 0.8 },
        ],
      },
      {
        name: 'Riser', color: 2, gainDb: -4, pan: 0, view: 'multi', height: 200,
        clips: [{ name: 'Noise riser', start: riserStart, channels: riser }],
      },
    ],
    labels: [
      { start: 0.8, end: 0.8, text: 'Laser' },
      { start: 4.0, end: 4.0, text: 'Laser sweep' },
      { start: riserStart, end: drop, text: 'Riser' },
      { start: drop, end: drop, text: 'Drop' },
      { start: drop, end: drop + 3.5, text: 'Boom' },
      { start: 12.6, end: 12.6, text: 'Zaps' },
      { start: 14.5, end: 14.5, text: 'Soft hit' },
    ],
    selection: { start: drop - 0.2, end: drop + 0.6 },
    selectTrack: 1,
  };
  prog(1);
  return spec;
}
