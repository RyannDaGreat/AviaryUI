/**
 * Dynamics processors: compressor, look-ahead brickwall limiter and noise gate.
 *
 * All three are stereo-linked: one gain curve is computed from the loudest channel at each sample (max |x| over
 * channels) and applied to every channel, so the stereo image does not shift. All work offline on whole buffers,
 * which is what makes true look-ahead cheap: the "future" is just a later index.
 */
import { dbToGain } from './analysis.js';

/** Level floor for log conversion: log10(0) is -Infinity, and nothing below -120 dBFS matters for a gain computer. */
const DETECTOR_FLOOR_DB = -120;

/**
 * Float32 output rounding can push x * gain one ulp above the target; aiming 1e-6 (~0.00001 dB) under the ceiling
 * keeps the limiter's "never exceeds the ceiling" promise exact.
 */
const LIMITER_SAFETY = 1 - 1e-6;

/**
 * Pure function. Per-sample max |x| over all channels (the stereo-linked detector input).
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @returns {Float32Array} (N,)
 *
 * @example linkedPeak([new Float32Array([0.1, -0.9]), new Float32Array([-0.5, 0.2])])  // [0.5, 0.9]
 */
export function linkedPeak(channels) {
    const level = new Float32Array(channels[0].length);
    for (const ch of channels) for (let i = 0; i < ch.length; i++) level[i] = Math.max(level[i], Math.abs(ch[i]));
    return level;
}

/**
 * Pure function. One-pole smoothing coefficient for a time constant: the follower covers 63% of a step in `ms`.
 * 0 ms gives 0 (instant).
 *
 * @param {number} ms @param {number} sampleRate
 * @returns {number} in [0, 1)
 *
 * @example smoothingCoefficient(1, 48000)  // 0.9794 (exp(-1 / 48))
 * @example smoothingCoefficient(0, 48000)  // 0
 */
export function smoothingCoefficient(ms, sampleRate) {
    return ms > 0 ? Math.exp(-1000 / (ms * sampleRate)) : 0;
}

/**
 * Pure function. Multiplies every channel by one gain curve.
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {Float32Array|Float64Array} gains  (N,)
 * @returns {Float32Array[]} C x (N,)
 *
 * @example applyGainCurve([new Float32Array([1, 1])], new Float32Array([0.5, 2]))  // [[0.5, 2]]
 */
export function applyGainCurve(channels, gains) {
    return channels.map(ch => {
        const out = new Float32Array(ch.length);
        for (let i = 0; i < ch.length; i++) out[i] = ch[i] * gains[i];
        return out;
    });
}

/**
 * Pure function. Static compressor curve with a soft knee (Giannoulis, Massberg & Reiss, "Digital Dynamic Range
 * Compressor Design", JAES 2012, eq. 4): output level in dB for an input level in dB.
 *
 * @param {number} xDb  input level, dB
 * @param {number} thresholdDb @param {number} ratio  (>= 1 compresses) @param {number} kneeDb  (>= 0, full knee width)
 * @returns {number} output level, dB
 *
 * @example compressorCurve(-10, -20, 4, 0)  // -17.5 (10 dB over threshold -> 2.5 dB over)
 * @example compressorCurve(-30, -20, 4, 0)  // -30 (below threshold: unchanged)
 * @example compressorCurve(-20, -20, 4, 6)  // -20.56 (inside the knee)
 */
export function compressorCurve(xDb, thresholdDb, ratio, kneeDb) {
    const over = xDb - thresholdDb;
    if (2 * over < -kneeDb) return xDb;
    if (2 * Math.abs(over) <= kneeDb) return xDb + (1 / ratio - 1) * (over + kneeDb / 2) ** 2 / (2 * kneeDb);
    return thresholdDb + over / ratio;
}

/**
 * Pure function. Compressor with a stereo-linked peak detector and log-domain attack/release smoothing of the gain
 * reduction ("smooth decoupled" design of Giannoulis et al. 2012).
 * Auto makeup adds the gain that brings a steady 0 dBFS signal back to 0 dBFS, on top of makeupDb.
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {number} sampleRate
 * @param {{thresholdDb: number, ratio: number, attackMs: number, releaseMs: number, kneeDb: number,
 *          makeupDb: number, autoMakeup: boolean}} p
 * @returns {Float32Array[]} C x (N,)
 *
 * @example compress([sineAt0dB], 48000, {thresholdDb: -20, ratio: 4, attackMs: 1, releaseMs: 100, kneeDb: 0,
 *                                        makeupDb: 0, autoMakeup: false})  // steady-state peak ≈ -15 dBFS
 */
