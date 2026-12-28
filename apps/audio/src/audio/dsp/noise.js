/**
 * Restoration: Audacity-style spectral noise reduction, click removal and DC offset removal.
 *
 * Noise reduction is two steps, like Audacity:
 *   1. noiseProfileFrom(noiseOnly, sampleRate): per frequency bin, the mean and standard deviation ("spread") of the
 *      STFT magnitude over a selection that contains only noise.
 *   2. reduceNoise(channels, sampleRate, profile, params): STFT (Hann, 2048, 75% overlap) of the audio; a bin is
 *      "signal" when the median of its magnitude over 3 consecutive frames exceeds mean + sensitivity * spread
 *      (the median rejects lone noise spikes, which would otherwise ring as "musical noise"); other bins are turned
 *      down by `reductionDb`. The gain is smoothed in time (it rises ahead of signal over the attack time and falls
 *      after it over the decay time) and in frequency (dB average over +-bands bins), then the frames are
 *      resynthesised by windowed overlap-add, which is exactly unity gain when no bin is changed.
 */
import { hannWindow, makeRealFft } from './fft.js';
import { mapSamples } from './samples.js';

export const NR_FFT_SIZE = 2048;
/** 75% overlap: periodic Hann analysis * Hann synthesis windows then sum to a constant (1.5), so OLA is exact. */
export const NR_HOP = NR_FFT_SIZE / 4;

/** Below about -80 dBFS a click is inaudible, and in digital silence the relative test would flag dither. */
const CLICK_MIN_AMPLITUDE = 1e-4;
/** Window for the local level a click is compared against: long against a click (~1 ms), short against music. */
const CLICK_LEVEL_WINDOW_MS = 10;
/** Flagged samples this close together belong to one click (an impulse flags its two neighbours too). */
const CLICK_MERGE_GAP = 3;

/**
 * Pure function. Frame start positions for a full-coverage STFT of n samples: the first frame starts
 * fftSize - hop before sample 0 and the last one still contains sample n - 1, so every sample is covered by exactly
 * fftSize / hop frames.
 *
 * @param {number} n @param {number} fftSize @param {number} hop
 * @returns {number} frame count F; frame f starts at f * hop - (fftSize - hop)
 *
 * @example stftFrameCount(1, 2048, 512)     // 4
 * @example stftFrameCount(4096, 2048, 512)  // 11
 */
export function stftFrameCount(n, fftSize, hop) {
    return n === 0 ? 0 : Math.floor((n - 1 + fftSize - hop) / hop) + 1;
}

/**
 * Pure function. Noise profile: per-bin mean and standard deviation of STFT magnitudes over every full frame of every
 * channel. JSON-serialisable.
 *
 * @param {Float32Array[]} channels  Channels C x (N,), noise only; N >= NR_FFT_SIZE
 * @param {number} sampleRate
 * @returns {{fftSize: number, sampleRate: number, frames: number, mean: number[], spread: number[]}}
 *   mean/spread: (fftSize/2 + 1,) linear magnitudes on the same scale reduceNoise measures
 *
 * @example noiseProfileFrom([whiteNoise1s], 48000)  // {fftSize: 2048, sampleRate: 48000, frames: 90, mean: [...1025], spread: [...]}
 */
export function noiseProfileFrom(channels, sampleRate) {
    const n = channels.length ? channels[0].length : 0;
    if (n < NR_FFT_SIZE) {
        const ms = Math.ceil(NR_FFT_SIZE / sampleRate * 1000);
        throw new Error(`The noise profile is too short: select at least ${ms} ms of noise and press Get profile again.`);
    }
    const bins = NR_FFT_SIZE / 2 + 1;
    const window = hannWindow(NR_FFT_SIZE);
    const fft = makeRealFft(NR_FFT_SIZE);
    const sum = new Float64Array(bins), sumSquares = new Float64Array(bins);
    let frames = 0;
    for (const ch of channels) {
        for (let pos = 0; pos + NR_FFT_SIZE <= n; pos += NR_HOP) {
            const s = fft.forward(ch, pos, n, window);
            for (let k = 0; k < bins; k++) {
                const m = Math.sqrt(s[2 * k] * s[2 * k] + s[2 * k + 1] * s[2 * k + 1]);
                sum[k] += m;
                sumSquares[k] += m * m;
            }
            frames++;
        }
    }
    const mean = Array.from(sum, s => s / frames);
    const spread = Array.from(sumSquares, (s, k) => Math.sqrt(Math.max(0, s / frames - mean[k] ** 2)));
    return { fftSize: NR_FFT_SIZE, sampleRate, frames, mean, spread };
}

/**
 * Pure function. Spectral noise reduction of every channel (see the module docstring for the method).
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {number} sampleRate
 * @param {{fftSize: number, mean: number[], spread: number[]}} profile  from noiseProfileFrom
 * @param {{reductionDb: number, sensitivity: number, smoothingBands: number, attackMs: number, decayMs: number}} p
 * @returns {Float32Array[]} C x (N,)
 *
 * @example reduceNoise([toneInHiss], 48000, noiseProfileFrom([hissOnly], 48000),
 *                      {reductionDb: 12, sensitivity: 2, smoothingBands: 3, attackMs: 20, decayMs: 100})
 *   // hiss about 12 dB lower, tone level unchanged
 */
