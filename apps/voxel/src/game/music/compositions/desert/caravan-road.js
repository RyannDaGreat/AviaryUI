/**
 * "Caravan Road": an original day piece for the desert (about 2 minutes 35). D dorian (the raised sixth, B natural, sounds in the G major chord),
 * 4/4 at 84 BPM, a camel's walk. A low drone holds D and A all through (in D dorian no scale note is a semitone from D or A, so the drone is
 * consonant under every chord); a dulcimer plods a long-short figure through the chords; a sitar sings the tune; in the middle a blown bottle calls
 * a slower tune from far away (a long echo), the sitar answering in its gaps; a timpani taps the walk softly from the middle on, like a hand drum.
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11 (Am to Dm), A2 12-19 (G to Dm, plagal), B 20-27 (the bottle, in F, C, G, Am), B2 28-35 (the sitar
 * takes the B tune higher), A3 36-43 (Am to Dm), coda 44-51 (G to Dm twice; the last chord rings).
 * The motif: a climb A-D-F that turns on E, answered by the dorian G chord's D-B-D; A2 opens it up to G5 and A5; B slows it to long held notes.
 * Original: the tune and the chord order are written here, not taken from any piece.
 *
 * Clash rules kept by hand: a held melody note on a strong beat (beats 1 and 3) is a chord tone, a ninth or sixth over a major chord, or a fourth
 * or seventh over a minor chord; the dulcimer plays chord tones only; the timpani plays the drone's own two notes; only the drone and the timpani
 * sound under C3.
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const A_BAR = 4, A2_BAR = 12, B_BAR = 20, B2_BAR = 28, A3_BAR = 36, CODA_BAR = 44, END_BAR = 52;
/** The last chord rings this many beats past its bar. */
const RING = 8;
/** The drone's two notes: the tonic and its fifth, low. */
const DRONE_NOTES = [pitch("D2"), pitch("A2")];
/** Lowest note of the dulcimer's chord root (the figure sits in the octave from D3, above the drone). */
const DULCIMER_LOW = pitch("D3");
/** A chord ends this many beats before the next starts, so voices never smear across a change. */
const GAP = 0.2;

/** The chords: [bar, root, quality, bars]. */
const CHORDS = [
  [0, "D", "min", 4],
  [4, "D", "min", 1], [5, "G", "maj", 1], [6, "D", "min", 1], [7, "C", "maj", 1], [8, "F", "maj", 1], [9, "G", "maj", 1], [10, "A", "min", 1], [11, "D", "min", 1],
  [12, "D", "min", 1], [13, "G", "maj", 1], [14, "D", "min", 1], [15, "C", "maj", 1], [16, "F", "maj", 1], [17, "C", "maj", 1], [18, "G", "maj", 1], [19, "D", "min", 1],
  [20, "F", "maj", 2], [22, "C", "maj", 2], [24, "G", "maj", 2], [26, "A", "min", 2],
  [28, "F", "maj", 2], [30, "C", "maj", 2], [32, "G", "maj", 2], [34, "A", "min", 2],
  [36, "D", "min", 1], [37, "G", "maj", 1], [38, "D", "min", 1], [39, "C", "maj", 1], [40, "F", "maj", 1], [41, "G", "maj", 1], [42, "A", "min", 1], [43, "D", "min", 1],
  [44, "G", "maj", 2], [46, "D", "min", 2], [48, "G", "maj", 2], [50, "D", "min", 2],
];
const LAST = CHORDS.length - 1;

/**
 * Pure function. The MIDI note of a pitch-class name folded into the octave from `low` up.
 * @example fold("C", pitch("D3")) // 60
 */
const fold = (name, low) => low + ((pitch(`${name}4`) - low) % 12 + 12) % 12;

