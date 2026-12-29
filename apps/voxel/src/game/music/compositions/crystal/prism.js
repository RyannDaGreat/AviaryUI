/**
 * "Prism": an original day piece for the crystal caves (about 2:45). A major, 84 BPM, 4/4, room "cave".
 * Character: bright and glassy, light breaking into colours on cave walls. A glockenspiel plays the tune high and clear with a dotted-eighth echo (each
 * note refracted into a fainter copy); a kalimba keeps a steady eighth-note shimmer of chord tones in the middle; a sweep pad holds the triads while its
 * filter sweeps open and shut every eight bars like a beam of light crossing the room; pizzicato strings pluck the roots and fifths. The livelier
 * daytime partner of the night song (Glass Echoes: slow, F# minor, crystal voice and echo drops).
 *
 * The motif: a falling arpeggio and a rising run (E - C# - A, B - C# - E, bar 4), sequenced up over F#m; A' turns it towards the full cadence E - A;
 * B is slower and leans on the minor chords; C is a breakdown where the glockenspiel plays only the motif's head every other bar; the coda ends plagal
 * (D - A).
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11 (half cadence on E), A' 12-19 (full cadence), B 20-27 (minor colour, ends on E), A'' 28-35 (full cadence),
 * C 36-43 (breakdown), A''' 44-51 (full cadence), coda 52-55 (plagal, the last A rings).
 *
 * Clash rules kept by hand: the pad holds plain triads; every glockenspiel note of a beat or longer is a chord tone or a whole step from every chord tone;
 * kalimba and pizzicato play chord tones only; only the pizzicato roots and fifths sound under C3. The tune stays at or over F#5, the kalimba at or under G5.
 * Original: motif and chord order written here.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 56;
/** The last chord rings this many beats past the final bar line. */
const RING_BEATS = 6;
/** The pizzicato's last root outlasts everything by this much, so the final sound is the tonic. */
const ROOT_LAST_BEATS = 2;

/** Chord name -> [pizzicato root, kalimba root (E3 to D4), third in semitones, pad triad]. */
const CHORD = {
  A: ["A2", "A3", 4, ["A3", "C#4", "E4"]], E: ["E2", "E3", 4, ["G#3", "B3", "E4"]], "F#m": ["F#2", "F#3", 3, ["A3", "C#4", "F#4"]],
  D: ["D2", "D4", 4, ["A3", "D4", "F#4"]], Bm: ["B2", "B3", 3, ["B3", "D4", "F#4"]], "C#m": ["C#3", "C#4", 3, ["G#3", "C#4", "E4"]],
};
/** One chord per bar, from bar 0. A' (bars 12-19) is used three times. */
const A_PRIME_CHORDS = ["A", "E", "F#m", "D", "Bm", "D", "E", "A"];
const BARS = [
  "A", "D", "A", "D",                                         // intro
  "A", "E", "F#m", "D", "A", "E", "D", "E",                   // A
  ...A_PRIME_CHORDS,                                          // A'
  "F#m", "C#m", "D", "A", "Bm", "F#m", "D", "E",              // B
  ...A_PRIME_CHORDS,                                          // A''
  "D", "A", "Bm", "F#m", "D", "A", "Bm", "E",                 // C
  ...A_PRIME_CHORDS,                                          // A'''
  "D", "A", "D", "A",                                         // coda
];

/** Pure function. A phrase placed at a bar. @example phrase(4, [["E6", 0, 1]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);
/** Pure function. A list of [bar offset, items] placed from a bar. @example placed([[0, [["E6", 0, 1]]]], 4, 0.5)[0].beat // 16 */
const placed = (list, bar, vel) => list.flatMap(([offset, items]) => phrase(bar + offset, items, vel));

/** The motif and its sequence over A - E - F#m - D. */
const MOTIF = [
  [0, [["E6", 0, 0.5], ["C#6", 0.5, 0.5], ["A5", 1, 1], ["B5", 2, 0.5], ["C#6", 2.5, 0.5], ["E6", 3, 1]]],
  [1, [["B5", 0, 2], ["G#5", 2, 1]]],
  [2, [["F#6", 0, 0.5], ["C#6", 0.5, 0.5], ["A5", 1, 1], ["B5", 2, 0.5], ["C#6", 2.5, 0.5], ["F#6", 3, 1]]],
  [3, [["E6", 0, 1], ["D6", 1, 2]]],
];
/** A' (over A_PRIME_CHORDS): the motif, then Bm - D - E home to A. */
const A_PRIME = [
  ...MOTIF,
  [4, [["D6", 0, 0.5], ["B5", 0.5, 0.5], ["F#5", 1, 1], ["A5", 2, 1], ["B5", 3, 1]]],
  [5, [["F#6", 0, 1.5], ["E6", 1.5, 0.5], ["D6", 2, 2]]],
  [6, [["B5", 0, 1], ["E6", 1, 1], ["G#6", 2, 1], ["F#6", 3, 0.5], ["G#6", 3.5, 0.5]]],
  [7, [["A6", 0, 3]]],
];

