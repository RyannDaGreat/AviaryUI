// Penguin Platformer audio: everything is synthesized with WebAudio (no asset files).
//
//  * SFX   : tiny retro voices (pulse / triangle / saw / sine / filtered noise) with
//            pitch sweeps and short envelopes.  Polyphony is capped.
//  * Music : a look-ahead chiptune sequencer (2 pulse leads, triangle bass, noise drums).
//            Tracks are written in a compact note notation, see "NOTATION" below.
//  * Safe  : works over plain http, and every export is a harmless no-op when
//            AudioContext is unavailable (SSR, old browsers, node).  Nothing throws.
//
// All melodies are original compositions.
//
// NOTATION
//   A pattern is a whitespace separated token string:  "e4 g4 b4:2 . c5"
//     name[:n]  note (a-g, optional # or b, octave digit), n = length in 16th steps
//     .[:n]     rest
//     =n        set the default length (in steps) for the following tokens
//   Every lead bar must add up to exactly 16 steps (checked by trackReport()).
//   Bass / arp patterns use "degrees" instead of note names, resolved per chord:
//     bass: r root, R root+octave, 5 fifth, 3 chord third, 7 flat seventh
//     arp : 0,1,2,.. chord-tone index (indices past the chord wrap up an octave)
//   Drum patterns are 16 chars per bar: k kick, s snare, h hat, o open hat,
//     K kick+hat, S snare+hat, . nothing.

// ---------------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------------
const HAS_WINDOW = typeof window !== 'undefined';
const AC = HAS_WINDOW ? (window.AudioContext || window.webkitAudioContext) : null;

let ctx = null;            // AudioContext
let failed = false;        // creating the context failed once: stay silent forever
let master, comp, shaper, analyser, analyserPre, musicBus, duck, sfxBus, noiseBuf;

const vols = { music: 0.5, sfx: 0.7, muted: false };
const MUSIC_LEVEL = 0.8;   // trim of the music bus relative to sfx
const SFX_LEVEL = 1.0;

let wantedMusic = null;    // id requested through playMusic (even before the context exists)
let sess = null;           // live music session
let timer = null;          // look-ahead scheduler interval
let paused = false;
let musicSpeed = 1;
let notesScheduled = 0;
let sfxPlayed = 0, sfxDropped = 0;
let duckEnd = 0;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const EMPTY = {};

