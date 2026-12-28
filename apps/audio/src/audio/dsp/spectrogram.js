/**
 * Spectrogram image data: a short-time Fourier transform of one channel, resampled onto display rows on a linear,
 * logarithmic or mel frequency axis, quantised to 0..255 intensities. Colour it with colormaps.js paint().
 * Run it in spectrogram.worker.js to keep the UI responsive.
 */
import { hannWindow, makeRealFft } from './fft.js';

/**
 * Pure function. Hz to mel (O'Shaughnessy's formula, as used by HTK).
 *
 * @example hzToMel(1000)  // 1000.0
 * @example hzToMel(0)     // 0
 */
export function hzToMel(hz) {
    return 2595 * Math.log10(1 + hz / 700);
}

/**
 * Pure function. Mel to Hz (inverse of hzToMel).
 *
 * @example melToHz(1000)  // 1000.0
 */
export function melToHz(mel) {
    return 700 * (Math.pow(10, mel / 2595) - 1);
}

/**
 * Pure function. Frequency at position u in [0, 1] of a display axis from minFreq (u = 0) to maxFreq (u = 1).
 *
 * @param {'linear'|'log'|'mel'} scale
 * @param {number} u @param {number} minFreq @param {number} maxFreq
 * @returns {number} Hz
 *
 * @example axisFrequency('linear', 0.5, 0, 24000)  // 12000
 * @example axisFrequency('log', 0.5, 20, 20000)    // 632.5
 */
export function axisFrequency(scale, u, minFreq, maxFreq) {
    if (scale === 'linear') return minFreq + u * (maxFreq - minFreq);
    if (scale === 'log') return minFreq * Math.pow(maxFreq / minFreq, u);
    if (scale === 'mel') return melToHz(hzToMel(minFreq) + u * (hzToMel(maxFreq) - hzToMel(minFreq)));
    throw new Error(`Unknown frequency scale "${scale}".`);
}

/**
 * Pure function. For each display row (row 0 = top = maxFreq), which FFT bins feed it: a row whose frequency band
 * holds one or more bin centres takes the max power of bins lo..hi; a narrower row interpolates between bins lo and
 * lo + 1 at fraction frac (hi = -1).
 *
 * @param {number} rows @param {number} fftSize @param {number} sampleRate
 * @param {'linear'|'log'|'mel'} scale @param {number} minFreq @param {number} maxFreq
 * @returns {{lo: Int32Array, hi: Int32Array, frac: Float32Array}} each (rows,)
 *
 * @example rowBins(2, 8, 8, 'linear', 0, 4)  // {lo: [3, 1], hi: [4, 2], frac: [0, 0]}: top row = bins 3..4 (3-4 Hz)
 */
export function rowBins(rows, fftSize, sampleRate, scale, minFreq, maxFreq) {
    const lo = new Int32Array(rows), hi = new Int32Array(rows), frac = new Float32Array(rows);
    const binOf = f => f * fftSize / sampleRate;
    const lastBin = fftSize / 2;
    for (let r = 0; r < rows; r++) {
        const top = binOf(axisFrequency(scale, 1 - r / rows, minFreq, maxFreq));
        const bottom = binOf(axisFrequency(scale, 1 - (r + 1) / rows, minFreq, maxFreq));
        const first = Math.ceil(bottom), last = Math.min(lastBin, Math.floor(top));
        if (last >= first) { lo[r] = first; hi[r] = last; continue; }
        const centre = Math.min(lastBin, binOf(axisFrequency(scale, 1 - (r + 0.5) / rows, minFreq, maxFreq)));
        lo[r] = Math.min(lastBin - 1, Math.floor(centre));
        frac[r] = centre - lo[r];
        hi[r] = -1;
    }
    return { lo, hi, frac };
}

/**
 * Pure function. Spectrogram of one channel as 8-bit intensities.
 *
 * Column c is the Hann-windowed FFT centred on samples [c * hop, (c + 1) * hop) (zero-padded at the ends). Power is
 * scaled so a full-scale sine reads 0 dB; intensity = 255 * (dB - minDb) / rangeDb, clamped to 0..255.
 *
 * @param {Float32Array} channel  (N,)
 * @param {number} sampleRate
 * @param {{fftSize?: number, hop?: number, rows?: number, minFreq?: number, maxFreq?: number,
 *          scale?: 'linear'|'log'|'mel', minDb?: number, rangeDb?: number}} [options]
 *   defaults: fftSize 1024 (power of two), hop 256, rows 256, minFreq 0 (log: one bin, since log(0) is undefined),
 *   maxFreq Nyquist, scale 'linear', minDb -100, rangeDb 100
 * @returns {{columns: number, rows: number, hop: number, minFreq: number, maxFreq: number, data: Uint8ClampedArray}}
 *   data (rows * columns,): row-major, data[r * columns + c], row 0 = top = maxFreq (ready for ImageData via paint)
 *
 * @example spectrogram(chirp100to10kHz, 48000, {rows: 256})  // ridge runs from the bottom-left to the upper right
 */
export function spectrogram(channel, sampleRate, options = {}) {
    const { fftSize = 1024, hop = 256, rows = 256, scale = 'linear', minDb = -100, rangeDb = 100 } = options;
    const maxFreq = options.maxFreq ?? sampleRate / 2;
    const minFreq = scale === 'log' && !(options.minFreq > 0) ? sampleRate / fftSize : options.minFreq ?? 0;
    const n = channel.length, columns = Math.ceil(n / hop);
    const window = hannWindow(fftSize);
    const windowSum = window.reduce((s, w) => s + w, 0);
    const powerScale = (2 / windowSum) ** 2;
    const fft = makeRealFft(fftSize);
    const { lo, hi, frac } = rowBins(rows, fftSize, sampleRate, scale, minFreq, maxFreq);
    const power = new Float64Array(fftSize / 2 + 1);
    const data = new Uint8ClampedArray(rows * columns);
    const toLevel = 255 / rangeDb;
    for (let c = 0; c < columns; c++) {
        const s = fft.forward(channel, c * hop + (hop >> 1) - (fftSize >> 1), n, window);
        for (let k = 0; k < power.length; k++) power[k] = (s[2 * k] * s[2 * k] + s[2 * k + 1] * s[2 * k + 1]) * powerScale;
        for (let r = 0; r < rows; r++) {
            let p;
            if (hi[r] >= 0) {
                p = power[lo[r]];
                for (let k = lo[r] + 1; k <= hi[r]; k++) if (power[k] > p) p = power[k];
            } else p = power[lo[r]] + (power[lo[r] + 1] - power[lo[r]]) * frac[r];
            data[r * columns + c] = (10 * Math.log10(p) - minDb) * toLevel; // clamped; log10(0) = -Inf -> 0
        }
    }
    return { columns, rows, hop, minFreq, maxFreq, data };
}
