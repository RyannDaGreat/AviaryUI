/**
 * Biquad (second-order IIR) filters: coefficient designs from Robert Bristow-Johnson's "Audio EQ Cookbook"
 * (https://www.w3.org/TR/audio-eq-cookbook/), Butterworth cascades for steep low/high-pass, and a filter runner.
 *
 * Coefficients are {b0, b1, b2, a1, a2} normalised so a0 = 1:
 *     y[n] = b0 x[n] + b1 x[n-1] + b2 x[n-2] - a1 y[n-1] - a2 y[n-2]
 * A design returns null when its frequency is at or above Nyquist: the bilinear-transform formulas are undefined
 * there (sin(w0) <= 0), so the caller decides what "filter above Nyquist" means (usually: pass through).
 */

/**
 * Pure function. Shared cookbook terms for a filter at `freq` Hz with quality `q`, or null at/above Nyquist.
 *
 * @param {number} freq        Hz, > 0
 * @param {number} sampleRate  Hz
 * @param {number} q
 * @returns {{cos: number, alpha: number}|null}
 *
 * @example cookbookTerms(12000, 48000, Math.SQRT1_2)  // {cos: 0 (w0 = pi/2), alpha: 0.707}
 * @example cookbookTerms(30000,48000, 1)             // null
 */
function cookbookTerms(freq, sampleRate, q) {
    if (!(freq > 0) || freq >= sampleRate / 2) return null;
    const w0 = 2 * Math.PI * freq / sampleRate;
    return { cos: Math.cos(w0), alpha: Math.sin(w0) / (2 * q) };
}

/**
 * Pure function. Divides cookbook coefficients by a0.
 *
 * @example normalize(2, 4, 2, 2, 1, 0)  // {b0: 1, b1: 2, b2: 1, a1: 0.5, a2: 0}
 */
