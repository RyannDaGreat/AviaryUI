/**
 * Demo "Sound design": a cinematic trailer beat built from synthesized layers. A drone pad breathes under a ten second
 * riser (filtered noise sweep + rising saw stack + whistle, pulsing faster and faster) with accelerating foley ticks and
 * a sub swell. The riser cuts out ("suck-out"), then a metallic impact lands with a sub boom, a long reverb tail and
 * scattered debris. A whoosh pans across the image, a granular cloud and a bit-crushed stutter fill the middle, a reversed
 * whoosh pulls into the tail, and a lone bell rings over the fading drone.
 */

import {
  TAU, addInto, addPanned, between, decayEnvelope, detunedStack, makeRng, metal, midiToHz,
  multiply, nextTick, normalizePeak, onePole, oscillator, pingPong, ramp, reverb, seconds, silence, smoothNoise, softClip, svf, whiteNoise,
} from './synth.js';
import { bell } from './music.js';
import { makeClip, makeLabel, makeProject, makeTrack } from './project.js';

// Timeline, in seconds.
const T = {
  drone: 0, riserStart: 1.5, ticksStart: 1.9, subSwellStart: 4.5, riserEnd: 11.55, impact: 12, debris: 12.45,
  whoosh: 14.1, cloud: 16.5, stutter: 19, tail: 22, end: 26,
};
const DRONE_NOTES = [{ midi: 28, gain: 1 }, { midi: 35, gain: 0.55 }, { midi: 40, gain: 0.5 }, { midi: 43, gain: 0.3 }, { midi: 59, gain: 0.12 }]; // E1 B1 E2 G2 B3
const DRONE_DETUNES = [-9, 8]; // cents: slow beating between the two saws of each note
const RISER_SWELL_EXPONENT = 2.2; // loudness grows with t^2.2: slow at first, violent at the end
const RISER_DETUNES = [-25, -10, 0, 12, 28]; // cents: a fat supersaw
const RISER_PULSE_DEPTH = 0.55; // how deep the speeding-up tremolo dips
const RISER_PEAK_DB = -3, IMPACT_PEAK_DB = -5, BOOM_PEAK_DB = -6, SWELL_PEAK_DB = -9; // per-layer peaks; track faders balance them
const PLATE_RATIOS = [1, 1.59, 2.14, 2.3, 2.65, 3.51, 4.06, 5.43, 6.8]; // inharmonic partials of a struck metal plate
const PLATE_HZ = 170; // fundamental of the struck plate
const PLATE_DECAY = 1.5; // s, decay time constant of the fundamental; partial k decays 1/ratio^0.7 as fast
const PLATE_DECAY_SLOPE = 0.7;
const IMPACT_DRY = 3; // s of dry hit fed to the reverb
const IMPACT_TAIL = 5; // s of reverb tail after it
const GRAIN_SOURCE_SECONDS = 3;
const CRUSH_HOLD = 6, CRUSH_LEVELS = 24; // glitch bit crusher: hold every 6th sample, 24 amplitude steps
const STUTTER_BPM = 140;

/**
 * Pure function. Power curve of length n rising from 0: (i / n)^exponent.
 *
 * @param {number} n  samples
 * @param {number} exponent
 * @returns {Float32Array}
 * @example curve(4, 2) // Float32Array [0, 0.0625, 0.25, 0.5625]
 */
function curve(n, exponent) {
  return Float32Array.from({ length: n }, (_, i) => (i / n) ** exponent);
}

/**
 * Pure function. Smoothstep 3x^2 - 2x^3 on [0, 1]: an S-shaped fade between two values.
 *
 * @param {number} x  0..1
 * @returns {number}
 * @example smoothstep(0.5) // 0.5
 * @example smoothstep(0.25) // 0.15625
 */
function smoothstep(x) {
  return x * x * (3 - 2 * x);
}

/**
 * Pure function. Running phase (in cycles) of an oscillator whose rate in Hz changes per sample.
 *
 * @param {Float32Array} rateHz
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example cumulativeCycles(Float32Array.of(1, 1, 1, 1), 2) // Float32Array [0.5, 1, 1.5, 2]
 */
function cumulativeCycles(rateHz, sampleRate) {
  const out = new Float32Array(rateHz.length);
  let phase = 0;
  for (let i = 0; i < out.length; i++) out[i] = phase += rateHz[i] / sampleRate;
  return out;
}

