/**
 * "High Pass": an original day piece for the mountains (about 2:40). G major, 72 BPM, 4/4, room "open".
 * Character: a wide, sunny pass between peaks. A tin whistle carries the tune with a two-beat echo that comes back off the rock walls; a brass section
 * far away swells on each new chord (low-passed and wet, so it sounds a valley away); low strings hold the roots and fifths like the ground under it all.
 * In the middle a distant trumpet calls the motif at half speed while the whistle rests, like a horn heard from the next ridge. Slow harmony (often a
 * chord for two bars) and leaps of a fifth give the open feeling; different from the other mountain song (Thin Air: horn and sus chords in A mixolydian).
 *
 * The motif: up a fifth and a step back (G - D - C - B, bars 4-5), sequenced up a fourth over C (C - G - F - E); A' closes it with a full cadence D - G;
 * the trumpet plays it stretched in B; C lifts it an octave of excitement higher; the coda ends plagal (C - G).
 *
 * Form (bars of 4 beats): intro 0-3 (brass and low strings), A 4-11 (half cadence on D), A' 12-19 (full cadence), B 20-27 (trumpet, augmented motif),
 * A'' 28-35 (full cadence), C 36-43 (the climb, ends on D), coda 44-47 (plagal, the last G rings).
 *
 * Clash rules kept by hand: brass and strings hold plain chord tones; every melody note of a beat or longer is a chord tone or a whole step from every
 * chord tone; only the low strings sound under C3. Original: motif and chord order written here.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 48;
/** The last chord rings this many beats past the final bar line. */
const RING_BEATS = 6;
/** Held chords stop this many beats before the next chord, so no humanised tail rings into the new harmony. */
const TAIL_GAP = 0.25;

/** Chord name -> [low string root, brass triad]. */
const CHORD = {
  G: ["G2", ["G3", "B3", "D4"]], C: ["C2", ["G3", "C4", "E4"]], Em: ["E2", ["G3", "B3", "E4"]], D: ["D2", ["F#3", "A3", "D4"]], Am: ["A2", ["A3", "C4", "E4"]],
};
/** One chord per bar, from bar 0. */
const BARS = [
  "G", "G", "C", "D",                               // intro
  "G", "G", "C", "C", "Em", "D", "C", "D",          // A
  "G", "G", "C", "Am", "Em", "C", "D", "G",         // A'
  "Em", "Em", "C", "C", "G", "G", "Am", "D",        // B
  "G", "G", "C", "Am", "Em", "C", "D", "G",         // A''
  "C", "G", "Am", "Em", "C", "G", "D", "D",         // C
  "C", "G", "C", "G",                               // coda
];

/** Pure function. A phrase placed at a bar. @example phrase(4, [["G5", 0, 1]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);
/** Pure function. A list of [bar offset, items] placed from a bar. @example placed([[0, [["G5", 0, 1]]]], 4, 0.5)[0].beat // 16 */
const placed = (list, bar, vel) => list.flatMap(([offset, items]) => phrase(bar + offset, items, vel));

/** The motif and its sequence up a fourth (four bars over G - G - C - C / Am). */
const MOTIF = [
  [0, [["G5", 0, 1], ["D6", 1, 2], ["C6", 3, 0.5], ["B5", 3.5, 0.5]]],
  [1, [["A5", 0, 1], ["B5", 1, 2]]],
  [2, [["C6", 0, 1], ["G6", 1, 2], ["F6", 3, 0.5], ["E6", 3.5, 0.5]]],
];
/** A' and A'': the motif, then a fall through Em and C to the cadence D - G. */
const A_PRIME = [
  ...MOTIF,
  [3, [["E6", 0, 1], ["C6", 1, 2]]],
  [4, [["B5", 0, 1.5], ["G5", 1.5, 0.5], ["E5", 2, 1], ["G5", 3, 1]]],
  [5, [["E5", 0, 1], ["G5", 1, 1], ["C6", 2, 2]]],
  [6, [["D6", 0, 1], ["C6", 1, 0.5], ["B5", 1.5, 0.5], ["A5", 2, 1], ["F#5", 3, 1]]],
  [7, [["G5", 0, 3]]],
];

