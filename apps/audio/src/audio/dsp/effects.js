/**
 * The effect catalogue of Penguin Audio: EFFECTS (Effect objects, see ../types.js) and effectById.
 *
 * Every apply(channels, sampleRate, params, context):
 * - returns NEW Float32Arrays and never writes into its input;
 * - fills missing params from the defaults, so apply(ch, sr, {}) works;
 * - returns copies for zero-length input; handles mono and stereo (any channel count);
 * - throws if its output would contain NaN or Infinity (a bug, never silently patched).
 * Output length equals input length except where `changesLength: true` (Change tempo, Change speed).
 * Param min/max/step are slider ranges for the panel; apply does not clamp, except where the maths requires it
 * (noted in place). Time params are in ms unless their unit says otherwise.
 */
import { dbToGain, peakAbs } from './analysis.js';
import { butterworthQs, filterCascade, highpass, highShelf, lowpass, lowShelf, notch, peaking } from './biquad.js';
import { compress, gate, limit } from './dynamics.js';
import { noiseProfileFrom, reduceNoise, removeClicks, removeDc } from './noise.js';
import { echo, reverb } from './space.js';
import { changeSpeed, pitchShift, stretch } from './timepitch.js';
import { applyEnvelope, autoDuckEnvelope } from './duck.js';
import { mapSamples } from './samples.js';

/** Graphic EQ centre frequencies (ISO octave bands) and the band Q for one-octave bandwidth. */
export const EQ_BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const EQ_Q = Math.SQRT2;
/** Exponential fades are linear in dB over this range, then offset so they still start/end at true silence. */
const EXPONENTIAL_FADE_RANGE_DB = 60;
/** Bass & treble shelves: q = 1/sqrt(2) is the steepest shelf without a bump. */
const SHELF_Q = Math.SQRT1_2;

/**
 * Pure function. Panel key of an EQ band.
 *
 * @example eqKey(31)     // 'eq31'
 * @example eqKey(16000)  // 'eq16k'
 */
export function eqKey(freq) {
    return freq >= 1000 ? `eq${freq / 1000}k` : `eq${freq}`;
}

/**
 * Pure function. Fade-in gain at position x in [0, 1] for a curve.
 *
 * @param {'linear'|'exponential'|'scurve'} curve
 * @param {number} x
 * @returns {number} 0 at x = 0, 1 at x = 1
 *
 * @example fadeGain('linear', 0.5)       // 0.5
 * @example fadeGain('scurve', 0.25)      // 0.146
 * @example fadeGain('exponential', 0.5)  // 0.031 (-30 dB, halfway through the 60 dB range)
 */
export function fadeGain(curve, x) {
    if (curve === 'linear') return x;
    if (curve === 'scurve') return 0.5 - 0.5 * Math.cos(Math.PI * x);
    if (curve === 'exponential') {
        const floor = dbToGain(-EXPONENTIAL_FADE_RANGE_DB);
        return (dbToGain(-EXPONENTIAL_FADE_RANGE_DB * (1 - x)) - floor) / (1 - floor);
    }
    throw new Error(`Unknown fade curve "${curve}".`);
}

/**
 * Pure function. Fades every channel over its whole length.
 *
 * @param {Float32Array[]} channels C x (N,)
 * @param {'linear'|'exponential'|'scurve'} curve
 * @param {boolean} fadeIn  true: first sample silent; false: last sample silent
 * @returns {Float32Array[]} C x (N,)
 *
 * @example fade([new Float32Array([1, 1, 1, 1])], 'linear', true)   // [[0, 0.25, 0.5, 0.75]]
 * @example fade([new Float32Array([1, 1, 1, 1])], 'linear', false)  // [[0.75, 0.5, 0.25, 0]]
 */
export function fade(channels, curve, fadeIn) {
    const n = channels[0].length;
    const gains = mapSamples(channels[0], (_, i) => fadeGain(curve, fadeIn ? i / n : 1 - (i + 1) / n));
    return channels.map(ch => mapSamples(ch, (v, i) => v * gains[i]));
}

/**
 * Pure function. Scales channels by one linear gain.
 *
 * @example scale([new Float32Array([0.5, -1])], 2)  // [[1, -2]]
 */
export function scale(channels, gain) {
    return channels.map(ch => mapSamples(ch, v => v * gain));
}