/**
 * Pure function. Event times that speed up (ratio < 1) or slow down (ratio > 1): the gap starts at `gap` and is
 * multiplied by `ratio` after every event; stops once the gap falls below minGap or the time passes `end`.
 *
 * @param {number} first  s
 * @param {number} gap  s
 * @param {number} ratio
 * @param {number} minGap  s
 * @param {number} end  s
 * @returns {number[]} seconds
 * @example acceleratingTimes(0, 1, 0.5, 0.2, 10) // [0, 1, 1.5]
 * @example acceleratingTimes(0, 1, 2, 0.2, 10) // [0, 1, 3, 7]
 */
function acceleratingTimes(first, gap, ratio, minGap, end) {
  const times = [];
  for (let t = first, g = gap; g >= minGap && t <= end; t += g, g *= ratio) times.push(t);
  return times;
}

/**
 * Pure function. A grain: `length` samples of `source` read from `position` at `ratio` speed (linear interpolation,
 * 2 = an octave up), Hann-windowed. Reads past the end of the source give silence.
 *
 * @param {Float32Array} source
 * @param {number} position  samples
 * @param {number} length  samples
 * @param {number} ratio
 * @returns {Float32Array}
 * @example grain(Float32Array.of(0, 1, 2, 3, 4, 5, 6, 7), 0, 4, 1) // Float32Array [0, 0.5, 2, 1.5]
 */
function grain(source, position, length, ratio) {
  const out = new Float32Array(length);
  for (let j = 0; j < length; j++) {
    const at = position + j * ratio;
    const i = Math.floor(at);
    if (i + 1 >= source.length) break;
    const read = source[i] + (source[i + 1] - source[i]) * (at - i);
    out[j] = read * (0.5 - 0.5 * Math.cos((TAU * j) / length));
  }
  return out;
}

/**
 * Pure function. Bit crusher: holds every `hold`-th sample and rounds it to `levels` steps per unit.
 *
 * @param {Float32Array} x
 * @param {number} hold  samples
 * @param {number} levels
 * @returns {Float32Array}
 * @example bitCrush(Float32Array.of(0.1, 0.2, 0.3, 0.4), 2, 4) // Float32Array [0, 0, 0.25, 0.25]
 */
function bitCrush(x, hold, levels) {
  const out = new Float32Array(x.length);
  let held = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % hold === 0) held = Math.round(x[i] * levels) / levels;
    out[i] = held;
  }
  return out;
}

/**
 * Near-pure function (advances rng). Low drone pad: five detuned-saw notes (E minor, very low), a slowly moving low-pass
 * that opens during the riser and snaps shut at the impact, and an opposite slow tremolo per side for a breathing image.
 *
 * @param {number} sr
 * @param {() => number} rng
 * @returns {Float32Array[]} [left, right], T.end seconds, peak -10 dB
 * @example dronePad(48000, makeRng(1)) // 26 s of dark pad, harmonics of 41 Hz in the spectrogram
 */
function dronePad(sr, rng) {
  const n = seconds(T.end, sr);
  const LFO_HZ = 0.17, LFO_DEPTH = 0.25, CUTOFF_WOBBLE = 0.3, WOBBLE_RATE = 0.25, Q = 1.4;
  const cutoffPoints = [[0, 180], [T.riserEnd - 0.05, 1400], [T.riserEnd, 200], [T.whoosh, 500], [T.tail, 900], [T.end, 250]];
  const side = (flip) => {
    const stack = new Float32Array(n);
    for (const { midi, gain } of DRONE_NOTES) addInto(stack, detunedStack('saw', midiToHz(midi), DRONE_DETUNES, n, sr, rng), 0, gain);
    const wobble = smoothNoise(n, sr, WOBBLE_RATE, rng);
    const cutoff = ramp(n, sr, cutoffPoints, true).map((c, i) => c * (1 + CUTOFF_WOBBLE * wobble[i]));
    return svf(stack, cutoff, Q, sr).map((v, i) => v * (1 + flip * LFO_DEPTH * Math.sin((TAU * LFO_HZ * i) / sr)));
  };
  return normalizePeak([side(1), side(-1)], -10);
}

