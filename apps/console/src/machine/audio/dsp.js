// FLOE-8 chip DSP building blocks: oscillators, envelope, filters, soft clip. Pure JS: no DOM, no Web Audio, runs in Node.
// The oscillator, envelope and filter classes keep running state; everything else here is a pure function.

export const WAVE = {SQUARE: 0, PULSE25: 1, PULSE12: 2, TRIANGLE: 3, SAW: 4, SINE: 5, NOISE: 6, BELL: 7};
const PULSE_DUTY = [0.5, 0.25, 0.125];  // duty cycle of waves 0, 1, 2 (README "Sound")
const TAU = 2 * Math.PI;

// Per-wave gain so every wave is about equally loud: each is scaled to an RMS of about 0.35, which leaves headroom for
// four voices before the soft clip. Raw RMS: square 1, pulse25 0.87, pulse12 0.66, triangle 0.58, saw 0.58 (sounds
// louder, so lower), sine 0.71, noise 1 (sounds louder, so lower), bell about 0.71.
export const WAVE_GAIN = [0.35, 0.4, 0.53, 0.6, 0.5, 0.5, 0.3, 0.5];

const NOISE_CLOCKS_PER_HZ = 8;  // LFSR steps per cycle of the note pitch: C2 is a low rumble, C7 is a bright hiss
const LFSR_SEED = 0x7fff;  // 15-bit register, all ones (an all-zero register would stay silent)
const LFSR_TOP_BIT = 14;
const BELL_RATIO = 3.5;  // FM bell: modulator frequency / carrier frequency (inharmonic, bell-like)
const BELL_INDEX_START = 4;  // FM index at the strike: bright, metallic attack
const BELL_INDEX_REST = 0.35;  // FM index the strike decays to: a soft, round tail
const BELL_INDEX_DECAY_S = 0.25;  // time constant of the index decay
const BELL_STRIKE_S = 0.001;  // the index rises to its strike value over ~1 ms, so a re-strike does not click

const ENVELOPE_MS_PER_UNIT_SQUARED = 8;  // envelope value v (0-15) lasts v*v*8 ms: 0 ms, 8 ms, 32 ms ... 1800 ms at 15

/**
 * Pure function. PolyBLEP residual: the correction that removes most aliasing from a step of height 2 at phase 0.
 *
 * @param {number} t - phase 0..1
 * @param {number} dt - phase increment per sample (frequency / sample rate)
 * @returns {number} correction to subtract from a rising saw (or add at a rising edge)
 *
 * @example polyBlep(0.5, 0.01) // 0 (far from the step)
 * @example polyBlep(0, 0.01) // -1 (right at the step)
 */
export function polyBlep(t, dt) {
  if (t < dt) { const x = t / dt; return x + x - x * x - 1; }
  if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1; }
  return 0;
}

/**
 * Pure function. One sample of a band-limited pulse wave with no DC offset.
 *
 * @param {number} t - phase 0..1
 * @param {number} dt - phase increment per sample
 * @param {number} duty - fraction of the cycle that is high (0.5 = square)
 * @returns {number} high = 2 - 2*duty, low = -2*duty (mean 0)
 *
 * @example pulseSample(0.25, 0.001, 0.5) // 1
 * @example pulseSample(0.75, 0.001, 0.25) // -0.5
 */
export function pulseSample(t, dt, duty) {
  let value = t < duty ? 1 : -1;
  value += polyBlep(t, dt);
  value -= polyBlep((t - duty + 1) % 1, dt);
  return value - (2 * duty - 1);
}

/**
 * Pure function. One sample of a band-limited rising saw wave.
 *
 * @param {number} t - phase 0..1
 * @param {number} dt - phase increment per sample
 * @returns {number} -1..1
 *
 * @example sawSample(0.5, 0.001) // 0
 * @example sawSample(0.75, 0.001) // 0.5
 */
export function sawSample(t, dt) {
  return 2 * t - 1 - polyBlep(t, dt);
}

