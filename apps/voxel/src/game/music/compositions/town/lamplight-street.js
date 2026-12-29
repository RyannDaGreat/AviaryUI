/**
 * "Lamplight Street": an original slow folk waltz for a town at night, about 2:40. D major, 80 BPM, 3/4.
 * Character: lamplit and warm, a little folk, unhurried. A nylon guitar fingerpicks every bar (the low root, then the chord tones above), a soft
 * whistle (the tin whistle's own key, D) sings the tune with a light dotted-eighth echo, a reed organ breathes held chords from the B part on, and an
 * accordion takes the tune in B, lower and darker, in B minor. Plain triads throughout and the tune leans on chord tones on every downbeat, so
 * nothing rubs; the colour comes from the relative minor and the F#m (iii) in B. 3/4 because a waltz sways like a lantern on a hook.
 *
 * The motif: a dotted step down (F# E D) and a leap up to A; the answer climbs to D6 and falls home. A' keeps the first phrase and gives it a new,
 * higher second phrase (the evening's high point, E6 over Em); A'' is the shortest return; the coda slows on G - A - D.
 *
 * Form (bars of 3 beats): intro 0-3 (guitar alone), A 4-19 (whistle), B 20-35 (accordion tune, organ enters), A' 36-51 (whistle, new second phrase),
 * A'' 52-63 (whistle, short), coda 64-67 (the last D rings). Original: the tune and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 3;
const at = (bar, beat = 0) => bar * BAR + beat;
const PITCH_CLASS = {C: 0, "C#": 1, D: 2, E: 4, F: 5, "F#": 6, G: 7, A: 9, B: 11};
/** Each chord: the guitar's low root and the triad's pitch classes. */
const CHORD = {
  D: {bass: "D3", tones: ["D", "F#", "A"]}, G: {bass: "G2", tones: ["G", "B", "D"]}, A: {bass: "A2", tones: ["A", "C#", "E"]},
  Bm: {bass: "B2", tones: ["B", "D", "F#"]}, Em: {bass: "E2", tones: ["E", "G", "B"]}, "F#m": {bass: "F#2", tones: ["F#", "A", "C#"]},
};
/** Lowest notes of the guitar's upper voices and of the organ: a fourth or more above every bass note, so the low end stays clear. */
/** Beats the last chord stops before the final barline, so the humanised lengths (up to 5% longer) never spill a stray fragment into a new bar. */
const LAST_GAP = 0.4;
const GUITAR_FLOOR = pitch("G3"), ORGAN_FLOOR = pitch("A3");

/** The chords per section, one per bar. */
const INTRO = ["D", "G", "D", "A"];
const A_CHORDS = ["D", "D", "G", "D", "Bm", "Em", "A", "A", "D", "D", "G", "G", "Em", "A", "D", "D"];
const B_CHORDS = ["Bm", "Bm", "G", "G", "Em", "Em", "F#m", "F#m", "G", "A", "Bm", "G", "Em", "Em", "A", "A"];
const A2_CHORDS = [...A_CHORDS.slice(0, 8), "Bm", "G", "Em", "A", "D", "G", "A", "D"];
const A3_CHORDS = [...A_CHORDS.slice(0, 8), "Em", "A", "D", "D"];
const CODA = ["G", "A", "D", "D"];
const SECTIONS = [["intro", INTRO], ["A", A_CHORDS], ["B", B_CHORDS], ["A'", A2_CHORDS], ["A''", A3_CHORDS], ["coda", CODA]];
const CHORDS = SECTIONS.flatMap(([, list]) => list);
/** First bar of each section. */
const START = Object.fromEntries(SECTIONS.map(([name], i) => [name, SECTIONS.slice(0, i).reduce((sum, [, list]) => sum + list.length, 0)]));

