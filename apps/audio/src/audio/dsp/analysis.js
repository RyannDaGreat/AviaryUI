/**
 * Measurements of audio: level conversions, waveform overview peaks, RMS, stats for the "Analyze" panel and the
 * averaged spectrum for the "Plot spectrum" view.
 *
 * Every function here is pure and works on plain Float32Arrays (a channel) or Float32Array[] (Channels, see
 * ../types.js). dB values are relative to full scale (dBFS): a sample value of 1 is 0 dB. Silence is -Infinity dB.
 */
import { hannWindow, makeRealFft } from './fft.js';

/**
 * Pure function. Converts decibels to a linear gain factor.
 *
 * @param {number} db
 * @returns {number}
 *
 * @example dbToGain(0)   // 1
 * @example dbToGain(-6)  // 0.501
 * @example dbToGain(20)  // 10
 */
export function dbToGain(db) {
    return Math.pow(10, db / 20);
}

/**
 * Pure function. Converts a linear gain (or sample magnitude) to decibels. 0 gives -Infinity.
 *
 * @param {number} gain  >= 0
 * @returns {number}
 *
 * @example gainToDb(1)    // 0
 * @example gainToDb(0.5)  // -6.02
 * @example gainToDb(0)    // -Infinity
 */
export function gainToDb(gain) {
    return 20 * Math.log10(gain);
}

/**
 * Pure function. Min and max sample of each block of `blockSize` samples, for drawing a waveform overview.
 * A waveform view zoomed out to N samples per pixel draws one vertical line per block from min to max. Build a
 * mipmap by calling it with blockSize 256 once and merging pairs of blocks for coarser levels (min of mins, max of
 * maxes). The last block may be shorter than blockSize.
 *
 * @param {Float32Array} channel  (N,)
 * @param {number} blockSize      samples per block, >= 1
 * @returns {{min: Float32Array, max: Float32Array}}  each (ceil(N / blockSize),)
 *
 * @example peaks(new Float32Array([0, 1, -0.5, 0.25, -1]), 2)
 *   // {min: [0, -0.5, -1], max: [1, 0.25, -1]}
 */
export function peaks(channel, blockSize) {
    const blocks = Math.ceil(channel.length / blockSize);
    const min = new Float32Array(blocks);
    const max = new Float32Array(blocks);
    for (let b = 0; b < blocks; b++) {
        const end = Math.min(channel.length, (b + 1) * blockSize);
        let lo = Infinity, hi = -Infinity;
        for (let i = b * blockSize; i < end; i++) {
            const v = channel[i];
            if (v < lo) lo = v;
            if (v > hi) hi = v;
        }
        min[b] = lo;
        max[b] = hi;
    }
    return { min, max };
}

/**
 * Pure function. Root mean square of channel[start..end). 0 for an empty range.
 *
 * @param {Float32Array} channel
 * @param {number} [start]  default 0
 * @param {number} [end]    default channel.length (exclusive)
 * @returns {number} linear RMS
 *
 * @example rms(new Float32Array([1, -1, 1, -1]))  // 1
 * @example rms(new Float32Array([3, 4]), 0, 2)     // 3.536 (sqrt((9 + 16) / 2))
 */
export function rms(channel, start = 0, end = channel.length) {
    if (end <= start) return 0;
    let sum = 0;
    for (let i = start; i < end; i++) sum += channel[i] * channel[i];
    return Math.sqrt(sum / (end - start));
}

/**
 * Pure function. Largest absolute sample of channel[start..end), in dB. -Infinity for silence or an empty range.
 *
 * @param {Float32Array} channel
 * @param {number} [start]  default 0
 * @param {number} [end]    default channel.length (exclusive)
 * @returns {number} dBFS
 *
 * @example peakDb(new Float32Array([0.1, -0.5, 0.25]))  // -6.02
 * @example peakDb(new Float32Array(10))                // -Infinity
 */
export function peakDb(channel, start = 0, end = channel.length) {
    return gainToDb(peakAbs(channel, start, end));
}

/**
 * Pure function. Largest absolute sample of channel[start..end); 0 for an empty range.
 *
 * @param {Float32Array} channel
 * @param {number} [start]
 * @param {number} [end]
 * @returns {number}
 *
 * @example peakAbs(new Float32Array([0.1, -0.5, 0.25]))  // 0.5
 */
export function peakAbs(channel, start = 0, end = channel.length) {
    let peak = 0;
    for (let i = start; i < end; i++) {
        const a = Math.abs(channel[i]);
        if (a > peak) peak = a;
    }
    return peak;
}

