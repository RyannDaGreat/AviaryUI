/**
 * "Rust and Water": an original cold, sparse piece for the dungeon at night, about 2:40. D dorian, 66 BPM, 4/4.
 * Character: cold, sparse, echoing, a stone room under a castle. A low drone (D and A, a bowed pad behind a dark filter) never moves; a kalimba
 * plays the motif with a dotted-eighth echo, as if plucked in a cave room; echo-drops fall at seeded, uneven places with a long echo like water
 * from the ceiling; in B a viola draws a long cold line over a thin halo pad. D dorian because its raised sixth (B natural, heard in the G major
 * chord) is cold rather than sad; the drone's D and A sit inside every chord of the mode (Dm C F G Am), so it can hold through everything.
 * Cadences: G - Dm (plagal) and Am - Dm.
 *
 * The motif (kalimba): D F A, a neighbour E F, back to D. A' turns it upside down (A F D, then rising); B is the viola's line; A'' brings the
 * motif back; the coda leaves it in fragments over the drone.
 *
 * Form (bars of 4 beats): intro 0-3 (drone and drops), A 4-11, A' 12-19, B 20-27 (viola and halo pad), A'' 28-35, coda 36-43 (the drone rings).
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, rng} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 44;
/** Beats each held note stops before the next chord or the end, so the humanised tails never reach into the next harmony. */
const TAIL_GAP = 0.3;
/** The drone is struck again every DRONE_BARS bars (a long bowed pad note slowly loses its body; a new stroke renews it). */
const DRONE_BARS = 8;

/** The chords as [first bar, bars, name]. */
const CHORDS = [
  [0, 4, "Dm"],
  [4, 2, "Dm"], [6, 2, "C"], [8, 2, "Dm"], [10, 2, "Am"],
  [12, 2, "Dm"], [14, 2, "F"], [16, 2, "G"], [18, 2, "Dm"],
  [20, 2, "F"], [22, 2, "C"], [24, 2, "G"], [26, 2, "Am"],
  [28, 2, "Dm"], [30, 2, "C"], [32, 2, "Am"], [34, 2, "Dm"],
  [36, 2, "G"], [38, 6, "Dm"],
];
/** Per chord: its pitch classes (for the drops) and the halo pad's triad (D4-C5, thin and high). */
const PCS = {Dm: [2, 5, 9], C: [0, 4, 7], F: [5, 9, 0], G: [7, 11, 2], Am: [9, 0, 4]};
const HALO = {Dm: ["D4", "F4", "A4"], C: ["E4", "G4", "C5"], F: ["F4", "A4", "C5"], G: ["D4", "G4", "B4"], Am: ["E4", "A4", "C5"]};
/** Echo-drops: their register (C6 up to B6), how many fall per bar on average, and the seed of their places. */
const DROP_LOW = pitch("C6"), DROPS_PER_BAR = 0.45, DROP_SEED = 1107;
/** How long a drop is held, beats (shortest, longest): each drop rings for its own time, like water of different weights. */
const DROP_RING = [0.5, 2.5];

