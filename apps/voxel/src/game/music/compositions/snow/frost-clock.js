/**
 * "Frost Clock": an original night piece for the snow (about 2:35). E minor, 60 BPM, 3/4, room "hall".
 * Character: a cold house at night, a clock ticking in the next room, snow outside. A music box ticks the chord tones (root, fifth, third: tick, tock, chime)
 * high and small, with a one-beat echo like a clock heard through a hallway; a soft piano with a little tape sway carries the tune; slow strings hold
 * the triads low and muffled; a cello holds the roots. The clock stops in the B section (time stands still in the relative major, G) and starts again
 * when the tune comes home. Minor with its major dominant (B major, the D# leading tone) for real cadences; the coda ends plagal (Am - Em).
 * 3/4, slow: a pendulum's swing, unlike the 4/4 of the snow day songs.
 *
 * The motif: a fall E - D - B then a rise C - E - G (bars 4-5). A' turns the rise up to A; B starts the tune from below and climbs (the motif's mirror);
 * A'' is A' again, softer; the coda plays the head of the motif once more and holds the tonic.
 *
 * Form (bars of 3 beats): intro 0-3 (music box and cello), A 4-11 (half cadence on B), A' 12-19 (full cadence), B 20-27 (G major, no clock),
 * B' 28-35 (back towards E minor, ends on B), A'' 36-43 (full cadence, the clock again), coda 44-49 (plagal, the last Em rings).
 *
 * Clash rules kept by hand: strings hold plain triads from E3 up; every piano note of a beat or longer is a chord tone or a whole step from every chord
 * tone; music-box ticks are chord tones; only the cello sounds under C3. The piano stays at or under A5 and the music box at or over B5, so they never cross.
 * Original: motif and chord order written here.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 3;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 50;
/** The last chord rings this many beats past the final bar line. */
const RING_BEATS = 6;
/** Held notes stop this many beats before the next chord, so no humanised tail is held into a new harmony. */
const TAIL_GAP = 0.2;

/** Chord name -> [cello root, string triad (E3 and up), triad pitch classes for the music box as [root, fifth, third]]. */
const CHORD = {
  Em: ["E2", ["G3", "B3", "E4"], ["E", "B", "G"]], C: ["C2", ["G3", "C4", "E4"], ["C", "G", "E"]], Am: ["A2", ["A3", "C4", "E4"], ["A", "E", "C"]],
  B: ["B2", ["F#3", "B3", "D#4"], ["B", "F#", "D#"]], G: ["G2", ["G3", "B3", "D4"], ["G", "D", "B"]], D: ["D2", ["F#3", "A3", "D4"], ["D", "A", "F#"]],
};
/** One chord per bar, from bar 0. */
const BARS = [
  "Em", "C", "Em", "B",                               // intro
  "Em", "C", "Am", "B", "Em", "G", "Am", "B",         // A
  "Em", "C", "Am", "B", "C", "Am", "B", "Em",         // A'
  "G", "D", "C", "G", "Em", "Am", "D", "G",           // B
  "C", "G", "Am", "Em", "C", "D", "B", "B",           // B'
  "Em", "C", "Am", "B", "C", "Am", "B", "Em",         // A''
  "Am", "B", "Em", "C", "Am", "Em",                   // coda
];
/** Bars where the clock ticks: everywhere but A', B and B' (the clock stops while the tune wanders). */
const TICKING = bar => bar < 12 || bar >= 36;

