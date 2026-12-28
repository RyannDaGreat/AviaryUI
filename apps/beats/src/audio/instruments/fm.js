/**
 * Three-operator FM synth. Operators are sine oscillators at note × ratio. A modulator drives a carrier's frequency
 * with peak deviation index × modulator frequency (the classic FM index), scaled by the mod envelope and velocity.
 * Algorithms: stack (3 → 2 → 1), parallel (2 → 1 and 3 → 1), pair (2 → 1, and operator 3 heard on its own at level
 * index3 / PAIR_INDEX_PER_LEVEL). Feedback is approximated by giving operator 3 the waveform of a self-modulating sine
 * (shapes.feedbackWave), which is what one-sample feedback produces. A shared lowpass and the gain follow the voices.
 */
import {Instrument, killVoice} from "./instrument.js";
import {midiHz, scheduleAttackDecay, scheduleRelease} from "../dsp.js";
import {feedbackWave, FEEDBACK_MAX_BETA} from "../shapes.js";

/** Voice level before the gain knob: one carrier at full scale, with room for chords. */
const VOICE_LEVEL = 0.45;
/** In "pair", operator 3 is a second carrier; index3 at this value plays it as loud as operator 1. */
const PAIR_INDEX_PER_LEVEL = 10;
/** Velocity brightens like an electric piano: index × (1 − VEL_TO_INDEX + VEL_TO_INDEX × vel). */
const VEL_TO_INDEX = 0.5;
/** Feedback tables per context: feedback is quantised to this many steps (the change between steps is inaudible). */
const FEEDBACK_STEPS = 16;
/** The cutoff knob at its top opens the filter fully (no tone change at all). */
const OPEN_CUTOFF_HZ = 18000;
/** Vibrato speed: a natural player's vibrato is around 5-6 Hz (the spec has a depth knob only). */
const VIBRATO_HZ = 5.5;
/** Lowpass Q in dB for a flat (Butterworth) response: no resonant bump. */
export const FLAT_Q_DB = -3.01;

const feedbackCache = new WeakMap();
/**
 * Query. Cached PeriodicWave for a feedback amount (quantised to FEEDBACK_STEPS).
 *
 * @param {BaseAudioContext} context
 * @param {number} feedback - 0..1
 * @returns {PeriodicWave}
 */
function feedbackTable(context, feedback) {
  if (!feedbackCache.has(context)) feedbackCache.set(context, new Map());
  const cache = feedbackCache.get(context), step = Math.round(feedback * FEEDBACK_STEPS);
  if (!cache.has(step)) {
    const {real, imag} = feedbackWave(step / FEEDBACK_STEPS * FEEDBACK_MAX_BETA);
    cache.set(step, context.createPeriodicWave(real, imag));
  }
  return cache.get(step);
}

/**
 * Pure function. Modulation routes of an algorithm: [modulator, carrier] operator numbers, and the operators heard.
 *
 * @param {"stack"|"parallel"|"pair"} algorithm
 * @returns {{routes: number[][], heard: number[]}}
 * @example fmRoutes("stack")  // {routes: [[3, 2], [2, 1]], heard: [1]}
 * @example fmRoutes("pair")   // {routes: [[2, 1]], heard: [1, 3]}
 */
export function fmRoutes(algorithm) {
  if (algorithm === "stack") return {routes: [[3, 2], [2, 1]], heard: [1]};
  if (algorithm === "parallel") return {routes: [[2, 1], [3, 1]], heard: [1]};
  if (algorithm === "pair") return {routes: [[2, 1]], heard: [1, 3]};
  throw new Error(`Unknown FM algorithm: ${algorithm}`);
}

/**
 * Pure function. Cutoff knob value to a filter frequency: the top of the knob is fully open (the Nyquist frequency,
 * where Web Audio's lowpass passes everything).
 *
 * @param {number} cutoff
 * @param {number} sampleRate
 * @param {number} [open=OPEN_CUTOFF_HZ]
 * @returns {number}
 * @example openCutoff(18000, 48000)  // 24000
 * @example openCutoff(800, 48000)    // 800
 */
