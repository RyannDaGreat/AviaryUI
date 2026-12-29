/**
 * "Starlight Ladder": an original night piece for the sky (about 2:50). E dorian, 58 BPM, 4/4, room "open".
 * Character: high, clear and cold, a night above the clouds. An electric piano climbs each chord as a quick five-rung arpeggio (root, fifth, octave,
 * tenth, twelfth) and lets the rungs ring, with a slow tape sway: the ladder of the title. A pan flute sings above it with a one-beat echo that answers
 * from far off; a halo pad holds the triads under a filter that opens and closes like a slow breath. No bass instrument: the lowest note is the
 * electric piano's soft root. Dorian, not minor: the A major chord (IV, its C# the raised sixth) is the starlit colour; B major (V, its D# a leading
 * tone) gives the authentic cadences, and the coda ends plagal (A - Em).
 *
 * The motif: a climb E - F# - G - B and a fall back to F# (bars 4-5); it climbs again from the A chord to C#; B (bars 20-27) sinks low and slow;
 * A'' brings the climb back; the coda plays the climb once more and holds the tonic.
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11 (half cadence on B), A' 12-19 (full cadence B - Em), B 20-27 (lower, calmer), A'' 28-35 (full cadence),
 * coda 36-39 (plagal, the last Em rings).
 *
 * Clash rules kept by hand: the pad holds plain triads; every flute note of a beat or longer is a chord tone or a whole step from every chord tone;
 * arpeggio notes are chord tones that stop at the bar line; only the electric piano's root sounds under C3. Original: motif and chord order written here.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 40;
/** The last chord rings this many beats past the final bar line. */
const RING_BEATS = 6;
/** The ladder's last root outlasts everything by this much, so the final sound is the tonic. */
const ROOT_LAST_BEATS = 2;

/** Chord name -> [ladder root, third in semitones, pad triad]. */
const CHORD = {
  Em: ["E3", 3, ["G3", "B3", "E4"]], D: ["D3", 4, ["F#3", "A3", "D4"]], A: ["A2", 4, ["A3", "C#4", "E4"]],
  G: ["G2", 4, ["G3", "B3", "D4"]], B: ["B2", 4, ["F#3", "B3", "D#4"]], "F#m": ["F#2", 3, ["F#3", "A3", "C#4"]],
};
/** One chord per bar, from bar 0. */
const BARS = [
  "Em", "A", "Em", "A",                             // intro
  "Em", "D", "A", "Em", "G", "D", "A", "B",         // A
  "Em", "D", "A", "Em", "G", "A", "B", "Em",        // A'
  "G", "D", "A", "F#m", "G", "D", "A", "A",         // B
  "Em", "D", "A", "Em", "G", "A", "B", "Em",        // A''
  "A", "Em", "A", "Em",                             // coda
];

/** Pure function. A phrase placed at a bar. @example phrase(4, [["E5", 0, 1]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);
/** Pure function. A list of [bar offset, items] placed from a bar. @example placed([[0, [["E5", 0, 1]]]], 4, 0.5)[0].beat // 16 */
const placed = (list, bar, vel) => list.flatMap(([offset, items]) => phrase(bar + offset, items, vel));

/** The climb (four bars over Em - D - A - Em). */
const CLIMB = [
  [0, [["E5", 0, 1], ["F#5", 1, 0.5], ["G5", 1.5, 0.5], ["B5", 2, 2]]],
  [1, [["A5", 0, 1.5], ["G5", 1.5, 0.5], ["F#5", 2, 1]]],
  [2, [["E5", 0, 1], ["F#5", 1, 0.5], ["A5", 1.5, 0.5], ["C#6", 2, 2]]],
  [3, [["B5", 0, 3]]],
];
/** A' and A'': the climb, then a turn over G - A - B home to Em. */
const A_PRIME = [
  ...CLIMB,
  [4, [["D6", 0, 1], ["B5", 1, 1], ["G5", 2, 1.5], ["A5", 3.5, 0.5]]],
  [5, [["C#6", 0, 1.5], ["B5", 1.5, 0.5], ["A5", 2, 2]]],
  [6, [["F#5", 0, 1], ["B5", 1, 1], ["D#6", 2, 1], ["C#6", 3, 0.5], ["B5", 3.5, 0.5]]],
  [7, [["G5", 0, 1.5], ["F#5", 1.5, 0.5], ["E5", 2, 2]]],
];

