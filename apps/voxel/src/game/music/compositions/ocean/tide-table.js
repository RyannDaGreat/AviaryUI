/**
 * "Tide Table": an original day piece for the sea (about 2 minutes 30). D lydian (the raised fourth, G#, sounds in the E major chord: the bright,
 * open lydian I-II), 4/4 at 66 BPM. A sparse piano with a light tape wobble (an old recording of a bright afternoon, the C418 kind of calm) plays
 * a low root and fifth and two chord tones a bar; a solo violin sings the tune; in the middle the piano takes the tune and the violin holds long
 * notes under it; a new-age pad and low strings fill the room.
 *
 * Form (bars of 4 beats): intro 0-3 (D to E, the lydian colour at once), A 4-11 (half cadence on A), A2 12-19 (A to D, authentic), B 20-27 (the
 * piano sings over Bm, F#m, E, Asus4-A), A3 28-35 (A to D), coda 36-39 (E to D, the lydian close; the last chord rings).
 * The motif: a gentle fall F#-E-D-A answered by a rise B-C#-E-G# over E major; A2 opens the answer to B5; B turns it upward (D-F#-B).
 * Original: written here, not taken from any piece; it replaces the earlier Tide Table (same id and title), which had held clashes.
 *
 * Clash rules kept by hand: a held melody note on a strong beat (beats 1 and 3) is a chord tone, a ninth or sixth over a major chord, or a fourth or
 * seventh over a minor chord (so G#, the lydian note, is held only over E major); piano, pad and strings play chord tones only; only the low
 * strings sound under C3.
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, roll} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const A_BAR = 4, A2_BAR = 12, B_BAR = 20, A3_BAR = 28, CODA_BAR = 36, END_BAR = 40;
/** The last chord rings this many beats past its bar. */
const RING = 8;
/** Lowest notes of the folded voicings: strings root from D2, piano left hand from C3, piano right-hand chord tones from A3 (under the violin, which
 * stays at or above A4), pad from F#3. */
const STRINGS_LOW = pitch("D2"), LEFT_LOW = pitch("C3"), RIGHT_LOW = pitch("A3"), PAD_LOW = pitch("F#3");
/** A chord ends this many beats before the next starts, so voices never smear across a change. */
const GAP = 0.2;

/** The chords: [bar, root, quality, bars]. */
const CHORDS = [
  [0, "D", "maj", 2], [2, "E", "maj", 2],
  [4, "D", "maj", 1], [5, "E", "maj", 1], [6, "B", "min", 1], [7, "A", "maj", 1], [8, "D", "maj", 1], [9, "E", "maj", 1], [10, "C#", "min", 1], [11, "A", "maj", 1],
  [12, "D", "maj", 1], [13, "E", "maj", 1], [14, "B", "min", 1], [15, "F#", "min", 1], [16, "B", "min", 1], [17, "E", "maj", 1], [18, "A", "maj", 1], [19, "D", "maj", 1],
  [20, "B", "min", 2], [22, "F#", "min", 2], [24, "E", "maj", 2], [26, "A", "sus4", 1], [27, "A", "maj", 1],
  [28, "D", "maj", 1], [29, "E", "maj", 1], [30, "B", "min", 1], [31, "A", "maj", 1], [32, "D", "maj", 1], [33, "E", "maj", 1], [34, "A", "maj", 1], [35, "D", "maj", 1],
  [36, "E", "maj", 2], [38, "D", "maj", 2],
];
const LAST = CHORDS.length - 1;

/**
 * Pure function. The MIDI note of a pitch-class name folded into the octave from `low` up.
 * @example fold("D", pitch("C3")) // 50
 */
const fold = (name, low) => low + ((pitch(`${name}4`) - low) % 12 + 12) % 12;

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted (a close voicing).
 * @example closeVoicing("E", "maj", pitch("A3")) // [59, 64, 68]
 */
const closeVoicing = (root, quality, low) => chord(`${root}4`, quality).map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/**
 * Pure function. Notes of a melody written as "name/beats" words in a row ("r/1" is a rest of one beat; "|" marks a bar and is skipped), from `beat`.
 * @example melody(4, "F#5/1.5 E5/0.5 r/1 A4/1", 0.5) // [{beat: 4, dur: 1.5, pitch: 78, vel: 0.5}, {beat: 5.5, dur: 0.5, pitch: 76, vel: 0.5}, {beat: 7, dur: 1, pitch: 69, vel: 0.5}]
 */
const melody = (beat, text, vel) => {
  let t = beat;
  return text.split(/\s+/).filter(w => w && w !== "|").flatMap(word => {
    const [name, len] = word.split("/"), dur = Number(len), start = t;
    t += dur;
    return name === "r" ? [] : [{beat: start, dur, pitch: pitch(name), vel}];
  });
};

/** Pure function. The beats a chord entry holds (the last one rings). @example holdOf([4, "D", "maj", 1], 0) // 3.8 */
const holdOf = ([, , , bars], i) => (i === LAST ? bars * BAR + RING : bars * BAR - GAP);
/** Pure function. The bars a chord entry covers. @example barsOf([20, "B", "min", 2]) // [20, 21] */
const barsOf = ([bar, , , bars]) => Array.from({length: bars}, (_, k) => bar + k);

