/**
 * "Star Ridge": an original night piece for the mountains (mountain night pool), about 2:55. F lydian, 50 BPM, 4/4, a wide hall. Character: high and
 * cold under stars, wide and slow. A flute carries a slow tune whose phrases come back off the far ridge as a two-beat echo; a horn takes the middle
 * section like a call across the valley; a halo pad holds open-spaced triads (root, fifth, tenth: wide, not close) whose filter opens slowly through
 * the piece and shuts in the coda; a contrabass holds the roots very low; a quiet glockenspiel throws single high star points with a long ping-pong echo.
 * Lydian because its raised fourth (B natural over the F tonic) is the cold, floating colour: the G major chord (II) moves against the F major tonic
 * without any pull, so the harmony hangs like air. The C major chord (V) still gives four authentic cadences to F.
 *
 * The motif: up a fourth (C F), a step (G), then it hangs on the third (A); answered by the lydian step G A B. It returns in A' an octave-reaching
 * variant (up to C6 and D6), turned downwards on the horn (B), and stretched in the coda.
 *
 * Form (bars of 4 beats): intro 0-3 (pad and stars), A 4-11 (flute), B 12-19 (horn: Dm Am G C), A' 20-27 (flute, higher), coda 28-35 (the motif
 * slow, the horn's last call, the F chord rings). Clash rules kept by hand: pad voicings are triads above C3; held melody notes are chord tones or a
 * whole step from every pad tone; glockenspiel notes are under a beat; only the contrabass sounds under C3.
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, rng} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 36;
/** Held notes stop this many beats before the next chord, so a tail never rings into the next harmony. */
const TAIL_GAP = 0.25;
/** The last chord rings this many beats past its bars; the contrabass root rings BASS_RING beats more, so the tonic is the last sound. */
const RING = 6;
const BASS_RING = 1.5;

/** The chords as [first bar, bars, name]. */
const CHORDS = [
  [0, 2, "F"], [2, 2, "G"],
  [4, 2, "F"], [6, 2, "G"], [8, 1, "Em"], [9, 1, "Am"], [10, 1, "Dm"], [11, 1, "C"],
  [12, 2, "Dm"], [14, 2, "Am"], [16, 2, "G"], [18, 2, "C"],
  [20, 2, "F"], [22, 2, "G"], [24, 2, "Am"], [26, 1, "Dm"], [27, 1, "C"],
  [28, 2, "F"], [30, 2, "G"], [32, 1, "Dm"], [33, 1, "C"], [34, 2, "F"],
];
/** Contrabass root of each chord (the only voice under C3). */
const ROOT = {F: "F2", G: "G2", Em: "E2", Am: "A2", Dm: "D2", C: "C2"};
/** Halo-pad triad of each chord, spread wide: root, fifth, tenth. */
const OPEN = {F: ["F3", "C4", "A4"], G: ["G3", "D4", "B4"], Em: ["E3", "B3", "G4"], Am: ["A3", "E4", "C5"], Dm: ["D3", "A3", "F4"], C: ["C3", "G3", "E4"]};
/** Star points: a tone of the chord placed in the octave from C6 up, above everything else. */
const STAR_LOWEST = pitch("C6");
const STAR_LENGTHS = [0.25, 0.5, 0.75];
/** Chance that a bar has no star: the sky is not evenly lit. */
const STAR_GAP = 0.4;

