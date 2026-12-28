/**
 * Instrument sounds: one parameter set per instrument id for the engines in engines.js.
 *
 * trim is the per-instrument level so all instruments sound equally loud at equal velocity.
 * Cutoff values are multiples of the note frequency. Formant frequencies are in Hz. Times are in seconds.
 */
import { harmonicSeries, oddHarmonics, scaleByPitch } from './dsp.js';

const MIDDLE_C = 60; // MIDI note used as the pitch reference for decay times

// Piano model (additive, inharmonic partials with a decay per partial)
const PIANO_MAX_PARTIALS = 8; // CPU: every partial costs two nodes per note
const PIANO_B_REF_MIDI = 36; // note where the inharmonicity coefficient is PIANO_B_AT_REF
const PIANO_B_AT_REF = 1e-4; // inharmonicity coefficient B in f_n = n f sqrt(1 + B n^2) at C2
const PIANO_B_PER_OCTAVE = 1.68; // strings get stiffer relative to their length going up
const PIANO_TAU_AT_MIDDLE_C = 1.3; // s, decay time constant of the fundamental at middle C
const PIANO_TAU_PER_OCTAVE = 0.65; // high notes die away faster
const PIANO_UPPER_DECAY = 0.5; // partial n decays 1 + this * (n - 1) times faster than the fundamental
const PIANO_HAMMER_POSITION = 0.12; // where the hammer hits the string, as a fraction of its length (sets which partials are weak)
const PIANO_HAMMER_FLOOR = 0.4; // level of a partial at a hammer node, relative to its level at a hammer antinode
const PIANO_ROLLOFF = 0.8; // partial amplitudes fall like n^-rolloff
const PIANO_TILT_AT_ZERO_VELOCITY = 0.55; // per-partial amplitude factor for the softest note (dark)
const PIANO_TILT_VELOCITY_RANGE = 0.35; // added to the factor at full velocity (bright)
const PIANO_AFTERSOUND_PARTIALS = 2; // the lowest partials get a second, slower string
const PIANO_AFTERSOUND_GAIN = 0.5;
const PIANO_AFTERSOUND_TAU = 2.2; // time constant multiplier of the second string
const PIANO_AFTERSOUND_CENTS = 0.9; // detune of the second string, makes the slow beating of a real piano

/**
 * Pure function. Scales partial gains so they sum to 1.
 *
 * @param {{gain: number}[]} partials
 * @returns {object[]} copies with scaled gain
 *
 * @example normalizeGains([{gain: 3}, {gain: 1}]) // [{gain: 0.75}, {gain: 0.25}]
 */
export function normalizeGains(partials) {
  const total = partials.reduce((sum, partial) => sum + partial.gain, 0);
  return partials.map(partial => ({ ...partial, gain: partial.gain / total }));
}

/**
 * Pure function. Builds a partial list from a table, dropping partials above the ceiling.
 *
 * @param {{ratio: number, gain: number, tauScale: number, cents?: number}[]} table - tauScale multiplies tau1 (Infinity stays sustained)
 * @param {number} tau1 - Decay time constant of the fundamental in seconds (Infinity for sustained)
 * @param {number} freq - Note frequency in Hz
 * @param {number} ceiling - Highest allowed partial frequency in Hz
 * @returns {{ratio: number, gain: number, tau: number, cents: number}[]} gains sum to 1
 *
 * @example partialsFromTable([{ratio: 1, gain: 2, tauScale: 1}, {ratio: 2, gain: 2, tauScale: 0.5}], 1, 100, 1000) // [{ratio: 1, gain: 0.5, tau: 1, cents: 0}, {ratio: 2, gain: 0.5, tau: 0.5, cents: 0}]
 * @example partialsFromTable([{ratio: 1, gain: 1, tauScale: 1}, {ratio: 20, gain: 1, tauScale: 1}], 1, 100, 1000) // [{ratio: 1, gain: 1, tau: 1, cents: 0}]
 */
export function partialsFromTable(table, tau1, freq, ceiling) {
  return normalizeGains(
    table.filter(row => freq * row.ratio <= ceiling)
      .map(row => ({ ratio: row.ratio, gain: row.gain, tau: tau1 * row.tauScale, cents: row.cents ?? 0 })),
  );
}

/**
 * Pure function. Piano partials: slightly stretched (inharmonic) frequencies, hammer-position comb,
 * faster decay for higher partials, velocity brightness, and a detuned slow second string on the lowest partials.
 *
 * @param {{midi: number, freq: number, velocity: number}} note
 * @param {number} ceiling - Highest allowed partial frequency in Hz
 * @returns {{ratio: number, gain: number, tau: number, cents: number}[]} gains sum to 1
 *
 * @example pianoPartials({midi: 60, freq: 261.63, velocity: 1}, 10000)[0].ratio // 1.0001
 * @example pianoPartials({midi: 60, freq: 261.63, velocity: 1}, 10000).length // 10
 * @example pianoPartials({midi: 96, freq: 1046.5, velocity: 1}, 5000).length // 6
 */
