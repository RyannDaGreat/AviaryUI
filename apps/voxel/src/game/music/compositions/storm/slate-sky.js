/**
 * "Slate Sky": an original piece for the storm by day (storm day pool), about 2:40. A minor (aeolian with the raised seventh only in the E major
 * dominant), 76 BPM, 4/4, open air. Character: grey, restless but never violent, and in tune. A harp keeps a steady broken-chord ripple in eighth notes
 * (the rain that does not stop), a clarinet carries the tune, an oboe takes the middle section (a brighter patch of sky in C major), a cello holds the
 * roots, slow strings hold plain triads under a low-pass filter that opens and closes like the gusts, and a few high pizzicato drops fall off the eaves
 * with an echo. Minor for the grey; the E major chord (V, with G#) gives three authentic cadences, so the restlessness always comes home.
 *
 * The motif: a pickup E A, a leap to C held, a fall through B to A, then up to E (a rising minor arpeggio that sighs). It returns a third higher (A2),
 * turned downwards on the oboe (B), and stretched to twice its length in the coda.
 *
 * Form (bars of 4 beats): intro 0-3 (rain and pad), A 4-11 (clarinet, the motif), A2 12-19 (the motif higher), B 20-27 (oboe, F G C Am: the brighter
 * patch), break 28-31 (rain and drops only, Dm E), A' 32-39 (clarinet returns, the oboe answers in the gaps), coda 40-47 (the motif slow, the last Am rings).
 * Clash rules kept by hand: pad voicings are plain triads above C3; held melody notes are chord tones or a whole step from every pad tone; harp and
 * pizzicato notes are shorter than a beat; only the cello sounds below C3.
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, rng} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 48;
/** Held notes stop this many beats before the next chord, so a tail never rings into the next harmony. */
const TAIL_GAP = 0.25;
/** The last chord rings this many beats past the end of its bars. */
const RING = 4;
/** The cello root rings this much longer than the rest, so the last sound of the piece is the tonic alone. */
const ROOT_RING = 1.5;

/** The chords as [first bar, bars, name]. */
const CHORDS = [
  [0, 2, "Am"], [2, 2, "F"],
  [4, 2, "Am"], [6, 2, "F"], [8, 2, "Dm"], [10, 2, "E"],
  [12, 2, "Am"], [14, 2, "C"], [16, 2, "Dm"], [18, 2, "E"],
  [20, 2, "F"], [22, 2, "G"], [24, 2, "C"], [26, 2, "Am"],
  [28, 2, "Dm"], [30, 2, "E"],
  [32, 2, "Am"], [34, 2, "F"], [36, 2, "Dm"], [38, 2, "E"],
  [40, 2, "F"], [42, 1, "Dm"], [43, 1, "E"], [44, 4, "Am"],
];
/** Cello root of each chord (the only voice under C3). */
const ROOT = {Am: "A2", F: "F2", Dm: "D2", E: "E2", C: "C3", G: "G2"};
/** Slow-strings triad of each chord, voiced from G#3 to F4 so the voices move by step. */
const TRIAD = {Am: ["A3", "C4", "E4"], F: ["A3", "C4", "F4"], Dm: ["A3", "D4", "F4"], E: ["G#3", "B3", "E4"], C: ["G3", "C4", "E4"], G: ["G3", "B3", "D4"]};
/** The harp's arpeggio per chord, low to high (root, fifth, octave, tenth, twelfth), from E3 to C5: always under the clarinet. */
const ARPEGGIO = {Am: ["A3", "E4", "A4", "C5"], F: ["F3", "C4", "F4", "A4"], Dm: ["D3", "A3", "D4", "F4"], E: ["E3", "B3", "E4", "G#4"],
  C: ["C4", "G4", "C5", "E5"], G: ["G3", "D4", "G4", "B4"]};
/** The ripple: indexes into ARPEGGIO for the eight eighth notes of a bar (up and back, a restless wave). */
const RIPPLE = [0, 1, 2, 3, 2, 1, 2, 1];
/** Chance that an eighth of the ripple is left out: the rain is steady, not mechanical. */
const RIPPLE_GAP = 0.12;

