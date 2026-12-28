/**
 * Musical instruments and note sequencing for the demos, built on synth.js.
 *
 * An instrument is (freq Hz, gate s, velocity 0..1, sampleRate) => Float32Array (mono note including its release).
 * A note is {beat, len (beats), midi, vel?}.
 */

import {
  TAU, adsr, addInto, detunedStack, midiToHz, oscillator, seconds, sineCycles, softClip, svf, multiply,
} from './synth.js';

/**
 * Pure function. Samples per beat.
 *
 * @param {number} bpm
 * @param {number} sampleRate
 * @returns {number} (not rounded)
 * @example beatLength(120, 48000) // 24000
 */
export function beatLength(bpm, sampleRate) {
  return (60 / bpm) * sampleRate;
}

/**
 * Pure function. Swing: delays notes on the odd steps of a grid (sixteenths by default) by `swing` of a step.
 *
 * @param {number} beat
 * @param {number} swing  0 (straight) .. 0.5 (heavy shuffle)
 * @param {number} [grid=0.25]  step in beats (0.5 swings eighths)
 * @returns {number} beat
 * @example swingBeat(0.25, 0.3) // 0.325
 * @example swingBeat(0.5, 0.3) // 0.5 (on the eighth: unchanged)
 * @example swingBeat(1.5, 0.3, 0.5) // 1.65
 */
export function swingBeat(beat, swing, grid = 0.25) {
  const step = beat / grid;
  const odd = Math.abs(step - Math.round(step)) < 1e-6 && Math.round(step) % 2 === 1;
  return odd ? beat + swing * grid : beat;
}

/**
 * Command (mutates dest). Places a one-shot sample (drum hit) at each beat.
 *
 * @param {Float32Array} dest
 * @param {Float32Array} hit
 * @param {(number|{beat: number, vel: number})[]} beats
 * @param {{bpm: number, sampleRate: number, offset?: number, gain?: number, swing?: number, grid?: number}} o
 * @returns {Float32Array} dest
 * @example placeHits(drums, kick(48000, rng), [0, 2.5, 4, 6.5], {bpm: 96, sampleRate: 48000}) // two bars of kicks
 */
export function placeHits(dest, hit, beats, { bpm, sampleRate, offset = 0, gain = 1, swing = 0, grid = 0.25 }) {
  const spb = beatLength(bpm, sampleRate);
  for (const b of beats) {
    const { beat, vel } = typeof b === 'number' ? { beat: b, vel: 1 } : b;
    addInto(dest, hit, offset + Math.round(swingBeat(beat, swing, grid) * spb), gain * vel);
  }
  return dest;
}

/**
 * Command (mutates dest). Renders notes with an instrument into dest.
 *
 * @param {Float32Array} dest
 * @param {{beat: number, len: number, midi: number, vel?: number}[]} notes
 * @param {(freq: number, gate: number, vel: number, sampleRate: number) => Float32Array} instrument
 * @param {{bpm: number, sampleRate: number, offset?: number, gain?: number, swing?: number, grid?: number,
 *          humanize?: () => number}} o  offset in samples; swing/grid as in swingBeat; humanize returns a timing nudge in seconds per note
 * @returns {Float32Array} dest
 * @example renderNotes(buf, [{beat: 0, len: 1, midi: 60}], electricPiano, {bpm: 96, sampleRate: 48000}) // a middle C
 */
export function renderNotes(dest, notes, instrument, { bpm, sampleRate, offset = 0, gain = 1, swing = 0, grid = 0.25, humanize }) {
  const spb = beatLength(bpm, sampleRate);
  for (const n of notes) {
    const start = offset + Math.round(swingBeat(n.beat, swing, grid) * spb + (humanize ? humanize() * sampleRate : 0));
    const note = instrument(midiToHz(n.midi), (n.len * spb) / sampleRate, n.vel ?? 1, sampleRate);
    addInto(dest, note, start, gain);
  }
  return dest;
}

/**
 * Pure function. Expands chords ({beat, len, notes: midi[], vel?}) into single notes, optionally strummed.
 *
 * @param {{beat: number, len: number, notes: number[], vel?: number}[]} chords
 * @param {number} [strumBeats=0]  delay between successive chord notes
 * @returns {{beat: number, len: number, midi: number, vel: number}[]}
 * @example chordNotes([{beat: 0, len: 2, notes: [60, 64]}], 0.02) // [{beat:0,len:2,midi:60,vel:1},{beat:0.02,len:1.98,midi:64,vel:1}]
 */
export function chordNotes(chords, strumBeats = 0) {
  return chords.flatMap((c) =>
    c.notes.map((midi, k) => ({ beat: c.beat + k * strumBeats, len: c.len - k * strumBeats, midi, vel: c.vel ?? 1 })),
  );
}

// ------------------------------------------------------------------------------------------------ instruments

