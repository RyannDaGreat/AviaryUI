/**
 * "Slow Tide": an original day piece for the sea in sunlight (about 2 minutes 35). A major, 4/4 at 72 BPM. An oboe sings a plain air over a nylon
 * guitar that picks the chords in eighth notes; an acoustic bass walks root and fifth; a halo pad fills the room, its filter rising like the tide
 * coming in up to the middle section and falling back for the end; a glockenspiel throws a few long notes of sun on the water (a dotted-quarter echo).
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11 (ends on E, a half cadence), A2 12-19 (E to A, authentic), B 20-31 (F# minor colour, the oboe low:
 * the motif turned upside down, rising), A3 32-39 (E to A), coda 40-45 (D to A, plagal; the last chord rings).
 * The motif: three falling chord tones E-C#-A with a dotted lilt, answered by a step up; B turns it into A-C#-E rising.
 * Original: the tune and the chord order are written here, not taken from any piece.
 *
 * Clash rules kept by hand: a held oboe note on a strong beat (beats 1 and 3) is a chord tone, a ninth or a sixth (over a major chord) or a fourth or a
 * seventh (over a minor chord); guitar, pad, bass and glockenspiel play chord tones only; no major-seventh chords; only the bass sounds under C3.
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, roll} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const A2_BAR = 12, B_BAR = 20, A3_BAR = 32, CODA_BAR = 40, END_BAR = 46;
/** The last chord rings this many beats past its bar. */
const RING = 6;
/** Lowest notes of the folded voicings: bass root from E2, guitar root from C3, pad from E3, glockenspiel from C6. */
const BASS_LOW = pitch("E2"), GUITAR_LOW = pitch("C3"), PAD_LOW = pitch("E3"), GLOCK_LOW = pitch("C6");
/** A chord ends this many beats before the next starts, so voices never smear across a change. */
const GAP = 0.2;

/** The chords: [bar, root, quality, bars] (half bars allowed). */
const CHORDS = [
  [0, "A", "add9", 2], [2, "D", "add9", 2],
  [4, "A", "maj", 1], [5, "F#", "min", 1], [6, "D", "maj", 1], [7, "E", "sus4", 0.5], [7.5, "E", "maj", 0.5], [8, "A", "maj", 1], [9, "C#", "min", 1], [10, "D", "maj", 1], [11, "E", "maj", 1],
  [12, "A", "maj", 1], [13, "F#", "min", 1], [14, "B", "min7", 1], [15, "E", "maj", 1], [16, "D", "maj", 1], [17, "E", "maj", 1], [18, "A", "maj", 2],
  [20, "F#", "min", 2], [22, "D", "maj", 2], [24, "B", "min7", 2], [26, "E", "sus4", 1], [27, "E", "maj", 1], [28, "C#", "min", 1], [29, "F#", "min", 1], [30, "D", "maj", 1], [31, "E", "maj", 1],
  [32, "A", "maj", 1], [33, "F#", "min", 1], [34, "D", "maj", 1], [35, "E", "sus4", 0.5], [35.5, "E", "maj", 0.5], [36, "A", "maj", 1], [37, "C#", "min", 1], [38, "D", "maj", 0.5], [38.5, "E", "maj", 0.5], [39, "A", "maj", 1],
  [40, "D", "maj", 2], [42, "A", "add9", 4],
];
const LAST = CHORDS.length - 1;

/**
 * Pure function. The MIDI note of a pitch-class name folded into the octave from `low` up.
 * @example fold("A", pitch("C3")) // 57
 */
const fold = (name, low) => low + ((pitch(`${name}4`) - low) % 12 + 12) % 12;

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted (a close voicing).
 * @example closeVoicing("A", "maj", pitch("E3")) // [52, 57, 61]
 */
