/**
 * Chromium's DynamicsCompressorNode adds an automatic make-up gain that follows its threshold, knee and ratio
 * (0.6 of the gain reduction the static curve makes at 0 dBFS), so a compressor with a low threshold comes out several dB
 * louder even for quiet input. The effects trim it away so that "makeup 0 dB" means unity below the threshold. This
 * file reproduces the node's static curve (from its source: an exponential soft knee solved for the slope 1/ratio at the
 * knee) to compute that gain. Checked against measurements of the real node: agents/.scratchpad/beats/audio/gain_probe.cjs.
 */

/** Iterations of the bisection that finds the knee curve's steepness (the node uses 15). */
const SLOPE_SEARCH_STEPS = 15;
const K_SEARCH_START = 5, K_SEARCH_MIN = 0.1, K_SEARCH_MAX = 10000;
/** x → x × this gives the second point of the numerical slope. */
const SLOPE_STEP = 1.001;
/** The node applies this power of the full-range make-up gain ("empirical/perceptual tuning" in its source). */
const MAKEUP_EXPONENT = 0.6;

const toDb = x => 20 * Math.log10(x);
const fromDb = db => 10 ** (db / 20);

/**
 * Pure function. The automatic make-up gain Chromium's DynamicsCompressorNode applies, in dB.
 *
 * @param {number} threshold - dB
 * @param {number} knee - dB
 * @param {number} ratio - :1
 * @returns {number} dB (0 or more)
 * @example chromeAutoMakeupDb(-2, 0, 20)    // ≈ 1.14 (measured 1.14)
 * @example chromeAutoMakeupDb(-18, 6, 4)    // ≈ 6.95 (measured 6.95)
 * @example chromeAutoMakeupDb(-18, 6, 1)    // 0 (ratio 1 does not compress)
 */
export function chromeAutoMakeupDb(threshold, knee, ratio) {
  if (ratio <= 1) return 0;
  const linearThreshold = fromDb(threshold), slope = 1 / ratio;
  const kneeCurve = (x, k) => (x < linearThreshold ? x : linearThreshold + (1 - Math.exp(-k * (x - linearThreshold))) / k);
  const slopeAt = (x, k) => {
    if (x < linearThreshold) return 1;
    const x2 = x * SLOPE_STEP;
    return (toDb(kneeCurve(x2, k)) - toDb(kneeCurve(x, k))) / (toDb(x2) - toDb(x));
  };
  const kneeThresholdDb = threshold + knee, kneeThreshold = fromDb(kneeThresholdDb);
  let k = K_SEARCH_START, low = K_SEARCH_MIN, high = K_SEARCH_MAX;
  for (let step = 0; step < SLOPE_SEARCH_STEPS; step++) {
    if (slopeAt(kneeThreshold, k) < slope) high = k; else low = k;
    k = Math.sqrt(low * high);
  }
  const kneeOutDb = toDb(kneeCurve(kneeThreshold, k));
  const saturate = x => (x < kneeThreshold ? kneeCurve(x, k) : fromDb(kneeOutDb + slope * (toDb(x) - kneeThresholdDb)));
  return MAKEUP_EXPONENT * -toDb(saturate(1));
}
