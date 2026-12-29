/**
 * "Cold Dunes": an original night piece for the desert under stars (about 2 minutes 45). E phrygian (the flat second, F, is the cold colour), 4/4 at
 * 56 BPM. A low drone holds the root and fifth of each chord like the wind over the sand; a shakuhachi sings long, breathing notes; a koto picks
 * three high chord tones a bar that echo away (stars coming out); in the middle the koto takes the tune; a crystal pad holds a few very high notes;
 * a timpani touches the root softly at the start of phrases, like a far hand drum.
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11 (the shakuhachi; Am to Em, plagal), B 12-19 (the koto sings, in C and G, then the phrygian close F to
 * Em), A2 20-27 (the tune higher; Dm to Am), coda 28-35 (C, Am to Em, plagal; the last chord rings).
 * The motif: a held B that dips to A and comes back, then rises to D (B-A-B-D); B answers it falling (G-E-D-C); A2 lifts it to E and G.
 * Original: the tune and the chord order are written here, not taken from any piece. The modal colour stays consonant: every chord is a plain
 * triad of the mode (Em, F, G, Am, C, Dm), and the flat second sounds only as the root of the F chord or as a chord tone over it.
 *
 * Clash rules kept by hand: a held melody note on a strong beat (beats 1 and 3) is a chord tone, or a ninth or sixth over a major chord, or a fourth
 * or seventh over a minor chord; the koto figures, crystal, drone and timpani play chord tones only; only the drone and timpani sound under C3, on
 * the same root.
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const A_BAR = 4, B_BAR = 12, A2_BAR = 20, CODA_BAR = 28, END_BAR = 36;
/** The last chord rings this many beats past its bar. */
const RING = 8;
/** Lowest notes of the folded voicings: drone root from E2, koto stars from E5, crystal from E6 (above the koto, so the two never cross). */
const DRONE_LOW = pitch("E2"), STAR_LOW = pitch("E5"), CRYSTAL_LOW = pitch("E6");
/** A chord ends this many beats before the next starts, so voices never smear across a change. */
const GAP = 0.2;

/** The chords: [bar, root, quality, bars]. */
const CHORDS = [
  [0, "E", "min", 2], [2, "F", "maj", 1], [3, "E", "min", 1],
  [4, "E", "min", 2], [6, "G", "maj", 2], [8, "F", "maj", 2], [10, "A", "min", 1], [11, "E", "min", 1],
  [12, "C", "maj", 2], [14, "G", "maj", 2], [16, "A", "min", 2], [18, "F", "maj", 1], [19, "E", "min", 1],
  [20, "E", "min", 2], [22, "G", "maj", 2], [24, "F", "maj", 2], [26, "D", "min", 1], [27, "A", "min", 1],
  [28, "E", "min", 2], [30, "C", "maj", 2], [32, "A", "min", 2], [34, "E", "min", 2],
];
const LAST = CHORDS.length - 1;

/**
 * Pure function. The MIDI note of a pitch-class name folded into the octave from `low` up.
 * @example fold("B", pitch("E2")) // 47
 */
const fold = (name, low) => low + ((pitch(`${name}4`) - low) % 12 + 12) % 12;

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted (a close voicing).
 * @example closeVoicing("F", "maj", pitch("E5")) // [77, 81, 84]
 */
const closeVoicing = (root, quality, low) => chord(`${root}4`, quality).map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/**
 * Pure function. Notes of a melody written as "name/beats" words in a row ("r/1" is a rest of one beat; "|" marks a bar and is skipped), from `beat`.
 * @example melody(4, "B4/2.5 A4/0.5 r/1 D5/1", 0.5) // [{beat: 4, dur: 2.5, pitch: 71, vel: 0.5}, {beat: 6.5, dur: 0.5, pitch: 69, vel: 0.5}, {beat: 8, dur: 1, pitch: 74, vel: 0.5}]
 */
const melody = (beat, text, vel) => {
  let t = beat;
  return text.split(/\s+/).filter(w => w && w !== "|").flatMap(word => {
    const [name, len] = word.split("/"), dur = Number(len), start = t;
    t += dur;
    return name === "r" ? [] : [{beat: start, dur, pitch: pitch(name), vel}];
  });
};

/** Pure function. The beats a chord entry holds (the last one rings). @example holdOf([4, "E", "min", 2], 0) // 7.8 */
const holdOf = ([, , , bars], i) => (i === LAST ? bars * BAR + RING : bars * BAR - GAP);
/** Pure function. The chord entry sounding at a bar. @example chordAt(9)[1] // "F" */
const chordAt = bar => CHORDS.filter(c => c[0] <= bar).pop();
/** Pure function. The bars of the song as a list. @example BARS.length // 36 */
const BARS = Array.from({length: END_BAR}, (_, b) => b);

/** Drone: root and fifth of every chord, low, held (the wind over the sand). */
const DRONE = CHORDS.flatMap((c, i) => { const r = fold(c[1], DRONE_LOW); return [r, r + 7].map(p => ({beat: at(c[0]), dur: holdOf(c, i), pitch: p, vel: 0.34})); });

/** Koto stars: three high chord tones a bar (on beats 1, 2-and and 4), rising in even bars and falling in odd ones; silent in B, where the koto sings, and in
 * the last bar of every four, where the shakuhachi breathes too and only the drone is left. */
