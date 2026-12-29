/**
 * "Open Window": an original day piece for the title screen (about 2 minutes 25). G major, 80 BPM, 4/4. A flute sings the tune with a short dotted-eighth
 * echo; a soft electric piano rolls the chords with a light tape wobble (an old recording of a sunny room, a little nostalgic, like a menu you have known
 * for years); a fretless bass holds the roots; a sweep pad sits under it all, its filter opening for the middle; in the middle a marimba picks the chords
 * in eighths while the flute rests, then the flute comes back higher. D major (V) to G closes the first half and the return; the coda ends plagal (C to G).
 * The tune: a falling B-A-G-D answered by a rise F#-G-A, moved through the chords and climbing to E6 in the middle. Original: written here.
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11, A2 12-19 (the tune varied), B 20-35 (marimba, then the flute higher), A3 36-43 (the tune), coda 44-47.
 *
 * Clash rules kept by hand: electric piano (from B3) and pad (from G3) are close triads; the marimba (from G3) is short; the flute stays at or above D5
 * and never holds G5 over a chord with F# (a minor ninth above the pad); only the bass sounds under C3.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, roll} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 48;
const THIRD = {maj: 4, min: 3, sus4: 5}, FIFTH = 7;
/** Lowest notes of the close voicings: pad from G3, electric piano from B3, marimba from G3 (under the keys, so the two never cross; all under the flute, which stays at or above D5). */
const PAD_LOW = pitch("G3"), KEYS_LOW = pitch("B3"), MARIMBA_LOW = pitch("G3");
const B_BAR = 20, A3_BAR = 36, CODA_BAR = 44;
/** The last chord rings this many beats past its bars. */
const RING = 6;

/** The chords: [bar, bass root, quality, bars it lasts]. */
const CHORDS = [
  [0, "G2", "maj", 2], [2, "C3", "maj", 2],
  [4, "G2", "maj", 1], [5, "B2", "min", 1], [6, "C3", "maj", 1], [7, "G2", "maj", 1], [8, "E2", "min", 1], [9, "A2", "min", 1], [10, "D3", "sus4", 1], [11, "D3", "maj", 1],
  [12, "G2", "maj", 1], [13, "B2", "min", 1], [14, "C3", "maj", 1], [15, "A2", "min", 1], [16, "E2", "min", 1], [17, "C3", "maj", 1], [18, "D3", "sus4", 1], [19, "D3", "maj", 1],
  [20, "C3", "maj", 2], [22, "G2", "maj", 2], [24, "A2", "min", 2], [26, "D3", "maj", 2],
  [28, "E2", "min", 2], [30, "C3", "maj", 2], [32, "A2", "min", 1], [33, "B2", "min", 1], [34, "C3", "maj", 1], [35, "D3", "maj", 1],
  [36, "G2", "maj", 1], [37, "B2", "min", 1], [38, "C3", "maj", 1], [39, "G2", "maj", 1], [40, "E2", "min", 1], [41, "A2", "min", 1], [42, "D3", "sus4", 1], [43, "D3", "maj", 1],
  [44, "C3", "maj", 2], [46, "G2", "maj", 2],
];
const LAST = CHORDS.length - 1;

/**
 * Pure function. Root, third and fifth of a chord entry (MIDI).
 * @example triad([0, "G2", "maj", 2]) // [43, 47, 50]
 */
const triad = ([, root, quality]) => [pitch(root), pitch(root) + THIRD[quality], pitch(root) + FIFTH];

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted.
 * @example closeVoicing([43, 47, 50], 59) // [59, 62, 67]
 */
const closeVoicing = (tones, low) => tones.map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/** Pure function. The bars a chord entry covers. @example barsOf([20, "C3", "maj", 2]) // [20, 21] */
const barsOf = ([bar, , , bars]) => Array.from({length: bars}, (_, k) => bar + k);
/** Pure function. Whether a bar is in the middle section. @example inB(24) // true */
const inB = bar => bar >= B_BAR && bar < A3_BAR;

/** Electric piano: in A sections a rolled triad on beats 1 and 3; in B one roll a bar held; the last chord rolled and held. */
const KEYS = CHORDS.flatMap((c, i) => {
  const v = closeVoicing(triad(c), KEYS_LOW);
  if (i === LAST) return roll(at(c[0]), v, c[3] * BAR + RING, 0.15, 0.3);
  return barsOf(c).flatMap(b => inB(b) ? roll(at(b), v, BAR - 0.25, 0.15, 0.3) : [...roll(at(b), v, 1.75, 0.1, 0.3), ...roll(at(b, 2), v, 1.75, 0.1, 0.22)]);
});

/** Marimba (all of B: alone with the keys for four bars, then under the flute): eighth notes over the close triad (low, mid, high, mid), half a beat each. */
const MARIMBA_FIGURE = [0, 1, 2, 1, 0, 1, 2, 1];
const MARIMBA = CHORDS.filter(([bar]) => inB(bar)).flatMap(c => {
  const v = closeVoicing(triad(c), MARIMBA_LOW);
  return barsOf(c).flatMap(b => MARIMBA_FIGURE.map((idx, e) => ({beat: at(b, e / 2), dur: 0.5, pitch: v[idx], vel: e % 4 === 0 ? 0.32 : 0.22})));
});

/** Bass: the root held for each bar (from bar 2); the last root rings one beat past everything. */
const BASS = CHORDS.filter(([bar]) => bar >= 2).flatMap((c, i, list) => {
  const last = i === list.length - 1, [r] = triad(c);
  return last ? [{beat: at(c[0]), dur: c[3] * BAR + RING + 1, pitch: r, vel: 0.36}] : barsOf(c).map(b => ({beat: at(b), dur: BAR - 0.5, pitch: r, vel: 0.36}));
});