/** Piano accompaniment, every bar: the left hand's root and fifth on beat 1, then two right-hand chord tones on beat 2 and the and of beat 3
 * (the third and the top note of the close chord); the last chord is rolled and left to ring. */
const ACCOMPANIMENT = CHORDS.flatMap((c, i) => barsOf(c).flatMap(bar => {
  const r = fold(c[1], LEFT_LOW), right = closeVoicing(c[1], c[2], RIGHT_LOW);
  if (i === LAST) return bar === c[0] ? roll(at(bar), [r, r + 7, ...right], c[3] * BAR + RING, 0.2, 0.3) : [];
  return [{beat: at(bar), dur: BAR - GAP, pitch: r, vel: 0.32}, {beat: at(bar), dur: BAR - GAP, pitch: r + 7, vel: 0.26},
    {beat: at(bar, 1), dur: 1.5, pitch: right[1], vel: 0.24}, {beat: at(bar, 2.5), dur: 1.3, pitch: right[2], vel: 0.22}];
}));

/** The piano's tune in B: the motif turned upward. */
const PIANO_TUNE = melody(at(B_BAR), "D5/1 F#5/1 B5/2 | A5/1.5 F#5/0.5 E5/2 | C#5/1 E5/1 A5/2 | B5/1.5 A5/0.5 F#5/1 r/1 | " +
  "G#5/2 B5/2 | E6/2.5 r/1.5 | D6/2 B5/1 A5/1 | C#6/2.5 r/1.5", 0.42);

/** The violin: A, A2, long notes under the piano in B, A3, coda. */
const A_FIRST = "F#5/1.5 E5/0.5 D5/1 A4/1 | B4/1.5 C#5/0.5 E5/1 G#5/1 | F#5/2 E5/1 D5/1 | E5/2.5 r/1.5";
const VIOLIN = [
  ...melody(at(A_BAR), A_FIRST, 0.46),
  ...melody(at(8), "F#5/1.5 E5/0.5 D5/1 A5/1 | G#5/2 B5/1 G#5/1 | E5/2 C#5/1 B4/1 | C#5/2.5 r/1.5", 0.48),
  ...melody(at(A2_BAR), "F#5/1.5 E5/0.5 D5/1 A4/1 | B4/1.5 C#5/0.5 E5/1 B5/1 | A5/2 F#5/1 D5/1 | E5/2.5 r/1.5", 0.5),
  ...melody(at(16), "D5/1.5 E5/0.5 F#5/1 B5/1 | G#5/2 F#5/1 E5/1 | E5/1.5 C#5/0.5 E5/1 A5/1 | F#5/2.5 r/1.5", 0.52),
  ...melody(at(24), "B4/4 | G#4/3.5 r/0.5 | A4/4 | E5/2.5 r/1.5", 0.34),
  ...melody(at(A3_BAR), A_FIRST, 0.48),
  ...melody(at(32), "F#5/1.5 E5/0.5 D5/1 A5/1 | G#5/2 B5/1 G#5/1 | A5/2 E5/1 C#5/1 | D5/2.5 r/1.5", 0.5),
  ...melody(at(CODA_BAR), "B5/2 G#5/2 | E5/2.5 r/1.5 | A5/2 F#5/2 | D5/" + (BAR + RING), 0.4),
];

/** Pad: the close chord from F#3, held. */
const PAD = CHORDS.flatMap((c, i) => roll(at(c[0]), closeVoicing(c[1], c[2], PAD_LOW), holdOf(c, i), 0.25, c[0] >= B_BAR && c[0] < A3_BAR ? 0.3 : 0.24));
/** Low strings: the root an octave under the piano's left hand, from A (the intro has the piano alone). */
const LOW_STRINGS = CHORDS.filter(c => c[0] >= A_BAR).map(c => ({beat: at(c[0]), dur: holdOf(c, CHORDS.indexOf(c)), pitch: fold(c[1], STRINGS_LOW), vel: 0.3}));

export const SONG = validateSong({
  id: "ocean/tide-table", title: "Tide Table", theme: "ocean", pool: "day", moods: ["day"], room: "hall",
  bpm: 66, beatsPerBar: BAR, key: {tonic: "D", mode: "lydian"},
  form: [{name: "intro", beat: at(0), bars: A_BAR}, {name: "A", beat: at(A_BAR), bars: 8}, {name: "A2", beat: at(A2_BAR), bars: 8}, {name: "B", beat: at(B_BAR), bars: 8},
    {name: "A3", beat: at(A3_BAR), bars: 8}, {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    {name: "Violin", instrument: "violin", pan: 0.15, level: 0, reverb: 0.5, notes: humanize(VIOLIN, {seed: 371, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.05})},
    // a light tape wobble: a bright afternoon on an old recording, a little nostalgic
    {name: "Piano", instrument: "piano", pan: -0.15, level: -3, reverb: 0.45, wobble: 0.2,
      notes: humanize([...ACCOMPANIMENT, ...PIANO_TUNE], {seed: 372, timing: 0.025, vel: 0.1, length: 0.03, rubato: 0.04})},
    // low-passed so the pad stays a haze of light under the violin
    {name: "Pad", instrument: "new-age-pad", pan: 0, level: -12, reverb: 0.55, filter: 2200, notes: humanize(PAD, {seed: 373, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Low strings", instrument: "slow-strings", pan: 0, level: -10, reverb: 0.5, filter: 1200, notes: humanize(LOW_STRINGS, {seed: 374, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