export function pianoPartials({ midi, freq, velocity }, ceiling) {
  const inharmonicity = scaleByPitch(PIANO_B_AT_REF, midi, PIANO_B_REF_MIDI, PIANO_B_PER_OCTAVE);
  const tau1 = scaleByPitch(PIANO_TAU_AT_MIDDLE_C, midi, MIDDLE_C, PIANO_TAU_PER_OCTAVE);
  const tilt = PIANO_TILT_AT_ZERO_VELOCITY + PIANO_TILT_VELOCITY_RANGE * velocity;
  const strings = [];
  for (let n = 1; n <= PIANO_MAX_PARTIALS; n++) {
    const ratio = n * Math.sqrt(1 + inharmonicity * n * n);
    if (freq * ratio > ceiling) break;
    const hammer = PIANO_HAMMER_FLOOR + (1 - PIANO_HAMMER_FLOOR) * Math.abs(Math.sin(Math.PI * n * PIANO_HAMMER_POSITION));
    strings.push({
      ratio,
      gain: n ** -PIANO_ROLLOFF * hammer * tilt ** (n - 1),
      tau: tau1 / (1 + PIANO_UPPER_DECAY * (n - 1)),
      cents: 0,
    });
  }
  const aftersound = strings.slice(0, PIANO_AFTERSOUND_PARTIALS).map(string => ({
    ...string, gain: string.gain * PIANO_AFTERSOUND_GAIN, tau: string.tau * PIANO_AFTERSOUND_TAU, cents: PIANO_AFTERSOUND_CENTS,
  }));
  return normalizeGains([...strings, ...aftersound]);
}

// Mallet bars: partial frequency ratios and relative levels. Marimba bars are tuned 1 : 4 : 10.
const MARIMBA_TABLE = [
  { ratio: 1, gain: 1, tauScale: 1 },
  { ratio: 4, gain: 0.35, tauScale: 0.3 },
  { ratio: 10, gain: 0.1, tauScale: 0.1 },
];
// Music box tines are uniform cantilever bars: partial ratios 1 : 6.267 : 17.55.
const MUSIC_BOX_TABLE = [
  { ratio: 1, gain: 1, tauScale: 1 },
  { ratio: 6.267, gain: 0.2, tauScale: 0.2 },
  { ratio: 17.55, gain: 0.05, tauScale: 0.06 },
];
// Organ drawbars: sub octave, fundamental, octave, twelfth, two octaves, and so on. A second detuned fundamental adds slow beating.
const ORGAN_TABLE = [
  { ratio: 0.5, gain: 0.5, tauScale: Infinity },
  { ratio: 1, gain: 1, tauScale: Infinity },
  { ratio: 1, gain: 0.4, tauScale: Infinity, cents: 5 },
  { ratio: 2, gain: 0.7, tauScale: Infinity },
  { ratio: 3, gain: 0.45, tauScale: Infinity },
  { ratio: 4, gain: 0.4, tauScale: Infinity },
  { ratio: 6, gain: 0.25, tauScale: Infinity },
  { ratio: 8, gain: 0.15, tauScale: Infinity },
];
const MARIMBA_TAU_AT_MIDDLE_C = 0.6;
const MARIMBA_TAU_PER_OCTAVE = 0.6;
const MUSIC_BOX_REF_MIDI = 72; // C5
const MUSIC_BOX_TAU_AT_REF = 0.5;
const MUSIC_BOX_TAU_PER_OCTAVE = 0.6;

// Harmonic amplitude lists for PeriodicWave oscillators (index = harmonic number, index 0 unused)
const OBOE_HARMONICS = [0, 0.6, 1, 0.9, 0.7, 0.5, 0.4, 0.25, 0.15, 0.1, 0.06, 0.04]; // strong 2nd to 5th partials, reedy
const CLARINET_HARMONICS = oddHarmonics(15, 1.1, 0.05); // odd harmonics dominate
const FLUTE_HARMONICS = [0, 1, 0.25, 0.08, 0.03]; // nearly a sine
const GUITAR_HARMONICS = harmonicSeries(24, 1.4);
const BASS_HARMONICS = harmonicSeries(14, 1.5);
const HARP_HARMONICS = harmonicSeries(16, 1.8);
const HARPSICHORD_HARMONICS = harmonicSeries(20, 0.9);
const HARPSICHORD_OCTAVE_HARMONICS = harmonicSeries(14, 1); // the 4 foot register

