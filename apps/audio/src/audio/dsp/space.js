/**
 * Space effects: Freeverb reverb and a feedback echo. Both keep the input length: the reverb/echo tail past the end of
 * the selection is cut off, like Audacity.
 *
 * Freeverb is Jezar at Dreampoint's public-domain Schroeder/Moorer reverb (2000): per output channel, 8 parallel
 * feedback comb filters with a one-pole low-pass in the loop (damping) feeding 4 series all-pass filters. The right
 * channel's delay lines are 23 samples longer than the left's, which decorrelates the two sides. The tunings below
 * are Freeverb's, in samples at 44.1 kHz, and are scaled to the actual sample rate.
 */
import { dbToGain } from './analysis.js';
import { mapSamples } from './samples.js';

const FREEVERB_RATE = 44100;
const COMB_TUNING = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const ALLPASS_TUNING = [556, 441, 341, 225];
const STEREO_SPREAD = 23;
/** Freeverb's constants: input attenuation (keeps 8 summed combs from clipping), wet scale, room/damp mapping. */
const FIXED_GAIN = 0.015, SCALE_WET = 3, SCALE_DAMP = 0.4, SCALE_ROOM = 0.28, OFFSET_ROOM = 0.7;
const ALLPASS_FEEDBACK = 0.5;

/**
 * Pure function. Wet reverb signal for one output side of Freeverb.
 *
 * @param {Float64Array} input   (N,) mono reverb input (already pre-delayed and scaled by FIXED_GAIN)
 * @param {number} sampleRate
 * @param {number} feedback      comb feedback 0.7..0.98 (room size)
 * @param {number} damp          0..0.4, low-pass amount inside the combs
 * @param {number} spread        extra delay in samples at 44.1 kHz (0 left, 23 right)
 * @returns {Float64Array} (N,)
 *
 * @example freeverbSide(impulse, 48000, 0.91, 0.2, 0)  // a decaying, increasingly dense tail
 */
function freeverbSide(input, sampleRate, feedback, damp, spread) {
    const n = input.length;
    const scale = sampleRate / FREEVERB_RATE;
    const out = new Float64Array(n);
    for (const tuning of COMB_TUNING) {
        const size = Math.max(1, Math.round((tuning + spread) * scale));
        const buf = new Float64Array(size);
        let idx = 0, store = 0;
        for (let i = 0; i < n; i++) {
            const y = buf[idx];
            store = y * (1 - damp) + store * damp;
            buf[idx] = input[i] + store * feedback;
            out[i] += y;
            if (++idx === size) idx = 0;
        }
    }
    for (const tuning of ALLPASS_TUNING) {
        const size = Math.max(1, Math.round((tuning + spread) * scale));
        const buf = new Float64Array(size);
        let idx = 0;
        for (let i = 0; i < n; i++) {
            const delayed = buf[idx];
            const x = out[i];
            buf[idx] = x + delayed * ALLPASS_FEEDBACK;
            out[i] = delayed - x;
            if (++idx === size) idx = 0;
        }
    }
    return out;
}

/**
 * Pure function. Freeverb reverb. Stereo in gives stereo out with width control; mono in gives mono out.
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {number} sampleRate
 * @param {{roomSize: number, damping: number, wetDb: number, dryDb: number, preDelayMs: number, width: number}} p
 *   roomSize, damping, width in % (0..100)
 * @returns {Float32Array[]} C x (N,)
 *
 * @example reverb([dryVoice], 48000, {roomSize: 75, damping: 50, wetDb: -6, dryDb: 0, preDelayMs: 10, width: 100})
 */
export function reverb(channels, sampleRate, p) {
    const n = channels[0].length;
    const preDelay = Math.round(p.preDelayMs * sampleRate / 1000);
    const input = new Float64Array(n);
    for (const ch of channels) for (let i = preDelay; i < n; i++) input[i] += ch[i - preDelay] * FIXED_GAIN;
    const feedback = (p.roomSize / 100) * SCALE_ROOM + OFFSET_ROOM;
    const damp = (p.damping / 100) * SCALE_DAMP;
    const wet = dbToGain(p.wetDb) * SCALE_WET, dry = dbToGain(p.dryDb);
    const width = p.width / 100;
    const left = freeverbSide(input, sampleRate, feedback, damp, 0);
    if (channels.length === 1) return [mapSamples(channels[0], (x, i) => x * dry + left[i] * wet)];
    const right = freeverbSide(input, sampleRate, feedback, damp, STEREO_SPREAD);
    const wet1 = wet * (width / 2 + 0.5), wet2 = wet * ((1 - width) / 2); // Freeverb's width mix
    return channels.map((ch, c) => {
        const own = c % 2 === 0 ? left : right, other = c % 2 === 0 ? right : left;
        return mapSamples(ch, (x, i) => x * dry + own[i] * wet1 + other[i] * wet2);
    });
}

/**
 * Pure function. Feedback echo: repeats every delay, each repeat `decay` times the previous one
 * (y[n] = x[n] + mix * e[n], e[n] = decay * (x[n - D] + e[n - D])). mix = 1 is Audacity's Echo.
 *
 * @param {Float32Array[]} channels  C x (N,)
 * @param {number} sampleRate
 * @param {{delayMs: number, decay: number, mix: number}} p  decay and mix in % (0..100)
 * @returns {Float32Array[]} C x (N,)
 *
 * @example echo([new Float32Array([1, 0, 0, 0, 0])], 1000, {delayMs: 2, decay: 50, mix: 100})  // [[1, 0, 0.5, 0, 0.25]]
 */
export function echo(channels, sampleRate, p) {
    const delay = Math.max(1, Math.round(p.delayMs * sampleRate / 1000));
    const decay = p.decay / 100, mix = p.mix / 100;
    return channels.map(ch => {
        const repeats = new Float64Array(ch.length);
        for (let i = delay; i < ch.length; i++) repeats[i] = decay * (ch[i - delay] + repeats[i - delay]);
        return mapSamples(ch, (x, i) => x + mix * repeats[i]);
    });
}
