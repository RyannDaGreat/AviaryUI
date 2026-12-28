/**
 * WaveShaper transfer curves and periodic wave tables. All pure: each returns plain arrays the caller hands to Web Audio.
 * The shaper curves span an input range of ±DRIVE_RANGE, so a pre-gain of g / DRIVE_RANGE into the shaper equals
 * driving the shape with gain g: drive becomes a smooth AudioParam instead of a curve rebuild.
 */

/** Input span the curves cover: a pre-gain up to this many times still lands inside the curve (a shaper clamps beyond ±1). */
export const DRIVE_RANGE = 32;
/** Points per curve: fine enough that the piecewise-linear table adds no audible aliasing of its own. */
const CURVE_POINTS = 8192;

/**
 * Pure function. A curve sampled from f over input −range..range.
 *
 * @param {(x: number) => number} f - transfer function on the driven signal
 * @param {number} [range=DRIVE_RANGE]
 * @param {number} [points=CURVE_POINTS]
 * @returns {Float32Array}
 * @example sampleCurve(x => x, 1, 3)  // Float32Array [-1, 0, 1]
 */
export function sampleCurve(f, range = DRIVE_RANGE, points = CURVE_POINTS) {
  const curve = new Float32Array(points);
  for (let index = 0; index < points; index++) curve[index] = f((index / (points - 1) * 2 - 1) * range);
  return curve;
}

/**
 * Pure function. Transfer function of a distortion mode on a driven sample: soft (tanh, warm), hard (clip at ±1), fold
 * (sine wavefolder: loud input folds back, adding bright overtones).
 *
 * @param {"soft"|"hard"|"fold"} mode
 * @returns {(x: number) => number}
 * @example shapeFunction("soft")(0.5)  // ≈ 0.462
 * @example shapeFunction("hard")(3)    // 1
 * @example shapeFunction("fold")(Math.PI / 2)  // 1
 */
export function shapeFunction(mode) {
  if (mode === "soft") return Math.tanh;
  if (mode === "hard") return x => Math.max(-1, Math.min(1, x));
  if (mode === "fold") return Math.sin;
  throw new Error(`No shaper curve for mode ${mode}`);
}

/**
 * Pure function. Loudness compensation for driving a shaper with gain g: driven signals get louder and denser, so the
 * output is scaled back towards the input level (about equal loudness at every drive).
 *
 * @param {"soft"|"hard"|"fold"} mode
 * @param {number} gain - pre-gain into the shape (≥ 1)
 * @returns {number}
 * @example driveCompensation("soft", 1)   // 1
 * @example driveCompensation("soft", 16)  // 0.25
 */
export function driveCompensation(mode, gain) {
  return mode === "fold" ? 1 / gain ** 0.25 : 1 / Math.sqrt(gain);
}

/** Harmonics in the feedback-FM tables: enough brightness for bass and leads, few enough to stay cheap to build. */
const FEEDBACK_HARMONICS = 48;
/** Samples per period when solving the feedback loop numerically. */
const FEEDBACK_PERIOD_SAMPLES = 2048;
/** Feedback amount 1 maps to this modulation index: about where a self-modulated sine turns into a bright saw. */
export const FEEDBACK_MAX_BETA = 1.5;

/**
 * Pure function. Fourier sine coefficients of a self-modulating (feedback FM) sine y = sin(θ + β·y), solved sample by
 * sample over a few periods (the one-sample feedback of a hardware operator), then analysed by a DFT. β 0 is a pure
 * sine; β ≈ 1.5 approaches a sawtooth.
 *
 * @param {number} beta - feedback index
 * @param {number} [harmonics=FEEDBACK_HARMONICS]
 * @returns {{real: Float32Array, imag: Float32Array}} arrays for createPeriodicWave (index 0 = DC)
 * @example feedbackWave(0).imag[1]  // ≈ 1 (a sine)
 * @example feedbackWave(1).imag[2]  // ≈ 0.35 (second harmonic grows with feedback)
 */
export function feedbackWave(beta, harmonics = FEEDBACK_HARMONICS) {
  const n = FEEDBACK_PERIOD_SAMPLES, settlePeriods = 3;
  const y = new Float64Array(n);
  let previous = 0;
  for (let period = 0; period < settlePeriods; period++) {
    for (let index = 0; index < n; index++) {
      previous = Math.sin(2 * Math.PI * index / n + beta * previous);
      y[index] = previous;
    }
  }
  const real = new Float32Array(harmonics + 1), imag = new Float32Array(harmonics + 1);
  for (let k = 1; k <= harmonics; k++) {
    let sine = 0, cosine = 0;
    for (let index = 0; index < n; index++) {
      const angle = 2 * Math.PI * k * index / n;
      sine += y[index] * Math.sin(angle);
      cosine += y[index] * Math.cos(angle);
    }
    imag[k] = 2 * sine / n;
    real[k] = 2 * cosine / n;
  }
  return {real, imag};
}

const CLICK_SECONDS = 0.006;  // a click is a few milliseconds: long enough to be heard as a tick, short enough not to be a tone
const CLICK_HZ = 1800;  // centre of the 808's attack tick
/**
 * Pure function. The 808 attack click: a short decaying sine burst plus deterministic noise (no Math.random so renders
 * repeat exactly).
 *
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example clickSamples(48000).length  // 288
 */
export function clickSamples(sampleRate) {
  const length = Math.round(CLICK_SECONDS * sampleRate);
  const data = new Float32Array(length);
  let seed = 12345;
  for (let index = 0; index < length; index++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;  // classic LCG: a fixed, repeatable noise sequence
    const t = index / sampleRate, envelope = Math.exp(-t / (CLICK_SECONDS / 5));
    data[index] = envelope * (0.7 * Math.sin(2 * Math.PI * CLICK_HZ * t) + 0.3 * (seed / 0x3fffffff - 1));
  }
  return data;
}