/**
 * Pure function. Notes of a melody written as "name/beats" words in a row ("r/1" is a rest of one beat; "|" marks a bar and is skipped), from `beat`.
 * @example melody(4, "A4/1 D5/1 r/1 F5/1", 0.5) // [{beat: 4, dur: 1, pitch: 69, vel: 0.5}, {beat: 5, dur: 1, pitch: 74, vel: 0.5}, {beat: 7, dur: 1, pitch: 77, vel: 0.5}]
 */
const melody = (beat, text, vel) => {
  let t = beat;
  return text.split(/\s+/).filter(w => w && w !== "|").flatMap(word => {
    const [name, len] = word.split("/"), dur = Number(len), start = t;
    t += dur;
    return name === "r" ? [] : [{beat: start, dur, pitch: pitch(name), vel}];
  });
};

/** Pure function. The bars a chord entry covers. @example barsOf([20, "F", "maj", 2]) // [20, 21] */
const barsOf = ([bar, , , bars]) => Array.from({length: bars}, (_, k) => bar + k);

/** Drone: D and A, held through every four bars (a fresh bow each phrase), the last ringing. */
const DRONE = Array.from({length: END_BAR / 4}, (_, k) => DRONE_NOTES.map(p => ({beat: at(4 * k), dur: k === END_BAR / 4 - 1 ? 4 * BAR + RING : 4 * BAR - GAP, pitch: p, vel: 0.32}))).flat();

/** The dulcimer's walk over one bar: [beat, length, chord step] with steps 0 root, 1 fifth, 2 octave, 3 tenth (a long-short lope). */
const LOPE = [[0, 1.5, 0], [1.5, 0.5, 1], [2, 1, 2], [3, 0.5, 1], [3.5, 0.4, 3]]; // the last note stops short of the next downbeat
/** Pure function. Root, fifth, octave and tenth of a chord, the root from DULCIMER_LOW. @example walkTones("D", "min") // [50, 57, 62, 65] */
const walkTones = (root, quality) => { const r = fold(root, DULCIMER_LOW), t = chord("C4", quality); return [r, r + 7, r + 12, r + 12 + (t[1] - t[0])]; };
/** Dulcimer: the lope every bar; the last chord is struck once and rings. */
const DULCIMER = CHORDS.flatMap((c, i) => barsOf(c).flatMap(bar => {
  const tones = walkTones(c[1], c[2]);
  if (i === LAST) return bar === c[0] ? tones.map((p, k) => ({beat: at(bar, k * 0.12), dur: 2 * BAR + RING, pitch: p, vel: 0.28})) : [];
  return LOPE.map(([beat, dur, step]) => ({beat: at(bar, beat), dur, pitch: tones[step], vel: beat === 0 ? 0.34 : 0.24}));
}));

/** The sitar: A, A2, its answers in B, the B tune higher in B2, A3, coda. */
const A_TUNE = "A4/1 D5/1 F5/1.5 E5/0.5 | D5/1.5 B4/0.5 D5/2 | A4/1 D5/1 F5/1 G5/1 | E5/2.5 r/1.5 | " +
  "F5/1.5 G5/0.5 A5/1 F5/1 | D5/1.5 E5/0.5 D5/1 B4/1 | C5/1.5 D5/0.5 E5/1 C5/1 | D5/2.5 r/1.5";