/**
 * Pure function. One sample of a triangle wave (its harmonics fall as 1/n², so it barely aliases without correction).
 *
 * @param {number} t - phase 0..1
 * @returns {number} -1..1
 *
 * @example triangleSample(0) // 1
 * @example triangleSample(0.5) // -1
 */
export function triangleSample(t) {
  return 4 * Math.abs(t - 0.5) - 1;
}

/**
 * Pure function. Duration in seconds of an instrument envelope value.
 *
 * @param {number} value - 0..15 (attack, decay or release)
 * @returns {number} seconds = value² * 8 ms
 *
 * @example envelopeSeconds(0) // 0
 * @example envelopeSeconds(5) // 0.2
 * @example envelopeSeconds(15) // 1.8
 */
export function envelopeSeconds(value) {
  return value * value * ENVELOPE_MS_PER_UNIT_SQUARED / 1000;
}

/**
 * Pure function. Soft clip: linear up to the knee, then a smooth tanh curve that never reaches ±1.
 *
 * @param {number} x
 * @returns {number} in (-1, 1), equal to x when |x| <= knee
 *
 * @example softClip(0.3) // 0.3
 * @example softClip(5) < 1 // true
 */
export function softClip(x) {
  const KNEE = 0.6;  // below this the mix passes untouched; above it is bent gently towards 1
  const size = Math.abs(x);
  if (size <= KNEE) return x;
  const bent = KNEE + (1 - KNEE) * Math.tanh((size - KNEE) / (1 - KNEE));
  return x < 0 ? -bent : bent;
}

/**
 * Pure function. Coefficient of a one-pole smoother with a given time constant.
 *
 * @param {number} seconds - time constant (63% of the way in this time)
 * @param {number} sampleRate
 * @returns {number} 0..1, the fraction of the remaining distance moved per sample
 *
 * @example onePoleCoefficient(0, 48000) // 1
 * @example Math.round(onePoleCoefficient(0.001, 48000) * 1000) / 1000 // 0.021
 */
export function onePoleCoefficient(seconds, sampleRate) {
  return seconds <= 0 ? 1 : 1 - Math.exp(-1 / (seconds * sampleRate));
}

/**
 * Near-pure (mutable state) oscillator for all 8 FLOE-8 waves, sharing one phase. Phase is kept across notes so pitch
 * changes never jump the waveform. Per sample: advance(hz), then value(wave) for one or more waves.
 */
export class Oscillator {
  /**
   * Command. Creates an oscillator at phase 0.
   *
   * @param {number} sampleRate
   */
  constructor(sampleRate) {
    this.sampleRate = sampleRate;
    this.phase = 0;
    this.modPhase = 0;
    this.noisePhase = 0;
    this.lfsr = LFSR_SEED;
    this.bellIndex = BELL_INDEX_REST;
    this.bellIndexSmooth = BELL_INDEX_REST;
    this.bellDecay = Math.exp(-1 / (BELL_INDEX_DECAY_S * sampleRate));
    this.bellStrikeK = onePoleCoefficient(BELL_STRIKE_S, sampleRate);
    this.modulator = 0;
    this.t = 0;
    this.dt = 0;
  }

  /** Command. Restarts the FM bell's bright attack (call at each new note). */
  strike() {
    this.bellIndex = BELL_INDEX_START;
  }

  /**
   * Command. Advances all oscillator state by one sample (read it with value()).
   *
   * @param {number} hz - frequency, 0 .. below sampleRate / 2
   */
  advance(hz) {
    this.t = this.phase;
    this.dt = hz / this.sampleRate;
    this.phase = (this.t + this.dt) % 1;
    this.modulator = Math.sin(TAU * this.modPhase);
    this.modPhase = (this.modPhase + this.dt * BELL_RATIO) % 1;
    this.bellIndex = BELL_INDEX_REST + (this.bellIndex - BELL_INDEX_REST) * this.bellDecay;
    this.bellIndexSmooth += (this.bellIndex - this.bellIndexSmooth) * this.bellStrikeK;
    this.noisePhase += hz * NOISE_CLOCKS_PER_HZ / this.sampleRate;
    while (this.noisePhase >= 1) {
      this.noisePhase -= 1;
      const feedback = (this.lfsr ^ (this.lfsr >> 1)) & 1;
      this.lfsr = (this.lfsr >> 1) | (feedback << LFSR_TOP_BIT);
    }
  }

