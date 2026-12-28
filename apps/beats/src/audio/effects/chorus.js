/**
 * Chorus: two short delay lines whose times are swung in opposite directions by one sine LFO, panned left and right by
 * `width`. The wet signal is only the two moving voices; the mix knob blends them with the dry signal.
 */
import {Effect} from "./effect.js";
import {glideParam} from "../dsp.js";

/** Centre delay of both voices. Above the depth knob's maximum (20 ms) so the swung delay never goes negative. */
const CENTRE_DELAY_SECONDS = 0.022;
const MS_PER_SECOND = 1000;
/** DelayNode allocation: the centre plus the largest swing, with headroom. */
const MAX_DELAY_SECONDS = 0.05;

export class Chorus extends Effect {
  /**
   * Command. Build the LFO, the two voices and their pans.
   *
   * @param {BaseAudioContext} context
   * @param {{params: object, enabled: boolean}} effect
   * @param {{bpm: number}} env
   */
  constructor(context, effect, env) {
    super(context, effect, env, "linear");
    const p = this.params;
    this.lfo = new OscillatorNode(context, {type: "sine", frequency: p.rate});
    const depth = new GainNode(context, {gain: p.depth / MS_PER_SECOND});
    const flip = new GainNode(context, {gain: -1});
    const voiceParams = {maxDelayTime: MAX_DELAY_SECONDS, delayTime: CENTRE_DELAY_SECONDS};
    const left = new DelayNode(context, voiceParams), right = new DelayNode(context, voiceParams);
    this.panLeft = new StereoPannerNode(context, {pan: -p.width});
    this.panRight = new StereoPannerNode(context, {pan: p.width});
    this.lfo.connect(depth);
    depth.connect(left.delayTime);
    depth.connect(flip).connect(right.delayTime);
    this.input.connect(left).connect(this.panLeft).connect(this.wet);
    this.input.connect(right).connect(this.panRight).connect(this.wet);
    this.lfo.start();
    this.ownedSources.push(this.lfo);
    this.shared.rate = {param: this.lfo.frequency, map: value => value};
    this.shared.depth = {param: depth.gain, map: value => value / MS_PER_SECOND};
  }

  /**
   * Command. Width moves the two voices apart.
   *
   * @param {string} key
   * @param {*} value
   * @param {number} time
   */
  apply(key, value, time) {
    if (key !== "width") return;
    glideParam(this.panLeft.pan, -value, time);
    glideParam(this.panRight.pan, value, time);
  }
}