/** Pure function. Notes of a line [name, beat offset, length, vel?] placed at a bar. @example phrase(4, [["C5", 0, 2]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. One held note per name of `voicing[chord]` for every chord, the chord's length minus TAIL_GAP; the last chord rings `ring` beats on. @example held({F: ["F3"]}, 0.3, 6).length > 0 // true */
const held = (voicing, vel, ring) => CHORDS.flatMap(([bar, bars, name], i) => voicing[name].map(n =>
  ({beat: at(bar), dur: i === CHORDS.length - 1 ? bars * BAR + ring : bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

/** Pure function. A pitch raised by octaves until it is at least `lowest`. @example atLeast(60, 84) // 84 */
const atLeast = (p, lowest) => (p >= lowest ? p : atLeast(p + 12, lowest));

/** Near-pure function (seeded). Up to one star per bar (none in the last chord): a chord tone at C6 or above, under a beat long, on an off-beat. @example stars(1).every(n => n.dur < 1) // true */
function stars(seed) {
  const r = rng(seed), notes = [];
  for (const [bar, bars, name] of CHORDS.slice(0, -1)) for (let b = bar; b < bar + bars; b++) {
    if (r() < STAR_GAP) continue;
    const tone = atLeast(pitch(OPEN[name][Math.floor(r() * 3)]), STAR_LOWEST);
    notes.push({beat: at(b) + 0.5 + Math.floor(r() * 6) / 2, dur: STAR_LENGTHS[Math.floor(r() * 3)], pitch: tone, vel: 0.2 + r() * 0.15});
  }
  return notes;
}

/** Flute: the motif (A), reaching higher (A'), stretched (coda). */
const flute = [
  // A: F G | Em Am Dm C
  ...phrase(4, [["C5", 0, 2], ["F5", 2, 1], ["G5", 3, 1], ["A5", 4, 3], ["G5", 7, 1],
    ["D5", 8, 1.5], ["G5", 9.5, 0.5], ["A5", 10, 1], ["B5", 11, 2.5], ["A5", 13.5, 0.5], ["G5", 14, 1]], 0.46),
  ...phrase(8, [["E5", 0, 2], ["D5", 2, 1], ["B4", 3, 1], ["C5", 4, 1.5], ["D5", 5.5, 0.5], ["E5", 6, 2],
    ["F5", 8, 1], ["E5", 9, 1], ["D5", 10, 2], ["G4", 12, 1.5], ["A4", 13.5, 0.5], ["G4", 14, 1]], 0.44),
  // A': higher, to C6 and D6
  ...phrase(20, [["C5", 0, 1], ["F5", 1, 1], ["G5", 2, 1], ["A5", 3, 3], ["C6", 6, 1.5], ["A5", 7.5, 0.5],
    ["B5", 8, 2], ["A5", 10, 1], ["G5", 11, 1], ["D6", 12, 2], ["B5", 14, 1]], 0.5),
  ...phrase(24, [["C6", 0, 1.5], ["B5", 1.5, 0.5], ["A5", 2, 2], ["E5", 4, 1], ["G5", 5, 1], ["A5", 6, 2],
    ["F5", 8, 1.5], ["E5", 9.5, 0.5], ["D5", 10, 2], ["C5", 12, 1], ["E5", 13, 1], ["G5", 14, 1]], 0.48),
  // coda: the motif at half speed, then home to F
  ...phrase(28, [["C5", 0, 3], ["F5", 3, 1], ["G5", 4, 2], ["A5", 6, 2],
    ["B5", 8, 3], ["A5", 11, 1], ["G5", 12, 3]], 0.42),
  ...phrase(32, [["F5", 0, 2], ["D5", 2, 2], ["E5", 4, 1.5], ["D5", 5.5, 0.5], ["C5", 6, 2], ["A4", 8, 1], ["C5", 9, 1], ["F5", 10, 12]], 0.38),
];

/** Horn: the call across the valley in B (the motif turned downwards), and one last soft call under the flute's final note. */
const horn = [
  ...phrase(12, [["D4", 0, 1], ["A4", 1, 2], ["G4", 3, 1], ["F4", 4, 3], ["E4", 7, 0.5], ["D4", 7.5, 0.5],
    ["E4", 8, 1], ["A4", 9, 1], ["C5", 10, 2], ["D5", 12, 1], ["C5", 13, 1], ["A4", 14, 1]], 0.5),
  ...phrase(16, [["B4", 0, 1.5], ["A4", 1.5, 0.5], ["G4", 2, 1], ["D4", 3, 1], ["G4", 4, 1], ["B4", 5, 1], ["D5", 6, 2],
    ["E5", 8, 2], ["D5", 10, 1], ["C5", 11, 1], ["G4", 12, 3]], 0.52),
  ...phrase(34, [["C4", 1, 1], ["F4", 2, 1], ["A4", 3, 5]], 0.34),
];

export const SONG = validateSong({
  id: "mountain/star-ridge", title: "Star Ridge", theme: "mountain", pool: "night", moods: [], room: "hall",
  bpm: 50, beatsPerBar: BAR, key: {tonic: "F", mode: "lydian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "B", beat: at(12), bars: 8}, {name: "A'", beat: at(20), bars: 8},
    {name: "coda", beat: at(28), bars: END_BAR - 28}],
  tracks: [
    // the far ridge answers: a two-beat echo, darker each time and alternating sides, so the tune seems to cross the valley and come back
    {name: "Flute", instrument: "flute", pan: 0.15, level: 0, reverb: 0.5, delay: {send: 0.25, beats: 2, feedback: 0.35},
      notes: humanize(flute, {seed: 5201, timing: 0.03, vel: 0.1, length: 0.03, rubato: 0.06})},
    {name: "Horn", instrument: "horn", pan: -0.3, level: -3, reverb: 0.6, notes: humanize(horn, {seed: 5202, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.05})},
    // star points: a long ping-pong echo spreads each one across the whole width of the sky
    {name: "Glockenspiel stars", instrument: "glockenspiel", pan: 0.35, level: -10, reverb: 0.6, delay: {send: 0.4, beats: 1.5, feedback: 0.5},
      notes: humanize(stars(5203), {seed: 5204, timing: 0.03, vel: 0.12, length: 0.05, rubato: 0})},
    // the pad opens very slowly from a muffled 450 Hz to the clear cold of A' and closes over the coda, as the night deepens
    {name: "Halo pad", instrument: "halo-pad", pan: 0, level: -7, reverb: 0.55, filter: [[at(0), 450], [at(12), 1500], [at(20), 2800], [at(28), 2600], [at(END_BAR), 500]],
      notes: humanize(held(OPEN, 0.32, RING), {seed: 5205, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Contrabass", instrument: "contrabass", pan: -0.05, level: -6, reverb: 0.4,
      notes: humanize(held(Object.fromEntries(Object.entries(ROOT).map(([k, v]) => [k, [v]])), 0.38, RING + BASS_RING), {seed: 5206, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
