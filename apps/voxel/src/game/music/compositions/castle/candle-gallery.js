/**
 * "Candle Gallery": an original night piece for the castle, about 2:50. G minor (aeolian; the raised seventh F# only in the D major dominant),
 * 58 BPM, 4/4, a stone chapel. Character: stone halls by candlelight, old and calm, a little solemn. A harpsichord plays steady broken chords in
 * eighth notes (the small, even light of candles), a soft church organ holds the triads from another room, a cello walks the bass (root, then the
 * fifth), and a lone english horn sings over it. In the middle section the harpsichord stops and the english horn sings lower and longer: the hall
 * goes quiet. Minor and a chord to the bar for the old, baroque gait; the D major chord gives authentic cadences; the coda ends plagal (Cm to Gm).
 *
 * The motif: D C B flat, a turn (A B flat), then up a step to C held and on to E flat: a falling line that climbs back. It returns an octave higher
 * (A2, from G5), is turned into long calm notes in the low register (B), comes back high (A'), and is stretched in the coda.
 *
 * Form (bars of 4 beats): intro 0-3 (harpsichord alone: Gm Eb Cm D), A 4-11, A2 12-19 (Gm Cm F Bb Eb Cm D and D or Gm), B 20-27 (Bb F Gm Dm Eb
 * Bb Cm D, no harpsichord), A' 28-35 (as A2), coda 36-40 (Eb D Cm Gm, the last chord rings).
 * Clash rules kept by hand: organ voicings are triads from F#3 to G4; held melody notes are chord tones or a whole step from every organ tone (checked
 * per chord); the harpsichord plays only chord tones and stays at or under the melody; only the cello sounds under C3.
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, roll} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 41;
/** Held notes stop this many beats before the next chord, so a tail never rings into the next harmony. */
const TAIL_GAP = 0.25;
/** The last chord rings this many beats past its bars; the cello root rings BASS_RING beats more, so the tonic is the last sound. */
const RING = 6;
const BASS_RING = 1.5;

/** Pure function. [first bar, 1, name] rows, one chord to the bar, from `start`. @example oneEach(4, ["Gm", "Cm"]) // [[4, 1, "Gm"], [5, 1, "Cm"]] */
const oneEach = (start, names) => names.map((name, i) => [start + i, 1, name]);
const A_NAMES = ["Gm", "Cm", "F", "Bb", "Eb", "Cm", "D"];
/** The chords as [first bar, bars, name]. */
const CHORDS = [
  ...oneEach(0, ["Gm", "Eb", "Cm", "D"]),
  ...oneEach(4, [...A_NAMES, "D"]), ...oneEach(12, [...A_NAMES, "Gm"]),
  ...oneEach(20, ["Bb", "F", "Gm", "Dm", "Eb", "Bb", "Cm", "D"]),
  ...oneEach(28, [...A_NAMES, "Gm"]),
  ...oneEach(36, ["Eb", "D", "Cm"]), [39, 2, "Gm"],
];
/** Cello root of each chord (the only voice under C3); the fifth above it is played on beat 3. */
const ROOT = {Gm: "G2", Cm: "C3", F: "F2", Bb: "Bb2", Eb: "Eb2", D: "D2", Dm: "D2"};
const FIFTH = 7;
/** Church-organ triad of each chord, from F#3 to G4, voices moving by step. */
const TRIAD = {Gm: ["G3", "Bb3", "D4"], Cm: ["G3", "C4", "Eb4"], F: ["A3", "C4", "F4"], Bb: ["Bb3", "D4", "F4"], Eb: ["G3", "Bb3", "Eb4"],
  D: ["F#3", "A3", "D4"], Dm: ["F3", "A3", "D4"]};
/** The harpsichord's four chord tones per chord (F3 to G4), and its figure: indexes for the eight eighths of a bar (up, then a turn back). */
const SHAPE = {Gm: ["G3", "Bb3", "D4", "G4"], Cm: ["G3", "C4", "Eb4", "G4"], F: ["F3", "A3", "C4", "F4"], Bb: ["F3", "Bb3", "D4", "F4"],
  Eb: ["G3", "Bb3", "Eb4", "G4"], D: ["F#3", "A3", "D4", "F#4"], Dm: ["F3", "A3", "D4", "F4"]};
const FIGURE = [0, 1, 2, 3, 2, 1, 2, 1];
/** Bars the harpsichord rests (the middle section: the hall goes quiet). */
const QUIET = [20, 28];

/** Pure function. Notes of a line [name, beat offset, length, vel?] placed at a bar. @example phrase(4, [["D5", 0, 1.5]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. The organ: each chord's triad held, the chord's length minus TAIL_GAP; the last chord rings. @example organ().length // 120 */
const organ = () => CHORDS.flatMap(([bar, bars, name], i) => TRIAD[name].map(n =>
  ({beat: at(bar), dur: i === CHORDS.length - 1 ? bars * BAR + RING : bars * BAR - TAIL_GAP, pitch: pitch(n), vel: 0.3})));

/** Pure function. The cello: the root for two beats, the fifth for two; the last root rings. @example cello().length > 70 // true */
const cello = () => CHORDS.flatMap(([bar, bars, name], i) => {
  const root = pitch(ROOT[name]);
  if (i === CHORDS.length - 1) return [{beat: at(bar), dur: bars * BAR + RING + BASS_RING, pitch: root, vel: 0.4}];
  return [{beat: at(bar), dur: 2 - TAIL_GAP, pitch: root, vel: 0.4}, {beat: at(bar, 2), dur: 2 - TAIL_GAP, pitch: root + FIFTH, vel: 0.32}];
});