export function reduceNoise(channels, sampleRate, profile, p) {
    if (profile.fftSize !== NR_FFT_SIZE) throw new Error(`Noise profile was made with FFT size ${profile.fftSize}, expected ${NR_FFT_SIZE}.`);
    const threshold = profile.mean.map((m, k) => m + p.sensitivity * profile.spread[k]);
    return channels.map(ch => reduceNoiseChannel(ch, sampleRate, threshold, p));
}

/**
 * Pure function. reduceNoise for one channel against a per-bin magnitude threshold.
 *
 * Frames run through a short pipeline: analyse frame i, classify frame i-1 (needs frames i-2..i for the 3-frame
 * median), synthesise frame i-1-A, where A = attack look-ahead in frames. Rings of A + 3 frames hold what is in flight.
 *
 * @param {Float32Array} channel  (N,)
 * @param {number} sampleRate
 * @param {number[]} threshold    (bins,) magnitudes
 * @param {object} p              as reduceNoise
 * @returns {Float32Array} (N,)
 *
 * @example reduceNoiseChannel(hiss, 48000, thresholds, {reductionDb: 12, ...})  // hiss ~12 dB lower
 */
function reduceNoiseChannel(channel, sampleRate, threshold, p) {
    const N = NR_FFT_SIZE, H = NR_HOP, bins = N / 2 + 1, n = channel.length;
    const frames = stftFrameCount(n, N, H), offset = N - H;
    const window = hannWindow(N);
    const olaGain = window.reduce((s, w) => s + w * w, 0) / H; // sum of analysis*synthesis windows at any sample (1.5)
    const fft = makeRealFft(N);
    const reduction = Math.abs(p.reductionDb);
    const frameSeconds = H / sampleRate;
    const attackFrames = Math.ceil(p.attackMs / 1000 / frameSeconds);
    const attackStep = p.attackMs > 0 ? reduction * frameSeconds * 1000 / p.attackMs : Infinity; // dB per frame
    const decayStep = p.decayMs > 0 ? reduction * frameSeconds * 1000 / p.decayMs : Infinity;
    const bands = Math.max(0, Math.round(p.smoothingBands));

    const ringSize = attackFrames + 3;
    const spectra = Array.from({ length: ringSize }, () => new Float64Array(N + 2));
    const mags = Array.from({ length: ringSize }, () => new Float64Array(bins));
    const isSignal = Array.from({ length: ringSize }, () => new Uint8Array(bins));
    const slot = f => f % ringSize;
    const gainDb = new Float64Array(bins).fill(-reduction); // after attack/decay, carried between frames (decay)
    const prefix = new Float64Array(bins + 1);
    const gain = new Float64Array(bins);
    const out = new Float64Array(n);

    for (let i = 0; i < frames + attackFrames + 1; i++) {
        if (i < frames) {
            const s = fft.forward(channel, i * H - offset, n, window);
            spectra[slot(i)].set(s.subarray(0, N + 2));
            const m = mags[slot(i)];
            for (let k = 0; k < bins; k++) m[k] = Math.sqrt(s[2 * k] * s[2 * k] + s[2 * k + 1] * s[2 * k + 1]);
        }
        const c = i - 1; // classify: median over frames c-1, c, c+1 (missing frames count as 0)
        if (c >= 0 && c < frames) {
            const prev = c > 0 ? mags[slot(c - 1)] : null, cur = mags[slot(c)], next = c + 1 < frames ? mags[slot(c + 1)] : null;
            const flags = isSignal[slot(c)];
            for (let k = 0; k < bins; k++) {
                const a = prev ? prev[k] : 0, b = cur[k], d = next ? next[k] : 0;
                const median = Math.max(Math.min(a, b), Math.min(Math.max(a, b), d));
                flags[k] = median > threshold[k] ? 1 : 0;
            }
        }
        const o = i - 1 - attackFrames; // synthesise
        if (o < 0) continue;
        for (let k = 0; k < bins; k++) {
            let attacked = -reduction;
            for (let d = 0; d <= attackFrames && o + d < frames; d++) {
                if (isSignal[slot(o + d)][k]) { attacked = d === 0 ? 0 : -Math.min(reduction, d * attackStep); break; }
            }
            gainDb[k] = Math.max(attacked, gainDb[k] - decayStep);
            prefix[k + 1] = prefix[k] + gainDb[k];
        }
        for (let k = 0; k < bins; k++) {
            const lo = Math.max(0, k - bands), hi = Math.min(bins - 1, k + bands);
            gain[k] = Math.pow(10, (prefix[hi + 1] - prefix[lo]) / (hi - lo + 1) / 20);
        }
        const spectrum = spectra[slot(o)];
        for (let k = 0; k < bins; k++) { spectrum[2 * k] *= gain[k]; spectrum[2 * k + 1] *= gain[k]; }
        const frame = fft.inverse(spectrum);
        const start = o * H - offset;
        const lo = Math.max(0, -start), hi = Math.min(N, n - start);
        for (let j = lo; j < hi; j++) out[start + j] += frame[j] * window[j];
    }
    return mapSamples(out, v => v / olaGain);
}

