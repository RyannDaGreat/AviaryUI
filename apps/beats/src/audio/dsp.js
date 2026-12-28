/**
 * Small shared audio helpers: smoothing constants, envelope math, pitch math, node teardown. Pure helpers are testable
 * without an AudioContext; the commands only schedule AudioParam events.
 */

/** Time constant for parameter changes from knobs: fast enough to feel immediate, slow enough to avoid zipper noise. */
export const SMOOTH_SECONDS = 0.015;
/** Fade used to kill a voice without a click (stop, voice stealing, mono retrigger). */
export const KILL_FADE_SECONDS = 0.008;
/** setTargetAtTime reaches about 0.1% (−60 dB) of the way left after this many time constants: ln(1000) ≈ 6.9. */
export const TIME_CONSTANTS_TO_SILENCE = 6.9;
/** Decay stage time constants per decay time: after 4 the decay is 98% done, which reads as "the decay time". */
export const DECAY_TIME_CONSTANTS = 4;
/** Level treated as silent when an exponential ramp must end above zero. */
export const SILENT_LEVEL = 1e-4;

/**
 * Pure function. Frequency in Hz of a MIDI pitch (A = 440 Hz at MIDI 69), fractional pitches allowed.
 *
 * @param {number} pitch - MIDI pitch
 * @returns {number}
 * @example midiHz(69)   // 440
 * @example midiHz(60.5) // ≈ 269.4
 */
export function midiHz(pitch) {
  return 440 * 2 ** ((pitch - 69) / 12);
}

/**
 * Pure function. Gain for a decibel value.
 *
 * @param {number} db
 * @returns {number}
 * @example dbToGain(-6)  // ≈ 0.501
 * @example dbToGain(0)   // 1
 */
export function dbToGain(db) {
  return 10 ** (db / 20);
}

/**
 * Pure function. Value of an ADSR envelope `elapsed` seconds after note-on (before release): linear attack to `peak`,
 * then an exponential approach to `sustain × peak` with time constant decay / DECAY_TIME_CONSTANTS. Mirrors what
 * scheduleAttackDecay schedules, so a release can start from the exact current level.
 *
 * @param {{attack: number, decay: number, sustain: number}} env - seconds, seconds, 0..1
 * @param {number} peak - level at the end of the attack
 * @param {number} elapsed - seconds since note-on
 * @returns {number}
 * @example adsrLevel({attack: 0.1, decay: 0.4, sustain: 0.5}, 1, 0.05)  // 0.5 (half way up the attack)
 * @example adsrLevel({attack: 0.1, decay: 0.4, sustain: 0.5}, 1, 10)    // ≈ 0.5 (settled at sustain)
 */
export function adsrLevel(env, peak, elapsed) {
  if (elapsed < env.attack) return peak * Math.max(0, elapsed) / env.attack;
  const floor = env.sustain * peak;
  return floor + (peak - floor) * Math.exp(-(elapsed - env.attack) * DECAY_TIME_CONSTANTS / env.decay);
}

/**
 * Command. Schedule an ADSR's attack and decay on an AudioParam from `time` (the param starts at `base`).
 *
 * @param {AudioParam} param
 * @param {{attack: number, decay: number, sustain: number}} env
 * @param {number} time - note-on time
 * @param {number} peak - level at the end of the attack (above base)
 * @param {number} [base=0] - level before and under the envelope
 */
export function scheduleAttackDecay(param, env, time, peak, base = 0) {
  param.cancelScheduledValues(time);
  param.setValueAtTime(base, time);
  param.linearRampToValueAtTime(base + peak, time + env.attack);
  param.setTargetAtTime(base + env.sustain * peak, time + env.attack, env.decay / DECAY_TIME_CONSTANTS);
}

/**
 * Command. Schedule an envelope's release on an AudioParam: hold the exact level the ADSR has at `time`, then fall
 * towards `base` and reach −60 dB after `release` seconds. Works for a release in the future (scheduled notes) and now
 * (live note-off).
 *
 * @param {AudioParam} param
 * @param {{attack: number, decay: number, sustain: number, release: number}} env
 * @param {number} noteOnTime
 * @param {number} time - release start
 * @param {number} peak
 * @param {number} [base=0]
 * @returns {number} the time the envelope is silent (stop sources there)
 */
