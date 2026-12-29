/**
 * "Geode Light": an original piece for the crystal nooks (about 2:30). Bb major, 72 BPM, 3/4, room "chamber".
 * Character: a small hollow lined with glowing crystal, warm and close. A celesta sings a lilting tune (a soft one-beat echo makes it glimmer); a hammered
 * dulcimer rolls each chord in a 3/4 lilt (root, fifth, then two quick upper notes); a bowed pad holds the triads and swells. A small room, no bass
 * instrument, a waltz-like sway: different from the big crystal caves (Prism: glockenspiel and kalimba in A major; Glass Echoes: slow F# minor).
 *
 * The motif: up the tonic triad and a step down (D - F - Bb, A - F, bars 4-5); A' closes it with F - Bb; B moves to the minor chords (Gm, Dm, Cm) and
 * sings lower; B' climbs to Eb6 and ends on a half cadence; A'' repeats A'; A''' is the first A again; the coda ends with an authentic cadence F - Bb.
 *
 * Form (bars of 3 beats): intro 0-3, A 4-11 (half cadence on F), A' 12-19 (full cadence), B 20-27 (minor chords), B' 28-35 (half cadence),
 * A'' 36-43 (full cadence), A''' 44-51 (half cadence), coda 52-57 (full cadence, the last Bb rings).
 *
 * Clash rules kept by hand: the pad holds plain triads; every celesta note of a beat or longer is a chord tone or a whole step from every chord tone;
 * the dulcimer plays chord tones only and its root is the only note under C3. Original: motif and chord order written here.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 3;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 58;
/** The last chord rings this many beats past the final bar line. */
const RING_BEATS = 6;
/** The dulcimer's last root outlasts everything by this much, so the final sound is the tonic. */
const ROOT_LAST_BEATS = 2;

/** Chord name -> [dulcimer root, third in semitones, pad triad]. */
const CHORD = {
  Bb: ["Bb2", 4, ["Bb3", "D4", "F4"]], F: ["F3", 4, ["A3", "C4", "F4"]], Gm: ["G2", 3, ["Bb3", "D4", "G4"]],
  Eb: ["Eb3", 4, ["Bb3", "Eb4", "G4"]], Cm: ["C3", 3, ["C4", "Eb4", "G4"]], Dm: ["D3", 3, ["A3", "D4", "F4"]],
};
const A_CHORDS = ["Bb", "F", "Gm", "Eb", "Bb", "Dm", "Cm", "F"];
const A_PRIME_CHORDS = ["Bb", "F", "Gm", "Eb", "Cm", "Eb", "F", "Bb"];
/** One chord per bar, from bar 0. */
const BARS = [
  "Bb", "Eb", "Bb", "F",                                   // intro
  ...A_CHORDS,                                             // A
  ...A_PRIME_CHORDS,                                       // A'
  "Gm", "Dm", "Eb", "Bb", "Cm", "Gm", "Eb", "F",           // B
  "Eb", "Bb", "Cm", "Gm", "Eb", "Bb", "Cm", "F",           // B'
  ...A_PRIME_CHORDS,                                       // A''
  ...A_CHORDS,                                             // A'''
  "Eb", "Bb", "Cm", "F", "Bb", "Bb",                       // coda
];

/** Pure function. A phrase placed at a bar. @example phrase(4, [["D5", 0, 1]], 0.5)[0].beat // 12 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);
/** Pure function. A list of [bar offset, items] placed from a bar. @example placed([[0, [["D5", 0, 1]]]], 4, 0.5)[0].beat // 12 */
const placed = (list, bar, vel) => list.flatMap(([offset, items]) => phrase(bar + offset, items, vel));

/** The motif's first four bars (over Bb - F - Gm - Eb), shared by A and A'. */
const HEAD = [
  [0, [["D5", 0, 1], ["F5", 1, 1], ["Bb5", 2, 1]]],
  [1, [["A5", 0, 2], ["F5", 2, 1]]],
  [2, [["G5", 0, 1.5], ["F5", 1.5, 0.5], ["D5", 2, 1]]],
  [3, [["Eb5", 0, 2]]],
];
/** A: the head, then up to D6 and down to the half cadence on F. */
const A = [
  ...HEAD,
  [4, [["F5", 0, 1], ["Bb5", 1, 1], ["D6", 2, 1]]],
  [5, [["C6", 0, 1.5], ["A5", 1.5, 0.5], ["F5", 2, 1]]],
  [6, [["G5", 0, 1], ["Eb5", 1, 1], ["C5", 2, 1]]],
  [7, [["C5", 0, 2]]],
];
/** A': the head, then Cm - Eb - F home to Bb. */
const A_PRIME = [
  ...HEAD,
  [4, [["C5", 0, 1], ["Eb5", 1, 1], ["G5", 2, 1]]],
  [5, [["Bb5", 0, 2], ["G5", 2, 1]]],
  [6, [["C6", 0, 1], ["A5", 1, 1], ["F5", 2, 0.5], ["A5", 2.5, 0.5]]],
  [7, [["Bb5", 0, 2]]],
];

