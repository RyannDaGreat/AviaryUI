/**
 * "Lantern Swell": an original night piece for the open sea (about 2 minutes 50). F major, 3/4 at 62 BPM: a slow barcarolle, one bar is one roll of
 * the boat. A harp rocks the chord in eighth notes (root, fifth, octave, tenth and back), low strings hold the root and fifth like the deep water, a
 * sweep pad breathes with the swell (its filter opens and closes every two bars), a distant horn sings the tune, a nylon guitar sings the middle
 * section like a sailor on deck, and a few celesta notes are lanterns whose light trembles on the water (a half-bar echo).
 *
 * Form (bars of 3 beats): intro 0-3, A 4-19 (tune a, half cadence on C, tune b climbing to A5, authentic cadence C to F), B 20-35 (the guitar in
 * D minor colour: the motif upside down, falling), A2 36-47 (the tune again, the end stretched), coda 48-56 (C to F, then Bb to F, plagal; the
 * last chord rings). Slow harmony: one chord every two bars.
 * The motif: a rising sixth-and-fourth A-C-F answered by a step down (F-E-D-C); B turns it over (F-D-A falling); A2 brings it back.
 * Original: the tune and the chord order are written here, not taken from any piece.
 *
 * Clash rules kept by hand: every held note on a downbeat (the only strong beat in 3/4) is a chord tone, a ninth or a sixth (over a major chord) or
 * a seventh or eleventh (over a minor chord), so it is never a semitone from a chord tone; the pad, harp and strings play chord tones only; no
 * major-seventh chords; only the low strings sound under C3.
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, roll} from "../author.js";

const BAR = 3;
const at = (bar, beat = 0) => bar * BAR + beat;
const B_BAR = 20, A2_BAR = 36, CODA_BAR = 48, END_BAR = 57;
/** The last chord rings this many beats past its bar. */
const RING = 6;
/** Lowest notes of the folded voicings: pad from F3, harp root from C3, low strings root from F2 (so only the strings sound under C3). */
const PAD_LOW = pitch("F3"), HARP_LOW = pitch("C3"), STRINGS_LOW = pitch("F2");
/** A chord ends this many beats before the next starts, so voices never smear across a change. */
const GAP = 0.2;

/** The chords: [bar, root, quality, bars]. */
const CHORDS = [
  [0, "F", "add9", 2], [2, "Bb", "add9", 2],
  [4, "F", "maj", 2], [6, "D", "min7", 2], [8, "Bb", "maj", 2], [10, "C", "sus4", 1], [11, "C", "maj", 1],
  [12, "F", "maj", 2], [14, "A", "min", 2], [16, "Bb", "maj", 1], [17, "C", "maj", 1], [18, "F", "add9", 2],
  [20, "D", "min", 2], [22, "Bb", "maj", 2], [24, "G", "min7", 2], [26, "C", "maj", 2],
  [28, "D", "min", 2], [30, "Bb", "add9", 2], [32, "G", "min", 1], [33, "C", "maj", 1], [34, "C", "sus4", 1], [35, "C", "maj", 1],
  [36, "F", "maj", 2], [38, "D", "min7", 2], [40, "Bb", "maj", 2], [42, "C", "maj", 2], [44, "F", "maj", 2], [46, "Bb", "add9", 2],
  [48, "C", "sus4", 1], [49, "C", "maj", 1], [50, "F", "add9", 2], [52, "Bb", "add9", 2], [54, "F", "add9", 3],
];
const LAST = CHORDS.length - 1;

/**
 * Pure function. The MIDI note of a pitch-class name folded into the octave from `low` up.
 * @example fold("C", pitch("F3")) // 60
 */
const fold = (name, low) => low + ((pitch(`${name}4`) - low) % 12 + 12) % 12;

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted (a close voicing).
 * @example closeVoicing("F", "maj", pitch("F3")) // [53, 57, 60]
 */
