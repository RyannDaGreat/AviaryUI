/**
 * "Dripstone": an original patient piece for caves by day, about 2:40. A mixolydian, 60 BPM, 4/4.
 * Character: dripping, glassy, patient. An electric piano plays a slow motif with a half-note echo and a gentle tape wobble (glassy, slightly
 * blurred, as if heard across a large wet hall); a bowed pad holds the chords with a filter that opens and closes over minutes; a harp plucks each
 * root and fifth once and lets them ring; celesta drops fall at seeded, uneven places with a quarter-note echo like water from the stalactites, joined
 * by glockenspiel drops near the end; in B a music box takes the tune high. Mixolydian because its flat seventh (the G major chord) lifts the
 * major key into something open and unhurried with no pull of a leading tone; cadences D - A (plagal) and Em - A.
 *
 * The motif (electric piano): E A B, rising to C#, then an answer falling from D over G. A' moves it onto F#m; B (music box) climbs over
 * D Bm G Em; A'' is the motif again with more drops; the coda closes D - A.
 *
 * Form (bars of 4 beats): intro 0-3 (pad, harp, first drops), A 4-11, A' 12-19, B 20-27, A'' 28-35, coda 36-39 (the last A rings).
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, rng} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 40;
/** Beats each held note stops before the next chord, so the humanised tails never reach into the next harmony. */
const TAIL_GAP = 0.3;

/** The chords as [first bar, bars, name]. */
const CHORDS = [
  [0, 2, "A"], [2, 2, "A"],
  [4, 2, "A"], [6, 2, "G"], [8, 2, "D"], [10, 2, "A"],
  [12, 2, "F#m"], [14, 2, "G"], [16, 2, "Em"], [18, 2, "A"],
  [20, 2, "D"], [22, 2, "Bm"], [24, 2, "G"], [26, 2, "Em"],
  [28, 2, "A"], [30, 2, "G"], [32, 2, "D"], [34, 2, "A"],
  [36, 2, "D"], [38, 2, "A"],
];
/** Per chord: its pitch classes (for the drops), the pad triad (D3-D4) and the harp's root and fifth (a fifth apart, low but never muddy). */
const PCS = {A: [9, 1, 4], G: [7, 11, 2], D: [2, 6, 9], Em: [4, 7, 11], "F#m": [6, 9, 1], Bm: [11, 2, 6]};
const PAD = {A: ["E3", "A3", "C#4"], G: ["D3", "G3", "B3"], D: ["F#3", "A3", "D4"], Em: ["E3", "G3", "B3"], "F#m": ["F#3", "A3", "C#4"], Bm: ["F#3", "B3", "D4"]};
const HARP = {A: ["A2", "E3"], G: ["G2", "D3"], D: ["D2", "A2"], Em: ["E2", "B2"], "F#m": ["F#2", "C#3"], Bm: ["B1", "F#2"]};
/** Drops: register (C6 up to B6), how long each rings (shortest, longest beats), and how many fall per bar on average. */
const DROP_LOW = pitch("C6"), DROP_RING = [0.5, 2], CELESTA_PER_BAR = 0.3, GLOCK_PER_BAR = 0.35;

