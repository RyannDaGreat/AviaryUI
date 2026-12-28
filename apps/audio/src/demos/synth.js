/**
 * Synthesis primitives for the built-in demos: units, a seeded PRNG, control signals, band-limited oscillators,
 * envelopes, filters, noise, drums, a reverb, a ping-pong delay and mixing helpers.
 *
 * Pure JS on Float32Arrays (no Web Audio), so it runs in a browser and in node. A signal is a mono Float32Array; a
 * function that says Channels takes or returns Float32Array[] ([left, right]). Randomness always comes from an rng made
 * by makeRng, so every demo renders the same samples every time.
 *
 * Tested by agents/.scratchpad/audio/demos/test_synth.mjs (the @example values) and by rendering and analysing every
 * demo (agents/.scratchpad/audio/demos/render.mjs).
 */

export const TAU = 2 * Math.PI;

// ------------------------------------------------------------------------------------------------ units

/**
 * Pure function. MIDI note number to frequency (A4 = 69 = 440 Hz, equal temperament).
 *
 * @param {number} midi
 * @returns {number} Hz
 * @example midiToHz(69) // 440
 * @example midiToHz(60) // 261.6255653005986 (middle C)
 */
export function midiToHz(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

/**
 * Pure function. Decibels to linear gain.
 *
 * @param {number} db
 * @returns {number}
 * @example dbToGain(-6) // 0.5011872336272722
 * @example dbToGain(0) // 1
 */
export function dbToGain(db) {
  return 10 ** (db / 20);
}

/**
 * Pure function. Linear gain to decibels.
 *
 * @param {number} gain  > 0
 * @returns {number}
 * @example gainToDb(0.5) // -6.020599913279624
 */
export function gainToDb(gain) {
  return 20 * Math.log10(gain);
}

/**
 * Pure function. Seconds to a whole number of samples.
 *
 * @param {number} sec
 * @param {number} sampleRate
 * @returns {number}
 * @example seconds(1.5, 48000) // 72000
 * @example seconds(0.0001, 48000) // 5
 */
export function seconds(sec, sampleRate) {
  return Math.round(sec * sampleRate);
}

/**
 * Pure function. Cents to a frequency ratio.
 *
 * @param {number} cents
 * @returns {number}
 * @example centsToRatio(1200) // 2
 * @example centsToRatio(-7) // 0.9959646...
 */
export function centsToRatio(cents) {
  return 2 ** (cents / 1200);
}

// ------------------------------------------------------------------------------------------------ randomness

/**
 * Pure function. Makes a seeded PRNG (mulberry32). The returned function is near-pure (each call advances its own
 * private state); two rngs made from the same seed return the same sequence.
 *
 * @param {number} seed  any 32-bit integer
 * @returns {() => number} uniform in [0, 1)
 * @example const rng = makeRng(1); rng() // 0.6270739405881613, then 0.002735721180215478, ...
 */
export function makeRng(seed) {
  let state = seed >>> 0;
  return function rng() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Near-pure function (advances rng). Uniform random number in [lo, hi).
 *
 * @param {() => number} rng
 * @param {number} lo
 * @param {number} hi
 * @returns {number}
 * @example between(makeRng(1), 10, 20) // 16.27...
 */
export function between(rng, lo, hi) {
  return lo + (hi - lo) * rng();
}

// ------------------------------------------------------------------------------------------------ control signals

/**
 * Pure function. Piecewise-linear control signal through [seconds, value] points, held flat outside them.
 *
 * @param {number} length  samples
 * @param {number} sampleRate
 * @param {[number, number][]} points  sorted by time
 * @param {boolean} [exponential=false]  interpolate in the log domain (for frequencies; values must be > 0)
 * @returns {Float32Array}
 * @example ramp(5, 4, [[0, 0], [1, 4]]) // Float32Array [0, 1, 2, 3, 4]
 * @example ramp(3, 2, [[0, 100], [1, 400]], true) // Float32Array [100, 200, 400] (one octave per half second)
 */
export function ramp(length, sampleRate, points, exponential = false) {
  const out = new Float32Array(length);
  const pts = exponential ? points.map(([t, v]) => [t, Math.log(v)]) : points;
  const last = pts.length - 1;
  let k = 0;
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    while (k < last && pts[k + 1][0] <= t) k++;
    let v;
    if (t <= pts[0][0]) v = pts[0][1];
    else if (k >= last) v = pts[last][1];
    else {
      const [t0, v0] = pts[k];
      const [t1, v1] = pts[k + 1];
      v = v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
    out[i] = exponential ? Math.exp(v) : v;
  }
  return out;
}

/**
 * Near-pure function (advances rng). Smooth random wobble in [-1, 1]: random knots rateHz times a second joined by
 * cosine interpolation. Used for wind gusts, slow pitch drift and filter wander.
 *
 * @param {number} length  samples
 * @param {number} sampleRate
 * @param {number} rateHz  knots per second
 * @param {() => number} rng
 * @returns {Float32Array}
 * @example smoothNoise(48000, 48000, 2, makeRng(3)) // one second that turns direction about twice, values in [-1, 1]
 */
export function smoothNoise(length, sampleRate, rateHz, rng) {
  const step = sampleRate / rateHz;
  const knots = Float32Array.from({ length: Math.ceil(length / step) + 2 }, () => rng() * 2 - 1);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const x = i / step;
    const k = Math.floor(x);
    const w = 0.5 - 0.5 * Math.cos(Math.PI * (x - k));
    out[i] = knots[k] + (knots[k + 1] - knots[k]) * w;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ oscillators

/**
 * Pure function. PolyBLEP residual that removes most aliasing from a unit step at phase 0 of a phase ramp.
 *
 * @param {number} t   phase in [0, 1)
 * @param {number} dt  phase increment per sample (freq / sampleRate)
 * @returns {number}
 * @example polyBlep(0.5, 0.01) // 0 (far from the step)
 * @example polyBlep(0, 0.01) // -1 (right on the step)
 */
export function polyBlep(t, dt) {
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

const SHAPES = new Set(['sine', 'saw', 'square', 'triangle']);
const SINE_SIZE = 4096; // table entries per cycle; linear interpolation error < 3e-7 (-130 dB)
const SINE_TABLE = Float32Array.from({ length: SINE_SIZE + 1 }, (_, i) => Math.sin((TAU * i) / SINE_SIZE));

/**
 * Pure function. Fast table sine of a phase given in cycles (sin(2π·p)).
 *
 * @param {number} p  phase in cycles, any real number
 * @returns {number}
 * @example sineCycles(0.25) // 1
 * @example sineCycles(1.5) // 0 (approximately)
 */
export function sineCycles(p) {
  const x = (p - Math.floor(p)) * SINE_SIZE;
  const i = x | 0;
  return SINE_TABLE[i] + (SINE_TABLE[i + 1] - SINE_TABLE[i]) * (x - i);
}

/**
 * Pure function. A band-limited oscillator ('saw' and 'square' use polyBLEP; 'triangle' is naive, its harmonics fall
 * at 12 dB/octave so it aliases little). Output in [-1, 1].
 *
 * @param {'sine'|'saw'|'square'|'triangle'} shape
 * @param {number|Float32Array} freq  Hz, constant or one value per sample (sweeps, vibrato)
 * @param {number} length  samples
 * @param {number} sampleRate
 * @param {{phase?: number, width?: number}} [options]  start phase in [0, 1); pulse width of 'square'
 * @returns {Float32Array}
 * @example oscillator('sine', 12000, 4, 48000) // Float32Array [0, 1, 0, -1] (approximately)
 * @example oscillator('saw', 110, 48000, 48000) // one second of a clean 110 Hz sawtooth
 */
export function oscillator(shape, freq, length, sampleRate, { phase = 0, width = 0.5 } = {}) {
  if (!SHAPES.has(shape)) throw new Error(`oscillator: unknown shape "${shape}"`);
  const out = new Float32Array(length);
  const constant = typeof freq === 'number';
  const inv = 1 / sampleRate;
  let p = phase;
  if (shape === 'sine') {
    for (let i = 0; i < length; i++) {
      out[i] = sineCycles(p);
      p += (constant ? freq : freq[i]) * inv;
      if (p >= 1) p -= Math.floor(p);
    }
  } else if (shape === 'saw') {
    for (let i = 0; i < length; i++) {
      const dt = (constant ? freq : freq[i]) * inv;
      out[i] = 2 * p - 1 - polyBlep(p, dt);
      p += dt;
      if (p >= 1) p -= Math.floor(p);
    }
  } else if (shape === 'square') {
    for (let i = 0; i < length; i++) {
      const dt = (constant ? freq : freq[i]) * inv;
      let q = p - width;
      if (q < 0) q += 1;
      out[i] = (p < width ? 1 : -1) + polyBlep(p, dt) - polyBlep(q, dt);
      p += dt;
      if (p >= 1) p -= Math.floor(p);
    }
  } else {
    for (let i = 0; i < length; i++) {
      out[i] = 1 - 4 * Math.abs(p - 0.5);
      p += (constant ? freq : freq[i]) * inv;
      if (p >= 1) p -= Math.floor(p);
    }
  }
  return out;
}

/**
 * Pure function. Sum of oscillators at freq * ratio for each detune (cents), averaged: the classic "supersaw" thickener.
 *
 * @param {'sine'|'saw'|'square'|'triangle'} shape
 * @param {number|Float32Array} freq  Hz
 * @param {number[]} detunes  cents, one oscillator each
 * @param {number} length
 * @param {number} sampleRate
 * @param {() => number} [rng]  random start phases when given (near-pure then: advances rng)
 * @returns {Float32Array}
 * @example detunedStack('saw', 110, [-7, 0, 7], 48000, 48000) // a chorused 110 Hz saw, peak about 1
 */
export function detunedStack(shape, freq, detunes, length, sampleRate, rng) {
  const out = new Float32Array(length);
  for (const cents of detunes) {
    const ratio = centsToRatio(cents);
    const f = typeof freq === 'number' ? freq * ratio : freq.map((v) => v * ratio);
    addInto(out, oscillator(shape, f, length, sampleRate, { phase: rng ? rng() : 0 }), 0, 1 / detunes.length);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ envelopes

/**
 * Pure function. ADSR envelope: linear attack, exponential decay to sustain, then a release that reaches exactly 0.
 * Length is gateLength + release.
 *
 * @param {number} gateLength  samples the note is held
 * @param {number} sampleRate
 * @param {{attack?: number, decay?: number, sustain?: number, release?: number}} [shape]
 *   attack and release in seconds; decay is the time constant (s) of the fall to sustain
 * @returns {Float32Array}
 * @example adsr(4800, 48000, {attack: 0.01, decay: 0.05, sustain: 0.5, release: 0.1})
 *   // 0.1 s gate + 0.1 s release: rises to 1 by 10 ms, settles near 0.5, ends at 0
 */
export function adsr(gateLength, sampleRate, { attack = 0.005, decay = 0.1, sustain = 0.7, release = 0.2 } = {}) {
  const a = Math.max(1, seconds(attack, sampleRate));
  const r = Math.max(1, seconds(release, sampleRate));
  const decaySamples = Math.max(1, decay * sampleRate);
  const RELEASE_TIME_CONSTANTS = 6; // the exponential is 52 dB down at the end of the release
  const out = new Float32Array(gateLength + r);
  let level = 0;
  for (let i = 0; i < gateLength; i++) {
    level = i < a ? i / a : sustain + (1 - sustain) * Math.exp(-(i - a) / decaySamples);
    out[i] = level;
  }
  for (let i = 0; i < r; i++) {
    const x = i / r;
    out[gateLength + i] = level * Math.exp(-RELEASE_TIME_CONSTANTS * x) * (1 - x);
  }
  return out;
}

/**
 * Pure function. Percussive envelope: linear attack then exponential decay with time constant tau, ending at 0.
 *
 * @param {number} length  samples
 * @param {number} sampleRate
 * @param {number} tau  decay time constant (s)
 * @param {number} [attack=0.001]  seconds
 * @returns {Float32Array}
 * @example decayEnvelope(48000, 48000, 0.1) // 1 at 1 ms, 0.37 at 0.1 s, 0 at the end
 */
export function decayEnvelope(length, sampleRate, tau, attack = 0.001) {
  const a = Math.max(1, seconds(attack, sampleRate));
  const k = 1 / (tau * sampleRate);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = (i < a ? i / a : Math.exp(-(i - a) * k)) * (1 - i / length);
  return out;
}

// ------------------------------------------------------------------------------------------------ filters

/**
 * Pure function. RBJ-cookbook biquad coefficients (normalized by a0). 'bandpass' has 0 dB peak gain.
 *
 * @param {'lowpass'|'highpass'|'bandpass'|'notch'|'peaking'|'highshelf'|'lowshelf'} type
 * @param {number} freq  Hz
 * @param {number} q
 * @param {number} sampleRate
 * @param {number} [gainDb=0]  for 'peaking' and shelves
 * @returns {{b0: number, b1: number, b2: number, a1: number, a2: number}}
 * @example biquadCoeffs('lowpass', 1000, Math.SQRT1_2, 48000) // {b0: 0.00391, b1: 0.00782, b2: 0.00391, a1: -1.8153, a2: 0.8310}
 */
export function biquadCoeffs(type, freq, q, sampleRate, gainDb = 0) {
  const w = (TAU * freq) / sampleRate;
  const cw = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const A = 10 ** (gainDb / 40);
  const sqA = 2 * Math.sqrt(A) * alpha;
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lowpass') [b0, b1, b2, a0, a1, a2] = [(1 - cw) / 2, 1 - cw, (1 - cw) / 2, 1 + alpha, -2 * cw, 1 - alpha];
  else if (type === 'highpass') [b0, b1, b2, a0, a1, a2] = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2, 1 + alpha, -2 * cw, 1 - alpha];
  else if (type === 'bandpass') [b0, b1, b2, a0, a1, a2] = [alpha, 0, -alpha, 1 + alpha, -2 * cw, 1 - alpha];
  else if (type === 'notch') [b0, b1, b2, a0, a1, a2] = [1, -2 * cw, 1, 1 + alpha, -2 * cw, 1 - alpha];
  else if (type === 'peaking') [b0, b1, b2, a0, a1, a2] = [1 + alpha * A, -2 * cw, 1 - alpha * A, 1 + alpha / A, -2 * cw, 1 - alpha / A];
  else if (type === 'highshelf')
    [b0, b1, b2, a0, a1, a2] = [
      A * (A + 1 + (A - 1) * cw + sqA), -2 * A * (A - 1 + (A + 1) * cw), A * (A + 1 + (A - 1) * cw - sqA),
      A + 1 - (A - 1) * cw + sqA, 2 * (A - 1 - (A + 1) * cw), A + 1 - (A - 1) * cw - sqA,
    ];
  else if (type === 'lowshelf')
    [b0, b1, b2, a0, a1, a2] = [
      A * (A + 1 - (A - 1) * cw + sqA), 2 * A * (A - 1 - (A + 1) * cw), A * (A + 1 - (A - 1) * cw - sqA),
      A + 1 + (A - 1) * cw + sqA, -2 * (A - 1 + (A + 1) * cw), A + 1 + (A - 1) * cw - sqA,
    ];
  else throw new Error(`biquadCoeffs: unknown type "${type}"`);
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

/**
 * Pure function. Runs a biquad over a signal (direct form I).
 *
 * @param {Float32Array} x
 * @param {{b0: number, b1: number, b2: number, a1: number, a2: number}} c  from biquadCoeffs
 * @returns {Float32Array} same length
 * @example biquad(oscillator('sine', 10000, 4800, 48000), biquadCoeffs('lowpass', 200, 0.7, 48000)) // ~ -68 dB, near silence
 */
export function biquad(x, c) {
  const y = new Float32Array(x.length);
  const { b0, b1, b2, a1, a2 } = c;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xn = x[i];
    const yn = b0 * xn + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = xn;
    y2 = y1;
    y1 = yn;
    y[i] = yn;
  }
  return y;
}

const SVF_MODES = { lowpass: 0, bandpass: 1, highpass: 2 };
const SVF_UPDATE_MASK = 15; // a moving cutoff is re-read every 16 samples (0.33 ms at 48 kHz): smooth and cheap

/**
 * Pure function. Topology-preserving state-variable filter (Zavalishin/Cytomic), stable for any cutoff movement, so it
 * is the filter for sweeps. 'bandpass' is normalized to 0 dB at the centre.
 *
 * @param {Float32Array} x
 * @param {number|Float32Array} cutoff  Hz, constant or one value per sample
 * @param {number} q  resonance (0.707 = flat Butterworth-like)
 * @param {number} sampleRate
 * @param {'lowpass'|'bandpass'|'highpass'} [mode='lowpass']
 * @returns {Float32Array}
 * @example svf(whiteNoise(48000, makeRng(1)), ramp(48000, 48000, [[0, 200], [1, 8000]], true), 4, 48000)
 *   // one second of a resonant filter sweep rising through the noise
 */
export function svf(x, cutoff, q, sampleRate, mode = 'lowpass') {
  const m = SVF_MODES[mode];
  if (m === undefined) throw new Error(`svf: unknown mode "${mode}"`);
  const y = new Float32Array(x.length);
  const constant = typeof cutoff === 'number';
  const k = 1 / q;
  const maxCutoff = sampleRate * 0.49; // tan() diverges at Nyquist
  let ic1 = 0, ic2 = 0, a1 = 0, a2 = 0, a3 = 0;
  const setup = (fc) => {
    const g = Math.tan((Math.PI * Math.min(Math.max(fc, 1), maxCutoff)) / sampleRate);
    a1 = 1 / (1 + g * (g + k));
    a2 = g * a1;
    a3 = g * a2;
  };
  if (constant) setup(cutoff);
  for (let i = 0; i < x.length; i++) {
    if (!constant && (i & SVF_UPDATE_MASK) === 0) setup(cutoff[i]);
    const v0 = x[i];
    const v3 = v0 - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    y[i] = m === 0 ? v2 : m === 1 ? k * v1 : v0 - k * v1 - v2;
  }
  return y;
}

/**
 * Pure function. One-pole lowpass or highpass (6 dB/octave); highpass is the DC blocker.
 *
 * @param {Float32Array} x
 * @param {number} cutoff  Hz
 * @param {number} sampleRate
 * @param {'lowpass'|'highpass'} [mode='lowpass']
 * @returns {Float32Array}
 * @example onePole(new Float32Array(48000).fill(0.5), 20, 48000, 'highpass') // DC removed: ends near 0
 */
export function onePole(x, cutoff, sampleRate, mode = 'lowpass') {
  const a = Math.exp((-TAU * cutoff) / sampleRate);
  const y = new Float32Array(x.length);
  const high = mode === 'highpass';
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    s = (1 - a) * x[i] + a * s;
    y[i] = high ? x[i] - s : s;
  }
  return y;
}

// ------------------------------------------------------------------------------------------------ noise

/**
 * Near-pure function (advances rng). White noise, uniform in [-1, 1) (RMS 0.577).
 *
 * @param {number} length
 * @param {() => number} rng
 * @returns {Float32Array}
 * @example whiteNoise(3, makeRng(1)) // Float32Array [0.254, -0.995, 0.509]
 */
export function whiteNoise(length, rng) {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = rng() * 2 - 1;
  return out;
}

/**
 * Near-pure function (advances rng). Pink noise (-3 dB/octave, Paul Kellet's refined filter), RMS about 0.1.
 *
 * @param {number} length
 * @param {() => number} rng
 * @returns {Float32Array}
 * @example pinkNoise(48000, makeRng(1)) // one second of soft "shhh" with more low end than white noise
 */
export function pinkNoise(length, rng) {
  const out = new Float32Array(length);
  const PINK_GAIN = 0.11;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < length; i++) {
    const w = rng() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * PINK_GAIN;
    b6 = w * 0.115926;
  }
  return out;
}

/**
 * Near-pure function (advances rng). Brown (red) noise, -6 dB/octave: a leaky random walk, RMS about 0.2.
 *
 * @param {number} length
 * @param {() => number} rng
 * @returns {Float32Array}
 * @example brownNoise(48000, makeRng(1)) // one second of deep rumble
 */
export function brownNoise(length, rng) {
  const out = new Float32Array(length);
  const STEP = 0.02, LEAK = 0.998, BROWN_GAIN = 3.5; // leak keeps the walk centred; gain brings RMS near 0.2
  let s = 0;
  for (let i = 0; i < length; i++) {
    s = (s + STEP * (rng() * 2 - 1)) * LEAK;
    out[i] = s * BROWN_GAIN;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ drums

/**
 * Near-pure function (advances rng). Kick drum: a sine whose pitch drops fast, a noise click, soft-clipped for punch.
 *
 * @param {number} sampleRate
 * @param {() => number} rng
 * @param {{pitchStart?: number, pitchEnd?: number, pitchTau?: number, decay?: number, click?: number, drive?: number}} [o]
 * @returns {Float32Array} peak about 1
 * @example kick(48000, makeRng(1)) // a punchy 0.9 s kick sweeping 160 Hz -> 48 Hz
 */
export function kick(sampleRate, rng, { pitchStart = 160, pitchEnd = 48, pitchTau = 0.035, decay = 0.3, click = 0.25, drive = 1.6 } = {}) {
  const TAIL_TAUS = 3;
  const n = seconds(decay * TAIL_TAUS, sampleRate);
  const env = decayEnvelope(n, sampleRate, decay, 0.0015);
  const out = new Float32Array(n);
  const clickTau = 0.003 * sampleRate;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    phase += (TAU * (pitchEnd + (pitchStart - pitchEnd) * Math.exp(-t / pitchTau))) / sampleRate;
    out[i] = Math.tanh(drive * (Math.sin(phase) * env[i] + click * (rng() * 2 - 1) * Math.exp(-i / clickTau))) / Math.tanh(drive);
  }
  return out;
}

/**
 * Near-pure function (advances rng). Snare: two drum-head sines plus bright noise.
 *
 * @param {number} sampleRate
 * @param {() => number} rng
 * @param {{tone?: number, decay?: number, noise?: number, brightness?: number}} [o]  brightness = noise lowpass Hz
 * @returns {Float32Array}
 * @example snare(48000, makeRng(2)) // a 0.5 s crisp snare
 */
export function snare(sampleRate, rng, { tone = 185, decay = 0.13, noise = 0.8, brightness = 9000 } = {}) {
  const n = seconds(decay * 4, sampleRate);
  const toneEnv = decayEnvelope(n, sampleRate, 0.05);
  const noiseEnv = decayEnvelope(n, sampleRate, decay);
  const body = oscillator('sine', tone, n, sampleRate);
  const overtone = oscillator('sine', tone * 1.78, n, sampleRate);
  const hiss = svf(svf(whiteNoise(n, rng), brightness, 0.7, sampleRate), 1200, 0.7, sampleRate, 'highpass');
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = toneEnv[i] * (0.6 * body[i] + 0.3 * overtone[i]) + noise * noiseEnv[i] * hiss[i] * 1.6;
  return out;
}

const METAL_HZ = [205.3, 304.4, 369.6, 522.7, 540, 800]; // the six square waves of the classic analogue hi-hat

/**
 * Pure function. Metallic cymbal source: six detuned band-limited squares, high-passed.
 *
 * @param {number} length
 * @param {number} sampleRate
 * @param {number} [pitch=1]  multiplies all six frequencies
 * @returns {Float32Array}
 * @example metal(4800, 48000) // 0.1 s of clangy hi-hat tone
 */
export function metal(length, sampleRate, pitch = 1) {
  const out = new Float32Array(length);
  for (const f of METAL_HZ) addInto(out, oscillator('square', f * pitch, length, sampleRate, { width: 0.5 }), 0, 1 / 6);
  return svf(svf(out, 7000, 0.8, sampleRate, 'highpass'), 10000, 0.9, sampleRate, 'bandpass');
}

/**
 * Near-pure function (advances rng). Hi-hat (closed by default; a longer decay makes it open).
 *
 * @param {number} sampleRate
 * @param {() => number} rng
 * @param {{decay?: number, pitch?: number}} [o]
 * @returns {Float32Array}
 * @example hihat(48000, makeRng(3), {decay: 0.25}) // open hat
 */
export function hihat(sampleRate, rng, { decay = 0.035, pitch = 1 } = {}) {
  const n = seconds(decay * 5, sampleRate);
  const env = decayEnvelope(n, sampleRate, decay, 0.0005);
  const tone = metal(n, sampleRate, pitch);
  const hiss = svf(whiteNoise(n, rng), 8000, 0.7, sampleRate, 'highpass');
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = env[i] * (1.2 * tone[i] + 0.35 * hiss[i]);
  return out;
}

/**
 * Near-pure function (advances rng). Hand clap: three quick noise bursts then a short tail, band-passed near 1.2 kHz.
 *
 * @param {number} sampleRate
 * @param {() => number} rng
 * @returns {Float32Array}
 * @example clap(48000, makeRng(4)) // a 0.4 s clap
 */
export function clap(sampleRate, rng) {
  const n = seconds(0.4, sampleRate);
  const BURST_GAP = 0.011, BURST_TAU = 0.004, TAIL_TAU = 0.09, BURSTS = 3;
  const env = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const b = Math.floor(t / BURST_GAP);
    env[i] = b < BURSTS ? Math.exp(-(t - b * BURST_GAP) / BURST_TAU) : 0.8 * Math.exp(-(t - BURSTS * BURST_GAP) / TAIL_TAU);
  }
  const body = svf(whiteNoise(n, rng), 1200, 1.4, sampleRate, 'bandpass');
  return body.map((v, i) => v * env[i] * 2.2 * (1 - i / n));
}

/**
 * Near-pure function (advances rng). Shaker: high noise with a soft attack.
 *
 * @param {number} sampleRate
 * @param {() => number} rng
 * @param {number} [decay=0.03]
 * @returns {Float32Array}
 * @example shaker(48000, makeRng(5)) // a 0.15 s "tss"
 */
export function shaker(sampleRate, rng, decay = 0.03) {
  const n = seconds(decay * 5, sampleRate);
  const env = decayEnvelope(n, sampleRate, decay, 0.008);
  const hiss = svf(whiteNoise(n, rng), 6500, 1.2, sampleRate, 'bandpass');
  return hiss.map((v, i) => v * env[i]);
}

/**
 * Near-pure function (advances rng). Crash cymbal: metal plus noise with a long decay.
 *
 * @param {number} sampleRate
 * @param {() => number} rng
 * @param {number} [decay=0.9]
 * @returns {Float32Array}
 * @example crash(48000, makeRng(6)) // a 3.6 s crash
 */
export function crash(sampleRate, rng, decay = 0.9) {
  const n = seconds(decay * 4, sampleRate);
  const env = decayEnvelope(n, sampleRate, decay, 0.002);
  const tone = metal(n, sampleRate, 1.37);
  const hiss = svf(whiteNoise(n, rng), 4000, 0.7, sampleRate, 'highpass');
  return tone.map((v, i) => env[i] * (0.7 * v + 0.45 * hiss[i]));
}

// ------------------------------------------------------------------------------------------------ space

const FREEVERB_COMBS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]; // samples at 44.1 kHz (Jezar's Freeverb)
const FREEVERB_ALLPASSES = [556, 441, 341, 225];
const FREEVERB_SPREAD = 23; // right channel delay offset (samples at 44.1 kHz)
const FREEVERB_RATE = 44100;
const FREEVERB_INPUT_GAIN = 0.015;

/**
 * Pure function. Stereo Freeverb (8 damped combs + 4 allpasses per channel). Returns dry + wet with a tail added.
 *
 * @param {Channels|Float32Array} input  mono or stereo
 * @param {number} sampleRate
 * @param {{room?: number, damp?: number, wet?: number, dry?: number, tail?: number}} [o]
 *   room 0..1 (decay length), damp 0..1 (high-frequency loss), wet/dry linear gains, tail seconds appended
 * @returns {Float32Array[]} [left, right], input length + tail
 * @example reverb([kick(48000, makeRng(1))], 48000, {room: 0.9, wet: 0.4, tail: 3}) // a kick in a big hall
 */
export function reverb(input, sampleRate, { room = 0.8, damp = 0.3, wet = 0.3, dry = 1, tail = 2 } = {}) {
  const inL = input instanceof Float32Array ? input : input[0];
  const inR = input instanceof Float32Array ? input : (input[1] ?? input[0]);
  const len = inL.length;
  const n = len + seconds(tail, sampleRate);
  const scale = sampleRate / FREEVERB_RATE;
  const feedback = room * 0.28 + 0.7;
  const d = damp * 0.4;
  const WET_SCALE = 3; // Freeverb's own wet scaling, so wet 0.3 is a moderate amount
  const channel = (spread, dryIn) => {
    const combs = FREEVERB_COMBS.map((c) => new Float32Array(Math.round((c + spread) * scale)));
    const aps = FREEVERB_ALLPASSES.map((c) => new Float32Array(Math.round((c + spread) * scale)));
    const ci = new Int32Array(combs.length), ai = new Int32Array(aps.length), store = new Float64Array(combs.length);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i < len ? (inL[i] + inR[i]) * FREEVERB_INPUT_GAIN : 0;
      let acc = 0;
      for (let c = 0; c < combs.length; c++) {
        const buf = combs[c];
        const y = buf[ci[c]];
        store[c] = y * (1 - d) + store[c] * d;
        buf[ci[c]] = x + store[c] * feedback;
        if (++ci[c] >= buf.length) ci[c] = 0;
        acc += y;
      }
      for (let a = 0; a < aps.length; a++) {
        const buf = aps[a];
        const b = buf[ai[a]];
        buf[ai[a]] = acc + b * 0.5;
        acc = b - acc;
        if (++ai[a] >= buf.length) ai[a] = 0;
      }
      out[i] = acc * wet * WET_SCALE + (i < len ? dryIn[i] * dry : 0);
    }
    return out;
  };
  return [channel(0, inL), channel(FREEVERB_SPREAD, inR)];
}

/**
 * Pure function. Ping-pong delay: echoes alternate left and right, each echo low-passed a little.
 *
 * @param {Channels|Float32Array} input  mono or stereo
 * @param {number} sampleRate
 * @param {{time?: number, feedback?: number, mix?: number, tail?: number, tone?: number}} [o]
 *   time s between echoes, feedback 0..1, mix = echo gain, tail s appended, tone = echo lowpass Hz
 * @returns {Float32Array[]} [left, right]
 * @example pingPong(oscillator('saw', 440, 4800, 48000), 48000, {time: 0.375}) // a blip echoing L, R, L, ...
 */
export function pingPong(input, sampleRate, { time = 0.375, feedback = 0.45, mix = 0.35, tail = 2, tone = 4000 } = {}) {
  const inL = input instanceof Float32Array ? input : input[0];
  const inR = input instanceof Float32Array ? input : (input[1] ?? input[0]);
  const len = inL.length;
  const n = len + seconds(tail, sampleRate);
  const D = seconds(time, sampleRate);
  const lp = Math.exp((-TAU * tone) / sampleRate);
  const bufL = new Float32Array(D), bufR = new Float32Array(D);
  const L = new Float32Array(n), R = new Float32Array(n);
  let idx = 0, sL = 0, sR = 0;
  for (let i = 0; i < n; i++) {
    const xm = i < len ? 0.5 * (inL[i] + inR[i]) : 0;
    const dl = bufL[idx], dr = bufR[idx];
    sL = (1 - lp) * dl + lp * sL;
    sR = (1 - lp) * dr + lp * sR;
    bufL[idx] = xm + sR * feedback;
    bufR[idx] = sL * feedback;
    if (++idx >= D) idx = 0;
    L[i] = (i < len ? inL[i] : 0) + mix * dl;
    R[i] = (i < len ? inR[i] : 0) + mix * dr;
  }
  return [L, R];
}

// ------------------------------------------------------------------------------------------------ mixing

/**
 * Command (mutates dest). Adds src * gain into dest starting at offset; whatever falls outside dest is dropped.
 *
 * @param {Float32Array} dest
 * @param {Float32Array} src
 * @param {number} [offset=0]  samples, may be negative
 * @param {number} [gain=1]
 * @returns {Float32Array} dest
 * @example addInto(new Float32Array(4), Float32Array.of(1, 1), 3, 0.5) // Float32Array [0, 0, 0, 0.5]
 */
export function addInto(dest, src, offset = 0, gain = 1) {
  const from = Math.max(0, -offset);
  const to = Math.min(src.length, dest.length - offset);
  for (let i = from; i < to; i++) dest[i + offset] += src[i] * gain;
  return dest;
}

/**
 * Pure function. Equal-power pan gains, normalized so the centre is unity in both channels.
 *
 * @param {number} pan  -1 (left) .. 1 (right)
 * @returns {[number, number]} [left gain, right gain]
 * @example panGains(0) // [1, 1]
 * @example panGains(-1) // [1.414, 0]
 */
export function panGains(pan) {
  const angle = ((pan + 1) * Math.PI) / 4;
  return [Math.cos(angle) * Math.SQRT2, Math.sin(angle) * Math.SQRT2];
}

/**
 * Command (mutates dest). Adds a mono signal into stereo channels with a constant or moving pan.
 *
 * @param {Float32Array[]} dest  [left, right]
 * @param {Float32Array} src  mono
 * @param {number} offset  samples
 * @param {number} gain
 * @param {number|Float32Array} pan  -1..1, constant or one value per src sample
 * @returns {Float32Array[]} dest
 * @example addPanned(silence(48000), oscillator('sine', 440, 4800, 48000), 0, 0.5, -0.5) // a beep left of centre
 */
export function addPanned(dest, src, offset, gain, pan) {
  if (typeof pan === 'number') {
    const [gl, gr] = panGains(pan);
    addInto(dest[0], src, offset, gain * gl);
    addInto(dest[1], src, offset, gain * gr);
    return dest;
  }
  const from = Math.max(0, -offset);
  const to = Math.min(src.length, dest[0].length - offset);
  for (let i = from; i < to; i++) {
    const [gl, gr] = panGains(pan[i]);
    dest[0][i + offset] += src[i] * gain * gl;
    dest[1][i + offset] += src[i] * gain * gr;
  }
  return dest;
}

/**
 * Pure function. Silent channels.
 *
 * @param {number} length
 * @param {number} [channelCount=2]
 * @returns {Float32Array[]}
 * @example silence(3) // [Float32Array [0, 0, 0], Float32Array [0, 0, 0]]
 */
export function silence(length, channelCount = 2) {
  return Array.from({ length: channelCount }, () => new Float32Array(length));
}

/**
 * Command (mutates x). Linear fade-in and fade-out at both ends so a clip never starts or stops with a click.
 *
 * @param {Float32Array} x
 * @param {number} sampleRate
 * @param {number} [fadeSec=0.004]
 * @returns {Float32Array} x
 * @example fadeEdges(new Float32Array(480).fill(1), 48000, 0.001) // first and last 48 samples ramp to/from 0
 */
export function fadeEdges(x, sampleRate, fadeSec = 0.004) {
  const f = Math.min(seconds(fadeSec, sampleRate), x.length >> 1);
  for (let i = 0; i < f; i++) {
    const g = i / f;
    x[i] *= g;
    x[x.length - 1 - i] *= g;
  }
  return x;
}

/**
 * Pure function. Absolute peak over all channels.
 *
 * @param {Float32Array[]} channels
 * @returns {number}
 * @example peakOf([Float32Array.of(0.2, -0.7), Float32Array.of(0.5, 0)]) // 0.7 (as float32: 0.699999988079071)
 */
export function peakOf(channels) {
  let p = 0;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) p = Math.max(p, Math.abs(ch[i]));
  return p;
}

