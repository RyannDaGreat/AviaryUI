/**
 * Source-filter synthesizer of the singing voice (Klatt style): a glottal pulse train (LF model, see glottal.js) plus
 * breath noise goes through a cascade of formant resonators; a second noise path through one resonator makes
 * fricatives and stop bursts; nasals add an anti-resonance. All control values come as frames from score.js.
 *
 * No browser APIs: it runs on the page, in a worker and in node. One VoiceSynth keeps its state between calls, so
 * a live note can be rendered in consecutive chunks without clicks.
 */
import {lfTables, gridPosition, TABLE_SIZE} from "./glottal.js";
import {FIELD, FIELD_COUNT, compileScore, seededRandom} from "./score.js";

/** Voice parameters and their defaults. The keys are the spec keys of the Voice instrument (model/specs.js). */
export const VOICE_DEFAULTS = {
  formantShift: 0, brightness: 0.5, breath: 0.1, dynamics: 0.5, vibDepth: 35, vibRate: 5.6, vibDelay: 0.25, port: 0.07, lead: 1,
  consSpeed: 1, scoop: 0.3, tune: 0.6, drift: 1, ring: 0.3, rough: 0.3, seed: 1,
};

/** Coefficients are recomputed every this many samples (about 0.7 ms at 48 kHz): fast enough for formant glides, cheap enough to run many times real time. */
const COEFFICIENT_BLOCK = 32;
/** Fixed sixth formant (Hz, male-sized voice) and its bandwidth: it shapes the high-frequency roll-off. */
const F6_HZ = 5800, F6_BANDWIDTH = 700;
/** Singer's formant: a resonance near 2.8 kHz that lifts a voice above an ensemble; this much of it is added in parallel at ring = 1. */
const RING_HZ = 2800, RING_BANDWIDTH = 320, RING_GAIN = 1.2;
/** High-frequency branch: the pulse train, differentiated, through fixed resonances (Hz for a male-sized voice, bandwidth Hz, gain); it keeps the upper harmonics a cascade of low formants would remove. */
const HF_RESONANCES = [[3500, 400, 1.0], [4800, 500, 0.8], [6800, 900, 0.6]];
/** Overall level of the branch, and how much of it a dull voice (brightness 0) keeps. */
const HF_GAIN = 2.0, HF_DULL_SHARE = 0.3;
/** Output level of the voiced path, noise paths, and the whole voice (found with agents/.scratchpad/beats2/voice/calibrate.mjs). */
const VOICED_GAIN = 0.12, ASPIRATION_GAIN = 1.8, FRICATION_GAIN = 0.372, OUTPUT_GAIN = 1;
/** Level of the voice drops with pitch by (220 / f0) ^ this, so a high note is not louder only because it has more pulses per second. */
const PITCH_LEVEL_EXPONENT = 0.5, PITCH_LEVEL_REFERENCE_HZ = 220;
/** Jitter (relative period change) and shimmer (relative level change) at rough = 1. */
const JITTER = 0.012, SHIMMER = 0.12;
/** The brightness setting 0..1 moves the output low-pass from LOWPASS_MIN_HZ over this many octaves. */
const LOWPASS_MIN_HZ = 3500, LOWPASS_OCTAVES = 2.6;
/** Formants stay below this share of the sampling rate (a resonator above it misbehaves). */
const MAX_FORMANT_SHARE = 0.45;
/** Pre-emphasis (a first-order high-pass, y = x - k x1) of the voice before the high-frequency branch, and of the white noise before the frication resonator. */
const VOICE_PREEMPHASIS = 0.97, NOISE_PREEMPHASIS = 0.95;
/** The aspiration noise is differenced (a gentle high-pass) and the singer's-formant output mixed in at these levels, set against the calibrated vowel and consonant levels. */
const ASPIRATION_DIFFERENCE_LEVEL = 0.5, RING_MIX = 0.5;
/** Nasal and frication branches are skipped below these levels (inaudible, so the work is saved). */
const NASAL_MIN = 0.001, FRICATION_MIN = 0.0005;
/** A voiced fricative's noise swings with the glottal cycle by this fraction. */
const VOICED_NOISE_SWING = 0.45;
/** Frication noise only follows the glottal cycle when the voicing is at least this loud. */
const SWING_MIN_VOICING = 0.05;