/** Pure function. Notes of a line written as [name, beat offset, length] placed at a bar. @example phrase(4, [["E4", 1, 1]], 0.5)[0].beat // 17 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. One held note per name for every chord in the bars [from, to). @example held(PAD, 0, 4, 0.3).length // 3 */
const held = (voicing, from, to, vel) => CHORDS.filter(([bar]) => bar >= from && bar < to)
  .flatMap(([bar, bars, name]) => voicing[name].map(n => ({beat: at(bar), dur: bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

/**
 * Pure function. Seeded drops in the bars [from, to): for every chord about `perBar` single high chord tones per bar at uneven beats, each ringing
 * its own time.
 * @example drops(0, 40, 0.3, 1).every(n => n.pitch >= DROP_LOW && n.pitch < DROP_LOW + 12) // true
 */
const drops = (from, to, perBar, seed) => {
  const r = rng(seed);
  return CHORDS.filter(([bar]) => bar >= from && bar < to).flatMap(([bar, bars, name]) => Array.from({length: Math.max(1, Math.round(bars * perBar))}, () => {
    const pc = PCS[name][Math.floor(r() * 3)], beat = at(bar) + r() * (bars * BAR - DROP_RING[1]);
    return {beat, dur: DROP_RING[0] + r() * (DROP_RING[1] - DROP_RING[0]), pitch: DROP_LOW + ((pc - DROP_LOW) % 12 + 12) % 12, vel: 0.2 + 0.15 * r()};
  }));
};

const MOTIF = [["E4", 1, 1], ["A4", 2, 1], ["B4", 3, 1], ["C#5", 4, 3],
  ["D5", 9, 1.5], ["B4", 10.5, 0.5], ["G4", 11, 3],
  ["F#4", 17, 1], ["A4", 18, 1], ["D5", 19, 2], ["E5", 21, 1], ["D5", 22, 1],
  ["C#5", 24, 3], ["B4", 27, 0.5], ["A4", 27.5, 3.5]];
const epiano = [
  ...phrase(4, MOTIF, 0.44),
  ...phrase(12, [["A4", 1, 1], ["C#5", 2, 1], ["E5", 3, 1], ["F#5", 4, 3],
    ["G5", 9, 1.5], ["D5", 10.5, 0.5], ["B4", 11, 3],
    ["G4", 17, 1], ["B4", 18, 1], ["E5", 19, 2], ["D5", 21, 1], ["B4", 22, 1],
    ["C#5", 24, 1.5], ["B4", 25.5, 0.5], ["A4", 26, 5]], 0.46),
  ...phrase(28, MOTIF, 0.42),
  ...phrase(36, [["F#4", 1, 1], ["A4", 2, 1], ["D5", 3, 3], ["C#5", 8, 2], ["A4", 10, 5.6]], 0.38),
];
const musicBox = phrase(20, [
  ["F#5", 0, 1], ["A5", 1, 1], ["D6", 2, 2], ["C#6", 4, 1], ["A5", 5, 2],
  ["B5", 8, 1.5], ["A5", 9.5, 0.5], ["F#5", 10, 2], ["D5", 12, 2],
  ["G5", 16, 1], ["B5", 17, 1], ["D6", 18, 2], ["E6", 20, 1], ["D6", 21, 2],
  ["B5", 24, 2], ["G5", 26, 1], ["E5", 27, 3],
], 0.4);
const harp = CHORDS.flatMap(([bar, bars, name]) => HARP[name].map((n, i) => ({beat: at(bar, i * 0.5), dur: bars * BAR - TAIL_GAP - i * 0.5, pitch: pitch(n), vel: 0.34})));

export const SONG = validateSong({
  id: "cave/dripstone", title: "Dripstone", theme: "cave", pool: "day", moods: [], room: "cave",
  bpm: 60, beatsPerBar: BAR, key: {tonic: "A", mode: "mixolydian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A'", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "A''", beat: at(28), bars: 8}, {name: "coda", beat: at(36), bars: END_BAR - 36}],
  tracks: [
    // A half-note echo and tape wobble: the glassy electric piano blurs a little, as if heard across a large wet hall.
    {name: "Electric piano", instrument: "electric-piano", pan: -0.1, level: 0, reverb: 0.45, wobble: 0.3, delay: {send: 0.25, beats: 2, feedback: 0.35},
      notes: humanize(epiano, {seed: 1501, timing: 0.04, vel: 0.1, length: 0.04, rubato: 0.06})},
    {name: "Music box", instrument: "music-box", pan: 0.2, level: 0, reverb: 0.5, notes: humanize(musicBox, {seed: 1502, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.04})},
    // A quarter-note echo with long feedback: each drop keeps dripping after it lands. The drops rest in B while the music box sings.
    {name: "Celesta drops", instrument: "celesta", pan: 0.35, level: -8, reverb: 0.6, delay: {send: 0.35, beats: 1, feedback: 0.5},
      notes: humanize([...drops(0, 20, CELESTA_PER_BAR, 1511), ...drops(28, END_BAR - 2, CELESTA_PER_BAR, 1513)], {seed: 1503, timing: 0.02, vel: 0.1, length: 0.05, rubato: 0})},
    {name: "Glockenspiel drops", instrument: "glockenspiel", pan: -0.35, level: -11, reverb: 0.6, delay: {send: 0.3, beats: 1.5, feedback: 0.4},
      notes: humanize(drops(28, END_BAR - 2, GLOCK_PER_BAR, 1512), {seed: 1504, timing: 0.02, vel: 0.1, length: 0.05, rubato: 0})},
    // The pad's filter opens and closes over minutes, so the room seems to breathe without anything moving fast.
    {name: "Bowed pad", instrument: "bowed-pad", pan: 0, level: -9, reverb: 0.55,
      filter: [[at(0), 1000], [at(12), 1800], [at(20), 2600], [at(28), 1400], [at(END_BAR), 500]],
      notes: humanize(held(PAD, 0, END_BAR, 0.3), {seed: 1505, timing: 0.03, vel: 0.05, length: 0.01, rubato: 0})},
    {name: "Harp", instrument: "harp", pan: -0.25, level: -5, reverb: 0.45, notes: humanize(harp, {seed: 1506, timing: 0.02, vel: 0.08, length: 0.02, rubato: 0})},
  ],
});
