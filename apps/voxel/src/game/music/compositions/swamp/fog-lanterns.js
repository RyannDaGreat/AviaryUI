/**
 * "Fog Lanterns": an original night piece for the swamp (about 2 minutes 40). A minor (aeolian), 4/4 at 58 BPM. A bassoon sings in its warm tenor
 * register, inside the harmony rather than over it, like a voice in the fog; a vibraphone rolls a soft high chord three bars in four (lanterns glowing
 * through the mist, a slight warble); in the middle a kalimba drips chord tones that echo off the water; a warm pad, low-passed and slowly breathing, is
 * the fog itself; a bowed contrabass holds the roots.
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11 (Em to Am), B 12-19 (F, C, Dm, G: the kalimba; the motif falling), A2 20-27 (Em to Am), coda 28-35
 * (Dm to Am, plagal; the last chord rings).
 * The motif: a rise E-A-C answered by a fall back to F (over F) and G (over C); B turns it over (C-A-F); A2 lifts its answer to D5 and E5.
 * Original: the tune and the chord order are written here, not taken from any piece.
 *
 * Clash rules kept by hand: a held melody note on a strong beat (beats 1 and 3) is a chord tone, a ninth or a sixth over a major chord, or a fourth
 * or seventh over a minor chord; vibraphone, kalimba, pad and contrabass play chord tones only; no major-seventh chords; only the contrabass sounds
 * under C3, and the pad starts at E3, a fourth or more above it.
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, roll} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const A_BAR = 4, B_BAR = 12, A2_BAR = 20, CODA_BAR = 28, END_BAR = 36;
/** The last chord rings this many beats past its bar. */
const RING = 8;
/** Lowest notes of the folded voicings: contrabass root from E2, pad from E3, kalimba from D5 and vibraphone from F5 (both above the bassoon, which never passes E5). */
const BASS_LOW = pitch("E2"), PAD_LOW = pitch("E3"), KALIMBA_LOW = pitch("D5"), VIBES_LOW = pitch("F5");
/** A chord ends this many beats before the next starts, so voices never smear across a change. */
const GAP = 0.2;

/** The chords: [bar, root, quality, bars]. */
const CHORDS = [
  [0, "A", "min", 2], [2, "F", "maj", 2],
  [4, "A", "min", 1], [5, "F", "maj", 1], [6, "C", "maj", 1], [7, "G", "maj", 1], [8, "D", "min", 1], [9, "A", "min", 1], [10, "E", "min", 1], [11, "A", "min", 1],
  [12, "F", "maj", 2], [14, "C", "maj", 2], [16, "D", "min", 2], [18, "G", "maj", 1], [19, "E", "min", 1],
  [20, "A", "min", 1], [21, "F", "maj", 1], [22, "C", "maj", 1], [23, "G", "maj", 1], [24, "F", "maj", 1], [25, "D", "min", 1], [26, "E", "min", 1], [27, "A", "min", 1],
  [28, "F", "maj", 2], [30, "D", "min", 2], [32, "A", "min", 4],
];
const LAST = CHORDS.length - 1;

/**
 * Pure function. The MIDI note of a pitch-class name folded into the octave from `low` up.
 * @example fold("D", pitch("E2")) // 50
 */
const fold = (name, low) => low + ((pitch(`${name}4`) - low) % 12 + 12) % 12;

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted (a close voicing).
 * @example closeVoicing("A", "min", pitch("E3")) // [52, 57, 60]
 */
const closeVoicing = (root, quality, low) => chord(`${root}4`, quality).map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/**
 * Pure function. Notes of a melody written as "name/beats" words in a row ("r/1" is a rest of one beat; "|" marks a bar and is skipped), from `beat`.
 * @example melody(4, "E4/1.5 A4/0.5 r/1 C5/1", 0.5) // [{beat: 4, dur: 1.5, pitch: 64, vel: 0.5}, {beat: 5.5, dur: 0.5, pitch: 69, vel: 0.5}, {beat: 7, dur: 1, pitch: 72, vel: 0.5}]
 */
const melody = (beat, text, vel) => {
  let t = beat;
  return text.split(/\s+/).filter(w => w && w !== "|").flatMap(word => {
    const [name, len] = word.split("/"), dur = Number(len), start = t;
    t += dur;
    return name === "r" ? [] : [{beat: start, dur, pitch: pitch(name), vel}];
  });
};

/** Pure function. The beats a chord entry holds (the last one rings). @example holdOf([4, "A", "min", 1], 0) // 3.8 */
const holdOf = ([, , , bars], i) => (i === LAST ? bars * BAR + RING : bars * BAR - GAP);
/** Pure function. The bars a chord entry covers. @example barsOf([12, "F", "maj", 2]) // [12, 13] */
const barsOf = ([bar, , , bars]) => Array.from({length: bars}, (_, k) => bar + k);
/** Pure function. Whether a bar is in the middle section. @example inB(14) // true */
const inB = bar => bar >= B_BAR && bar < A2_BAR;

