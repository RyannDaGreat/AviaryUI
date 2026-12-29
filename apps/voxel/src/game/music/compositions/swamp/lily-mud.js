/**
 * "Lily Mud": an original day piece for the swamp (about 2 minutes 35). G mixolydian (the flat seventh, F, gives the lazy, warm colour), 4/4 at
 * 66 BPM with dotted, unhurried rhythms. A clarinet in its low, woody register sings the tune; a banjo rolls the chords in eighth notes (the sun
 * through the reeds); a reed organ holds the chords, low-passed and with a slow tape warble (warm, wet air); a fretless bass drags a little behind
 * the beat with root and fifth. In the middle the banjo takes the tune, higher, while the clarinet rests.
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11 (C to G, plagal), A2 12-19 (the tune higher; Dm to G), B 20-27 (the banjo sings, in C and F), A3 28-35
 * (Dm to G), coda 36-39 (C to G, plagal; the last chord rings).
 * The motif: a lazy fall D-B-G with a step up to A, answered by C-D-C-A over the flat-seventh chord F; A2 climbs to F5 and G5; B turns it into
 * leaps up the chord (E-G-C).
 * Original: the tune and the chord order are written here, not taken from any piece.
 *
 * Clash rules kept by hand: a held melody note on a strong beat (beats 1 and 3) is a chord tone, a ninth, a sixth or the flat seventh F over G (major
 * chords) or a fourth or seventh (minor chords); banjo rolls, organ and bass play chord tones only; no major-seventh chords; only the bass sounds
 * under C3.
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, roll} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const A_BAR = 4, A2_BAR = 12, B_BAR = 20, A3_BAR = 28, CODA_BAR = 36, END_BAR = 40;
/** The last chord rings this many beats past its bar. */
const RING = 7;
/** Lowest notes of the folded voicings: bass root from E2, banjo root from C3 (the low string of a tenor banjo; it keeps the rolls under the clarinet), organ from F3. */
const BASS_LOW = pitch("E2"), BANJO_LOW = pitch("C3"), ORGAN_LOW = pitch("F3");
/** A chord ends this many beats before the next starts, so voices never smear across a change. */
const GAP = 0.2;
/** The bass comes in this many beats late on every bar: the lazy drag of the swamp. */
const DRAG = 0.06;

/** The chords: [bar, root, quality, bars]. */
const CHORDS = [
  [0, "G", "maj", 2], [2, "F", "maj", 1], [3, "G", "maj", 1],
  [4, "G", "maj", 1], [5, "F", "maj", 1], [6, "C", "maj", 1], [7, "G", "maj", 1], [8, "E", "min", 1], [9, "A", "min", 1], [10, "F", "maj", 1], [11, "G", "maj", 1],
  [12, "G", "maj", 1], [13, "F", "maj", 1], [14, "C", "maj", 1], [15, "A", "min", 1], [16, "E", "min", 1], [17, "C", "maj", 1], [18, "D", "min", 1], [19, "G", "maj", 1],
  [20, "C", "maj", 2], [22, "F", "maj", 2], [24, "A", "min", 1], [25, "E", "min", 1], [26, "F", "maj", 1], [27, "D", "min", 1],
  [28, "G", "maj", 1], [29, "F", "maj", 1], [30, "C", "maj", 1], [31, "G", "maj", 1], [32, "E", "min", 1], [33, "C", "maj", 1], [34, "D", "min", 1], [35, "G", "maj", 1],
  [36, "C", "maj", 2], [38, "G", "maj", 2],
];
const LAST = CHORDS.length - 1;

/**
 * Pure function. The MIDI note of a pitch-class name folded into the octave from `low` up.
 * @example fold("G", pitch("C3")) // 55
 */
const fold = (name, low) => low + ((pitch(`${name}4`) - low) % 12 + 12) % 12;

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted (a close voicing).
 * @example closeVoicing("C", "maj", pitch("F3")) // [55, 60, 64]
 */