export function compress(channels, sampleRate, p) {
    const level = linkedPeak(channels);
    const attack = smoothingCoefficient(p.attackMs, sampleRate), release = smoothingCoefficient(p.releaseMs, sampleRate);
    const makeupDb = p.makeupDb + (p.autoMakeup ? -compressorCurve(0, p.thresholdDb, p.ratio, p.kneeDb) : 0);
    const gains = new Float32Array(level.length);
    let reductionDb = 0;
    for (let i = 0; i < level.length; i++) {
        const xDb = Math.max(DETECTOR_FLOOR_DB, 20 * Math.log10(level[i]));
        const targetDb = compressorCurve(xDb, p.thresholdDb, p.ratio, p.kneeDb) - xDb;
        const a = targetDb < reductionDb ? attack : release;
        reductionDb = a * reductionDb + (1 - a) * targetDb;
        gains[i] = dbToGain(reductionDb + makeupDb);
    }
    return applyGainCurve(channels, gains);
}

/**
 * Pure function. Look-ahead brickwall limiter. No output sample exceeds the ceiling.
 *
 * Method: r[j] = gain each sample needs (min(1, ceiling / peak)). m = running minimum of r over the last L samples
 * (L = look-ahead), then a release follower that lets m rise back toward 1 exponentially but fall instantly, then a
 * moving average over L samples. The output at sample i uses the smoothed gain at i + L - 1. Every value averaged
 * there is a minimum over a window that contains sample i, so the gain is <= r[i]: the ceiling holds, and the gain
 * ramps down smoothly over L samples before each peak instead of jumping.
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {number} sampleRate
 * @param {{ceilingDb: number, releaseMs: number, lookaheadMs: number}} p
 * @returns {Float32Array[]} C x (N,)
 *
 * @example limit([new Float32Array([0.5, 2, 0.5])], 48000, {ceilingDb: 0, releaseMs: 50, lookaheadMs: 0})
 *   // [[0.5, 1, ~0.25]]: the 2 is pulled down to the ceiling and the gain then recovers at the release rate
 */
export function limit(channels, sampleRate, p) {
    const n = channels[0].length;
    const ceiling = dbToGain(p.ceilingDb) * LIMITER_SAFETY;
    const window = Math.max(1, Math.round(p.lookaheadMs * sampleRate / 1000));
    const level = linkedPeak(channels);
    const needed = j => (j < n && level[j] > ceiling ? ceiling / level[j] : 1);
    const release = smoothingCoefficient(p.releaseMs, sampleRate);
    const total = n + window - 1;
    const smooth = new Float64Array(total);
    const deque = new Int32Array(total); // indices of increasing r values: sliding-window minimum in O(N)
    let head = 0, tail = 0, held = 1, sum = 0;
    const history = new Float64Array(window).fill(1); // last `window` released minima, for the moving average
    sum = window;
    for (let j = 0; j < total; j++) {
        const r = needed(j);
        while (tail > head && needed(deque[tail - 1]) >= r) tail--;
        deque[tail++] = j;
        if (deque[head] <= j - window) head++;
        const windowMin = needed(deque[head]);
        held = Math.min(windowMin, held + (1 - held) * (1 - release));
        sum += held - history[j % window];
        history[j % window] = held;
        smooth[j] = sum / window;
    }
    return channels.map(ch => {
        const out = new Float32Array(n);
        for (let i = 0; i < n; i++) out[i] = ch[i] * Math.min(smooth[i + window - 1], needed(i));
        return out;
    });
}

/**
 * Pure function. Noise gate: where the linked level stays below the threshold (after a hold time), the gain falls
 * linearly to the reduction level over the release time; it opens with a linear ramp over the attack time that
 * finishes exactly when the level crosses the threshold (look-ahead), so onsets are not cut.
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {number} sampleRate
 * @param {{thresholdDb: number, attackMs: number, holdMs: number, releaseMs: number, reductionDb: number}} p
 *   reductionDb <= 0: gain while closed (e.g. -24)
 * @returns {Float32Array[]} C x (N,)
 *
 * @example gate([quietHissThenLoudTone], 48000, {thresholdDb: -40, attackMs: 5, holdMs: 50, releaseMs: 100,
 *                                                 reductionDb: -60})  // hiss 60 dB quieter, tone unchanged
 */
export function gate(channels, sampleRate, p) {
    const n = channels[0].length;
    const level = linkedPeak(channels);
    const threshold = dbToGain(p.thresholdDb), closed = dbToGain(p.reductionDb);
    const holdSamples = Math.round(p.holdMs * sampleRate / 1000);
    const step = ms => (ms > 0 ? (1 - closed) * 1000 / (ms * sampleRate) : 1);
    const releaseStep = step(p.releaseMs), attackStep = step(p.attackMs);
    const gains = new Float32Array(n);
    let lastAbove = -Infinity, g = closed;
    for (let i = 0; i < n; i++) {
        if (level[i] > threshold) lastAbove = i;
        g = i - lastAbove <= holdSamples ? 1 : Math.max(closed, g - releaseStep);
        gains[i] = g;
    }
    for (let i = n - 2; i >= 0; i--) gains[i] = Math.max(gains[i], gains[i + 1] - attackStep);
    return applyGainCurve(channels, gains);
}
