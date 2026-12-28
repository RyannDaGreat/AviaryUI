/**
 * Time and pitch: band-limited resampling, WSOLA time stretching, and pitch shifting built from the two.
 *
 * - resampleTo: windowed-sinc interpolation (Kaiser window, 16 zero crossings each side, table lookup). When the
 *   output is shorter (speeding up / pitching up) the cutoff drops with the ratio, so nothing aliases.
 * - stretch: WSOLA (Verhelst & Roelands 1993), the same family as SoundTouch, which Audacity uses for Change Tempo.
 *   The output is built from 50 ms input segments joined by 12 ms crossfades. Each new segment is taken from near
 *   its nominal input position (output position * tempo), shifted within +-12 ms to the spot that best matches the
 *   natural continuation of the previous segment (max normalised cross-correlation on the channel sum, coarse search
 *   on a 4x decimated signal, then refined at full rate). All channels use the same splice points, so stereo stays
 *   phase coherent.
 * - pitchShift: stretch by the pitch factor (duration changes), then resample back to the original length.
 *
 * Why not soundtouchjs (installed): it only handles interleaved stereo, its stretcher assumes 44.1 kHz unless poked
 * through internals, its rate transposer is linear interpolation with no anti-alias filter (pitching up aliases
 * audibly), and as a streaming pipe it never flushes its last ~100 ms, so exact output lengths need guesswork.
 */

/** Kernel half-width in zero crossings: ~ -80 dB stopband with the Kaiser window below, 32 taps at ratio 1. */
const SINC_ZERO_CROSSINGS = 16;
/** Kaiser beta for ~80 dB sidelobe rejection (Kaiser's formula: beta = 0.1102 (A - 8.7) for A = 80 dB). */
const KAISER_BETA = 0.1102 * (80 - 8.7);
/** Kernel table entries per zero crossing; linear interpolation between them is accurate to ~1e-6. */
const SINC_TABLE_RESOLUTION = 512;
/** Cutoff as a fraction of the lower Nyquist: leaves room for the filter's transition band so it does not alias. */
const RESAMPLE_CUTOFF = 0.95;

const SEQUENCE_MS = 50;
const OVERLAP_MS = 12;
/** Half-width of the splice search; covers a full period of anything above ~42 Hz. */
const SEEK_MS = 12;
/** Decimation of the coarse splice search. */
const COARSE = 4;

/**
 * Pure function. Zeroth-order modified Bessel function of the first kind (power series), for the Kaiser window.
 *
 * @param {number} x
 * @returns {number}
 *
 * @example besselI0(0)  // 1
 * @example besselI0(1)  // 1.2661
 */
function besselI0(x) {
    let sum = 1, term = 1;
    for (let k = 1; term > 1e-12 * sum; k++) {
        term *= (x / (2 * k)) ** 2;
        sum += term;
    }
    return sum;
}

/**
 * Pure function. Table of the Kaiser-windowed sinc kernel k(u) = sinc(u) * kaiser(u / ZC) for u in [0, ZC] in steps
 * of 1 / SINC_TABLE_RESOLUTION (plus one guard entry).
 *
 * @returns {Float64Array} (ZC * RES + 2,)
 *
 * @example makeSincTable()[0]  // 1; entries at multiples of RES are 0 (the sinc's zero crossings)
 */
function makeSincTable() {
    const size = SINC_ZERO_CROSSINGS * SINC_TABLE_RESOLUTION;
    const table = new Float64Array(size + 2);
    const norm = besselI0(KAISER_BETA);
    for (let i = 0; i <= size; i++) {
        const u = i / SINC_TABLE_RESOLUTION;
        const sinc = u === 0 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u);
        const r = u / SINC_ZERO_CROSSINGS;
        table[i] = sinc * besselI0(KAISER_BETA * Math.sqrt(Math.max(0, 1 - r * r))) / norm;
    }
    return table;
}

let sincTable = null; // built on first use; a constant once built

/**
 * Near-pure function (builds a constant lookup table on first call). Band-limited resampling of one channel to
 * exactly outLength samples; the first and last samples of input and output line up. Edges hold the end values.
 *
 * @param {Float32Array} x       (N,)
 * @param {number} outLength     M
 * @returns {Float32Array} (M,)
 *
 * @example resampleTo(sine440, 2 * sine440.length)  // same duration at twice the rate: reads as 220 Hz at the old rate
 */