/**
 * Pure function. Electric piano (two-operator FM, 1:1 with a decaying index, plus a short 14:1 "tine" ping).
 *
 * @param {number} freq
 * @param {number} gate  seconds held
 * @param {number} vel  0..1
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example electricPiano(261.63, 1, 0.8, 48000) // a warm, bell-edged middle C, 1.25 s
 */
export function electricPiano(freq, gate, vel, sampleRate) {
  const RELEASE = 0.25, RELEASE_TAU = 0.07, BODY_TAU = 1.5, BARK_TAU = 0.3, TINE_TAU = 0.035, TINE_RATIO = 14, REF_HZ = 220;
  const tau = BODY_TAU * (REF_HZ / freq) ** 0.4; // low notes ring longer
  const g = seconds(gate, sampleRate);
  const n = g + seconds(RELEASE, sampleRate);
  const out = new Float32Array(n);
  const pc = freq / sampleRate; // cycles per sample
  const tine = freq * TINE_RATIO < sampleRate * 0.4 ? 0.2 * vel : 0; // keep the tine below Nyquist
  const attack = seconds(0.002, sampleRate);
  const kBody = Math.exp(-1 / (tau * sampleRate)), kBark = Math.exp(-1 / (BARK_TAU * sampleRate));
  const kTine = Math.exp(-1 / (TINE_TAU * sampleRate)), kRel = Math.exp(-1 / (RELEASE_TAU * sampleRate));
  let body = 1, bark = 1, ping = 1, rel = 1;
  for (let i = 0; i < n; i++) {
    if (i >= g) rel *= kRel;
    const env = body * Math.min(1, i / attack) * (i < g ? 1 : rel * (1 - (i - g) / (n - g)));
    const index = vel * (1.8 * bark + 0.5);
    const p = pc * i;
    const y = sineCycles(p + (index / TAU) * sineCycles(p)) + tine * ping * sineCycles(TINE_RATIO * p);
    out[i] = env * y * (0.4 + 0.6 * vel);
    body *= kBody;
    bark *= kBark;
    ping *= kTine;
  }
  return out;
}

/**
 * Pure function. Soft bell / celesta (FM 1:3.5, long decay).
 *
 * @param {number} freq
 * @param {number} gate
 * @param {number} vel
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example bell(1046.5, 0.5, 0.7, 48000) // a glassy C6, about 2 s of ring
 */
export function bell(freq, gate, vel, sampleRate) {
  const RING = 2.2, TAU_BODY = 0.6, TAU_INDEX = 0.15, RATIO = 3.5;
  const n = seconds(RING, sampleRate);
  const out = new Float32Array(n);
  const pc = freq / sampleRate;
  const attack = seconds(0.001, sampleRate);
  const kBody = Math.exp(-1 / (TAU_BODY * sampleRate)), kIndex = Math.exp(-1 / (TAU_INDEX * sampleRate));
  const INDEX = 1.2;
  let body = 1, index = INDEX / TAU;
  for (let i = 0; i < n; i++) {
    const p = pc * i;
    out[i] = vel * Math.min(1, i / attack) * body * (1 - i / n) * sineCycles(p + index * sineCycles(RATIO * p));
    body *= kBody;
    index *= kIndex;
  }
  return out;
}

/**
 * Pure function. Round sub bass: sine with a little 2nd and 3rd harmonic, gently saturated so it reads on small speakers.
 *
 * @param {number} freq
 * @param {number} gate
 * @param {number} vel
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example subBass(55, 0.5, 1, 48000) // a round A1
 */
export function subBass(freq, gate, vel, sampleRate) {
  const env = adsr(seconds(gate, sampleRate), sampleRate, { attack: 0.008, decay: 0.35, sustain: 0.65, release: 0.09 });
  const out = new Float32Array(env.length);
  const pc = freq / sampleRate;
  for (let i = 0; i < env.length; i++) {
    const p = pc * i;
    out[i] = env[i] * vel * (sineCycles(p) + 0.25 * sineCycles(2 * p) + 0.08 * sineCycles(3 * p));
  }
  return softClip(out, 1.3);
}

/**
 * Pure function. Synth bass: saw plus square sub through a lowpass with a plucky filter envelope.
 *
 * @param {number} freq
 * @param {number} gate
 * @param {number} vel
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example sawBass(55, 0.25, 1, 48000) // a punchy eighth-note A1
 */
export function sawBass(freq, gate, vel, sampleRate) {
  const env = adsr(seconds(gate, sampleRate), sampleRate, { attack: 0.003, decay: 0.2, sustain: 0.75, release: 0.05 });
  const n = env.length;
  const saw = oscillator('saw', freq, n, sampleRate);
  const sub = oscillator('square', freq / 2, n, sampleRate);
  const BASE_CUTOFF = 180, ENV_CUTOFF = 1400 * vel, FILTER_TAU = 0.09;
  const cutoff = Float32Array.from({ length: n }, (_, i) => BASE_CUTOFF + ENV_CUTOFF * Math.exp(-i / (FILTER_TAU * sampleRate)));
  const mix = saw.map((v, i) => 0.7 * v + 0.35 * sub[i]);
  return softClip(multiply(svf(mix, cutoff, 1.1, sampleRate), env), 1.2).map((v) => v * vel);
}