export const TIMBRES = {
  piano: {
    engine: 'additive', trim: 0.196, attack: 0.003, release: 0.25,
    partials: pianoPartials,
    click: { gain: 0.25, seconds: 0.03, ratio: 4, q: 0.8, type: 'bandpass' },
  },
  harpsichord: {
    engine: 'filtered', trim: 0.108, attack: 0.002, release: 0.08,
    waves: [
      { harmonics: HARPSICHORD_HARMONICS },
      { harmonics: HARPSICHORD_OCTAVE_HARMONICS, ratio: 2, gain: 0.5, cents: 3 },
    ],
    cutoff: { from: 14, to: 5, time: 0.35, q: 1 },
    formants: [{ freq: 1500, q: 1.2, gain: 3 }],
    tau: midi => scaleByPitch(1.0, midi, MIDDLE_C, 0.75),
    click: { gain: 0.2, seconds: 0.015, ratio: 6, q: 1, type: 'bandpass' },
  },
  organ: {
    engine: 'additive', trim: 0.207, attack: 0.012, release: 0.07,
    partials: ({ freq }, ceiling) => partialsFromTable(ORGAN_TABLE, Infinity, freq, ceiling),
  },
  guitar: {
    engine: 'filtered', trim: 0.079, attack: 0.003, release: 0.4,
    waves: [{ harmonics: GUITAR_HARMONICS }],
    cutoff: { from: 12, to: 3, time: 0.5, q: 2 },
    formants: [{ freq: 220, q: 1.5, gain: 5 }],
    tau: midi => scaleByPitch(1.3, midi, 52, 0.7),
    click: { gain: 0.12, seconds: 0.02, ratio: 5, q: 1, type: 'bandpass' },
  },
  bass: {
    engine: 'filtered', trim: 0.09, attack: 0.004, release: 0.25,
    waves: [{ harmonics: BASS_HARMONICS }],
    cutoff: { from: 7, to: 2.2, time: 0.35, q: 1 },
    formants: [{ freq: 90, q: 1.5, gain: 5 }],
    tau: midi => scaleByPitch(1.8, midi, 40, 0.7),
    click: { gain: 0.15, seconds: 0.02, ratio: 8, q: 1, type: 'bandpass' },
  },
  violin: {
    engine: 'filtered', trim: 0.07, attack: 0.07, release: 0.12,
    waves: [{ type: 'sawtooth', cents: -4 }, { type: 'sawtooth', cents: 4 }],
    cutoff: { from: 3, to: 7, time: 0.25, q: 1, max: 5000 },
    formants: [{ freq: 2500, q: 1.2, gain: 4 }],
    vibrato: { rate: 5.5, depth: 14, delay: 0.25 },
    noise: { gain: 0.015, ratio: 3, q: 0.8 },
  },
  viola: {
    engine: 'filtered', trim: 0.069, attack: 0.08, release: 0.13,
    waves: [{ type: 'sawtooth', cents: -4 }, { type: 'sawtooth', cents: 4 }],
    cutoff: { from: 2.5, to: 6, time: 0.25, q: 1, max: 4500 },
    formants: [{ freq: 1800, q: 1.2, gain: 4 }],
    vibrato: { rate: 5.2, depth: 12, delay: 0.3 },
    noise: { gain: 0.015, ratio: 3, q: 0.8 },
  },
  cello: {
    engine: 'filtered', trim: 0.064, attack: 0.1, release: 0.15,
    waves: [{ type: 'sawtooth', cents: -4 }, { type: 'sawtooth', cents: 4 }],
    cutoff: { from: 2.5, to: 6, time: 0.3, q: 1, max: 3500 },
    formants: [{ freq: 800, q: 1.2, gain: 4 }],
    vibrato: { rate: 5, depth: 10, delay: 0.35 },
    noise: { gain: 0.015, ratio: 3, q: 0.8 },
  },
  contrabass: {
    engine: 'filtered', trim: 0.066, attack: 0.12, release: 0.18,
    waves: [{ type: 'sawtooth', cents: -3 }, { type: 'sawtooth', cents: 3 }],
    cutoff: { from: 2, to: 4.5, time: 0.3, q: 1, max: 2000 },
    formants: [{ freq: 100, q: 2, gain: 4 }],
    vibrato: { rate: 4.5, depth: 6, delay: 0.4 },
    noise: { gain: 0.02, ratio: 3, q: 0.8 },
  },
  strings: {
    engine: 'filtered', trim: 0.033, attack: 0.22, release: 0.35,
    waves: [-13, -8, -3, 3, 8, 13].map(cents => ({ type: 'sawtooth', cents })),
    cutoff: { from: 4, to: 5, time: 0.6, q: 0, max: 4500 },
    vibrato: { rate: 5, depth: 5, delay: 0.4 },
  },
  harp: {
    engine: 'filtered', trim: 0.096, attack: 0.004, release: 0.6,
    waves: [{ harmonics: HARP_HARMONICS }],
    cutoff: { from: 9, to: 3.5, time: 0.8, q: 0 },
    tau: midi => scaleByPitch(2.0, midi, MIDDLE_C, 0.7),
    click: { gain: 0.08, seconds: 0.015, ratio: 6, q: 1, type: 'bandpass' },
  },
  choir: {
    engine: 'filtered', trim: 0.128, attack: 0.2, release: 0.35,
    waves: [-9, 0, 9].map(cents => ({ type: 'sawtooth', cents })),
    cutoff: { from: 6, to: 6, time: 0.1, q: 0, max: 4000 },
    formantBank: { // the vowel "oo"
      bands: [{ freq: 310, q: 7, gain: 1 }, { freq: 800, q: 9, gain: 0.4 }, { freq: 2250, q: 11, gain: 0.12 }],
      dry: 0.25,
    },
    vibrato: { rate: 5.2, depth: 9, delay: 0.35 },
  },
  trumpet: {
    engine: 'filtered', trim: 0.062, attack: 0.035, release: 0.08,
    waves: [{ type: 'sawtooth', cents: -2 }, { type: 'sawtooth', cents: 2 }],
    cutoff: { from: 2, to: 8, time: 0.08, q: 3, max: 6000 },
    formants: [{ freq: 1200, q: 1, gain: 4 }],
    vibrato: { rate: 5.5, depth: 6, delay: 0.5 },
  },
  horn: {
    engine: 'filtered', trim: 0.061, attack: 0.08, release: 0.14,
    waves: [{ type: 'sawtooth', cents: -3 }, { type: 'triangle', gain: 0.6 }],
    cutoff: { from: 2, to: 4.5, time: 0.15, q: 1, max: 3500 },
    formants: [{ freq: 450, q: 1, gain: 5 }],
    vibrato: { rate: 5, depth: 5, delay: 0.5 },
  },
  oboe: {
    engine: 'filtered', trim: 0.132, attack: 0.05, release: 0.08,
    waves: [{ harmonics: OBOE_HARMONICS }],
    cutoff: { from: 12, to: 12, time: 0.1, q: 0, max: 5000 },
    formants: [{ freq: 1300, q: 1.5, gain: 6 }],
    vibrato: { rate: 5.5, depth: 9, delay: 0.3 },
    noise: { gain: 0.015, ratio: 4, q: 1 },
  },
  clarinet: {
    engine: 'filtered', trim: 0.072, attack: 0.04, release: 0.08,
    waves: [{ harmonics: CLARINET_HARMONICS }],
    cutoff: { from: 6, to: 12, time: 0.1, q: 0, max: 5000 },
    formants: [{ freq: 1500, q: 1, gain: 2 }],
    vibrato: { rate: 5, depth: 4, delay: 0.5 },
    noise: { gain: 0.012, ratio: 4, q: 1 },
  },
  flute: {
    engine: 'filtered', trim: 0.096, attack: 0.06, release: 0.1,
    waves: [{ harmonics: FLUTE_HARMONICS }],
    cutoff: { from: 6, to: 8, time: 0.05, q: 0 },
    vibrato: { rate: 5, depth: 8, delay: 0.3 },
    noise: { gain: 0.03, ratio: 2, q: 1 },
  },
  marimba: {
    engine: 'additive', trim: 0.146, attack: 0.002, release: Infinity,
    partials: ({ midi, freq }, ceiling) =>
      partialsFromTable(MARIMBA_TABLE, scaleByPitch(MARIMBA_TAU_AT_MIDDLE_C, midi, MIDDLE_C, MARIMBA_TAU_PER_OCTAVE), freq, ceiling),
    click: { gain: 0.1, seconds: 0.012, ratio: 3, q: 1, type: 'bandpass' },
  },
  'music-box': {
    engine: 'additive', trim: 0.127, attack: 0.002, release: Infinity,
    partials: ({ midi, freq }, ceiling) =>
      partialsFromTable(MUSIC_BOX_TABLE, scaleByPitch(MUSIC_BOX_TAU_AT_REF, midi, MUSIC_BOX_REF_MIDI, MUSIC_BOX_TAU_PER_OCTAVE), freq, ceiling),
  },
  'synth-lead': {
    engine: 'filtered', trim: 0.067, attack: 0.01, release: 0.12,
    waves: [{ type: 'sawtooth' }, { type: 'square', cents: 7, gain: 0.6 }],
    cutoff: { from: 3, to: 9, time: 0.25, q: 5 },
    vibrato: { rate: 5.5, depth: 8, delay: 0.4 },
  },
};