const closeVoicing = (root, quality, low) => chord(`${root}4`, quality).map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/**
 * Pure function. Notes of a melody written as "name/beats" words in a row ("r/1" is a rest of one beat), starting at `beat`.
 * @example melody(3, "A4/2 r/1 C5/1", 0.5) // [{beat: 3, dur: 2, pitch: 69, vel: 0.5}, {beat: 6, dur: 1, pitch: 72, vel: 0.5}]
 */
const melody = (beat, text, vel) => {
  let t = beat;
  return text.split(/\s+/).filter(w => w && w !== "|").flatMap(word => {
    const [name, len] = word.split("/"), dur = Number(len), start = t;
    t += dur;
    return name === "r" ? [] : [{beat: start, dur, pitch: pitch(name), vel}];
  });
};

/** Pure function. The length in beats a chord entry holds (the last one rings). @example holdOf([0, "F", "maj", 2], 0) // 5.8 */
const holdOf = ([, , , bars], i) => (i === LAST ? bars * BAR + RING : bars * BAR - GAP);

/** Pad: the close chord, rolled slowly, held to just before the next chord. */
const PAD = CHORDS.flatMap((c, i) => roll(at(c[0]), closeVoicing(c[1], c[2], PAD_LOW), holdOf(c, i), 0.25, c[0] >= B_BAR && c[0] < A2_BAR ? 0.3 : 0.26));

/** Low strings: root and fifth of each chord (the deep water). */
const LOW_STRINGS = CHORDS.flatMap((c, i) => { const r = fold(c[1], STRINGS_LOW); return [r, r + 7].map(p => ({beat: at(c[0]), dur: holdOf(c, i), pitch: p, vel: 0.3})); });

/** The harp's rocking figure over one bar of eighths: root, fifth, octave, tenth, octave, fifth (indexes into harpTones). */
const ROCK = [0, 1, 2, 3, 2, 1];
/** Pure function. Root, fifth, octave and tenth (or ninth for a sus chord) of a chord, the root from HARP_LOW. @example harpTones("F", "maj") // [53, 60, 65, 69] */
const harpTones = (root, quality) => { const r = fold(root, HARP_LOW), t = chord("C4", quality); return [r, r + 7, r + 12, r + 12 + (t[1] - t[0])]; };
/** Harp: the rocking figure every bar, louder in the middle of each two-bar wave; it rests in bars where the guitar sings alone (20-27), then returns. */
const HARP = CHORDS.flatMap((c, i) => Array.from({length: c[3]}, (_, k) => c[0] + k).flatMap(bar => {
  if (bar >= B_BAR && bar < B_BAR + 8) return bar % 2 === 0 ? roll(at(bar), harpTones(c[1], c[2]), BAR * 2 - GAP, 0.3, 0.22) : [];
  if (i === LAST) return roll(at(bar), harpTones(c[1], c[2]), BAR + RING, 0.35, 0.24);
  const tones = harpTones(c[1], c[2]), crest = bar % 2 === 0 ? 0.3 : 0.24;
  return ROCK.map((idx, e) => ({beat: at(bar, e / 2), dur: 1.25, pitch: tones[idx], vel: e === 0 ? crest : crest - 0.06}));
}));

/** The horn's tune: A (bars 4-19), A2 (36-47), coda (48-56). */
const HORN = [
  ...melody(at(4), "A4/2 C5/1 | F5/2 E5/1 | D5/2 C5/1 | A4/2 r/1", 0.48),
  ...melody(at(8), "D5/1.5 C5/0.5 Bb4/1 | C5/3 | A4/1 G4/1 F4/1 | G4/2 r/1", 0.46),
  ...melody(at(12), "A4/2 C5/1 | F5/1.5 G5/0.5 A5/1 | G5/2 E5/1 | C5/2 r/1", 0.52),
  ...melody(at(16), "D5/2 Bb4/1 | C5/1.5 D5/0.5 E5/1 | F5/3 | r/3", 0.5),
  ...melody(at(A2_BAR), "A4/2 C5/1 | F5/2 E5/1 | D5/2 C5/1 | A4/2 r/1", 0.46),
  ...melody(at(40), "Bb4/2 D5/1 | F5/3 | E5/2 D5/1 | C5/1.5 D5/0.5 E5/1", 0.5),
  ...melody(at(44), "F5/4.5 r/1.5 | D5/3 | r/3", 0.44),
  ...melody(at(CODA_BAR), "C5/2 Bb4/1 | G4/3 | A4/3 | r/3 | D5/2 C5/1 | r/3 | A4/9", 0.38),
];

