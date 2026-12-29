/**
 * "Under the Canopy": an original day piece for the forest (about 2.5 minutes). A mixolydian (A major with a G natural), 88 BPM, 4/4. A kalimba picks a
 * soft eighth-note figure whose dotted-eighth echo falls across the beat like light moving through leaves; a hammered dulcimer plays the tune; a plucked
 * acoustic bass walks root and fifth. In the middle the kalimba rests, pizzicato strings pluck the chords in quarter notes and an ensemble pad holds them
 * while the dulcimer climbs to a second tune with longer notes. Mixolydian colour: the G major chord (bVII) and the G natural in the tune; Em to A (v to I)
 * and D to A (IV to I) are the cadences. Original: the tunes and the chord order are written here, not taken from any piece.
 *
 * Form (bars of 4 beats): intro 0-3 (kalimba, bass from bar 2), A 4-19 (the tune), B 20-35 (pizzicato, pad, the second tune, two-bar chords),
 * A' 36-47 (the tune again with the pad), coda 48-51 (the tune's head, the last A rings).
 *
 * Clash rules kept by hand: kalimba and pizzicato notes are shorter than a beat; the pad is a close triad between A3 and G#4 and the tune never holds a
 * note a minor ninth above a pad tone; only the bass sounds under C3.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 52;
const THIRD = {maj: 4, min: 3}, FIFTH = 7;
/** Lowest notes of the close voicings: the pad from A3, the kalimba and pizzicato from D4 (under the tune, which stays at or above C#5). */
const PAD_LOW = pitch("A3"), PLUCK_LOW = pitch("D4");
const B_BAR = 20, A2_BAR = 36, CODA_BAR = 48;
/** The last chord rings this many beats past its bar. */
const RING = 4;

/** The chords: [bar, bass root, quality, bars it lasts]. */
const CHORDS = [
  [0, "A2", "maj", 1], [1, "A2", "maj", 1], [2, "G2", "maj", 1], [3, "A2", "maj", 1],
  [4, "A2", "maj", 1], [5, "G2", "maj", 1], [6, "D3", "maj", 1], [7, "A2", "maj", 1], [8, "F#2", "min", 1], [9, "D3", "maj", 1], [10, "E2", "min", 1], [11, "A2", "maj", 1],
  [12, "A2", "maj", 1], [13, "G2", "maj", 1], [14, "D3", "maj", 1], [15, "B2", "min", 1], [16, "D3", "maj", 1], [17, "E2", "min", 1], [18, "G2", "maj", 1], [19, "A2", "maj", 1],
  [20, "B2", "min", 2], [22, "D3", "maj", 2], [24, "F#2", "min", 2], [26, "E2", "min", 1], [27, "G2", "maj", 1],
  [28, "D3", "maj", 2], [30, "A2", "maj", 2], [32, "B2", "min", 2], [34, "E2", "min", 1], [35, "G2", "maj", 1],
  [36, "A2", "maj", 1], [37, "G2", "maj", 1], [38, "D3", "maj", 1], [39, "A2", "maj", 1], [40, "F#2", "min", 1], [41, "D3", "maj", 1], [42, "E2", "min", 1], [43, "A2", "maj", 1],
  [44, "D3", "maj", 2], [46, "E2", "min", 1], [47, "D3", "maj", 1],
  [48, "A2", "maj", 2], [50, "D3", "maj", 1], [51, "A2", "maj", 1],
];
const LAST = CHORDS.length - 1;

/**
 * Pure function. Root, third and fifth of a chord entry (MIDI).
 * @example triad([0, "A2", "maj", 1]) // [45, 49, 52]
 */
const triad = ([, root, quality]) => [pitch(root), pitch(root) + THIRD[quality], pitch(root) + FIFTH];

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted.
 * @example closeVoicing([45, 49, 52], 62) // [64, 69, 73]
 */
const closeVoicing = (tones, low) => tones.map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/** Pure function. Whether a bar is in the middle section. @example inB(24) // true */
const inB = bar => bar >= B_BAR && bar < A2_BAR;

