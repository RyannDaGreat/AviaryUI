/**
 * "Powder": an original day piece for the snow (about 2:40). D major, 66 BPM, 4/4, room "chamber".
 * Character: fresh snow in daylight, hushed and still, the C418 kind of patience. A bright piano, played softly, does almost everything: its left hand builds each chord
 * one note at a time (root, fifth, tenth) and lets it ring; its right hand plays a short tune and then waits a whole beat or more. A string section holds
 * the triads very quietly behind it. A vibraphone drops a few high chord tones off the beat with a dotted-eighth echo, like powder sliding off a branch
 * and glittering as it falls. Different from the other snow day song (Hush: celesta and slow strings in F lydian): a bright piano in plain daylight major, a dry
 * small room instead of a hall, so the snow sounds close and muffled.
 *
 * The motif: up a fifth, down a third, a step down (D - A - F# - E). B turns it over (down a fifth, up a third: F# - B - D - E); the C section plays it at
 * half speed (augmentation) while the vibraphone glitters more; the coda plays it once more over IV and ends plagal (G - D).
 *
 * Form (bars of 4 beats): intro 0-3 (left hand and strings), A 4-11 (ends on V), B 12-19 (B minor colour, ends on V), A' 20-27 (full cadence A - D),
 * C 28-35 (augmented motif), coda 36-41 (plagal, the last D rings).
 *
 * Clash rules kept by hand: strings hold plain triads; every right-hand note of a beat or longer is a chord tone or a whole step from every chord tone;
 * vibraphone notes are chord tones under a beat long; only the left hand's root sounds under C3. The tune stays at or under A5, the vibraphone at or above B5.
 * Original: motif and chord order written here.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, rng} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 42;
/** The last chord rings this many beats past the final bar line. */
const RING_BEATS = 6;

/** Chord name -> [left-hand root, third above the root in semitones, string triad, chord pitch classes]. */
const CHORD = {
  D: ["D2", 4, ["A3", "D4", "F#4"], ["D", "F#", "A"]], "F#m": ["F#2", 3, ["A3", "C#4", "F#4"], ["F#", "A", "C#"]], G: ["G2", 4, ["B3", "D4", "G4"], ["G", "B", "D"]],
  Em: ["E2", 3, ["B3", "E4", "G4"], ["E", "G", "B"]], A: ["A2", 4, ["A3", "C#4", "E4"], ["A", "C#", "E"]], Bm: ["B2", 3, ["B3", "D4", "F#4"], ["B", "D", "F#"]],
};
/** One chord per bar, from bar 0. */
const BARS = [
  "D", "G", "D", "G",                               // intro
  "D", "F#m", "G", "D", "Em", "G", "A", "A",        // A
  "Bm", "G", "D", "A", "Bm", "G", "Em", "A",        // B
  "D", "F#m", "G", "D", "Em", "A", "D", "D",        // A'
  "G", "D", "A", "Bm", "G", "D", "Em", "A",         // C
  "G", "D", "Em", "A", "G", "D",                    // coda
];

/** Pure function. A phrase placed at a bar. @example phrase(4, [["D5", 0, 1]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** A (four bars): the motif and its echo, a long rest after each two bars. Played again at the start of A'. */
const A_HEAD = [
  [0, [["D5", 0, 1], ["A5", 1, 1.5], ["F#5", 2.5, 0.5], ["E5", 3, 1]]],
  [1, [["F#5", 0, 3]]],
  [2, [["G5", 0, 1], ["D5", 1, 1], ["B4", 2, 2]]],
  [3, [["A4", 0, 3]]],
];
/** Pure function. A list of [bar offset, items] placed from a bar. @example placed(A_HEAD, 4, 0.4)[0].beat // 16 */
const placed = (list, bar, vel) => list.flatMap(([offset, items]) => phrase(bar + offset, items, vel));

const TUNE = [
  ...placed(A_HEAD, 4, 0.4),
  ...phrase(8, [["E5", 0, 1], ["G5", 1, 1.5], ["F#5", 2.5, 0.5], ["E5", 3, 1]], 0.42),
  ...phrase(9, [["D5", 0, 3]], 0.38),
  ...phrase(10, [["C#5", 0, 1], ["E5", 1, 1], ["A5", 2, 2]], 0.42),
  ...phrase(11, [["E5", 0, 2]], 0.36),
  // B: the motif turned over, in B minor colour
  ...phrase(12, [["F#5", 0, 1], ["B4", 1, 1.5], ["D5", 2.5, 0.5], ["E5", 3, 1]], 0.44),
  ...phrase(13, [["D5", 0, 3]], 0.4),
  ...phrase(14, [["A5", 0, 1], ["D5", 1, 1.5], ["F#5", 2.5, 0.5], ["E5", 3, 1]], 0.46),
  ...phrase(15, [["E5", 0, 3]], 0.42),
  ...phrase(16, [["F#5", 0, 1], ["B4", 1, 1.5], ["C#5", 2.5, 0.5], ["D5", 3, 1]], 0.44),
  ...phrase(17, [["B4", 0, 2], ["D5", 2, 1], ["G5", 3, 1]], 0.44),
  ...phrase(18, [["G5", 0, 1.5], ["F#5", 1.5, 0.5], ["E5", 2, 1], ["B4", 3, 1]], 0.42),
  ...phrase(19, [["C#5", 0, 3]], 0.38),
  // A': the motif again, then the full cadence home
  ...placed(A_HEAD, 20, 0.4),
  ...phrase(24, [["E5", 0, 1], ["G5", 1, 1.5], ["F#5", 2.5, 0.5], ["E5", 3, 1]], 0.42),
  ...phrase(25, [["C#5", 0, 1], ["E5", 1, 1], ["G5", 2, 1], ["E5", 3, 1]], 0.4),
  ...phrase(26, [["F#5", 0, 1.5], ["E5", 1.5, 0.5], ["D5", 2, 4]], 0.38),
  // C: the motif at half speed, the vibraphone glitters around it
  ...phrase(28, [["D5", 0, 2], ["A5", 2, 2]], 0.36),
  ...phrase(29, [["F#5", 0, 3]], 0.36),
  ...phrase(30, [["E5", 0, 2], ["C#5", 2, 2]], 0.36),
  ...phrase(31, [["D5", 0, 3]], 0.34),
  ...phrase(32, [["B4", 0, 2], ["D5", 2, 2]], 0.36),
  ...phrase(33, [["A5", 0, 3]], 0.38),
  ...phrase(34, [["G5", 0, 2], ["E5", 2, 2]], 0.36),
  ...phrase(35, [["E5", 0, 2], ["C#5", 2, 1]], 0.34),
  // coda: the motif over IV, then home by the plagal G - D
  ...phrase(36, [["D5", 0, 1], ["A5", 1, 1.5], ["F#5", 2.5, 0.5], ["E5", 3, 1]], 0.34),
  ...phrase(37, [["D5", 0, 3]], 0.32),
  ...phrase(38, [["B4", 0, 2], ["E5", 2, 2]], 0.3),
  ...phrase(39, [["C#5", 0, 2], ["E5", 2, 1]], 0.3),
  ...phrase(40, [["D5", 0, 4]], 0.28),
  ...phrase(41, [["D5", 0, BAR + RING_BEATS]], 0.26),
];

