/**
 * Distortion: soft (tanh), hard (clip) and fold (sine wavefolder) drive a WaveShaper; crush quantizes the amplitude to
 * `bits`. Chain: pre-gain → shaper (4x oversampled against aliasing) → level compensation → downsample filter → tone.
 *
 * Limitation, stated plainly: `downsample` is a steep lowpass at the reduced Nyquist frequency (rate / (2 × factor)),
 * not a sample-and-hold. It dulls the sound the way a lower sample rate does but does not add the aliasing crunch of a
 * real rate reducer, because that needs an AudioWorklet and plain http has none. In crush mode drive is not used.
 */
import {Effect} from "./effect.js";
import {glideParam} from "../dsp.js";
import {sampleCurve, shapeFunction, driveCompensation, DRIVE_RANGE} from "../shapes.js";
import {openCutoff, FLAT_Q_DB} from "../instruments/fm.js";
import {oversampleLatency} from "../latency.js";

/** Curve points of the quantizer per quantization step: enough that the steps stay sharp. */
const CRUSH_POINTS_PER_STEP = 4;
/** Longest quantizer curve; ends the step sharpness at 14 bits and up, where the steps are below 0.003% of full scale. */
const MAX_CRUSH_POINTS = 65537;
/** At this many bits the quantizer is the 16-bit WAV's own depth: no change, so the shaper is bypassed. */
const FULL_BITS = 16;
/** The tone knob at its top is open. */
const TONE_OPEN_HZ = 20000;
/** Oversampling of the shaper: 4x keeps the aliasing of a hard drive quiet. */
const SHAPER_OVERSAMPLE = "4x";
/** Allocation of the dry-path delay: above the 4x shaper's delay at any ordinary sample rate (192 frames is 1 ms at 192 kHz). */
const SHAPER_DELAY_SECONDS_MAX = 0.05;

const curveCache = new Map();

/**
 * Pure function. Quantizer transfer curve for a bit depth: amplitude rounded to 2^(bits−1) steps per side.
 *
 * @param {number} bits - 1..15 (16 means no quantizing: returns null)
 * @returns {Float32Array|null} curve over input −1..1
 * @example quantizeCurve(2).length  // 17
 * @example quantizeCurve(16)        // null
 */
export function quantizeCurve(bits) {
  if (bits >= FULL_BITS) return null;
  const steps = 2 ** (bits - 1);
  const points = Math.min(MAX_CRUSH_POINTS, 2 * steps * CRUSH_POINTS_PER_STEP + 1);
  return sampleCurve(x => Math.round(x * steps) / steps, 1, points);
}

/**
 * Query. The shaper curve of a mode (cached per mode and bit depth: curves are plain numbers shared by every instance).
 *
 * @param {"soft"|"hard"|"fold"|"crush"} mode
 * @param {number} bits
 * @returns {Float32Array|null}
 */
function curveFor(mode, bits) {
  const key = mode === "crush" ? `crush${bits}` : mode;
  if (!curveCache.has(key)) curveCache.set(key, mode === "crush" ? quantizeCurve(bits) : sampleCurve(shapeFunction(mode)));
  return curveCache.get(key);
}

/**
 * Pure function. Gains around the shaper for a mode and drive knob: pre-gain (the curve spans ±DRIVE_RANGE, so a drive
 * gain g is g / DRIVE_RANGE into it) and the loudness compensation after it. Crush runs at unity.
 *
 * @param {string} mode
 * @param {number} drive - 0..1
 * @returns {{pre: number, post: number}}
 * @example shaperGains("soft", 0)      // {pre: 0.03125, post: 1}
 * @example shaperGains("crush", 0.9)   // {pre: 1, post: 1}
 */
export function shaperGains(mode, drive) {
  if (mode === "crush") return {pre: 1, post: 1};
  const gain = DRIVE_RANGE ** drive;
  return {pre: gain / DRIVE_RANGE, post: driveCompensation(mode, gain)};
}

/**
 * Pure function. Corner of the downsample filter.
 *
 * @param {number} factor - 1 = none
 * @param {number} sampleRate
 * @returns {number} Hz
 * @example downsampleHz(4, 48000)  // 6000
 * @example downsampleHz(1, 48000)  // 24000
 */
export function downsampleHz(factor, sampleRate) {
  return sampleRate / (2 * factor);
}

export class Distortion extends Effect {
  /**
   * Command. Build the chain.
   *
   * @param {BaseAudioContext} context
   * @param {{params: object, enabled: boolean}} effect
   * @param {{bpm: number}} env
   */
  constructor(context, effect, env) {
    super(context, effect, env, "linear");
    const p = this.params, rate = context.sampleRate;
    const {pre, post} = shaperGains(p.mode, p.drive);
    this.pre = new GainNode(context, {gain: pre});
    this.shaper = new WaveShaperNode(context, {curve: curveFor(p.mode, p.bits), oversample: SHAPER_OVERSAMPLE});
    this.post = new GainNode(context, {gain: post});
    this.reducer = new BiquadFilterNode(context, {type: "lowpass", frequency: downsampleHz(p.mode === "crush" ? p.downsample : 1, rate), Q: FLAT_Q_DB});
    this.tone = new BiquadFilterNode(context, {type: "lowpass", frequency: openCutoff(p.tone, rate, TONE_OPEN_HZ), Q: FLAT_Q_DB});
    [this.input, this.pre, this.shaper, this.post, this.reducer, this.tone, this.wet].reduce((from, to) => from.connect(to));
    this.input.disconnect(this.dry);  // the oversampling shaper delays the wet path: delay the dry path the same so the mix does not comb
    this.input.connect(new DelayNode(context, {maxDelayTime: SHAPER_DELAY_SECONDS_MAX, delayTime: this.latency()})).connect(this.dry);
    this.shared.tone = {param: this.tone.frequency, map: value => openCutoff(value, rate, TONE_OPEN_HZ)};
  }

  /**
   * Query. Seconds the effect delays its signal (the oversampled shaper; the dry path is delayed to match).
   *
   * @returns {number}
   */
  latency() {
    return oversampleLatency(SHAPER_OVERSAMPLE, this.context.sampleRate);
  }

  /**
   * Command. Mode, drive, bits and downsample changes.
   *
   * @param {string} key
   * @param {*} value
   * @param {number} time
   */
  apply(key, value, time) {
    const p = this.params;
    if (key === "mode" || key === "bits") this.shaper.curve = curveFor(p.mode, p.bits);
    if (key === "mode" || key === "drive") {
      const {pre, post} = shaperGains(p.mode, p.drive);
      glideParam(this.pre.gain, pre, time);
      glideParam(this.post.gain, post, time);
    }
    if (key === "mode" || key === "downsample") glideParam(this.reducer.frequency, downsampleHz(p.mode === "crush" ? p.downsample : 1, this.context.sampleRate), time);
  }
}