const closeVoicing = (root, quality, low) => chord(`${root}4`, quality).map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/**
 * Pure function. Notes of a melody written as "name/beats" words in a row ("r/1" is a rest of one beat; "|" marks a bar and is skipped), from `beat`.
 * @example melody(4, "E5/1.5 C#5/0.5 r/1 A4/1", 0.5) // [{beat: 4, dur: 1.5, pitch: 76, vel: 0.5}, {beat: 5.5, dur: 0.5, pitch: 73, vel: 0.5}, {beat: 7, dur: 1, pitch: 69, vel: 0.5}]
 */
const melody = (beat, text, vel) => {
  let t = beat;
  return text.split(/\s+/).filter(w => w && w !== "|").flatMap(word => {
    const [name, len] = word.split("/"), dur = Number(len), start = t;
    t += dur;
    return name === "r" ? [] : [{beat: start, dur, pitch: pitch(name), vel}];
  });
};

/** Pure function. The beats a chord entry holds (the last one rings). @example holdOf([4, "A", "maj", 1], 0) // 3.8 */
const holdOf = ([, , , bars], i) => (i === LAST ? bars * BAR + RING : bars * BAR - GAP);

/** Pad: the close chord, rolled, held to just before the next chord. */
const PAD = CHORDS.flatMap((c, i) => roll(at(c[0]), closeVoicing(c[1], c[2], PAD_LOW), holdOf(c, i), 0.2, c[0] >= B_BAR && c[0] < A3_BAR ? 0.3 : 0.25));

/** Bass: the root on beat 1 and the fifth on beat 3 of every bar of a chord (only the root under a half-bar chord); the last root rings. */
const BASS = CHORDS.flatMap((c, i) => {
  const r = fold(c[1], BASS_LOW);
  if (i === LAST) return [{beat: at(c[0]), dur: holdOf(c, i), pitch: r, vel: 0.4}];
  if (c[3] < 1) return [{beat: at(c[0]), dur: c[3] * BAR - GAP, pitch: r, vel: 0.38}];
  return Array.from({length: c[3]}, (_, k) => [{beat: at(c[0] + k), dur: 1.75, pitch: r, vel: 0.4}, {beat: at(c[0] + k, 2), dur: 1.75, pitch: r + 7, vel: 0.32}]).flat();
});

/** The guitar's picking over one bar of eighths: root, fifth, octave, fifth, tenth, fifth, octave, fifth (indexes into guitarTones). */
const PICK = [0, 1, 2, 1, 3, 1, 2, 1];
/** Pure function. Root, fifth, octave and tenth (the fourth's octave for a sus4) of a chord, the root from GUITAR_LOW. @example guitarTones("A", "maj") // [57, 64, 69, 73] */
const guitarTones = (root, quality) => { const r = fold(root, GUITAR_LOW), t = chord("C4", quality); return [r, r + 7, r + 12, r + 12 + (t[1] - t[0])]; };
/** Guitar: the picking pattern through every chord (the intro and coda roll the chord once a bar instead). */
const GUITAR = CHORDS.flatMap((c, i) => {
  const tones = guitarTones(c[1], c[2]);
  if (c[0] < 4 || c[0] >= CODA_BAR) return Array.from({length: Math.ceil(c[3])}, (_, k) => roll(at(c[0] + k), tones, i === LAST && k === Math.ceil(c[3]) - 1 ? BAR + RING : BAR - GAP, 0.18, 0.3)).flat();
  return Array.from({length: c[3] * 8}, (_, e) => ({beat: at(c[0], e / 2), dur: 1, pitch: tones[PICK[e % 8]], vel: e % 4 === 0 ? 0.32 : 0.24}));
});

