/**
 * Thin helpers over the fft.js package (radix-4 FFT): the Hann window and a real-input FFT object with reusable
 * scratch buffers, so STFT loops (noise reduction, spectrogram, spectrum plot) allocate nothing per frame.
 *
 * Spectra are interleaved complex arrays [re0, im0, re1, im1, ...]; only bins 0..n/2 are meaningful for real input.
 */
import FFT from 'fft.js';

/**
 * Pure function. Periodic Hann window of length n (w[0] = 0, peak 1 at n/2). Periodic (not symmetric) so that
 * windows spaced n/4 apart sum to a constant, which overlap-add reconstruction needs.
 *
 * @param {number} n
 * @returns {Float64Array} (n,)
 *
 * @example hannWindow(4)  // [0, 0.5, 1, 0.5]
 */
export function hannWindow(n) {
    const w = new Float64Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
    return w;
}

/**
 * Pure function. Makes a real FFT of size n (power of two, >= 4) with its own scratch buffers.
 * The returned methods overwrite and return those buffers, so use each result before the next call.
 *
 * - forward(channel, pos, end, window): spectrum (Float64Array, 2n interleaved) of channel[pos .. pos+n) times window,
 *   reading zeros outside [0, end). pos may be negative.
 * - inverse(spectrum): real signal (Float64Array, n) from bins 0..n/2 of an interleaved spectrum; the upper half is
 *   filled in by conjugate symmetry. inverse(forward(x)) == x.
 *
 * @param {number} n
 * @returns {{size: number, forward: Function, inverse: Function}}
 *
 * @example makeRealFft(4).forward(new Float32Array([1, 1, 1, 1]), 0, 4, [1, 1, 1, 1]).slice(0, 6)  // [4, 0, 0, 0, 0, 0]
 */
export function makeRealFft(n) {
    const fft = new FFT(n);
    const frame = new Float64Array(n);
    const spectrum = new Float64Array(2 * n);
    const full = new Float64Array(2 * n);
    const complexOut = new Float64Array(2 * n);
    const signal = new Float64Array(n);
    return {
        size: n,
        forward(channel, pos, end, window) {
            const lo = Math.max(0, -pos), hi = Math.min(n, end - pos);
            frame.fill(0);
            for (let i = lo; i < hi; i++) frame[i] = channel[pos + i] * window[i];
            fft.realTransform(spectrum, frame);
            return spectrum;
        },
        inverse(halfSpectrum) {
            full.set(halfSpectrum.subarray(0, n + 2));
            fft.completeSpectrum(full);
            fft.inverseTransform(complexOut, full);
            for (let i = 0; i < n; i++) signal[i] = complexOut[2 * i];
            return signal;
        },
    };
}
