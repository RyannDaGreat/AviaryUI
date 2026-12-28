/**
 * Stingers: short phrases played over (or in the silence between) the music when something is found. Each is a few scale degrees taken
 * from the opening of a piece we use, so it belongs to the music:
 *
 *   chart     the rising arpeggio of the C major prelude (Bach, BWV 846): 1 3 5 8 10
 *   vault     the fanfare of "La Rejouissance" (Handel): 1 5 8 10 12
 *   book      two slow chords like the start of the first Gymnopedie (Satie)
 *   discover  the turn of the Clair de Lune theme (Debussy): 5 3 1 3 5
 *   victory   a rising major fanfare, for a boss that falls
 *
 * Degrees count scale steps from the tonic, in the mode of the theme that plays (or C major in silence); 7 is the octave.
 */

/** Scales by mode name (semitones above the tonic). */
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
};

/** MIDI note near which a stinger's tonic is placed (the tonic is moved by octaves into the 12 notes from this one up). */
const STINGER_BASE = 66;

/**
 * Each stinger: notes [{at (s), degree (or degrees for a chord), dur (s), vel}], the voices for them, and how long the music ducks.
 * @type {Record<string, {voice: string, color: string|null, notes: object[], duck: number}>}
 */
export const STINGERS = {
  chart: {voice: "glass", color: "bell", duck: 4.5, notes: [[0, 0, 2.2, 0.55], [0.17, 2, 2.2, 0.55], [0.34, 4, 2.2, 0.55], [0.51, 7, 2.4, 0.6], [0.68, 9, 3.2, 0.62]]},
  vault: {voice: "keys", color: "bell", duck: 5, notes: [[0, 0, 1.0, 0.7], [0.28, 4, 1.0, 0.7], [0.56, 7, 1.0, 0.72], [0.84, 9, 1.2, 0.75], [1.2, [11, 7, 4], 3.4, 0.8]]},
  book: {voice: "pad", color: "bell", duck: 5.5, notes: [[0, [0, 2, 4, 6], 2.6, 0.7], [2.3, [4, 6, 8, 9], 3.4, 0.7]]},
  discover: {voice: "musicbox", color: "bell", duck: 4, notes: [[0, 4, 1.6, 0.6], [0.4, 2, 1.6, 0.6], [0.8, 0, 1.6, 0.6], [1.2, 2, 1.6, 0.62], [1.6, 4, 3.0, 0.66]]},
  victory: {voice: "keys", color: "bell", duck: 5.5, notes: [[0, 0, 0.7, 0.7], [0.3, 4, 0.7, 0.7], [0.6, 7, 0.7, 0.72], [0.9, 9, 0.8, 0.75], [1.3, [11, 7, 4, 0], 3.8, 0.85]]},
};

/**
 * Pure function. The MIDI note of a scale degree above a tonic: degree 0 is the tonic, 7 the octave above it.
 *
 * @param {number} tonic - pitch class 0..11
 * @param {string} mode - a key of SCALES
 * @example degreeNote(0, "major", 0) // 72 (the tonic C is placed at the first C at or above 66)
 * @example degreeNote(0, "major", 2) // 76
 * @example degreeNote(9, "minor", 7) // 81
 */
export function degreeNote(tonic, mode, degree) {
  const scale = SCALES[mode] ?? SCALES.major, base = STINGER_BASE + ((((tonic - STINGER_BASE) % 12) + 12) % 12);
  return base + 12 * Math.floor(degree / 7) + scale[((degree % 7) + 7) % 7];
}

/** Names of the stingers. */
export const STINGER_NAMES = Object.keys(STINGERS);