/** Pure function. A phrase placed at a bar. @example phrase(4, [["E5", 0, 1]], 0.5)[0].beat // 12 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** A' (eight bars from its first bar): the motif, its rise turned up to A, the full cadence B - Em. Played again as A''. */
const A_PRIME = [
  [0, [["E5", 0, 1.5], ["D5", 1.5, 0.5], ["B4", 2, 1]]],
  [1, [["C5", 0, 1], ["E5", 1, 1], ["A5", 2, 1]]],
  [2, [["A5", 0, 1.5], ["G5", 1.5, 0.5], ["E5", 2, 1]]],
  [3, [["F#5", 0, 2]]],
  [4, [["C5", 0, 1], ["E5", 1, 1], ["G5", 2, 0.5], ["E5", 2.5, 0.5]]],
  [5, [["A5", 0, 1.5], ["E5", 1.5, 0.5], ["C5", 2, 1]]],
  [6, [["B4", 0, 1], ["D#5", 1, 1], ["F#5", 2, 1]]],
  [7, [["E5", 0, 2.5]]],
];
/** Pure function. The A' phrase placed from a bar. @example aPrime(12, 0.5).length // 22 */
const aPrime = (bar, vel) => A_PRIME.flatMap(([offset, items]) => phrase(bar + offset, items, vel));

const PIANO = [
  // A: the motif, a step up to the B major chord, the motif's tail, the half cadence
  ...phrase(4, [["E5", 0, 1.5], ["D5", 1.5, 0.5], ["B4", 2, 1]], 0.4),
  ...phrase(5, [["C5", 0, 1], ["E5", 1, 1], ["G5", 2, 1]], 0.42),
  ...phrase(6, [["E5", 0, 2]], 0.38),
  ...phrase(7, [["F#5", 0, 1], ["D#5", 1, 1], ["B4", 2, 1]], 0.4),
  ...phrase(8, [["G5", 0, 1.5], ["F#5", 1.5, 0.5], ["E5", 2, 1]], 0.44),
  ...phrase(9, [["D5", 0, 1], ["B4", 1, 0.5], ["D5", 1.5, 0.5], ["G5", 2, 1]], 0.42),
  ...phrase(10, [["A5", 0, 1], ["E5", 1, 1], ["C5", 2, 1]], 0.4),
  ...phrase(11, [["B4", 0, 2]], 0.36),
  ...aPrime(12, 0.42),
  // B: G major, the tune climbs from below (the motif's mirror), no clock
  ...phrase(20, [["B4", 1, 1], ["D5", 2, 1]], 0.44),
  ...phrase(21, [["F#5", 0, 1.5], ["E5", 1.5, 0.5], ["D5", 2, 1]], 0.46),
  ...phrase(22, [["E5", 0, 1], ["G5", 1, 1], ["E5", 2, 0.5], ["D5", 2.5, 0.5]], 0.46),
  ...phrase(23, [["D5", 0, 2]], 0.42),
  ...phrase(24, [["E5", 0, 1], ["G5", 1, 1.5], ["F#5", 2.5, 0.5]], 0.48),
  ...phrase(25, [["E5", 0, 1.5], ["C5", 1.5, 0.5], ["A4", 2, 1]], 0.46),
  ...phrase(26, [["A4", 0, 1], ["D5", 1, 1], ["F#5", 2, 1]], 0.46),
  ...phrase(27, [["G5", 0, 2]], 0.44),
  // B': down again, the B major chord pulls back towards E minor
  ...phrase(28, [["G5", 0, 1], ["E5", 1, 1], ["C5", 2, 1]], 0.44),
  ...phrase(29, [["D5", 0, 1.5], ["B4", 1.5, 0.5], ["G4", 2, 1]], 0.42),
  ...phrase(30, [["A4", 0, 1], ["C5", 1, 1], ["E5", 2, 1]], 0.42),
  ...phrase(31, [["E5", 0, 2]], 0.4),
  ...phrase(32, [["G5", 0, 1.5], ["E5", 1.5, 0.5], ["C5", 2, 1]], 0.44),
  ...phrase(33, [["D5", 0, 1], ["F#5", 1, 1], ["A5", 2, 1]], 0.46),
  ...phrase(34, [["F#5", 0, 2], ["D#5", 2, 1]], 0.44),
  ...phrase(35, [["B4", 0, 2]], 0.4),
  ...aPrime(36, 0.38),
  // coda: the motif's head once more, then the tonic held
  ...phrase(44, [["E5", 0, 2.5]], 0.34),
  ...phrase(45, [["D#5", 0, 1.5], ["B4", 1.5, 1.5]], 0.32),
  ...phrase(46, [["E5", 0, 1.5], ["D5", 1.5, 0.5], ["B4", 2, 1]], 0.32),
  ...phrase(47, [["C5", 0, 1], ["E5", 1, 2]], 0.3),
  ...phrase(48, [["E5", 0, 1.5], ["C5", 1.5, 1.5]], 0.28),
  ...phrase(49, [["E5", 0, BAR + RING_BEATS]], 0.26),
];

