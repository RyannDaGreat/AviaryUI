/**
 * Generators of Penguin Audio: GENERATORS, shaped like Effect (../types.js) except that
 * apply(lengthSamples, sampleRate, params) ignores any input and returns new mono Channels ([Float32Array]),
 * synchronously (awaiting it works too). Missing params take their defaults.
 *
 * Square, saw and triangle are band-limited with polyBLEP / polyBLAMP (Välimäki & Huovilainen 2007; Esqueda,
 * Välimäki & Bilbao 2016): each jump (or corner) of the naive waveform gets a 2-sample polynomial correction
 * around it, which removes most aliasing at a few operations per sample and still works while the frequency
 * sweeps (Chirp).
 */
import { dbToGain } from './analysis.js';

/** Fades on each DTMF tone burst, so bursts start and stop without clicks. */
const DTMF_EDGE_MS = 2;
const DTMF_ROWS = [697, 770, 852, 941];
const DTMF_COLUMNS = [1209, 1336, 1477, 1633];
const DTMF_KEYS = ['123A', '456B', '789C', '*0#D'];

/**
 * Pure function. polyBLEP residual of a unit upward step, at tau samples from the step (zero for |tau| >= 1).
 * Add height * blep(tau) to a naive waveform with a jump of `height`.
 *
 * @example blep(-0.5)  // 0.125
 * @example blep(0.5)   // -0.125
 * @example blep(2)     // 0
 */
export function blep(tau) {
    if (tau <= -1 || tau >= 1) return 0;
    return tau < 0 ? (1 + tau) ** 2 / 2 : -((1 - tau) ** 2) / 2;
}

/**
 * Pure function. polyBLAMP residual (the integral of blep) of a unit slope change per sample, at tau samples.
 *
 * @example blamp(0)    // 0.1667
 * @example blamp(0.5)  // 0.0208
 */
export function blamp(tau) {
    const a = 1 - Math.abs(tau);
    return a > 0 ? a ** 3 / 6 : 0;
}

/**
 * Pure function. Distance in samples from phase t to a waveform event at phase `at`, wrapped to the nearest cycle.
 *
 * @param {number} t  phase in [0, 1)  @param {number} at  @param {number} dt  phase step per sample
 * @example eventDistance(0.99, 0, 0.02)  // -0.5
 */
function eventDistance(t, at, dt) {
    let d = t - at;
    if (d > 0.5) d -= 1;
    else if (d <= -0.5) d += 1;
    return d / dt;
}

/**
 * Pure function. One sample of a band-limited oscillator.
 *
 * @param {'sine'|'square'|'saw'|'triangle'} wave
 * @param {number} t   phase in [0, 1)
 * @param {number} dt  phase increment per sample (frequency / sampleRate)
 * @returns {number} in about [-1, 1]
 *
 * @example oscillator('sine', 0.25, 0.01)    // 1
 * @example oscillator('square', 0.25, 0.01)  // 1
 * @example oscillator('saw', 0.5, 0.01)      // 0
 */
export function oscillator(wave, t, dt) {
    if (wave === 'sine') return Math.sin(2 * Math.PI * t);
    if (wave === 'saw') return 2 * t - 1 - 2 * blep(eventDistance(t, 0, dt));
    if (wave === 'square') return (t < 0.5 ? 1 : -1) + 2 * blep(eventDistance(t, 0, dt)) - 2 * blep(eventDistance(t, 0.5, dt));
    if (wave === 'triangle') {
        const naive = t < 0.5 ? 4 * t - 1 : 3 - 4 * t;
        return naive + 8 * dt * (blamp(eventDistance(t, 0, dt)) - blamp(eventDistance(t, 0.5, dt)));
    }
    throw new Error(`Unknown waveform "${wave}".`);
}

/**
 * Pure function. Oscillator over n samples whose frequency follows freqAt(x), x = i / n in [0, 1).
 *
 * @param {number} n @param {number} sampleRate @param {string} wave
 * @param {(x: number) => number} freqAt  Hz
 * @param {number} amplitude  linear
 * @returns {Float32Array} (n,)
 *
 * @example sweep(4, 4, 'sine', () => 1, 1)  // [0, 1, 0, -1]
 */
function sweep(n, sampleRate, wave, freqAt, amplitude) {
    const out = new Float32Array(n);
    let phase = 0;
    for (let i = 0; i < n; i++) {
        const dt = freqAt(i / n) / sampleRate;
        out[i] = amplitude * oscillator(wave, phase, dt);
        phase += dt;
        phase -= Math.floor(phase);
    }
    return out;
}

/**
 * Near-pure function (consumes Math.random). Coloured noise scaled so its peak is `amplitude`.
 * Pink uses Paul Kellet's "refined" filter bank (designed at 44.1 kHz; within ~0.5 dB of -3 dB/oct at 48 kHz);
 * brown is leaky-integrated white noise.
 *
 * @param {number} n @param {'white'|'pink'|'brown'} color @param {number} amplitude
 * @returns {Float32Array} (n,)
 *
 * @example noise(48000, 'pink', 0.5)  // 1 s of pink noise peaking at exactly 0.5
 */
export function noise(n, color, amplitude) {
    const out = new Float32Array(n);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, brown = 0;
    for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        if (color === 'white') out[i] = w;
        else if (color === 'pink') {
            b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
            b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
            out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
            b6 = w * 0.115926;
        } else if (color === 'brown') {
            brown = (brown + 0.02 * w) / 1.02; // leak keeps it from wandering off to a large DC offset
            out[i] = brown;
        } else throw new Error(`Unknown noise colour "${color}".`);
    }
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
    const gain = peak > 0 ? amplitude / peak : 0;
    for (let i = 0; i < n; i++) out[i] *= gain;
    return out;
}

