/**
 * Pure math helpers for the synthesizer. Nothing here touches Web Audio objects.
 */

const A4_FREQUENCY = 440; // Hz, concert pitch
const A4_MIDI = 69; // MIDI note number of A4
const SEMITONES_PER_OCTAVE = 12;
const VELOCITY_EXPONENT = 1.5; // loudness curve: soft notes are clearly quieter than loud notes
export const SILENCE = 1e-3; // amplitude ratio treated as silent (-60 dB). Voices end when their envelope falls below it.
const BRIGHTNESS_AT_ZERO_VELOCITY = 0.6; // filter cutoff scale for the softest note
const MIN_CUTOFF = 40; // Hz. An exponential ramp needs a positive value and below 40 Hz nothing is left of any note.
const NYQUIST_FRACTION = 0.45; // filter cutoffs stay below this fraction of the sample rate (aliasing and filter instability)

// mulberry32 generator constants (a published 32-bit integer hash, not tuning values)
const MULBERRY_STEP = 0x6d2b79f5;
const MULBERRY_MIX_A = 15;
const MULBERRY_MIX_B = 7;
const MULBERRY_MIX_C = 14;
const MULBERRY_OR_A = 61;
const UINT32_RANGE = 4294967296;

const REVERB_PREDELAY = 0.02; // s, gap between the direct sound and the start of the late tail
const REVERB_DECAY_DB = 60; // the tail falls by this many dB over rt60 seconds
const REVERB_FIRST_SMOOTHING = 0.9; // one-pole filter coefficient at the start of the tail (bright)
const REVERB_LAST_SMOOTHING = 0.15; // one-pole filter coefficient at the end of the tail (dark)
const REVERB_STEREO_SEED_STEP = 1013; // different noise for the left and right channel
const EARLY_TAP_DELAYS = [0.011, 0.017, 0.023, 0.031, 0.043, 0.058]; // s, early reflections
const EARLY_TAP_GAINS = [0.7, 0.55, 0.45, 0.35, 0.3, 0.2];
const EARLY_TAP_STEREO_OFFSET = 0.0007; // s, shifts the taps of the right channel

/**
 * Pure function. Frequency in Hz of a (possibly fractional) MIDI note number.
 *
 * @param {number} midi - MIDI note number, 69 is A4
 * @returns {number}
 *
 * @example midiToFreq(69) // 440
 * @example midiToFreq(60) // 261.6256
 * @example midiToFreq(81) // 880
 */
export function midiToFreq(midi) {
  return A4_FREQUENCY * 2 ** ((midi - A4_MIDI) / SEMITONES_PER_OCTAVE);
}

/**
 * Pure function. Loudness curve from a velocity of 0 to 1 to an amplitude factor of 0 to 1.
 *
 * @param {number} velocity - 0 to 1
 * @returns {number}
 *
 * @example velocityGain(1) // 1
 * @example velocityGain(0.25) // 0.125
 * @example velocityGain(0) // 0
 */
export function velocityGain(velocity) {
  return velocity ** VELOCITY_EXPONENT;
}

/**
 * Pure function. Filter brightness factor from velocity: loud notes are brighter.
 *
 * @param {number} velocity - 0 to 1
 * @returns {number}
 *
 * @example brightness(1) // 1
 * @example brightness(0) // 0.6
 * @example brightness(0.5) // 0.8
 */
export function brightness(velocity) {
  return BRIGHTNESS_AT_ZERO_VELOCITY + (1 - BRIGHTNESS_AT_ZERO_VELOCITY) * velocity;
}

/**
 * Pure function. Scales a value by pitch: it is multiplied by perOctave for every octave above refMidi.
 *
 * @param {number} base - Value at refMidi
 * @param {number} midi - Note number
 * @param {number} refMidi - Note number where the value equals base
 * @param {number} perOctave - Factor per octave upward (below 1 means higher notes get smaller values)
 * @returns {number}
 *
 * @example scaleByPitch(2, 72, 60, 0.5) // 1
 * @example scaleByPitch(2, 48, 60, 0.5) // 4
 * @example scaleByPitch(2, 60, 60, 0.5) // 2
 */
export function scaleByPitch(base, midi, refMidi, perOctave) {
  return base * perOctave ** ((midi - refMidi) / SEMITONES_PER_OCTAVE);
}