/** Pure function. The harpsichord: FIGURE on every bar outside QUIET, the downbeat a little louder; the last chord one slow roll. @example harpsichord().length > 200 // true */
const harpsichord = () => CHORDS.flatMap(([bar, bars, name], i) => {
  const shape = SHAPE[name].map(pitch);
  if (bar >= QUIET[0] && bar < QUIET[1]) return [];
  if (i === CHORDS.length - 1) return roll(at(bar), shape, bars * BAR + RING, 0.25, 0.32);
  return FIGURE.map((s, e) => ({beat: at(bar, e / 2), dur: 0.5, pitch: shape[s], vel: e === 0 ? 0.34 : 0.26}));
});

/** The A2 tune (an octave above A's start), used again for A'. */
const A2_TUNE = bar => phrase(bar, [
  ["G5", 0, 1.5], ["F5", 1.5, 0.5], ["D5", 2, 1], ["C5", 3, 0.5], ["D5", 3.5, 0.5], ["Eb5", 4, 2], ["G5", 6, 1.5], ["F5", 7.5, 0.5],
  ["F5", 8, 1], ["C5", 9, 1], ["A4", 10, 1.5], ["C5", 11.5, 0.5], ["D5", 12, 2], ["F5", 14, 1],
  ["G5", 16, 1], ["F5", 17, 0.5], ["Eb5", 17.5, 0.5], ["Bb4", 18, 2], ["C5", 20, 1], ["Eb5", 21, 1], ["G5", 22, 1], ["F5", 23, 1],
  ["F#5", 24, 1.5], ["D5", 25.5, 0.5], ["C5", 26, 1], ["A4", 27, 1], ["G4", 28, 3]], 0.52);

const englishHorn = [
  // A
  ...phrase(4, [["D5", 0, 1.5], ["C5", 1.5, 0.5], ["Bb4", 2, 1], ["A4", 3, 0.5], ["Bb4", 3.5, 0.5], ["C5", 4, 2], ["Eb5", 6, 1.5], ["D5", 7.5, 0.5],
    ["A4", 8, 1.5], ["C5", 9.5, 0.5], ["F5", 10, 1.5], ["Eb5", 11.5, 0.5], ["D5", 12, 2], ["Bb4", 14, 1],
    ["Bb4", 16, 1], ["Eb5", 17, 1], ["G5", 18, 1.5], ["F5", 19.5, 0.5], ["Eb5", 20, 1.5], ["D5", 21.5, 0.5], ["C5", 22, 1], ["Bb4", 23, 1],
    ["A4", 24, 2], ["C5", 26, 1], ["Bb4", 27, 0.5], ["A4", 27.5, 0.5], ["F#4", 28, 2], ["A4", 30, 1]], 0.5),
  ...A2_TUNE(12),
  // B: low and long, the motif turned into calm held notes
  ...phrase(20, [["F4", 0, 3], ["G4", 3, 1], ["A4", 4, 2], ["C5", 6, 2], ["Bb4", 8, 1.5], ["A4", 9.5, 0.5], ["G4", 10, 2], ["F4", 12, 2], ["A4", 14, 1],
    ["G4", 16, 1], ["Bb4", 17, 1], ["Eb5", 18, 2], ["D5", 20, 1.5], ["C5", 21.5, 0.5], ["Bb4", 22, 2], ["C5", 24, 1], ["Eb5", 25, 1], ["G4", 26, 2],
    ["F#4", 28, 2], ["A4", 30, 1]], 0.46),
  ...A2_TUNE(28),
  // coda: stretched, down to the tonic
  ...phrase(36, [["Bb4", 0, 2], ["G4", 2, 2], ["A4", 4, 2], ["F#4", 6, 2], ["Eb5", 8, 2], ["C5", 10, 2], ["Bb4", 12, 1], ["A4", 13, 0.5], ["G4", 13.5, 10]], 0.42),
];

export const SONG = validateSong({
  id: "castle/candle-gallery", title: "Candle Gallery", theme: "castle", pool: "night", moods: [], room: "chapel",
  bpm: 58, beatsPerBar: BAR, key: {tonic: "G", mode: "minor"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A2", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "A'", beat: at(28), bars: 8}, {name: "coda", beat: at(36), bars: END_BAR - 36}],
  tracks: [
    // one soft slap a beat later, darker: the stone of the gallery gives the lone voice back once
    {name: "English horn", instrument: "english-horn", pan: 0.15, level: 0, reverb: 0.45, delay: {send: 0.14, beats: 1, feedback: 0.2},
      notes: humanize(englishHorn, {seed: 5701, timing: 0.03, vel: 0.1, length: 0.04, rubato: 0.05})},
    {name: "Harpsichord", instrument: "harpsichord", pan: -0.25, level: -5, reverb: 0.3, notes: humanize(harpsichord(), {seed: 5702, timing: 0.015, vel: 0.08, length: 0.03, rubato: 0.02})},
    // the organ is in another room: a 1.4 kHz low-pass and a large reverb send keep it behind the stone, felt more than heard
    {name: "Church organ", instrument: "church-organ", pan: 0.05, level: -10, reverb: 0.6, filter: 1400,
      notes: humanize(organ(), {seed: 5703, timing: 0.02, vel: 0.04, length: 0, rubato: 0})},
    {name: "Cello", instrument: "cello", pan: 0.2, level: -5, reverb: 0.35, notes: humanize(cello(), {seed: 5704, timing: 0.02, vel: 0.06, length: 0.02, rubato: 0.02})},
  ],
});