const STARS = BARS.filter(b => (b < B_BAR || b >= A2_BAR) && (b % 4 !== 3 || b === END_BAR - 1)).flatMap(bar => {
  const c = chordAt(bar), t = closeVoicing(c[1], c[2], STAR_LOW), order = bar % 2 === 0 ? t : [...t].reverse();
  if (bar === END_BAR - 2) return [{beat: at(bar), dur: 2 * BAR + RING, pitch: t[0], vel: 0.26}];
  if (bar === END_BAR - 1) return [];
  return [[0, 2], [1.5, 1.5], [3, 1]].map(([beat, dur], k) => ({beat: at(bar, beat), dur, pitch: order[k], vel: k === 0 ? 0.3 : 0.24}));
});

/** The koto's tune in B: the motif answered falling (G-E-D-C), then rising through A minor, closing on B over E minor. */
const KOTO_TUNE = melody(at(B_BAR), "G5/1.5 E5/0.5 D5/1 C5/1 | E5/2.5 r/1.5 | D5/1.5 B4/0.5 A4/1 G4/1 | B4/2.5 r/1.5 | " +
  "C5/1.5 D5/0.5 E5/1 G5/1 | A5/2 G5/1 E5/1 | F5/1.5 E5/0.5 D5/1 C5/1 | B4/2.5 r/1.5", 0.42);

/** The shakuhachi: A, A2, coda (it rests through B). */
const SHAKUHACHI = [
  ...melody(at(A_BAR), "B4/2.5 A4/0.5 B4/1 | D5/2 B4/0.5 r/1.5 | D5/1.5 E5/0.5 D5/1 B4/1 | A4/2.5 r/1.5", 0.46),
  ...melody(at(8), "A4/1.5 C5/0.5 D5/2 | C5/2 A4/1 G4/1 | A4/2 G4/1 E4/1 | E4/2.5 r/1.5", 0.44),
  ...melody(at(A2_BAR), "B4/2.5 A4/0.5 B4/1 | E5/2 D5/0.5 r/1.5 | G5/1.5 E5/0.5 D5/1 B4/1 | D5/2.5 r/1.5", 0.5),
  ...melody(at(24), "C5/1.5 D5/0.5 F5/2 | A5/2 G5/1 F5/1 | D5/2 C5/1 A4/1 | A4/2.5 r/1.5", 0.5),
  ...melody(at(CODA_BAR), "B4/4 | G4/2 A4/0.5 r/1.5 | G4/1.5 A4/0.5 C5/2 | E5/2.5 r/1.5 | D5/2 C5/1 A4/1 | A4/2.5 r/1.5 | E4/" + (2 * BAR + RING), 0.4),
];

/** Crystal: two long very high chord tones per chord in B (where the koto star figures rest), and a few lone stars elsewhere. */
const CRYSTAL = [
  ...CHORDS.filter(c => c[0] >= B_BAR && c[0] < A2_BAR).flatMap(c => { const t = closeVoicing(c[1], c[2], CRYSTAL_LOW); return [{beat: at(c[0]), dur: c[3] * BAR - GAP, pitch: t[1], vel: 0.2}]; }),
  ...[2, 7, 22, 30].map(bar => { const c = chordAt(bar); return {beat: at(bar), dur: BAR, pitch: closeVoicing(c[1], c[2], CRYSTAL_LOW)[2], vel: 0.18}; }),
];

/** Timpani: a soft stroke on the root at the start of each four-bar phrase (it is the drone's root note, so it never thickens the low end). */
const TIMPANI = BARS.filter(b => b % 4 === 0).map(bar => ({beat: at(bar), dur: 2, pitch: fold(chordAt(bar)[1], DRONE_LOW), vel: bar === 0 || bar === CODA_BAR ? 0.36 : 0.28}));

export const SONG = validateSong({
  id: "desert/cold-dunes", title: "Cold Dunes", theme: "desert", pool: "night", moods: ["night"], room: "open",
  bpm: 56, beatsPerBar: BAR, key: {tonic: "E", mode: "phrygian"},
  form: [{name: "intro", beat: at(0), bars: A_BAR}, {name: "A", beat: at(A_BAR), bars: 8}, {name: "B", beat: at(B_BAR), bars: 8},
    {name: "A2", beat: at(A2_BAR), bars: 8}, {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    // a big room and no echo: one breath in the cold open air
    {name: "Shakuhachi", instrument: "shakuhachi", pan: -0.1, level: 0, reverb: 0.65, notes: humanize(SHAKUHACHI, {seed: 321, timing: 0.05, vel: 0.08, length: 0.04, rubato: 0.06})},
    // a dotted-eighth echo with long feedback: each star figure keeps glinting after it is plucked
    {name: "Koto", instrument: "koto", pan: 0.25, level: -4, reverb: 0.5, delay: {send: 0.4, beats: 0.75, feedback: 0.5},
      notes: humanize([...STARS, ...KOTO_TUNE], {seed: 322, timing: 0.03, vel: 0.1, length: 0.03, rubato: 0.04})},
    // low-passed so the very high crystal is a glow, not a glare
    {name: "Crystal", instrument: "crystal", pan: 0.4, level: -12, reverb: 0.7, filter: 5000, notes: humanize(CRYSTAL, {seed: 323, timing: 0.02, vel: 0.08, length: 0, rubato: 0})},
    // the drone's filter opens slowly to the middle and closes for the end, like wind rising and dropping
    {name: "Drone", instrument: "bowed-pad", pan: 0, level: -8, reverb: 0.5, filter: [[0, 350], [at(B_BAR), 900], [at(A2_BAR), 700], [at(END_BAR), 300]],
      notes: humanize(DRONE, {seed: 324, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Timpani", instrument: "timpani", pan: -0.2, level: -10, reverb: 0.6, notes: humanize(TIMPANI, {seed: 325, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
  ],
});
