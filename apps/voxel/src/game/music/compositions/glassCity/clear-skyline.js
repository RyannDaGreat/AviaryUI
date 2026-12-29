/**
 * "Clear Skyline": an original bright piece for the glass city (day pool), about 2:25. E major, 80 BPM, 4/4.
 * Character: clear, bright, crystalline. A crystal pad-bell picks eighth-note arpeggios with a ping-pong dotted-eighth echo (light bouncing
 * between glass towers); synth strings hold the chords, their filter opening over the intro like the sun rising onto the glass; a celesta sings
 * the tune; in B a flute takes over and the arpeggios rest (a breath of open air); a fretless bass keeps the roots round and soft.
 * Plain major, one chord a bar (E B C#m A F#m G#m), so it moves like a city but never rubs; full cadences B - E, a plagal A - E at the end.
 *
 * The motif (celesta): G# B, a leap to the high E, stepping down from D#; A' answers it to a full close, B (flute) climbs the same shape
 * through A B G#m C#m, A'' is the tune again, C turns it upside down (falling from E6) and closes; the coda rings on E.
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11, A' 12-19, B 20-27, A'' 28-35, C 36-43, coda 44-47.
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
/** Beats each held note stops before the next chord, so the humanised tails never reach into the next harmony. */
const TAIL_GAP = 0.3;
const PITCH_CLASS = {C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, B: 11};

/** Per chord: the bass, the synth-strings triad (E3-D#4 region) and the triad's names for the arpeggio. */
const CHORD = {
  E: {bass: "E2", triad: ["E3", "G#3", "B3"], tones: ["E", "G#", "B"]}, B: {bass: "B1", triad: ["D#3", "F#3", "B3"], tones: ["B", "D#", "F#"]},
  "C#m": {bass: "C#2", triad: ["E3", "G#3", "C#4"], tones: ["C#", "E", "G#"]}, A: {bass: "A1", triad: ["E3", "A3", "C#4"], tones: ["A", "C#", "E"]},
  "F#m": {bass: "F#2", triad: ["F#3", "A3", "C#4"], tones: ["F#", "A", "C#"]}, "G#m": {bass: "G#1", triad: ["D#3", "G#3", "B3"], tones: ["G#", "B", "D#"]},
};
const SECTIONS = [
  ["intro", ["E", "E", "A", "B"]],
  ["A", ["E", "B", "C#m", "A", "E", "B", "A", "B"]],
  ["A'", ["E", "B", "C#m", "A", "F#m", "B", "E", "E"]],
  ["B", ["A", "B", "G#m", "C#m", "A", "F#m", "B", "B"]],
  ["A''", ["E", "B", "C#m", "A", "E", "B", "A", "B"]],
  ["C", ["C#m", "A", "E", "B", "C#m", "A", "B", "E"]],
  ["coda", ["A", "E", "E", "E"]],
];
const CHORDS = SECTIONS.flatMap(([, list]) => list);
const START = Object.fromEntries(SECTIONS.map(([name], i) => [name, SECTIONS.slice(0, i).reduce((sum, [, list]) => sum + list.length, 0)]));
const END_BAR = CHORDS.length;
/** The arpeggio's lowest note (the crystal sits under the tune) and its order over the four chord tones, one per eighth note. */
const ARP_FLOOR = pitch("E4"), ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 3];

/** The tunes, one list of [name, beat in bar, length] per bar. */
const TUNE_A = [
  [["G#5", 0, 1.5], ["B5", 1.5, 0.5], ["E6", 2, 2]], [["D#6", 0, 1], ["C#6", 1, 1], ["B5", 2, 2]],
  [["G#5", 0, 1.5], ["E5", 1.5, 0.5], ["C#6", 2, 1], ["B5", 3, 1]], [["A5", 0, 2], ["E5", 2, 0.75]],
  [["B5", 0, 1.5], ["G#5", 1.5, 0.5], ["E5", 2, 2]], [["F#5", 0, 1], ["B5", 1, 1], ["D#6", 2, 2]],
  [["C#6", 0, 1.5], ["B5", 1.5, 0.5], ["A5", 2, 1], ["G#5", 3, 1]], [["F#5", 0, 2.5]],
];
const TUNE_A2_END = [
  [["A5", 0, 1.5], ["C#6", 1.5, 0.5], ["A5", 2, 1], ["F#5", 3, 1]], [["D#6", 0, 1.5], ["C#6", 1.5, 0.5], ["B5", 2, 1], ["A5", 3, 1]],
  [["G#5", 0, 3], ["F#5", 3, 1]], [["E5", 0, 3]],
];
const TUNE_B = [
  [["E5", 0, 1], ["A5", 1, 1], ["C#6", 2, 2]], [["B5", 0, 1.5], ["A5", 1.5, 0.5], ["F#5", 2, 1]],
  [["G#5", 0, 1], ["B5", 1, 1], ["D#6", 2, 2]], [["E6", 0, 1.5], ["D#6", 1.5, 0.5], ["C#6", 2, 1]],
  [["C#6", 0, 1], ["B5", 1, 1], ["A5", 2, 1], ["E5", 3, 1]], [["F#5", 0, 1.5], ["G#5", 1.5, 0.5], ["A5", 2, 2]],
  [["B5", 0, 2], ["C#6", 2, 1], ["D#6", 3, 1]], [["D#6", 0, 2], ["B5", 2, 0.75]],
];
const TUNE_C = [
  [["E6", 0, 2], ["C#6", 2, 1], ["B5", 3, 1]], [["C#6", 0, 1.5], ["B5", 1.5, 0.5], ["A5", 2, 2]],
  [["G#5", 0, 1], ["B5", 1, 1], ["E6", 2, 2]], [["D#6", 0, 2], ["B5", 2, 0.75]],
  [["C#6", 0, 1.5], ["D#6", 1.5, 0.5], ["E6", 2, 2]], [["E6", 0, 1], ["C#6", 1, 1], ["A5", 2, 2]],
  [["B5", 0, 1.5], ["A5", 1.5, 0.5], ["F#5", 2, 1], ["D#5", 3, 1]], [["E5", 0, 3]],
];
const TUNE_CODA = [[["A5", 0, 2], ["C#6", 2, 2]], [["B5", 0, 1], ["G#5", 1, 1], ["E6", 2, 9.6]], [], []];