/** Left hand per bar: [beat, interval above the root, velocity scale]; every note rings to the bar line (the chord builds up and is let go together). */
const LEFT_PATTERN = [[0, 0, 0.85], [1, 7, 0.8], [2, "tenth", 0.75]];
/** The left hand's last root outlasts everything by this much, so the final sound is the tonic. */
const ROOT_LAST_BEATS = 2;
const LEFT = BARS.flatMap((name, bar) => {
  const [root, third] = CHORD[name], last = bar === END_BAR - 1;
  return LEFT_PATTERN.map(([beat, iv, scale]) => ({
    beat: at(bar, beat), dur: BAR - beat + (last ? RING_BEATS + (iv === 0 ? ROOT_LAST_BEATS : 0) : 0),
    pitch: pitch(root) + (iv === "tenth" ? 12 + third : iv), vel: 0.3 * scale,
  }));
});

/** Strings: the triad of each bar, entering at bar 2. */
const STRINGS = BARS.flatMap((name, bar) => (bar < 2 ? [] : CHORD[name][2].map(n => ({beat: at(bar), dur: bar === END_BAR - 1 ? BAR + RING_BEATS : BAR, pitch: pitch(n), vel: 0.3}))));

/** Vibraphone glints: in A', C and the coda, a few seeded off-beat chord tones per bar, B5 and up, each under a beat. */
const GLINT_LOWEST = pitch("B5");
const GLINT_LENGTHS = [0.5, 0.75];
/** Glints per bar: one in A' and the coda, two in C (the glitter thickens while the tune slows). */
const glintsIn = bar => (bar >= 28 && bar < 36 ? 2 : bar >= 20 && bar < END_BAR - 1 ? 1 : 0);
const GLINTS = (() => {
  const r = rng(6602), notes = [];
  BARS.forEach((name, bar) => {
    for (let k = 0; k < glintsIn(bar); k++) {
      const pc = CHORD[name][3][Math.floor(r() * 3)], p5 = pitch(`${pc}5`), tone = p5 >= GLINT_LOWEST ? p5 : p5 + 12;
      notes.push({beat: at(bar, k * 2 + 0.5 + Math.floor(r() * 3) * 0.5), dur: GLINT_LENGTHS[Math.floor(r() * GLINT_LENGTHS.length)], pitch: tone, vel: 0.22 + r() * 0.12});
    }
  });
  return notes;
})();

export const SONG = validateSong({
  id: "snow/powder", title: "Powder", theme: "snow", pool: "day", moods: ["day", "snow"], room: "chamber",
  bpm: 66, beatsPerBar: BAR, key: {tonic: "D", mode: "major"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "B", beat: at(12), bars: 8}, {name: "A'", beat: at(20), bars: 8},
    {name: "C", beat: at(28), bars: 8}, {name: "coda", beat: at(36), bars: END_BAR - 36}],
  tracks: [
    {name: "Piano", instrument: "bright-piano", pan: -0.05, level: 0, reverb: 0.4,
      notes: humanize([...TUNE, ...LEFT], {seed: 6601, timing: 0.03, vel: 0.1, length: 0.02, rubato: 0.06})},
    // a dotted-eighth echo that darkens: one glint, then its after-sparkle drifting left and right
    {name: "Vibraphone", instrument: "vibraphone", pan: 0.3, level: -2, reverb: 0.5, delay: {send: 0.35, beats: 0.75, feedback: 0.4},
      notes: humanize(GLINTS, {seed: 6603, timing: 0.02, vel: 0.1, length: 0.05, rubato: 0})},
    // the strings fade in from behind a closed filter (bars 2-4), open to a clear daylight sheen, and dull again over the coda
    {name: "Strings", instrument: "strings", pan: 0.05, level: -9, reverb: 0.5, filter: [[at(2), 400], [at(5), 4500], [at(36), 4500], [at(END_BAR), 1200]],
      notes: humanize(STRINGS, {seed: 6604, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