/**
 * Pure function. Two-pole resonator coefficients (unity gain at 0 Hz): y = a x + b y1 + c y2.
 *
 * @param {number} freq - Hz
 * @param {number} bandwidth - Hz
 * @param {number} sampleRate
 * @returns {{a: number, b: number, c: number}}
 * @example Math.round(resonatorCoefficients(1000, 100, 48000).c * 100) / 100  // -0.99
 */
export function resonatorCoefficients(freq, bandwidth, sampleRate) {
  const f = Math.min(freq, MAX_FORMANT_SHARE * sampleRate);
  const c = -Math.exp(-2 * Math.PI * bandwidth / sampleRate);
  const b = 2 * Math.exp(-Math.PI * bandwidth / sampleRate) * Math.cos(2 * Math.PI * f / sampleRate);
  return {a: 1 - b - c, b, c};
}

/**
 * Pure function. Factor that makes white noise through a resonator come out with the variance it went in with (so the
 * noise level is set by its amplitude control alone, not by the resonator's width).
 *
 * @param {{a: number, b: number, c: number}} r - resonatorCoefficients
 * @returns {number}
 * @example Math.round(noiseNormalization(resonatorCoefficients(5000, 3000, 48000)) * 10) / 10  // 1.2
 */
export function noiseNormalization({a, b, c}) {
  const variance = a * a * (1 - c) / ((1 + c) * ((1 - c) ** 2 - b * b));
  return 1 / Math.sqrt(variance);
}

export class VoiceSynth {
  /**
   * Command. A synthesizer with silent filters.
   *
   * @param {number} sampleRate
   * @param {object} params - VOICE_DEFAULTS keys (formantShift, ring, rough, brightness, seed are used here)
   */
  constructor(sampleRate, params) {
    this.sampleRate = sampleRate;
    this.params = {...VOICE_DEFAULTS, ...params};
    this.tables = lfTables();
    this.random = seededRandom(this.params.seed);
    this.scale = 2 ** (this.params.formantShift / 12);
    this.phase = 0;
    this.jitter = 1;
    this.shimmer = 1;
    this.cascade = new Float64Array(6 * 3);  // per resonator: a, b, c
    this.y1 = new Float64Array(6); this.y2 = new Float64Array(6);
    this.fric = {a: 0, b: 0, c: 0, norm: 1, y1: 0, y2: 0};
    this.ring = {...resonatorCoefficients(RING_HZ * this.scale, RING_BANDWIDTH, sampleRate), y1: 0, y2: 0};
    this.zero = {a: 1, b: 0, c: 0, x1: 0, x2: 0};
    this.hf = HF_RESONANCES.map(([freq, bandwidth, gain]) => ({...resonatorCoefficients(freq * this.scale, bandwidth, sampleRate), gain, y1: 0, y2: 0}));
    this.hfLevel = HF_GAIN * (HF_DULL_SHARE + (1 - HF_DULL_SHARE) * this.params.brightness);
    this.voicedPrevious = 0;
    this.noisePrevious = 0; this.fricNoisePrevious = 0;
    this.lowpass = 0; this.lowpassState = 0;
    const cutoff = Math.min(MAX_FORMANT_SHARE * sampleRate, LOWPASS_MIN_HZ * 2 ** (LOWPASS_OCTAVES * this.params.brightness));
    this.lowpassCoefficient = 1 - Math.exp(-2 * Math.PI * cutoff / sampleRate);
  }

  /** Query. A noise sample in [-1, 1) (sum of two uniforms, so a little bell-shaped). */
  noise() {
    return this.random() + this.random() - 1;
  }