/** Pure function. Notes of a tune written per bar, starting at a bar. @example bars(2, [[["E5", 0, 3]]], 0.5)[0].beat // 8 */
const bars = (startBar, perBar, vel) => perBar.flatMap((items, i) => line(at(startBar + i), items, vel));

/**
 * Pure function. The lowest `count` MIDI notes at or above `floor` whose pitch class is one of the names.
 * @example tonesFrom(["E", "G#", "B"], 64, 4) // [64, 68, 71, 76]
 */
const tonesFrom = (names, floor, count) => {
  const pcs = names.map(n => PITCH_CLASS[n]), out = [];
  for (let p = floor; out.length < count; p++) if (pcs.includes(p % 12)) out.push(p);
  return out;
};

/** The crystal arpeggio: eighth notes over every bar outside B and the coda's last three bars. */
const arpeggio = CHORDS.flatMap((name, bar) => {
  if ((bar >= START.B && bar < START["A''"]) || bar > START.coda) return [];
  const tones = tonesFrom(CHORD[name].tones, ARP_FLOOR, 4);
  return ARP_ORDER.map((k, i) => ({beat: at(bar, i / 2), dur: 0.5, pitch: tones[k], vel: i % 2 ? 0.24 : 0.3}));
});
const strings = CHORDS.map((name, bar) => CHORD[name].triad.map(n => ({beat: at(bar), dur: BAR - TAIL_GAP, pitch: pitch(n), vel: 0.3}))).flat();
const bass = CHORDS.map((name, bar) => ({beat: at(bar), dur: BAR - TAIL_GAP, pitch: pitch(CHORD[name].bass), vel: 0.38}));

const celesta = [
  ...bars(START.A, TUNE_A, 0.5),
  ...bars(START["A'"], [...TUNE_A.slice(0, 4), ...TUNE_A2_END], 0.52),
  ...bars(START["A''"], TUNE_A, 0.56),
  ...bars(START.C, TUNE_C, 0.58),
  ...bars(START.coda, TUNE_CODA, 0.46),
];
const flute = bars(START.B, TUNE_B, 0.48);

export const SONG = validateSong({
  id: "glassCity/clear-skyline", title: "Clear Skyline", theme: "glassCity", pool: "day", moods: ["day"], room: "hall",
  bpm: 80, beatsPerBar: BAR, key: {tonic: "E", mode: "major"},
  form: SECTIONS.map(([name, list]) => ({name, beat: at(START[name]), bars: list.length})),
  tracks: [
    {name: "Celesta", instrument: "celesta", pan: 0.1, level: 0, reverb: 0.4, notes: humanize(celesta, {seed: 1301, timing: 0.02, vel: 0.08, length: 0.03, rubato: 0.03})},
    {name: "Flute", instrument: "flute", pan: -0.2, level: -2, reverb: 0.4, notes: humanize(flute, {seed: 1302, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.04})},
    // A ping-pong dotted-eighth echo: each glassy note comes back from the other side, like light bouncing between glass towers.
    {name: "Crystal", instrument: "crystal", pan: 0.3, level: -6, reverb: 0.4, delay: {send: 0.3, beats: 0.75, feedback: 0.35},
      notes: humanize(arpeggio, {seed: 1303, timing: 0.015, vel: 0.1, length: 0.02, rubato: 0})},
    // The filter opens across the intro (sunrise onto the glass), dips for the airy B part, and opens fully for C.
    {name: "Synth strings", instrument: "synth-strings", pan: 0, level: -7, reverb: 0.5,
      filter: [[at(0), 500], [at(START.A), 3500], [at(START.B), 2200], [at(START["A''"]), 3500], [at(START.C), 6000], [at(END_BAR), 2500]],
      notes: humanize(strings, {seed: 1304, timing: 0.02, vel: 0.05, length: 0.01, rubato: 0})},
    {name: "Fretless bass", instrument: "fretless-bass", pan: 0, level: -4, reverb: 0.3, notes: humanize(bass, {seed: 1305, timing: 0.02, vel: 0.06, length: 0.01, rubato: 0})},
  ],
});