/**
 * Pure function. DTMF (telephone keypad) tones: the length is split evenly between the keys; each slot is a two-tone
 * burst for `duty` % of it, then silence.
 *
 * @param {number} n @param {number} sampleRate @param {string} keys  any of 0-9 * # A-D
 * @param {number} duty  % @param {number} amplitude  peak, linear
 * @returns {Float32Array} (n,)
 *
 * @example dtmf(48000, 48000, '1', 50, 0.5)  // 0.5 s of 697 + 1209 Hz, then 0.5 s of silence
 */
export function dtmf(n, sampleRate, keys, duty, amplitude) {
    const out = new Float32Array(n);
    const slot = n / keys.length, edge = Math.max(1, Math.round(DTMF_EDGE_MS * sampleRate / 1000));
    [...keys].forEach((key, k) => {
        const row = DTMF_KEYS.findIndex(r => r.includes(key));
        if (row < 0) throw new Error(`"${key}" is not a DTMF key.`);
        const f1 = DTMF_ROWS[row], f2 = DTMF_COLUMNS[DTMF_KEYS[row].indexOf(key)];
        const start = Math.round(k * slot), len = Math.round(slot * duty / 100);
        for (let i = 0; i < len && start + i < n; i++) {
            const ramp = Math.min(1, i / edge, (len - 1 - i) / edge);
            const t = i / sampleRate;
            out[start + i] = amplitude * 0.5 * ramp * (Math.sin(2 * Math.PI * f1 * t) + Math.sin(2 * Math.PI * f2 * t));
        }
    });
    return out;
}

const num = (key, label, def, min, max, step, unit) => ({ key, label, type: 'number', default: def, min, max, step, unit });
const select = (key, label, def, options) => ({ key, label, type: 'select', default: def, options: options.map(([value, l]) => ({ value, label: l })) });
const waveParam = select('waveform', 'Waveform', 'sine', [['sine', 'Sine'], ['square', 'Square'], ['saw', 'Sawtooth'], ['triangle', 'Triangle']]);
const amplitudeParam = num('amplitudeDb', 'Amplitude', -6, -60, 0, 0.5, 'dB');

/**
 * Pure function. Builds a generator: fills defaults and wraps the mono result as Channels.
 *
 * @example makeGenerator({id: 's', name: 'S', icon: 'mdi:volume-off', group: 'Generate', params: [],
 *                         generate: n => new Float32Array(n)}).apply(3, 48000)  // [Float32Array [0, 0, 0]]
 */
function makeGenerator({ generate, ...def }) {
    const defaults = Object.fromEntries(def.params.map(p => [p.key, p.default]));
    return { ...def, apply: (length, sampleRate, params = {}) => [generate(length, sampleRate, { ...defaults, ...params })] };
}

export const GENERATORS = [
    makeGenerator({
        id: 'tone', name: 'Tone', icon: 'mdi:sine-wave', group: 'Generate',
        params: [waveParam, num('freq', 'Frequency', 440, 1, 20000, 1, 'Hz'), amplitudeParam],
        generate: (n, sr, p) => sweep(n, sr, p.waveform, () => p.freq, dbToGain(p.amplitudeDb)),
    }),
    makeGenerator({
        id: 'chirp', name: 'Chirp', icon: 'mdi:waves-arrow-up', group: 'Generate',
        params: [waveParam, num('startFreq', 'Start', 440, 1, 20000, 1, 'Hz'), num('endFreq', 'End', 1320, 1, 20000, 1, 'Hz'),
            select('scale', 'Sweep', 'log', [['log', 'Logarithmic'], ['linear', 'Linear']]), amplitudeParam],
        generate: (n, sr, p) => {
            if (p.scale === 'log' && !(p.startFreq > 0 && p.endFreq > 0)) throw new Error('A logarithmic chirp needs frequencies above 0 Hz.');
            const freqAt = p.scale === 'log' ? x => p.startFreq * Math.pow(p.endFreq / p.startFreq, x) : x => p.startFreq + (p.endFreq - p.startFreq) * x;
            return sweep(n, sr, p.waveform, freqAt, dbToGain(p.amplitudeDb));
        },
    }),
    makeGenerator({
        id: 'noise', name: 'Noise', icon: 'mdi:waveform', group: 'Generate',
        params: [select('color', 'Colour', 'white', [['white', 'White'], ['pink', 'Pink'], ['brown', 'Brown']]), amplitudeParam],
        generate: (n, sr, p) => noise(n, p.color, dbToGain(p.amplitudeDb)),
    }),
    makeGenerator({
        id: 'dtmf', name: 'DTMF tones', icon: 'mdi:dialpad', group: 'Generate',
        params: [select('keys', 'Keys', '0123456789', [['0123456789', '0123456789'], ['*#', '* #'], ['ABCD', 'A B C D'],
            ['5550123', '555 0123'], ['147*2580369#', 'All columns']]),
        num('duty', 'Tone/silence', 55, 1, 100, 1, '%'), amplitudeParam],
        generate: (n, sr, p) => dtmf(n, sr, p.keys, p.duty, dbToGain(p.amplitudeDb)),
    }),
    makeGenerator({
        id: 'silence', name: 'Silence', icon: 'mdi:volume-off', group: 'Generate', params: [],
        generate: n => new Float32Array(n),
    }),
];
