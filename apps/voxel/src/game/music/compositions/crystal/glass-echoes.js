/**
 * "Glass Echoes": an original night piece for the crystal caves (about 2:50). F# minor, 56 BPM, 4/4, room "cave".
 * Character: a dark cave full of glass, slow and glittering. A crystal voice (bell attack, glassy tail) sings a sparse tune; echo drops fall on chord
 * tones high above it at uneven places and repeat down the cave; synth strings hold the triads under a filter that breathes like air moving through the
 * tunnels; a fretless bass holds soft roots. Minor with its major dominant (C# major, the E# leading tone) for real cadences; B (bars 20-27) moves into
 * the relative major (A) for a brighter middle; the coda ends plagal (Bm - F#m).
 *
 * The motif: the tonic triad rising (C# - F# - A) and a fall to D (bars 4-5); it climbs to the E major chord's G#; A' closes it with C# - F#m;
 * B turns it upside down (falling from E6); A'' repeats A'; the coda plays it low and slow and holds the tonic.
 *
 * Form (bars of 4 beats): intro 0-3 (drops, strings, bass), A 4-11 (half cadence on C#), A' 12-19 (full cadence), B 20-27 (A major colour, ends on C#),
 * A'' 28-35 (full cadence), coda 36-39 (plagal, the last F#m rings).
 *
 * Clash rules kept by hand: strings hold plain triads; every crystal note of a beat or longer is a chord tone or a whole step from every chord tone;
 * drops are chord tones under a beat long, at or above F6 (over the tune, which stays at or under E6); only the bass sounds under C3.
 * Original: motif and chord order written here.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, rng} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 40;
/** The last chord rings this many beats past the final bar line. */
const RING_BEATS = 6;
/** The bass's last root outlasts everything by this much, so the final sound is the tonic. */
const ROOT_LAST_BEATS = 2;

/** Chord name -> [bass root, string triad, chord pitch classes]. C# major's third is E# (written F). */
const CHORD = {
  "F#m": ["F#2", ["F#3", "A3", "C#4"], ["F#", "A", "C#"]], D: ["D2", ["F#3", "A3", "D4"], ["D", "F#", "A"]], A: ["A2", ["A3", "C#4", "E4"], ["A", "C#", "E"]],
  E: ["E2", ["E3", "G#3", "B3"], ["E", "G#", "B"]], Bm: ["B2", ["F#3", "B3", "D4"], ["B", "D", "F#"]], "C#": ["C#3", ["F3", "G#3", "C#4"], ["C#", "F", "G#"]],
};
/** One chord per bar, from bar 0. */
const BARS = [
  "F#m", "D", "F#m", "D",                                 // intro
  "F#m", "D", "A", "E", "F#m", "D", "Bm", "C#",           // A
  "F#m", "D", "A", "E", "D", "Bm", "C#", "F#m",           // A'
  "A", "E", "D", "A", "Bm", "F#m", "Bm", "C#",            // B
  "F#m", "D", "A", "E", "D", "Bm", "C#", "F#m",           // A''
  "Bm", "F#m", "Bm", "F#m",                               // coda
];

/** Pure function. A phrase placed at a bar. @example phrase(4, [["C#5", 0, 1]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);
/** Pure function. A list of [bar offset, items] placed from a bar. @example placed([[0, [["C#5", 0, 1]]]], 4, 0.5)[0].beat // 16 */
const placed = (list, bar, vel) => list.flatMap(([offset, items]) => phrase(bar + offset, items, vel));

/** The motif over F#m - D - A - E. */
const MOTIF = [
  [0, [["C#5", 0, 1], ["F#5", 1, 1], ["A5", 2, 2]]],
  [1, [["F#5", 0, 1.5], ["E5", 1.5, 0.5], ["D5", 2, 1]]],
  [2, [["C#5", 0, 1], ["E5", 1, 1], ["A5", 2, 1], ["B5", 3, 1]]],
  [3, [["G#5", 0, 3]]],
];
/** A' and A'': the motif, then up to D6 and down through the leading tone (E#, written F) home to F#. */
const A_PRIME = [
  ...MOTIF,
  [4, [["F#5", 0, 1], ["A5", 1, 1], ["D6", 2, 2]]],
  [5, [["B5", 0, 1.5], ["A5", 1.5, 0.5], ["F#5", 2, 2]]],
  [6, [["G#5", 0, 1], ["F5", 1, 1], ["C#5", 2, 2]]],
  [7, [["F#5", 0, 3]]],
];