/**
 * Near-pure function (advances rng). The riser: a band-passed noise sweep (180 Hz to 9 kHz), a saw stack rising four
 * octaves through an opening low-pass with a tremolo that speeds up from 1.5 to 18 Hz, and a sine whistle; all of it
 * growing like t^2.2. Two decorrelated sides.
 *
 * @param {number} sr
 * @param {() => number} rng
 * @returns {Float32Array[]} [left, right], T.riserEnd - T.riserStart seconds, peak RISER_PEAK_DB at the very end
 * @example riser(48000, makeRng(2)) // 10 s, spectrogram: a bright sweep climbing to the top
 */
function riser(sr, rng) {
  const n = seconds(T.riserEnd - T.riserStart, sr);
  const dur = n / sr;
  const NOISE_Q = 5, STACK_Q = 1.2, NOISE_GAIN = 4, STACK_GAIN = 0.7, WHISTLE_GAIN = 0.3;
  const swell = curve(n, RISER_SWELL_EXPONENT);
  const noiseHz = ramp(n, sr, [[0, 180], [dur, 9000]], true);
  const stackHz = ramp(n, sr, [[0, 110], [dur, 1760]], true);
  const stackCutoff = ramp(n, sr, [[0, 250], [dur, 6500]], true);
  const whistleHz = ramp(n, sr, [[0, 500], [dur, 4000]], true);
  const pulse = cumulativeCycles(ramp(n, sr, [[0, 1.5], [dur, 18]], true), sr);
  const side = () => {
    const noise = svf(whiteNoise(n, rng), noiseHz, NOISE_Q, sr, 'bandpass');
    const stack = svf(detunedStack('saw', stackHz, RISER_DETUNES, n, sr, rng), stackCutoff, STACK_Q, sr);
    const whistle = oscillator('sine', whistleHz, n, sr, { phase: rng() });
    return Float32Array.from({ length: n }, (_, i) => {
      const dip = 1 - RISER_PULSE_DEPTH * (0.5 - 0.5 * Math.cos(TAU * pulse[i]));
      return swell[i] * (NOISE_GAIN * noise[i] + STACK_GAIN * stack[i] * dip + WHISTLE_GAIN * whistle[i]);
    });
  };
  return normalizePeak([side(), side()], RISER_PEAK_DB);
}

/**
 * Near-pure function (advances rng). A sine boom: pitch falls 95 -> 32 Hz, long exponential decay, soft-clipped so the
 * second harmonic shows on small speakers, plus a low noise thump.
 *
 * @param {number} sr
 * @param {() => number} rng
 * @param {{length?: number, decay?: number, startHz?: number, endHz?: number, peakDb?: number}} [o]  s, s, Hz, Hz, dB
 * @returns {Float32Array[]} one channel (mono)
 * @example subBoom(48000, makeRng(3)) // 6 s boom, decay 1.4 s
 * @example subBoom(48000, makeRng(3), {length: 3, decay: 0.8, peakDb: -12}) // the small ping in the tail
 */
function subBoom(sr, rng, { length = 6, decay = 1.4, startHz = 95, endHz = 32, peakDb = BOOM_PEAK_DB } = {}) {
  const PITCH_TAU = 0.12, DRIVE = 1.8, THUMP_TAU = 0.05, THUMP_CUTOFF = 120, THUMP_GAIN = 0.5, ATTACK = 0.003;
  const n = seconds(length, sr);
  const env = decayEnvelope(n, sr, decay, ATTACK);
  const thump = multiply(onePole(whiteNoise(n, rng), THUMP_CUTOFF, sr), decayEnvelope(n, sr, THUMP_TAU, ATTACK));
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    phase += (TAU * (endHz + (startHz - endHz) * Math.exp(-i / sr / PITCH_TAU))) / sr;
    out[i] = Math.sin(phase) * env[i] + THUMP_GAIN * thump[i];
  }
  return normalizePeak([softClip(out, DRIVE)], peakDb);
}

/**
 * Pure function. The sub swell before the impact: a sine rising 28 -> 62 Hz under a t^2 swell with a soft-clipped
 * second harmonic.
 *
 * @param {number} sr
 * @returns {Float32Array[]} one channel (mono), T.riserEnd - T.subSwellStart seconds
 * @example subSwell(48000) // 7 s of rising low rumble, loudest at the end
 */