/**
 * Pure function. RMS over all channels (silent samples included).
 *
 * @param {Float32Array[]} channels
 * @returns {number}
 * @example rmsOf([Float32Array.of(1, -1, 1, -1)]) // 1
 */
export function rmsOf(channels) {
  let s = 0, n = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) s += ch[i] * ch[i];
    n += ch.length;
  }
  return Math.sqrt(s / Math.max(1, n));
}

/**
 * Command (mutates channels). Multiplies every sample by gain.
 *
 * @param {Float32Array[]} channels
 * @param {number} gain
 * @returns {Float32Array[]} channels
 * @example scaleInPlace([Float32Array.of(0.5, -1)], 0.5) // [Float32Array [0.25, -0.5]]
 */
export function scaleInPlace(channels, gain) {
  for (const ch of channels) for (let i = 0; i < ch.length; i++) ch[i] *= gain;
  return channels;
}

/**
 * Command (mutates channels). Scales so the peak sits at peakDb dBFS.
 *
 * @param {Float32Array[]} channels
 * @param {number} peakDb
 * @returns {Float32Array[]} channels
 * @example normalizePeak([Float32Array.of(0.25, -0.5)], -6) // [Float32Array [0.2506, -0.5012]]
 */
export function normalizePeak(channels, peakDb) {
  const p = peakOf(channels);
  if (p === 0) throw new Error('normalizePeak: signal is silent');
  return scaleInPlace(channels, dbToGain(peakDb) / p);
}