/** The oboe's air: A, A2, B, A3, coda. */
const A_FIRST = "E5/1.5 C#5/0.5 A4/1 B4/1 | C#5/2 E5/0.5 r/1.5 | F#5/1.5 E5/0.5 D5/1 A4/1 | B4/2.5 r/1.5";
const OBOE = [
  ...melody(at(4), A_FIRST, 0.46),
  ...melody(at(8), "E5/1.5 C#5/0.5 A4/1 C#5/1 | E5/2 G#5/1 E5/1 | F#5/2 A5/1 F#5/1 | E5/2.5 r/1.5", 0.5),
  ...melody(at(A2_BAR), "E5/1.5 C#5/0.5 A4/1 B4/1 | C#5/2 B4/1 A4/1 | D5/1.5 E5/0.5 F#5/1 D5/1 | E5/2 B4/0.5 r/1.5", 0.48),
  ...melody(at(16), "A5/1.5 F#5/0.5 D5/1 E5/1 | F#5/2 G#5/1 B5/1 | A5/5.5 r/2.5", 0.54),
  ...melody(at(B_BAR), "A4/1.5 C#5/0.5 E5/2 | F#5/2.5 r/1.5 | F#4/1.5 A4/0.5 D5/2 | E5/2.5 r/1.5", 0.44),
  ...melody(at(24), "D5/1.5 F#5/0.5 A5/2 | F#5/2 E5/1 D5/1 | E5/2 B4/2 | G#4/2.5 r/1.5", 0.48),
  ...melody(at(28), "G#4/1.5 B4/0.5 C#5/2 | C#5/1.5 E5/0.5 F#5/2 | A5/2 F#5/1 E5/1 | E5/2 B4/0.5 r/1.5", 0.52),
  ...melody(at(A3_BAR), A_FIRST, 0.48),
  ...melody(at(36), "E5/1.5 C#5/0.5 A4/1 C#5/1 | E5/2 G#5/1 E5/1 | F#5/2 G#5/2 | A5/2.5 r/1.5", 0.52),
  ...melody(at(CODA_BAR), "F#5/2 E5/1 D5/1 | E5/2.5 r/1.5 | C#5/2 B4/1 A4/9", 0.4),
];

/** Glockenspiel: sun on the water, one long chord tone (the third or fifth) every second bar of the A sections. */
const GLINT_BARS = [2, 6, 10, 14, 18, 34, 38, 42];
const GLOCK = GLINT_BARS.map((bar, k) => {
  const c = CHORDS.filter(x => x[0] <= bar).pop(), tones = closeVoicing(c[1], c[2], GLOCK_LOW);
  return {beat: at(bar), dur: 2, pitch: tones[k % 2 === 0 ? 1 : tones.length - 1], vel: 0.26};
});

export const SONG = validateSong({
  id: "ocean/slow-tide", title: "Slow Tide", theme: "ocean", pool: "day", moods: ["day"], room: "open",
  bpm: 72, beatsPerBar: BAR, key: {tonic: "A", mode: "major"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A2", beat: at(A2_BAR), bars: 8}, {name: "B", beat: at(B_BAR), bars: 12},
    {name: "A3", beat: at(A3_BAR), bars: 8}, {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    {name: "Oboe", instrument: "oboe", pan: 0.15, level: 0, reverb: 0.4, notes: humanize(OBOE, {seed: 311, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.05})},
    {name: "Guitar", instrument: "nylon-guitar", pan: -0.3, level: -4, reverb: 0.3, notes: humanize(GUITAR, {seed: 312, timing: 0.02, vel: 0.1, length: 0.05, rubato: 0.03})},
    // a dotted-quarter echo: each glint of sun flickers on the waves
    {name: "Glockenspiel", instrument: "glockenspiel", pan: 0.4, level: -11, reverb: 0.5, delay: {send: 0.3, beats: 1.5, feedback: 0.4},
      notes: humanize(GLOCK, {seed: 313, timing: 0.02, vel: 0.1, length: 0, rubato: 0})},
    {name: "Bass", instrument: "acoustic-bass", pan: 0, level: -6, reverb: 0.2, notes: humanize(BASS, {seed: 314, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
    // the tide comes in: the pad's filter rises to the middle section and falls back for the end
    {name: "Halo pad", instrument: "halo-pad", pan: 0, level: -12, reverb: 0.5, filter: [[0, 600], [at(B_BAR), 2800], [at(A3_BAR), 1800], [at(END_BAR), 700]],
      notes: humanize(PAD, {seed: 315, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