export function resampleTo(x, outLength) {
    return resampleChannels([x], outLength)[0];
}

/**
 * Near-pure function (builds a constant lookup table on first call). resampleTo for several equal-length channels at
 * once; the kernel weights are computed once per output sample and shared by all channels.
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {number} outLength  M
 * @returns {Float32Array[]} C x (M,)
 *
 * @example resampleChannels([left, right], left.length / 2)  // both channels, half the samples, band-limited
 */
export function resampleChannels(channels, outLength) {
    const n = channels[0].length, count = channels.length;
    const outs = channels.map(() => new Float32Array(outLength));
    if (n === 0 || outLength === 0) return outs;
    sincTable ??= makeSincTable();
    const step = n / outLength;
    const cutoff = RESAMPLE_CUTOFF * Math.min(1, 1 / step);
    const reach = SINC_ZERO_CROSSINGS / cutoff;
    const tableScale = cutoff * SINC_TABLE_RESOLUTION;
    const last = n - 1;
    const maxTaps = 2 * Math.ceil(reach) + 2;
    const weights = new Float64Array(maxTaps), index = new Int32Array(maxTaps);
    for (let m = 0; m < outLength; m++) {
        const t = (m + 0.5) * step - 0.5; // sample centres line up
        const lo = Math.ceil(t - reach), hi = Math.floor(t + reach);
        const taps = hi - lo + 1;
        for (let tap = 0; tap < taps; tap++) {
            const i = lo + tap;
            const pos = Math.abs(t - i) * tableScale;
            const j = pos | 0;
            weights[tap] = (sincTable[j] + (sincTable[j + 1] - sincTable[j]) * (pos - j)) * cutoff;
            index[tap] = i < 0 ? 0 : i > last ? last : i;
        }
        for (let c = 0; c < count; c++) {
            const x = channels[c];
            let sum = 0;
            for (let tap = 0; tap < taps; tap++) sum += x[index[tap]] * weights[tap];
            outs[c][m] = sum;
        }
    }
    return outs;
}

/**
 * Pure function. Block-average decimation by `factor` (a cheap low-pass + downsample for the coarse search).
 *
 * @param {Float32Array} x (N,)
 * @param {number} factor
 * @returns {Float32Array} (floor(N / factor),)
 *
 * @example decimate(new Float32Array([1, 3, 5, 7]), 2)  // [2, 6]
 */
function decimate(x, factor) {
    const out = new Float32Array(Math.floor(x.length / factor));
    for (let i = 0; i < out.length; i++) {
        let s = 0;
        for (let j = 0; j < factor; j++) s += x[i * factor + j];
        out[i] = s / factor;
    }
    return out;
}

/**
 * Pure function. Normalised cross-correlation of x[s .. s+len) (stride 1) against template[t0 .. t0+len).
 * Normalised by the candidate's energy only (the template's is the same for every candidate).
 *
 * @example correlation(new Float32Array([0, 1, 2]), 1, new Float32Array([1, 2]), 0, 2)  // 2.236 (5 / sqrt(5))
 */
function correlation(x, s, template, t0, len) {
    let dot = 0, energy = 0;
    for (let i = 0; i < len; i++) {
        const v = x[s + i];
        dot += v * template[t0 + i];
        energy += v * v;
    }
    return energy > 0 ? dot / Math.sqrt(energy) : 0;
}

/**
 * Pure function. Start position in [lo, hi] (inclusive) whose segment best matches the template; prefers `nominal`
 * (searched first, replaced only by a strictly better match) so silence splices exactly where expected.
 *
 * @param {Float32Array} mono  (N,) channel sum, zero padded
 * @param {Float32Array} monoCoarse  decimate(mono, COARSE)
 * @param {number} templateStart  where the natural continuation starts in mono
 * @param {number} nominal @param {number} lo @param {number} hi  candidate starts
 * @param {number} overlap  correlation length (samples)
 * @returns {number}
 *
 * @example bestSplice(mono, coarse, 4800, 4800, 4224, 5376, 576)  // 4800 for a steady signal at tempo 1
 */
