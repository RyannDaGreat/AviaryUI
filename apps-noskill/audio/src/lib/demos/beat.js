// "Beat Sketch" demo: 8 bars at 120 BPM (E minor), arranged as several short clips for split / duplicate / move.
import {
  tick, mixInto, reverb, delay, midiToHz, fadeEdges, normalize,
} from './synth.js';
import { synthNote, kick, snare, clap, hat, crash, duckCurve } from './music.js';

const BPM = 120;
const BEAT = 60 / BPM;
const STEP = BEAT / 4;
const BAR = BEAT * 4;
const BARS = 8;

// Em - C - G - D (twice)
const PROG = [
  { root: 40, chord: [64, 67, 71] },
  { root: 36, chord: [64, 67, 72] },
  { root: 43, chord: [62, 67, 71] },
  { root: 38, chord: [62, 66, 69] },
];

// lead hook per chord: [step, midi, lenSteps]
const HOOK = [
  [[0, 76, 3], [3, 79, 2], [6, 83, 2], [8, 81, 4], [12, 79, 2], [14, 76, 2]],
  [[0, 79, 3], [3, 76, 3], [6, 74, 2], [8, 76, 2], [10, 72, 6]],
  [[0, 83, 4], [4, 81, 2], [6, 79, 2], [8, 74, 3], [11, 79, 3], [14, 83, 2]],
  [[0, 81, 3], [3, 78, 3], [6, 74, 2], [8, 76, 2], [10, 78, 2], [12, 81, 4]],
];

function slice(chans, sr, t0, t1) {
  const a = Math.round(t0 * sr), b = Math.round(t1 * sr);
  return chans.map((c) => c.slice(a, b));
}