/**
 * Pure function. Plucky square/saw blip for arpeggios.
 *
 * @param {number} freq
 * @param {number} gate
 * @param {number} vel
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example pluck(880, 0.1, 0.8, 48000) // a short bright A5 blip
 */
export function pluck(freq, gate, vel, sampleRate) {
  const env = adsr(seconds(gate, sampleRate), sampleRate, { attack: 0.002, decay: 0.08, sustain: 0.15, release: 0.12 });
  const n = env.length;
  const sq = oscillator('square', freq, n, sampleRate, { width: 0.3 });
  const saw = oscillator('saw', freq * 1.004, n, sampleRate);
  const cutoff = Float32Array.from({ length: n }, (_, i) => 900 + 5000 * vel * Math.exp(-i / (0.05 * sampleRate)));
  return multiply(svf(sq.map((v, i) => 0.6 * v + 0.4 * saw[i]), cutoff, 1.4, sampleRate), env).map((v) => v * vel);
}

/**
 * Pure function. Lead synth: detuned saws plus a quieter square an octave down, delayed vibrato, filter envelope.
 *
 * @param {number} freq
 * @param {number} gate
 * @param {number} vel
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example leadSynth(659.26, 0.5, 0.9, 48000) // a singing E5
 */
export function leadSynth(freq, gate, vel, sampleRate) {
  const env = adsr(seconds(gate, sampleRate), sampleRate, { attack: 0.01, decay: 0.25, sustain: 0.8, release: 0.15 });
  const n = env.length;
  const VIBRATO_HZ = 5.5, VIBRATO_DEPTH = 0.006, VIBRATO_DELAY = 0.18; // depth ±10 cents, after 180 ms
  const f = Float32Array.from({ length: n }, (_, i) => {
    const t = i / sampleRate;
    const depth = VIBRATO_DEPTH * Math.min(1, Math.max(0, (t - VIBRATO_DELAY) / VIBRATO_DELAY));
    return freq * (1 + depth * Math.sin(TAU * VIBRATO_HZ * t));
  });
  const saws = detunedStack('saw', f, [-9, 9], n, sampleRate);
  const sub = oscillator('square', f.map((v) => v / 2), n, sampleRate);
  const cutoff = Float32Array.from({ length: n }, (_, i) => 2200 + 3500 * Math.exp(-i / (0.12 * sampleRate)));
  const mix = saws.map((v, i) => v + 0.3 * sub[i]);
  return multiply(svf(mix, cutoff, 0.9, sampleRate), env).map((v) => v * vel);
}

/**
 * Pure function. Chord stab: a five-saw "supersaw" through a lowpass that closes quickly.
 *
 * @param {number} freq
 * @param {number} gate
 * @param {number} vel
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example stab(220, 0.25, 1, 48000) // a short bright A3 stab
 */
export function stab(freq, gate, vel, sampleRate) {
  const env = adsr(seconds(gate, sampleRate), sampleRate, { attack: 0.004, decay: 0.15, sustain: 0.5, release: 0.12 });
  const n = env.length;
  const saws = detunedStack('saw', freq, [-14, -6, 0, 6, 14], n, sampleRate);
  const cutoff = Float32Array.from({ length: n }, (_, i) => 1200 + 4200 * Math.exp(-i / (0.08 * sampleRate)));
  return multiply(svf(saws, cutoff, 0.8, sampleRate), env).map((v) => v * vel);
}

/**
 * Pure function. One channel of a warm pad: every chord note as detuned saws with a slow attack and long release
 * (unfiltered: filter the bus afterwards). Render twice with different detunes for a wide stereo pad.
 *
 * @param {{beat: number, len: number, notes: number[]}[]} chords
 * @param {number} length  samples of the output
 * @param {number} bpm
 * @param {number} sampleRate
 * @param {number[]} detunes  cents
 * @param {{attack?: number, release?: number}} [shape]
 * @returns {Float32Array}
 * @example padChannel([{beat: 0, len: 8, notes: [57, 60, 64]}], 240000, 96, 48000, [-8, 4]) // 5 s of A minor pad
 */
export function padChannel(chords, length, bpm, sampleRate, detunes, { attack = 0.6, release = 1.2 } = {}) {
  const out = new Float32Array(length);
  const spb = beatLength(bpm, sampleRate);
  for (const c of chords) {
    const start = Math.round(c.beat * spb);
    const gate = Math.round(c.len * spb);
    const env = adsr(gate, sampleRate, { attack, decay: 1, sustain: 0.85, release });
    for (const midi of c.notes) {
      const tone = detunedStack('saw', midiToHz(midi), detunes, env.length, sampleRate);
      addInto(out, multiply(tone, env), start, 1 / Math.sqrt(c.notes.length));
    }
  }
  return out;
}