const GLOCK = [
  ...placed(MOTIF, 4, 0.42),
  ...phrase(8, [["C#6", 0, 1], ["E6", 1, 1], ["A6", 2, 2]], 0.44),
  ...phrase(9, [["G#6", 0, 1], ["F#6", 1, 1], ["E6", 2, 1], ["B5", 3, 1]], 0.42),
  ...phrase(10, [["A5", 0, 1], ["D6", 1, 1], ["F#6", 2, 2]], 0.44),
  ...phrase(11, [["E6", 0, 3]], 0.4),
  ...placed(A_PRIME, 12, 0.44),
  // B: slower, on the minor chords
  ...phrase(20, [["C#6", 0, 2], ["A5", 2, 1], ["F#5", 3, 1]], 0.4),
  ...phrase(21, [["G#5", 0, 3]], 0.38),
  ...phrase(22, [["A5", 0, 1], ["D6", 1, 1], ["F#6", 2, 2]], 0.42),
  ...phrase(23, [["E6", 0, 3]], 0.4),
  ...phrase(24, [["D6", 0, 2], ["B5", 2, 1], ["F#5", 3, 1]], 0.4),
  ...phrase(25, [["A5", 0, 3]], 0.38),
  ...phrase(26, [["F#6", 0, 1], ["E6", 1, 1], ["D6", 2, 1], ["A5", 3, 1]], 0.42),
  ...phrase(27, [["B5", 0, 2], ["G#5", 2, 1]], 0.4),
  ...placed(A_PRIME, 28, 0.46),
  // C: the breakdown, only the motif's head every other bar
  ...phrase(36, [["F#6", 0, 0.5], ["D6", 0.5, 0.5], ["A5", 1, 2]], 0.36),
  ...phrase(38, [["F#6", 0, 0.5], ["D6", 0.5, 0.5], ["B5", 1, 2]], 0.36),
  ...phrase(40, [["A6", 0, 0.5], ["F#6", 0.5, 0.5], ["D6", 1, 2]], 0.38),
  ...phrase(42, [["F#6", 0, 0.5], ["D6", 0.5, 0.5], ["B5", 1, 1], ["C#6", 2, 0.5], ["D6", 2.5, 0.5]], 0.38),
  ...phrase(43, [["E6", 0, 1], ["G#6", 1, 1], ["B6", 2, 2]], 0.4),
  ...placed(A_PRIME, 44, 0.48),
  // coda: down to the tonic, plagal
  ...phrase(52, [["F#6", 0, 1], ["E6", 1, 1], ["D6", 2, 2]], 0.4),
  ...phrase(53, [["C#6", 0, 3]], 0.36),
  ...phrase(54, [["D6", 0, 1], ["A5", 1, 1], ["F#6", 2, 2]], 0.34),
  ...phrase(55, [["A5", 0, BAR + RING_BEATS]], 0.32),
];

/** Kalimba shimmer: eight eighth notes per bar, intervals above its root ("third" = the chord's third an octave up). Silent in the last bar. */
const SHIMMER = [0, 7, 12, "third", 19, "third", 12, 7];
const EIGHTH = 0.5;
const KALIMBA = BARS.flatMap((name, bar) => (bar === END_BAR - 1 ? [] : SHIMMER.map((iv, k) => ({
  beat: at(bar, k * EIGHTH), dur: EIGHTH, pitch: pitch(CHORD[name][1]) + (iv === "third" ? 12 + CHORD[name][2] : iv), vel: k % 2 === 0 ? 0.3 : 0.22,
}))));

/** Pizzicato: the root on beat 1, the fifth on beat 3; the last root rings longest. */
const PLUCK = 1.5;
const PIZZ = BARS.flatMap((name, bar) => {
  const root = pitch(CHORD[name][0]);
  return bar === END_BAR - 1 ? [{beat: at(bar), dur: BAR + RING_BEATS + ROOT_LAST_BEATS, pitch: root, vel: 0.4}]
    : [{beat: at(bar), dur: PLUCK, pitch: root, vel: 0.4}, {beat: at(bar, 2), dur: PLUCK, pitch: root + 7, vel: 0.32}];
});

const PAD = BARS.flatMap((name, bar) => CHORD[name][3].map(n => ({beat: at(bar), dur: bar === END_BAR - 1 ? BAR + RING_BEATS : BAR, pitch: pitch(n), vel: 0.3})));
/** Pure function. A filter sweep that opens from `low` to `high` and closes again over every `bars` bars. @example sweep(8, 600, 4000, 16).length // 5 */
const sweep = (bars, low, high, total) => Array.from({length: total / (bars / 2) + 1}, (_, i) => [at(i * bars / 2), i % 2 === 0 ? low : high]);

export const SONG = validateSong({
  id: "crystal/prism", title: "Prism", theme: "crystal", pool: "day", moods: [], room: "cave",
  bpm: 84, beatsPerBar: BAR, key: {tonic: "A", mode: "major"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A'", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "A''", beat: at(28), bars: 8}, {name: "C", beat: at(36), bars: 8}, {name: "A'''", beat: at(44), bars: 8}, {name: "coda", beat: at(52), bars: END_BAR - 52}],
  tracks: [
    // a dotted-eighth echo that darkens and swaps sides: every note refracted into a fainter copy, like light split by a prism
    {name: "Glockenspiel", instrument: "glockenspiel", pan: 0.15, level: 0, reverb: 0.45, delay: {send: 0.3, beats: 0.75, feedback: 0.35},
      notes: humanize(GLOCK, {seed: 8401, timing: 0.02, vel: 0.08, length: 0.03, rubato: 0.03})},
    {name: "Kalimba", instrument: "kalimba", pan: -0.25, level: -5, reverb: 0.4, notes: humanize(KALIMBA, {seed: 8402, timing: 0.015, vel: 0.1, length: 0.05, rubato: 0.02})},
    // the filter sweeps open and shut every eight bars: a beam of light crossing the cave
    {name: "Sweep pad", instrument: "sweep-pad", pan: 0, level: -9, reverb: 0.55, filter: sweep(8, 800, 4500, END_BAR),
      notes: humanize(PAD, {seed: 8403, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Pizzicato", instrument: "pizzicato", pan: -0.05, level: -5, reverb: 0.35, notes: humanize(PIZZ, {seed: 8404, timing: 0.015, vel: 0.08, length: 0.03, rubato: 0.02})},
  ],
});