/**
 * Pure function. Peak normalisation: scales so the peak (of all channels together, or of each channel on its own)
 * hits targetDb, optionally removing DC first. Silent channels are returned unchanged.
 *
 * @param {Float32Array[]} channels C x (N,)
 * @param {{targetDb: number, removeDc: boolean, independent: boolean}} p
 * @returns {Float32Array[]} C x (N,)
 *
 * @example normalize([new Float32Array([0.25, -0.5])], {targetDb: 0, removeDc: false, independent: false})  // [[0.5, -1]]
 */
export function normalize(channels, p) {
    const source = p.removeDc ? removeDc(channels) : channels;
    const target = dbToGain(p.targetDb);
    const gainFor = peak => (peak > 0 ? target / peak : 1);
    if (p.independent) return source.map(ch => scale([ch], gainFor(peakAbs(ch)))[0]);
    return scale(source, gainFor(Math.max(...source.map(ch => peakAbs(ch)))));
}

/**
 * Pure function. Biquad cascade for the high/low-pass effects: Butterworth of the chosen slope.
 *
 * @param {'lowpass'|'highpass'} kind @param {number} freq @param {number} sampleRate
 * @param {string} rolloff  '12' | '24' | '48' dB per octave
 * @returns {(object|null)[]}  null entries when freq >= Nyquist
 *
 * @example passCascade('lowpass', 1000, 48000, '24').length  // 2 (4th order)
 */
export function passCascade(kind, freq, sampleRate, rolloff) {
    const design = kind === 'lowpass' ? lowpass : highpass;
    return butterworthQs(Number(rolloff) / 6).map(q => design(freq, sampleRate, q));
}

/**
 * Pure function. The filter cascade of an EQ-type effect for its parameters, shared by the effect and the panel's response graph.
 *
 * @param {'equalizer'|'highpass'|'lowpass'|'notch'|'basstreble'} id
 * @param {object} p - the effect's params
 * @param {number} sampleRate
 * @returns {(object|null)[]}
 * @example eqCascade('highpass', {freq: 100, rolloff: '24'}, 48000).length // 2
 */
export function eqCascade(id, p, sampleRate) {
    if (id === 'equalizer') return EQ_BANDS.filter(f => p[eqKey(f)] !== 0).map(f => peaking(f, sampleRate, EQ_Q, p[eqKey(f)]));
    if (id === 'notch') return Array.from({ length: Math.max(1, Math.round(p.harmonics)) }, (_, k) => notch(p.freq * (k + 1), sampleRate, p.q));
    if (id === 'basstreble') return [lowShelf(p.bassFreq, sampleRate, SHELF_Q, p.bassDb), highShelf(p.trebleFreq, sampleRate, SHELF_Q, p.trebleDb)];
    return passCascade(id, p.freq, sampleRate, p.rolloff);
}

/**
 * Pure function. Throws if any sample is NaN or +-Infinity (effects must never output them).
 *
 * @example assertFinite([new Float32Array([0, 1])], 'Amplify')  // undefined (no throw)
 */
function assertFinite(channels, name) {
    for (const ch of channels) {
        for (let i = 0; i < ch.length; i++) {
            if (!Number.isFinite(ch[i])) throw new Error(`${name} produced a non-finite sample (${ch[i]}) at ${i}: this is a bug.`);
        }
    }
}

/**
 * Pure function. Builds an Effect from a definition whose `process(channels, sampleRate, params, context)` does the
 * work; adds defaults, the zero-length shortcut, an optional `validate(context, channels)` that runs first, and the
 * finiteness check.
 *
 * @param {object} def  Effect fields + process (+ validate, changesLength)
 * @returns {object} Effect
 *
 * @example makeEffect({id: 'x', name: 'X', icon: 'mdi:cancel', group: 'Volume', params: [], process: ch => ch}).id  // 'x'
 */
function makeEffect({ process, validate, ...def }) {
    const defaults = Object.fromEntries(def.params.map(p => [p.key, p.default]));
    return {
        changesLength: false,
        ...def,
        async apply(channels, sampleRate, params = {}, context = {}) {
            validate?.(context, channels);
            if (channels.length === 0 || channels[0].length === 0) return channels.map(ch => ch.slice());
            const out = process(channels, sampleRate, { ...defaults, ...params }, context);
            assertFinite(out, def.name);
            return out;
        },
    };
}