const closeVoicing = (root, quality, low) => chord(`${root}4`, quality).map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/**
 * Pure function. Notes of a melody written as "name/beats" words in a row ("r/1" is a rest of one beat; "|" marks a bar and is skipped), from `beat`.
 * @example melody(4, "D5/1.5 B4/0.5 r/1 A4/1", 0.5) // [{beat: 4, dur: 1.5, pitch: 74, vel: 0.5}, {beat: 5.5, dur: 0.5, pitch: 71, vel: 0.5}, {beat: 7, dur: 1, pitch: 69, vel: 0.5}]
 */
const melody = (beat, text, vel) => {
  let t = beat;
  return text.split(/\s+/).filter(w => w && w !== "|").flatMap(word => {
    const [name, len] = word.split("/"), dur = Number(len), start = t;
    t += dur;
    return name === "r" ? [] : [{beat: start, dur, pitch: pitch(name), vel}];
  });
};

/** Pure function. The beats a chord entry holds (the last one rings). @example holdOf([4, "G", "maj", 1], 0) // 3.8 */
const holdOf = ([, , , bars], i) => (i === LAST ? bars * BAR + RING : bars * BAR - GAP);
/** Pure function. The bars a chord entry covers. @example barsOf([20, "C", "maj", 2]) // [20, 21] */
const barsOf = ([bar, , , bars]) => Array.from({length: bars}, (_, k) => bar + k);

/** Reed organ: the close chord, held to just before the next chord. */
const ORGAN = CHORDS.flatMap((c, i) => roll(at(c[0]), closeVoicing(c[1], c[2], ORGAN_LOW), holdOf(c, i), 0.12, c[0] >= B_BAR && c[0] < A3_BAR ? 0.32 : 0.28));

/** Bass: the root, held long, then the fifth on the and of beat 3 (a lazy long-short), every bar; the last root rings. */
const BASS = CHORDS.flatMap((c, i) => {
  const r = fold(c[1], BASS_LOW);
  if (i === LAST) return [{beat: at(c[0]) + DRAG, dur: holdOf(c, i), pitch: r, vel: 0.42}];
  return barsOf(c).flatMap(bar => [{beat: at(bar) + DRAG, dur: 2.3, pitch: r, vel: 0.42}, {beat: at(bar, 2.5) + DRAG, dur: 1.2, pitch: r + 7, vel: 0.32}]);
});

/** The banjo's forward roll over one bar of eighths: root, fifth, octave, tenth, fifth, octave, tenth, octave (indexes into banjoTones). */
const ROLL = [0, 1, 2, 3, 1, 2, 3, 2];
/** Pure function. Root, fifth, octave and tenth of a chord, the root from BANJO_LOW. @example banjoTones("G", "maj") // [55, 62, 67, 71] */
const banjoTones = (root, quality) => { const r = fold(root, BANJO_LOW), t = chord("C4", quality); return [r, r + 7, r + 12, r + 12 + (t[1] - t[0])]; };
/** Banjo rolls: every bar outside B (in B the banjo sings the tune); the intro starts with a bare strum, the last chord is strummed and left to ring. */
const ROLLS = CHORDS.filter(c => c[0] < B_BAR || c[0] >= A3_BAR).flatMap((c, i, list) => barsOf(c).flatMap(bar => {
  const tones = banjoTones(c[1], c[2]);
  if (bar === 0) return roll(at(bar), tones, BAR - GAP, 0.08, 0.34);
  if (c === list[list.length - 1]) return bar === c[0] ? roll(at(bar), tones, 2 * BAR + RING, 0.08, 0.3) : [];
  return ROLL.map((idx, e) => ({beat: at(bar, e / 2), dur: 1, pitch: tones[idx], vel: e % 4 === 0 ? 0.3 : 0.22}));
}));