function subSwell(sr) {
  const SWELL_EXPONENT = 2, DRIVE = 1.5;
  const n = seconds(T.riserEnd - T.subSwellStart, sr);
  const hz = ramp(n, sr, [[0, 28], [n / sr, 62]], true);
  const swell = curve(n, SWELL_EXPONENT);
  const out = oscillator('sine', hz, n, sr).map((v, i) => v * swell[i]);
  return normalizePeak([softClip(out, DRIVE)], SWELL_PEAK_DB);
}

/**
 * Near-pure function (advances rng). The metal impact: nine inharmonic plate partials with decays that shorten up the
 * spectrum, a bright clang from the cymbal source, and a noise crack; soft-clipped, then a very long reverb.
 *
 * @param {number} sr
 * @param {() => number} rng
 * @returns {Float32Array[]} [left, right], IMPACT_DRY + IMPACT_TAIL seconds, peak IMPACT_PEAK_DB
 * @example impactHit(48000, makeRng(4)) // 8 s: a sharp spike, a ringing decay, a wide tail
 */
function impactHit(sr, rng) {
  const PARTIAL_FALLOFF = 0.35, CLANG_PITCH = 0.5, CLANG_TAU = 0.35, CRACK_TAU = 0.03, CRACK_CUTOFF = 5000;
  const BODY_GAIN = 1.2, CLANG_GAIN = 0.5, CRACK_GAIN = 1, DRIVE = 1.5, ATTACK = 0.0005;
  const n = seconds(IMPACT_DRY, sr);
  const body = new Float32Array(n);
  PLATE_RATIOS.forEach((ratio, k) => {
    const partial = oscillator('sine', PLATE_HZ * ratio, n, sr, { phase: rng() });
    const env = decayEnvelope(n, sr, PLATE_DECAY / ratio ** PLATE_DECAY_SLOPE, ATTACK * 2);
    addInto(body, multiply(partial, env), 0, 1 / (1 + k * PARTIAL_FALLOFF));
  });
  const clang = multiply(metal(n, sr, CLANG_PITCH), decayEnvelope(n, sr, CLANG_TAU, ATTACK));
  const crack = multiply(svf(whiteNoise(n, rng), CRACK_CUTOFF, 0.7, sr), decayEnvelope(n, sr, CRACK_TAU, ATTACK));
  const hit = body.map((v, i) => BODY_GAIN * v + CLANG_GAIN * clang[i] + CRACK_GAIN * crack[i]);
  const wet = reverb(softClip(hit, DRIVE), sr, { room: 0.94, damp: 0.35, wet: 0.5, dry: 0.7, tail: IMPACT_TAIL });
  return normalizePeak(wet, IMPACT_PEAK_DB);
}

/**
 * Near-pure function (advances rng). One foley tick: a narrow band of noise plus a ringing sine, very short.
 *
 * @param {number} sr
 * @param {() => number} rng
 * @param {number} hz  centre pitch of the tick
 * @param {number} tau  decay time constant (s)
 * @returns {Float32Array} peak 1
 * @example tick(48000, makeRng(5), 2800, 0.004) // a dry clock tick, about 25 ms
 */
function tick(sr, rng, hz, tau) {
  const TAIL_TAUS = 6, Q = 5, NOISE_GAIN = 2, RING_RATIO = 0.7, RING_GAIN = 0.5, ATTACK = 0.0003;
  const n = seconds(tau * TAIL_TAUS, sr);
  const env = decayEnvelope(n, sr, tau, ATTACK);
  const noise = svf(whiteNoise(n, rng), hz, Q, sr, 'bandpass');
  const ring = oscillator('sine', hz * RING_RATIO, n, sr);
  return normalizePeak([env.map((e, i) => e * (NOISE_GAIN * noise[i] + RING_GAIN * ring[i]))], 0)[0];
}

/**
 * Near-pure function (advances rng). The clock: alternating tick and tock, left and right, that accelerate by 10% per
 * beat until they melt into a buzz, getting louder.
 *
 * @param {number} sr
 * @param {() => number} rng
 * @returns {Float32Array[]} [left, right], about 9.6 s (starts at T.ticksStart)
 * @example ticks(48000, makeRng(5)) // about 40 ticks, the gaps shrinking from 1 s to 45 ms
 */
