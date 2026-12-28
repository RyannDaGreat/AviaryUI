/**
 * Filter with a tempo-synced LFO on the cutoff: one biquad (lowpass, highpass, bandpass, notch), cutoff and resonance,
 * and a sine LFO whose period is the chosen note length, moving the cutoff `lfoDepth` octaves up and down (through the
 * filter's detune). The LFO starts when the effect is built, so its phase is not locked to the song position.
 */
import {Effect} from "./effect.js";
import {glideParam, filterQ, beatsSeconds} from "../dsp.js";
import {noteLengthBeats} from "../../model/specs.js";
import {openCutoff} from "../instruments/fm.js";

/** The cutoff knob at its top is fully open. */
const CUTOFF_OPEN_HZ = 20000;
const CENTS_PER_OCTAVE = 1200;

/**
 * Pure function. LFO frequency for a synced note length: one cycle per note length.
 *
 * @param {string} length - "1/4", "1/8d", ...
 * @param {number} bpm
 * @returns {number} Hz
 * @example lfoHz("1/4", 120)  // 2
 * @example lfoHz("1/1", 120)  // 0.5
 */
export function lfoHz(length, bpm) {
  return 1 / beatsSeconds(noteLengthBeats(length), bpm);
}

export class Filter extends Effect {
  /**
   * Command. Build filter and LFO.
   *
   * @param {BaseAudioContext} context
   * @param {{params: object, enabled: boolean}} effect
   * @param {{bpm: number}} env
   */
  constructor(context, effect, env) {
    super(context, effect, env, "linear");
    const p = this.params, rate = context.sampleRate;
    this.filter = new BiquadFilterNode(context, {type: p.filterType, frequency: openCutoff(p.cutoff, rate, CUTOFF_OPEN_HZ), Q: filterQ(p.filterType, p.resonance)});
    this.lfo = new OscillatorNode(context, {type: "sine", frequency: lfoHz(p.lfoSync, env.bpm)});
    this.depth = new GainNode(context, {gain: p.lfoDepth * CENTS_PER_OCTAVE});
    this.lfo.connect(this.depth).connect(this.filter.detune);
    this.lfo.start();
    this.ownedSources.push(this.lfo);
    this.input.connect(this.filter).connect(this.wet);
    this.shared.cutoff = {param: this.filter.frequency, map: value => openCutoff(value, rate, CUTOFF_OPEN_HZ)};
    this.shared.lfoDepth = {param: this.depth.gain, map: value => value * CENTS_PER_OCTAVE};
  }

  /**
   * Command. Type, resonance and LFO rate changes.
   *
   * @param {string} key
   * @param {*} value
   * @param {number} time
   */
  apply(key, value, time) {
    const p = this.params;
    if (key === "filterType") this.filter.type = value;
    if (key === "filterType" || key === "resonance") glideParam(this.filter.Q, filterQ(p.filterType, p.resonance), time);
    if (key === "lfoSync") this.tempo(time);
  }

  /**
   * Command. Set the LFO rate for the current note length and tempo.
   *
   * @param {number} time
   */
  tempo(time) {
    glideParam(this.lfo.frequency, lfoHz(this.params.lfoSync, this.env.bpm), time);
  }
}