/** The whistle tune, one list of [name, beat in bar, length] per bar. */
const PHRASE_1 = [
  [["F#5", 0, 1.5], ["E5", 1.5, 0.5], ["D5", 2, 1]], [["F#5", 0, 1], ["A5", 1, 2]], [["B5", 0, 1.5], ["A5", 1.5, 0.5], ["G5", 2, 1]], [["F#5", 0, 2]],
  [["F#5", 0, 1], ["B5", 1, 1], ["D6", 2, 1]], [["E6", 0, 1.5], ["D6", 1.5, 0.5], ["B5", 2, 1]], [["C#6", 0, 1], ["A5", 1, 1], ["E5", 2, 1]], [["A5", 0, 2]],
];
const PHRASE_2 = [
  [["F#5", 0, 1.5], ["E5", 1.5, 0.5], ["D5", 2, 1]], [["F#5", 0, 1], ["A5", 1, 1], ["D6", 2, 1]], [["D6", 0, 1.5], ["B5", 1.5, 0.5], ["G5", 2, 1]], [["B5", 0, 1], ["A5", 1, 1], ["G5", 2, 1]],
  [["G5", 0, 1.5], ["F#5", 1.5, 0.5], ["E5", 2, 1]], [["E5", 0, 1.5], ["F#5", 1.5, 0.5], ["G5", 2, 0.5], ["E5", 2.5, 0.5]], [["D5", 0, 3]], [],
];
/** A': the new, higher second phrase (over Bm G Em A D G A D). */
const PHRASE_2_HIGH = [
  [["D6", 0, 1.5], ["C#6", 1.5, 0.5], ["B5", 2, 1]], [["G5", 0, 1], ["B5", 1, 1], ["D6", 2, 1]], [["E6", 0, 2], ["D6", 2, 1]], [["C#6", 0, 1.5], ["B5", 1.5, 0.5], ["A5", 2, 1]],
  [["F#5", 0, 1], ["A5", 1, 1], ["D6", 2, 1]], [["B5", 0, 1.5], ["A5", 1.5, 0.5], ["G5", 2, 1]], [["E5", 0, 1], ["A5", 1, 1], ["C#6", 2, 1]], [["D6", 0, 3]],
];
const CODA_TUNE = [[["B5", 0, 3]], [["A5", 0, 1.5], ["G5", 1.5, 0.5], ["E5", 2, 1]], [["D5", 0, 2 * BAR - LAST_GAP]], []];
/** The accordion tune of B (B minor colour, a sixth lower than the whistle). */
const B_TUNE = [
  [["B4", 0, 2], ["A4", 2, 1]], [["F#4", 0, 3]], [["G4", 0, 1], ["B4", 1, 1], ["D5", 2, 1]], [["D5", 0, 1.5], ["B4", 1.5, 0.5], ["G4", 2, 1]],
  [["G4", 0, 1.5], ["A4", 1.5, 0.5], ["B4", 2, 1]], [["E5", 0, 2], ["D5", 2, 1]], [["C#5", 0, 2], ["A4", 2, 1]], [["F#4", 0, 3]],
  [["G4", 0, 1], ["B4", 1, 1], ["D5", 2, 1]], [["E5", 0, 1.5], ["D5", 1.5, 0.5], ["C#5", 2, 1]], [["D5", 0, 2], ["B4", 2, 1]], [["G4", 0, 1.5], ["A4", 1.5, 0.5], ["B4", 2, 1]],
  [["B4", 0, 1], ["E5", 1, 2]], [["D5", 0, 1.5], ["B4", 1.5, 0.5], ["G4", 2, 1]], [["A4", 0, 1.5], ["B4", 1.5, 0.5], ["C#5", 2, 1]], [["C#5", 0, 3]],
];

/** Pure function. Notes of a tune written per bar, starting at a bar. @example bars(2, [[["D5", 0, 3]]], 0.5)[0].beat // 6 */
const bars = (startBar, perBar, vel) => perBar.flatMap((items, i) => line(at(startBar + i), items, vel));

/**
 * Pure function. The lowest `count` MIDI notes at or above `floor` whose pitch class is in the chord.
 * @example tonesFrom(["G", "B", "D"], 55, 3) // [55, 59, 62]
 */