/**
 * Pure function. Clamps a filter cutoff into the range a biquad filter handles safely.
 *
 * @param {number} cutoff - Hz
 * @param {number} sampleRate - Hz
 * @returns {number}
 *
 * @example clampCutoff(100000, 44100) // 19845
 * @example clampCutoff(1000, 44100) // 1000
 * @example clampCutoff(1, 44100) // 40
 */
export function clampCutoff(cutoff, sampleRate) {
  return Math.min(Math.max(cutoff, MIN_CUTOFF), NYQUIST_FRACTION * sampleRate);
}

/**
 * Pure function. Value of an exponential decay after some time.
 *
 * @param {number} peak - Starting value
 * @param {number} tau - Time constant in seconds (value falls to 37 percent after tau)
 * @param {number} elapsed - Seconds since the start
 * @returns {number}
 *
 * @example decayValue(1, 2, 0) // 1
 * @example decayValue(1, 2, 2) // 0.3679
 */
export function decayValue(peak, tau, elapsed) {
  return peak * Math.exp(-elapsed / tau);
}

/**
 * Pure function. Seconds an exponential decay with time constant tau needs to fall to the silence level.
 *
 * @param {number} tau - Time constant in seconds
 * @returns {number}
 *
 * @example silentAfter(1) // 6.9078
 * @example silentAfter(0.1) // 0.69078
 */
export function silentAfter(tau) {
  return tau * Math.log(1 / SILENCE);
}

/**
 * Near-pure function (the returned generator advances its own state). Seeded random numbers in [0, 1).
 *
 * @param {number} seed - Integer seed
 * @returns {function(): number}
 *
 * @example mulberry32(1)() === mulberry32(1)() // true
 * @example mulberry32(1)() !== mulberry32(2)() // true
 */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + MULBERRY_STEP) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> MULBERRY_MIX_A), t | 1);
    t ^= t + Math.imul(t ^ (t >>> MULBERRY_MIX_B), t | MULBERRY_OR_A);
    return ((t ^ (t >>> MULBERRY_MIX_C)) >>> 0) / UINT32_RANGE;
  };
}

/**
 * Pure function. Deterministic pseudo-random number in [0, 1) from an integer.
 *
 * @param {number} n - Integer key
 * @returns {number}
 *
 * @example hash01(7) === hash01(7) // true
 * @example hash01(7) >= 0 && hash01(7) < 1 // true
 */
export function hash01(n) {
  return mulberry32(n)();
}

/**
 * Pure function. White noise with a seeded generator.
 *
 * @param {number} length - Number of samples
 * @param {number} seed - Integer seed
 * @returns {Float32Array} length samples in [-1, 1)
 *
 * @example whiteNoise(4, 1).length // 4
 * @example whiteNoise(100, 1).every(x => x >= -1 && x < 1) // true
 */
export function whiteNoise(length, seed) {
  const random = mulberry32(seed);
  return Float32Array.from({ length }, () => random() * 2 - 1);
}

/**
 * Pure function. Harmonic amplitudes 1, 1/2^r, 1/3^r ... for a PeriodicWave (index 0 is DC and stays 0).
 *
 * @param {number} count - Number of harmonics
 * @param {number} rolloff - Exponent r; 1 is a sawtooth-like spectrum
 * @returns {number[]} length count + 1
 *
 * @example harmonicSeries(3, 1) // [0, 1, 0.5, 0.3333]
 * @example harmonicSeries(2, 2) // [0, 1, 0.25]
 */
export function harmonicSeries(count, rolloff) {
  return Array.from({ length: count + 1 }, (_, n) => (n === 0 ? 0 : n ** -rolloff));
}

/**
 * Pure function. Like harmonicSeries but even harmonics are scaled by evenLeak (0 gives only odd harmonics, like a clarinet).
 *
 * @param {number} count - Number of harmonics
 * @param {number} rolloff - Exponent r
 * @param {number} evenLeak - Factor for the even harmonics
 * @returns {number[]} length count + 1
 *
 * @example oddHarmonics(4, 1, 0) // [0, 1, 0, 0.3333, 0]
 * @example oddHarmonics(4, 1, 0.1) // [0, 1, 0.05, 0.3333, 0.025]
 */
