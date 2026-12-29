/**
 * "Squall Line": an original piece for the heavy storm (storm night pool, the thunder half), about 2:50. E phrygian, 60 BPM, 4/4.
 * Character: weather and unease without harsh clashes. A low contrabass pulse ("lub-dub" on beat 1 and the and-of-2) is the storm's heartbeat;
 * tremolo strings hold plain triads whose low-pass filter opens and closes like gusts; a lonely shakuhachi carries the tune with a dark
 * dotted-quarter echo; an english horn answers it in the middle section; a sweep pad blows through as wind; soft timpani hits are distant thunder.
 * Phrygian because its flat second (F over E) gives the dread without any dissonance: the F major chord simply sits a semitone above the tonic chord,
 * and the cadences are F - Em (the phrygian cadence) and Am - Em (plagal). Every chord is a triad, so the tune can lean on chord tones and keep the
 * semitone colours (C against B, F against E) as short passing notes.
 *
 * The motif: a rising minor triad (E G B), the phrygian sigh (C falling to B), a falling line. It comes back a third higher (B), turned upside down
 * and lower on the english horn (C), and stretched out at the end (D).
 *
 * Form (bars of 4 beats): intro 0-3 (pulse and closed strings), A 4-11 (the motif), B 12-19 (the motif a third up, the wind enters),
 * gust 20-23 (no tune: space between gusts, thunder), C 24-31 (english horn, a falling Am G F Em), D 32-41 (the motif stretched, the last Em rings).
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 42;

/** The chords as [first bar, bars, name]. */
const CHORDS = [
  [0, 4, "Em"],
  [4, 2, "Em"], [6, 2, "F"], [8, 2, "Am"], [10, 2, "Em"],
  [12, 2, "C"], [14, 2, "Dm"], [16, 2, "F"], [18, 2, "Em"],
  [20, 4, "Em"],
  [24, 2, "Am"], [26, 2, "G"], [28, 2, "F"], [30, 2, "Em"],
  [32, 2, "Em"], [34, 2, "F"], [36, 2, "Am"], [38, 4, "Em"],
];
/** Each chord's pulse root (contrabass range), its tremolo-strings triad (E3-C4, written out so the voices move by step), and its wind fifth (sweep pad). */
const BASS = {Em: "E2", F: "F2", Am: "A1", C: "C2", Dm: "D2", G: "G1"};
const TRIAD = {Em: ["E3", "G3", "B3"], F: ["F3", "A3", "C4"], Am: ["E3", "A3", "C4"], C: ["E3", "G3", "C4"], Dm: ["D3", "F3", "A3"], G: ["D3", "G3", "B3"]};
const FIFTH = {Em: ["E4", "B4"], F: ["F4", "C5"], Am: ["A3", "E4"], C: ["C4", "G4"], Dm: ["D4", "A4"], G: ["G3", "D4"]};
/** The gaps a held chord note leaves before the next chord (beats), so tails never overlap the next harmony. */
const TAIL_GAP = 0.25;
/** The pulse: [beat in the bar, length, velocity]: a heavy beat 1 and a softer pickup on the and-of-2 (a heartbeat); bars 2-4 of the gust keep only beat 1. */
const PULSE = [[0, 1.2, 0.5], [1.5, 0.9, 0.34]];
const GUST_BARS = [21, 22, 23];
/** Bars of distant thunder (soft timpani on the tonic, only over E minor so it never rubs the bass). */
const THUNDER = [[0, 6, 0.3], [10, 5, 0.26], [20, 7, 0.42], [22, 6, 0.32], [38, 12, 0.3]];

