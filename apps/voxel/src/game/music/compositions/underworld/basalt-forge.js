/**
 * "Basalt Forge": an original slow, heavy piece for the underworld (day pool), about 2:50. C minor, 56 BPM, 4/4.
 * Character: heat and stone, slow and heavy, but in tune. A church organ holds low triads like rock, a contrabass holds the roots, timpani strike
 * the tonic and the dominant like a far-off forge hammer, a bowed pad with tape wobble shimmers above as heat haze, a french horn carries a
 * broad tune, a cello takes it down low in B, and a brass section swells in for the climax. C minor with the major dominant (G - Cm) gives the
 * weight of real authentic cadences; everything else is the plain natural minor (Cm Ab Fm Eb), so the darkness never needs a dissonance.
 *
 * The motif: a slow rise up the minor triad to the octave (C Eb G C) and a fall by step. A' starts it a fifth higher and closes on a full cadence;
 * B gives the cello a falling answer; C is the motif up an octave with the brass; the coda is a plagal Fm - Cm.
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11 (horn, half cadence), A' 12-19 (horn, full cadence), B 20-27 (cello), C 28-35 (horn and brass),
 * coda 36-39 (the last Cm rings). Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 40;
/** Beats each held chord note stops before the next chord, so the humanised tails (a few % longer) never reach into the next harmony. */
const TAIL_GAP = 0.3;

/** The chords as [first bar, bars, name]. */
const CHORDS = [
  [0, 4, "Cm"],
  [4, 2, "Cm"], [6, 2, "Ab"], [8, 2, "Fm"], [10, 2, "G"],
  [12, 2, "Cm"], [14, 2, "Ab"], [16, 1, "Fm"], [17, 1, "G"], [18, 2, "Cm"],
  [20, 2, "Ab"], [22, 2, "Eb"], [24, 2, "Fm"], [26, 2, "G"],
  [28, 2, "Cm"], [30, 2, "Fm"], [32, 1, "Ab"], [33, 1, "G"], [34, 2, "Cm"],
  [36, 2, "Fm"], [38, 2, "Cm"],
];
/** Per chord: the contrabass root, the organ triad (F3-Eb4: above the low end, so it stays clear), the heat-pad fifth and the brass triad. */
const BASS = {Cm: "C2", Ab: "Ab1", Fm: "F1", G: "G1", Eb: "Eb2"};
const ORGAN = {Cm: ["G3", "C4", "Eb4"], Ab: ["Ab3", "C4", "Eb4"], Fm: ["F3", "Ab3", "C4"], G: ["G3", "B3", "D4"], Eb: ["G3", "Bb3", "Eb4"]};
const HAZE = {Cm: ["C4", "G4"], Ab: ["Ab3", "Eb4"], Fm: ["F4", "C5"], G: ["G4", "D5"], Eb: ["Eb4", "Bb4"]};
const BRASS = {Cm: ["C4", "Eb4", "G4"], Ab: ["C4", "Eb4", "Ab4"], Fm: ["C4", "F4", "Ab4"], G: ["B3", "D4", "G4"], Eb: ["Bb3", "Eb4", "G4"]};
/** Forge-hammer strokes: [bar, pitch]: only on bars whose chord holds that note (C2 on Cm, F2 on Fm, G2 on G). */
const HAMMER = [[0, "C2"], [2, "C2"], [10, "G2"], [17, "G2"], [18, "C2"], [28, "C2"], [30, "F2"], [33, "G2"], [34, "C2"], [38, "C2"]];