const CELESTA = [
  ...placed(A, 4, 0.42),
  ...placed(A_PRIME, 12, 0.44),
  // B: lower, on the minor chords
  ...phrase(20, [["Bb4", 0, 1], ["D5", 1, 2]], 0.4),
  ...phrase(21, [["F5", 0, 2], ["A4", 2, 1]], 0.4),
  ...phrase(22, [["G5", 0, 1.5], ["F5", 1.5, 0.5], ["Eb5", 2, 1]], 0.42),
  ...phrase(23, [["D5", 0, 2]], 0.38),
  ...phrase(24, [["Eb5", 0, 1], ["G5", 1, 1], ["C6", 2, 1]], 0.42),
  ...phrase(25, [["Bb5", 0, 2], ["G5", 2, 1]], 0.42),
  ...phrase(26, [["G5", 0, 1], ["Bb5", 1, 1], ["G5", 2, 0.5], ["F5", 2.5, 0.5]], 0.4),
  ...phrase(27, [["F5", 0, 2]], 0.38),
  // B': the climb to Eb6, then the half cadence
  ...phrase(28, [["Eb6", 0, 1], ["Bb5", 1, 1], ["G5", 2, 1]], 0.46),
  ...phrase(29, [["F5", 0, 2], ["D5", 2, 1]], 0.42),
  ...phrase(30, [["Eb5", 0, 1], ["G5", 1, 1], ["C6", 2, 1]], 0.44),
  ...phrase(31, [["Bb5", 0, 2]], 0.42),
  ...phrase(32, [["G5", 0, 1.5], ["Bb5", 1.5, 0.5], ["Eb6", 2, 1]], 0.48),
  ...phrase(33, [["D6", 0, 1.5], ["C6", 1.5, 0.5], ["Bb5", 2, 1]], 0.46),
  ...phrase(34, [["G5", 0, 1], ["Eb5", 1, 1], ["G5", 2, 1]], 0.42),
  ...phrase(35, [["A5", 0, 2]], 0.4),
  ...placed(A_PRIME, 36, 0.44),
  ...placed(A, 44, 0.4),
  // coda: down to the tonic, F - Bb
  ...phrase(52, [["G5", 0, 3]], 0.38),
  ...phrase(53, [["F5", 0, 1.5], ["D5", 1.5, 1.5]], 0.36),
  ...phrase(54, [["Eb5", 0, 1], ["G5", 1, 1], ["C6", 2, 1]], 0.36),
  ...phrase(55, [["A5", 0, 2], ["F5", 2, 1]], 0.34),
  ...phrase(56, [["D6", 0, 1], ["Bb5", 1, 2]], 0.32),
  ...phrase(57, [["Bb5", 0, BAR + RING_BEATS]], 0.3),
];

/** Dulcimer lilt per bar: [beat, interval above the root ("third" = the chord's third an octave up), length (null = to the bar line)]. */
const LILT = [[0, 0, null], [1, 7, null], [2, "third", 0.5], [2.5, 19, 0.5]];
const DULCIMER = BARS.flatMap((name, bar) => {
  const [root, third] = CHORD[name], last = bar === END_BAR - 1;
  return LILT.map(([beat, iv, len]) => ({
    beat: at(bar, beat), dur: last ? BAR - beat + RING_BEATS + (iv === 0 ? ROOT_LAST_BEATS : 0) : len ?? BAR - beat,
    pitch: pitch(root) + (iv === "third" ? 12 + third : iv), vel: beat === 0 ? 0.36 : 0.28,
  }));
});

const PAD = BARS.flatMap((name, bar) => CHORD[name][2].map(n => ({beat: at(bar), dur: bar === END_BAR - 1 ? BAR + RING_BEATS : BAR, pitch: pitch(n), vel: 0.3})));

export const SONG = validateSong({
  id: "nookCrystal/geode-light", title: "Geode Light", theme: "nookCrystal", pool: "day", moods: [], room: "chamber",
  bpm: 72, beatsPerBar: BAR, key: {tonic: "Bb", mode: "major"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A'", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "B'", beat: at(28), bars: 8}, {name: "A''", beat: at(36), bars: 8}, {name: "A'''", beat: at(44), bars: 8}, {name: "coda", beat: at(52), bars: END_BAR - 52}],
  tracks: [
    // a soft one-beat echo: each note glimmers once more off the crystal walls of the small room
    {name: "Celesta", instrument: "celesta", pan: 0.1, level: 0, reverb: 0.45, delay: {send: 0.25, beats: 1, feedback: 0.3},
      notes: humanize(CELESTA, {seed: 7201, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.05})},
    {name: "Dulcimer", instrument: "dulcimer", pan: -0.25, level: -4, reverb: 0.4, notes: humanize(DULCIMER, {seed: 7202, timing: 0.02, vel: 0.1, length: 0.02, rubato: 0.03})},
    // the pad's filter swells open with each eight-bar phrase and settles back: the geode's glow brightening and dimming
    {name: "Glow pad", instrument: "bowed-pad", pan: 0, level: -9, reverb: 0.55,
      filter: [[0, 500], [at(8), 1800], [at(12), 900], [at(20), 1600], [at(28), 2400], [at(36), 1200], [at(44), 2000], [at(END_BAR), 500]],
      notes: humanize(PAD, {seed: 7203, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