/**
 * Pure function. Arithmetic mean of a channel (its DC offset); 0 when empty.
 *
 * @param {Float32Array} channel
 * @returns {number}
 *
 * @example mean(new Float32Array([0.5, 0.7]))  // 0.6
 */
export function mean(channel) {
    if (channel.length === 0) return 0;
    let sum = 0;
    for (let i = 0; i < channel.length; i++) sum += channel[i];
    return sum / channel.length;
}

/**
 * Pure function. Level statistics for the "Analyze" panel, overall and per channel.
 *
 * @param {Float32Array[]} channels  Channels, C x (N,)
 * @returns {{length: number, peakDb: number, rmsDb: number, dcOffset: number,
 *            perChannel: {peakDb: number, rmsDb: number, dcOffset: number}[]}}
 *   length in samples; dcOffset is the mean sample value (linear, -1..1); overall RMS is over all channels' samples.
 *
 * @example stats([new Float32Array([0.5, -0.5, 0.5, -0.5])])
 *   // {length: 4, peakDb: -6.02, rmsDb: -6.02, dcOffset: 0, perChannel: [{peakDb: -6.02, rmsDb: -6.02, dcOffset: 0}]}
 */
export function stats(channels) {
    const perChannel = channels.map(ch => ({ peakDb: peakDb(ch), rmsDb: gainToDb(rms(ch)), dcOffset: mean(ch) }));
    const length = channels.length ? channels[0].length : 0;
    const meanSquare = channels.reduce((sum, ch) => sum + rms(ch) ** 2, 0) / Math.max(1, channels.length);
    return {
        length,
        peakDb: Math.max(-Infinity, ...perChannel.map(p => p.peakDb)),
        rmsDb: gainToDb(Math.sqrt(meanSquare)),
        dcOffset: perChannel.reduce((sum, p) => sum + p.dcOffset, 0) / Math.max(1, channels.length),
        perChannel,
    };
}

/**
 * Pure function. Averaged magnitude spectrum (Welch's method: Hann windows, 50% overlap, power averaged over frames
 * and channels) of channels[*][start .. start+length), like Audacity's "Plot spectrum". Scaled so that a full-scale
 * sine reads 0 dB at its frequency. Uses whole frames only (up to hop - 1 trailing samples are not analysed); a range
 * shorter than fftSize is zero-padded into one frame.
 *
 * @param {Float32Array[]} channels  Channels, C x (N,)
 * @param {number} sampleRate        Hz
 * @param {number} [start]           first sample, default 0
 * @param {number} [length]          samples, default to the end
 * @param {number} [fftSize]         power of two, default 4096
 * @returns {{freqs: Float32Array, db: Float32Array}}  each (fftSize/2 + 1,); freqs in Hz, db in dBFS (-Infinity = none)
 *
 * @example spectrumOf([sine440at48k], 48000, 0, 48000, 4096)
 *   // {freqs: [0, 11.7, 23.4, ...], db: [... -0.0 near bin 37.5 (440 Hz) ...]} (Hann scalloping: up to -1.4 dB between bins)
 */
export function spectrumOf(channels, sampleRate, start = 0, length = undefined, fftSize = 4096) {
    const total = channels.length ? channels[0].length : 0;
    const end = Math.min(total, length === undefined ? total : start + length);
    const bins = fftSize / 2 + 1;
    const window = hannWindow(fftSize);
    const windowSum = window.reduce((s, w) => s + w, 0);
    const fft = makeRealFft(fftSize);
    const power = new Float64Array(bins);
    const hop = fftSize / 2;
    // Only whole frames: a frame running past the end would window a sudden cut and smear it over every bin.
    // A range shorter than one frame gets a single zero-padded frame.
    const lastStart = Math.max(start, end - fftSize);
    let frames = 0;
    for (const ch of channels) {
        for (let pos = start; pos <= lastStart; pos += hop) {
            const spectrum = fft.forward(ch, pos, end, window);
            for (let k = 0; k < bins; k++) power[k] += spectrum[2 * k] ** 2 + spectrum[2 * k + 1] ** 2;
            frames++;
        }
    }
    const freqs = new Float32Array(bins);
    const db = new Float32Array(bins);
    const amplitudeScale = 2 / windowSum; // a sine of amplitude A peaks at A * windowSum / 2
    for (let k = 0; k < bins; k++) {
        freqs[k] = k * sampleRate / fftSize;
        db[k] = gainToDb(Math.sqrt(power[k] / Math.max(1, frames)) * amplitudeScale);
    }
    return { freqs, db };
}
