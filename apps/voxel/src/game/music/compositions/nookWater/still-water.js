/**
 * "Still Water": an original still, reflective piece for the underground water nook (the drowned cathedral and the sunken library), about 2:45.
 * G lydian, 58 BPM, 4/4. Character: still water, light from far above, nothing moving fast. Low-passed slow strings hold the chords as if heard
 * through water; a fretless bass sits on the roots; a harp lets slow ripples rise through each bar; a vibraphone plays the motif with a half-note
 * echo (its reflection on the surface) and a little tape wobble (the shimmer of the water); in B a drowned choir hums under the harp's answer.
 * Lydian because its raised fourth (C#) over the tonic, heard as the A major chord over a held G bass, is the colour of light under water:
 * open and a little strange, never dark. Plain triads otherwise; cadences D - G.
 *
 * The motif (vibraphone): B D, a leap to A (the ninth), falling to G; it is answered over A/G a step higher. B gives the harp the motif turned
 * downwards over Bm Em A D; A' lifts the motif a third; C is nearly still (one long note a chord); the coda lets the last G ring.
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11, B 12-19, A' 20-27, C 28-35, coda 36-39.
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 40;
/** Beats each held note stops before the next chord, so the humanised tails never reach into the next harmony. */
const TAIL_GAP = 0.3;
const PITCH_CLASS = {C: 0, "C#": 1, D: 2, E: 4, "F#": 6, G: 7, A: 9, B: 11};

/** The chords as [first bar, bars, name]. "A/G" is the A major triad over the tonic's G in the bass: the lydian chord. */
const CHORDS = [
  [0, 2, "G"], [2, 2, "A/G"],
  [4, 2, "G"], [6, 2, "A/G"], [8, 2, "Em"], [10, 2, "D"],
  [12, 2, "Bm"], [14, 2, "Em"], [16, 2, "A"], [18, 2, "D"],
  [20, 2, "G"], [22, 2, "A/G"], [24, 2, "Bm"], [26, 2, "D"],
  [28, 2, "Em"], [30, 2, "G"], [32, 2, "A"], [34, 2, "D"],
  [36, 4, "G"],
];
/** Per chord: the bass, the triad (strings and choir, G3-F#4, written so the voices move by step) and the triad's names for the harp. */
const BASS = {G: "G2", "A/G": "G2", Em: "E2", D: "D2", Bm: "B1", A: "A1"};
const TRIAD = {G: ["G3", "B3", "D4"], "A/G": ["A3", "C#4", "E4"], Em: ["G3", "B3", "E4"], D: ["A3", "D4", "F#4"], Bm: ["B3", "D4", "F#4"], A: ["A3", "C#4", "E4"]};
const TONES = {G: ["G", "B", "D"], "A/G": ["A", "C#", "E"], Em: ["E", "G", "B"], D: ["D", "F#", "A"], Bm: ["B", "D", "F#"], A: ["A", "C#", "E"]};
/** The harp ripple: four rising chord tones a bar from this note up, one a beat, each left to ring for RIPPLE_RING beats. */
const RIPPLE_FLOOR = pitch("D4"), RIPPLE_RING = 2;
/** Bars of the harp's answer in B (no ripples there: the harp plays the tune). */
const B_BARS = [12, 20];

