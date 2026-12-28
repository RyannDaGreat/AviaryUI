/**
 * Tempo-synced stereo delay. The input is summed to mono and feeds the left delay (and the right one too when
 * ping-pong is off). Each side has a tone lowpass; feedback goes back to the same side (straight) or across to the other
 * side (ping-pong), so echoes alternate left, right, left. Feedback below 1 (spec max 0.95) always dies away.
 */
import {Effect} from "./effect.js";
import {glideParam, beatsSeconds} from "../dsp.js";
import {noteLengthBeats} from "../../model/specs.js";

/** Smallest delay line allocation: a few seconds covers every synced length at ordinary tempos. */
const MIN_ALLOCATION_SECONDS = 2;
/** The delay line is allocated this many times longer than the current setting needs, so small tempo drops need no rebuild. */
const ALLOCATION_HEADROOM = 2;
/** Web Audio spec: a DelayNode's maxDelayTime must be under three minutes (else NotSupportedError). A longer synced echo, at a very slow tempo, plays at this length. */
const DELAY_NODE_MAX_SECONDS = 179;

/**
 * Pure function. Echo time in seconds for a synced note length at a tempo.
 *
 * @param {string} length - "1/8d", "1/4", ...
 * @param {number} bpm
 * @returns {number}
 * @example delaySeconds("1/8d", 124)  // ≈ 0.363
 * @example delaySeconds("1/4", 120)   // 0.5
 */
export function delaySeconds(length, bpm) {
  return beatsSeconds(noteLengthBeats(length), bpm);
}

export class Delay extends Effect {
  /**
   * Command. Build the two delay lines, tone filters and the four feedback routes.
   *
   * @param {BaseAudioContext} context
   * @param {{params: object, enabled: boolean}} effect
   * @param {{bpm: number}} env
   */
  constructor(context, effect, env) {
    super(context, effect, env, "power");
    const p = this.params, seconds = Math.min(DELAY_NODE_MAX_SECONDS, delaySeconds(p.time, env.bpm));
    this.maxDelay = Math.min(DELAY_NODE_MAX_SECONDS, Math.max(MIN_ALLOCATION_SECONDS, seconds * ALLOCATION_HEADROOM));
    const mono = new GainNode(context, {channelCount: 1, channelCountMode: "explicit", channelInterpretation: "speakers"});
    const delayParams = {maxDelayTime: this.maxDelay, delayTime: seconds};
    this.left = new DelayNode(context, delayParams);
    this.right = new DelayNode(context, delayParams);
    this.toneLeft = new BiquadFilterNode(context, {type: "lowpass", frequency: p.tone});
    this.toneRight = new BiquadFilterNode(context, {type: "lowpass", frequency: p.tone});
    this.rightIn = new GainNode(context);
    this.feedback = {  // [from side][to side] gains
      leftToLeft: new GainNode(context), leftToRight: new GainNode(context),
      rightToRight: new GainNode(context), rightToLeft: new GainNode(context),
    };
    const merger = new ChannelMergerNode(context, {numberOfInputs: 2});
    this.input.connect(mono);
    mono.connect(this.left);
    mono.connect(this.rightIn).connect(this.right);
    this.left.connect(this.toneLeft);
    this.right.connect(this.toneRight);
    this.toneLeft.connect(merger, 0, 0);
    this.toneRight.connect(merger, 0, 1);
    merger.connect(this.wet);
    this.toneLeft.connect(this.feedback.leftToLeft).connect(this.left);
    this.toneLeft.connect(this.feedback.leftToRight).connect(this.right);
    this.toneRight.connect(this.feedback.rightToRight).connect(this.right);
    this.toneRight.connect(this.feedback.rightToLeft).connect(this.left);
    this.route(context.currentTime, false);
  }

  /**
   * Command. Set the feedback route gains and the right input for the current feedback and ping-pong values.
   *
   * @param {number} time
   * @param {boolean} smooth - glide (knob change) instead of setting at once (construction)
   */
  route(time, smooth = true) {
    const {feedback, pingpong} = this.params, cross = pingpong ? feedback : 0, straight = pingpong ? 0 : feedback;
    const set = (param, value) => (smooth ? glideParam(param, value, time) : (param.value = value));
    set(this.feedback.leftToLeft.gain, straight); set(this.feedback.rightToRight.gain, straight);
    set(this.feedback.leftToRight.gain, cross); set(this.feedback.rightToLeft.gain, cross);
    set(this.rightIn.gain, pingpong ? 0 : 1);
  }

  /**
   * Query. Rebuild only when the synced length no longer fits the allocated delay line.
   *
   * @param {object} params
   * @param {{bpm: number}} env
   * @returns {boolean}
   */
  needsRebuild(params, env) {
    return Math.min(DELAY_NODE_MAX_SECONDS, delaySeconds(params.time, env.bpm)) > this.maxDelay;
  }

  /**
   * Command. Feedback, ping-pong, tone and time changes.
   *
   * @param {string} key
   * @param {*} value
   * @param {number} time
   */
  apply(key, value, time) {
    if (key === "feedback" || key === "pingpong") this.route(time);
    else if (key === "tone") for (const filter of [this.toneLeft, this.toneRight]) glideParam(filter.frequency, value, time);
    else if (key === "time") this.tempo(time);
  }

  /**
   * Command. Glide both delay lines to the synced time at the current tempo.
   *
   * @param {number} time
   */
  tempo(time) {
    const seconds = Math.min(DELAY_NODE_MAX_SECONDS, delaySeconds(this.params.time, this.env.bpm));
    for (const line of [this.left, this.right]) glideParam(line.delayTime, seconds, time);
  }
}