/** Pure function. Notes of a line written as [name, beat offset, length] placed at a bar. @example phrase(4, [["D5", 0, 1]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. One held note per name for every chord in the bars [from, to). @example held(HALO, 20, 22, 0.3).length // 3 */
const held = (voicing, from, to, vel) => CHORDS.filter(([bar]) => bar >= from && bar < to)
  .flatMap(([bar, bars, name]) => voicing[name].map(n => ({beat: at(bar), dur: bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

/**
 * Pure function. Seeded drops: for every chord, about DROPS_PER_BAR single high chord tones per bar at uneven beats (never in the last bar).
 * @example drops(1).every(n => n.pitch >= DROP_LOW && n.pitch < DROP_LOW + 12) // true
 */
const drops = seed => {
  const r = rng(seed);
  return CHORDS.flatMap(([bar, bars, name]) => Array.from({length: Math.round(bars * DROPS_PER_BAR)}, () => {
    const pc = PCS[name][Math.floor(r() * 3)], beat = at(bar) + r() * (bars * BAR - 2);
    return {beat, dur: DROP_RING[0] + r() * (DROP_RING[1] - DROP_RING[0]), pitch: DROP_LOW + ((pc - DROP_LOW) % 12 + 12) % 12, vel: 0.22 + 0.16 * r()};
  })).filter(n => n.beat < at(END_BAR - 1));
};

const drone = Array.from({length: Math.ceil(END_BAR / DRONE_BARS)}, (_, k) => k * DRONE_BARS)
  .flatMap(bar => ["D2", "A2"].map(n => ({beat: at(bar), dur: Math.min(DRONE_BARS, END_BAR - bar) * BAR - TAIL_GAP, pitch: pitch(n), vel: 0.4})));

const MOTIF_BARS = [["D5", 0, 1], ["F5", 1, 1], ["A5", 2, 2], ["E5", 4.5, 0.5], ["F5", 5, 1], ["D5", 6, 2]];
const kalimba = [
  ...phrase(4, [...MOTIF_BARS,
    ["E5", 8, 1], ["G5", 9, 1], ["C6", 10, 2], ["B5", 12.5, 0.5], ["G5", 13, 1], ["E5", 14, 1],
    ["D5", 16, 1], ["F5", 17, 1], ["A5", 18, 1.5], ["G5", 19.5, 0.5], ["F5", 20, 1], ["E5", 21, 1], ["D5", 22, 1],
    ["C5", 24, 1], ["E5", 25, 1], ["A5", 26, 2], ["A4", 29, 1], ["C5", 30, 1]], 0.5),
  ...phrase(12, [["A5", 0, 1], ["F5", 1, 1], ["D5", 2, 2], ["E5", 4, 1], ["F5", 5, 1], ["A5", 6, 1],
    ["C6", 8, 1], ["A5", 9, 1], ["F5", 10, 2], ["G5", 12, 1], ["A5", 13, 1], ["C6", 14, 1],
    ["B5", 16, 1], ["G5", 17, 1], ["D5", 18, 2], ["E5", 20, 1], ["G5", 21, 1], ["B5", 22, 1],
    ["A5", 24, 2], ["F5", 26, 1], ["D5", 27, 3]], 0.48),
  ...phrase(28, [...MOTIF_BARS,
    ["E5", 8, 1], ["G5", 9, 1], ["C6", 10, 2], ["G5", 13, 1], ["E5", 14, 1],
    ["C5", 16, 1], ["E5", 17, 1], ["A5", 18, 2], ["G5", 20.5, 0.5], ["E5", 21, 1], ["C5", 22, 1],
    ["D5", 24, 1], ["A4", 25, 1], ["D5", 26, 3]], 0.46),
  ...phrase(36, [["B4", 0, 1], ["D5", 1, 1], ["G5", 2, 2], ["A5", 6, 1], ["F5", 7, 1],
    ["D5", 8, 2], ["A4", 12, 1], ["D5", 13, 3]], 0.4),
];

const viola = phrase(20, [
  ["A4", 0, 3], ["G4", 3, 1], ["F4", 4, 2], ["C5", 6, 1.5],
  ["E4", 8, 2], ["G4", 10, 1], ["C5", 11, 3], ["D5", 14, 1],
  ["B4", 16, 3], ["A4", 19, 1], ["G4", 20, 2], ["D5", 22, 1.5],
  ["C5", 24, 3], ["B4", 27, 0.5], ["A4", 27.5, 0.5], ["E4", 28, 3.6],
], 0.46);

export const SONG = validateSong({
  id: "dungeon/rust-and-water", title: "Rust and Water", theme: "dungeon", pool: "night", moods: [], room: "cave",
  bpm: 66, beatsPerBar: BAR, key: {tonic: "D", mode: "dorian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A'", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "A''", beat: at(28), bars: 8}, {name: "coda", beat: at(36), bars: END_BAR - 36}],
  tracks: [
    // A dotted-eighth echo with fairly long feedback: each plucked note comes back off the stone walls, so a sparse line sounds like a room.
    {name: "Kalimba", instrument: "kalimba", pan: 0.15, level: -1, reverb: 0.45, delay: {send: 0.35, beats: 0.75, feedback: 0.45},
      notes: humanize(kalimba, {seed: 1101, timing: 0.03, vel: 0.1, length: 0.03, rubato: 0.05})},
    {name: "Viola", instrument: "viola", pan: -0.2, level: -2, reverb: 0.5, notes: humanize(viola, {seed: 1102, timing: 0.04, vel: 0.08, length: 0.03, rubato: 0.06})},
    // Water from the ceiling: a long, dark dotted-quarter echo, so every drop keeps falling after it lands.
    {name: "Echo drops", instrument: "echo-drops", pan: -0.35, level: -8, reverb: 0.6, delay: {send: 0.4, beats: 1.5, feedback: 0.5},
      notes: humanize(drops(DROP_SEED), {seed: 1103, timing: 0.02, vel: 0.1, length: 0.05, rubato: 0})},
    {name: "Halo pad", instrument: "halo-pad", pan: 0.25, level: -12, reverb: 0.6,
      notes: humanize([...held(HALO, 20, 28, 0.28), ...held(HALO, 28, END_BAR, 0.2)], {seed: 1104, timing: 0.04, vel: 0.06, length: 0.01, rubato: 0})},
    // The drone sits behind a low-pass filter: a cold, dark floor with no edge.
    {name: "Low drone", instrument: "bowed-pad", pan: 0, level: -1, reverb: 0.5, filter: 900,
      notes: humanize(drone, {seed: 1105, timing: 0.02, vel: 0.04, length: 0.005, rubato: 0})},
  ],
});