  /**
   * Query. The current sample of a wave (several waves can be read at the same phase, for crossfades).
   *
   * @param {number} wave - 0..7 (WAVE)
   * @returns {number} about -1..1 (pulse waves up to 1.75; scale by WAVE_GAIN)
   */
  value(wave) {
    const {t, dt} = this;
    if (wave <= WAVE.PULSE12) return pulseSample(t, dt, PULSE_DUTY[wave]);
    if (wave === WAVE.TRIANGLE) return triangleSample(t);
    if (wave === WAVE.SAW) return sawSample(t, dt);
    if (wave === WAVE.SINE) return Math.sin(TAU * t);
    if (wave === WAVE.NOISE) return (this.lfsr & 1) ? 1 : -1;
    return Math.sin(TAU * t + this.bellIndexSmooth * this.modulator);  // 2-operator FM bell
  }
}

/** Near-pure (mutable state) linear ADSR envelope, advanced in steps of any length. */
export class Envelope {
  /** Command. Creates a closed envelope at level 0. */
  constructor() {
    this.stage = "off";  // "attack" | "decay" | "sustain" | "release" | "off"
    this.level = 0;
  }

  /** Command. Opens the gate: attack starts from the current level (so a retrigger never jumps to 0). */
  gateOn() { this.stage = "attack"; }

  /** Command. Closes the gate: release starts from the current level. */
  gateOff() { if (this.stage !== "off") this.stage = "release"; }

  /** Command. Silences at once (the voice's gain smoother still ramps the sound out without a click). */
  kill() { this.stage = "off"; this.level = 0; }

  /**
   * Command. Advances the envelope. Each segment's time is for a full 0..1 swing (envelopeSeconds).
   *
   * @param {number} seconds - time step
   * @param {{attack:number, decay:number, sustain:number, release:number}} inst - instrument values 0..15
   * @returns {number} level 0..1
   */
  advance(seconds, inst) {
    const sustain = inst.sustain / 15;
    const rate = value => { const time = envelopeSeconds(value); return time > 0 ? seconds / time : Infinity; };
    if (this.stage === "attack") {
      this.level += rate(inst.attack);
      if (this.level >= 1) { this.level = 1; this.stage = "decay"; }
    }
    else if (this.stage === "decay" || this.stage === "sustain") {
      this.level = Math.max(sustain, this.level - rate(inst.decay));
      if (this.level <= sustain) { this.level = sustain; this.stage = "sustain"; }
    }
    else if (this.stage === "release") {
      this.level -= rate(inst.release);
      if (this.level <= 0) { this.level = 0; this.stage = "off"; }
    }
    return this.level;
  }
}

/** Near-pure (mutable state) master filter for one output channel: one-pole low-pass then a DC blocker. */
export class MasterFilter {
  /**
   * Command. Creates the filter.
   *
   * @param {number} sampleRate
   */
  constructor(sampleRate) {
    const LOWPASS_HZ = 12000;  // gentle top-end smoothing: tames leftover aliasing and noise fizz, keeps chip brightness
    const DC_BLOCK_HZ = 20;  // below hearing: removes offset and thumps without thinning the bass
    this.lowpassK = 1 - Math.exp(-TAU * LOWPASS_HZ / sampleRate);
    this.dcR = Math.exp(-TAU * DC_BLOCK_HZ / sampleRate);
    this.low = 0;
    this.dcIn = 0;
    this.dcOut = 0;
  }

  /**
   * Command. Filters one sample.
   *
   * @param {number} x
   * @returns {number}
   */
  next(x) {
    this.low += (x - this.low) * this.lowpassK;
    this.dcOut = this.low - this.dcIn + this.dcR * this.dcOut;
    this.dcIn = this.low;
    return this.dcOut;
  }
}
