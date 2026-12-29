/**
 * "Lantern Hall": an original patient piece for caves at night, about 2:30. B dorian, 63 BPM, 4/4.
 * Character: dripping, glassy, patient; a lantern in a big dark hall. A soft piano plays a short motif with long silences after it (a little tape
 * wobble gives it the worn, nostalgic sway of an old cassette), a warm pad breathes the chords in under a slowly opening filter, a cello holds the
 * roots low, and in B an ocarina sings with a dotted-quarter echo, like a voice carrying through the hall. B dorian because its raised sixth
 * (G#, heard in the E major chord) keeps the minor key warm instead of sad; plain triads, cadences F#m - Bm and E - Bm.
 *
 * The motif (piano): F# B C# D, a rise that stops on the minor third; it is answered from E falling to A, rises again over E, and settles on F#.
 * A' starts it a fourth higher; B (ocarina) sings a longer line over D A E F#m; A'' brings the motif back; the coda closes E - Bm.
 *
 * Form (bars of 4 beats): intro 0-3 (pad and cello), A 4-11, A' 12-19, B 20-27 (ocarina), A'' 28-35, coda 36-39 (the last Bm rings).
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, roll} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 40;
/** Beats each held note stops before the next chord, so the humanised tails never reach into the next harmony. */
const TAIL_GAP = 0.3;
const PITCH_CLASS = {C: 0, "C#": 1, D: 2, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, B: 11};

/** The chords as [first bar, bars, name]. */
const CHORDS = [
  [0, 4, "Bm"],
  [4, 2, "Bm"], [6, 2, "A"], [8, 2, "E"], [10, 2, "F#m"],
  [12, 2, "Bm"], [14, 2, "D"], [16, 2, "E"], [18, 2, "Bm"],
  [20, 2, "D"], [22, 2, "A"], [24, 2, "E"], [26, 2, "F#m"],
  [28, 2, "Bm"], [30, 2, "A"], [32, 2, "E"], [34, 2, "Bm"],
  [36, 2, "E"], [38, 2, "Bm"],
];
/** Per chord: the cello root, the pad triad (G#3-F#4) and the triad's names for the piano's left hand. */
const ROOT = {Bm: "B2", A: "A2", E: "E2", "F#m": "F#2", D: "D2"};
const PAD = {Bm: ["B3", "D4", "F#4"], A: ["A3", "C#4", "E4"], E: ["G#3", "B3", "E4"], "F#m": ["A3", "C#4", "F#4"], D: ["A3", "D4", "F#4"]};
const TONES = {Bm: ["B", "D", "F#"], A: ["A", "C#", "E"], E: ["E", "G#", "B"], "F#m": ["F#", "A", "C#"], D: ["D", "F#", "A"]};
/** The piano's left hand: a slow roll of three chord tones from E3 up (a fourth or more above every cello root, so the low end stays clear). */
const LEFT_FLOOR = pitch("E3"), ROLL_SPREAD = 0.4;