/** The banjo's tune in B: leaps up the chord, higher and brighter than the clarinet's. */
const BANJO_TUNE = melody(at(B_BAR), "E5/0.5 G5/0.5 C6/1 G5/1 E5/1 | D5/1.5 E5/0.5 G5/1.5 r/0.5 | A5/0.5 G5/0.5 F5/1 C5/1 A4/1 | C5/1.5 D5/0.5 C5/0.5 r/1.5 | " +
  "E5/0.5 A5/0.5 C6/1 A5/1 E5/1 | G5/1.5 E5/0.5 D5/1 B4/1 | C5/0.5 D5/0.5 F5/1 A5/1 F5/1 | D5/2 r/2", 0.44);

/** The clarinet: A, A2, A3, coda (it rests through B). */
const A_FIRST = "D5/1.5 B4/0.5 G4/1 A4/1 | C5/1.5 D5/0.5 C5/1 A4/1 | G4/2 A4/1 C5/1 | B4/2.5 r/1.5";
const CLARINET = [
  ...melody(at(A_BAR), A_FIRST, 0.46),
  ...melody(at(8), "E5/1.5 D5/0.5 B4/1 G4/1 | A4/2 C5/1 E5/1 | D5/1.5 C5/0.5 A4/1 F4/1 | G4/2.5 r/1.5", 0.44),
  ...melody(at(A2_BAR), "D5/1.5 B4/0.5 G4/1 A4/1 | C5/1.5 D5/0.5 F5/1 D5/1 | E5/2 D5/1 C5/1 | A4/2.5 r/1.5", 0.5),
  ...melody(at(16), "B4/1.5 D5/0.5 E5/1 G5/1 | G5/2 E5/1 C5/1 | D5/1.5 C5/0.5 A4/1 F4/1 | G4/2.5 r/1.5", 0.5),
  ...melody(at(A3_BAR), A_FIRST, 0.46),
  ...melody(at(32), "E5/1.5 D5/0.5 B4/1 G4/1 | A4/2 C5/1 E5/1 | F5/1.5 E5/0.5 D5/1 C5/1 | B4/2.5 r/1.5", 0.48),
  ...melody(at(CODA_BAR), "E5/2 D5/1 C5/1 | A4/2.5 r/1.5 | B4/1 A4/1 G4/" + (6 + RING), 0.4),
];

export const SONG = validateSong({
  id: "swamp/lily-mud", title: "Lily Mud", theme: "swamp", pool: "day", moods: ["day"], room: "chamber",
  bpm: 66, beatsPerBar: BAR, key: {tonic: "G", mode: "mixolydian"},
  form: [{name: "intro", beat: at(0), bars: A_BAR}, {name: "A", beat: at(A_BAR), bars: 8}, {name: "A2", beat: at(A2_BAR), bars: 8}, {name: "B", beat: at(B_BAR), bars: 8},
    {name: "A3", beat: at(A3_BAR), bars: 8}, {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    {name: "Clarinet", instrument: "clarinet", pan: 0.1, level: 0, reverb: 0.45, notes: humanize(CLARINET, {seed: 341, timing: 0.04, vel: 0.08, length: 0.03, rubato: 0.06})},
    {name: "Banjo", instrument: "banjo", pan: -0.3, level: -4, reverb: 0.35, notes: humanize([...ROLLS, ...BANJO_TUNE], {seed: 342, timing: 0.025, vel: 0.12, length: 0.05, rubato: 0.03})},
    // low-passed (thick, wet air) with a slow tape warble (the heat haze over the water)
    {name: "Reed organ", instrument: "reed-organ", pan: 0.2, level: -10, reverb: 0.5, filter: 1600, wobble: 0.25, notes: humanize(ORGAN, {seed: 343, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Bass", instrument: "fretless-bass", pan: 0, level: -6, reverb: 0.25, notes: humanize(BASS, {seed: 344, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
  ],
});
