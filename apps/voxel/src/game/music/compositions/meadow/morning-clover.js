/**
 * "Morning Clover": an original morning piece for the meadow (about 2.5 minutes). F lydian, 76 BPM, a gentle 3/4. A nylon guitar picks the chords in
 * flowing eighths; a clarinet sings the tune, warm and low, with a short dotted-eighth echo; slow strings rise under a low-pass filter that opens over the
 * first section like the sun coming up; a glockenspiel takes the tune's answer in the middle (dew drops) and returns as a few high drops near the end.
 * Lydian, so the raised fourth (B natural) and the G major chord (II) give the brightness; C major to F (V to I) closes each half.
 * The tune: a neighbour-note turn (A, B, A) that falls to F and C; it is moved up a step over G, answered over Dm and C, turned over in the middle, and
 * stretched out at the end. Original: the tune and the chord order are written here, not taken from any piece.
 *
 * Every four bars the tune breathes for a beat or more (silence is part of the character).
 * Form (bars of 3 beats): intro 0-3 (guitar, strings creep in), A 4-19, B 20-35 (glockenspiel then clarinet, a deceptive start on Dm, the guitar plays
 * quarter notes), A' 36-51 (the tune again, glockenspiel drops), coda 52-59 (the tune at half speed, the guitar rolls one chord a bar, the last F rings).
 *
 * Clash rules kept by hand: the guitar only strikes the bass root on a downbeat (its upper notes come later in the bar and stop at the bar line), the strings
 * are close triads between A3 and G#4, the melody stays above D5, so the one interval to watch is a melody note exactly a minor ninth above a string tone.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, roll, rng} from "../author.js";

const BAR = 3;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 60;
/** Semitones above the bass root of the third and of the fifth, per chord quality. */
const THIRD = {maj: 4, min: 3, sus4: 5}, FIFTH = 7;
/** Strings voicing: every chord tone in the octave from A3 up (close triads in the middle, under the melody). */
const PAD_LOW = pitch("A3");

/** One chord per bar: [bass root, quality]. The bass root is the guitar's lowest string note (E2 at the lowest). */
const CHORDS = [
  // intro
  ["F2", "maj"], ["F2", "maj"], ["G2", "maj"], ["G2", "maj"],
  // A
  ["F2", "maj"], ["F2", "maj"], ["G2", "maj"], ["G2", "maj"], ["D3", "min"], ["D3", "min"], ["C3", "maj"], ["C3", "maj"],
  ["F2", "maj"], ["F2", "maj"], ["G2", "maj"], ["G2", "maj"], ["A2", "min"], ["D3", "min"], ["C3", "sus4"], ["C3", "maj"],
  // B
  ["D3", "min"], ["D3", "min"], ["A2", "min"], ["A2", "min"], ["G2", "maj"], ["G2", "maj"], ["C3", "maj"], ["C3", "maj"],
  ["E2", "min"], ["E2", "min"], ["A2", "min"], ["A2", "min"], ["D3", "min"], ["G2", "maj"], ["C3", "sus4"], ["C3", "maj"],
  // A'
  ["F2", "maj"], ["F2", "maj"], ["G2", "maj"], ["G2", "maj"], ["D3", "min"], ["D3", "min"], ["C3", "maj"], ["C3", "maj"],
  ["F2", "maj"], ["F2", "maj"], ["G2", "maj"], ["G2", "maj"], ["A2", "min"], ["D3", "min"], ["C3", "sus4"], ["C3", "maj"],
  // coda
  ["F2", "maj"], ["F2", "maj"], ["G2", "maj"], ["G2", "maj"], ["C3", "maj"], ["C3", "maj"], ["F2", "maj"], ["F2", "maj"],
];
const B_BAR = 20, A2_BAR = 36, CODA_BAR = 52;

/**
 * Pure function. The three tones of a chord: root, third, fifth (MIDI).
 * @example triad(["F2", "maj"]) // [41, 45, 48]
 */