function ticks(sr, rng) {
  const GAP = 1, RATIO = 0.9, MIN_GAP = 0.045, LAST_AT = T.riserEnd - 0.2 - T.ticksStart, TAIL = 0.2;
  const TICK = { hz: 2800, tau: 0.004 }, TOCK = { hz: 1400, tau: 0.008 }, PAN = 0.35, VEL_MIN = 0.35, PEAK_DB = -6;
  const times = acceleratingTimes(0, GAP, RATIO, MIN_GAP, LAST_AT);
  const out = silence(seconds(times.at(-1) + TAIL, sr));
  times.forEach((t, k) => {
    const { hz, tau } = k % 2 ? TOCK : TICK;
    addPanned(out, tick(sr, rng, hz, tau), seconds(t, sr), VEL_MIN + (1 - VEL_MIN) * (k / times.length), k % 2 ? PAN : -PAN);
  });
  return normalizePeak(out, PEAK_DB);
}

/**
 * Near-pure function (advances rng). Debris after the impact: small metallic tinks (two inharmonic sines) at random
 * pitches and positions, thinning out over 3 s, in a small room.
 *
 * @param {number} sr
 * @param {() => number} rng
 * @returns {Float32Array[]} [left, right], about 4 s
 * @example debris(48000, makeRng(6)) // about 19 tinks, dense at first
 */
function debris(sr, rng) {
  const SPAN = 3, GAP = 0.02, RATIO = 1.2, MIN_GAP = 0.01, TAIL = 1, DEBRIS_TAIL_TAUS = 6, FADE_AWAY = 0.6; // the last tink is 60% quieter than the first
  const LOW_HZ = 1800, HIGH_HZ = 7000, TAU_MIN = 0.02, TAU_MAX = 0.12, PARTIAL = 2.76, PARTIAL_GAIN = 0.5, SPREAD = 0.8, PEAK_DB = -12;
  const times = acceleratingTimes(0, GAP, RATIO, MIN_GAP, SPAN);
  const dry = silence(seconds(SPAN + TAIL, sr));
  times.forEach((t, k) => {
    const hz = LOW_HZ * (HIGH_HZ / LOW_HZ) ** rng();
    const tau = between(rng, TAU_MIN, TAU_MAX);
    const n = seconds(tau * DEBRIS_TAIL_TAUS, sr);
    const env = decayEnvelope(n, sr, tau, 0.0003);
    const a = oscillator('sine', hz, n, sr), b = oscillator('sine', hz * PARTIAL, n, sr);
    const hit = env.map((e, i) => e * (a[i] + PARTIAL_GAIN * b[i]));
    addPanned(dry, hit, seconds(t, sr), 1 - FADE_AWAY * (k / times.length), between(rng, -SPREAD, SPREAD));
  });
  return normalizePeak(reverb(dry, sr, { room: 0.6, damp: 0.5, wet: 0.25, dry: 1, tail: TAIL }), PEAK_DB);
}

/**
 * Near-pure function (advances rng). A whoosh: noise through a band-pass that sweeps up to `highHz` and back (or only up,
 * when peakAt is near 1), a faint tonal whistle that follows the sweep, an amplitude hump and a pan that glides from
 * panFrom to panTo (S-shaped).
 *
 * @param {number} sr
 * @param {() => number} rng
 * @param {{length: number, peakAt: number, lowHz: number, highHz: number, panFrom: number, panTo: number, peakDb: number}} o
 *   length s; peakAt 0..1 = where the hump peaks; pan -1..1
 * @returns {Float32Array[]} [left, right]
 * @example whoosh(48000, makeRng(7), {length: 2.6, peakAt: 0.4, lowHz: 400, highHz: 3500, panFrom: -1, panTo: 1, peakDb: -6})
 *   // a pass from far left to far right
 */
