/**
 * "After the Bells": an original night piece for the fallen village (a village the plague took; in the Frontier, a ruined town), about 2:50.
 * E minor (aeolian; the raised seventh only in the B major dominant), 54 BPM, 4/4, a small chamber. Character: grief and stillness, but tender, not
 * horror. A piano plays alone first, slowly, with a little tape sway (wobble: the village remembered, like an old recording); a violin takes the
 * middle section in a warmer register and then holds a slow falling descant (B A G F#) over the piano's return; soft strings hold the triads under a
 * filter that closes at the end. Minor for the grief; the turns to G and C major are the tenderness (the relative major, the warm VI). The B major
 * chord gives three authentic cadences, so nothing is left hanging: the grief is at rest.
 *
 * The motif: G B rising to E, then a gentle fall D B A G. It returns higher (A2), is sung by the violin from D5 up to B5 (B), comes back under the
 * descant (A'), and is stretched in the coda, whose D# leads into the last E.
 *
 * Form (bars of 4 beats): intro 0-3 (Em C, piano left hand and strings), A 4-11 (Em Am C B), A2 12-19 (Em C G D), B 20-27 (G D C Am B, violin),
 * A' 28-35 (Em Am C B, piano and descant), coda 36-41 (C Am B Em, the last chord rings).
 * Clash rules kept by hand: pad voicings are close triads from C3 up; held melody notes are chord tones or a whole step from every pad tone (checked
 * per chord); only the piano's bass note sounds under C3.
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 42;
/** Held notes stop this many beats before the next chord, so a tail never rings into the next harmony. */
const TAIL_GAP = 0.25;
/** The last chord rings this many beats past its bars; the piano's bass root rings BASS_RING beats more, so the tonic is the last sound. */
const RING = 6;
const BASS_RING = 1.5;
/** The left hand's fifth sits an octave and a fifth above its root. */
const LH_FIFTH = 19;

/** The chords as [first bar, bars, name]. */
const CHORDS = [
  [0, 2, "Em"], [2, 2, "C"],
  [4, 2, "Em"], [6, 2, "Am"], [8, 2, "C"], [10, 2, "B"],
  [12, 2, "Em"], [14, 2, "C"], [16, 2, "G"], [18, 2, "D"],
  [20, 2, "G"], [22, 2, "D"], [24, 2, "C"], [26, 1, "Am"], [27, 1, "B"],
  [28, 2, "Em"], [30, 2, "Am"], [32, 2, "C"], [34, 2, "B"],
  [36, 2, "C"], [38, 1, "Am"], [39, 1, "B"], [40, 2, "Em"],
];
/** The piano's bass root of each chord (the only note under C3). */
const ROOT = {Em: "E2", C: "C3", G: "G2", D: "D2", Am: "A2", B: "B1"};
/** Strings triad of each chord, close, from D3 to C4. */
const TRIAD = {Em: ["E3", "G3", "B3"], C: ["E3", "G3", "C4"], G: ["D3", "G3", "B3"], D: ["D3", "F#3", "A3"], Am: ["E3", "A3", "C4"], B: ["D#3", "F#3", "B3"]};

/** Pure function. Notes of a line [name, beat offset, length, vel?] placed at a bar. @example phrase(4, [["G4", 0, 1]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. The strings: each chord's triad held, the chord's length minus TAIL_GAP; the last chord rings RING beats on. @example strings().length // 69 */
const strings = () => CHORDS.flatMap(([bar, bars, name], i) => TRIAD[name].map(n =>
  ({beat: at(bar), dur: i === CHORDS.length - 1 ? bars * BAR + RING : bars * BAR - TAIL_GAP, pitch: pitch(n), vel: bar >= 36 ? 0.26 : 0.3})));

/** Pure function. The left hand: the root on each chord, the fifth above it on beat 2 of each chord longer than a bar; the last root rings longest. @example leftHand().length > 30 // true */
const leftHand = () => CHORDS.flatMap(([bar, bars, name], i) => {
  const last = i === CHORDS.length - 1, root = pitch(ROOT[name]), dur = last ? bars * BAR + RING + BASS_RING : bars * BAR - TAIL_GAP;
  const notes = [{beat: at(bar), dur, pitch: root, vel: 0.32}];
  if (bars > 1) notes.push({beat: at(bar, 1), dur: last ? bars * BAR + RING - 1 : bars * BAR - 1 - TAIL_GAP, pitch: root + LH_FIFTH, vel: 0.2});
  return notes;
});