const tonesFrom = (names, floor, count) => {
  const pcs = names.map(n => PITCH_CLASS[n]), out = [];
  for (let p = floor; out.length < count; p++) if (pcs.includes(((p % 12) + 12) % 12)) out.push(p);
  return out;
};

/** The guitar's picking patterns: [voice (0 = bass, 1..3 = upper tones low to high), beat, length]. A plain one for most bars, a busier one for every fourth bar. */
const PICK = [[0, 0, 3], [1, 1, 0.5], [2, 1.5, 0.5], [3, 2, 0.5], [2, 2.5, 0.5]];
const PICK_FILL = [[0, 0, 3], [2, 0.5, 0.5], [3, 1, 0.5], [1, 1.5, 0.5], [3, 2, 0.5], [2, 2.5, 0.5]];
/** The guitar: every bar picked, the last two bars a single slow roll that rings. */
const guitar = CHORDS.flatMap((name, bar) => {
  const {bass, tones} = CHORD[name], voices = [pitch(bass), ...tonesFrom(tones, GUITAR_FLOOR, 3)];
  if (bar === CHORDS.length - 2) return voices.map((p, i) => ({beat: at(bar, i * 0.25), dur: 2 * BAR - i * 0.25 - LAST_GAP, pitch: p, vel: 0.36}));
  if (bar === CHORDS.length - 1) return [];
  const pattern = bar % 4 === 3 ? PICK_FILL : PICK;
  return pattern.map(([v, beat, dur]) => ({beat: at(bar, beat), dur, pitch: voices[v], vel: v === 0 ? 0.42 : 0.3}));
});

/** The reed organ: a held triad per bar from B to the end (the last two bars held as one). */
const organ = CHORDS.flatMap((name, bar) => {
  if (bar < START.B || bar === CHORDS.length - 1) return [];
  const dur = bar === CHORDS.length - 2 ? 2 * BAR - LAST_GAP : BAR - 0.1;
  return tonesFrom(CHORD[name].tones, ORGAN_FLOOR, 3).map(p => ({beat: at(bar), dur, pitch: p, vel: bar < START["A'"] ? 0.24 : 0.28}));
});

const whistle = [
  ...bars(START.A, [...PHRASE_1, ...PHRASE_2], 0.46),
  ...bars(START["A'"], [...PHRASE_1, ...PHRASE_2_HIGH], 0.5),
  ...bars(START["A''"], [...PHRASE_1, ...PHRASE_2.slice(4)], 0.42),
  ...bars(START.coda, CODA_TUNE, 0.38),
];

export const SONG = validateSong({
  id: "town/lamplight-street", title: "Lamplight Street", theme: "town", pool: "night", moods: ["night", "dusk"], room: "chamber",
  bpm: 80, beatsPerBar: BAR, key: {tonic: "D", mode: "major"},
  form: SECTIONS.map(([name, list]) => ({name, beat: at(START[name]), bars: list.length})),
  tracks: [
    // A light dotted-eighth echo: the whistle sounds as if it carried down a stone street between the houses.
    {name: "Whistle", instrument: "whistle", pan: 0.15, level: -1, reverb: 0.35, delay: {send: 0.2, beats: 0.75, feedback: 0.25},
      notes: humanize(whistle, {seed: 801, timing: 0.03, vel: 0.1, length: 0.04, rubato: 0.05})},
    {name: "Accordion", instrument: "accordion", pan: -0.2, level: -2, reverb: 0.3, notes: humanize(bars(START.B, B_TUNE, 0.42), {seed: 802, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.05})},
    {name: "Guitar", instrument: "nylon-guitar", pan: -0.1, level: -1, reverb: 0.3, notes: humanize(guitar, {seed: 803, timing: 0.02, vel: 0.12, length: 0.05, rubato: 0.04})},
    // The organ is low-passed so it glows under the tune like lamplight rather than speaking over it.
    {name: "Reed organ", instrument: "reed-organ", pan: 0.1, level: -9, reverb: 0.4, filter: 1800,
      notes: humanize(organ, {seed: 804, timing: 0.02, vel: 0.06, length: 0.01, rubato: 0})},
  ],
});
