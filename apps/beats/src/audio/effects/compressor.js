/**
 * Compressor. Own-input mode: a DynamicsCompressorNode (threshold, ratio, knee, attack, release) followed by makeup gain.
 *
 * Sidechain mode (param `sidechain` = mixer track id): the key is not audio. AudioWorklet does not exist on plain http
 * (insecure context) and a DynamicsCompressorNode cannot take a second input, so the key is read from the SCHEDULE:
 * the engine knows every note that plays on every channel that feeds the key track (directly or through sends) and tells
 * this effect `duck(time, level, hold)` for each. The effect schedules a gain envelope on its duck GainNode: attack to
 * the depth the threshold/ratio/knee ask for at that key level, hold while the key note lasts, then release. Sample
 * accurate, and the same code in realtime and offline render. Live (keyboard) notes duck too; audio that is not a note
 * (the key track's own effects, sample tails past the note length) does not key it.
 */
import {Effect} from "./effect.js";
import {dbToGain, glideParam} from "../dsp.js";
import {chromeAutoMakeupDb} from "../dynamics.js";
import {compressorLatency} from "../latency.js";

/** Level in dB of a full-velocity, full-volume key hit: a loud drum hit after gain staging peaks around here. */
export const KEY_REFERENCE_DB = -6;
/** Lowest key level used in dB maths (log of 0 is undefined): a note quieter than this ducks nothing. */
const MIN_KEY_LEVEL = 1e-4;
/** setTargetAtTime reaches about 95% of its target after 3 time constants: a stage of length T uses T / 3. */
const TIME_CONSTANTS_PER_STAGE = 3;
/** DynamicsCompressorNode.release accepts 0..1 s (Web Audio spec range): the release knob goes to 1.5 s. */
const COMPRESSOR_NODE_MAX_RELEASE = 1;
/** Params that go straight to the compressor node, with the value mapping each needs. */
const NODE_PARAMS = {threshold: value => value, ratio: value => value, knee: value => value, attack: value => value, release: value => Math.min(COMPRESSOR_NODE_MAX_RELEASE, value)};

/**
 * Pure function. Gain reduction in dB of a compressor with a soft knee at an input level.
 *
 * @param {number} levelDb - input level
 * @param {{threshold: number, ratio: number, knee: number}} setting - dB, :1, dB
 * @returns {number} dB of reduction, 0 or more
 * @example gainReductionDb(-10, {threshold: -30, ratio: 8, knee: 0})   // 17.5
 * @example gainReductionDb(-40, {threshold: -30, ratio: 8, knee: 0})   // 0
 * @example gainReductionDb(-30, {threshold: -30, ratio: 4, knee: 6})   // 0.5625 (inside the knee)
 */
export function gainReductionDb(levelDb, {threshold, ratio, knee}) {
  const over = levelDb - threshold, slope = 1 - 1 / ratio;
  if (2 * over < -knee) return 0;
  if (knee > 0 && 2 * over <= knee) return slope * (over + knee / 2) ** 2 / (2 * knee);
  return slope * over;
}

/**
 * Pure function. The duck envelope of one key note as AudioParam stages: fall to `target` over `attack`, hold for `hold`,
 * rise back to 1 over `release`. Each stage is a setTargetAtTime start.
 *
 * @param {number} time - key note start
 * @param {number} target - gain at the bottom of the duck (0..1)
 * @param {{attack: number, release: number}} shape - seconds
 * @param {number} hold - seconds the key note lasts
 * @returns {{time: number, target: number, constant: number}[]}
 * @example duckStages(1, 0.1, {attack: 0.003, release: 0.15}, 0.1)
 *   // [{time: 1, target: 0.1, constant: 0.001}, {time: 1.103, target: 1, constant: 0.05}]
 */
export function duckStages(time, target, {attack, release}, hold) {
  return [
    {time, target, constant: attack / TIME_CONSTANTS_PER_STAGE},
    {time: time + attack + hold, target: 1, constant: release / TIME_CONSTANTS_PER_STAGE},
  ];
}