/**
 * Command (mutates channels). Scales so the RMS of the given sample range sits at rmsDb dBFS.
 *
 * @param {Float32Array[]} channels
 * @param {number} rmsDb
 * @param {number} [from=0]  measure from this sample
 * @param {number} [to]  ... to this sample (default: the end)
 * @returns {Float32Array[]} channels
 * @example normalizeRms([oscillator('sine', 440, 48000, 48000)], -18) // a sine at -18 dBFS RMS (peak -15)
 */
export function normalizeRms(channels, rmsDb, from = 0, to = channels[0].length) {
  const r = rmsOf(channels.map((c) => c.subarray(from, to)));
  if (r === 0) throw new Error('normalizeRms: signal is silent');
  return scaleInPlace(channels, dbToGain(rmsDb) / r);
}

/**
 * Pure function. Look-ahead peak limiter: the gain drops smoothly just before each peak so no sample exceeds the
 * ceiling, then recovers with the release time. Linked across channels (stereo image stays put).
 *
 * @param {Float32Array[]} channels
 * @param {number} sampleRate
 * @param {{ceilingDb?: number, lookahead?: number, release?: number}} [o]  lookahead and release in seconds
 * @returns {Float32Array[]} new channels, peak <= ceiling
 * @example limit([Float32Array.of(0.2, 1.5, 0.2)], 48000, {ceilingDb: 0}) // the 1.5 comes out at 1
 */