const triad = ([root, quality]) => [pitch(root), pitch(root) + THIRD[quality], pitch(root) + FIFTH];

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted (a close voicing).
 * @example closeVoicing([41, 45, 48], 57) // [57, 60, 65]
 */
const closeVoicing = (tones, low) => tones.map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/**
 * Pure function. Guitar notes of one bar: in A sections six picked eighths (root, fifth, octave, tenth, twelfth, tenth); in B a root, then a soft roll of the
 * upper three on beat 2 and the twelfth on beat 3; in the coda one slow roll. Every note rings to the bar line and no further.
 * @example guitarBar(0, ["F2", "maj"], "A").map(n => n.pitch) // [41, 48, 53, 57, 60, 57]
 */
function guitarBar(bar, chordSpec, style) {
  const [r, third, fifth] = triad(chordSpec), start = at(bar), ring = offset => BAR - offset;
  if (style === "coda") return roll(start, [r, fifth, r + 12, third + 12, fifth + 12], BAR, 0.18, 0.3);
  if (style === "B") return [{beat: start, dur: BAR, pitch: r, vel: 0.36}, ...roll(start + 1, [third + 12, fifth + 12, r + 24], ring(1), 0.05, 0.26), {beat: start + 2, dur: ring(2), pitch: fifth + 12, vel: 0.22}];
  return [r, fifth, r + 12, third + 12, fifth + 12, third + 12].map((p, k) => ({beat: start + k / 2, dur: ring(k / 2), pitch: p, vel: k === 0 ? 0.36 : 0.22 + (k % 2) * 0.04}));
}

const GUITAR = CHORDS.flatMap((c, bar) => guitarBar(bar, c, bar >= CODA_BAR ? "coda" : bar >= B_BAR && bar < A2_BAR ? "B" : "A"));

/** The tune of an A section (16 bars from its first bar), [name, beats after the section start, length]. */
const A_TUNE = [
  ["A5", 0, 1.5], ["B5", 1.5, 0.5], ["A5", 2, 1], ["F5", 3, 2], ["C5", 5, 1],
  ["B5", 6, 1.5], ["C6", 7.5, 0.5], ["B5", 8, 1], ["G5", 9, 1.5],
  ["A5", 12, 1], ["F5", 13, 1], ["D5", 14, 1], ["E5", 15, 1.5], ["F5", 16.5, 0.5], ["A5", 17, 1],
  ["G5", 18, 1.5], ["F5", 19.5, 0.5], ["E5", 20, 2.5],
  ["A5", 24, 1.5], ["B5", 25.5, 0.5], ["A5", 26, 1], ["C6", 27, 2], ["A5", 29, 1],
  ["B5", 30, 1.5], ["D6", 31.5, 0.5], ["C6", 32, 0.5], ["B5", 32.5, 0.5], ["G5", 33, 1.5],
  ["C6", 36, 1], ["B5", 37, 1], ["A5", 38, 1], ["F5", 39, 1.5], ["E5", 40.5, 0.5], ["D5", 41, 1],
  ["F5", 42, 2], ["E5", 44, 1], ["C5", 45, 2.5],
];
/** The B tune of the clarinet (bars 28-35): longer notes, climbing to the lydian B over G. */
const B_TUNE = [
  ["B5", 0, 2], ["G5", 2, 1], ["E5", 3, 2],
  ["C6", 6, 2], ["B5", 8, 0.5], ["A5", 8.5, 0.5], ["E5", 9, 2],
  ["F5", 12, 1.5], ["G5", 13.5, 0.5], ["A5", 14, 1], ["B5", 15, 2], ["G5", 17, 1],
  ["G5", 18, 1.5], ["F5", 19.5, 1.5], ["E5", 21, 2],
];
/** The coda: the opening turn at half speed, then the tonic. */
const CODA_TUNE = [["A5", 0, 3], ["G5", 3, 1.5], ["F5", 4.5, 1.5], ["B5", 6, 3], ["G5", 9, 3], ["E5", 12, 2], ["D5", 14, 1], ["E5", 15, 2], ["G5", 17, 1], ["F5", 18, 6]];