/** Pure function. Notes of a line written as [name, beat offset, length] placed at a bar. @example phrase(4, [["F#4", 0, 1.5]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. One held note per name for every chord in the bars [from, to). @example held(PAD, 0, 4, 0.3).length // 3 */
const held = (voicing, from, to, vel) => CHORDS.filter(([bar]) => bar >= from && bar < to)
  .flatMap(([bar, bars, name]) => voicing[name].map(n => ({beat: at(bar), dur: bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

/**
 * Pure function. The lowest `count` MIDI notes at or above `floor` whose pitch class is one of the names.
 * @example tonesFrom(["B", "D", "F#"], 52, 3) // [54, 59, 62]
 */
const tonesFrom = (names, floor, count) => {
  const pcs = names.map(n => PITCH_CLASS[n]), out = [];
  for (let p = floor; out.length < count; p++) if (pcs.includes(p % 12)) out.push(p);
  return out;
};

const MOTIF_A = [["F#4", 0, 1.5], ["B4", 1.5, 1], ["C#5", 2.5, 0.5], ["D5", 3, 3],
  ["E5", 8, 1.5], ["C#5", 9.5, 1], ["A4", 10.5, 3.5]];
const rightHand = [
  ...phrase(4, [...MOTIF_A,
    ["G#4", 16, 1], ["B4", 17, 1], ["E5", 18, 2], ["F#5", 20, 1], ["E5", 21, 2],
    ["C#5", 24, 2], ["A4", 26, 1], ["F#4", 27, 3]], 0.42),
  ...phrase(12, [["B4", 0, 1.5], ["D5", 1.5, 1], ["E5", 2.5, 0.5], ["F#5", 3, 3],
    ["E5", 8, 1], ["D5", 9, 1], ["A4", 10, 4],
    ["G#4", 16, 1.5], ["B4", 17.5, 0.5], ["E5", 18, 1.5], ["C#5", 20, 2], ["B4", 22, 1.5],
    ["D5", 24, 1], ["C#5", 25, 1], ["B4", 26, 5]], 0.44),
  ...phrase(28, [...MOTIF_A,
    ["G#4", 16, 1], ["B4", 17, 1], ["E5", 18, 4],
    ["D5", 24, 2], ["B4", 26, 4]], 0.4),
  ...phrase(36, [["G#4", 0, 2], ["B4", 2, 2], ["E5", 4, 3], ["F#4", 8, 1], ["B4", 9, 6.6]], 0.36),
];
/** The left hand: a soft roll at the start of every chord from bar 4 (the intro is pad and cello alone). */
const leftHand = CHORDS.filter(([bar]) => bar >= 4).flatMap(([bar, bars, name]) =>
  roll(at(bar), tonesFrom(TONES[name], LEFT_FLOOR, 3), bars * BAR - TAIL_GAP, ROLL_SPREAD, 0.26));

const ocarina = phrase(20, [
  ["F#5", 0, 2], ["E5", 2, 1], ["D5", 3, 1], ["A4", 4, 2.5],
  ["C#5", 8, 1.5], ["E5", 9.5, 0.5], ["A5", 10, 2], ["G#5", 12, 1], ["E5", 13, 2],
  ["B4", 16, 1], ["E5", 17, 1], ["G#5", 18, 2], ["F#5", 20, 1.5], ["E5", 21.5, 0.5], ["B4", 22, 1.5],
  ["C#5", 24, 3], ["B4", 27, 0.5], ["A4", 27.5, 0.5], ["F#4", 28, 3],
], 0.46);

const cello = CHORDS.map(([bar, bars, name]) => ({beat: at(bar), dur: bars * BAR - TAIL_GAP, pitch: pitch(ROOT[name]), vel: 0.32}));

export const SONG = validateSong({
  id: "cave/lantern-hall", title: "Lantern Hall", theme: "cave", pool: "night", moods: [], room: "cave",
  bpm: 63, beatsPerBar: BAR, key: {tonic: "B", mode: "dorian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A'", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "A''", beat: at(28), bars: 8}, {name: "coda", beat: at(36), bars: END_BAR - 36}],
  tracks: [
    // Tape wobble on the piano: the worn, slightly swaying pitch of an old cassette, which makes the sparse motif feel remembered.
    {name: "Piano", instrument: "piano", pan: -0.1, level: 0, reverb: 0.45, wobble: 0.25,
      notes: humanize([...rightHand, ...leftHand], {seed: 1401, timing: 0.04, vel: 0.12, length: 0.04, rubato: 0.06})},
    // A dotted-quarter echo: the ocarina carries through the hall and comes back off the far wall.
    {name: "Ocarina", instrument: "ocarina", pan: 0.2, level: -2, reverb: 0.45, delay: {send: 0.25, beats: 1.5, feedback: 0.35},
      notes: humanize(ocarina, {seed: 1402, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.05})},
    // The pad's filter opens slowly over the intro and A (the lantern being lit) and closes again for the coda.
    {name: "Warm pad", instrument: "warm-pad", pan: 0.1, level: -9, reverb: 0.55,
      filter: [[at(0), 400], [at(12), 2200], [at(28), 2600], [at(END_BAR), 600]],
      notes: humanize(held(PAD, 0, END_BAR, 0.3), {seed: 1403, timing: 0.03, vel: 0.05, length: 0.01, rubato: 0})},
    {name: "Cello", instrument: "cello", pan: -0.2, level: -5, reverb: 0.4, notes: humanize(cello, {seed: 1404, timing: 0.02, vel: 0.05, length: 0.01, rubato: 0})},
  ],
});