function bestSplice(mono, monoCoarse, templateStart, nominal, lo, hi, overlap) {
    const coarseLen = Math.floor(overlap / COARSE), coarseT = Math.floor(templateStart / COARSE);
    let best = nominal, bestScore = correlation(mono, nominal, mono, templateStart, overlap);
    let coarseBest = Math.round(nominal / COARSE), coarseScore = -Infinity;
    for (let c = Math.ceil(lo / COARSE); c * COARSE <= hi; c++) {
        const score = correlation(monoCoarse, c, monoCoarse, coarseT, coarseLen);
        if (score > coarseScore) { coarseScore = score; coarseBest = c; }
    }
    const from = Math.max(lo, coarseBest * COARSE - COARSE), to = Math.min(hi, coarseBest * COARSE + COARSE);
    for (let s = from; s <= to; s++) {
        const score = correlation(mono, s, mono, templateStart, overlap);
        if (score > bestScore) { bestScore = score; best = s; }
    }
    return best;
}

/**
 * Pure function. WSOLA time stretch: changes duration by 1 / tempo without changing pitch (see module docstring).
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {number} sampleRate
 * @param {number} tempo  > 0; 2 = twice as fast (half as long), 0.5 = twice as long
 * @returns {Float32Array[]} C x (round(N / tempo),)
 *
 * @example stretch([sine440_1s], 48000, 0.5)  // [2 s of 440 Hz sine]
 */
export function stretch(channels, sampleRate, tempo) {
    if (!(tempo > 0)) throw new Error(`Tempo factor must be > 0, got ${tempo}.`);
    const n = channels[0].length, outLength = Math.round(n / tempo);
    const sequence = Math.max(4, Math.round(SEQUENCE_MS * sampleRate / 1000));
    const overlap = Math.max(2, Math.round(OVERLAP_MS * sampleRate / 1000));
    const seek = Math.round(SEEK_MS * sampleRate / 1000);
    const outStep = sequence - overlap;
    const padded = n + sequence + 2 * seek + COARSE;
    const inputs = channels.map(ch => { const p = new Float32Array(padded); p.set(ch); return p; });
    const mono = new Float32Array(padded);
    for (const p of inputs) for (let i = 0; i < n; i++) mono[i] += p[i];
    const monoCoarse = decimate(mono, COARSE);
    const outputs = channels.map(() => new Float32Array(outLength + sequence));
    const fadeIn = Float32Array.from({ length: overlap }, (_, j) => 0.5 - 0.5 * Math.cos(Math.PI * (j + 0.5) / overlap));

    let prevStart = 0;
    outputs.forEach((out, c) => out.set(inputs[c].subarray(0, sequence)));
    for (let outPos = outStep; outPos < outLength; outPos += outStep) {
        const nominal = Math.round(outPos * tempo);
        const lo = Math.max(0, nominal - seek), hi = Math.min(n + seek, nominal + seek);
        const start = bestSplice(mono, monoCoarse, prevStart + outStep, Math.min(Math.max(nominal, lo), hi), lo, hi, overlap);
        outputs.forEach((out, c) => {
            const input = inputs[c];
            for (let j = 0; j < overlap; j++) out[outPos + j] += (input[start + j] - out[outPos + j]) * fadeIn[j];
            out.set(input.subarray(start + overlap, start + sequence), outPos + overlap);
        });
        prevStart = start;
    }
    return outputs.map(out => out.slice(0, outLength));
}

/**
 * Pure function. Pitch shift keeping duration: stretch by 2^(semitones/12), then resample to the original length.
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {number} sampleRate
 * @param {number} semitones  +12 = one octave up
 * @returns {Float32Array[]} C x (N,)
 *
 * @example pitchShift([sine440], 48000, 12)  // 880 Hz sine, same length
 */
export function pitchShift(channels, sampleRate, semitones) {
    const factor = Math.pow(2, semitones / 12);
    const n = channels[0].length;
    return resampleChannels(stretch(channels, sampleRate, 1 / factor), n);
}

/**
 * Pure function. Speed change like a tape or turntable: resamples, so pitch and duration both change.
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {number} speed  > 0; 2 = twice as fast, an octave up, half as long
 * @returns {Float32Array[]} C x (round(N / speed),)
 *
 * @example changeSpeed([sine440_1s], 2)  // [0.5 s of 880 Hz]
 */
export function changeSpeed(channels, speed) {
    if (!(speed > 0)) throw new Error(`Speed factor must be > 0, got ${speed}.`);
    const outLength = Math.round(channels[0].length / speed);
    return resampleChannels(channels, outLength);
}