export function openCutoff(cutoff, sampleRate, open = OPEN_CUTOFF_HZ) {
  return cutoff >= open ? sampleRate / 2 : cutoff;
}

export class FM extends Instrument {
  /**
   * Command. Shared lowpass and vibrato LFO.
   *
   * @param {BaseAudioContext} context
   * @param {object} params
   * @param {object} env
   */
  constructor(context, params, env) {
    super(context, params, env);
    this.filter = new BiquadFilterNode(context, {type: "lowpass", frequency: openCutoff(params.cutoff, context.sampleRate), Q: FLAT_Q_DB});
    this.bus = new GainNode(context);
    this.bus.connect(this.filter).connect(this.output);
    this.lfo = new OscillatorNode(context, {frequency: VIBRATO_HZ});
    this.lfoPitch = new GainNode(context, {gain: params.lfoPitch});
    this.lfo.connect(this.lfoPitch);
    this.lfo.start();
    this.ownedSources = [this.lfo];
    Object.assign(this.shared, {
      cutoff: {param: this.filter.frequency, map: value => openCutoff(value, context.sampleRate)},
      lfoPitch: {param: this.lfoPitch.gain, map: value => value},
    });
  }

  /**
   * Command. Build one voice: three operators wired by the algorithm, mod envelope on the modulation depths, amp
   * envelope on the heard operators.
   *
   * @param {number} pitch
   * @param {number} vel
   * @param {number} time
   * @returns {object} voice
   */
  startVoice(pitch, vel, time) {
    const p = this.params, context = this.context;
    const f = midiHz(pitch + 12 * p.octave);
    const ratios = {1: p.ratio1, 2: p.ratio2, 3: p.ratio3};
    const voice = {pitch, start: time, peak: vel * VOICE_LEVEL, sources: [], nodes: [], inbound: [], modGains: []};
    const ops = {};
    for (const n of [1, 2, 3]) {
      ops[n] = new OscillatorNode(context, {frequency: f * ratios[n]});
      if (n === 3 && p.feedback > 0) ops[n].setPeriodicWave(feedbackTable(context, p.feedback));
      if (p.lfoPitch > 0) { this.lfoPitch.connect(ops[n].detune); voice.inbound.push([this.lfoPitch, ops[n].detune]); }
      voice.sources.push(ops[n]);
    }
    const amp = new GainNode(context, {gain: 0});
    amp.connect(this.bus);
    voice.nodes.push(amp);
    const {routes, heard} = fmRoutes(p.algorithm);
    const velocityScale = 1 - VEL_TO_INDEX + VEL_TO_INDEX * vel;
    const modEnv = {attack: p.mA, decay: p.mD, sustain: p.mS, release: p.mR};
    for (const [modulator, carrier] of routes) {
      const index = modulator === 3 ? p.index3 : p.index2;
      const depth = new GainNode(context, {gain: 0});
      ops[modulator].connect(depth).connect(ops[carrier].frequency);
      const peak = index * f * ratios[modulator] * velocityScale;
      scheduleAttackDecay(depth.gain, modEnv, time, peak);
      voice.modGains.push({depth, peak});
      voice.nodes.push(depth);
    }
    for (const n of heard) {
      if (n === 1) { ops[1].connect(amp); continue; }
      const level = new GainNode(context, {gain: p.index3 / PAIR_INDEX_PER_LEVEL});
      ops[n].connect(level).connect(amp);
      voice.nodes.push(level);
    }
    const ampEnv = {attack: p.aA, decay: p.aD, sustain: p.aS, release: p.aR};
    scheduleAttackDecay(amp.gain, ampEnv, time, voice.peak);
    for (const source of voice.sources) source.start(time);

    voice.release = releaseTime => {
      const end = scheduleRelease(amp.gain, ampEnv, time, releaseTime, voice.peak);
      for (const {depth, peak} of voice.modGains) scheduleRelease(depth.gain, modEnv, time, releaseTime, peak);
      for (const source of voice.sources) source.stop(end);
      return end;
    };
    voice.kill = killTime => killVoice(amp.gain, voice.sources, killTime);
    return this.track(voice);
  }
}