export class Compressor extends Effect {
  /**
   * Command. Own-input mode builds the DynamicsCompressorNode; sidechain mode skips it (the ducking envelope is the
   * whole gain reduction, and the node's 6 ms lookahead would shift the duck against the signal).
   *
   * @param {BaseAudioContext} context
   * @param {{params: object, enabled: boolean}} effect
   * @param {{bpm: number}} env
   */
  constructor(context, effect, env) {
    super(context, effect, env, "none");
    const p = this.params;
    this.keyed = Boolean(p.sidechain);
    this.makeup = new GainNode(context, {gain: dbToGain(p.makeup)});
    this.duckGain = new GainNode(context, {gain: 1});
    this.shared.makeup = {param: this.makeup.gain, map: dbToGain};
    if (this.keyed) {
      this.input.connect(this.makeup);
    } else {
      this.node = new DynamicsCompressorNode(context, {threshold: p.threshold, ratio: p.ratio, knee: p.knee, attack: p.attack,
        release: Math.min(COMPRESSOR_NODE_MAX_RELEASE, p.release)});
      this.trim = new GainNode(context, {gain: this.autoMakeupTrim()});
      this.input.connect(this.node).connect(this.trim).connect(this.makeup);
    }
    this.makeup.connect(this.duckGain).connect(this.wet);
  }

  /**
   * Query. Gain that cancels the compressor node's automatic make-up gain for the current threshold, knee and ratio.
   *
   * @returns {number} linear gain
   */
  autoMakeupTrim() {
    const {threshold, knee, ratio} = this.params;
    return dbToGain(-chromeAutoMakeupDb(threshold, knee, ratio));
  }

  /**
   * Command. Threshold, ratio, knee, attack and release go to the compressor node (own-input mode); the trim follows.
   *
   * @param {string} key
   * @param {*} value
   * @param {number} time
   */
  apply(key, value, time) {
    if (this.keyed || !(key in NODE_PARAMS)) return;
    glideParam(this.node[key], NODE_PARAMS[key](value), time);
    if (key === "threshold" || key === "knee" || key === "ratio") glideParam(this.trim.gain, this.autoMakeupTrim(), time);
  }

  /**
   * Query. A change between own-input and sidechain mode needs a different graph (a change of key track does not).
   *
   * @param {object} params
   * @returns {boolean}
   */
  needsRebuild(params) {
    return Boolean(params.sidechain) !== this.keyed;
  }

  /**
   * Query. Seconds this effect delays its signal: the compressor node's lookahead while it works on its own input; a
   * keyed or disabled compressor has no node in the signal path.
   *
   * @returns {number}
   */
  latency() {
    return this.keyed || !this.enabled ? 0 : compressorLatency(this.context.sampleRate);
  }

  /**
   * Command. Duck the signal for one key note (sidechain mode only; own-input mode ignores it).
   *
   * @param {number} time - key note start (context time)
   * @param {number} level - linear peak of the key hit (velocity × channel volume), 0..1
   * @param {number} hold - seconds the key note lasts
   */
  duck(time, level, hold) {
    if (!this.keyed || !this.enabled) return;
    const p = this.params;
    const reduction = gainReductionDb(KEY_REFERENCE_DB + 20 * Math.log10(Math.max(level, MIN_KEY_LEVEL)), p);
    if (reduction <= 0) return;
    const param = this.duckGain.gain;
    param.cancelScheduledValues(time);  // a later key replaces the release still pending from an earlier one
    for (const stage of duckStages(time, dbToGain(-reduction), p, hold)) param.setTargetAtTime(stage.target, stage.time, stage.constant);
  }

  /**
   * Command. Drop every planned duck and return to unity (transport stop).
   *
   * @param {number} time
   * @param {number} constant - time constant of the return, seconds
   */
  releaseDuck(time, constant) {
    this.duckGain.gain.cancelScheduledValues(time);
    this.duckGain.gain.setTargetAtTime(1, time, constant);
  }
}
