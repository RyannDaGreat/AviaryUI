/**
 * "First Light": an original sparse piano piece for the meadow at dawn (about 2 minutes 20). D major, 66 BPM. The whole piece is a sunrise: a soft pad
 * starts muffled (300 Hz) and its low-pass filter opens slowly to 5 kHz over seven sections, and the tune climbs a register each section (piano in the
 * middle, then higher, then a vibraphone an octave above with a dotted-quarter echo while the piano rolls the chords), then settles in the coda. Slow
 * harmony (one chord per two bars, the cadence bars split), plain triads, an add-9 colour carried by the tune (E over D, A over G). A major (V) leads home
 * twice; the coda ends plagal (G to D). The motif: F#, E, D, A, then B-D-E rising (a falling arpeggio that turns back up). Original: written here.
 *
 * Every two-bar phrase ends with a beat or more of silence.
 * Form (bars of 4 beats): intro 0-3 (pad and the left hand), A 4-11, B 12-19 (higher, through F#m and Bm), C 20-27 (vibraphone, the piano rolls chords),
 * coda 28-37 (the motif slowed and low, the last D rings).
 *
 * Clash rules kept by hand: pad and rolled chords are close triads (pad from A3, piano rolls from D4); the tune stays at or above A4 and never holds D over
 * a chord with C#, nor G over a chord with F# (each a minor ninth above a pad tone); only the left-hand root sounds under C3.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, roll} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 38;
const THIRD = {maj: 4, min: 3, sus4: 5}, FIFTH = 7;
/** Lowest notes of the close voicings: the pad from A3, the piano's rolled chords in C from D4 (between the pad and the vibraphone). */
const PAD_LOW = pitch("A3"), ROLL_LOW = pitch("D4");
/** The left hand's second note: the fifth an octave above the root. */
const LH_FIFTH = 19;
const C_BAR = 20, CODA_BAR = 28;
/** The last chord rings this many beats past its bars. */
const RING = 6;

/** The chords: [bar, left-hand root, quality, bars it lasts]. */
const CHORDS = [
  [0, "D2", "maj", 2], [2, "G2", "maj", 2],
  [4, "D2", "maj", 2], [6, "B2", "min", 2], [8, "G2", "maj", 2], [10, "A2", "sus4", 1], [11, "A2", "maj", 1],
  [12, "G2", "maj", 2], [14, "A2", "maj", 2], [16, "F#2", "min", 2], [18, "B2", "min", 1], [19, "A2", "maj", 1],
  [20, "D2", "maj", 2], [22, "F#2", "min", 2], [24, "G2", "maj", 2], [26, "E2", "min", 1], [27, "A2", "maj", 1],
  [28, "D2", "maj", 2], [30, "G2", "maj", 2], [32, "D2", "maj", 2], [34, "G2", "maj", 2], [36, "D2", "maj", 2],
];
const LAST = CHORDS.length - 1;

/**
 * Pure function. Root, third and fifth of a chord entry (MIDI).
 * @example triad([0, "D2", "maj", 2]) // [38, 42, 45]
 */
const triad = ([, root, quality]) => [pitch(root), pitch(root) + THIRD[quality], pitch(root) + FIFTH];

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted.
 * @example closeVoicing([38, 42, 45], 57) // [57, 62, 66]
 */
const closeVoicing = (tones, low) => tones.map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/** Pure function. How long a chord's held notes last: to just before the next chord, or with the ring on the last. @example holdOf(0, 2) // 7.5 */
const holdOf = (i, bars) => i === LAST ? bars * BAR + RING : bars * BAR - 0.5;

/** Left hand: the root on each chord and the fifth an octave up on beat 3 of every two-bar chord. */
const LEFT_HAND = CHORDS.flatMap((c, i) => {
  const [bar, , , bars] = c, [r] = triad(c), dur = holdOf(i, bars);
  return [{beat: at(bar), dur: dur + (i === LAST ? 1 : 0), pitch: r, vel: 0.34}, ...(bars > 1 ? [{beat: at(bar, 2), dur: dur - 2, pitch: r + LH_FIFTH, vel: 0.22}] : [])];
});

/** Piano rolled chords in C (the vibraphone has the tune): a close triad from D4 on beats 1 and 3 of each bar. */
const ROLLS = CHORDS.filter(([bar]) => bar >= C_BAR && bar < CODA_BAR).flatMap(c => {
  const v = closeVoicing(triad(c), ROLL_LOW);
  return Array.from({length: c[3] * 2}, (_, k) => roll(at(c[0], 2 * k), v, 1.75, 0.12, k % 2 ? 0.22 : 0.28)).flat();
});