const WHISTLE = [
  ...placed(MOTIF, 4, 0.5),
  ...phrase(7, [["D6", 0, 1], ["E6", 1, 2]], 0.48),
  ...phrase(8, [["B5", 0, 1.5], ["G5", 1.5, 0.5], ["E5", 2, 1], ["G5", 3, 1]], 0.48),
  ...phrase(9, [["F#5", 0, 1], ["A5", 1, 2]], 0.46),
  ...phrase(10, [["G5", 0, 1], ["E6", 1, 1.5], ["D6", 2.5, 0.5], ["C6", 3, 1]], 0.48),
  ...phrase(11, [["A5", 0, 3]], 0.44),
  ...placed(A_PRIME, 12, 0.5),
  ...placed(A_PRIME, 28, 0.52),
  // C: the climb, highest and fullest
  ...phrase(36, [["E6", 0, 1.5], ["D6", 1.5, 0.5], ["C6", 2, 1], ["G6", 3, 1]], 0.56),
  ...phrase(37, [["G6", 0, 1], ["D6", 1, 2]], 0.54),
  ...phrase(38, [["E6", 0, 1], ["C6", 1, 1], ["A5", 2, 2]], 0.52),
  ...phrase(39, [["B5", 0, 3]], 0.5),
  ...phrase(40, [["C6", 0, 1], ["E6", 1, 1], ["G6", 2, 2]], 0.56),
  ...phrase(41, [["D6", 0, 1.5], ["B5", 1.5, 0.5], ["G5", 2, 2]], 0.52),
  ...phrase(42, [["A5", 0, 1], ["D6", 1, 1], ["F#6", 2, 2]], 0.56),
  ...phrase(43, [["E6", 0, 1], ["D6", 1, 2]], 0.5),
  // coda: down to the tonic, plagal
  ...phrase(44, [["C6", 0, 2], ["E6", 2, 2]], 0.44),
  ...phrase(45, [["D6", 0, 3]], 0.42),
  ...phrase(46, [["E6", 0, 1], ["C6", 1, 1], ["G5", 2, 2]], 0.38),
  ...phrase(47, [["G5", 0, BAR + RING_BEATS]], 0.34),
];

/** The trumpet in B: the motif stretched to twice its length, an octave and a half lower, answered by its own sequence. */
const TRUMPET = [
  ...phrase(20, [["E4", 0, 2], ["B4", 2, 4], ["A4", 6, 1], ["G4", 7, 1]], 0.44),
  ...phrase(22, [["G4", 0, 2], ["E5", 2, 4], ["D5", 6, 1], ["C5", 7, 1]], 0.46),
  ...phrase(24, [["B4", 0, 2], ["D5", 2, 4], ["A4", 6, 1], ["B4", 7, 1]], 0.46),
  ...phrase(26, [["C5", 0, 2], ["E5", 2, 2], ["D5", 4, 2], ["A4", 6, 1.5]], 0.42),
];

/** Pure function. Spans of equal chords: [first bar, bars, name] for each run of the same chord. @example chordRuns(["G", "G", "C"]) // [[0, 2, "G"], [2, 1, "C"]] */
const chordRuns = bars => bars.reduce((runs, name, bar) => {
  const last = runs[runs.length - 1];
  if (last && last[2] === name) last[1]++;
  else runs.push([bar, 1, name]);
  return runs;
}, []);
const RUNS = chordRuns(BARS);

/** Pure function. One held note per pitch for each chord run (the last run rings). */
const heldRuns = (pitchesOf, vel) => RUNS.flatMap(([bar, bars, name]) => {
  const last = bar + bars === END_BAR;
  return pitchesOf(name).map(p => ({beat: at(bar), dur: bars * BAR + (last ? RING_BEATS : -TAIL_GAP), pitch: p, vel}));
});
const BRASS = heldRuns(name => CHORD[name][1].map(pitch), 0.36);
/** Low strings: root and fifth; the last root outlasts the rest by a beat so the final sound is the tonic. */
const LOW_STRINGS = heldRuns(name => [pitch(CHORD[name][0]), pitch(CHORD[name][0]) + 7], 0.36)
  .map((n, i, all) => (i === all.length - 2 ? {...n, dur: n.dur + 1} : n));

export const SONG = validateSong({
  id: "mountain/high-pass", title: "High Pass", theme: "mountain", pool: "day", moods: ["day"], room: "open",
  bpm: 72, beatsPerBar: BAR, key: {tonic: "G", mode: "major"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A'", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "A''", beat: at(28), bars: 8}, {name: "C", beat: at(36), bars: 8}, {name: "coda", beat: at(44), bars: END_BAR - 44}],
  tracks: [
    // a two-beat echo, darker each time and swapping sides: the tune thrown back by the rock walls of the pass
    {name: "Whistle", instrument: "whistle", pan: 0.1, level: 0, reverb: 0.35, delay: {send: 0.25, beats: 2, feedback: 0.35},
      notes: humanize(WHISTLE, {seed: 7301, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.05})},
    // low-passed and very wet: a call from the next ridge, not a player beside you
    {name: "Far trumpet", instrument: "trumpet", pan: -0.35, level: -4, reverb: 0.7, filter: 2500,
      notes: humanize(TRUMPET, {seed: 7302, timing: 0.03, vel: 0.06, length: 0.02, rubato: 0.05})},
    // the brass section a valley away: its filter opens as the song climbs (brightest in C) and closes over the coda
    {name: "Far brass", instrument: "brass-section", pan: 0.2, level: -8, reverb: 0.7,
      filter: [[0, 900], [at(12), 1800], [at(36), 3000], [at(44), 1800], [at(END_BAR), 800]],
      notes: humanize(BRASS, {seed: 7303, timing: 0.03, vel: 0.06, length: 0, rubato: 0})},
    {name: "Low strings", instrument: "strings", pan: -0.1, level: -6, reverb: 0.5, notes: humanize(LOW_STRINGS, {seed: 7304, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
