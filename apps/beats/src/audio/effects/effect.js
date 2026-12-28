/**
 * Base class of the mixer insert effects. Every effect is input → (dry gain) → output plus input → core → (wet gain) →
 * output. `enabled: false` crossfades to dry only (a click-free bypass); the `mix` param sets the dry/wet balance.
 * A subclass builds its core between `this.input` and `this.wet`, lists shared AudioParams in `this.shared`
 * (key → {param, map}), and handles other keys in `apply(key, value, time)`.
 */
import {glideParam} from "../dsp.js";

/**
 * Pure function. Dry and wet gains for a mix law. "none": the effect has no mix knob (fully wet); "linear": for
 * correlated signals (distortion, filter, chorus); "power": equal-power for decorrelated tails (reverb, delay).
 *
 * @param {"none"|"linear"|"power"} law
 * @param {number} mix - 0..1
 * @param {boolean} enabled
 * @returns {{dry: number, wet: number}}
 * @example mixGains("linear", 0.25, true)  // {dry: 0.75, wet: 0.25}
 * @example mixGains("power", 0.5, true)    // {dry: ≈0.707, wet: ≈0.707}
 * @example mixGains("none", 0, false)      // {dry: 1, wet: 0}
 */
export function mixGains(law, mix, enabled) {
  if (!enabled) return {dry: 1, wet: 0};
  if (law === "none") return {dry: 0, wet: 1};
  if (law === "linear") return {dry: 1 - mix, wet: mix};
  return {dry: Math.cos(mix * Math.PI / 2), wet: Math.sin(mix * Math.PI / 2)};
}

export class Effect {
  /**
   * Command. Create input, output, dry and wet gains at the starting mix.
   *
   * @param {BaseAudioContext} context
   * @param {{params: object, enabled: boolean}} effect - project effect
   * @param {{bpm: number}} env - project-level values effects read (tempo for synced times)
   * @param {"none"|"linear"|"power"} law
   */
  constructor(context, effect, env, law) {
    this.context = context;
    this.params = {...effect.params};
    this.enabled = effect.enabled;
    this.env = {...env};
    this.law = law;
    this.input = new GainNode(context);
    this.output = new GainNode(context);
    const {dry, wet} = mixGains(law, this.params.mix ?? 1, this.enabled);
    this.dry = new GainNode(context, {gain: dry});
    this.wet = new GainNode(context, {gain: wet});
    this.input.connect(this.dry).connect(this.output);
    this.wet.connect(this.output);
    this.shared = {};
    this.ownedSources = [];
  }

  /**
   * Query. Whether this effect must be rebuilt (not updated) for new params: subclasses say so for changes their
   * graph cannot follow (e.g. a compressor switching to a sidechain key).
   *
   * @param {object} params
   * @param {{bpm: number}} env
   * @returns {boolean}
   */
  needsRebuild(params, env) { return false; }  // eslint-disable-line no-unused-vars

  /**
   * Command. Follow a project change: enabled, mix, shared params (smooth), other params (apply), tempo.
   *
   * @param {{params: object, enabled: boolean}} effect
   * @param {{bpm: number}} env
   * @param {Set<string>} [locked] - param keys owned by automation right now
   */
  update(effect, env, locked = new Set()) {
    const now = this.context.currentTime;
    const bpmChanged = env.bpm !== this.env.bpm;
    this.env = {...env};
    let mixChanged = effect.enabled !== this.enabled;
    this.enabled = effect.enabled;
    for (const [key, value] of Object.entries(effect.params)) {
      if (value === this.params[key] || locked.has(key)) continue;
      this.params[key] = value;
      if (key === "mix") { mixChanged = true; continue; }
      const shared = this.shared[key];
      if (shared) glideParam(shared.param, shared.map(value), now);
      else this.apply(key, value, now);
    }
    if (mixChanged) this.setMix(now, false);
    if (bpmChanged) this.tempo(now);
  }

  /**
   * Command. Glide (or ramp, for automation) the dry/wet gains to the current mix and enabled state.
   *
   * @param {number} time
   * @param {boolean} ramp - linear ramp (automation) instead of a smooth glide
   */
  setMix(time, ramp) {
    const {dry, wet} = mixGains(this.law, this.params.mix ?? 1, this.enabled);
    if (ramp) { this.dry.gain.linearRampToValueAtTime(dry, time); this.wet.gain.linearRampToValueAtTime(wet, time); }
    else { glideParam(this.dry.gain, dry, time); glideParam(this.wet.gain, wet, time); }
  }

  /**
   * Command. Automation value at a time (see Instrument.automate).
   *
   * @param {string} key
   * @param {number} value
   * @param {number} time
   * @param {boolean} [first=false]
   */
  automate(key, value, time, first = false) {
    this.params[key] = value;
    if (key === "mix") {
      if (first) for (const gain of [this.dry.gain, this.wet.gain]) { gain.cancelScheduledValues(time); gain.setValueAtTime(gain.value, time); }
      this.setMix(time, true);
      return;
    }
    const shared = this.shared[key];
    if (!shared) { this.apply(key, value, time); return; }
    if (first) { shared.param.cancelScheduledValues(time); shared.param.setValueAtTime(shared.map(value), time); }
    else shared.param.linearRampToValueAtTime(shared.map(value), time);
  }

  /**
   * Command. Apply a param that is not a shared AudioParam (subclasses override).
   *
   * @param {string} key
   * @param {*} value
   * @param {number} time
   */
  apply(key, value, time) {}  // eslint-disable-line no-unused-vars

  /**
   * Command. The project tempo changed (synced effects override).
   *
   * @param {number} time
   */
  tempo(time) {}  // eslint-disable-line no-unused-vars

  /** Command. Stop owned sources and disconnect the effect. */
  dispose() {
    for (const source of this.ownedSources) source.stop();
    this.input.disconnect();
    this.output.disconnect();
  }
}