/** Pad: close triads from bar 0, held to just before the next chord. */
const PAD = CHORDS.flatMap((c, i) => closeVoicing(triad(c), PAD_LOW).map(p => ({beat: at(c[0]), dur: i === LAST ? c[3] * BAR + RING : c[3] * BAR - 0.25, pitch: p, vel: inB(c[0]) ? 0.3 : 0.26})));

/** The A tune (8 bars) and its variation (A2), the B tune (bars 24-35), the coda. [name, beats after the line's start, length]. */
const A_HEAD = [
  ["B5", 0, 1.5], ["A5", 1.5, 0.5], ["G5", 2, 1], ["D5", 3, 1],
  ["F#5", 4, 1.5], ["G5", 5.5, 0.5], ["A5", 6, 1], ["F#5", 7, 1],
  ["E5", 8, 1.5], ["D5", 9.5, 0.5], ["E5", 10, 1], ["G5", 11, 1],
  ["D5", 12, 3],
];
const A_TUNE = [...A_HEAD,
  ["G5", 16, 1.5], ["F#5", 17.5, 0.5], ["E5", 18, 1], ["B5", 19, 1],
  ["C6", 20, 1.5], ["B5", 21.5, 0.5], ["A5", 22, 1], ["E5", 23, 1],
  ["D6", 24, 2], ["A5", 26, 1], ["G5", 27, 1],
  ["F#5", 28, 3],
];
const A2_TUNE = [...A_HEAD,
  ["B5", 16, 2], ["G5", 18, 1], ["E5", 19, 1],
  ["G5", 20, 1.5], ["A5", 21.5, 0.5], ["G5", 22, 1], ["E5", 23, 1],
  ["D5", 24, 1], ["G5", 25, 1], ["A5", 26, 2],
  ["F#5", 28, 1], ["E5", 29, 1], ["D5", 30, 1],
];
const B_TUNE = [
  ["E5", 0, 2], ["A5", 2, 2], ["C6", 4, 1.5], ["B5", 5.5, 0.5], ["A5", 6, 1],
  ["F#5", 8, 2], ["A5", 10, 1], ["D6", 11, 2], ["A5", 13, 1],
  ["G5", 16, 1], ["B5", 17, 1], ["E6", 18, 2], ["D6", 20, 1], ["B5", 21, 1], ["G5", 22, 1],
  ["E6", 24, 2], ["D6", 26, 1], ["C6", 27, 1], ["G5", 28, 2], ["E5", 30, 1],
  ["C6", 32, 1.5], ["B5", 33.5, 0.5], ["A5", 34, 2], ["B5", 36, 1], ["D6", 37, 1], ["F#5", 38, 1.5],
  ["G5", 40, 1.5], ["E5", 41.5, 0.5], ["G5", 42, 1], ["A5", 43, 1], ["F#5", 44, 1], ["D5", 45, 1.5],
];
const CODA_TUNE = [["E5", 0, 2], ["G5", 2, 1], ["A5", 3, 1], ["G5", 4, 2], ["E5", 6, 1.5], ["D5", 8, 2], ["G5", 10, 8]];

const FLUTE = [
  ...line(at(4), A_TUNE, 0.46), ...line(at(12), A2_TUNE, 0.48),
  ...line(at(24), B_TUNE, 0.52),
  ...line(at(A3_BAR), A_TUNE, 0.48), ...line(at(CODA_BAR), CODA_TUNE, 0.4),
];

export const SONG = validateSong({
  id: "title/open-window", title: "Open Window", theme: "title", pool: "day", moods: [], room: "chamber",
  bpm: 80, beatsPerBar: BAR, key: {tonic: "G", mode: "major"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A2", beat: at(12), bars: 8}, {name: "B", beat: at(B_BAR), bars: 16},
    {name: "A3", beat: at(A3_BAR), bars: 8}, {name: "coda", beat: at(CODA_BAR), bars: END_BAR - CODA_BAR}],
  tracks: [
    // a short dotted-eighth echo: the flute sounds out of an open window into the garden
    {name: "Flute", instrument: "flute", pan: 0.1, level: 0, reverb: 0.4, delay: {send: 0.25, beats: 0.75, feedback: 0.3},
      notes: humanize(FLUTE, {seed: 91, timing: 0.03, vel: 0.1, length: 0.04, rubato: 0.04})},
    // tape wobble: a sunny room on an old recording
    {name: "Electric piano", instrument: "electric-piano", pan: -0.2, level: -5, reverb: 0.35, wobble: 0.3, notes: humanize(KEYS, {seed: 92, timing: 0.02, vel: 0.1, length: 0, rubato: 0.03})},
    {name: "Marimba", instrument: "marimba", pan: 0.3, level: -6, reverb: 0.35, notes: humanize(MARIMBA, {seed: 93, timing: 0.02, vel: 0.12, length: 0, rubato: 0})},
    {name: "Bass", instrument: "fretless-bass", pan: 0, level: -7, reverb: 0.2, notes: humanize(BASS, {seed: 94, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
    // the pad's filter opens for the middle section and closes for the return
    {name: "Sweep pad", instrument: "sweep-pad", pan: 0, level: -12, reverb: 0.5, filter: [[0, 700], [at(B_BAR), 3000], [at(A3_BAR), 1200], [at(END_BAR), 800]],
      notes: humanize(PAD, {seed: 95, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
  ],
});
