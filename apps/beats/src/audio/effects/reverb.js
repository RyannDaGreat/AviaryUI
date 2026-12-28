/**
 * Reverb: a ConvolverNode with a synthesized stereo impulse response (decaying noise that gets darker as it decays,
 * with a width control for how different the two sides are) after a predelay. The impulse response is rebuilt when
 * decay, damping or width change, debounced so a knob drag does not rebuild it on every step (the convolver swaps its
 * buffer at once, so a change during a tail can click a little). Inputs are summed to mono before the convolver so a
 * hard-panned source still gets a wide tail.
 */
import {Effect} from "./effect.js";

/** Predelay knob maximum (specs.js) and so the DelayNode's allocation. */
const MAX_PREDELAY_SECONDS = 0.2;
/** Wait after the last decay/damping/width change before the impulse response is rebuilt. */
const REBUILD_DEBOUNCE_MS = 150;
/** Fade-in of the impulse response: without it the first sample is a full-scale click. */
const IR_FADE_IN_SECONDS = 0.004;
/** The tail's damping corner falls to exp(-DAMP_FALL) of the knob frequency by the end of the decay: highs die first. */
const DAMP_FALL = 1.2;
/** Lowest damping corner in the tail (Hz): the tail never turns into a rumble. */
const MIN_DAMP_HZ = 250;
/** Fixed seed: the same settings always make the same tail, so renders repeat exactly. */
const IR_SEED = 0x2f6e2b1;
/** −60 dB in amplitude is 3 decades: decay is a T60 time. */
const T60_DECADES = 3;

/**
 * Pure function. Seeded uniform random stream (mulberry32).
 *
 * @param {number} seed
 * @returns {() => number} numbers in [0, 1)
 * @example seededRandom(1)() === seededRandom(1)()  // true
 */
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. A copy of a signal scaled so that its sum of squares is 1.
 *
 * @param {Float32Array} data
 * @returns {Float32Array}
 * @example unitEnergy(Float32Array.of(3, 4))  // Float32Array [0.6, 0.8]
 */
export function unitEnergy(data) {
  let energy = 0;
  for (const sample of data) energy += sample * sample;
  const scale = energy > 0 ? 1 / Math.sqrt(energy) : 0;
  return data.map(sample => sample * scale);
}

/**
 * Pure function. Stereo impulse response: white noise × exponential decay (−60 dB at `decay` seconds), lowpassed by a
 * one-pole filter whose corner falls from `damping` as the tail ages. `width` 1 makes the sides independent noise,
 * 0 makes both the same (mono). Each side is scaled to unit energy (sum of squares 1), so white-ish input comes out at its own
 * level whatever the decay (ConvolverNode's built-in normalization gives tails of different lengths different loudness).
 *
 * @param {number} sampleRate
 * @param {{decay: number, damping: number, width: number}} setting - seconds, Hz, 0..1
 * @returns {Float32Array[]} [left, right], each decay × sampleRate samples
 * @example impulseResponse(48000, {decay: 1, damping: 6000, width: 1})[0].length  // 48000
 * @example impulseResponse(8000, {decay: 0.5, damping: 4000, width: 0}).map(c => c[100])  // two equal numbers
 */
export function impulseResponse(sampleRate, {decay, damping, width}) {
  const length = Math.max(1, Math.round(decay * sampleRate));
  const random = seededRandom(IR_SEED);
  const left = new Float32Array(length), right = new Float32Array(length);
  const rightNoiseNorm = 1 / Math.hypot(width, 1 - width);
  let lowL = 0, lowR = 0;
  for (let index = 0; index < length; index++) {
    const t = index / sampleRate;
    const envelope = 10 ** (-T60_DECADES * t / decay) * Math.min(1, t / IR_FADE_IN_SECONDS);
    const corner = Math.max(MIN_DAMP_HZ, damping * Math.exp(-DAMP_FALL * t / decay));
    const keep = Math.exp(-2 * Math.PI * corner / sampleRate);
    const noiseL = random() * 2 - 1, noiseR = random() * 2 - 1;
    const sideR = (width * noiseR + (1 - width) * noiseL) * rightNoiseNorm;
    lowL = (1 - keep) * noiseL + keep * lowL;
    lowR = (1 - keep) * sideR + keep * lowR;
    left[index] = lowL * envelope;
    right[index] = lowR * envelope;
  }
  return [unitEnergy(left), unitEnergy(right)];
}

export class Reverb extends Effect {
  /**
   * Command. Build predelay and convolver with the first impulse response (synchronously).
   *
   * @param {BaseAudioContext} context
   * @param {{params: object, enabled: boolean}} effect
   * @param {{bpm: number}} env
   */
  constructor(context, effect, env) {
    super(context, effect, env, "power");
    this.mono = new GainNode(context, {channelCount: 1, channelCountMode: "explicit", channelInterpretation: "speakers"});
    this.predelay = new DelayNode(context, {maxDelayTime: MAX_PREDELAY_SECONDS, delayTime: this.params.predelay});
    this.convolver = new ConvolverNode(context, {disableNormalization: true});
    this.input.connect(this.mono).connect(this.predelay).connect(this.convolver).connect(this.wet);
    this.shared.predelay = {param: this.predelay.delayTime, map: value => value};
    this.timer = null;
    this.build();
  }

  /** Command. Synthesize the impulse response for the current params and give it to the convolver. */
  build() {
    const [left, right] = impulseResponse(this.context.sampleRate, this.params);
    const buffer = this.context.createBuffer(2, left.length, this.context.sampleRate);
    buffer.copyToChannel(left, 0);
    buffer.copyToChannel(right, 1);
    this.convolver.buffer = buffer;
  }

  /**
   * Command. Decay, damping and width rebuild the impulse response after a short quiet time.
   *
   * @param {string} key
   */
  apply(key) {
    if (key !== "decay" && key !== "damping" && key !== "width") return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.build(), REBUILD_DEBOUNCE_MS);
  }

  /** Command. Cancel a pending rebuild and disconnect. */
  dispose() {
    clearTimeout(this.timer);
    super.dispose();
  }
}