/** The A tune (piano right hand): two four-bar phrases over Em Am | C B. */
const A_TUNE = bar => [
  ...phrase(bar, [["G4", 0, 1], ["B4", 1, 1], ["E5", 2, 2], ["D5", 4, 1], ["B4", 5, 1], ["A4", 6, 1.5], ["G4", 7.5, 0.5],
    ["E5", 8, 1.5], ["D5", 9.5, 0.5], ["C5", 10, 2], ["A4", 12, 3]], 0.42),
  ...phrase(bar + 4, [["G4", 0, 1], ["C5", 1, 1], ["E5", 2, 2], ["D5", 4, 1.5], ["C5", 5.5, 0.5], ["A4", 6, 2],
    ["B4", 8, 1.5], ["A4", 9.5, 0.5], ["F#4", 10, 2], ["D#5", 12, 1], ["B4", 13, 2]], 0.4),
];

const rightHand = [
  ...A_TUNE(4),
  // A2: higher and warmer, toward G and D
  ...phrase(12, [["E5", 0, 2], ["G5", 2, 1], ["F#5", 3, 0.5], ["E5", 3.5, 0.5], ["B4", 4, 2], ["D5", 6, 1], ["E5", 7, 1],
    ["G5", 8, 2], ["E5", 10, 1], ["D5", 11, 1], ["C5", 12, 2], ["D5", 14, 1]], 0.46),
  ...phrase(16, [["B4", 0, 1], ["D5", 1, 1], ["G5", 2, 2], ["A5", 4, 1], ["G5", 5, 1], ["E5", 6, 2],
    ["F#5", 8, 1.5], ["E5", 9.5, 0.5], ["D5", 10, 2], ["A4", 12, 3]], 0.44),
  ...A_TUNE(28),
  // coda: the motif at half speed; D# leads into the last E
  ...phrase(36, [["G4", 0, 2], ["C5", 2, 2], ["E5", 4, 4], ["C5", 8, 2], ["A4", 10, 2], ["B4", 12, 2], ["D#5", 14, 2], ["E5", 16, 14]], 0.36),
];

/** Violin: the tune of B, then the falling descant over A' (one chord tone per chord: B A G F#). */
const violin = [
  ...phrase(20, [["D5", 0, 2], ["G5", 2, 2], ["A5", 4, 1], ["B5", 5, 1], ["A5", 6, 1.5], ["G5", 7.5, 0.5],
    ["F#5", 8, 2], ["A5", 10, 2], ["E5", 12, 2], ["D5", 14, 1]], 0.48),
  ...phrase(24, [["E5", 0, 1.5], ["G5", 1.5, 0.5], ["C6", 2, 2], ["A5", 4, 2], ["G5", 6, 1], ["E5", 7, 1],
    ["A5", 8, 1], ["G5", 9, 1], ["E5", 10, 2], ["F#5", 12, 1.5], ["D#5", 13.5, 0.5], ["B4", 14, 1]], 0.5),
  ...phrase(28, [["B5", 0, 7.5], ["A5", 8, 7.5], ["G5", 16, 7.5], ["F#5", 24, 7]], 0.32),
];

const piano = humanize([...rightHand, ...leftHand()], {seed: 5501, timing: 0.04, vel: 0.12, length: 0.04, rubato: 0.07});

export const SONG = validateSong({
  id: "fallen/after-the-bells", title: "After the Bells", theme: "fallen", pool: "day", moods: ["night"], room: "chamber",
  bpm: 54, beatsPerBar: BAR, key: {tonic: "E", mode: "minor"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A2", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "A'", beat: at(28), bars: 8}, {name: "coda", beat: at(36), bars: END_BAR - 36}],
  tracks: [
    // a gentle tape sway: the piano sounds like a memory of the village played back on an old machine, not like the present
    {name: "Piano", instrument: "piano", pan: -0.1, level: 0, reverb: 0.4, wobble: 0.2, notes: piano},
    {name: "Violin", instrument: "violin", pan: 0.25, level: -2, reverb: 0.5, notes: humanize(violin, {seed: 5502, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.05})},
    // the strings close from 2 kHz to a dull 400 Hz over the coda: the room empties and goes still
    {name: "Strings", instrument: "strings", pan: 0.05, level: -9, reverb: 0.45, filter: [[at(0), 900], [at(12), 2000], [at(36), 2000], [at(END_BAR), 400]],
      notes: humanize(strings(), {seed: 5503, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
