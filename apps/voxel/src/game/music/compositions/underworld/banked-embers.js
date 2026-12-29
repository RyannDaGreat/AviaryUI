/**
 * "Banked Embers": an original slow piece for the underworld at night, about 2:40. A minor, 48 BPM, 3/4.
 * Character: heat and stone at rest; heavy and slow but in tune. Low piano octaves toll each chord like a stone bell, a choir hums the triads,
 * an atmosphere pad breathes in and out (its filter opening and closing like embers when air reaches them), a bassoon carries a dark tune low,
 * a clarinet answers it in the relative major and then sings above it, and a tubular bell rings on the tonic with a one-bar echo down the halls.
 * A minor with its major dominant (E - Am) for real cadences; the rest is the natural minor and its relative major (C, G, F), all plain triads.
 * 3/4 at a very slow tempo gives a swaying, sleepy weight that is different from the 4/4 of the day piece (Basalt Forge).
 *
 * The motif: a rise A - C - E and a step down; A' starts it from E and closes on a full cadence; B (clarinet) turns it into C major and rises
 * to F5; A'' puts the bassoon tune under a slow clarinet descant; the coda is a plagal Dm - Am.
 *
 * Form (bars of 3 beats): intro 0-3, A 4-11 (bassoon, half cadence), A' 12-19 (bassoon, full cadence), B 20-27 (clarinet), A'' 28-35 (both),
 * coda 36-41 (the last Am rings). Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 3;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 42;
/** Beats each held chord note stops before the next chord, so the humanised tails never reach into the next harmony. */
const TAIL_GAP = 0.3;

/** The chords as [first bar, bars, name]. */
const CHORDS = [
  [0, 4, "Am"],
  [4, 2, "Am"], [6, 2, "F"], [8, 2, "Dm"], [10, 2, "E"],
  [12, 2, "Am"], [14, 2, "F"], [16, 1, "Dm"], [17, 1, "E"], [18, 2, "Am"],
  [20, 2, "C"], [22, 2, "G"], [24, 2, "F"], [26, 2, "E"],
  [28, 2, "Am"], [30, 2, "Dm"], [32, 1, "F"], [33, 1, "E"], [34, 2, "Am"],
  [36, 2, "Dm"], [38, 4, "Am"],
];
/** Per chord: the piano's low root, the choir triad (E3 and up, clear of the low end) and the ember pad's fifth. */
const ROOT = {Am: "A1", F: "F1", Dm: "D2", E: "E1", C: "C2", G: "G1"};
const CHOIR = {Am: ["E3", "A3", "C4"], F: ["F3", "A3", "C4"], Dm: ["F3", "A3", "D4"], E: ["E3", "G#3", "B3"], C: ["E3", "G3", "C4"], G: ["D3", "G3", "B3"]};
const EMBER = {Am: ["A4", "E5"], F: ["F4", "C5"], Dm: ["D4", "A4"], E: ["E4", "B4"], C: ["C5", "G5"], G: ["G4", "D5"]};
/** Bars where the tubular bell rings (all on A minor, the bell's A4 is a chord tone there). */
const BELL_BARS = [0, 4, 12, 28, 38];