function whoosh(sr, rng, { length, peakAt, lowHz, highHz, panFrom, panTo, peakDb }) {
  const Q = 1.8, WHISTLE_RATIO = 0.8, WHISTLE_GAIN = 0.06, END_RATIO = 1.4;
  const n = seconds(length, sr);
  const hz = ramp(n, sr, [[0, lowHz], [length * peakAt, highHz], [length, lowHz * END_RATIO]], true);
  const hump = ramp(n, sr, [[0, 0], [length * peakAt, 1], [length, 0]]).map((v) => v * v);
  const noise = svf(whiteNoise(n, rng), hz, Q, sr, 'bandpass');
  const whistle = oscillator('sine', hz.map((h) => h * WHISTLE_RATIO), n, sr);
  const mono = Float32Array.from({ length: n }, (_, i) => hump[i] * (noise[i] + WHISTLE_GAIN * whistle[i]));
  const pan = Float32Array.from({ length: n }, (_, i) => panFrom + (panTo - panFrom) * smoothstep(i / n));
  const out = addPanned(silence(n), mono, 0, 1, pan);
  return normalizePeak(out, peakDb);
}

/**
 * Pure function. The material the grains are cut from: a minor arpeggio of glassy bells over a chorused saw that opens
 * up.
 *
 * @param {number} sr
 * @param {() => number} rng
 * @returns {Float32Array} mono, GRAIN_SOURCE_SECONDS long
 * @example grainSource(48000, makeRng(8)) // 3 s of bells and buzz
 */
function grainSource(sr, rng) {
  const NOTES = [64, 67, 71, 76, 79, 83, 71, 67], NOTE_GAP = 0.35, BELL_GAIN = 0.6, SAW_HZ = 164.81, SAW_GAIN = 0.35, SAW_Q = 1.5;
  const n = seconds(GRAIN_SOURCE_SECONDS, sr);
  const out = new Float32Array(n);
  NOTES.forEach((m, k) => addInto(out, bell(midiToHz(m), 0.3, 0.9, sr), seconds(k * NOTE_GAP, sr), BELL_GAIN));
  const saw = svf(detunedStack('saw', SAW_HZ, [-10, 9], n, sr, rng), ramp(n, sr, [[0, 500], [GRAIN_SOURCE_SECONDS, 3500]], true), SAW_Q, sr);
  return addInto(out, saw, 0, SAW_GAIN);
}

/**
 * Near-pure function (advances rng). The granular cloud: grains of 20-80 ms from random places in the source, at
 * octave/fifth pitch ratios, randomly panned, some bit-crushed; the density grows from 8 to 70 grains a second.
 *
 * @param {number} sr
 * @param {() => number} rng
 * @param {Float32Array} source  from grainSource
 * @returns {Float32Array[]} [left, right], T.stutter - T.cloud seconds
 * @example cloud(48000, makeRng(9), grainSource(48000, makeRng(8))) // 2.5 s of sparkle thickening into a swarm
 */
function cloud(sr, rng, source) {
  const RATIOS = [0.5, 0.75, 1, 1.5, 2], DENSITY = [8, 70], DENSITY_EXPONENT = 1.5, GRAIN = [0.02, 0.08], CRUSH_SHARE = 0.25;
  const PEAK_DB = -8, GAIN_MIN = 0.3, JITTER = [0.5, 1.5], SPREAD = 0.9;
  const dur = T.stutter - T.cloud;
  const out = silence(seconds(dur, sr));
  for (let t = 0; t < dur;) {
    const density = DENSITY[0] + (DENSITY[1] - DENSITY[0]) * (t / dur) ** DENSITY_EXPONENT;
    const length = seconds(between(rng, ...GRAIN), sr);
    const ratio = RATIOS[Math.floor(rng() * RATIOS.length)];
    const position = Math.floor(rng() * (source.length - length * ratio - 1));
    const raw = grain(source, position, length, ratio);
    const g = rng() < CRUSH_SHARE ? bitCrush(raw, CRUSH_HOLD, CRUSH_LEVELS) : raw;
    addPanned(out, g, seconds(t, sr), GAIN_MIN + (1 - GAIN_MIN) * rng(), between(rng, -SPREAD, SPREAD));
    t += (1 / density) * between(rng, ...JITTER);
  }
  return normalizePeak(out, PEAK_DB);
}

/**
 * Near-pure function (advances rng). The stutter: sixteenth-note grains gated by an 8-step pattern, the pitch stepping
 * through an arpeggio and the slice moving every bar, bit-crushed; the last 0.45 s repeats one slice faster and faster
 * with rising pitch.
 *
 * @param {number} sr
 * @param {Float32Array} source  from grainSource
 * @returns {Float32Array[]} [left, right], T.tail - T.stutter + 0.1 seconds
 * @example stutter(48000, grainSource(48000, makeRng(8))) // 3.1 s: a tight rhythm, then a rising machine-gun
 */