// ---------------------------------------------------------------------------------
// Note helpers
// ---------------------------------------------------------------------------------
const SEMI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const NOTE_RE = /^([a-g])([#b]?)(-?\d)$/;
function midi(name) {
  const m = NOTE_RE.exec(name);
  if (!m) return NaN;
  return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const nhz = (name) => midiHz(midi(name));          // 'a4' -> 440

// ---------------------------------------------------------------------------------
// Graph construction
// ---------------------------------------------------------------------------------
function buildGraph() {
  const c = ctx;
  master = c.createGain();
  comp = c.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 10; comp.ratio.value = 8;
  comp.attack.value = 0.004; comp.release.value = 0.2;

  // Soft clipper: linear up to 0.8, then tanh squashes towards (but never past) 1.0.
  shaper = c.createWaveShaper();
  const N = 2048, curve = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = (i / (N - 1)) * 2 - 1, ax = Math.abs(x);
    curve[i] = ax < 0.8 ? x : Math.sign(x) * (0.8 + 0.2 * Math.tanh((ax - 0.8) / 0.2));
  }
  shaper.curve = curve;

  analyserPre = c.createAnalyser(); analyserPre.fftSize = 2048;
  analyser = c.createAnalyser(); analyser.fftSize = 2048;

  musicBus = c.createGain();
  duck = c.createGain();      // music sessions -> duck -> musicBus (dips while jingles play)
  sfxBus = c.createGain();
  duck.connect(musicBus);
  musicBus.connect(master);
  sfxBus.connect(master);
  master.connect(comp);
  comp.connect(analyserPre);
  comp.connect(shaper);
  shaper.connect(analyser);
  shaper.connect(c.destination);

  // one second of white noise, looped by every noise voice
  const len = c.sampleRate | 0;
  noiseBuf = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

  applyVolumes(true);
}

function applyVolumes(instant) {
  if (!ctx) return;
  const now = ctx.currentTime;
  const set = (p, v) => {
    if (instant) p.setValueAtTime(v, now);
    else p.setTargetAtTime(v, now, 0.02);
  };
  set(master.gain, vols.muted ? 0 : 1);
  set(musicBus.gain, vols.music * MUSIC_LEVEL);
  set(sfxBus.gain, vols.sfx * SFX_LEVEL);
}

// ---------------------------------------------------------------------------------
// Voices
// ---------------------------------------------------------------------------------
const pulseCache = {};
const DUTY = { p12: 0.125, p25: 0.25, p50: 0.5, sq: 0.5, p75: 0.75 };
function pulseWave(d) {
  if (!pulseCache[d]) {
    const N = 64, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
    for (let n = 1; n <= N; n++) re[n] = (2 * Math.sin(n * Math.PI * d)) / (n * Math.PI);
    pulseCache[d] = ctx.createPeriodicWave(re, im);
  }
  return pulseCache[d];
}
function setWave(osc, wave) {
  if (DUTY[wave]) osc.setPeriodicWave(pulseWave(DUTY[wave]));
  else osc.type = wave === 'tri' ? 'triangle' : wave === 'saw' ? 'sawtooth' : wave;
}
const clampF = (f) => clamp(f, 20, 18000);

// A "sound context" S carries the start time, pitch/volume multipliers and output node.
// S.end is updated by each voice so callers know when the sound is over.

/**
 * Oscillator voice.
 *  freq : number, or array of >=2 numbers = evenly spaced exponential pitch sweep
 *  o    : {a: attack s, gate: hold-then-release instead of exp decay, r: release s,
 *          sus: sustain ratio, dec: decay s, vib: [rate Hz, depth frac, delay s]}
 */
function tone(S, wave, freq, dt, dur, vol, o) {
  const c = ctx; o = o || EMPTY;
  const t = S.t + dt;
  dur = Math.max(0.025, dur);
  const osc = c.createOscillator();
  setWave(osc, wave);
  const f = Array.isArray(freq) ? freq : [freq];
  const n = f.length;
  osc.frequency.setValueAtTime(clampF(f[0] * S.p), t);
  for (let i = 1; i < n; i++) osc.frequency.exponentialRampToValueAtTime(clampF(f[i] * S.p), t + (dur * i) / (n - 1));

  if (o.vib) {
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = o.vib[0];
    lg.gain.setValueAtTime(0, t);
    lg.gain.setValueAtTime(0, t + (o.vib[2] || 0));
    lg.gain.linearRampToValueAtTime(f[0] * S.p * o.vib[1], t + (o.vib[2] || 0) + 0.12);
    lfo.connect(lg); lg.connect(osc.frequency);
    lfo.start(t); lfo.stop(t + dur + 0.04);
  }

  const g = c.createGain();
  const v = Math.max(0.0002, vol * S.v);
  const a = Math.min(o.a == null ? 0.004 : o.a, dur * 0.4);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  if (o.gate) {
    const rel = Math.min(o.r == null ? 0.03 : o.r, dur * 0.45);
    let lvl = v;
    const sus = o.sus == null ? 1 : o.sus;
    const dec = Math.min(o.dec == null ? 0.12 : o.dec, dur - a - rel);
    if (sus < 1 && dec > 0.01) { lvl = v * sus; g.gain.exponentialRampToValueAtTime(lvl, t + a + dec); }
    g.gain.setValueAtTime(lvl, t + dur - rel);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
  } else {
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  osc.connect(g); g.connect(S.out);
  osc.start(t); osc.stop(t + dur + 0.03);
  S.end = Math.max(S.end, t + dur + 0.03);
}

/** Filtered noise burst. o: {type, f: Hz or [from,to], q, a} */
function noise(S, dt, dur, vol, o) {
  const c = ctx; o = o || EMPTY;
  const t = S.t + dt;
  dur = Math.max(0.025, dur);
  const src = c.createBufferSource();
  src.buffer = noiseBuf; src.loop = true;
  let node = src;
  if (o.type) {
    const flt = c.createBiquadFilter();
    flt.type = o.type;
    const fr = Array.isArray(o.f) ? o.f : [o.f];
    flt.frequency.setValueAtTime(clampF(fr[0] * S.p), t);
    for (let i = 1; i < fr.length; i++) flt.frequency.exponentialRampToValueAtTime(clampF(fr[i] * S.p), t + (dur * i) / (fr.length - 1));
    flt.Q.value = o.q == null ? 0.8 : o.q;
    src.connect(flt); node = flt;
  }
  const g = c.createGain();
  const v = Math.max(0.0002, vol * S.v), a = Math.min(o.a == null ? 0.003 : o.a, dur * 0.4);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  node.connect(g); g.connect(S.out);
  src.start(t, Math.random() * 0.8); src.stop(t + dur + 0.03);
  S.end = Math.max(S.end, t + dur + 0.03);
}

// Arpeggio helper: plays freq list with fixed spacing
function arpeggio(S, wave, freqs, step, dur, vol, o, dt0) {
  freqs.forEach((f, i) => tone(S, wave, f, (dt0 || 0) + i * step, dur, vol, o));
}

// Drum hits (dt = offset from S.t)
function kick(S, dt) { tone(S, 'sine', [165, 42], dt, 0.17, 0.85, { a: 0.002 }); tone(S, 'tri', [95, 42], dt, 0.09, 0.25, { a: 0.002 }); }
function snare(S, dt) { noise(S, dt, 0.15, 0.42, { type: 'highpass', f: 1400, a: 0.002 }); tone(S, 'tri', [240, 150], dt, 0.085, 0.3, { a: 0.002 }); }
function hat(S, dt, open) { noise(S, dt, open ? 0.14 : 0.038, open ? 0.15 : 0.13, { type: 'highpass', f: 7500, a: 0.001 }); }
function drumHit(S, ch, dt) {
  switch (ch) {
    case 'k': kick(S, dt); break;
    case 's': snare(S, dt); break;
    case 'h': hat(S, dt, false); break;
    case 'o': hat(S, dt, true); break;
    case 'K': kick(S, dt); hat(S, dt, false); break;
    case 'S': snare(S, dt); hat(S, dt, false); break;
    default: return 0;
  }
  return 1;
}

// ---------------------------------------------------------------------------------
// Pattern parsing
// ---------------------------------------------------------------------------------
function parse(str) {
  const ev = [];
  let unit = 1, at = 0;
  for (const raw of String(str).trim().split(/\s+/)) {
    if (!raw) continue;
    if (raw[0] === '=') { unit = +raw.slice(1) || 1; continue; }
    const [tok, l] = raw.split(':');
    const len = l ? +l : unit;
    ev.push({ tok, at, len });
    at += len;
  }
  return { ev, total: at };
}

const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6], sus: [0, 5, 7], 5: [0, 7, 12] };
const CHORD_RE = /^([A-G])([#b]?)(maj7|m7|dim|sus|m|7|5)?$/;
function parseChord(sym, arpBase) {
  const m = CHORD_RE.exec(sym);
  if (!m) throw new Error('bad chord ' + sym);
  const pc = (SEMI[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  const iv = QUAL[m[3] || ''];
  const bass = 38 + ((((pc - 38) % 12) + 12) % 12);               // D2 .. C#3
  const r0 = arpBase + ((((pc - arpBase) % 12) + 12) % 12);
  return { bass, iv, tones: iv.map((i) => r0 + i) };
}

// ---------------------------------------------------------------------------------
// Music data
// ---------------------------------------------------------------------------------
const rep = (s, n) => Array(n).fill(s).join(' ');

// Each track: 16 bars = section A (bars 1-8) + section B (bars 9-16).
// chords: one symbol per bar ("Am+D" = two chords, half a bar each; "|" is just a visual divider).
const TRACKS = {
  // ---- Frost Frolic: G major, bright and bouncy ------------------------------------------
  frost: {
    bpm: 130, leadWave: 'p25', harmWave: 'p12', lv: 0.13, hv: 0.075, bv: 0.27, arpBase: 62,
    chords: 'G Em C D G Bm C D | C G Am D Em C Am+D D',
    lead: [
      '=2 d5 d5 b4 d5 g5:4 e5 d5',
      '=2 e5 e5 b4 e5 g5:4 f#5 e5',
      '=2 e5 e5 c5 e5 g5 e5 c5:4',
      '=2 a4 c5 d5 f#5 a5:4 g5 f#5',
      '=2 d5 d5 b4 d5 g5:4 b5 a5',
      '=2 d5 d5 b4 d5 f#5:4 e5 d5',
      '=2 c5 e5 g5 c6 b5 g5 e5 c5',
      '=2 d5 f#5 a5 f#5 d5:4 a4:4',
      // B
      '=2 e5:4 g5:2 e5 c6:4 g5:2 e5',
      '=2 d5:4 g5:2 d5 b5:4 g5:2 d5',
      '=2 c5:4 e5:2 c5 a5:4 e5:2 c5',
      '=2 d5 e5 f#5 g5 a5:4 f#5:2 d5',
      '=2 e5 g5 b5 g5 e6:4 d6 b5',
      '=2 c6 b5 g5 e5 g5 c6:4 g5',
      '=2 c6 a5 e5 c5 f#5 a5 d6 a5',
      '=2 d6:4 a5:4 f#5:4 d5:2 .',
    ],
    A: { bass: ['=2 r R r R r R 5 R'], arp: ['=1 0 . 1 . 2 . 1 . 0 . 1 . 2 . 3 .'], drums: ['k.h.s.h.kkh.s.h.'], fill: 'k.h.s.h.ksksssss' },
    B: { bass: ['=2 r r R r r R 5 R'], arp: ['=1 0 1 2 3 2 1 0 1 2 3 2 1 0 1 2 3'], drums: ['khhhshhhkhkhshhh'], fill: 'k.h.s.h.ksksssss' },
  },

  // ---- Pine Hollow Hike: D major, folk march ---------------------------------------------
  pines: {
    bpm: 120, leadWave: 'p50', harmWave: 'p25', lv: 0.12, hv: 0.07, bv: 0.28, arpBase: 57,
    chords: 'D G D A D Bm G+A D | G D Em A G D G+A A',
    lead: [
      '=2 f#4 a4 d5:4 . a4 f#4 a4',
      '=2 b4 d5 g5:4 . d5 b4 d5',
      '=2 d5:3 e5:1 f#5 d5 a4:4 . a4',
      '=2 e5 c#5 a4 c#5 e5:4 a4:4',
      '=2 f#4 a4 d5:4 . a4 d5 f#5',
      '=2 d5 b4 f#4 b4 d5:3 e5:1 f#5 d5',
      '=2 g5:3 f#5:1 e5 d5 c#5:4 e5 a5',
      '=2 d5:6 a4 d5:4 . .',
      // B
      '=2 g5:4 d5 g5 b5:4 g5 d5',
      '=2 f#5:4 d5 f#5 a5:4 f#5 d5',
      '=2 e5:4 b4 e5 g5:4 e5 b4',
      '=2 e5:3 f#5:1 e5 c#5 a4:4 c#5 e5',
      '=2 g5:3 a5:1 b5 g5 d6:4 b5 g5',
      '=2 a5:3 f#5:1 d5 f#5 a5:4 d6:4',
      '=2 b5 g5 d5 g5 c#6 a5 e5 a5',
      '=2 e5:4 a5 g5 f#5 e5 e5:4',
    ],
    A: { bass: ['=2 r . 5 . r . 5 .'], arp: ['=2 . 1 . 2 . 1 . 2'], drums: ['k.h.s.ssk.h.s.ss'], fill: 'k.h.ssssksksssss' },
    B: { bass: ['=2 r . 5 . r . 5 r'], arp: ['=1 ' + rep('0 1 2 1', 4)], drums: ['k.h.s.ssk.h.s.ss'], fill: 'k.h.ssssksksssss' },
  },

  // ---- Crystal Drift: A dorian, mysterious and sparse, shimmering arpeggios --------------
  crystal: {
    bpm: 100, leadWave: 'p50', harmWave: 'p12', lv: 0.12, hv: 0.08, bv: 0.26, arpBase: 64, dv: 0.6, vib: true, echo: true,
    chords: 'Am7 D Am7 G Am7 D Cmaj7 Em7 | Cmaj7 Bm7 Am7 D Cmaj7 Bm7 G Em7',
    lead: [
      '=2 e5:6 . d5 c5:4 .',
      '=2 d5:4 f#5:4 a5:6 .',
      '=2 e5:6 . g5 e5:4 .',
      '=2 d5:4 b4:4 g4:8',
      '=2 a4:4 c5:4 e5:4 g5:4',
      '=2 f#5:6 e5 d5:4 a4:4',
      '=2 e5:4 g5:4 b5:4 g5:4',
      '=2 e5:8 b4:4 g4:4',
      // B
      '=2 g5:4 e5 g5 b5:6 .',
      '=2 a5:4 f#5 a5 d6:6 .',
      '=2 c6:4 a5 c6 e6:6 .',
      '=2 d6:4 a5:4 f#5:4 d5:4',
      '=2 e6:6 d6 b5:4 g5:4',
      '=2 d6:6 c6 a5:4 f#5:4',
      '=2 b5:4 g5:4 d5:8',
      '=2 b4:6 g4 e4:8',
    ],
    A: { bass: ['=2 r:10 . 5:4'], arp: ['=1 0 . 1 . 2 . 3 . 2 . 1 . 2 . 1 .'], drums: ['k.....h.s.....h.'], fill: 'k.......s.s.ssss' },
    B: { bass: ['=2 r:6 R 5:6 R'], arp: ['=1 0 1 2 3 2 1 0 1 2 3 4 3 2 1 0 .'], drums: ['k.h...h.s.h.k.h.'], fill: 'k.......s.s.ssss' },
  },

  // ---- Ember March: E minor (phrygian touch), driving ------------------------------------
  ember: {
    bpm: 145, leadWave: 'p25', harmWave: 'p50', lv: 0.13, hv: 0.06, bv: 0.3, arpBase: 52,
    chords: 'Em Em C D Em G C B | Am Em C D Am F B B',
    lead: [
      '=1 e5:2 e5 . e5:2 g5:2 e5 . b4:2 .:2 e5:2',
      '=1 e5:2 e5 . g5:2 b5:2 a5 g5 f#5:2 e5:2 .:2',
      '=1 c5:2 c5 . c5:2 e5:2 c5 . g4:2 .:2 c5:2',
      '=1 d5:2 d5 . f#5:2 a5:2 f#5 d5 a4:2 f#5:2 d5:2',
      '=1 e5:2 e5 . e5:2 g5:2 e5 . b4:2 .:2 e5:2',
      '=1 g5:2 g5 . g5:2 b5:2 g5 . d5:2 .:2 g5:2',
      '=1 e5:2 e5 . g5:2 c6:2 b5 a5 g5:2 e5:2 c5:2',
      '=1 f#5:2 f#5 . d#5:2 b4:2 d#5 f#5 b5:4 .:2',
      // B
      '=2 a5:4 e5 a5 c6:4 b5 a5',
      '=2 g5:4 e5 g5 b5:4 a5 g5',
      '=2 g5:4 e5 g5 c6:4 b5 g5',
      '=2 f#5:4 d5 f#5 a5:4 g5 f#5',
      '=2 a5:4 e5 a5 c6:4 e6 c6',
      '=2 c6:4 a5 c6 f6:4 e6 c6',
      '=2 d#6:4 b5 d#6 f#6:4 d#6 b5',
      '=1 b5:2 b5 . b5:2 d#6:2 b5 . f#5:2 b4:2 .:2',
    ],
    A: { bass: ['=1 r r R r r R r r r r R r r R 5 r'], arp: ['=1 ' + rep('0 2 1 2', 4)], drums: ['k.hhs.hkk.hhs.hh'], fill: 'k.k.s.s.ksksssss' },
    B: { bass: ['=1 r . r r R . r r r . r r R . 5 R'], arp: ['=1 ' + rep('0 1 2 3', 4)], drums: ['khkhshkhkhkhshsh'], fill: 'k.k.s.s.ksksssss' },
  },

  // ---- Night Waddle: F lydian, dreamy swung waddle ---------------------------------------
  night: {
    bpm: 110, swing: 0.2, leadWave: 'p50', harmWave: 'p25', lv: 0.12, hv: 0.065, bv: 0.26, arpBase: 60, dv: 0.75, vib: true, echo: true,
    chords: 'Fmaj7 G Fmaj7 Am7 Fmaj7 G Dm7 Cmaj7 | Dm7 Am7 Fmaj7 G Dm7 Am7 G C',
    lead: [
      '=2 a4 c5 e5:4 c5 a4 f4 .',
      '=2 b4 d5 g5:4 d5 b4 g4 .',
      '=2 c5 e5 a5:4 g5 e5 c5 a4',
      '=2 e5:4 c5 e5 g5:4 e5:4',
      '=2 a4 c5 e5:4 g5 f5 e5 c5',
      '=2 b4 d5 g5:4 a5 g5 d5 b4',
      '=2 d5 f5 a5:4 g5 f5 e5 d5',
      '=2 e5:4 g5:4 b5:6 .',
      // B
      '=2 f5:4 a5:4 d6:4 a5:4',
      '=2 e5:4 a5:4 c6:4 a5:4',
      '=2 c6:6 a5 f5:4 a5:4',
      '=2 b5:6 g5 d5:4 g5:4',
      '=2 d6:6 c6 a5:4 f5:4',
      '=2 c6:4 e6:4 d6:4 c6:4',
      '=2 b5:4 a5:4 g5:4 d5:4',
      '=2 g5:6 e5 c5:8',
    ],
    A: { bass: ['=2 r . 5 r . 5 R .'], arp: ['=2 0 1 2 1 0 1 2 3'], drums: ['k...s..hk..hs...'], fill: 'k...s..hk.k.s.s.' },
    B: { bass: ['=2 r R 5 R r R 5 R'], arp: ['=2 2 1 0 1 2 3 2 1'], drums: ['k.h.s.h.k.hks.h.'], fill: 'k...s..hk.k.s.s.' },
  },

  // ---- Walrus Rumble: F# minor, tense and fast -------------------------------------------
  boss: {
    bpm: 160, leadWave: 'p25', harmWave: 'p12', lv: 0.13, hv: 0.065, bv: 0.3, arpBase: 54,
    chords: 'F#m G F#m C# F#m G D C# | Bm F#m Bm C# D C# G C#',
    lead: [
      '=1 f#5:2 f#5 f#5 a5:2 f#5:2 c#5:2 f#5:2 .:4',
      '=1 g5:2 g5 g5 b5:2 g5:2 d5:2 g5:2 .:4',
      '=1 f#5:2 f#5 f#5 a5:2 c#6:2 b5:2 a5:2 f#5:4',
      '=1 c#5:2 c#5 c#5 f5:2 g#5:2 f5:2 c#5:2 .:4',
      '=1 f#5:2 f#5 f#5 a5:2 f#5:2 c#5:2 f#5:2 .:4',
      '=1 g5:2 g5 g5 b5:2 d6:2 b5:2 g5:2 d5:2 .:2',
      '=1 d5:2 d5 d5 f#5:2 a5:2 f#5:2 d5:2 a4:2 .:2',
      '=1 c#6:2 b5:2 a5:2 g#5:2 f5:2 e5:2 c#5:4',
      // B
      '=2 b5:4 f#5 b5 d6:4 b5 f#5',
      '=2 a5:4 f#5 a5 c#6:4 a5 f#5',
      '=2 b5:4 d6 f#6 e6:4 d6 b5',
      '=2 c#6:4 g#5 f5 c#6:4 g#5 f5',
      '=2 d6:4 a5 f#5 d6:4 f#6 a5',
      '=2 c#6:4 f6 g#6 f6:4 c#6:4',
      '=1 g5:2 b5:2 d6:2 g6:4 f#6:2 d6:2 b5:2',
      '=1 c#6:2 c#6 c#6 g#5:2 f5:2 c#5:2 .:6',
    ],
    A: { bass: ['=1 r r R r r R r r r r R r r R r R'], arp: ['=1 0 2 0 2 1 2 1 2 0 2 0 2 1 3 2 1'], drums: ['k.hks.hkk.hks.hk'], fill: 'ksksksksssssssss' },
    B: { bass: ['=1 ' + rep('r R', 7) + ' 5 R'], arp: ['=1 ' + rep('3 2 1 0', 4)], drums: ['kkhhskhhkkhhskhs'], fill: 'ksksksksssssssss' },
  },

  // ---- Title: Eb major, triumphant and catchy --------------------------------------------
  title: {
    bpm: 124, leadWave: 'p25', harmWave: 'p50', lv: 0.13, hv: 0.07, bv: 0.27, arpBase: 58,
    chords: 'Eb Bb Cm Ab Eb Bb Ab Bb | Ab Eb Fm Bb Ab Eb Fm+Bb Eb',
    lead: [
      '=2 g4 bb4 eb5:4 . eb5 f5 g5',
      '=2 f5:4 d5 f5 bb5:6 .',
      '=2 g5 g5 eb5 c5 g5:4 f5 eb5',
      '=2 eb5 c5 ab4 c5 eb5:4 ab5:4',
      '=2 g4 bb4 eb5:4 . eb5 g5 bb5',
      '=2 d6:4 bb5 f5 d5:4 f5 .',
      '=2 c6:4 ab5 eb5 c5 eb5 ab5 c6',
      '=2 bb5 d6 f6:4 d6:4 bb5:4',
      // B
      '=2 c6:6 bb5 ab5 eb6:6',
      '=2 bb5:4 g5 bb5 eb6:6 bb5',
      '=2 c6:4 f6:4 ab5:4 c6:4',
      '=2 d6:4 f6:4 bb5:4 d6:4',
      '=2 c6:6 bb5 ab5 eb6:4 c6',
      '=2 bb5:4 g5 bb5 eb6:8',
      '=2 f6:4 c6 ab5 bb5:4 d6 f6',
      '=2 eb6:6 bb5 g5 eb6:6',
    ],
    A: { bass: ['=2 r R r R r R r R'], arp: ['=1 ' + rep('0 1 2 1', 4)], drums: ['k.h.s.h.k.h.s.h.'], fill: 'k.h.s.h.ksksksks' },
    B: { bass: ['=2 r r R r r r R 5'], arp: ['=1 ' + rep('0 2 1 2', 4)], drums: ['k.hhs.hhk.hhs.hh'], fill: 'k.h.s.h.ksksksks' },
  },

  // ---- Victory: C major, celebratory -----------------------------------------------------
  victory: {
    bpm: 136, leadWave: 'p25', harmWave: 'p50', lv: 0.13, hv: 0.07, bv: 0.27, arpBase: 60,
    chords: 'C F G C C Am F G | F C G Am F C+G F+G C',
    lead: [
      '=2 c5 e5 g5 c6 g5 e5 g5 c6',
      '=2 c6 a5 f5 a5 c6:4 a5 f5',
      '=2 d6 b5 g5 b5 d6:4 b5 g5',
      '=2 e6:4 d6 c6 b5:4 c6:4',
      '=2 e5 g5 c6 e6 c6 g5 c6 e6',
      '=2 e6 c6 a5 c6 e6:4 c6 a5',
      '=2 f6 e6 d6 c6 a5:4 c6 f6',
      '=2 g6:4 d6 b5 g5:4 b5 d6',
      // B
      '=2 a5:4 c6 a5 f6:6 .',
      '=2 g5:4 c6 g5 e6:6 .',
      '=2 g5 b5 d6:4 g6:6 .',
      '=2 e6:4 d6 c6 a5:6 .',
      '=2 f6:4 e6 d6 c6:4 a5:4',
      '=2 e6 c6 g5 c6 d6 b5 g5 b5',
      '=2 a5 c6 f6 c6 g5 b5 d6 g6',
      '=2 c6:4 e6:4 g6:8',
    ],
    A: { bass: ['=2 r R 5 R r R 5 R'], arp: ['=1 ' + rep('0 1 2 1', 4)], drums: ['k.hks.hkk.hks.hk'], fill: 'k.h.s.h.ksksksks' },
    B: { bass: ['=2 r . r R r . 5 R'], arp: ['=1 ' + rep('0 2 1 2', 4)], drums: ['khhhshhhkhhhshsh'], fill: 'k.h.s.h.ksksksks' },
  },
};
const MUSIC_IDS = Object.keys(TRACKS);
const STEPS_PER_BAR = 16;

/** Turn the human-readable track definition into per-step event arrays (cached). */
function compile(id) {
  const T = TRACKS[id];
  if (T._c) return T._c;
  const bars = T.lead.length;
  const N = bars * STEPS_PER_BAR;
  const lead = new Array(N).fill(null), harm = new Array(N).fill(null);
  const bass = new Array(N).fill(null), drums = new Array(N).fill('');
  const warnings = [];
  const chordBars = T.chords.split(/[\s|]+/).filter(Boolean).map((s) => s.split('+').map((x) => parseChord(x, T.arpBase || 57)));
  if (chordBars.length !== bars) warnings.push(`chords: ${chordBars.length} bars, expected ${bars}`);
  const inKey = new Set();

  for (let b = 0; b < bars; b++) {
    const base = b * STEPS_PER_BAR;
    const sec = T[b < 8 ? 'A' : 'B'], j = b % 8;
    const cs = chordBars[b] || chordBars[chordBars.length - 1];
    const chordAt = (s) => cs[Math.min(cs.length - 1, Math.floor((s * cs.length) / STEPS_PER_BAR))];
    const pick = (arr) => arr[j % arr.length];

    // lead (explicit notes)
    let p = parse(T.lead[b]);
    if (p.total !== STEPS_PER_BAR) warnings.push(`lead bar ${b + 1}: ${p.total} steps`);
    for (const e of p.ev) {
      if (e.tok === '.' || e.at >= STEPS_PER_BAR) continue;
      const m = midi(e.tok);
      if (isNaN(m)) { warnings.push(`lead bar ${b + 1}: bad note ${e.tok}`); continue; }
      lead[base + e.at] = { midi: m, len: e.len };
      inKey.add(((m % 12) + 12) % 12);
    }
    // bass (degrees relative to the chord)
    p = parse(pick(sec.bass));
    if (p.total !== STEPS_PER_BAR) warnings.push(`bass bar ${b + 1}: ${p.total} steps`);
    for (const e of p.ev) {
      if (e.tok === '.' || e.at >= STEPS_PER_BAR) continue;
      const ch = chordAt(e.at);
      const off = { r: 0, R: 12, 5: 7, 3: ch.iv[1], 7: 10 }[e.tok];
      if (off == null) { warnings.push(`bass bar ${b + 1}: bad degree ${e.tok}`); continue; }
      bass[base + e.at] = { midi: ch.bass + off, len: e.len };
    }
    // arpeggio / counter voice (chord-tone indices)
    p = parse(pick(sec.arp));
    if (p.total !== STEPS_PER_BAR) warnings.push(`arp bar ${b + 1}: ${p.total} steps`);
    for (const e of p.ev) {
      if (e.tok === '.' || e.at >= STEPS_PER_BAR) continue;
      const ch = chordAt(e.at), idx = +e.tok, n = ch.tones.length;
      if (isNaN(idx)) { warnings.push(`arp bar ${b + 1}: bad index ${e.tok}`); continue; }
      harm[base + e.at] = { midi: ch.tones[idx % n] + 12 * Math.floor(idx / n), len: e.len };
    }
    // drums (last bar of a section plays the fill)
    const dstr = (j === 7 ? sec.fill : pick(sec.drums)).replace(/\s+/g, '');
    if (dstr.length !== STEPS_PER_BAR) warnings.push(`drums bar ${b + 1}: ${dstr.length} chars`);
    for (let s = 0; s < STEPS_PER_BAR; s++) if (dstr[s] && dstr[s] !== '.') drums[base + s] = dstr[s];
  }
  T._c = { lead, harm, bass, drums, N, bars, warnings, tr: T };
  return T._c;
}

/** Debug/QA: per-track structure summary and notation warnings. */
export function trackReport() {
  const out = {};
  for (const id of MUSIC_IDS) {
    try {
      const c = compile(id), T = TRACKS[id];
      const count = (a) => a.filter(Boolean).length;
      out[id] = {
        bpm: T.bpm, bars: c.bars, seconds: +((c.N * 15) / T.bpm).toFixed(1), warnings: c.warnings,
        pitchClasses: [...new Set(c.lead.filter(Boolean).map((e) => e.midi % 12))].sort((a, b) => a - b).join(','),
        leadNotes: count(c.lead), harmNotes: count(c.harm), bassNotes: count(c.bass), drumHits: count(c.drums),
      };
    } catch (e) { out[id] = { error: String(e) }; }
  }
  return out;
}

// ---------------------------------------------------------------------------------
// Jingles (short melodies, played through sfx(); they duck the music while playing)
// ---------------------------------------------------------------------------------
const JINGLES = {
  start_jingle: {
    bpm: 150,
    ch: [{ w: 'p25', v: 0.2, n: '=2 c5 e5 g5 c6:6' }, { w: 'p50', v: 0.1, n: '=2 e4 g4 c5 e5:6' }, { w: 'tri', v: 0.3, n: 'c3:6 g3:6', g: 0.9 }],
    drums: 'k.h.k.h.ksks',
  },
  win_jingle: {
    bpm: 140,
    ch: [{ w: 'p25', v: 0.2, n: '=2 c5 e5 g5 c6 . g5 a5 c6 e6:8' }, { w: 'p50', v: 0.1, n: '=2 e4 g4 c5 e5 . e5 f5 g5 g5:8' }, { w: 'tri', v: 0.3, n: 'c3:4 c3:4 f3:4 g3:4 c3:8', g: 0.9 }],
    drums: 'k.h.s.h.k.h.s.h.ksksk...',
  },
  lose_jingle: {
    bpm: 110,
    ch: [{ w: 'p50', v: 0.2, n: '=2 g4 f4 eb4 d4 c4:8', vib: 1 }, { w: 'p25', v: 0.09, n: '=2 eb4 d4 c4 b3 g3:8' }, { w: 'tri', v: 0.3, n: 'c3:8 g2:8', g: 0.95 }],
    drums: 'k...............',
  },
};
const jingleSteps = (d) => Math.max(d.drums.length, ...d.ch.map((c) => parse(c.n).total));
const jingleLen = (d) => jingleSteps(d) * (15 / d.bpm);

/** Length in seconds of a jingle SFX (including its tail), 0 for any other name. */
export function jingleDuration(name) {
  const d = JINGLES[name];
  return d ? +(jingleLen(d) + 0.35).toFixed(2) : 0;
}

function playJingle(S, d) {
  const sd = 15 / d.bpm;
  for (const c of d.ch) {
    for (const e of parse(c.n).ev) {
      if (e.tok === '.') continue;
      const m = midi(e.tok);
      if (isNaN(m)) continue;
      tone(S, c.w, midiHz(m), e.at * sd, e.len * sd * (c.g || 0.92), c.v, { gate: true, a: 0.006, r: 0.04, sus: 0.8, dec: 0.1, vib: c.vib ? [5.5, 0.012, 0.25] : null });
    }
  }
  const dv = S.v; S.v = dv * 0.8;
  for (let i = 0; i < d.drums.length; i++) drumHit(S, d.drums[i], i * sd);
  S.v = dv;
}

// ---------------------------------------------------------------------------------
// SFX definitions: each receives a sound context S (see tone()).
// ---------------------------------------------------------------------------------
const n_ = nhz;
const SFXDEFS = {
  jump(S) { tone(S, 'p25', [250, 620], 0, 0.16, 0.2, { gate: true, r: 0.06 }); },
  doublejump(S) {
    tone(S, 'p25', [380, 900], 0, 0.12, 0.19, { gate: true, r: 0.04 });
    tone(S, 'p25', [620, 1450], 0.07, 0.11, 0.17, { gate: true, r: 0.05 });
    tone(S, 'tri', [190, 450], 0, 0.12, 0.2, { gate: true });
  },
  coin(S) {
    tone(S, 'p50', n_('b5'), 0, 0.075, 0.18, { gate: true, r: 0.01 });
    tone(S, 'p50', n_('e6'), 0.07, 0.3, 0.18);
    tone(S, 'tri', n_('e7'), 0.07, 0.2, 0.08);
  },
  gem(S) {
    arpeggio(S, 'p12', ['c6', 'e6', 'g6', 'c7'].map(n_), 0.045, 0.07, 0.2, { gate: true, r: 0.02 });
    tone(S, 'p25', n_('e7'), 0.18, 0.4, 0.14, { vib: [9, 0.01, 0.05] });
    tone(S, 'tri', n_('c6'), 0, 0.45, 0.15);
  },
  stomp(S) {
    tone(S, 'sine', [330, 70], 0, 0.13, 0.55, { a: 0.002 });
    noise(S, 0, 0.06, 0.25, { type: 'bandpass', f: 1600, q: 1.2 });
    tone(S, 'p25', [230, 110], 0, 0.08, 0.15, { gate: true });
  },
  hurt(S) {
    tone(S, 'p25', [560, 130], 0, 0.34, 0.22, { gate: true, r: 0.08, vib: [26, 0.05, 0] });
    noise(S, 0, 0.12, 0.14, { type: 'highpass', f: 2500 });
  },
  die(S) {
    arpeggio(S, 'p50', ['g5', 'e5', 'c5', 'g4'].map(n_), 0.12, 0.13, 0.2, { gate: true, r: 0.03 });
    tone(S, 'p25', [360, 45], 0.5, 0.55, 0.2, { gate: true, r: 0.12, vib: [9, 0.03, 0] });
    tone(S, 'tri', [180, 45], 0.5, 0.55, 0.25, { gate: true, r: 0.12 });
    noise(S, 0.5, 0.35, 0.1, { type: 'lowpass', f: [2500, 200] });
  },
  powerup(S) {
    arpeggio(S, 'p25', ['c5', 'e5', 'g5', 'c6', 'e6', 'g6', 'c7'].map(n_), 0.05, 0.06, 0.17, { gate: true, r: 0.015 });
    tone(S, 'p25', n_('c7'), 0.35, 0.28, 0.17, { vib: [10, 0.012, 0.03] });
    tone(S, 'tri', [260, 1050], 0, 0.35, 0.2, { gate: true });
  },
  spring(S) {
    tone(S, 'p50', [150, 420, 300, 700, 520, 1100], 0, 0.34, 0.2, { gate: true, r: 0.08 });
    tone(S, 'tri', [100, 320, 220, 520], 0, 0.34, 0.25, { gate: true, r: 0.08 });
  },
  break(S) {
    noise(S, 0, 0.24, 0.4, { type: 'highpass', f: [4500, 1400] });
    tone(S, 'sine', [190, 60], 0, 0.12, 0.3, { a: 0.002 });
    for (let i = 0; i < 4; i++) tone(S, 'p50', 500 + i * 330, 0.02 + i * 0.035, 0.05, 0.1, { gate: true });
  },
  bump(S) {
    tone(S, 'tri', [210, 90], 0, 0.1, 0.5, { a: 0.002 });
    noise(S, 0, 0.045, 0.2, { type: 'lowpass', f: 900 });
  },
  key(S) {
    tone(S, 'p50', n_('e6'), 0, 0.07, 0.17, { gate: true, r: 0.01 });
    tone(S, 'p50', n_('b6'), 0.07, 0.32, 0.17);
    tone(S, 'tri', n_('e5'), 0, 0.34, 0.15);
    tone(S, 'p12', n_('g#7'), 0.12, 0.2, 0.08);
  },
  door(S) {
    tone(S, 'sine', [120, 55], 0, 0.12, 0.55, { a: 0.002 });
    noise(S, 0.05, 0.36, 0.17, { type: 'bandpass', f: [300, 1500], q: 4 });
    tone(S, 'tri', n_('c6'), 0.36, 0.3, 0.17);
    tone(S, 'tri', n_('g6'), 0.42, 0.3, 0.11);
  },
  checkpoint(S) {
    arpeggio(S, 'p50', ['c6', 'e6', 'g6'].map(n_), 0.09, 0.1, 0.17, { gate: true, r: 0.02 });
    tone(S, 'p50', n_('c7'), 0.27, 0.45, 0.16, { vib: [8, 0.01, 0.1] });
    tone(S, 'tri', n_('c5'), 0, 0.7, 0.18);
  },
  goal(S) {
    arpeggio(S, 'p25', ['g5', 'c6', 'e6', 'g6'].map(n_), 0.09, 0.09, 0.19, { gate: true, r: 0.02 });
    tone(S, 'p25', n_('c7'), 0.36, 0.7, 0.18, { vib: [7, 0.01, 0.15] });
    tone(S, 'p50', n_('e6'), 0.36, 0.7, 0.1);
    tone(S, 'tri', n_('c3'), 0, 1.0, 0.3, { gate: true, r: 0.2 });
    tone(S, 'tri', n_('g3'), 0.36, 0.7, 0.2, { gate: true, r: 0.2 });
  },
  shoot(S) {
    noise(S, 0, 0.15, 0.2, { type: 'bandpass', f: [3200, 600], q: 1.8 });
    tone(S, 'p25', [1150, 190], 0, 0.13, 0.17, { gate: true });
  },
  snowball(S) {
    noise(S, 0, 0.22, 0.24, { type: 'lowpass', f: [2000, 450], a: 0.05 });
    tone(S, 'sine', [430, 260], 0, 0.18, 0.1, { gate: true, a: 0.03 });
  },
  bosshit(S) {
    tone(S, 'sine', [230, 35], 0, 0.42, 0.7, { a: 0.002 });
    noise(S, 0, 0.32, 0.4, { type: 'lowpass', f: [3200, 250] });
    tone(S, 'p25', [450, 90], 0, 0.26, 0.2, { gate: true, r: 0.08 });
    tone(S, 'p50', n_('a5'), 0.12, 0.14, 0.12);
  },
  tick(S) { tone(S, 'p12', 1700, 0, 0.035, 0.16, { gate: true, r: 0.012 }); },
  select(S) {
    tone(S, 'p50', 660, 0, 0.055, 0.17, { gate: true, r: 0.01 });
    tone(S, 'p50', 990, 0.055, 0.1, 0.17, { gate: true, r: 0.04 });
  },
  click(S) {
    tone(S, 'p25', 1100, 0, 0.03, 0.14, { gate: true, r: 0.01 });
    noise(S, 0, 0.018, 0.07, { type: 'bandpass', f: 3200, q: 1 });
  },
  error(S) {
    tone(S, 'saw', 150, 0, 0.1, 0.15, { gate: true, r: 0.02 });
    tone(S, 'saw', 138, 0.12, 0.16, 0.15, { gate: true, r: 0.04 });
  },
  pause(S) {
    tone(S, 'p50', [880, 660], 0, 0.08, 0.16, { gate: true, r: 0.02 });
    tone(S, 'p50', [660, 440], 0.09, 0.11, 0.16, { gate: true, r: 0.04 });
  },
  slide(S) {
    noise(S, 0, 0.3, 0.19, { type: 'bandpass', f: [1900, 700], q: 1, a: 0.04 });
    tone(S, 'tri', [135, 90], 0, 0.3, 0.14, { gate: true, a: 0.03, r: 0.08 });
  },
  walljump(S) {
    noise(S, 0, 0.06, 0.15, { type: 'bandpass', f: [2000, 3200], q: 1.5 });
    tone(S, 'p50', [330, 700], 0.03, 0.1, 0.18, { gate: true, r: 0.03 });
    tone(S, 'p50', [500, 950], 0.1, 0.11, 0.18, { gate: true, r: 0.04 });
  },
  crumble(S) {
    for (let i = 0; i < 5; i++) noise(S, i * 0.07, 0.13, 0.3, { type: 'lowpass', f: [1000 - i * 110, 300], q: 0.7, a: 0.004 });
    tone(S, 'sine', [95, 48], 0, 0.42, 0.3, { gate: true, r: 0.15 });
  },
  slam(S) {
    tone(S, 'sine', [165, 30], 0, 0.48, 0.8, { a: 0.002 });
    noise(S, 0, 0.42, 0.5, { type: 'lowpass', f: [2600, 140] });
    tone(S, 'tri', [90, 38], 0, 0.3, 0.35, { a: 0.002 });
  },
  splash(S) {
    noise(S, 0, 0.38, 0.3, { type: 'bandpass', f: [600, 2800], q: 0.8, a: 0.05 });
    tone(S, 'sine', [500, 1000], 0.12, 0.07, 0.13, { gate: true });
    tone(S, 'sine', [700, 1350], 0.2, 0.07, 0.12, { gate: true });
    tone(S, 'sine', [400, 900], 0.29, 0.08, 0.1, { gate: true });
  },
  extra(S) {
    arpeggio(S, 'p12', ['e5', 'g#5', 'b5', 'e6', 'g#6', 'b6'].map(n_), 0.075, 0.09, 0.2, { gate: true, r: 0.02 });
    tone(S, 'p25', n_('e7'), 0.45, 0.5, 0.16, { vib: [9, 0.012, 0.05] });
    tone(S, 'tri', n_('e5'), 0, 0.9, 0.18);
  },
};
SFXDEFS.land = (S) => {
  noise(S, 0, 0.08, 0.26, { type: 'lowpass', f: [900, 250] });
  tone(S, 'sine', [150, 60], 0, 0.09, 0.4, { a: 0.002 });
};
for (const k of Object.keys(JINGLES)) SFXDEFS[k] = (S) => playJingle(S, JINGLES[k]);

// ---------------------------------------------------------------------------------
// SFX playback with polyphony limiting
// ---------------------------------------------------------------------------------
const MAX_LIVE = 24, MAX_PER_NAME = 8, MIN_GAP = 0.025;
let live = [];                 // {end, name}
const lastPlay = {};

export function sfx(name, opts) {
  try {
    if (!ctx || vols.muted) return;
    const def = SFXDEFS[name];
    if (!def) return;
    const now = ctx.currentTime;
    if (ctx.state !== 'running') resumeAudio();
    if (live.length) live = live.filter((v) => v.end > now);
    const jingle = !!JINGLES[name];
    if (!jingle) {
      if (live.length >= MAX_LIVE) { sfxDropped++; return; }
      if (now - (lastPlay[name] || -1) < MIN_GAP) { sfxDropped++; return; }
      let same = 0;
      for (const v of live) if (v.name === name) same++;
      if (same >= MAX_PER_NAME) { sfxDropped++; return; }
    }
    const o = opts || EMPTY;
    const S = {
      t: now + 0.004, end: now, out: sfxBus,
      p: clamp(+o.pitch || 1, 0.25, 4),
      v: clamp(o.vol == null ? 1 : +o.vol, 0, 1.5),
    };
    def(S);
    lastPlay[name] = now;
    live.push({ end: S.end, name });
    sfxPlayed++;
    if (jingle) duckMusic(S.end - now);
  } catch (e) { /* never throw from audio */ }
}

/** Dip the music while a jingle plays, then bring it back smoothly. */
function duckMusic(dur) {
  const now = ctx.currentTime, g = duck.gain;
  const v = g.value;
  g.cancelScheduledValues(now);
  g.setValueAtTime(v, now);
  g.setTargetAtTime(0.1, now, 0.03);
  duckEnd = Math.max(now + dur, duckEnd > now ? duckEnd : 0);
  g.setTargetAtTime(1, duckEnd - 0.1, 0.25);
}

// ---------------------------------------------------------------------------------
// Music sequencer
// ---------------------------------------------------------------------------------
const LOOKAHEAD = 0.15, TICK_MS = 25;

function stepDur(tr) { return 15 / tr.bpm / musicSpeed; }

function startSession(id) {
  const c = compile(id), tr = c.tr;
  const now = ctx.currentTime;
  const hadOld = !!sess;
  if (sess) retire(sess);
  const start = now + (hadOld ? 0.16 : 0.04);
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, now);
  out.gain.setValueAtTime(0.0001, start);
  out.gain.linearRampToValueAtTime(1, start + 0.05);
  out.connect(duck);
  const se = { id, c, tr, out, fx: out, i: 0, next: start, S: { t: 0, end: 0, p: 1, v: 1, out }, nodes: [out] };
  if (tr.echo) {
    // dotted-eighth feedback delay for the melodic voices (shimmer)
    const fx = ctx.createGain(), dl = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain();
    dl.delayTime.value = (3 * 15) / tr.bpm; fb.gain.value = 0.38; wet.gain.value = 0.4;
    fx.connect(out); fx.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(out);
    se.fx = fx; se.nodes.push(fx, dl, fb, wet);
  }
  sess = se;
  paused = false;
  if (!timer) timer = setInterval(schedule, TICK_MS);
}

function retire(se) {
  try {
    const g = se.out.gain, now = ctx.currentTime, v = g.value;
    g.cancelScheduledValues(now);
    g.setValueAtTime(v, now);
    g.setTargetAtTime(0, now, 0.03);
    setTimeout(() => { for (const n of se.nodes) { try { n.disconnect(); } catch (e) { /* */ } } }, 700);
  } catch (e) { /* */ }
}

function schedule() {
  try {
    if (!sess || paused || !ctx) return;
    const now = ctx.currentTime;
    const ahead = (HAS_WINDOW && document.hidden) ? 1.4 : LOOKAHEAD;   // hidden tabs throttle timers
    if (sess.next < now - 0.1) sess.next = now + 0.02;                 // resync after a stall
    let guard = 0;
    while (sess.next < now + ahead && guard++ < 64) {
      playStep(sess, sess.i, sess.next);
      sess.next += stepDur(sess.tr);
      sess.i = (sess.i + 1) % sess.c.N;
    }
  } catch (e) { /* */ }
}

function playStep(se, i, t) {
  const { c, tr, S } = se;
  const sd = stepDur(tr);
  const tt = t + (tr.swing && (i & 1) ? tr.swing * sd : 0);
  S.t = tt; S.v = 1;
  const L = c.lead[i];
  if (L) {
    S.out = se.fx;
    tone(S, tr.leadWave, midiHz(L.midi), 0, L.len * sd * 0.93, tr.lv, { gate: true, a: 0.006, r: 0.035, sus: 0.72, dec: 0.12, vib: tr.vib && L.len >= 4 ? [5.2, 0.008, 0.2] : null });
    notesScheduled++;
  }
  const H = c.harm[i];
  if (H) {
    S.out = se.fx;
    tone(S, tr.harmWave, midiHz(H.midi), 0, H.len * sd * 0.72, tr.hv, { gate: true, a: 0.004, r: 0.025, sus: 0.6, dec: 0.08 });
    notesScheduled++;
  }
  const B = c.bass[i];
  if (B) {
    S.out = se.out;
    tone(S, 'tri', midiHz(B.midi), 0, B.len * sd * 0.88, tr.bv, { gate: true, a: 0.005, r: 0.03, sus: 0.8, dec: 0.15 });
    notesScheduled++;
  }
  const D = c.drums[i];
  if (D) {
    S.out = se.out; S.v = tr.dv == null ? 1 : tr.dv;
    notesScheduled += drumHit(S, D, 0);
  }
}

export function playMusic(id) {
  try {
    if (!id || id === 'none' || !TRACKS[id]) { stopMusic(); return; }
    if (wantedMusic === id && (sess || !ctx)) return;      // already playing: never restart
    wantedMusic = id;
    if (!ctx) return;                                      // starts as soon as initAudio() runs
    startSession(id);
  } catch (e) { /* */ }
}

export function stopMusic() {
  try {
    wantedMusic = null;
    paused = false;
    if (sess && ctx) retire(sess);
    sess = null;
    if (timer) { clearInterval(timer); timer = null; }
  } catch (e) { /* */ }
}

export function pauseMusic() {
  try {
    if (!sess || paused || !ctx) return;
    paused = true;
    const g = sess.out.gain, now = ctx.currentTime, v = g.value;
    g.cancelScheduledValues(now);
    g.setValueAtTime(v, now);
    g.setTargetAtTime(0, now, 0.02);       // already-scheduled notes go silent; position is kept
  } catch (e) { /* */ }
}

export function unpauseMusic() {
  try {
    if (!sess || !paused || !ctx) return;
    paused = false;
    const g = sess.out.gain, now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(g.value, 0.0001), now);
    g.setTargetAtTime(1, now + 0.03, 0.03);
    sess.next = now + 0.05;
  } catch (e) { /* */ }
}

export function setMusicSpeed(mult) {
  const m = +mult;
  if (isFinite(m) && m > 0) musicSpeed = clamp(m, 0.5, 2);
}

// ---------------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------------
export function initAudio() {
  try {
    if (ctx) { resumeAudio(); return true; }
    if (!AC || failed) return false;
    ctx = new AC({ latencyHint: 'interactive' });
    buildGraph();
    resumeAudio();
    if (wantedMusic) startSession(wantedMusic);
    return true;
  } catch (e) {
    failed = true; ctx = null;
    return false;
  }
}

export function resumeAudio() {
  try {
    if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
      const p = ctx.resume();
      if (p && p.catch) p.catch(() => {});
    }
  } catch (e) { /* */ }
}

export function setVolumes(v) {
  try {
    if (!v) return;
    if (typeof v.music === 'number' && isFinite(v.music)) vols.music = clamp(v.music, 0, 1);
    if (typeof v.sfx === 'number' && isFinite(v.sfx)) vols.sfx = clamp(v.sfx, 0, 1);
    if (v.muted != null) vols.muted = !!v.muted;
    applyVolumes(false);
  } catch (e) { /* */ }
}

export function getVolumes() { return { music: vols.music, sfx: vols.sfx, muted: vols.muted }; }

export function audioState() {
  return { ready: !!ctx, state: ctx ? ctx.state : 'none', music: wantedMusic };
}

export const MUSIC_TRACKS = MUSIC_IDS;

// Auto-unlock on the first user gesture (harmless if the app also calls initAudio itself).
if (HAS_WINDOW) {
  const unlock = () => { if (!ctx) initAudio(); else resumeAudio(); };
  for (const ev of ['pointerdown', 'mousedown', 'touchend', 'keydown']) {
    try { window.addEventListener(ev, unlock, { capture: true, passive: true }); } catch (e) { /* */ }
  }
  // Debug handle for headless tests / console poking.
  window.__audio = {
    audioState, trackReport, jingleDuration, sfx, playMusic, stopMusic, setVolumes,
    get notesScheduled() { return notesScheduled; },
    get sfxPlayed() { return sfxPlayed; },
    get sfxDropped() { return sfxDropped; },
    get liveSfx() { return live.length; },
    get analyser() { return analyser; },        // final output (after soft clipper)
    get analyserPre() { return analyserPre; },  // after compressor, before soft clipper
    get ctx() { return ctx; },
    get paused() { return paused; },
    get speed() { return musicSpeed; },
  };
}