/** Pure function. Notes of a line written as [name, beat offset, length] placed at a bar. @example phrase(4, [["B4", 1, 1]], 0.5)[0].beat // 17 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. One held note per name for every chord in the bars [from, to). @example held(TRIAD, 0, 2, 0.3).length // 3 */
const held = (voicing, from, to, vel) => CHORDS.filter(([bar]) => bar >= from && bar < to)
  .flatMap(([bar, bars, name]) => voicing[name].map(n => ({beat: at(bar), dur: bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

/**
 * Pure function. The lowest `count` MIDI notes at or above `floor` whose pitch class is one of the names.
 * @example tonesFrom(["G", "B", "D"], 62, 4) // [62, 67, 71, 74]
 */
const tonesFrom = (names, floor, count) => {
  const pcs = names.map(n => PITCH_CLASS[n]), out = [];
  for (let p = floor; out.length < count; p++) if (pcs.includes(p % 12)) out.push(p);
  return out;
};

/** The harp ripples: every bar outside B, four rising chord tones; none in the last two bars (the G rings alone). */
const ripples = CHORDS.flatMap(([bar, bars, name]) => Array.from({length: bars}, (_, k) => bar + k))
  .filter(bar => (bar < B_BARS[0] || bar >= B_BARS[1]) && bar < END_BAR - 2)
  .flatMap(bar => {
    const name = CHORDS.findLast(([start]) => start <= bar)[2];
    return tonesFrom(TONES[name], RIPPLE_FLOOR, 4).map((p, i) => ({beat: at(bar, i), dur: RIPPLE_RING, pitch: p, vel: 0.26 + 0.04 * i}));
  });

const harpTune = phrase(12, [
  ["F#5", 1, 1], ["D5", 2, 1], ["B4", 3, 3], ["C#5", 6, 1], ["D5", 7, 1],
  ["E5", 9, 1], ["G5", 10, 1], ["B5", 11, 3], ["A5", 14, 1], ["G5", 15, 1],
  ["A5", 17, 1], ["E5", 18, 1], ["C#5", 19, 3], ["B4", 22, 1], ["C#5", 23, 1],
  ["D5", 24, 2], ["F#5", 26, 1], ["A5", 27, 3.6],
], 0.42);

const vibes = [
  ...phrase(4, [["B4", 1, 1], ["D5", 2, 1], ["A5", 3, 3], ["G5", 6, 1.5],
    ["C#5", 9, 1], ["E5", 10, 1], ["B5", 11, 3], ["A5", 14, 1.5],
    ["G5", 17, 1.5], ["F#5", 18.5, 0.5], ["E5", 19, 3], ["D5", 22, 1], ["B4", 23, 1],
    ["A4", 24, 2], ["D5", 26, 1], ["F#5", 27, 4.6]], 0.44),
  ...phrase(20, [["D5", 1, 1], ["G5", 2, 1], ["D6", 3, 3], ["B5", 6, 1.5],
    ["E5", 9, 1], ["A5", 10, 1], ["C#6", 11, 3], ["B5", 14, 1.5],
    ["B5", 17, 1.5], ["A5", 18.5, 0.5], ["F#5", 19, 3], ["E5", 22, 1], ["D5", 23, 1],
    ["E5", 24, 1], ["F#5", 25, 1], ["A5", 26, 2], ["D5", 28, 3]], 0.48),
  ...phrase(28, [["B5", 2, 4], ["B5", 10, 2], ["A5", 12, 3], ["C#6", 18, 4], ["A5", 26, 2], ["F#5", 28, 2.5],
    ["B5", 33, 2], ["G5", 35, 9]], 0.36),
];

const bass = CHORDS.map(([bar, bars, name]) => ({beat: at(bar), dur: bars * BAR - TAIL_GAP, pitch: pitch(BASS[name]), vel: 0.36}));

export const SONG = validateSong({
  id: "nookWater/still-water", title: "Still Water", theme: "nookWater", pool: "day", moods: [], room: "chapel",
  bpm: 58, beatsPerBar: BAR, key: {tonic: "G", mode: "lydian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "B", beat: at(12), bars: 8}, {name: "A'", beat: at(20), bars: 8},
    {name: "C", beat: at(28), bars: 8}, {name: "coda", beat: at(36), bars: END_BAR - 36}],
  tracks: [
    // The half-note echo is the motif's reflection on the surface; the gentle wobble is the shimmer of the water it reflects in.
    {name: "Vibraphone", instrument: "vibraphone", pan: 0.15, level: 0, reverb: 0.45, delay: {send: 0.3, beats: 2, feedback: 0.4}, wobble: 0.15,
      notes: humanize(vibes, {seed: 1201, timing: 0.03, vel: 0.1, length: 0.03, rubato: 0.06})},
    {name: "Harp", instrument: "harp", pan: -0.2, level: -2, reverb: 0.5,
      notes: humanize([...harpTune, ...ripples], {seed: 1202, timing: 0.04, vel: 0.12, length: 0.04, rubato: 0.05})},
    // The strings are heard through water: a low-pass that opens a little as light reaches down (B, A') and closes again for the stillness.
    {name: "Strings", instrument: "slow-strings", pan: 0, level: -6, reverb: 0.55,
      filter: [[at(0), 900], [at(12), 1600], [at(20), 2400], [at(28), 1200], [at(END_BAR), 700]],
      notes: humanize(held(TRIAD, 0, END_BAR, 0.32), {seed: 1203, timing: 0.03, vel: 0.06, length: 0.01, rubato: 0})},
    // The choir is far away under the water: dark filter, much reverb.
    {name: "Drowned choir", instrument: "space-voice", pan: 0.25, level: -11, reverb: 0.7, filter: 1500,
      notes: humanize(held(TRIAD, 12, 20, 0.3), {seed: 1204, timing: 0.04, vel: 0.06, length: 0.01, rubato: 0})},
    {name: "Fretless bass", instrument: "fretless-bass", pan: 0, level: -5, reverb: 0.35, notes: humanize(bass, {seed: 1205, timing: 0.02, vel: 0.05, length: 0.01, rubato: 0})},
  ],
});
