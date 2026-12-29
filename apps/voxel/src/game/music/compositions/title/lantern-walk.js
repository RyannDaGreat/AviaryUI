/**
 * "Lantern Walk": an original night piece for the title screen (about 2.5 minutes). C minor (aeolian, the B natural only inside the G major chord), 60 BPM.
 * The piano's left hand walks in slow quarter notes (root, fifth, octave, fifth: someone walking with a lantern), the right hand sings a falling-third motif
 * (G, Eb, F, D); the whole piano has a light tape wobble, so it sounds like an old cassette remembered. A music box drops single notes into a quarter-note echo
 * (a far bell), a halo pad breathes under a filter that opens for the middle, and in the middle tremolo strings shimmer while the walk slows to half notes.
 * G major (V) leads home twice; the coda ends plagal (Fm to Cm). Original: the motif and the chord order are written here, not taken from any piece.
 *
 * Form (bars of 4 beats): intro 0-3 (the walk alone, then the pad), A 4-11, B 12-19 (higher, strings, slower walk), A' 20-27 (the motif with a pickup,
 * the music box doubles it), coda 28-35 (the motif stretched, the last chord rings).
 *
 * Clash rules kept by hand: pad and strings are close triads from G3; the walk plays chord tones; the tune holds only chord tones or notes a whole step
 * from every chord tone, and never a seventh above the walk's low notes; music box notes are short; only the walk's root sounds under C3.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, rng, roll} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 36;
const THIRD = {maj: 4, min: 3, sus4: 5}, FIFTH = 7;
/** Pad and strings voicing: every chord tone in the octave from G3 up. */
const PAD_LOW = pitch("G3");
const B_BAR = 12, A2_BAR = 20, CODA_BAR = 28;
/** The final chord (four bars) rings this many beats past its bars; the walk's low C rings one beat longer still, so the last sound is the tonic. */
const RING = 6, ROOT_RING = 1;
const END_HOLD = 4 * BAR + RING;

/** The chords: [bar, walk root, quality, bars it lasts]. */
const CHORDS = [
  [0, "C3", "min", 2], [2, "Ab2", "maj", 2],
  [4, "C3", "min", 2], [6, "Ab2", "maj", 2], [8, "Eb3", "maj", 2], [10, "Bb2", "maj", 1], [11, "G2", "maj", 1],
  [12, "F2", "min", 2], [14, "Ab2", "maj", 2], [16, "Eb3", "maj", 2], [18, "F2", "min", 1], [19, "G2", "maj", 1],
  [20, "C3", "min", 2], [22, "Ab2", "maj", 2], [24, "F2", "min", 2], [26, "G2", "sus4", 1], [27, "G2", "maj", 1],
  [28, "C3", "min", 2], [30, "F2", "min", 2], [32, "C3", "min", 4],
];
const LAST = CHORDS.length - 1;

/**
 * Pure function. Root, third and fifth of a chord entry (MIDI).
 * @example triad([0, "C3", "min", 2]) // [48, 51, 55]
 */
const triad = ([, root, quality]) => [pitch(root), pitch(root) + THIRD[quality], pitch(root) + FIFTH];

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted.
 * @example closeVoicing([48, 51, 55], 55) // [55, 60, 63]
 */
const closeVoicing = (tones, low) => tones.map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/** Pure function. The bars of a chord entry. @example barsOf([10, "Bb2", "maj", 2]) // [10, 11] */
const barsOf = ([bar, , , bars]) => Array.from({length: bars}, (_, k) => bar + k);

/**
 * Pure function. The left hand's walk for one bar: quarter notes root, fifth, octave, fifth; in B half notes root and tenth; the last chord rolled and held.
 * @example walkBar(0, [48, 51, 55], "A").map(n => n.pitch) // [48, 55, 60, 55]
 */
function walkBar(bar, [r, third, fifth], style) {
  if (style === "end") return [{beat: at(bar), dur: END_HOLD + ROOT_RING, pitch: r, vel: 0.3}, ...roll(at(bar, 0.25), [fifth, r + 12], END_HOLD - 0.25, 0.25, 0.28)];
  if (style === "B") return [{beat: at(bar), dur: 2, pitch: r, vel: 0.3}, {beat: at(bar, 2), dur: 2, pitch: third + 12, vel: 0.22}];
  return [r, fifth, r + 12, fifth].map((p, k) => ({beat: at(bar, k), dur: 1, pitch: p, vel: [0.3, 0.2, 0.24, 0.2][k]}));
}
const WALK = CHORDS.flatMap((c, i) => barsOf(c).map(b => [b, triad(c), i === LAST && b === c[0] ? "end" : b >= B_BAR && b < A2_BAR ? "B" : "A"]))
  .filter(([b, , style]) => style === "end" || b < CHORDS[LAST][0]).flatMap(([b, tones, style]) => walkBar(b, tones, style));