const SITAR = [
  ...melody(at(A_BAR), A_TUNE, 0.48),
  ...melody(at(A2_BAR), "A4/1 D5/1 F5/1.5 E5/0.5 | D5/1.5 E5/0.5 G5/2 | F5/1 A5/1 G5/1 F5/1 | E5/2.5 r/1.5 | " +
    "A5/1.5 G5/0.5 F5/1 C5/1 | E5/1.5 D5/0.5 C5/1 G4/1 | B4/1.5 A4/0.5 B4/1 D5/1 | D5/2.5 r/1.5", 0.5),
  // answers in the bottle's gaps (short notes on the weak half of the bar)
  ...[[21, "A5/0.5 G5/0.5 F5/0.5"], [23, "G5/0.5 E5/0.5 C5/0.5"], [25, "B5/0.5 A5/0.5 G5/0.5"], [27, "C6/0.5 A5/0.5 E5/0.5"]].flatMap(([bar, text]) => melody(at(bar, 2.5), text, 0.36)),
  ...melody(at(B2_BAR), "F5/1.5 G5/0.5 A5/2 | C6/2 A5/0.5 r/1.5 | G5/1.5 A5/0.5 G5/1 E5/1 | C5/2.5 r/1.5 | " +
    "D5/1.5 E5/0.5 G5/1 B5/1 | A5/2.5 r/1.5 | G5/1.5 E5/0.5 C5/1 D5/1 | E5/2.5 r/1.5", 0.52),
  ...melody(at(A3_BAR), A_TUNE, 0.5),
  ...melody(at(CODA_BAR), "D5/1.5 B4/0.5 D5/2 | E5/2.5 r/1.5 | F5/1.5 E5/0.5 D5/2 | A4/2.5 r/1.5 | r/8 | D5/" + (2 * BAR + RING), 0.4),
];

/** The blown bottle: the slow B tune, and a last call in the coda. */
const BOTTLE = [
  ...melody(at(B_BAR), "C5/3 A4/1 | F5/2.5 r/1.5 | E5/2 G5/2 | C5/2.5 r/1.5 | D5/3 B4/1 | G5/2.5 r/1.5 | E5/2 C5/1 D5/1 | A4/2.5 r/1.5", 0.46),
  ...melody(at(48), "B4/2 D5/2 | D5/2.5 r/1.5", 0.38),
];

/** Timpani: the camel's walk tapped on the drone's notes (D on beat 1, A on the and of beat 3), from B to the end of A3. */
const TIMPANI = Array.from({length: CODA_BAR - B_BAR}, (_, k) => B_BAR + k).flatMap(bar => [
  {beat: at(bar), dur: 1, pitch: DRONE_NOTES[0], vel: 0.3}, {beat: at(bar, 2.5), dur: 1, pitch: DRONE_NOTES[1], vel: 0.22},
]);

export const SONG = validateSong({
  id: "desert/caravan-road", title: "Caravan Road", theme: "desert", pool: "day", moods: ["day"], room: "open",
  bpm: 84, beatsPerBar: BAR, key: {tonic: "D", mode: "dorian"},
  form: [{name: "intro", beat: at(0), bars: A_BAR}, {name: "A", beat: at(A_BAR), bars: 8}, {name: "A2", beat: at(A2_BAR), bars: 8}, {name: "B", beat: at(B_BAR), bars: 8},
    {name: "B2", beat: at(B2_BAR), bars: 8}, {name: "A3", beat: at(A3_BAR), bars: 8}, {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    {name: "Sitar", instrument: "sitar", pan: 0.15, level: 0, reverb: 0.4, notes: humanize(SITAR, {seed: 351, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.04})},
    // a long, darkening echo of one beat: the bottle calls from the next dune and the desert answers
    {name: "Blown bottle", instrument: "blown-bottle", pan: -0.35, level: -2, reverb: 0.55, delay: {send: 0.45, beats: 1, feedback: 0.55},
      notes: humanize(BOTTLE, {seed: 352, timing: 0.04, vel: 0.08, length: 0.03, rubato: 0.05})},
    {name: "Dulcimer", instrument: "dulcimer", pan: -0.15, level: -5, reverb: 0.35, notes: humanize(DULCIMER, {seed: 353, timing: 0.02, vel: 0.1, length: 0.04, rubato: 0.02})},
    // low-passed hard: heat lying on the sand, felt more than heard
    {name: "Drone", instrument: "synth-strings", pan: 0, level: -9, reverb: 0.4, filter: 700, notes: humanize(DRONE, {seed: 354, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Timpani", instrument: "timpani", pan: 0.3, level: -11, reverb: 0.45, notes: humanize(TIMPANI, {seed: 355, timing: 0.02, vel: 0.1, length: 0, rubato: 0})},
  ],
});