/** Kalimba: eighth notes over the close chord (low, mid, high, mid, low, high, mid, high), not in B and not in the last two bars. */
const KALIMBA_FIGURE = [0, 1, 2, 1, 0, 2, 1, 2], KALIMBA_NOTE = 0.5;
const KALIMBA = CHORDS.flatMap(entry => {
  const [bar, , , bars] = entry, v = closeVoicing(triad(entry), PLUCK_LOW);
  return Array.from({length: bars}, (_, k) => bar + k).filter(b => !inB(b) && b < END_BAR - 2).flatMap(b =>
    KALIMBA_FIGURE.map((idx, e) => ({beat: at(b, e / 2), dur: KALIMBA_NOTE, pitch: v[idx], vel: e % 4 === 0 ? 0.34 : 0.24})));
});

/** Pizzicato (B only): one chord tone a beat, low-mid-high-mid, three quarters of a beat long. */
const PIZZ_FIGURE = [0, 1, 2, 1], PIZZ_NOTE = 0.75;
const PIZZICATO = CHORDS.filter(([bar]) => inB(bar)).flatMap(entry => {
  const [bar, , , bars] = entry, v = closeVoicing(triad(entry), PLUCK_LOW);
  return Array.from({length: bars * BAR}, (_, k) => ({beat: at(bar, k), dur: PIZZ_NOTE, pitch: v[PIZZ_FIGURE[k % BAR]], vel: k % BAR === 0 ? 0.36 : 0.26}));
});

/** Bass: root on beat 1, fifth on beat 3 (in B: the root held for the bar); from bar 2; the last root rings. */
const BASS = CHORDS.filter(([bar]) => bar >= 2).flatMap(entry => {
  const [bar, , , bars] = entry, [r, , fifth] = triad(entry), last = entry === CHORDS[LAST];
  return Array.from({length: bars}, (_, k) => bar + k).flatMap(b => last ? [{beat: at(b), dur: BAR + RING, pitch: r, vel: 0.4}]
    : inB(b) ? [{beat: at(b), dur: BAR - 0.5, pitch: r, vel: 0.38}]
    : [{beat: at(b), dur: 1.75, pitch: r, vel: 0.4}, {beat: at(b, 2), dur: 1.5, pitch: fifth, vel: 0.3}]);
});

/** Pad (B and A' and the coda): the close triad of each chord, held to just before the next. */
const PAD = CHORDS.filter(([bar]) => bar >= B_BAR).flatMap((entry, i, list) => {
  const [bar, , , bars] = entry, dur = i === list.length - 1 ? bars * BAR + RING : bars * BAR - 0.25;
  return closeVoicing(triad(entry), PAD_LOW).map(p => ({beat: at(bar), dur, pitch: p, vel: inB(bar) ? 0.32 : 0.26}));
});