function normalize(b0, b1, b2, a0, a1, a2) {
    return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

/**
 * Pure function. Second-order low-pass (-3 dB at freq when q = 1/sqrt(2)).
 *
 * @param {number} freq @param {number} sampleRate @param {number} q
 * @returns {object|null} coefficients
 *
 * @example lowpass(12000, 48000, Math.SQRT1_2)  // {b0: 0.293, b1: 0.586, b2: 0.293, a1: 0, a2: 0.172}
 */
export function lowpass(freq, sampleRate, q) {
    const t = cookbookTerms(freq, sampleRate, q);
    if (!t) return null;
    return normalize((1 - t.cos) / 2, 1 - t.cos, (1 - t.cos) / 2, 1 + t.alpha, -2 * t.cos, 1 - t.alpha);
}

/**
 * Pure function. Second-order high-pass.
 *
 * @example highpass(12000, 48000, Math.SQRT1_2)  // {b0: 0.293, b1: -0.586, b2: 0.293, a1: 0, a2: 0.172}
 */
export function highpass(freq, sampleRate, q) {
    const t = cookbookTerms(freq, sampleRate, q);
    if (!t) return null;
    return normalize((1 + t.cos) / 2, -(1 + t.cos), (1 + t.cos) / 2, 1 + t.alpha, -2 * t.cos, 1 - t.alpha);
}

/**
 * Pure function. Notch (band-reject) with zero gain at freq; bandwidth freq / q.
 *
 * @example notch(12000, 48000, 1)  // {b0: 0.667, b1: 0, b2: 0.667, a1: 0, a2: 0.333}
 */
export function notch(freq, sampleRate, q) {
    const t = cookbookTerms(freq, sampleRate, q);
    if (!t) return null;
    return normalize(1, -2 * t.cos, 1, 1 + t.alpha, -2 * t.cos, 1 - t.alpha);
}

/**
 * Pure function. Peaking EQ: gainDb at freq, 0 dB far away; bandwidth freq / q.
 *
 * @example peaking(1000, 48000, 1.41, 6)  // {b0: 1.0136, ...}; |H(1 kHz)| = 2 (+6 dB)
 */
export function peaking(freq, sampleRate, q, gainDb) {
    const t = cookbookTerms(freq, sampleRate, q);
    if (!t) return null;
    const a = Math.pow(10, gainDb / 40);
    return normalize(1 + t.alpha * a, -2 * t.cos, 1 - t.alpha * a, 1 + t.alpha / a, -2 * t.cos, 1 - t.alpha / a);
}

/**
 * Pure function. Low shelf: gainDb below freq, 0 dB above (q = 1/sqrt(2) gives the steepest shelf without overshoot).
 *
 * @example lowShelf(250, 48000, Math.SQRT1_2, 6)  // |H(20 Hz)| ≈ 2, |H(5 kHz)| ≈ 1
 */
export function lowShelf(freq, sampleRate, q, gainDb) {
    const t = cookbookTerms(freq, sampleRate, q);
    if (!t) return null;
    const a = Math.pow(10, gainDb / 40), s = 2 * Math.sqrt(a) * t.alpha;
    return normalize(
        a * ((a + 1) - (a - 1) * t.cos + s), 2 * a * ((a - 1) - (a + 1) * t.cos), a * ((a + 1) - (a - 1) * t.cos - s),
        (a + 1) + (a - 1) * t.cos + s, -2 * ((a - 1) + (a + 1) * t.cos), (a + 1) + (a - 1) * t.cos - s);
}

/**
 * Pure function. High shelf: gainDb above freq, 0 dB below.
 *
 * @example highShelf(4000, 48000, Math.SQRT1_2, -6)  // |H(15 kHz)| ≈ 0.5, |H(100 Hz)| ≈ 1
 */
export function highShelf(freq, sampleRate, q, gainDb) {
    const t = cookbookTerms(freq, sampleRate, q);
    if (!t) return null;
    const a = Math.pow(10, gainDb / 40), s = 2 * Math.sqrt(a) * t.alpha;
    return normalize(
        a * ((a + 1) + (a - 1) * t.cos + s), -2 * a * ((a - 1) + (a + 1) * t.cos), a * ((a + 1) + (a - 1) * t.cos - s),
        (a + 1) - (a - 1) * t.cos + s, 2 * ((a - 1) - (a + 1) * t.cos), (a + 1) - (a - 1) * t.cos - s);
}

/**
 * Pure function. Q of each biquad section of an even-order Butterworth filter. The cascade is maximally flat with
 * -3 dB at the cutoff and rolls off 6 dB/octave per order (order 2 / 4 / 8 = 12 / 24 / 48 dB per octave).
 *
 * @param {number} order  even, >= 2
 * @returns {number[]}    order / 2 values
 *
 * @example butterworthQs(2)  // [0.7071]
 * @example butterworthQs(4)  // [0.5412, 1.3066]
 */
export function butterworthQs(order) {
    const qs = [];
    for (let k = 1; k <= order / 2; k++) qs.push(1 / (2 * Math.cos((2 * k - 1) * Math.PI / (2 * order))));
    return qs;
}

/**
 * Pure function. Runs one channel through a cascade of biquads (transposed direct form II, float64 state) and
 * returns a new array. Null entries in the cascade are skipped.
 *
 * @param {Float32Array} channel  (N,)
 * @param {(object|null)[]} cascade  coefficient objects
 * @returns {Float32Array} (N,)
 *
 * @example filterCascade(new Float32Array([1, 0, 0]), [{b0: 0.5, b1: 0.5, b2: 0, a1: 0, a2: 0}])  // [0.5, 0.5, 0]
 */
export function filterCascade(channel, cascade) {
    const out = Float32Array.from(channel);
    for (const c of cascade) {
        if (!c) continue;
        const { b0, b1, b2, a1, a2 } = c;
        let z1 = 0, z2 = 0;
        for (let i = 0; i < out.length; i++) {
            const x = out[i];
            const y = b0 * x + z1;
            z1 = b1 * x - a1 * y + z2;
            z2 = b2 * x - a2 * y;
            out[i] = y;
        }
    }
    return out;
}

/**
 * Pure function. Magnitude response of a cascade at freq Hz (for tests and for drawing EQ curves).
 *
 * @param {(object|null)[]} cascade
 * @param {number} freq @param {number} sampleRate
 * @returns {number} linear gain
 *
 * @example cascadeGainAt([lowpass(1000, 48000, Math.SQRT1_2)], 1000, 48000)  // 0.7071 (-3 dB)
 */
export function cascadeGainAt(cascade, freq, sampleRate) {
    const w = 2 * Math.PI * freq / sampleRate;
    const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
    let gain = 1;
    for (const c of cascade) {
        if (!c) continue;
        const nr = c.b0 + c.b1 * c1 + c.b2 * c2, ni = -(c.b1 * s1 + c.b2 * s2);
        const dr = 1 + c.a1 * c1 + c.a2 * c2, di = -(c.a1 * s1 + c.a2 * s2);
        gain *= Math.hypot(nr, ni) / Math.hypot(dr, di);
    }
    return gain;
}