function stutter(sr, source) {
  const MASK = [1, 0, 1, 1, 0, 1, 0, 1], ARP = [1, 1.5, 2, 1.5, 1.25, 1.5, 2, 3], SLICES = [0.2, 1.1, 0.7, 1.6]; // slice starts (s)
  const BAR_STEPS = 8, GATE_END = 2.55, GATE_SHARE = 0.85, PAN = 0.6, PEAK_DB = -7;
  const BUILD = { gap: 0.1, ratio: 0.85, minGap: 0.012, pitchStep: 0.12, share: 0.9, slice: 1.6 };
  const step = 60 / STUTTER_BPM / 4;
  const out = silence(seconds(T.tail - T.stutter + 0.1, sr));
  for (let s = 0; s * step < GATE_END; s++) {
    if (!MASK[s % MASK.length]) continue;
    const slice = seconds(SLICES[Math.floor(s / BAR_STEPS) % SLICES.length], sr);
    const g = bitCrush(grain(source, slice, seconds(step * GATE_SHARE, sr), ARP[s % ARP.length]), CRUSH_HOLD, CRUSH_LEVELS);
    addPanned(out, g, seconds(s * step, sr), 1, s % 2 ? PAN : -PAN);
  }
  const rise = acceleratingTimes(GATE_END, BUILD.gap, BUILD.ratio, BUILD.minGap, T.tail - T.stutter);
  rise.forEach((t, k) => {
    const gap = (rise[k + 1] ?? t + BUILD.minGap) - t;
    const g = bitCrush(grain(source, seconds(BUILD.slice, sr), seconds(gap * BUILD.share, sr), 1 + BUILD.pitchStep * k), CRUSH_HOLD, CRUSH_LEVELS);
    addPanned(out, g, seconds(t, sr), 1, k % 2 ? PAN : -PAN);
  });
  return normalizePeak(out, PEAK_DB);
}

/**
 * Near-pure function (new arrays). The lone bell over the tail: two bells a fifth apart through a ping-pong delay and a
 * big reverb.
 *
 * @param {number} sr
 * @returns {Float32Array[]} [left, right], at most T.end - T.tail seconds
 * @example tailBell(48000) // 4 s of ringing, echoing glass
 */
function tailBell(sr) {
  const NOTES = [{ midi: 76, at: 0, gain: 0.8 }, { midi: 83, at: 0.25, gain: 0.5 }], PEAK_DB = -12;
  const dry = new Float32Array(seconds(1, sr));
  for (const { midi, at, gain } of NOTES) addInto(dry, bell(midiToHz(midi), 0.2, 0.8, sr), seconds(at, sr), gain);
  const echoed = pingPong(dry, sr, { time: 0.5, feedback: 0.5, mix: 0.5, tail: 2 });
  const wet = reverb(echoed, sr, { room: 0.92, damp: 0.3, wet: 0.45, dry: 1, tail: 1 });
  return normalizePeak(wet.map((c) => c.slice(0, seconds(T.end - T.tail, sr))), PEAK_DB);
}

/**
 * Pure function. Volume-envelope points of the drone track: swells in, dips hard for the suck-out and the impact, blooms
 * back, and fades away at the end.
 *
 * @param {number} sr
 * @returns {{t: number, v: number}[]}
 * @example droneEnvelope(48000)[0] // {t: 0, v: 0}
 */
function droneEnvelope(sr) {
  const DIP = 0.15;
  const points = [[0, 0], [3, 0.7], [10.5, 0.8], [T.riserEnd, DIP], [T.impact + 0.6, DIP], [T.impact + 1.4, 0.55], [T.whoosh + 2, 0.75], [T.tail - 1, 0.9], [T.tail, 1], [T.end, 0]];
  return points.map(([t, v]) => ({ t: seconds(t, sr), v }));
}