/**
 * Pure function. STFT analysis + resynthesis with no change (the reduceNoise frame layout), for verifying unity gain.
 *
 * @param {Float32Array} channel (N,)
 * @returns {Float32Array} (N,) equal to channel up to float rounding
 *
 * @example stftIdentity(new Float32Array([0.1, 0.2, 0.3]))  // [0.1, 0.2, 0.3]
 */
export function stftIdentity(channel) {
    const zeroThreshold = new Array(NR_FFT_SIZE / 2 + 1).fill(-1); // every bin counts as signal: gain 1 everywhere
    return reduceNoiseChannel(channel, 48000, zeroThreshold,
        { reductionDb: 0, sensitivity: 0, smoothingBands: 0, attackMs: 0, decayMs: 0 });
}

/**
 * Pure function. Removes the DC offset (mean) of each channel.
 *
 * @param {Float32Array[]} channels C x (N,)
 * @returns {Float32Array[]} C x (N,)
 *
 * @example removeDc([new Float32Array([0.6, 0.4, 0.8])])  // [[0, -0.2, 0.2]]
 */
export function removeDc(channels) {
    return channels.map(ch => {
        let sum = 0;
        for (let i = 0; i < ch.length; i++) sum += ch[i];
        const dc = ch.length ? sum / ch.length : 0;
        return mapSamples(ch, v => v - dc);
    });
}

/**
 * Pure function. Finds clicks in one channel: runs of samples whose second difference |x[i] - (x[i-1] + x[i+1]) / 2|
 * exceeds `threshold` times its local average (over CLICK_LEVEL_WINDOW_MS), no wider than maxWidth samples.
 *
 * @param {Float32Array} x  (N,)
 * @param {number} sampleRate
 * @param {number} threshold  multiple of the local level
 * @param {number} maxWidth   samples; wider events are not clicks and are left alone
 * @returns {[number, number][]} inclusive [first, last] sample ranges, sorted
 *
 * @example findClicks(sineWithClickAt1000, 48000, 10, 48)  // [[999, 1001]]
 */
export function findClicks(x, sampleRate, threshold, maxWidth) {
    const n = x.length;
    const e = new Float32Array(n);
    for (let i = 1; i < n - 1; i++) e[i] = Math.abs(x[i] - 0.5 * (x[i - 1] + x[i + 1]));
    const prefix = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + e[i];
    const half = Math.max(1, Math.round(CLICK_LEVEL_WINDOW_MS * sampleRate / 2000));
    const clicks = [];
    let first = -1, last = -1;
    const close = () => { if (first >= 0 && last - first + 1 <= maxWidth) clicks.push([first, last]); first = -1; };
    for (let i = 1; i < n - 1; i++) {
        const lo = Math.max(0, i - half), hi = Math.min(n, i + half + 1);
        const local = (prefix[hi] - prefix[lo]) / (hi - lo);
        if (e[i] > CLICK_MIN_AMPLITUDE && e[i] > threshold * local) {
            if (first >= 0 && i - last > CLICK_MERGE_GAP) close();
            if (first < 0) first = i;
            last = i;
        }
    }
    close();
    return clicks;
}

/**
 * Pure function. Replaces x[first..last] by a cubic Hermite curve joining the samples on either side with matching
 * slopes. Returns a new array.
 *
 * @param {Float32Array} x  (N,)
 * @param {[number, number][]} ranges  inclusive, inside [1, N-2]
 * @returns {Float32Array} (N,)
 *
 * @example bridgeGaps(new Float32Array([0, 1, 9, 3, 4]), [[2, 2]])  // [0, 1, 2, 3, 4]
 */
export function bridgeGaps(x, ranges) {
    const out = Float32Array.from(x);
    for (const [a, b] of ranges) {
        const y0 = x[a - 1], y1 = x[b + 1];
        const m0 = a >= 2 ? x[a - 1] - x[a - 2] : 0, m1 = b + 2 < x.length ? x[b + 2] - x[b + 1] : 0;
        const span = b - a + 2;
        for (let i = a; i <= b; i++) {
            const t = (i - a + 1) / span, t2 = t * t, t3 = t2 * t;
            out[i] = (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * span * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * span * m1;
        }
    }
    return out;
}

/**
 * Pure function. Click removal: findClicks + bridgeGaps on each channel independently.
 *
 * @param {Float32Array[]} channels C x (N,)
 * @param {number} sampleRate
 * @param {{threshold: number, maxWidthMs: number}} p
 * @returns {Float32Array[]} C x (N,)
 *
 * @example removeClicks([crackly], 48000, {threshold: 10, maxWidthMs: 1})  // clicks interpolated over
 */
export function removeClicks(channels, sampleRate, p) {
    const maxWidth = Math.max(1, Math.round(p.maxWidthMs * sampleRate / 1000));
    return channels.map(ch => bridgeGaps(ch, findClicks(ch, sampleRate, p.threshold, maxWidth)));
}
