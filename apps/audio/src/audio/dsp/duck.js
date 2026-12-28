/**
 * Auto duck (like Audacity's): turn the selection down wherever a control signal (e.g. a voice-over on other tracks)
 * is louder than a threshold.
 *
 * Method: RMS of the control (all channels) in 10 ms blocks; blocks above the threshold form loud regions; regions
 * separated by less than maxPause are joined (so speech does not pump between words). Each region gets a fade down
 * before it and a fade up after it; `innerFade` % of each fade lies inside the region and the rest outside, and
 * `padding` moves both fades further out. Ducks whose fades would overlap are joined. The result is a piecewise-linear
 * gain envelope with 4 points per duck, usable as a track volume envelope (non-destructive) or applied to samples.
 */
import { dbToGain } from './analysis.js';
import { mapSamples } from './samples.js';

/** Detector block: short enough to follow syllables, long enough to measure the RMS of low voices (100 Hz period). */
const DUCK_BLOCK_MS = 10;

/**
 * Pure function. Loud regions of a control signal: runs of RMS blocks above thresholdDb, as sample ranges.
 *
 * @param {Float32Array[]} control  C x (N,)
 * @param {number} sampleRate
 * @param {number} thresholdDb
 * @returns {[number, number][]} [start, end) sample ranges, sorted, non-overlapping
 *
 * @example loudRegions([silence1sThenTone1s], 48000, -30)  // [[48000, 96000]]
 */
export function loudRegions(control, sampleRate, thresholdDb) {
    const n = control[0].length;
    const block = Math.max(1, Math.round(DUCK_BLOCK_MS * sampleRate / 1000));
    const thresholdPower = dbToGain(thresholdDb) ** 2;
    const regions = [];
    for (let start = 0; start < n; start += block) {
        const end = Math.min(n, start + block);
        let sum = 0;
        for (const ch of control) for (let i = start; i < end; i++) sum += ch[i] * ch[i];
        if (sum / ((end - start) * control.length) <= thresholdPower) continue;
        const last = regions[regions.length - 1];
        if (last && last[1] === start) last[1] = end;
        else regions.push([start, end]);
    }
    return regions;
}

/**
 * Pure function. Value of a piecewise-linear envelope at t (constant beyond the first/last point; 1 when empty).
 *
 * @param {{t: number, v: number}[]} points  sorted by t
 * @param {number} t
 * @returns {number}
 *
 * @example envelopeAt([{t: 0, v: 1}, {t: 10, v: 0}], 5)  // 0.5
 * @example envelopeAt([{t: 0, v: 1}, {t: 10, v: 0}], 99) // 0
 */
export function envelopeAt(points, t) {
    if (points.length === 0) return 1;
    if (t <= points[0].t) return points[0].v;
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        if (t <= b.t) return b.t === a.t ? b.v : a.v + (b.v - a.v) * (t - a.t) / (b.t - a.t);
    }
    return points[points.length - 1].v;
}

/**
 * Pure function. Auto-duck gain envelope for the selection, relative to the control's first sample. Points are only
 * at fade corners, plus one at 0 and one at N with the value there; the UI should keep the track's existing envelope
 * outside [0, N] (these points say nothing about it).
 *
 * @param {Float32Array[]} control  C x (N,)
 * @param {number} sampleRate
 * @param {{amountDb: number, thresholdDb: number, fadeDownMs: number, fadeUpMs: number, innerFade: number,
 *          paddingMs: number, maxPauseMs: number}} p  amountDb <= 0; innerFade in % (0..100)
 * @returns {{t: number, v: number}[]} EnvelopePoint-shaped (t in samples, v linear gain), sorted by t
 *
 * @example autoDuckEnvelope([silence1sThenVoice2sThenSilence1s], 48000, {amountDb: -12, thresholdDb: -30,
 *          fadeDownMs: 500, fadeUpMs: 500, innerFade: 0, paddingMs: 0, maxPauseMs: 1000})
 *   // [{t: 0, v: 1}, {t: 24000, v: 1}, {t: 48000, v: 0.251}, {t: 144000, v: 0.251}, {t: 168000, v: 1}, {t: 192000, v: 1}]
 */
export function autoDuckEnvelope(control, sampleRate, p) {
    const n = control[0].length;
    const ms = v => Math.round(v * sampleRate / 1000);
    const down = ms(p.fadeDownMs), up = ms(p.fadeUpMs), pad = ms(p.paddingMs), maxPause = ms(p.maxPauseMs);
    const inner = p.innerFade / 100;
    const ducked = dbToGain(p.amountDb);
    const regions = [];
    for (const [a, b] of loudRegions(control, sampleRate, p.thresholdDb)) {
        const last = regions[regions.length - 1];
        if (last && a - last[1] < maxPause) last[1] = b;
        else regions.push([a, b]);
    }
    const ducks = []; // [fadeDownStart, fadeDownEnd, fadeUpStart, fadeUpEnd]
    for (const [a, b] of regions) {
        const d0 = a - pad - Math.round(down * (1 - inner)), u0 = b + pad - Math.round(up * inner);
        const duck = [d0, d0 + down, Math.max(u0, d0 + down), Math.max(u0, d0 + down) + up];
        const last = ducks[ducks.length - 1];
        if (last && duck[0] <= last[3]) { last[2] = Math.max(last[2], duck[2]); last[3] = last[2] + up; }
        else ducks.push(duck);
    }
    const corners = [];
    for (const [d0, d1, u0, u1] of ducks) corners.push({ t: d0, v: 1 }, { t: d1, v: ducked }, { t: u0, v: ducked }, { t: u1, v: 1 });
    const inside = corners.filter(c => c.t > 0 && c.t < n);
    return [{ t: 0, v: envelopeAt(corners, 0) }, ...inside, { t: n, v: envelopeAt(corners, n) }];
}

/**
 * Pure function. Multiplies channels by a piecewise-linear envelope (t relative to sample 0).
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {{t: number, v: number}[]} points  sorted by t
 * @returns {Float32Array[]} C x (N,)
 *
 * @example applyEnvelope([new Float32Array([1, 1, 1])], [{t: 0, v: 0}, {t: 2, v: 1}])  // [[0, 0.5, 1]]
 */
export function applyEnvelope(channels, points) {
    const n = channels[0].length;
    const gains = new Float32Array(n);
    let seg = 0; // points[seg + 1] is the first point at or after i
    for (let i = 0; i < n; i++) {
        while (seg < points.length - 2 && points[seg + 1].t < i) seg++;
        const a = points[seg], b = points[Math.min(seg + 1, points.length - 1)];
        gains[i] = !a ? 1 : i <= a.t ? a.v : i >= b.t ? b.v : a.v + (b.v - a.v) * (i - a.t) / (b.t - a.t);
    }
    return channels.map(ch => mapSamples(ch, (x, i) => x * gains[i]));
}