/** The A tune (16 bars, beats from the section start): an arpeggio that leaps to A, the mixolydian G over G, a climb to D6, answered. */
const A_TUNE = [
  ["E5", 0, 1], ["C#5", 1, 0.5], ["E5", 1.5, 0.5], ["A5", 2, 2],
  ["G5", 4, 1.5], ["F#5", 5.5, 0.5], ["D5", 6, 2],
  ["F#5", 8, 1], ["A5", 9, 1], ["D6", 10, 1.5], ["C#6", 11.5, 0.5],
  ["A5", 12, 3],
  ["C#6", 16, 1], ["A5", 17, 0.5], ["C#6", 17.5, 0.5], ["F#5", 18, 2],
  ["A5", 20, 1.5], ["F#5", 21.5, 0.5], ["D5", 22, 2],
  ["G5", 24, 1], ["E5", 25, 1], ["B5", 26, 1.5], ["A5", 27.5, 0.5],
  ["E5", 28, 3],
  ["E5", 32, 1], ["C#5", 33, 0.5], ["E5", 33.5, 0.5], ["C#6", 34, 2],
  ["B5", 36, 1.5], ["A5", 37.5, 0.5], ["G5", 38, 2],
  ["F#5", 40, 1], ["E5", 41, 0.5], ["D5", 41.5, 0.5], ["F#5", 42, 1], ["A5", 43, 1],
  ["B5", 44, 2], ["D6", 46, 1], ["B5", 47, 1],
  ["A5", 48, 1.5], ["F#5", 49.5, 0.5], ["D5", 50, 2],
  ["E5", 52, 1], ["G5", 53, 1], ["B5", 54, 2],
  ["D6", 56, 1.5], ["B5", 57.5, 0.5], ["G5", 58, 1], ["B5", 59, 1],
  ["A5", 60, 3],
];
/** The B tune: longer notes, two-bar phrases, up to E6 over A. */
const B_TUNE = [
  ["F#5", 0, 2], ["B5", 2, 2], ["A5", 4, 1], ["F#5", 5, 1], ["D5", 6, 2],
  ["A5", 8, 3], ["B5", 11, 0.5], ["A5", 11.5, 0.5], ["F#5", 12, 3],
  ["C#6", 16, 2], ["B5", 18, 1], ["A5", 19, 1], ["F#5", 20, 2], ["E5", 22, 1], ["C#5", 23, 1],
  ["E5", 24, 1.5], ["G5", 25.5, 0.5], ["B5", 26, 2], ["D6", 28, 2], ["B5", 30, 2],
  ["A5", 32, 2], ["F#5", 34, 1], ["A5", 35, 1], ["D6", 36, 3],
  ["C#6", 40, 2], ["E6", 42, 2], ["C#6", 44, 1], ["A5", 45, 2],
  ["B5", 48, 3], ["A5", 51, 0.5], ["G5", 51.5, 0.5], ["F#5", 52, 2], ["D5", 54, 2],
  ["E5", 56, 2], ["G5", 58, 2], ["B5", 60, 2], ["A5", 62, 1], ["G5", 63, 1],
];
/** The end of A' (bars 44-47, over D, Em, D) and the coda's head of the tune. */
const A2_END = [["F#5", 0, 1], ["A5", 1, 1], ["D6", 2, 2], ["C#6", 4, 2], ["B5", 6, 2], ["G5", 8, 1], ["B5", 9, 1], ["E5", 10, 2], ["F#5", 12, 2], ["E5", 14, 2]];
const CODA_TUNE = [["E5", 0, 1], ["C#5", 1, 0.5], ["E5", 1.5, 0.5], ["A5", 2, 6], ["E5", 10, 1], ["A5", 12, 8]];

const DULCIMER = [
  ...line(at(4), A_TUNE, 0.48),
  ...line(at(B_BAR), B_TUNE, 0.52),
  ...line(at(A2_BAR), A_TUNE.filter(([, beat]) => beat < 32), 0.5),
  ...line(at(44), A2_END, 0.48),
  ...line(at(CODA_BAR), CODA_TUNE, 0.42),
];

export const SONG = validateSong({
  id: "forest/canopy", title: "Under the Canopy", theme: "forest", pool: "day", moods: ["day"], room: "open",
  bpm: 88, beatsPerBar: BAR, key: {tonic: "A", mode: "mixolydian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 16}, {name: "B", beat: at(B_BAR), bars: 16}, {name: "A'", beat: at(A2_BAR), bars: 12},
    {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    {name: "Dulcimer", instrument: "dulcimer", pan: 0.15, level: 0, reverb: 0.4, notes: humanize(DULCIMER, {seed: 81, timing: 0.03, vel: 0.1, length: 0.04, rubato: 0.03})},
    // the echo a dotted eighth later lands between the kalimba's own eighths: flickering, dappled light
    {name: "Kalimba", instrument: "kalimba", pan: -0.3, level: -5, reverb: 0.35, delay: {send: 0.3, beats: 0.75, feedback: 0.35},
      notes: humanize(KALIMBA, {seed: 82, timing: 0.02, vel: 0.15, length: 0, rubato: 0.02})},
    {name: "Pizzicato", instrument: "pizzicato", pan: -0.2, level: -5, reverb: 0.4, notes: humanize(PIZZICATO, {seed: 83, timing: 0.02, vel: 0.12, length: 0, rubato: 0})},
    {name: "Bass", instrument: "acoustic-bass", pan: 0, level: -4, reverb: 0.2, notes: humanize(BASS, {seed: 84, timing: 0.02, vel: 0.08, length: 0, rubato: 0})},
    {name: "Strings", instrument: "strings", pan: 0.1, level: -9, reverb: 0.5, notes: humanize(PAD, {seed: 85, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
  ],
});