export function scheduleRelease(param, env, noteOnTime, time, peak, base = 0) {
  const level = adsrLevel(env, peak, time - noteOnTime);
  param.cancelScheduledValues(time);
  param.setValueAtTime(base + level, time);
  param.setTargetAtTime(base, time, env.release / TIME_CONSTANTS_TO_SILENCE);
  return time + env.release;
}

/**
 * Command. Move an AudioParam smoothly to a value (knob changes): no zipper noise, no click.
 *
 * @param {AudioParam} param
 * @param {number} value
 * @param {number} time - context time to start at (usually currentTime)
 */
export function glideParam(param, value, time) {
  param.cancelScheduledValues(time);
  param.setTargetAtTime(value, time, SMOOTH_SECONDS);
}

/**
 * Command. Disconnect every node in a list (voice teardown after its sources ended).
 *
 * @param {AudioNode[]} nodes
 */
export function disconnectAll(nodes) {
  for (const node of nodes) node.disconnect();
}

/**
 * Pure function. Filter Q for a "Reso" knob value: the knob is a linear Q (0.7 ≈ flat Butterworth). Web Audio reads Q
 * of lowpass/highpass filters in dB, and of bandpass/notch/peaking linearly.
 *
 * @param {string} type - BiquadFilterNode type
 * @param {number} resonance - linear Q from the knob
 * @returns {number} the value for BiquadFilterNode.Q
 * @example filterQ("lowpass", 1)      // 0 (dB)
 * @example filterQ("lowpass", 0.707)  // ≈ −3 (dB, flat)
 * @example filterQ("bandpass", 4)     // 4
 */
export function filterQ(type, resonance) {
  const q = Math.max(MIN_LINEAR_Q, resonance);
  return type === "lowpass" || type === "highpass" ? 20 * Math.log10(q) : q;
}
/** Smallest linear Q: Q 0 has no defined filter (log of 0, a zero-width band). */
const MIN_LINEAR_Q = 0.1;

/**
 * Pure function. Seconds of a tempo-synced note length.
 *
 * @param {number} beats - quarter-note beats (noteLengthBeats)
 * @param {number} bpm
 * @returns {number}
 * @example beatsSeconds(0.75, 120)  // 0.375
 */
export function beatsSeconds(beats, bpm) {
  return beats * 60 / bpm;
}

/**
 * Near-pure function (reads Math.random). One second-ish of white noise, shared per context by noiseBuffer().
 *
 * @param {BaseAudioContext} context
 * @param {number} seconds
 * @returns {AudioBuffer}
 */
function makeNoise(context, seconds) {
  const buffer = context.createBuffer(1, Math.round(seconds * context.sampleRate), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
  return buffer;
}
/** Noise loop length: long enough that the loop is not heard as a repeating pattern. */
const NOISE_SECONDS = 2;
const noiseCache = new WeakMap();

/**
 * Query. A looping white-noise buffer for a context (created once per context).
 *
 * @param {BaseAudioContext} context
 * @returns {AudioBuffer}
 */
export function noiseBuffer(context) {
  if (!noiseCache.has(context)) noiseCache.set(context, makeNoise(context, NOISE_SECONDS));
  return noiseCache.get(context);
}

/**
 * Pure function. Copy of a list of channel arrays reversed in time (reverse sample playback).
 *
 * @param {Float32Array[]} channels
 * @returns {Float32Array[]}
 * @example reverseChannels([Float32Array.of(1, 2, 3)])  // [Float32Array [3, 2, 1]]
 */
export function reverseChannels(channels) {
  return channels.map(channel => Float32Array.from(channel).reverse());
}

const reversedCache = new WeakMap();
/**
 * Query. The reversed copy of an AudioBuffer (made once per buffer and cached).
 *
 * @param {AudioBuffer} buffer
 * @returns {AudioBuffer}
 */
export function reversedBuffer(buffer) {
  if (!reversedCache.has(buffer)) {
    const channels = reverseChannels(Array.from({length: buffer.numberOfChannels}, (_, index) => buffer.getChannelData(index)));
    const copy = new AudioBuffer({length: buffer.length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate});
    channels.forEach((channel, index) => copy.copyToChannel(channel, index));
    reversedCache.set(buffer, copy);
  }
  return reversedCache.get(buffer);
}