export function limit(channels, sampleRate, { ceilingDb = -1, lookahead = 0.003, release = 0.1 } = {}) {
  const n = channels[0].length;
  const c = dbToGain(ceilingDb);
  const L = Math.max(1, seconds(lookahead, sampleRate));
  const req = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (const ch of channels) m = Math.max(m, Math.abs(ch[i]));
    req[i] = m > c ? c / m : 1;
  }
  // g[i] = min(req[i .. i+L]) via a monotonic deque, then release smoothing, then a backward box average over L.
  const gmin = new Float32Array(n);
  const dq = new Int32Array(n);
  let head = 0, tail = 0, next = 0;
  for (let i = 0; i < n; i++) {
    for (; next <= Math.min(n - 1, i + L); next++) {
      while (tail > head && req[dq[tail - 1]] >= req[next]) tail--;
      dq[tail++] = next;
    }
    while (dq[head] < i) head++;
    gmin[i] = req[dq[head]];
  }
  const rel = 1 - Math.exp(-1 / (release * sampleRate));
  let g = 1;
  for (let i = 0; i < n; i++) {
    g = Math.min(gmin[i], g + (1 - g) * rel);
    gmin[i] = g;
  }
  let sum = 0;
  const gain = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    sum += gmin[i] - (i >= L ? gmin[i - L] : 1);
    gain[i] = (sum + L) / L;
  }
  return channels.map((ch) => ch.map((v, i) => v * gain[i]));
}

/**
 * Command (mutates x). Soft saturation: tanh(drive * x) / tanh(drive), unity gain for small signals near full scale.
 *
 * @param {Float32Array} x
 * @param {number} drive  > 0; 1 = gentle, 4 = heavy
 * @returns {Float32Array} x
 * @example softClip(Float32Array.of(1, 0.5), 2) // Float32Array [1, 0.792]
 */
export function softClip(x, drive) {
  const norm = 1 / Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(drive * x[i]) * norm;
  return x;
}

/**
 * Pure function. Elementwise product of two signals (the shorter length wins).
 *
 * @param {Float32Array} a
 * @param {Float32Array} b
 * @returns {Float32Array}
 * @example multiply(Float32Array.of(1, 2, 3), Float32Array.of(0.5, 0.5)) // Float32Array [0.5, 1]
 */
export function multiply(a, b) {
  const n = Math.min(a.length, b.length);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = a[i] * b[i];
  return out;
}

/**
 * Near-pure function (resolves after a macrotask). Yields to the event loop so a browser stays responsive between
 * heavy synthesis steps.
 *
 * @returns {Promise<void>}
 * @example await nextTick()
 */
export function nextTick() {
  return new Promise((resolve) => setTimeout(resolve));
}
