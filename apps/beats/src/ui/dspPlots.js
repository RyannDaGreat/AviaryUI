/**
 * Maths behind the inspector's small plots: the EQ frequency response (biquad filters as in the Web Audio cookbook), the
 * compressor's transfer curve and a synced delay's length in ms. All pure.
 */
import {noteLengthBeats} from "../model/specs.js";

/** Sample rate the EQ plot assumes; the plot's top frequency is far below it. */
export const PLOT_SAMPLE_RATE = 48000;
/** Q of the low-cut and high-cut filters: a flat (Butterworth) corner. */
export const CUT_Q = Math.SQRT1_2;
/** Shelf slope of the low and high shelves (1 = steepest without overshoot). */
export const SHELF_SLOPE = 1;
/** The EQ plot shows this range of frequencies, Hz (the audible span). */
export const PLOT_FREQ_RANGE = [20, 20000];
/** The EQ plot shows this range of gain, dB (the gain knobs' range plus headroom for the cuts). */
export const PLOT_DB_RANGE = [-24, 24];

/**
 * Pure function. Biquad coefficients (normalised so a0 = 1) for a filter type, as in the Audio EQ Cookbook.
 *
 * Args:
 *     type ("highpass" | "lowpass" | "peaking" | "lowshelf" | "highshelf"), f0 (Hz), gainDb (dB, shelves and peaking), q, rate (Hz)
 *
 * Returns:
 *     {b0, b1, b2, a1, a2}
 *
 * Examples:
 *     >>> biquad("lowpass", 1000, 0, 0.707, 48000).b0 > 0  // true
 */
export function biquad(type, f0, gainDb, q, rate) {
  const w0 = 2 * Math.PI * f0 / rate, cos = Math.cos(w0), sin = Math.sin(w0);
  const A = 10 ** (gainDb / 40), alpha = sin / (2 * q);
  const shelfAlpha = sin / 2 * Math.sqrt((A + 1 / A) * (1 / SHELF_SLOPE - 1) + 2), root = 2 * Math.sqrt(A) * shelfAlpha;
  let b0, b1, b2, a0, a1, a2;
  switch (type) {
    case "highpass": b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = b0; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha; break;
    case "lowpass": b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = b0; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha; break;
    case "peaking": b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A; break;
    case "lowshelf":
      b0 = A * ((A + 1) - (A - 1) * cos + root); b1 = 2 * A * ((A - 1) - (A + 1) * cos); b2 = A * ((A + 1) - (A - 1) * cos - root);
      a0 = (A + 1) + (A - 1) * cos + root; a1 = -2 * ((A - 1) + (A + 1) * cos); a2 = (A + 1) + (A - 1) * cos - root; break;
    case "highshelf":
      b0 = A * ((A + 1) + (A - 1) * cos + root); b1 = -2 * A * ((A - 1) + (A + 1) * cos); b2 = A * ((A + 1) + (A - 1) * cos - root);
      a0 = (A + 1) - (A - 1) * cos + root; a1 = 2 * ((A - 1) - (A + 1) * cos); a2 = (A + 1) - (A - 1) * cos - root; break;
    default: throw new Error(`Unknown biquad type: ${type}`);
  }
  return {b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0};
}

/**
 * Pure function. Magnitude in dB of a biquad at a frequency.
 *
 * Examples:
 *     >>> biquadDb(biquad("peaking", 1000, 6, 1, 48000), 1000, 48000)  // ≈ 6
 *     >>> biquadDb(biquad("lowpass", 1000, 0, 0.707, 48000), 20, 48000)  // ≈ 0
 */
export function biquadDb({b0, b1, b2, a1, a2}, freq, rate) {
  const w = 2 * Math.PI * freq / rate, c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const numRe = b0 + b1 * c1 + b2 * c2, numIm = -(b1 * s1 + b2 * s2);
  const denRe = 1 + a1 * c1 + a2 * c2, denIm = -(a1 * s1 + a2 * s2);
  return 10 * Math.log10((numRe * numRe + numIm * numIm) / (denRe * denRe + denIm * denIm));
}