const FLUTE = [
  ...placed(CLIMB, 4, 0.48),
  ...phrase(8, [["D6", 0, 1], ["B5", 1, 1], ["G5", 2, 1], ["A5", 3, 0.5], ["B5", 3.5, 0.5]], 0.5),
  ...phrase(9, [["A5", 0, 1.5], ["F#5", 1.5, 0.5], ["D5", 2, 1]], 0.46),
  ...phrase(10, [["E5", 0, 1], ["A5", 1, 1], ["C#6", 2, 1], ["B5", 3, 1]], 0.48),
  ...phrase(11, [["F#5", 0, 1], ["D#5", 1, 1], ["B4", 2, 1]], 0.44),
  ...placed(A_PRIME, 12, 0.5),
  // B: lower and slower, the ladder seen from below
  ...phrase(20, [["B4", 1, 1], ["D5", 2, 2]], 0.42),
  ...phrase(21, [["F#5", 0, 3]], 0.42),
  ...phrase(22, [["E5", 0, 1], ["C#5", 1, 1], ["A4", 2, 2]], 0.4),
  ...phrase(23, [["C#5", 0, 3]], 0.4),
  ...phrase(24, [["D5", 0, 1], ["G5", 1, 1], ["B5", 2, 2]], 0.44),
  ...phrase(25, [["A5", 0, 3]], 0.44),
  ...phrase(26, [["C#6", 0, 1.5], ["B5", 1.5, 0.5], ["A5", 2, 1], ["E5", 3, 1]], 0.46),
  ...phrase(27, [["E5", 0, 2]], 0.4),
  ...placed(A_PRIME, 28, 0.46),
  // coda: one more climb, then the tonic held
  ...phrase(36, [["E5", 0, 1], ["F#5", 1, 0.5], ["A5", 1.5, 0.5], ["C#6", 2, 2]], 0.4),
  ...phrase(37, [["B5", 0, 4]], 0.36),
  ...phrase(38, [["A5", 0, 2], ["E5", 2, 2]], 0.32),
  ...phrase(39, [["E5", 0, BAR + RING_BEATS]], 0.3),
];

/** The ladder: [beat, interval above the root ("tenth" = the chord's third an octave up)]; each rung rings to the bar line. */
const RUNGS = [[0, 0], [0.5, 7], [1, 12], [1.5, "tenth"], [2, 19]];
const LADDER = BARS.flatMap((name, bar) => {
  const [root, third] = CHORD[name], last = bar === END_BAR - 1;
  return RUNGS.map(([beat, iv], k) => ({
    beat: at(bar, beat), dur: BAR - beat + (last ? RING_BEATS + (iv === 0 ? ROOT_LAST_BEATS : 0) : 0),
    pitch: pitch(root) + (iv === "tenth" ? 12 + third : iv), vel: 0.34 - k * 0.03,
  }));
});

const PAD = BARS.flatMap((name, bar) => CHORD[name][2].map(n => ({beat: at(bar), dur: bar === END_BAR - 1 ? BAR + RING_BEATS : BAR, pitch: pitch(n), vel: 0.32})));

export const SONG = validateSong({
  id: "sky/starlight-ladder", title: "Starlight Ladder", theme: "sky", pool: "night", moods: ["night"], room: "open",
  bpm: 58, beatsPerBar: BAR, key: {tonic: "E", mode: "dorian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A'", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "A''", beat: at(28), bars: 8}, {name: "coda", beat: at(36), bars: END_BAR - 36}],
  tracks: [
    // a one-beat echo, darker each time and swapping sides: the flute answered from across the empty sky
    {name: "Pan flute", instrument: "pan-flute", pan: 0.15, level: 0, reverb: 0.45, delay: {send: 0.3, beats: 1, feedback: 0.35},
      notes: humanize(FLUTE, {seed: 5801, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.06})},
    // a gentle tape sway on the rungs: starlight shimmering through cold air
    {name: "Electric piano", instrument: "electric-piano", pan: -0.2, level: -3, reverb: 0.5, wobble: 0.25,
      notes: humanize(LADDER, {seed: 5802, timing: 0.02, vel: 0.08, length: 0, rubato: 0.03})},
    // the halo pad breathes: its filter opens over each eight bars and closes again, slower than any phrase
    {name: "Halo pad", instrument: "halo-pad", pan: 0, level: -9, reverb: 0.65,
      filter: [[0, 400], [at(8), 2400], [at(12), 900], [at(20), 2800], [at(28), 1000], [at(34), 2400], [at(END_BAR), 500]],
      notes: humanize(PAD, {seed: 5803, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