/**
 * Near-pure function (new ids; deterministic audio from a fixed seed). Builds the "Sound design" project.
 *
 * @param {number} sampleRate
 * @returns {Promise<import('../audio/types.js').Project>}
 * @example await buildSoundDesign(48000) // 7 tracks (Drone, Riser, Sub, Impact, Whoosh, Glitch, Foley), 8 labels, 26 s
 */
export async function buildSoundDesign(sampleRate) {
  const sr = sampleRate;
  const rng = makeRng(19840707);
  const at = (sec) => seconds(sec, sr);

  const drone = dronePad(sr, rng);
  await nextTick();
  const riserLayer = riser(sr, rng);
  await nextTick();
  const swell = subSwell(sr);
  const boom = subBoom(sr, rng);
  const ping = subBoom(sr, rng, { length: 3, decay: 0.8, startHz: 70, endHz: 40, peakDb: -12 });
  await nextTick();
  const hit = impactHit(sr, rng);
  const bellTail = tailBell(sr);
  await nextTick();
  const clock = ticks(sr, rng);
  const tinks = debris(sr, rng);
  await nextTick();
  const pass = whoosh(sr, rng, { length: 2.6, peakAt: 0.4, lowHz: 400, highHz: 3500, panFrom: -1, panTo: 1, peakDb: -6 });
  const pull = whoosh(sr, rng, { length: 3, peakAt: 0.97, lowHz: 300, highHz: 6000, panFrom: 1, panTo: -1, peakDb: -8 });
  await nextTick();
  const source = grainSource(sr, rng);
  const swarm = cloud(sr, rng, source);
  const machine = stutter(sr, source);

  const tracks = [
    makeTrack('Drone', 6, [makeClip('Drone pad', 0, drone, { fadeIn: at(1), fadeOut: at(3) })], { height: 3, volume: 0, envelope: droneEnvelope(sr) }),
    makeTrack('Riser', 1, [makeClip('Riser', at(T.riserStart), riserLayer, { fadeOut: at(0.02) })], { height: 4, view: 'both', volume: -5 }),
    makeTrack('Sub', 3, [
      makeClip('Sub swell', at(T.subSwellStart), swell, { fadeIn: at(1), fadeOut: at(0.02) }),
      makeClip('Boom', at(T.impact), boom, { fadeOut: at(1.5) }),
      makeClip('Sub ping', at(T.tail), ping, { fadeOut: at(0.8) }),
    ], { height: 3, volume: -2 }),
    makeTrack('Impact', 2, [
      makeClip('Impact', at(T.impact), hit, { fadeOut: at(2) }),
      makeClip('Tail bell', at(T.tail), bellTail, { fadeOut: at(1) }),
    ], { height: 4, view: 'both', volume: -3 }),
    makeTrack('Whoosh', 5, [
      makeClip('Whoosh pass', at(T.whoosh), pass, { fadeIn: at(0.15), fadeOut: at(0.4) }),
      makeClip('Reverse whoosh', at(T.stutter), pull, { fadeIn: at(0.8), fadeOut: at(0.05) }),
    ], { height: 3, volume: 0 }),
    makeTrack('Glitch', 4, [
      makeClip('Grain cloud', at(T.cloud), swarm, { fadeIn: at(0.2), fadeOut: at(0.1) }),
      makeClip('Stutter', at(T.stutter), machine, { fadeOut: at(0.05) }),
    ], { height: 3, volume: -1, pan: -0.15 }),
    makeTrack('Foley', 7, [
      makeClip('Ticking clock', at(T.ticksStart), clock),
      makeClip('Debris', at(T.debris), tinks, { fadeOut: at(0.5) }),
    ], { height: 3, volume: -2, pan: 0.15 }),
  ];
  const labels = [
    makeLabel(0, at(T.riserStart), 'Drone in'),
    makeLabel(at(T.riserStart), at(T.riserEnd), 'Riser'),
    makeLabel(at(T.riserEnd), at(T.impact), 'Suck-out'),
    makeLabel(at(T.impact), at(T.whoosh), 'Impact'),
    makeLabel(at(T.whoosh), at(T.cloud), 'Whoosh'),
    makeLabel(at(T.cloud), at(T.stutter), 'Glitch cloud'),
    makeLabel(at(T.stutter), at(T.tail), 'Stutter'),
    makeLabel(at(T.tail), at(T.end), 'Tail'),
  ];
  return makeProject('Sound design', sr, tracks, labels);
}