/** Pure function. Notes of a line [name, beat offset, length, vel?] placed at a bar. @example phrase(4, [["E4", 1, 0.5]], 0.5)[0].beat // 17 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. Held notes for every chord: one note per name of `voicing[chord]`, the chord's length minus TAIL_GAP (the last chord rings `ring` beats on). @example held({Am: ["A3"]}, 0.3).length > 0 // true */
const held = (voicing, vel, ring = RING) => CHORDS.flatMap(([bar, bars, name], i) => voicing[name].map(n =>
  ({beat: at(bar), dur: i === CHORDS.length - 1 ? bars * BAR + ring : bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

/** Near-pure function (seeded). The harp ripple on every bar but the last chord, where it slows to one rolled chord. @example ripple(1).length > 100 // true */
function ripple(seed) {
  const r = rng(seed), notes = [];
  for (const [bar, bars, name] of CHORDS.slice(0, -1)) for (let b = bar; b < bar + bars; b++) RIPPLE.forEach((k, i) => {
    if (i > 0 && r() < RIPPLE_GAP) return;
    notes.push({beat: at(b, i / 2), dur: 0.5, pitch: pitch(ARPEGGIO[name][k]), vel: (i % 2 ? 0.26 : 0.32) + r() * 0.06});
  });
  const [lastBar, , lastName] = CHORDS[CHORDS.length - 1];
  ARPEGGIO[lastName].forEach((n, i) => notes.push({beat: at(lastBar, i * 0.5), dur: 0.75, pitch: pitch(n), vel: 0.28}));
  return notes;
}

/** Near-pure function (seeded). One or two high pizzicato drops in most bars: a chord tone two octaves above the triad, under a beat long. @example drops(2).every(n => n.dur < 1) // true */
function drops(seed) {
  const r = rng(seed), lengths = [0.25, 0.5, 0.75], notes = [];
  for (const [bar, bars, name] of CHORDS.slice(0, -1)) for (let b = bar; b < bar + bars; b++) {
    if (r() < 0.35) continue;
    const tone = pitch(TRIAD[name][Math.floor(r() * 3)]) + 24;
    notes.push({beat: at(b) + 0.5 + Math.floor(r() * 6) / 2, dur: lengths[Math.floor(r() * 3)], pitch: tone, vel: 0.22 + r() * 0.14});
  }
  return notes;
}

/** Clarinet: the motif (A), higher (A2), back (A'), stretched (coda). */
const clarinet = [
  // A: Am F | Dm E
  ...phrase(4, [["E4", 1, 0.5], ["A4", 1.5, 0.5], ["C5", 2, 1.5], ["B4", 3.5, 0.5], ["A4", 4, 1], ["E5", 5, 2], ["D5", 7, 0.5], ["C5", 7.5, 0.5],
    ["A4", 8, 1.5], ["G4", 9.5, 0.5], ["F4", 10, 1], ["A4", 11, 1], ["C5", 12, 3]], 0.5),
  ...phrase(8, [["D5", 0, 1], ["F5", 1, 1], ["E5", 2, 1.5], ["D5", 3.5, 0.5], ["A4", 4, 2.5], ["C5", 6.5, 0.5], ["D5", 7, 1],
    ["B4", 8, 1], ["C5", 9, 0.5], ["B4", 9.5, 0.5], ["G#4", 10, 2], ["B4", 12, 2]], 0.48),
  // A2: the motif a third higher, climbing to A5
  ...phrase(12, [["A4", 1, 0.5], ["C5", 1.5, 0.5], ["E5", 2, 1.5], ["D5", 3.5, 0.5], ["C5", 4, 1], ["E5", 5, 1.5], ["G5", 6.5, 0.5], ["A5", 7, 1],
    ["G5", 8, 1.5], ["E5", 9.5, 0.5], ["D5", 10, 1], ["C5", 11, 1], ["E5", 12, 2], ["D5", 14, 1]], 0.54),
  ...phrase(16, [["F5", 0, 1.5], ["E5", 1.5, 0.5], ["D5", 2, 1], ["A4", 3, 1], ["D5", 4, 1], ["F5", 5, 1], ["E5", 6, 1.5], ["D5", 7.5, 0.5],
    ["E5", 8, 1], ["D5", 9, 0.5], ["B4", 9.5, 0.5], ["G#4", 10, 1], ["B4", 11, 1], ["E5", 12, 2]], 0.52),
  // A': the motif back, the second half reaching up before the cadence
  ...phrase(32, [["E4", 1, 0.5], ["A4", 1.5, 0.5], ["C5", 2, 1.5], ["B4", 3.5, 0.5], ["A4", 4, 1], ["E5", 5, 2],
    ["F5", 8, 1.5], ["E5", 9.5, 0.5], ["C5", 10, 1], ["A4", 11, 1], ["C5", 12, 3]], 0.5),
  ...phrase(36, [["D5", 0, 1], ["F5", 1, 1], ["A5", 2, 1.5], ["F5", 3.5, 0.5], ["E5", 4, 1], ["D5", 5, 1], ["A4", 6, 1],
    ["B4", 8, 1], ["E5", 9, 1], ["D5", 10, 0.5], ["B4", 10.5, 0.5], ["G#4", 11, 1], ["B4", 12, 2]], 0.5),
  // coda: the motif at half speed, home
  ...phrase(40, [["A4", 1, 1], ["C5", 2, 1], ["F5", 3, 3], ["E5", 6, 1], ["C5", 7, 1], ["D5", 8, 1.5], ["C5", 9.5, 0.5], ["A4", 10, 2],
    ["B4", 12, 2], ["G#4", 14, 2], ["A4", 16, 9]], 0.44),
];

/** Oboe: B, the motif turned downwards over the brighter F G C Am; in A' short answers in the clarinet's rests. */
const oboe = [
  ...phrase(20, [["C5", 0, 1], ["A4", 1, 0.5], ["F4", 1.5, 0.5], ["G4", 2, 1.5], ["A4", 3.5, 0.5], ["C5", 4, 3],
    ["D5", 8, 1], ["B4", 9, 0.5], ["G4", 9.5, 0.5], ["A4", 10, 1.5], ["B4", 11.5, 0.5], ["D5", 12, 2], ["E5", 14, 1]], 0.5),
  ...phrase(24, [["E5", 0, 1.5], ["D5", 1.5, 0.5], ["C5", 2, 1], ["G4", 3, 1], ["A4", 4, 1], ["C5", 5, 1], ["E5", 6, 2],
    ["D5", 8, 1], ["C5", 9, 1], ["B4", 10, 0.5], ["C5", 10.5, 0.5], ["A4", 11, 3]], 0.52),
  ...phrase(32, [["A4", 7, 0.5], ["C5", 7.5, 0.5], ["E5", 15, 0.75]], 0.36),
  ...phrase(36, [["A4", 7, 0.5], ["F4", 7.5, 0.5], ["E4", 14, 0.5], ["G#4", 14.5, 0.5], ["B4", 15, 0.75]], 0.36),
];

export const SONG = validateSong({
  id: "storm/slate-sky", title: "Slate Sky", theme: "storm", pool: "day", moods: [], room: "open",
  bpm: 76, beatsPerBar: BAR, key: {tonic: "A", mode: "minor"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A2", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "break", beat: at(28), bars: 4}, {name: "A'", beat: at(32), bars: 8}, {name: "coda", beat: at(40), bars: END_BAR - 40}],
  tracks: [
    {name: "Clarinet", instrument: "clarinet", pan: 0.1, level: 0, reverb: 0.35, notes: humanize(clarinet, {seed: 5101, timing: 0.03, vel: 0.1, length: 0.04, rubato: 0.04})},
    // a short eighth-note echo: the oboe sounds across a wet street, its answers come back once from the walls
    {name: "Oboe", instrument: "oboe", pan: -0.25, level: -2, reverb: 0.35, delay: {send: 0.15, beats: 0.5, feedback: 0.25},
      notes: humanize(oboe, {seed: 5102, timing: 0.03, vel: 0.1, length: 0.04, rubato: 0.04})},
    // the rain: steady, a little to the left, low enough in the mix to sit under the tune
    {name: "Harp ripple", instrument: "harp", pan: -0.35, level: -6, reverb: 0.3, notes: humanize(ripple(5103), {seed: 5104, timing: 0.02, vel: 0.1, length: 0.05, rubato: 0.02})},
    // drops off the eaves: a dotted-eighth echo that darkens and alternates sides, so one drop becomes a little run of drips
    {name: "Pizzicato drops", instrument: "pizzicato", pan: 0.4, level: -8, reverb: 0.4, delay: {send: 0.35, beats: 0.75, feedback: 0.4},
      notes: humanize(drops(5105), {seed: 5106, timing: 0.03, vel: 0.12, length: 0.05, rubato: 0})},
    // the gusts: the filter is closed and grey in the intro and the break, opens for the climb of A2 and the brighter B, closes again at the end
    {name: "Slow strings", instrument: "slow-strings", pan: 0, level: -8, reverb: 0.45,
      filter: [[at(0), 600], [at(4), 1200], [at(12), 2400], [at(20), 3200], [at(28), 900], [at(32), 1600], [at(40), 2200], [at(END_BAR), 700]],
      notes: humanize(held(TRIAD, 0.32), {seed: 5107, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
    {name: "Cello", instrument: "cello", pan: -0.05, level: -5, reverb: 0.3, notes: humanize(held(Object.fromEntries(Object.entries(ROOT).map(([k, v]) => [k, [v]])), 0.4, RING + ROOT_RING),
      {seed: 5108, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
  ],
});