/** Pure function. Notes of a line written as [name, beat offset, length, vel?] placed at a bar. @example phrase(4, [["E4", 1, 0.5]], 0.5)[0].beat // 17 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. One held note per name for every chord in the bars [from, to), each lasting the chord minus TAIL_GAP. @example held(TRIAD, 0, 4, 0.3).length // 3 */
const held = (voicing, from, to, vel) => CHORDS.filter(([bar]) => bar >= from && bar < to)
  .flatMap(([bar, bars, name]) => voicing[name].map(n => ({beat: at(bar), dur: bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

/** The low pulse: every bar of every chord, the heartbeat pattern on the chord's root; the last chord gets a single long low note to ring. */
const pulse = CHORDS.flatMap(([bar, bars, name]) => Array.from({length: bars}, (_, k) => bar + k).flatMap(b => {
  if (b >= END_BAR - 2) return b === END_BAR - 2 ? [{beat: at(b), dur: 2 * BAR - TAIL_GAP, pitch: pitch(BASS[name]), vel: 0.4}] : [];
  const steps = GUST_BARS.includes(b) ? PULSE.slice(0, 1) : PULSE;
  return steps.map(([beat, dur, vel]) => ({beat: at(b, beat), dur, pitch: pitch(BASS[name]), vel}));
}));

/** Shakuhachi: the motif (A), a third higher (B), stretched (D); silent in the gust and in C (the english horn's turn). */
const shakuhachi = [
  ...phrase(4, [["E4", 1, 0.5], ["G4", 1.5, 0.5], ["B4", 2, 2.5], ["C5", 4.5, 0.5], ["B4", 5, 1], ["A4", 6, 0.5], ["G4", 6.5, 1.5],
    ["A4", 9, 1], ["C5", 10, 2], ["A4", 12, 1], ["G4", 13, 0.5], ["F4", 13.5, 2.5],
    ["E5", 17, 1.5], ["D5", 18.5, 0.5], ["C5", 19, 1], ["B4", 20, 1], ["A4", 21, 3],
    ["G4", 25, 1.5], ["F4", 26.5, 0.5], ["E4", 27, 4.75]], 0.5),
  ...phrase(12, [["G4", 1, 0.5], ["C5", 1.5, 0.5], ["E5", 2, 2.5], ["F5", 4.5, 0.5], ["E5", 5, 1], ["D5", 6, 0.5], ["C5", 6.5, 1.5],
    ["D5", 9, 1], ["F5", 10, 2], ["E5", 12, 1], ["D5", 13, 0.5], ["C5", 13.5, 0.5], ["A4", 14, 2],
    ["C5", 17, 1], ["A4", 18, 1], ["F4", 19, 1], ["G4", 20, 1.5], ["A4", 21.5, 0.5], ["C5", 22, 2],
    ["B4", 24, 2], ["C5", 26, 0.5], ["B4", 26.5, 1.5], ["G4", 28, 1], ["E4", 29, 2.75]], 0.56),
  ...phrase(32, [["E4", 1, 1], ["G4", 2, 1], ["B4", 3, 3], ["C5", 6, 0.5], ["B4", 6.5, 1.5],
    ["A4", 9, 1], ["C5", 10, 3], ["A4", 13, 1], ["F4", 14, 2],
    ["E5", 17, 2], ["C5", 19, 1], ["B4", 20, 1], ["A4", 21, 3],
    ["G4", 25, 1.5], ["F4", 26.5, 0.5], ["E4", 27, 9]], 0.46),
];

/** English horn: the answer in C, the motif turned downwards and an octave lower, over the falling Am G F Em. */
const englishHorn = phrase(24, [
  ["E4", 0, 1.5], ["D4", 1.5, 0.5], ["C4", 2, 2], ["E4", 4, 1], ["A4", 5, 1.5], ["G4", 6.5, 0.5], ["E4", 7, 1],
  ["D4", 8, 1.5], ["B3", 9.5, 0.5], ["G3", 10, 1], ["A3", 11, 1], ["B3", 12, 2], ["D4", 14, 1], ["C4", 15, 0.75],
  ["A3", 16, 1], ["C4", 17, 1], ["F4", 18, 2], ["E4", 20, 0.5], ["D4", 20.5, 0.5], ["C4", 21, 1], ["A3", 22, 2],
  ["B3", 24, 1.5], ["C4", 25.5, 0.5], ["B3", 26, 1], ["G3", 27, 1], ["E3", 28, 3.75],
], 0.5);

/** Timpani thunder: one soft low E per THUNDER entry. */
const thunder = THUNDER.map(([bar, dur, vel]) => ({beat: at(bar), dur, pitch: pitch("E2"), vel}));

export const SONG = validateSong({
  id: "storm/squall-line", title: "Squall Line", theme: "storm", pool: "night", moods: ["rain"], room: "hall",
  bpm: 60, beatsPerBar: BAR, key: {tonic: "E", mode: "phrygian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "B", beat: at(12), bars: 8}, {name: "gust", beat: at(20), bars: 4},
    {name: "C", beat: at(24), bars: 8}, {name: "D", beat: at(32), bars: END_BAR - 32}],
  tracks: [
    // The echo: a dotted-quarter repeat that grows darker, so each phrase of the lonely flute is answered by the storm a beat and a half later.
    {name: "Shakuhachi", instrument: "shakuhachi", pan: 0.1, level: 0, reverb: 0.45, delay: {send: 0.28, beats: 1.5, feedback: 0.42},
      notes: humanize(shakuhachi, {seed: 701, timing: 0.04, vel: 0.1, length: 0.04, rubato: 0.06})},
    // A shorter eighth-note echo, lower in the mix: the answer sounds closer, under the eaves.
    {name: "English horn", instrument: "english-horn", pan: -0.25, level: -2, reverb: 0.45, delay: {send: 0.18, beats: 0.75, feedback: 0.3},
      notes: humanize(englishHorn, {seed: 702, timing: 0.04, vel: 0.1, length: 0.04, rubato: 0.05})},
    // The filter is the gusts: closed and dark in the intro, opening through B into the gust, closing for C, opening again and shutting at the end.
    {name: "Tremolo strings", instrument: "tremolo-strings", pan: 0, level: -6, reverb: 0.5,
      filter: [[at(0), 450], [at(4), 900], [at(12), 2000], [at(20), 3400], [at(24), 1100], [at(32), 1700], [at(38), 2600], [at(END_BAR), 600]],
      notes: humanize(held(TRIAD, 0, END_BAR, 0.34), {seed: 703, timing: 0.03, vel: 0.08, length: 0.01, rubato: 0})},
    // Wind: the pad swells in only where the storm leans on the house (B, the gust, D); its own filter rises and falls with each gust,
    // and a little wobble lets the wind bend the pitch.
    {name: "Wind pad", instrument: "sweep-pad", pan: 0.2, level: -9, reverb: 0.6, wobble: 0.2,
      filter: [[at(12), 400], [at(16), 1800], [at(19), 700], [at(20), 600], [at(22), 4000], [at(24), 500], [at(32), 500], [at(36), 2500], [at(41), 400]],
      notes: humanize([...held(FIFTH, 12, 24, 0.3), ...held(FIFTH, 32, END_BAR, 0.26)], {seed: 704, timing: 0.05, vel: 0.08, length: 0.01, rubato: 0})},
    {name: "Low pulse", instrument: "contrabass", pan: -0.05, level: -4, reverb: 0.3, notes: humanize(pulse, {seed: 705, timing: 0.02, vel: 0.08, length: 0.03, rubato: 0.02})},
    {name: "Thunder", instrument: "timpani", pan: 0, level: -8, reverb: 0.6, notes: humanize(thunder, {seed: 706, timing: 0.05, vel: 0.1, length: 0.02, rubato: 0})},
  ],
});