export function oddHarmonics(count, rolloff, evenLeak) {
  return harmonicSeries(count, rolloff).map((amplitude, n) => (n % 2 === 0 ? amplitude * evenLeak : amplitude));
}

/**
 * Pure function. Soft clipper: unchanged below the knee, then a smooth curve that never passes the ceiling.
 *
 * @param {number} x - Input sample
 * @param {number} knee - Absolute value below which x is unchanged
 * @param {number} ceiling - Absolute value the output approaches for large input
 * @returns {number}
 *
 * @example softClip(0.5, 0.8, 0.98) // 0.5
 * @example softClip(-0.5, 0.8, 0.98) // -0.5
 * @example softClip(100, 0.8, 0.98) // 0.98
 */
export function softClip(x, knee, ceiling) {
  const magnitude = Math.abs(x);
  if (magnitude <= knee) return x;
  const room = ceiling - knee;
  return Math.sign(x) * (knee + room * Math.tanh((magnitude - knee) / room));
}

/**
 * Pure function. Lookup table of softClip for a WaveShaperNode.
 *
 * @param {number} length - Number of table entries (use an odd number so 0 maps to 0)
 * @param {number} range - The table covers inputs from -range to +range
 * @param {number} knee - See softClip
 * @param {number} ceiling - See softClip
 * @returns {Float32Array} length entries
 *
 * @example softClipCurve(3, 2, 0.8, 0.98)[1] // 0
 * @example softClipCurve(3, 2, 0.8, 0.98).length // 3
 */
export function softClipCurve(length, range, knee, ceiling) {
  return Float32Array.from({ length }, (_, i) => softClip(((2 * i) / (length - 1) - 1) * range, knee, ceiling));
}

/**
 * Pure function. One channel of a reverb impulse response: early reflections plus a decaying, darkening noise tail.
 *
 * @param {number} sampleRate - Hz
 * @param {number} rt60 - Seconds for the tail to fall by 60 dB
 * @param {number} seed - Noise seed
 * @param {number} stereoOffset - 0 for the left channel, 1 for the right channel
 * @returns {Float32Array} sampleRate * rt60 samples
 *
 * @example channelImpulse(1000, 1, 1, 0).length // 1000
 * @example channelImpulse(1000, 1, 1, 0)[0] // 0
 */
export function channelImpulse(sampleRate, rt60, seed, stereoOffset) {
  const length = Math.ceil(sampleRate * rt60);
  const random = mulberry32(seed + stereoOffset * REVERB_STEREO_SEED_STEP);
  const decayPerSecond = (REVERB_DECAY_DB / 20) * Math.LN10 / rt60;
  const impulse = new Float32Array(length);
  let smoothed = 0;
  for (let i = Math.floor(REVERB_PREDELAY * sampleRate); i < length; i++) {
    const t = i / sampleRate;
    const coefficient = REVERB_FIRST_SMOOTHING + (REVERB_LAST_SMOOTHING - REVERB_FIRST_SMOOTHING) * Math.min(t / rt60, 1);
    smoothed += coefficient * ((random() * 2 - 1) - smoothed);
    impulse[i] = smoothed * Math.exp(-t * decayPerSecond);
  }
  EARLY_TAP_DELAYS.forEach((delay, tap) => {
    const index = Math.round((delay + stereoOffset * EARLY_TAP_STEREO_OFFSET) * sampleRate);
    if (index < length) impulse[index] += EARLY_TAP_GAINS[tap] * (random() < 0.5 ? -1 : 1);
  });
  return impulse;
}

/**
 * Pure function. Stereo reverb impulse response.
 *
 * @param {number} sampleRate - Hz
 * @param {number} rt60 - Seconds for the tail to fall by 60 dB
 * @param {number} seed - Noise seed
 * @returns {Float32Array[]} [left, right], each sampleRate * rt60 samples
 *
 * @example reverbImpulse(1000, 1, 1).length // 2
 * @example reverbImpulse(1000, 1, 1)[1].length // 1000
 */
export function reverbImpulse(sampleRate, rt60, seed) {
  return [0, 1].map(side => channelImpulse(sampleRate, rt60, seed, side));
}