export async function buildBeat(sr, hooks = {}) {
  const prog = (v) => hooks.progress && hooks.progress(v);
  prog(0);
  const total = BARS * BAR;
  const n = Math.round(total * sr);
  const mk = () => [new Float32Array(n), new Float32Array(n)];
  const drums = mk(), bass = mk(), chords = mk(), lead = mk(), fx = mk();
  const K = kick(sr, { f0: 50, fSweep: 110, decay: 0.22 }), S = snare(sr), C = clap(sr), HC = hat(sr), HO = hat(sr, { open: true }), CR = crash(sr, { len: 3.0 });
  const kickTimes = [];

  for (let b = 0; b < BARS; b++) {
    const t0 = b * BAR;
    const ch = PROG[b % 4];
    const hit = (buf, step, g, pan = 0) => {
      const off = Math.round((t0 + step * STEP) * sr);
      mixInto(drums[0], buf, off, g * (1 - Math.max(0, pan)));
      mixInto(drums[1], buf, off, g * (1 + Math.min(0, pan)));
    };
    // drums
    for (const s of [0, 7, 10]) { hit(K, s, 0.95); kickTimes.push(t0 + s * STEP); }
    if (b % 2 === 1) { hit(K, 14, 0.7); kickTimes.push(t0 + 14 * STEP); }
    hit(S, 4, 0.75); hit(S, 12, 0.8); hit(C, 12, 0.3, -0.15);
    for (let s = 0; s < 16; s++) {
      if (s === 14) { hit(HO, s, 0.38, 0.2); continue; }
      if (s === 6 && b % 2 === 0) { hit(HO, s, 0.3, 0.2); continue; }
      hit(HC, s, s % 2 === 0 ? (s % 4 === 0 ? 0.42 : 0.5) : 0.22, (s % 4) < 2 ? -0.15 : 0.15);
    }
    if (b === 7) for (let k = 0; k < 8; k++) hit(S, 8 + k, 0.25 + k * 0.1); // fill
    if (b === 0 || b === 4) mixInto(fx[0], CR, Math.round(t0 * sr), 0.5), mixInto(fx[1], CR, Math.round(t0 * sr) + 30, 0.5);

    // bass (enters at bar 2)
    if (b >= 2) {
      const pat = [[0, 3, 0], [3, 2, 0], [6, 2, 12], [8, 3, 0], [10, 2, 7], [12, 2, 0], [14, 2, 10]];
      for (const [s, len, iv] of pat) {
        synthNote(bass[0], bass[1], sr, t0 + s * STEP, len * STEP * 0.85, midiToHz(ch.root + 12 + iv - (iv === 12 ? 12 : 0)), {
          wave: 'saw', a: 0.003, d: 0.12, s: 0.6, r: 0.05, cutoff0: 1100, cutoff1: 300, cutDecay: 0.1, q: 1.1, gain: 0.8, sub: 0.8, drive: 1.5,
        });
      }
    }
    // chord stabs
    const stabs = b < 2 ? [0, 6] : [0, 3, 6, 8, 11, 14];
    for (const s of stabs) {
      for (const m of ch.chord) {
        synthNote(chords[0], chords[1], sr, t0 + s * STEP, 0.14, midiToHz(m), {
          wave: 'saw', voices: [{ cents: -10, pan: -0.6 }, { cents: 0, pan: 0 }, { cents: 10, pan: 0.6 }], a: 0.004, d: 0.12, s: 0.2, r: 0.16,
          cutoff0: 3200, cutoff1: 800, cutDecay: 0.12, q: 0.9, gain: 0.8, pan: s % 2 ? 0.1 : -0.1,
        });
      }
    }
    // lead (bars 4-7)
    if (b >= 4) {
      for (const [s, m, len] of HOOK[b % 4]) {
        synthNote(lead[0], lead[1], sr, t0 + s * STEP, len * STEP * 0.92, midiToHz(m), {
          wave: 'square', pw: 0.32, voices: [{ cents: -6, pan: -0.3 }, { cents: 6, pan: 0.3 }], a: 0.006, d: 0.15, s: 0.55, r: 0.12,
          cutoff0: 5200, cutoff1: 2400, cutDecay: 0.18, q: 1.0, gain: 0.5,
        });
      }
    }
  }
  prog(0.4);
  await tick();

  // sidechain pump on chords and lead; sends
  const duck = duckCurve(n, sr, kickTimes, { depth: 0.4, release: 0.13 });
  for (const bus of [chords, lead]) for (let c = 0; c < 2; c++) for (let i = 0; i < n; i++) bus[c][i] *= duck[i];
  const [cL, cR] = reverb(chords[0], chords[1], sr, { rt60: 1.4, wet: 0.22, dry: 1, damp: 0.5 });
  const [ld0, ld1] = delay(lead[0], lead[1], sr, { time: STEP * 3, feedback: 0.4, mix: 0.4, tone: 4000, pingpong: true });
  const [lL, lR] = reverb(ld0, ld1, sr, { rt60: 1.0, wet: 0.15, dry: 1, damp: 0.5 });
  prog(0.7);
  await tick();

  const mixBus = (a, g) => [a[0], a[1]].map((c) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = c[i] * g; return o; });
  const busD = mixBus(drums, 0.85);
  const busB = mixBus(bass, 0.9);
  const busC = [cL.slice(0, n), cR.slice(0, n)];
  const busL = [lL.slice(0, n), lR.slice(0, n)];
  const busF = mixBus(fx, 0.8);
  // normalise the whole arrangement once (common gain) so clips remain consistent
  let pk = 0;
  for (let i = 0; i < n; i++) {
    let l = busD[0][i] + busB[0][i] + busC[0][i] + busL[0][i] + busF[0][i];
    let r = busD[1][i] + busB[1][i] + busC[1][i] + busL[1][i] + busF[1][i];
    pk = Math.max(pk, Math.abs(l), Math.abs(r));
  }
  const g = 0.85 / pk;
  for (const bus of [busD, busB, busC, busL, busF]) for (const c of bus) for (let i = 0; i < n; i++) c[i] *= g;

  const clipsOf = (bus, names, bounds, extra = {}) => bounds.map(([a, b], i) => {
    // clips are slices of one continuous render; 2 ms edge fades keep split points click-free when moved or soloed
    const chans = slice(bus, sr, a * BAR, b * BAR);
    for (const c of chans) fadeEdges(c, sr, a === 0 ? 0 : 0.002, 0.002);
    return { name: names[i], start: a * BAR, channels: chans, ...extra };
  });
  const spec = {
    name: 'Beat Sketch',
    notes: [
      'An 8-bar, 120 BPM sketch in E minor split into 2-bar clips on each track: ideal for practicing Split, Duplicate, Delete and Move.',
      'Try selecting the Drums clip "Groove 2" and duplicating it, or drag clips between tracks and re-arrange the sections.',
      'Solo the Bass clip and try Effect > Graphic EQ (Bass boost preset) or Filter (low-pass); solo the Lead and add Echo or Reverb.',
      'Labels mark Intro, Verse, Build and Drop so you can jump around; loop playback over any selection.',
      'Use Time Shift to nudge a clip off the grid, then undo (Ctrl+Z) to see how editing history works.',
    ],
    tracks: [
      { name: 'Drums', color: 0, gainDb: 0, pan: 0, view: 'wave', height: 110, clips: clipsOf(busD, ['Groove 1', 'Groove 2', 'Groove 3', 'Groove 4 (fill)'], [[0, 2], [2, 4], [4, 6], [6, 8]]) },
      { name: 'Bass', color: 2, gainDb: 0, pan: 0, view: 'wave', height: 100, clips: clipsOf(busB, ['Bass A', 'Bass B', 'Bass C'], [[2, 4], [4, 6], [6, 8]]) },
      { name: 'Chords', color: 3, gainDb: -2, pan: 0, view: 'multi', height: 200, clips: clipsOf(busC, ['Chords 1', 'Chords 2', 'Chords 3', 'Chords 4'], [[0, 2], [2, 4], [4, 6], [6, 8]]) },
      { name: 'Lead', color: 5, gainDb: -1, pan: 0, view: 'wave', height: 100, clips: clipsOf(busL, ['Lead hook A', 'Lead hook B'], [[4, 6], [6, 8]]) },
      { name: 'FX', color: 6, gainDb: -4, pan: 0, view: 'wave', height: 80, clips: [
        { name: 'Crash 1', start: 0, channels: slice(busF, sr, 0, 3.0), fadeOut: 0.3 },
        { name: 'Crash 2', start: 4 * BAR, channels: slice(busF, sr, 4 * BAR, 4 * BAR + 3.0), fadeOut: 0.3 },
      ] },
    ],
    labels: [
      { start: 0, end: 2 * BAR, text: 'Intro' },
      { start: 2 * BAR, end: 4 * BAR, text: 'Verse (bass in)' },
      { start: 4 * BAR, end: 4 * BAR, text: 'Drop (lead in)' },
      { start: 4 * BAR, end: 6 * BAR, text: 'Hook A' },
      { start: 6 * BAR, end: 8 * BAR, text: 'Hook B + fill' },
    ],
    selection: { start: 2 * BAR, end: 4 * BAR },
    selectTrack: 0,
  };
  prog(1);
  return spec;
}