/** Pure function. Notes of a line written as [name, beat offset, length] placed at a bar. @example phrase(4, [["C4", 0, 2]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. One held note per name for every chord in the bars [from, to). @example held(ORGAN, 0, 4, 0.3).length // 3 */
const held = (voicing, from, to, vel) => CHORDS.filter(([bar]) => bar >= from && bar < to)
  .flatMap(([bar, bars, name]) => voicing[name].map(n => ({beat: at(bar), dur: bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

const horn = [
  ...phrase(4, [["C4", 0, 2], ["Eb4", 2, 1], ["G4", 3, 1], ["C5", 4, 3], ["Bb4", 7, 1],
    ["Ab4", 8, 3], ["G4", 11, 1], ["F4", 12, 2], ["Eb4", 14, 1],
    ["F4", 16, 2], ["Ab4", 18, 1], ["C5", 19, 2], ["Bb4", 22, 1], ["Ab4", 23, 1],
    ["G4", 24, 3], ["F4", 27, 0.5], ["Eb4", 27.5, 0.5], ["D4", 28, 3]], 0.5),
  ...phrase(12, [["G4", 0, 2], ["C5", 2, 1], ["Eb5", 3, 1], ["D5", 4, 2], ["C5", 6, 1.5], ["Bb4", 7.5, 0.5],
    ["C5", 8, 3], ["Bb4", 11, 1], ["Ab4", 12, 1.5], ["G4", 13.5, 0.5], ["Eb4", 14, 1],
    ["F4", 16, 1], ["Ab4", 17, 1], ["C5", 18, 2], ["B4", 20, 2], ["D5", 22, 2],
    ["C5", 24, 6.5]], 0.54),
  ...phrase(28, [["C5", 0, 2], ["Eb5", 2, 2], ["D5", 4, 1], ["C5", 5, 1], ["G4", 6, 1],
    ["Ab4", 8, 2], ["C5", 10, 2], ["F5", 12, 2], ["Eb5", 15, 1],
    ["Eb5", 16, 2], ["C5", 18, 2], ["D5", 20, 2], ["B4", 22, 1],
    ["C5", 24, 7.7]], 0.62),
  ...phrase(36, [["C5", 0, 4], ["Ab4", 4, 3.7], ["Eb4", 8, 2], ["C4", 10, 5.6]], 0.44),
];

/** The cello's answer in B: the motif's fall, low and slow. */
const cello = phrase(20, [
  ["Eb3", 0, 2], ["Ab3", 2, 2], ["C4", 4, 3], ["Bb3", 7, 1],
  ["G3", 8, 3], ["Ab3", 11, 1], ["Bb3", 12, 2], ["Eb4", 14, 2],
  ["C4", 16, 2], ["Ab3", 18, 1], ["F3", 19, 3], ["Ab3", 22, 1], ["Bb3", 23, 1],
  ["B3", 24, 3], ["C4", 27, 0.5], ["B3", 27.5, 0.5], ["G3", 28, 3.7],
], 0.5);

const hammer = HAMMER.map(([bar, name]) => ({beat: at(bar), dur: 2.5, pitch: pitch(name), vel: bar >= 28 ? 0.55 : 0.42}));
const bass = CHORDS.map(([bar, bars, name]) => ({beat: at(bar), dur: bars * BAR - TAIL_GAP, pitch: pitch(BASS[name]), vel: bar >= 28 ? 0.48 : 0.4}));

export const SONG = validateSong({
  id: "underworld/basalt-forge", title: "Basalt Forge", theme: "underworld", pool: "day", moods: [], room: "cave",
  bpm: 56, beatsPerBar: BAR, key: {tonic: "C", mode: "minor"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A'", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "C", beat: at(28), bars: 8}, {name: "coda", beat: at(36), bars: END_BAR - 36}],
  tracks: [
    {name: "Horn", instrument: "horn", pan: 0.1, level: 0, reverb: 0.4, notes: humanize(horn, {seed: 901, timing: 0.04, vel: 0.08, length: 0.03, rubato: 0.06})},
    {name: "Cello", instrument: "cello", pan: -0.15, level: -1, reverb: 0.4, notes: humanize(cello, {seed: 902, timing: 0.04, vel: 0.08, length: 0.03, rubato: 0.06})},
    // The brass filter opens over C, so the climax glows hotter as it builds, then closes before the final Cm.
    {name: "Brass", instrument: "brass-section", pan: 0, level: -7, reverb: 0.45, filter: [[at(28), 600], [at(32), 3000], [at(34), 2200], [at(36), 900]],
      notes: humanize(held(BRASS, 28, 36, 0.4), {seed: 903, timing: 0.04, vel: 0.06, length: 0.01, rubato: 0})},
    {name: "Stone organ", instrument: "church-organ", pan: -0.05, level: -8, reverb: 0.5, filter: 1500,
      notes: humanize(held(ORGAN, 0, END_BAR, 0.32), {seed: 904, timing: 0.02, vel: 0.05, length: 0.01, rubato: 0})},
    // Tape wobble on the high pad is the heat haze: the pitch bends a little, the way air shimmers over lava.
    {name: "Heat haze", instrument: "bowed-pad", pan: 0.25, level: -11, reverb: 0.6, wobble: 0.25,
      notes: humanize(held(HAZE, 0, END_BAR, 0.3), {seed: 905, timing: 0.05, vel: 0.06, length: 0.01, rubato: 0})},
    {name: "Contrabass", instrument: "contrabass", pan: 0, level: -4, reverb: 0.3, notes: humanize(bass, {seed: 906, timing: 0.02, vel: 0.05, length: 0.01, rubato: 0})},
    {name: "Forge hammer", instrument: "timpani", pan: 0, level: -5, reverb: 0.5, notes: humanize(hammer, {seed: 907, timing: 0.03, vel: 0.08, length: 0.02, rubato: 0})},
  ],
});
