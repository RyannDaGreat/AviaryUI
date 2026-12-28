/**
 * Equalizer: low cut (highpass), low shelf, mid bell, high shelf, high cut (lowpass), in series. No mix knob (law
 * "none"): the effect is the filter chain; a disabled EQ passes the dry signal.
 */
import {Effect} from "./effect.js";
import {openCutoff, FLAT_Q_DB} from "../instruments/fm.js";

/** The low cut knob at its bottom end is off. */
const LOW_CUT_KNOB_MIN_HZ = 20;
/** A 1 Hz highpass passes everything audible: the "off" position of the low cut. */
const LOW_CUT_OFF_HZ = 1;
/** The high cut knob at its top end is off (spec max). */
const HIGH_CUT_KNOB_MAX_HZ = 20000;

/**
 * Pure function. Highpass frequency for the low cut knob (the bottom of the knob switches the cut off).
 *
 * @param {number} value - knob Hz
 * @returns {number} Hz
 * @example lowCutHz(20)   // 1 (off)
 * @example lowCutHz(250)  // 250
 */
export function lowCutHz(value) {
  return value <= LOW_CUT_KNOB_MIN_HZ ? LOW_CUT_OFF_HZ : value;
}

/**
 * Pure function. Lowpass frequency for the high cut knob (the top of the knob opens the filter fully).
 *
 * @param {number} value - knob Hz
 * @param {number} sampleRate
 * @returns {number} Hz
 * @example highCutHz(20000, 48000)  // 24000 (off)
 * @example highCutHz(9000, 48000)   // 9000
 */
export function highCutHz(value, sampleRate) {
  return openCutoff(value, sampleRate, HIGH_CUT_KNOB_MAX_HZ);
}

export class Eq extends Effect {
  /**
   * Command. Build the five filters in series.
   *
   * @param {BaseAudioContext} context
   * @param {{params: object, enabled: boolean}} effect
   * @param {{bpm: number}} env
   */
  constructor(context, effect, env) {
    super(context, effect, env, "none");
    const p = this.params, rate = context.sampleRate;
    const lowCut = new BiquadFilterNode(context, {type: "highpass", frequency: lowCutHz(p.lowCut), Q: FLAT_Q_DB});
    const low = new BiquadFilterNode(context, {type: "lowshelf", frequency: p.lowFreq, gain: p.lowGain});
    const mid = new BiquadFilterNode(context, {type: "peaking", frequency: p.midFreq, gain: p.midGain, Q: p.midQ});
    const high = new BiquadFilterNode(context, {type: "highshelf", frequency: p.highFreq, gain: p.highGain});
    const highCut = new BiquadFilterNode(context, {type: "lowpass", frequency: highCutHz(p.highCut, rate), Q: FLAT_Q_DB});
    [this.input, lowCut, low, mid, high, highCut, this.wet].reduce((from, to) => from.connect(to));
    const same = value => value;
    Object.assign(this.shared, {
      lowCut: {param: lowCut.frequency, map: lowCutHz},
      highCut: {param: highCut.frequency, map: value => highCutHz(value, rate)},
      lowGain: {param: low.gain, map: same}, lowFreq: {param: low.frequency, map: same},
      midGain: {param: mid.gain, map: same}, midFreq: {param: mid.frequency, map: same}, midQ: {param: mid.Q, map: same},
      highGain: {param: high.gain, map: same}, highFreq: {param: high.frequency, map: same},
    });
    this.nodes = [lowCut, low, mid, high, highCut];
  }
}