/** Pure function. A pitch class name placed at or above B5, so the music box sits over the piano. @example boxPitch("C") // 84 */
const BOX_LOWEST = pitch("B5");
const boxPitch = name => { const p = pitch(`${name}5`); return p >= BOX_LOWEST ? p : p + 12; };
/** The music-box tick per bar: [beat, which tone (0 root, 1 fifth, 2 third), length]; three lengths so the ticking is not one note value. */
const TICK = [[0, 0, 1], [1, 1, 0.5], [2, 2, 0.75]];
const BOX = BARS.flatMap((name, bar) => (TICKING(bar) && bar < END_BAR - 1
  ? TICK.map(([beat, tone, len]) => ({beat: at(bar, beat), dur: len, pitch: boxPitch(CHORD[name][2][tone]), vel: beat === 0 ? 0.3 : 0.22}))
  : []));

/** Pure function. Held notes of every bar (the last bar rings), from a chord-name -> pitches function. */
const held = (pitchesOf, vel) => BARS.flatMap((name, bar) => pitchesOf(name).map(p => ({beat: at(bar), dur: bar === END_BAR - 1 ? BAR + RING_BEATS : BAR - TAIL_GAP, pitch: p, vel})));
const STRINGS = held(name => CHORD[name][1].map(pitch), 0.32);
/** The cello's last root outlasts the strings by a beat, so the last sound is the tonic. */
const CELLO = held(name => [pitch(CHORD[name][0])], 0.36).map((n, i, all) => (i === all.length - 1 ? {...n, dur: n.dur + 1} : n));

export const SONG = validateSong({
  id: "snow/frost-clock", title: "Frost Clock", theme: "snow", pool: "night", moods: ["night", "snow"], room: "hall",
  bpm: 60, beatsPerBar: BAR, key: {tonic: "E", mode: "minor"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A'", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "B'", beat: at(28), bars: 8}, {name: "A''", beat: at(36), bars: 8}, {name: "coda", beat: at(44), bars: END_BAR - 44}],
  tracks: [
    // a slight tape sway: the tune is a memory in a cold room, not a performance
    {name: "Piano", instrument: "piano", pan: -0.1, level: 0, reverb: 0.45, wobble: 0.2, notes: humanize(PIANO, {seed: 6001, timing: 0.03, vel: 0.1, length: 0.03, rubato: 0.06})},
    // a one-beat echo, quieter and darker each time: the tick heard again from down the hall
    {name: "Music box", instrument: "music-box", pan: 0.35, level: -6, reverb: 0.5, delay: {send: 0.25, beats: 1, feedback: 0.25},
      notes: humanize(BOX, {seed: 6002, timing: 0.01, vel: 0.08, length: 0, rubato: 0})},
    // muffled at night; the filter opens a little in the G major middle (a lamp lit) and closes again for the coda
    {name: "Strings", instrument: "slow-strings", pan: 0, level: -7, reverb: 0.55, filter: [[0, 700], [at(20), 1500], [at(36), 1000], [at(END_BAR), 500]],
      notes: humanize(STRINGS, {seed: 6003, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Cello", instrument: "cello", pan: -0.2, level: -6, reverb: 0.45, notes: humanize(CELLO, {seed: 6004, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
  ],
});