/** Fog pad: the close chord, held to just before the next chord. */
const PAD = CHORDS.flatMap((c, i) => roll(at(c[0]), closeVoicing(c[1], c[2], PAD_LOW), holdOf(c, i), 0.3, 0.28));
/** Contrabass: the root, bowed and held. */
const BASS = CHORDS.map((c, i) => ({beat: at(c[0]), dur: holdOf(c, i), pitch: fold(c[1], BASS_LOW), vel: 0.34}));

/** Vibraphone lanterns: a slow roll of the high chord on every bar outside B (in B the kalimba drips instead), dark on the last bar of every four (where
 * the bassoon breathes); the last chord rings. */
const VIBES = CHORDS.flatMap((c, i) => barsOf(c).filter(bar => !inB(bar) && bar % 4 !== 3 && (i !== LAST || bar === c[0])).flatMap(bar =>
  roll(at(bar), closeVoicing(c[1], c[2], VIBES_LOW), i === LAST ? c[3] * BAR + RING : BAR - 0.5, 0.15, bar % 2 === 0 ? 0.24 : 0.2)));

/** Kalimba drips in B: two chord tones a bar (beat 1 and the and of beat 3), stepping through the chord. */
const DRIPS = CHORDS.filter(c => inB(c[0])).flatMap(c => barsOf(c).flatMap((bar, k) => {
  const t = closeVoicing(c[1], c[2], KALIMBA_LOW);
  return [{beat: at(bar), dur: 2, pitch: t[(2 * k) % 3], vel: 0.3}, {beat: at(bar, 2.5), dur: 1.5, pitch: t[(2 * k + 1) % 3], vel: 0.24}];
}));

/** The bassoon: A, B, A2, coda. */
const BASSOON = [
  ...melody(at(A_BAR), "E4/1.5 A4/0.5 C5/2 | A4/1.5 G4/0.5 F4/2 | G4/1 E4/1 G4/1 A4/1 | D4/2.5 r/1.5", 0.48),
  ...melody(at(8), "F4/1.5 A4/0.5 D5/2 | C5/1.5 B4/0.5 A4/2 | G4/1.5 A4/0.5 B4/1 G4/1 | A4/2.5 r/1.5", 0.46),
  ...melody(at(B_BAR), "C5/2 A4/1 F4/1 | G4/2.5 r/1.5 | C5/1.5 G4/0.5 E4/2 | D4/2.5 r/1.5", 0.44),
  ...melody(at(16), "D5/2 A4/1 F4/1 | G4/1.5 F4/0.5 A4/1 r/1 | B4/2 D5/2 | B4/2.5 r/1.5", 0.48),
  ...melody(at(A2_BAR), "E4/1.5 A4/0.5 C5/2 | D5/1.5 C5/0.5 A4/2 | G4/1 C5/1 E5/1 D5/1 | D5/2.5 r/1.5", 0.52),
  ...melody(at(24), "C5/1.5 A4/0.5 F4/1 G4/1 | A4/2 F4/1 D4/1 | E4/1.5 G4/0.5 B4/2 | A4/2.5 r/1.5", 0.48),
  ...melody(at(CODA_BAR), "C5/3 A4/1 | G4/2.5 r/1.5 | F4/2 D4/1 F4/1 | A4/2.5 r/1.5 | E4/2 C4/2 | A3/" + (3 * BAR + RING), 0.4),
];

export const SONG = validateSong({
  id: "swamp/fog-lanterns", title: "Fog Lanterns", theme: "swamp", pool: "night", moods: ["night"], room: "hall",
  bpm: 58, beatsPerBar: BAR, key: {tonic: "A", mode: "minor"},
  form: [{name: "intro", beat: at(0), bars: A_BAR}, {name: "A", beat: at(A_BAR), bars: 8}, {name: "B", beat: at(B_BAR), bars: 8},
    {name: "A2", beat: at(A2_BAR), bars: 8}, {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    {name: "Bassoon", instrument: "bassoon", pan: -0.1, level: 0, reverb: 0.5, notes: humanize(BASSOON, {seed: 361, timing: 0.04, vel: 0.08, length: 0.03, rubato: 0.06})},
    // a slight tape warble: lantern light wavering in the fog
    {name: "Vibraphone", instrument: "vibraphone", pan: 0.3, level: -8, reverb: 0.6, wobble: 0.2, notes: humanize(VIBES, {seed: 362, timing: 0.02, vel: 0.08, length: 0, rubato: 0})},
    // a dotted-eighth echo with darkening repeats: drops falling from leaves onto still water
    {name: "Kalimba", instrument: "kalimba", pan: -0.35, level: -6, reverb: 0.5, delay: {send: 0.4, beats: 0.75, feedback: 0.45},
      notes: humanize(DRIPS, {seed: 363, timing: 0.03, vel: 0.12, length: 0, rubato: 0})},
    // the fog: low-passed, opening a little for the middle and closing again
    {name: "Fog pad", instrument: "warm-pad", pan: 0, level: -11, reverb: 0.6, filter: [[0, 400], [at(B_BAR), 1200], [at(A2_BAR), 800], [at(END_BAR), 350]],
      notes: humanize(PAD, {seed: 364, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Contrabass", instrument: "contrabass", pan: 0, level: -8, reverb: 0.4, notes: humanize(BASS, {seed: 365, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