  /**
   * Command. Set the resonators from control values.
   *
   * @param {Float64Array} c - interpolated control values (FIELD layout)
   */
  setFilters(c) {
    const sr = this.sampleRate;
    for (let index = 0; index < 5; index++) {
      const {a, b, c: cc} = resonatorCoefficients(c[FIELD.F1 + index], c[FIELD.B1 + index], sr);
      this.cascade[index * 3] = a; this.cascade[index * 3 + 1] = b; this.cascade[index * 3 + 2] = cc;
    }
    const f6 = resonatorCoefficients(F6_HZ * this.scale, F6_BANDWIDTH, sr);
    this.cascade[15] = f6.a; this.cascade[16] = f6.b; this.cascade[17] = f6.c;
    const fric = resonatorCoefficients(c[FIELD.FC], c[FIELD.FBW], sr);
    this.fric.a = fric.a; this.fric.b = fric.b; this.fric.c = fric.c;
    this.fric.norm = noiseNormalization(fric);
    const zero = resonatorCoefficients(c[FIELD.NZ], c[FIELD.B2], sr);
    this.zero.a = 1 / zero.a; this.zero.b = -zero.b / zero.a; this.zero.c = -zero.c / zero.a;
  }

  /**
   * Command. Render consecutive control frames to samples. Frame i to frame i+1 is interpolated over `hop` samples, so
   * n frames give (n - 1) * hop samples; for a chunked render pass the last frame again as the first of the next chunk.
   *
   * @param {Float32Array} frames - frameCount rows of FIELD_COUNT values
   * @param {number} frameCount
   * @param {number} hop - samples per frame
   * @returns {Float32Array} mono, (frameCount - 1) * hop samples
   */
  renderFrames(frames, frameCount, hop) {
    const sr = this.sampleRate, out = new Float32Array((frameCount - 1) * hop);
    const control = new Float64Array(FIELD_COUNT);
    const {rough} = this.params, ringGain = this.params.ring * RING_GAIN;
    const tables = this.tables;
    let n = 0;
    for (let frame = 0; frame < frameCount - 1; frame++) {
      const rowA = frame * FIELD_COUNT, rowB = rowA + FIELD_COUNT;
      for (let s = 0; s < hop; s++, n++) {
        const w = s / hop;
        if (n % COEFFICIENT_BLOCK === 0) {
          const middle = Math.min(1, w + COEFFICIENT_BLOCK / 2 / hop);
          for (let field = 0; field < FIELD_COUNT; field++) control[field] = frames[rowA + field] + (frames[rowB + field] - frames[rowA + field]) * middle;
          this.setFilters(control);
        }
        const f0 = frames[rowA + FIELD.F0] + (frames[rowB + FIELD.F0] - frames[rowA + FIELD.F0]) * w;
        const av = frames[rowA + FIELD.AV] + (frames[rowB + FIELD.AV] - frames[rowA + FIELD.AV]) * w;
        const ah = frames[rowA + FIELD.AH] + (frames[rowB + FIELD.AH] - frames[rowA + FIELD.AH]) * w;
        const af = frames[rowA + FIELD.AF] + (frames[rowB + FIELD.AF] - frames[rowA + FIELD.AF]) * w;
        const rd = frames[rowA + FIELD.RD] + (frames[rowB + FIELD.RD] - frames[rowA + FIELD.RD]) * w;
        const nasal = frames[rowA + FIELD.NASAL] + (frames[rowB + FIELD.NASAL] - frames[rowA + FIELD.NASAL]) * w;
        this.phase += f0 * this.jitter / sr;
        if (this.phase >= 1) {
          this.phase -= Math.floor(this.phase);
          this.jitter = 1 + rough * JITTER * (this.random() - 0.5) * 2;
          this.shimmer = 1 + rough * SHIMMER * (this.random() - 0.5) * 2;
        }
        let voiced = 0;
        if (av > 0) {
          const {index, weight} = gridPosition(rd);
          const position = this.phase * TABLE_SIZE, i0 = Math.floor(position), i1 = (i0 + 1) % TABLE_SIZE, fraction = position - i0;
          const low = tables[index], high = tables[index + 1];
          const sampleLow = low[i0] + (low[i1] - low[i0]) * fraction, sampleHigh = high[i0] + (high[i1] - high[i0]) * fraction;
          voiced = (sampleLow + (sampleHigh - sampleLow) * weight) * av * this.shimmer * VOICED_GAIN * (PITCH_LEVEL_REFERENCE_HZ / f0) ** PITCH_LEVEL_EXPONENT;
        }
        let hf = 0;
        if (voiced !== 0 || this.voicedPrevious !== 0) {
          const pre = voiced - VOICE_PREEMPHASIS * this.voicedPrevious;
          for (const r of this.hf) {
            const y = r.a * pre + r.b * r.y1 + r.c * r.y2;
            r.y2 = r.y1; r.y1 = y; hf += y * r.gain;
          }
        }
        this.voicedPrevious = voiced;
        const noise = this.noise(), aspiration = (noise - this.noisePrevious) * ASPIRATION_DIFFERENCE_LEVEL * ah * ASPIRATION_GAIN;
        this.noisePrevious = noise;
        let x = voiced + aspiration;
        for (let index = 0; index < 6; index++) {
          const y = this.cascade[index * 3] * x + this.cascade[index * 3 + 1] * this.y1[index] + this.cascade[index * 3 + 2] * this.y2[index];
          this.y2[index] = this.y1[index]; this.y1[index] = y; x = y;
        }
        if (nasal > NASAL_MIN) {
          const z = this.zero.a * x + this.zero.b * this.zero.x1 + this.zero.c * this.zero.x2;
          this.zero.x2 = this.zero.x1; this.zero.x1 = x;
          x += nasal * (z - x);
        } else { this.zero.x2 = this.zero.x1; this.zero.x1 = x; }
        let sample = x + hf * this.hfLevel;
        if (af > FRICATION_MIN) {
          const white = this.noise(), pre = white - NOISE_PREEMPHASIS * this.fricNoisePrevious;
          this.fricNoisePrevious = white;
          const fric = this.fric;
          const y = fric.a * pre + fric.b * fric.y1 + fric.c * fric.y2;
          fric.y2 = fric.y1; fric.y1 = y;
          const swing = av > SWING_MIN_VOICING ? 1 - VOICED_NOISE_SWING + VOICED_NOISE_SWING * Math.cos(2 * Math.PI * this.phase) : 1;
          sample += y * fric.norm * af * FRICATION_GAIN * swing;
        }
        if (ringGain > 0) {
          const ring = this.ring, y = ring.a * x + ring.b * ring.y1 + ring.c * ring.y2;
          ring.y2 = ring.y1; ring.y1 = y;
          sample += y * ringGain * RING_MIX;
        }
        this.lowpassState += this.lowpassCoefficient * (sample - this.lowpassState);
        out[frame * hop + s] = Math.tanh(this.lowpassState * OUTPUT_GAIN);
      }
    }
    return out;
  }
}

/**
 * Command (deterministic: the same spec gives the same samples). Render a phrase of notes to mono samples.
 *
 * @param {{sampleRate: number, params: object, notes: object[]}} spec - notes as in score.js compileScore
 * @returns {{samples: Float32Array, offset: number}} offset: seconds from the first note's start to sample 0 (zero or negative)
 */
export function renderPhrase({sampleRate, params, notes}) {
  const full = {...VOICE_DEFAULTS, ...params};
  const {frames, frameCount, hop, startTime} = compileScore({notes, params: full, sampleRate});
  return {samples: new VoiceSynth(sampleRate, full).renderFrames(frames, frameCount, hop), offset: startTime};
}