const num = (key, label, def, min, max, step, unit) => ({ key, label, type: 'number', default: def, min, max, step, unit });
const bool = (key, label, def) => ({ key, label, type: 'bool', default: def });
const select = (key, label, def, options) => ({ key, label, type: 'select', default: def, options: options.map(([value, l]) => ({ value, label: l })) });
const curveParam = select('curve', 'Curve', 'linear', [['linear', 'Linear'], ['exponential', 'Exponential'], ['scurve', 'S-curve']]);
const rolloffParam = select('rolloff', 'Rolloff', '24', [['12', '12 dB/oct'], ['24', '24 dB/oct'], ['48', '48 dB/oct']]);

export const EFFECTS = [
    // Volume
    makeEffect({
        id: 'amplify', name: 'Amplify', icon: 'mdi:volume-plus', group: 'Volume',
        params: [num('gainDb', 'Gain', 0, -50, 50, 0.1, 'dB')],
        process: (ch, sr, p) => scale(ch, dbToGain(p.gainDb)),
    }),
    makeEffect({
        id: 'normalize', name: 'Normalize', icon: 'mdi:arrow-expand-vertical', group: 'Volume',
        params: [num('targetDb', 'Peak', -1, -60, 0, 0.1, 'dB'), bool('removeDc', 'Remove DC', true),
            bool('independent', 'Channels independently', false)],
        process: (ch, sr, p) => normalize(ch, p),
    }),
    makeEffect({
        id: 'reverse', name: 'Reverse', icon: 'mdi:swap-horizontal', group: 'Volume', params: [],
        process: ch => ch.map(c => c.slice().reverse()),
    }),
    makeEffect({
        id: 'invert', name: 'Invert', icon: 'mdi:flip-vertical', group: 'Volume', params: [],
        process: ch => scale(ch, -1),
    }),
    makeEffect({
        id: 'autoduck', name: 'Auto duck', icon: 'mdi:duck', group: 'Volume',
        params: [num('amountDb', 'Duck amount', -12, -60, 0, 0.5, 'dB'), num('thresholdDb', 'Threshold', -30, -80, 0, 1, 'dB'),
            num('fadeDownMs', 'Fade down', 500, 0, 5000, 10, 'ms'), num('fadeUpMs', 'Fade up', 500, 0, 5000, 10, 'ms'),
            num('innerFade', 'Fade inside voice', 0, 0, 100, 1, '%'), num('paddingMs', 'Outer padding', 0, 0, 5000, 10, 'ms'),
            num('maxPauseMs', 'Max pause', 1000, 0, 10000, 50, 'ms')],
        validate(context, channels) {
            if (!context.control) throw new Error('Auto duck needs another, unselected track to listen to (the voice-over): none is playing over this range.');
            if (channels.length && context.control[0].length !== channels[0].length) {
                throw new Error(`Auto duck: control is ${context.control[0].length} samples but the selection is ${channels[0].length}.`);
            }
        },
        process: (ch, sr, p, context) => applyEnvelope(ch, autoDuckEnvelope(context.control, sr, p)),
    }),
    // Fades
    makeEffect({
        id: 'fadein', name: 'Fade in', icon: 'mdi:trending-up', group: 'Fades', params: [curveParam],
        process: (ch, sr, p) => fade(ch, p.curve, true),
    }),
    makeEffect({
        id: 'fadeout', name: 'Fade out', icon: 'mdi:trending-down', group: 'Fades', params: [curveParam],
        process: (ch, sr, p) => fade(ch, p.curve, false),
    }),
    // EQ & filters
    makeEffect({
        id: 'equalizer', name: 'Equalizer', icon: 'mdi:equalizer', group: 'EQ & filters',
        params: EQ_BANDS.map(f => num(eqKey(f), f >= 1000 ? `${f / 1000}k` : `${f}`, 0, -24, 24, 0.5, 'dB')),
        process: (ch, sr, p) => {
            const cascade = eqCascade('equalizer', p, sr);
            return ch.map(c => filterCascade(c, cascade));
        },
    }),
    makeEffect({
        id: 'highpass', name: 'High-pass', icon: 'mdi:filter-outline', group: 'EQ & filters',
        params: [num('freq', 'Cutoff', 100, 10, 20000, 1, 'Hz'), rolloffParam],
        process: (ch, sr, p) => {
            // At or above Nyquist every representable frequency is below the cutoff: all of it is removed.
            if (p.freq >= sr / 2) return ch.map(c => new Float32Array(c.length));
            const cascade = passCascade('highpass', p.freq, sr, p.rolloff);
            return ch.map(c => filterCascade(c, cascade));
        },
    }),
    makeEffect({
        id: 'lowpass', name: 'Low-pass', icon: 'mdi:filter', group: 'EQ & filters',
        params: [num('freq', 'Cutoff', 5000, 10, 20000, 1, 'Hz'), rolloffParam],
        process: (ch, sr, p) => {
            const cascade = passCascade('lowpass', p.freq, sr, p.rolloff); // nulls (pass through) at/above Nyquist
            return ch.map(c => filterCascade(c, cascade));
        },
    }),
    makeEffect({
        id: 'notch', name: 'Notch (hum)', icon: 'mdi:filter-remove', group: 'EQ & filters',
        params: [num('freq', 'Frequency', 60, 10, 20000, 0.1, 'Hz'), num('q', 'Q', 10, 0.1, 100, 0.1),
            num('harmonics', 'Harmonics', 1, 1, 20, 1)],
        process: (ch, sr, p) => {
            const cascade = eqCascade('notch', p, sr);
            return ch.map(c => filterCascade(c, cascade));
        },
    }),
    makeEffect({
        id: 'basstreble', name: 'Bass & treble', icon: 'mdi:tune-vertical', group: 'EQ & filters',
        params: [num('bassDb', 'Bass', 0, -30, 30, 0.5, 'dB'), num('trebleDb', 'Treble', 0, -30, 30, 0.5, 'dB'),
            num('bassFreq', 'Bass corner', 250, 20, 2000, 1, 'Hz'), num('trebleFreq', 'Treble corner', 4000, 500, 20000, 10, 'Hz')],
        process: (ch, sr, p) => {
            const cascade = eqCascade('basstreble', p, sr);
            return ch.map(c => filterCascade(c, cascade));
        },
    }),
    // Dynamics
    makeEffect({
        id: 'compressor', name: 'Compressor', icon: 'mdi:arrow-collapse-vertical', group: 'Dynamics',
        params: [num('thresholdDb', 'Threshold', -20, -60, 0, 0.5, 'dB'), num('ratio', 'Ratio', 4, 1, 20, 0.1, 'x'),
            num('attackMs', 'Attack', 10, 0, 500, 0.1, 'ms'), num('releaseMs', 'Release', 100, 1, 5000, 1, 'ms'),
            num('kneeDb', 'Knee', 6, 0, 24, 0.5, 'dB'), num('makeupDb', 'Makeup', 0, -24, 24, 0.5, 'dB'),
            bool('autoMakeup', 'Auto makeup', false)],
        process: (ch, sr, p) => compress(ch, sr, p),
    }),
    makeEffect({
        id: 'limiter', name: 'Limiter', icon: 'mdi:format-vertical-align-top', group: 'Dynamics',
        params: [num('inputGainDb', 'Input gain', 0, -12, 24, 0.1, 'dB'), num('ceilingDb', 'Ceiling', -1, -24, 0, 0.1, 'dB'),
            num('releaseMs', 'Release', 50, 1, 2000, 1, 'ms'), num('lookaheadMs', 'Look-ahead', 5, 0, 50, 0.1, 'ms')],
        process: (ch, sr, p) => limit(p.inputGainDb === 0 ? ch : scale(ch, dbToGain(p.inputGainDb)), sr, p),
    }),
    makeEffect({
        id: 'gate', name: 'Noise gate', icon: 'mdi:door-closed', group: 'Dynamics',
        params: [num('thresholdDb', 'Threshold', -40, -96, 0, 0.5, 'dB'), num('attackMs', 'Attack', 10, 0, 500, 1, 'ms'),
            num('holdMs', 'Hold', 50, 0, 2000, 1, 'ms'), num('releaseMs', 'Release', 100, 0, 5000, 1, 'ms'),
            num('reductionDb', 'Reduction', -24, -100, 0, 1, 'dB')],
        process: (ch, sr, p) => gate(ch, sr, p),
    }),
    // Restoration
    makeEffect({
        id: 'noisereduction', name: 'Noise reduction', icon: 'mdi:broom', group: 'Restoration',
        params: [num('reductionDb', 'Reduction', 12, 0, 60, 0.5, 'dB'), num('sensitivity', 'Sensitivity', 2, 0, 8, 0.1),
            num('smoothingBands', 'Frequency smoothing', 3, 0, 12, 1), num('attackMs', 'Attack', 20, 0, 500, 1, 'ms'),
            num('decayMs', 'Decay', 100, 0, 2000, 1, 'ms')],
        validate(context) {
            if (!context.noiseProfile) throw new Error('Pick a noise profile first: select noise only and press Get profile.');
        },
        process: (ch, sr, p, context) => reduceNoise(ch, sr, noiseProfileFrom(context.noiseProfile, sr), p),
    }),
    makeEffect({
        id: 'clickremoval', name: 'Click removal', icon: 'mdi:auto-fix', group: 'Restoration',
        params: [num('threshold', 'Threshold', 10, 2, 50, 0.5, 'x'), num('maxWidthMs', 'Max click width', 1, 0.05, 10, 0.05, 'ms')],
        process: (ch, sr, p) => removeClicks(ch, sr, p),
    }),
    makeEffect({
        id: 'dcoffset', name: 'DC offset removal', icon: 'mdi:current-dc', group: 'Restoration', params: [],
        process: ch => removeDc(ch),
    }),
    // Space
    makeEffect({
        id: 'reverb', name: 'Reverb', icon: 'mdi:surround-sound', group: 'Space',
        params: [num('roomSize', 'Room size', 75, 0, 100, 1, '%'), num('damping', 'Damping', 50, 0, 100, 1, '%'),
            num('wetDb', 'Wet', -6, -60, 6, 0.5, 'dB'), num('dryDb', 'Dry', 0, -60, 6, 0.5, 'dB'),
            num('preDelayMs', 'Pre-delay', 10, 0, 200, 1, 'ms'), num('width', 'Stereo width', 100, 0, 100, 1, '%')],
        process: (ch, sr, p) => reverb(ch, sr, p),
    }),
    makeEffect({
        id: 'echo', name: 'Echo', icon: 'mdi:repeat', group: 'Space',
        // decay max 100%: above it every repeat is louder than the last and the output grows without bound.
        params: [num('delayMs', 'Delay', 500, 1, 5000, 1, 'ms'), num('decay', 'Decay', 50, 0, 100, 1, '%'),
            num('mix', 'Mix', 100, 0, 100, 1, '%')],
        process: (ch, sr, p) => echo(ch, sr, p),
    }),
    // Time & pitch
    makeEffect({
        id: 'pitch', name: 'Pitch shift', icon: 'mdi:music-clef-treble', group: 'Time & pitch',
        params: [num('semitones', 'Shift', 0, -24, 24, 0.1, 'st')],
        process: (ch, sr, p) => (p.semitones === 0 ? ch.map(c => c.slice()) : pitchShift(ch, sr, p.semitones)),
    }),
    makeEffect({
        id: 'tempo', name: 'Change tempo', icon: 'mdi:metronome', group: 'Time & pitch', changesLength: true,
        // -100% would be zero tempo (infinite length); the maths needs percent > -100.
        params: [num('percent', 'Tempo change', 0, -90, 400, 0.1, '%')],
        process: (ch, sr, p) => (p.percent === 0 ? ch.map(c => c.slice()) : stretch(ch, sr, 1 + p.percent / 100)),
    }),
    makeEffect({
        id: 'speed', name: 'Change speed', icon: 'mdi:speedometer', group: 'Time & pitch', changesLength: true,
        params: [num('percent', 'Speed change', 0, -90, 400, 0.1, '%')], // percent > -100, as tempo
        process: (ch, sr, p) => (p.percent === 0 ? ch.map(c => c.slice()) : changeSpeed(ch, 1 + p.percent / 100)),
    }),
];

const byId = new Map(EFFECTS.map(e => [e.id, e]));

/**
 * Pure function (looks up the constant EFFECTS catalogue). Effect with that id; throws for an unknown id.
 *
 * @param {string} id
 * @returns {object} Effect
 *
 * @example effectById('amplify').name  // 'Amplify'
 */
export function effectById(id) {
    const effect = byId.get(id);
    if (!effect) throw new Error(`Unknown effect "${id}".`);
    return effect;
}

export { noiseProfileFrom } from './noise.js';
export { autoDuckEnvelope } from './duck.js';