/** The motif and the tune of each section: [name, beats after the line's start, length]. */
const MOTIF = [["F#5", 0, 1.5], ["E5", 1.5, 0.5], ["D5", 2, 1], ["A4", 3, 1], ["B4", 4, 1], ["D5", 5, 1], ["E5", 6, 1]];
const A_TUNE = [
  ...MOTIF,
  ["D5", 8, 1.5], ["C#5", 9.5, 0.5], ["B4", 10, 1], ["A4", 11, 1], ["B4", 12, 1], ["D5", 13, 1], ["F#5", 14, 1],
  ["G5", 16, 1.5], ["F#5", 17.5, 0.5], ["E5", 18, 1], ["D5", 19, 1], ["B4", 20, 1], ["D5", 21, 1], ["E5", 22, 1],
  ["D5", 24, 2], ["E5", 26, 1], ["C#5", 28, 2], ["A4", 30, 1],
];
const B_TUNE = [
  ["B5", 0, 1.5], ["A5", 1.5, 0.5], ["G5", 2, 1], ["D5", 3, 1], ["E5", 4, 1], ["G5", 5, 1], ["A5", 6, 1],
  ["C#6", 8, 1.5], ["B5", 9.5, 0.5], ["A5", 10, 1], ["E5", 11, 1], ["F#5", 12, 1], ["A5", 13, 1], ["B5", 14, 1],
  ["A5", 16, 1.5], ["F#5", 17.5, 0.5], ["E5", 18, 1], ["C#5", 19, 1], ["E5", 20, 2], ["F#5", 22, 1],
  ["D6", 24, 1.5], ["C#6", 25.5, 0.5], ["B5", 26, 1.5], ["E5", 28, 1], ["A5", 29, 1], ["C#6", 30, 1],
];
const C_TUNE = [
  ...MOTIF.map(([n, b, d]) => [n.replace(/\d$/, o => String(Number(o) + 1)), b, d]),
  ["C#6", 8, 1.5], ["B5", 9.5, 0.5], ["A5", 10, 1], ["C#6", 11, 1], ["E6", 12, 2], ["C#6", 14, 1],
  ["D6", 16, 1.5], ["B5", 17.5, 0.5], ["D6", 18, 2], ["E6", 20, 1], ["D6", 21, 1], ["B5", 22, 1],
  ["B5", 24, 2], ["G5", 26, 1.5], ["A5", 28, 1], ["C#6", 29, 1], ["E6", 30, 1],
];
const CODA_TUNE = [
  ["F#5", 0, 3], ["E5", 3, 1], ["D5", 4, 3], ["B4", 8, 2], ["D5", 10, 2], ["E5", 12, 3],
  ["F#5", 16, 2], ["A5", 18, 2], ["F#5", 20, 3], ["G5", 24, 2], ["E5", 26, 2], ["D5", 28, 1], ["B4", 29, 1], ["A4", 30, 2], ["D5", 32, 8],
];

const PIANO_TUNE = [...line(at(4), A_TUNE, 0.42), ...line(at(12), B_TUNE, 0.46), ...line(at(CODA_BAR), CODA_TUNE, 0.36)];
/** Vibraphone: the C tune an octave above the motif, and two last soft notes over the final chord. */
const VIBES = [...line(at(C_BAR), C_TUNE, 0.42), ...line(at(36, 1), [["A5", 0, 0.75], ["D6", 2, 1.5]], 0.26)];

/** Pad: the close triad of every chord from bar 0, a little louder in the climbing middle. */
const PAD = CHORDS.flatMap((c, i) => closeVoicing(triad(c), PAD_LOW).map(p => ({beat: at(c[0]), dur: holdOf(i, c[3]) + 0.25, pitch: p, vel: c[0] >= 12 && c[0] < CODA_BAR ? 0.32 : 0.27})));

const piano = humanize([...PIANO_TUNE, ...LEFT_HAND, ...ROLLS], {seed: 11, timing: 0.04, vel: 0.12, length: 0.04, rubato: 0.06});

export const SONG = validateSong({
  id: "meadow/first-light", title: "First Light", theme: "meadow", pool: "day", moods: ["dawn", "day"], room: "hall",
  bpm: 66, beatsPerBar: BAR, key: {tonic: "D", mode: "major"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "B", beat: at(12), bars: 8}, {name: "C", beat: at(C_BAR), bars: 8},
    {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    {name: "Piano", instrument: "piano", pan: -0.1, level: 0, reverb: 0.45, notes: piano},
    // a dotted-quarter echo, soft and darkening: the high tune carries across the field
    {name: "Vibraphone", instrument: "vibraphone", pan: 0.25, level: -1, reverb: 0.5, delay: {send: 0.3, beats: 1.5, feedback: 0.35},
      notes: humanize(VIBES, {seed: 12, timing: 0.03, vel: 0.1, length: 0.03, rubato: 0.04})},
    // the sunrise: the pad opens from a muffled 300 Hz to 5 kHz by the coda, then eases back a little
    {name: "Dawn pad", instrument: "new-age-pad", pan: 0, level: -10, reverb: 0.55, filter: [[0, 300], [at(CODA_BAR), 5000], [at(END_BAR), 3000]],
      notes: humanize(PAD, {seed: 13, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
  ],
});