/** Pure function. Notes of a line written as [name, beat offset, length] placed at a bar. @example phrase(4, [["A3", 0, 2]], 0.5)[0].beat // 12 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. One held note per name for every chord in the bars [from, to). @example held(CHOIR, 0, 4, 0.3).length // 3 */
const held = (voicing, from, to, vel) => CHORDS.filter(([bar]) => bar >= from && bar < to)
  .flatMap(([bar, bars, name]) => voicing[name].map(n => ({beat: at(bar), dur: bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

/** The piano toll: on each chord's first bar the root in two octaves, on its other bars the upper octave alone, softer. */
const toll = CHORDS.flatMap(([bar, bars, name]) => Array.from({length: bars}, (_, k) => {
  const low = pitch(ROOT[name]), dur = BAR - TAIL_GAP;
  return k === 0 ? [{beat: at(bar), dur, pitch: low, vel: 0.42}, {beat: at(bar), dur, pitch: low + 12, vel: 0.36}] : [{beat: at(bar + k), dur, pitch: low + 12, vel: 0.26}];
}).flat());

const bassoon = [
  ...phrase(4, [["A3", 0, 2], ["C4", 2, 1], ["E4", 3, 2], ["D4", 5, 1],
    ["C4", 6, 3], ["A3", 9, 1.5], ["G3", 10.5, 0.5], ["F3", 11, 1],
    ["F3", 12, 1], ["A3", 13, 1], ["D4", 14, 1], ["F4", 15, 2], ["E4", 17, 1],
    ["B3", 18, 3], ["G#3", 21, 1], ["A3", 22, 0.5], ["B3", 22.5, 0.5]], 0.5),
  ...phrase(12, [["E4", 0, 2], ["A4", 2, 1], ["G4", 3, 1], ["E4", 4, 1],
    ["F4", 6, 2], ["E4", 8, 0.5], ["D4", 8.5, 0.5], ["C4", 9, 2],
    ["D4", 12, 1.5], ["E4", 13.5, 0.5], ["F4", 14, 1],
    ["E4", 15, 2], ["D4", 17, 1],
    ["C4", 18, 1], ["B3", 19, 1], ["A3", 20, 3]], 0.52),
  ...phrase(28, [["A3", 0, 2], ["C4", 2, 1], ["E4", 3, 2], ["D4", 5, 1],
    ["F4", 6, 2], ["E4", 8, 1], ["D4", 9, 2],
    ["C4", 12, 2], ["A3", 14, 1],
    ["B3", 15, 2], ["G#3", 17, 1],
    ["A3", 18, 4.5]], 0.48),
  ...phrase(36, [["F4", 0, 2], ["E4", 2, 1], ["D4", 3, 3],
    ["C4", 6, 2], ["B3", 8, 1], ["A3", 9, 8.6]], 0.44),
];

const clarinet = [
  ...phrase(20, [["G4", 0, 2], ["E4", 2, 1], ["C5", 3, 2],
    ["D5", 6, 2], ["B4", 8, 1], ["G4", 9, 2],
    ["A4", 12, 2], ["C5", 14, 1], ["F5", 15, 2],
    ["E5", 18, 1.5], ["D5", 19.5, 0.5], ["B4", 20, 1], ["G#4", 21, 2]], 0.5),
  ...phrase(28, [["E5", 0, 3], ["C5", 3, 2],
    ["A4", 6, 2], ["F5", 9, 2],
    ["C5", 12, 2],
    ["B4", 15, 1.5], ["D5", 16.5, 1.5],
    ["C5", 18, 2], ["B4", 20, 1], ["A4", 21, 2.5]], 0.42),
  ...phrase(36, [["A4", 0, 4.5], ["C5", 6, 3], ["A4", 9, 8.6]], 0.36),
];

const bell = BELL_BARS.map(bar => ({beat: at(bar), dur: 2 * BAR, pitch: pitch("A4"), vel: 0.3}));

export const SONG = validateSong({
  id: "underworld/banked-embers", title: "Banked Embers", theme: "underworld", pool: "night", moods: [], room: "cave",
  bpm: 48, beatsPerBar: BAR, key: {tonic: "A", mode: "minor"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A'", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "A''", beat: at(28), bars: 8}, {name: "coda", beat: at(36), bars: END_BAR - 36}],
  tracks: [
    {name: "Clarinet", instrument: "clarinet", pan: 0.2, level: -1, reverb: 0.4, notes: humanize(clarinet, {seed: 1001, timing: 0.04, vel: 0.08, length: 0.03, rubato: 0.06})},
    {name: "Bassoon", instrument: "bassoon", pan: -0.15, level: 0, reverb: 0.4, notes: humanize(bassoon, {seed: 1002, timing: 0.04, vel: 0.08, length: 0.03, rubato: 0.06})},
    {name: "Choir", instrument: "voice-oohs", pan: 0, level: -8, reverb: 0.55, notes: humanize(held(CHOIR, 0, END_BAR, 0.3), {seed: 1003, timing: 0.03, vel: 0.05, length: 0.01, rubato: 0})},
    // The filter breathes: it opens over a section and closes again, like embers glowing when a draught reaches them.
    {name: "Ember pad", instrument: "atmosphere", pan: 0.3, level: -12, reverb: 0.6,
      filter: [[at(0), 500], [at(8), 1600], [at(16), 600], [at(24), 1800], [at(32), 700], [at(38), 1400], [at(END_BAR), 400]],
      notes: humanize(held(EMBER, 0, END_BAR, 0.28), {seed: 1004, timing: 0.05, vel: 0.06, length: 0.01, rubato: 0})},
    {name: "Stone bell piano", instrument: "piano", pan: -0.05, level: -3, reverb: 0.45, notes: humanize(toll, {seed: 1005, timing: 0.02, vel: 0.08, length: 0.02, rubato: 0.03})},
    // A one-bar echo: the bell answers itself from further down the halls, quieter and darker each time.
    {name: "Tubular bell", instrument: "tubular-bells", pan: 0.35, level: -10, reverb: 0.6, delay: {send: 0.3, beats: BAR, feedback: 0.35},
      notes: humanize(bell, {seed: 1006, timing: 0.02, vel: 0.08, length: 0.02, rubato: 0})},
  ],
});