const CRYSTAL = [
  ...placed(MOTIF, 4, 0.46),
  ...phrase(8, [["A5", 0, 1.5], ["G#5", 1.5, 0.5], ["F#5", 2, 1], ["C#5", 3, 1]], 0.46),
  ...phrase(9, [["D5", 0, 1], ["F#5", 1, 1], ["A5", 2, 2]], 0.46),
  ...phrase(10, [["B5", 0, 1], ["A5", 1, 1], ["F#5", 2, 1], ["D5", 3, 1]], 0.46),
  ...phrase(11, [["G#5", 0, 1], ["F5", 1, 2]], 0.42),
  ...placed(A_PRIME, 12, 0.48),
  // B: the motif upside down, in the relative major
  ...phrase(20, [["E6", 0, 1], ["C#6", 1, 1], ["A5", 2, 2]], 0.5),
  ...phrase(21, [["B5", 0, 3]], 0.46),
  ...phrase(22, [["A5", 0, 1], ["F#5", 1, 1], ["D5", 2, 2]], 0.46),
  ...phrase(23, [["E5", 0, 3]], 0.44),
  ...phrase(24, [["D6", 0, 1], ["B5", 1, 1], ["F#5", 2, 2]], 0.5),
  ...phrase(25, [["C#6", 0, 3]], 0.48),
  ...phrase(26, [["F#5", 0, 1], ["B5", 1, 1], ["D6", 2, 2]], 0.48),
  ...phrase(27, [["C#6", 0, 1], ["G#5", 1, 1], ["F5", 2, 1]], 0.44),
  ...placed(A_PRIME, 28, 0.46),
  // coda: the motif low and slow, then the tonic held
  ...phrase(36, [["D5", 0, 1], ["F#5", 1, 1], ["B5", 2, 2]], 0.4),
  ...phrase(37, [["A5", 0, 4]], 0.36),
  ...phrase(38, [["F#5", 0, 2], ["D5", 2, 2]], 0.34),
  ...phrase(39, [["F#5", 0, BAR + RING_BEATS]], 0.32),
];

/** Drops: seeded off-beat chord tones, F6 and up, under a beat long; two per bar from bar 1 (one in the coda), none in the last bar. */
const DROP_LOWEST = pitch("F6");
const DROP_LENGTHS = [0.5, 0.75];
const dropsIn = bar => (bar === 0 || bar === END_BAR - 1 ? 0 : bar >= 36 ? 1 : 2);
const DROPS = (() => {
  const r = rng(5601), notes = [];
  BARS.forEach((name, bar) => {
    for (let k = 0; k < dropsIn(bar); k++) {
      const pc = CHORD[name][2][Math.floor(r() * 3)], p6 = pitch(`${pc}6`), tone = p6 >= DROP_LOWEST ? p6 : p6 + 12;
      notes.push({beat: at(bar, k * 2 + 0.5 + Math.floor(r() * 3) * 0.5), dur: DROP_LENGTHS[Math.floor(r() * DROP_LENGTHS.length)], pitch: tone, vel: 0.2 + r() * 0.14});
    }
  });
  return notes;
})();

/** Pure function. One held note per pitch for every bar (the last bar rings). */
const held = (pitchesOf, vel) => BARS.flatMap((name, bar) => pitchesOf(name).map(p => ({beat: at(bar), dur: bar === END_BAR - 1 ? BAR + RING_BEATS : BAR, pitch: p, vel})));
const STRINGS = held(name => CHORD[name][1].map(pitch), 0.32);
const BASS = held(name => [pitch(CHORD[name][0])], 0.34).map((n, i, all) => (i === all.length - 1 ? {...n, dur: n.dur + ROOT_LAST_BEATS} : n));

export const SONG = validateSong({
  id: "crystal/glass-echoes", title: "Glass Echoes", theme: "crystal", pool: "night", moods: [], room: "cave",
  bpm: 56, beatsPerBar: BAR, key: {tonic: "F#", mode: "minor"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A'", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "A''", beat: at(28), bars: 8}, {name: "coda", beat: at(36), bars: END_BAR - 36}],
  tracks: [
    // a long dotted-half echo, quiet and dark: the tune comes back once from a far chamber of the cave
    {name: "Crystal", instrument: "crystal", pan: -0.1, level: 0, reverb: 0.5, delay: {send: 0.2, beats: 3, feedback: 0.3},
      notes: humanize(CRYSTAL, {seed: 5602, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.05})},
    // a dotted-quarter echo that darkens and swaps sides: each drop splashes, then drips again further off
    {name: "Echo drops", instrument: "echo-drops", pan: 0.35, level: -6, reverb: 0.6, delay: {send: 0.35, beats: 1.5, feedback: 0.45},
      notes: humanize(DROPS, {seed: 5603, timing: 0.02, vel: 0.1, length: 0.05, rubato: 0})},
    // the strings' filter breathes slowly, like air moving through the tunnels; brightest in the A major middle
    {name: "Glass strings", instrument: "synth-strings", pan: 0, level: -8, reverb: 0.55,
      filter: [[0, 500], [at(8), 1800], [at(16), 900], [at(24), 2800], [at(32), 1200], [at(END_BAR), 500]],
      notes: humanize(STRINGS, {seed: 5604, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Bass", instrument: "fretless-bass", pan: 0, level: -7, reverb: 0.3, notes: humanize(BASS, {seed: 5605, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