/** The guitar's tune in B (bars 20-35): the motif upside down, falling, in D minor colour. */
const GUITAR = [
  ...melody(at(B_BAR), "F5/2 D5/1 | A4/1.5 Bb4/0.5 C5/1 | D5/2 F5/1 | D5/2 r/1", 0.5),
  ...melody(at(24), "G5/2 F5/1 | D5/1.5 C5/0.5 Bb4/1 | C5/2 E5/1 | G5/2 r/1", 0.52),
  ...melody(at(28), "F5/2 D5/1 | A4/1.5 G4/0.5 A4/1 | Bb4/2 C5/1 | D5/2 r/1", 0.5),
  ...melody(at(32), "Bb4/2 A4/1 | G4/2 C5/1 | C5/1 Bb4/1 A4/1 | G4/2 r/1", 0.46),
];

/** Celesta lanterns: one long high chord tone now and then (the fifth or third of the chord, two octaves over the pad). */
const LANTERNS = [[2, "F6"], [13, "C6"], [18, "A6"], [27, "G6"], [31, "F6"], [37, "C6"], [45, "A6"], [51, "C6"], [54, "A6"]]
  .map(([bar, name]) => ({beat: at(bar), dur: BAR, pitch: pitch(name), vel: 0.24}));

/** The sweep pad's filter: it opens on the first bar of every two-bar wave and closes on the second (the sea breathing), wider in the middle. */
const BREATH = Array.from({length: Math.ceil(END_BAR / 2) + 1}, (_, k) => [at(2 * k), k * 2 >= B_BAR && k * 2 < A2_BAR ? 2200 : 1500]).flatMap(([beat, open]) => [[beat, 500], [beat + BAR, open]]);

export const SONG = validateSong({
  id: "ocean/lantern-swell", title: "Lantern Swell", theme: "ocean", pool: "night", moods: ["night", "dusk"], room: "open",
  bpm: 62, beatsPerBar: BAR, key: {tonic: "F", mode: "major"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 16}, {name: "B", beat: at(B_BAR), bars: 16},
    {name: "A2", beat: at(A2_BAR), bars: 12}, {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    // a lot of room: the horn is far away across the water
    {name: "Horn", instrument: "horn", pan: 0.2, level: 0, reverb: 0.7, notes: humanize(HORN, {seed: 301, timing: 0.04, vel: 0.08, length: 0.03, rubato: 0.05})},
    // a little tape drift: a song half remembered on a night watch
    {name: "Guitar", instrument: "nylon-guitar", pan: -0.25, level: -1, reverb: 0.45, wobble: 0.15, notes: humanize(GUITAR, {seed: 302, timing: 0.03, vel: 0.1, length: 0.03, rubato: 0.04})},
    {name: "Harp", instrument: "harp", pan: -0.1, level: -5, reverb: 0.5, notes: humanize(HARP, {seed: 303, timing: 0.025, vel: 0.1, length: 0.04, rubato: 0.03})},
    // a half-bar echo that darkens: lantern light trembling on the water
    {name: "Celesta", instrument: "celesta", pan: 0.35, level: -9, reverb: 0.6, delay: {send: 0.35, beats: 1.5, feedback: 0.45},
      notes: humanize(LANTERNS, {seed: 304, timing: 0.03, vel: 0.1, length: 0, rubato: 0})},
    // low-passed so the strings stay deep and dark under everything
    {name: "Low strings", instrument: "slow-strings", pan: 0, level: -8, reverb: 0.5, filter: 1400, notes: humanize(LOW_STRINGS, {seed: 305, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    // the filter breathes with the swell (see BREATH)
    {name: "Sweep pad", instrument: "sweep-pad", pan: 0, level: -12, reverb: 0.6, filter: BREATH, notes: humanize(PAD, {seed: 306, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
