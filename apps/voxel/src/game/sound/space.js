/**
 * The Web Audio side of the acoustic space: a pool of convolution reverbs (one per preset), the gains that cross-fade
 * between them, the return filter, the ambience filter (muffled indoors) and the master filter (muffled under water).
 *
 *   sends (effects, ambience) -> input -> [convolver per preset -> gain] -> sum -> return low-pass -> output -> mix
 *
 * A convolver is created the first time its preset gets weight, and its input is disconnected again once its gain has been
 * zero for a while, so only the two or three presets in use cost CPU. Impulse responses are built lazily; `warm()` builds them
 * one per call from idle time.
 */
import {PRESETS, makeImpulseResponse} from "./reverbs.js";
import {PRESET_NAMES} from "./analysis.js";

/** Time constant in seconds of preset cross-fades and filter moves (a walk from meadow to cave takes a couple of seconds). */
const FADE_TAU = 0.6;
/** Faster time constant for the underwater filter: the splash should muffle at once. */
const UNDERWATER_TAU = 0.12;
/** Weight under which a preset counts as off. */
const OFF_WEIGHT = 0.004;
/** Seconds a preset's gain must have been off before its convolver stops receiving input (5 time constants). */
const OFF_DELAY = FADE_TAU * 5;
/** Master low-pass cutoffs: open, and with the head under water. */
const OPEN_CUTOFF = 22000, UNDERWATER_CUTOFF = 650;
/** Master gain under water (the world sounds far away and dull). */
const UNDERWATER_GAIN = 0.7;

/**
 * Command (creates nodes in `ctx`). Builds the acoustic space graph.
 *
 * @param {BaseAudioContext} ctx
 * @param {() => number} rand - random numbers for the impulse responses
 * @returns {object} space: {input, output, ambIn, ambOut, master, apply, warm, tick, stats, enabled}
 */
export function createSpace(ctx, rand) {
  const gain = (value = 1) => { const g = ctx.createGain(); g.gain.value = value; return g; };
  const filter = (frequency, type = "lowpass", q = 0.5) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; return f; };
  const input = gain(), sum = gain(), returnFilter = filter(OPEN_CUTOFF), output = gain(), master = filter(OPEN_CUTOFF), masterGain = gain();
  input.channelCount = 1; input.channelCountMode = "explicit"; // the convolvers take a mono sum
  sum.connect(returnFilter); returnFilter.connect(output);
  master.connect(masterGain);
  const ambIn = gain(), ambFilter = filter(OPEN_CUTOFF), ambOut = gain();
  ambIn.connect(ambFilter); ambFilter.connect(ambOut);
  const slots = Object.fromEntries(PRESET_NAMES.map(name => [name, {name, conv: null, gain: null, buffer: null, connected: false, offSince: 0, weight: 0}]));
  let enabled = true, lastTime = 0, built = 0;

  /** Command. First half of a build: the impulse response samples (kept on the slot until the convolver takes them). */
  function makeSamples(slot) {
    const ir = makeImpulseResponse(ctx.sampleRate, PRESETS[slot.name], rand);
    slot.buffer = ctx.createBuffer(2, ir[0].length, ctx.sampleRate);
    slot.buffer.copyToChannel(ir[0], 0); slot.buffer.copyToChannel(ir[1], 1);
  }

  /** Command. Second half: the convolver (setting its buffer prepares the FFT partitions, which is the slower half). */
  function makeConvolver(slot) {
    slot.conv = ctx.createConvolver(); slot.conv.normalize = false; slot.conv.buffer = slot.buffer;
    slot.buffer = null;
    slot.gain = gain(0);
    slot.conv.connect(slot.gain); slot.gain.connect(sum);
    built++;
  }

  /** Command. Builds a preset's convolver and impulse response now (the first time it is needed). */
  function build(slot) {
    if (!slot.buffer) makeSamples(slot);
    makeConvolver(slot);
  }

  /** Command. Time-smoothed (or immediate) change of a parameter. */
  const move = (param, value, t, tau, immediate) => { if (immediate) { param.cancelScheduledValues(t); param.setValueAtTime(value, t); } else param.setTargetAtTime(value, t, tau); };

  /**
   * Command. Sets the target environment; everything moves there with a time constant of FADE_TAU (or at once).
   *
   * @param {{weights: Record<string, number>, wetScale: number, returnCutoff: number, ambCutoff: number, ambGain: number, underwater: boolean}} p
   *   weights: share per preset (each preset's own level applies on top); wetScale: 0..1 factor on the whole return (soft ground lowers it)
   * @param {number} t - audio time
   * @param {boolean} [immediate] - jump instead of gliding (tests, teleports)
   */
  function apply(p, t, immediate = false) {
    lastTime = t;
    const on = enabled;
    for (const name of PRESET_NAMES) {
      const slot = slots[name], w = on ? p.weights[name] ?? 0 : 0;
      slot.weight = w;
      if (w > OFF_WEIGHT && !slot.conv) build(slot);
      if (!slot.conv) continue;
      if (w > OFF_WEIGHT && !slot.connected) { input.connect(slot.conv); slot.connected = true; }
      if (w > OFF_WEIGHT) slot.offSince = null; else if (slot.offSince === null) slot.offSince = t;
      move(slot.gain.gain, w * PRESETS[name].level * p.wetScale, t, FADE_TAU, immediate);
    }
    move(returnFilter.frequency, on ? p.returnCutoff : OPEN_CUTOFF, t, FADE_TAU, immediate);
    move(ambFilter.frequency, on ? p.ambCutoff : OPEN_CUTOFF, t, FADE_TAU, immediate);
    move(ambOut.gain, on ? p.ambGain : 1, t, FADE_TAU, immediate);
    move(master.frequency, on && p.underwater ? UNDERWATER_CUTOFF : OPEN_CUTOFF, t, UNDERWATER_TAU, immediate);
    move(masterGain.gain, on && p.underwater ? UNDERWATER_GAIN : 1, t, UNDERWATER_TAU, immediate);
  }

  /** Command. Disconnects the input of convolvers that have been silent long enough (frees their CPU). */
  function tick(t) {
    for (const slot of Object.values(slots)) {
      if (slot.connected && slot.offSince !== null && t - slot.offSince > OFF_DELAY) { input.disconnect(slot.conv); slot.connected = false; }
    }
  }

  /**
   * Command. Does one half of the build of one preset nobody asked for yet (call from idle frames, so no frame carries a whole build).
   * @returns {boolean} true when everything is built
   */
  function warm() {
    const half = PRESET_NAMES.map(n => slots[n]).find(s => s.buffer && !s.conv);
    if (half) { makeConvolver(half); return false; }
    const next = PRESET_NAMES.map(n => slots[n]).find(s => !s.conv);
    if (next) makeSamples(next);
    return !next;
  }

  return {
    input, output, ambIn, ambOut, master, masterGain, apply, warm, tick,
    /** Command. Turns dynamic reverb on or off; off means every preset fades out and the filters open. Call `apply` again after. */
    setEnabled(on) { enabled = on; },
    get enabled() { return enabled; },
    /** Query. Counters for tests: {built (impulse responses made), connected (convolvers running), weights}. */
    stats: () => ({built, connected: Object.values(slots).filter(s => s.connected).length, weights: Object.fromEntries(Object.values(slots).map(s => [s.name, s.weight])), time: lastTime}),
  };
}