const CLARINET = [
  ...line(at(4), A_TUNE, 0.5),
  ...line(at(28), B_TUNE, 0.54),
  ...line(at(A2_BAR), A_TUNE, 0.52),
  ...line(at(CODA_BAR), CODA_TUNE, 0.44),
];

/** Glockenspiel: the tune's answer in B (bars 20-27, the clarinet rests), turned upward; then a few high dew drops (short chord tones) in A'. */
const GLOCK_ANSWER = line(at(B_BAR), [
  ["D6", 0, 1], ["F6", 1, 0.5], ["E6", 1.5, 0.5], ["D6", 2, 1], ["A5", 3, 2],
  ["C6", 6, 1], ["E6", 7, 0.5], ["D6", 7.5, 0.5], ["C6", 8, 1], ["A5", 9, 2],
  ["B5", 12, 1], ["D6", 13, 0.5], ["C6", 13.5, 0.5], ["B5", 14, 1], ["G5", 15, 2],
  ["C6", 18, 1], ["E6", 19, 0.5], ["G6", 19.5, 0.5], ["E6", 20, 1], ["C6", 21, 2],
], 0.4);
/** Dew drops: two per bar in A' on seeded off-beats, two octaves above the strings, short. */
const DROP_LENGTHS = [0.25, 0.5];
const DROPS = (() => {
  const r = rng(76), notes = [];
  for (let bar = A2_BAR; bar < CODA_BAR; bar += 2) {
    const tones = closeVoicing(triad(CHORDS[bar]), PAD_LOW).map(p => p + 24);
    notes.push({beat: at(bar, 0.5 + Math.floor(r() * 4) / 2), dur: DROP_LENGTHS[Math.floor(r() * DROP_LENGTHS.length)], pitch: tones[Math.floor(r() * tones.length)], vel: 0.22 + r() * 0.12});
  }
  return notes;
})();

/** Strings: a close triad per bar from bar 2, held to the bar line (a quarter beat over it, under the held-clash threshold). */
const PAD_OVERLAP = 0.25;
const STRINGS = CHORDS.flatMap((c, bar) => bar < 2 ? [] :
  closeVoicing(triad(c), PAD_LOW).map(p => ({beat: at(bar), dur: BAR + PAD_OVERLAP + (bar === END_BAR - 1 ? BAR : 0), pitch: p, vel: bar >= B_BAR && bar < A2_BAR ? 0.34 : 0.28})));

export const SONG = validateSong({
  id: "meadow/morning-clover", title: "Morning Clover", theme: "meadow", pool: "day", moods: ["dawn", "day"], room: "open",
  bpm: 76, beatsPerBar: BAR, key: {tonic: "F", mode: "lydian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 16}, {name: "B", beat: at(B_BAR), bars: 16}, {name: "A'", beat: at(A2_BAR), bars: 16},
    {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    // a short dotted-eighth echo, low in the mix: the clarinet sounds out across an open field
    {name: "Clarinet", instrument: "clarinet", pan: 0.1, level: 0, reverb: 0.4, delay: {send: 0.22, beats: 0.75, feedback: 0.3},
      notes: humanize(CLARINET, {seed: 61, timing: 0.04, vel: 0.1, length: 0.04, rubato: 0.05})},
    {name: "Guitar", instrument: "nylon-guitar", pan: -0.25, level: -3, reverb: 0.35, notes: humanize(GUITAR, {seed: 62, timing: 0.02, vel: 0.12, length: 0, rubato: 0.03})},
    {name: "Glockenspiel", instrument: "glockenspiel", pan: 0.35, level: -6, reverb: 0.5, notes: humanize([...GLOCK_ANSWER, ...DROPS], {seed: 63, timing: 0.03, vel: 0.12, length: 0, rubato: 0})},
    // sunrise: the strings start muffled (500 Hz) and open fully by the end of the first section
    {name: "Strings", instrument: "slow-strings", pan: 0, level: -8, reverb: 0.5, filter: [[0, 500], [at(B_BAR), 6000]],
      notes: humanize(STRINGS, {seed: 64, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
  ],
});