/** The tune (piano right hand), [name, beats from the line's start, length]. */
const TUNE = [
  ...line(at(4), [["G5", 0, 1.5], ["Eb5", 1.5, 0.5], ["F5", 2, 1], ["D5", 3, 3]], 0.42),
  ...line(at(6), [["F5", 0, 1.5], ["C5", 1.5, 0.5], ["Eb5", 2, 1], ["C5", 3, 3]], 0.4),
  ...line(at(8), [["Bb4", 0, 1], ["Eb5", 1, 1], ["G5", 2, 1.5], ["F5", 3.5, 0.5], ["Eb5", 4, 2]], 0.42),
  ...line(at(10), [["D5", 0, 1.5], ["F5", 1.5, 0.5], ["F5", 2, 1.5], ["D5", 4, 1], ["B4", 5, 1], ["D5", 6, 1.5]], 0.4),
  ...line(at(12), [["C6", 0, 2], ["Ab5", 2, 1], ["G5", 3, 1], ["F5", 4, 3]], 0.46),
  ...line(at(14), [["Eb6", 0, 1.5], ["C6", 1.5, 0.5], ["Ab5", 2, 2], ["G5", 4, 1], ["Eb5", 5, 2]], 0.48),
  ...line(at(16), [["Bb5", 0, 2], ["G5", 2, 1], ["Eb5", 3, 1], ["F5", 4, 1.5], ["G5", 5.5, 0.5], ["G5", 6, 1.5]], 0.46),
  ...line(at(18), [["Ab5", 0, 1.5], ["G5", 1.5, 0.5], ["F5", 2, 2], ["D5", 4, 1], ["F5", 5, 1], ["B4", 6, 2]], 0.44),
  ...line(at(20), [["C5", 0, 1], ["G5", 1, 1], ["Eb5", 2, 0.5], ["F5", 2.5, 1.5], ["D5", 4, 3]], 0.42),
  ...line(at(22), [["Eb5", 0, 1.5], ["C5", 1.5, 0.5], ["Eb5", 2, 1], ["F5", 3, 1], ["Eb5", 4, 1], ["C5", 5, 2]], 0.4),
  ...line(at(24), [["Ab5", 0, 1.5], ["F5", 1.5, 0.5], ["G5", 2, 1], ["C5", 3, 1], ["Eb5", 4, 1], ["D5", 5, 1], ["C5", 6, 1.5]], 0.42),
  ...line(at(26), [["C5", 0, 2], ["D5", 2, 1], ["F5", 3, 1], ["D5", 4, 1.5], ["B4", 5.5, 2.5]], 0.4),
  ...line(at(28), [["C5", 0, 2], ["G5", 2, 3], ["Eb5", 5, 1], ["F5", 6, 2]], 0.36),
  ...line(at(30), [["Ab5", 0, 3], ["G5", 3, 1], ["F5", 4, 2], ["Eb5", 6, 2]], 0.34),
  ...line(at(32), [["C5", 0, 10]], 0.3),
];

/** Music box: in A' the motif an octave up (a far echo of the piano); elsewhere one or two short drops a bar, chord tones two octaves over the pad. */
const MOTIF_ECHO = line(at(A2_BAR, 1), [["G6", 0, 0.75], ["Eb6", 1, 0.5], ["F6", 1.5, 0.75], ["D6", 3, 0.75]], 0.3);
const DROP_LENGTHS = [0.5, 0.75];
const DROPS = (() => {
  const r = rng(60), notes = [];
  for (const c of CHORDS.slice(0, LAST)) for (const b of barsOf(c)) {
    if (b < 2 || (b >= A2_BAR && b < A2_BAR + 2)) continue;
    const tones = closeVoicing(triad(c), PAD_LOW).map(p => p + 24), count = b >= B_BAR && b < A2_BAR ? 2 : 1;
    for (let k = 0; k < count; k++) notes.push({beat: at(b, 0.5 + k * 2 + Math.floor(r() * 3) / 2), dur: DROP_LENGTHS[Math.floor(r() * DROP_LENGTHS.length)], pitch: tones[Math.floor(r() * tones.length)], vel: 0.2 + r() * 0.12});
  }
  return notes;
})();

/**
 * Pure function. Held close triads for the chord entries a filter keeps, each held to just before the next chord (the last one rings).
 * @example heldTriads(c => c[0] === 0, 0.3)[0] // {beat: 0, dur: 7.75, pitch: 55, vel: 0.3}
 */
const heldTriads = (keep, vel) => CHORDS.flatMap((c, i) => !keep(c) ? [] :
  closeVoicing(triad(c), PAD_LOW).map(p => ({beat: at(c[0]), dur: i === LAST ? END_HOLD : c[3] * BAR - 0.25, pitch: p, vel})));
const PAD = heldTriads(([bar]) => bar >= 2, 0.28);
const STRINGS = heldTriads(([bar]) => bar >= B_BAR && bar < A2_BAR, 0.3);

const piano = humanize([...TUNE, ...WALK], {seed: 61, timing: 0.04, vel: 0.1, length: 0.03, rubato: 0.06});

export const SONG = validateSong({
  id: "title/lantern-walk", title: "Lantern Walk", theme: "title", pool: "night", moods: [], room: "chamber",
  bpm: 60, beatsPerBar: BAR, key: {tonic: "C", mode: "minor"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "B", beat: at(B_BAR), bars: 8}, {name: "A'", beat: at(A2_BAR), bars: 8},
    {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    // tape wobble: the slow pitch sway of an old cassette, the walk remembered rather than heard
    {name: "Piano", instrument: "piano", pan: -0.05, level: 0, reverb: 0.4, wobble: 0.25, notes: piano},
    // a quarter-note echo that fades over a few beats: a bell heard far off across the dark
    {name: "Music box", instrument: "music-box", pan: 0.3, level: -6, reverb: 0.55, delay: {send: 0.4, beats: 1, feedback: 0.45},
      notes: humanize([...MOTIF_ECHO, ...DROPS], {seed: 62, timing: 0.03, vel: 0.12, length: 0, rubato: 0})},
    // the pad opens for the middle section and closes for the coda
    {name: "Halo pad", instrument: "halo-pad", pan: 0, level: -9, reverb: 0.6, wobble: 0.15, filter: [[0, 800], [at(B_BAR), 2200], [at(A2_BAR), 1000], [at(END_BAR), 500]],
      notes: humanize(PAD, {seed: 63, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
    {name: "Tremolo strings", instrument: "tremolo-strings", pan: -0.15, level: -11, reverb: 0.55, notes: humanize(STRINGS, {seed: 64, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
  ],
});