/**
 * Pure function. The EQ's combined response in dB at each frequency: low cut and high cut (off at the ends of their range),
 * low shelf, mid bell and high shelf.
 *
 * Args:
 *     params ({lowCut, highCut, lowGain, lowFreq, midGain, midFreq, midQ, highGain, highFreq}), freqs (number[]): Hz
 *
 * Returns:
 *     number[] (dB, same length as freqs)
 *
 * Examples:
 *     >>> eqResponse({lowCut: 20, highCut: 20000, lowGain: 0, lowFreq: 120, midGain: 6, midFreq: 1000, midQ: 1, highGain: 0, highFreq: 6000}, [1000])[0]  // ≈ 6
 */
export function eqResponse(params, freqs) {
  const [low, high] = PLOT_FREQ_RANGE;
  const stages = [
    params.lowCut > low ? biquad("highpass", params.lowCut, 0, CUT_Q, PLOT_SAMPLE_RATE) : null,
    params.highCut < high ? biquad("lowpass", params.highCut, 0, CUT_Q, PLOT_SAMPLE_RATE) : null,
    params.lowGain ? biquad("lowshelf", params.lowFreq, params.lowGain, CUT_Q, PLOT_SAMPLE_RATE) : null,
    params.midGain ? biquad("peaking", params.midFreq, params.midGain, params.midQ, PLOT_SAMPLE_RATE) : null,
    params.highGain ? biquad("highshelf", params.highFreq, params.highGain, CUT_Q, PLOT_SAMPLE_RATE) : null,
  ].filter(Boolean);
  return freqs.map(freq => stages.reduce((sum, stage) => sum + biquadDb(stage, freq, PLOT_SAMPLE_RATE), 0));
}

/**
 * Pure function. Compressor output level in dB for an input level in dB: unity below the knee, a quadratic soft knee,
 * then 1/ratio slope above the threshold, plus makeup gain.
 *
 * Args:
 *     params ({threshold (dB), ratio, knee (dB), makeup (dB)}), inputDb (number)
 *
 * Examples:
 *     >>> compressorOut({threshold: -18, ratio: 4, knee: 0, makeup: 0}, -30)  // -30
 *     >>> compressorOut({threshold: -18, ratio: 4, knee: 0, makeup: 0}, 0)    // -13.5
 *     >>> compressorOut({threshold: -18, ratio: 4, knee: 6, makeup: 3}, -18)   // -15.5625  (inside the knee)
 */
export function compressorOut({threshold, ratio, knee, makeup}, inputDb) {
  const over = inputDb - threshold, slope = 1 / ratio - 1;
  let out = inputDb;
  if (knee > 0 && Math.abs(over) <= knee / 2) out = inputDb + slope * (over + knee / 2) ** 2 / (2 * knee);
  else if (over > knee / 2) out = threshold + over / ratio;
  return out + makeup;
}

/**
 * Pure function. Length of a synced delay time in milliseconds at a tempo.
 *
 * Examples:
 *     >>> delayMs("1/8", 120)    // 250
 *     >>> delayMs("1/8d", 124)   // 362.9…
 */
export function delayMs(time, bpm) {
  return noteLengthBeats(time) * 60000 / bpm;
}

/**
 * Pure function. Waveform summary: the lowest and highest sample in each of `columns` equal slices of the data.
 *
 * Args:
 *     data (ArrayLike<number>): samples, e.g. an AudioBuffer channel; columns (number): pixels across
 *
 * Returns:
 *     [{min, max}] (length `columns`; a slice with no samples is {min: 0, max: 0})
 *
 * Examples:
 *     >>> peaksOf([0, 1, -1, 0.5], 2)  // [{min: 0, max: 1}, {min: -1, max: 0.5}]
 *     >>> peaksOf([], 2)               // [{min: 0, max: 0}, {min: 0, max: 0}]
 */
export function peaksOf(data, columns) {
  return Array.from({length: columns}, (_, column) => {
    const from = Math.floor(column * data.length / columns), to = Math.max(from + 1, Math.floor((column + 1) * data.length / columns));
    let min = Infinity, max = -Infinity;
    for (let index = from; index < to && index < data.length; index++) { min = Math.min(min, data[index]); max = Math.max(max, data[index]); }
    return min === Infinity ? {min: 0, max: 0} : {min, max};
  });
}
