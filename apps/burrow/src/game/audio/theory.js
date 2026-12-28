/**
 * Music theory helpers and the small seeded random generator the composer uses. All pure.
 * Scales are semitone offsets from the root; chords are stacked thirds taken from the scale, so every chord fits the mode.
 */

/** Scale tables: semitone offsets from the root inside one octave. */
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], locrian: [0, 1, 3, 5, 6, 8, 10], harmMinor: [0, 2, 3, 5, 7, 8, 11],
  majPent: [0, 2, 4, 7, 9], minPent: [0, 3, 5, 7, 10], hirajoshi: [0, 2, 3, 7, 8], wholeTone: [0, 2, 4, 6, 8, 10],
};
const OCTAVE = 12;
const CHORD_STEP = 2;  // a chord stacks every second scale degree: root, third, fifth, ...

/**
 * Pure function. MIDI note of a scale degree; degrees outside 0..length-1 wrap into other octaves (-1 is the degree just below the root).
 * @example scaleNote(60, SCALES.major, 0) // 60
 * @example scaleNote(60, SCALES.major, 4) // 67
 * @example scaleNote(60, SCALES.major, 7) // 72
 * @example scaleNote(60, SCALES.major, -1) // 59
 */
export function scaleNote(root, scale, degree) {
  const octave = Math.floor(degree / scale.length), index = ((degree % scale.length) + scale.length) % scale.length;
  return root + octave * OCTAVE + scale[index];
}

/**
 * Pure function. MIDI notes of the chord built on a scale degree (stacked scale thirds).
 * @param {number} count notes in the chord (3 = triad, 4 = seventh)
 * @example chordNotes(60, SCALES.major, 0, 3) // [60, 64, 67]
 * @example chordNotes(60, SCALES.major, 5, 3) // [69, 72, 76]
 * @example chordNotes(60, SCALES.minor, 4, 4) // [67, 70, 74, 77]
 */
export const chordNotes = (root, scale, degree, count) => Array.from({length: count}, (_, i) => scaleNote(root, scale, degree + i * CHORD_STEP));

/** Pure function. A 32 bit seed from a string (FNV-1a). @example hashSeed("meadow_day") === hashSeed("meadow_day") // true */
export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Near-pure function (the returned generator advances its own state). Seeded random numbers in [0, 1): mulberry32.
 * @example makeRandom(1)() === makeRandom(1)() // true
 */
export function makeRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pure function. Pick one item of a list with a random function. @example pick([1, 2, 3], () => 0.5) // 2 */
export const pick = (list, random) => list[Math.floor(random() * list.length)];
