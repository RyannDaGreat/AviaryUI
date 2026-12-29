/**
 * "Moon Country": an original night piece for the wild places, about 2:40. D mixolydian, 66 BPM, 3/4, open air. Character: open country under the
 * moon, unhurried, a little lonely, warm. A nylon guitar picks a steady six-eighths arpeggio (walking pace), a pan flute carries the tune with a
 * dotted-quarter echo (the land is wide and gives the sound back late), a viola takes the middle section lower and more legato, a warm pad holds the
 * triads with a slow tape sway, and a fretless bass holds the roots. Mixolydian because its flat seventh (C natural, the C major chord) keeps the tune
 * open and folk-like, with no leading tone pulling at it; the cadences are Am to D (the minor fifth chord to the tonic) and G to D (plagal).
 *
 * The motif: up a fourth (A D), a step (E), then it rests on the third (F#). It returns a fourth higher (phrase 2), climbs to C6 over the C chord
 * (phrase 3), is sung low and turned downwards by the viola (B), and is stretched in the coda.
 *
 * Form (bars of 3 beats): intro 0-3 (guitar), A 4-19 (D C G D | Bm C Am D), B 20-35 (G Em C D | G Bm C Am: viola, then the flute answers high),
 * A' 36-51 (the flute again, the viola under it), coda 52-59 (G Am D, the last chord rings).
 * Clash rules kept by hand: pad voicings are triads from C3 up; held melody notes are chord tones or a whole step from every pad tone; the guitar
 * plays only chord tones; only the bass sounds under C3.
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, roll} from "../author.js";

const BAR = 3;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 60;
/** Held notes stop this many beats before the next chord, so a tail never rings into the next harmony. */
const TAIL_GAP = 0.25;
/** The last chord rings this many beats past its bars; the bass root rings BASS_RING beats more, so the tonic is the last sound. */
const RING = 6;
const BASS_RING = 1.5;

/** The chords as [first bar, bars, name]. */
const A_CHORDS = [["D", 2], ["C", 2], ["G", 2], ["D", 2], ["Bm", 2], ["C", 2], ["Am", 2], ["D", 2]];
const B_CHORDS = [["G", 2], ["Em", 2], ["C", 2], ["D", 2], ["G", 2], ["Bm", 2], ["C", 2], ["Am", 2]];
/** Pure function. [first bar, bars, name] rows from [name, bars] pairs laid end to end from `start`. @example lay(4, [["D", 2], ["C", 2]]) // [[4, 2, "D"], [6, 2, "C"]] */
const lay = (start, list) => list.reduce((out, [name, bars]) => [...out, [out.length ? out[out.length - 1][0] + out[out.length - 1][1] : start, bars, name]], []);
const CHORDS = [...lay(0, [["D", 2], ["C", 2]]), ...lay(4, A_CHORDS), ...lay(20, B_CHORDS), ...lay(36, A_CHORDS), ...lay(52, [["G", 2], ["Am", 2], ["D", 4]])];

/** Fretless-bass root of each chord (the only voice under C3). */
const ROOT = {D: "D2", C: "C2", G: "G2", Em: "E2", Bm: "B1", Am: "A1"};
/** Warm-pad triad of each chord, from C3 to G4, voices moving by step. */
const TRIAD = {D: ["D3", "A3", "F#4"], C: ["C3", "G3", "E4"], G: ["D3", "G3", "B3"], Em: ["E3", "B3", "G4"], Bm: ["D3", "F#3", "B3"], Am: ["E3", "A3", "C4"]};
/** The guitar's four chord tones per chord, low to high (C3 to G4). */
const SHAPE = {D: ["D3", "A3", "D4", "F#4"], C: ["C3", "G3", "C4", "E4"], G: ["G3", "B3", "D4", "G4"], Em: ["E3", "B3", "E4", "G4"],
  Bm: ["D3", "F#3", "B3", "D4"], Am: ["E3", "A3", "C4", "E4"]};
/** The picking pattern: indexes into SHAPE for the six eighth notes of a 3/4 bar (bass, then up and back). */
const PICK = [0, 1, 2, 3, 2, 1];
/** A picked note rings this long (beats): a little over its eighth, as a nylon string does. */
const PICK_RING = 0.9;

/** Pure function. Notes of a line [name, beat offset, length, vel?] placed at a bar. @example phrase(4, [["A4", 0, 1]], 0.5)[0].beat // 12 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. One held note per name of `voicing[chord]` for every chord, the chord's length minus TAIL_GAP; the last chord rings `ring` beats on. @example held({D: ["D3"]}, 0.3, 6).length > 0 // true */
const held = (voicing, vel, ring) => CHORDS.flatMap(([bar, bars, name], i) => voicing[name].map(n =>
  ({beat: at(bar), dur: i === CHORDS.length - 1 ? bars * BAR + ring : bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

/** Pure function. The guitar: PICK on every bar, the downbeat a little louder; the last chord is one slow roll that rings. @example picking().length > 300 // true */
const picking = () => CHORDS.flatMap(([bar, bars, name], i) => {
  const shape = SHAPE[name].map(pitch);
  if (i === CHORDS.length - 1) return roll(at(bar), shape, bars * BAR + RING, 0.3, 0.34);
  return Array.from({length: bars}, (_, k) => PICK.map((s, e) => ({beat: at(bar + k, e / 2), dur: PICK_RING, pitch: shape[s], vel: e === 0 ? 0.36 : 0.27}))).flat();
});

/** The A tune (pan flute), four phrases of four bars, each ending with a breath. `last` swaps the final phrase (A' ends higher). */
const aTune = (bar, last) => [
  ...phrase(bar, [["A4", 0, 1], ["D5", 1, 1], ["E5", 2, 1], ["F#5", 3, 2], ["E5", 5, 1], ["G5", 6, 1.5], ["E5", 7.5, 0.5], ["C5", 8, 1], ["D5", 9, 1], ["E5", 10, 1]], 0.48),
  ...phrase(bar + 4, [["D5", 0, 1], ["G5", 1, 1], ["A5", 2, 1], ["B5", 3, 2], ["A5", 5, 1], ["F#5", 6, 2], ["E5", 8, 1], ["D5", 9, 2]], 0.5),
  ...phrase(bar + 8, [["F#5", 0, 1], ["B5", 1, 1], ["A5", 2, 1], ["F#5", 3, 2], ["D5", 5, 1], ["E5", 6, 1.5], ["G5", 7.5, 0.5], ["C6", 8, 1], ["B5", 9, 0.5], ["G5", 9.5, 1.5]], 0.52),
  ...phrase(bar + 12, last, 0.48),
];
const A_END = [["A5", 0, 1], ["G5", 1, 1], ["E5", 2, 1], ["C5", 3, 2], ["D5", 5, 0.5], ["E5", 5.5, 0.5], ["D5", 6, 4]];
const A2_END = [["C6", 0, 1], ["A5", 1, 1], ["E5", 2, 1], ["G5", 3, 2], ["E5", 5, 0.5], ["G5", 5.5, 0.5], ["F#5", 6, 2], ["A5", 8, 1], ["D6", 9, 2]];

const panFlute = [
  ...aTune(4, A_END),
  // B, second half: the flute answers the viola, high
  ...phrase(28, [["D6", 0, 2], ["B5", 2, 1], ["A5", 3, 1], ["G5", 4, 2], ["F#5", 6, 2], ["D5", 8, 1], ["B4", 9, 2]], 0.46),
  ...phrase(32, [["E5", 0, 1], ["G5", 1, 1], ["C6", 2, 1], ["A5", 3, 1.5], ["G5", 4.5, 0.5], ["E5", 5, 1], ["C5", 6, 1], ["D5", 7, 1], ["E5", 8, 1], ["A4", 9, 2]], 0.46),
  ...aTune(36, A2_END),
  // coda: the motif at half speed, then home
  ...phrase(52, [["B4", 0, 2], ["D5", 2, 1], ["G5", 3, 3], ["E5", 6, 2], ["C5", 8, 1], ["A4", 9, 2], ["D5", 12, 13]], 0.42),
];

/** Viola: the tune of B (the motif low and turned downwards), then long chord tones under the flute, and under A'. */
const viola = [
  ...phrase(20, [["B4", 0, 2], ["A4", 2, 1], ["G4", 3, 1.5], ["A4", 4.5, 0.5], ["B4", 5, 1], ["G4", 6, 1], ["E4", 7, 1], ["F#4", 8, 1], ["G4", 9, 2]], 0.5),
  ...phrase(24, [["C5", 0, 1.5], ["B4", 1.5, 0.5], ["A4", 2, 1], ["G4", 3, 2], ["E4", 5, 1], ["F#4", 6, 1], ["A4", 7, 1], ["D5", 8, 1], ["C5", 9, 1], ["A4", 10, 1]], 0.5),
  ...phrase(28, [["D4", 0, 5.5], ["D4", 6, 5], ["E4", 12, 5.5], ["C4", 18, 5]], 0.36),
  // under A': the third of each chord, held, quiet
  ...[["F#4", 0], ["E4", 2], ["B3", 4], ["F#4", 6], ["D4", 8], ["E4", 10], ["C4", 12], ["F#4", 14]].map(([name, bar]) => ({beat: at(36 + bar), dur: 2 * BAR - 0.5, pitch: pitch(name), vel: 0.3})),
];

export const SONG = validateSong({
  id: "wild/moon-country", title: "Moon Country", theme: "wild", pool: "day", moods: ["night"], room: "open",
  bpm: 66, beatsPerBar: BAR, key: {tonic: "D", mode: "mixolydian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 16}, {name: "B", beat: at(20), bars: 16}, {name: "A'", beat: at(36), bars: 16},
    {name: "coda", beat: at(52), bars: END_BAR - 52}],
  tracks: [
    // a dotted-quarter echo, darker each time and alternating sides: open country gives the call back late and from the other side
    {name: "Pan flute", instrument: "pan-flute", pan: 0.15, level: 0, reverb: 0.4, delay: {send: 0.22, beats: 1.5, feedback: 0.35},
      notes: humanize(panFlute, {seed: 5401, timing: 0.03, vel: 0.1, length: 0.04, rubato: 0.05})},
    {name: "Viola", instrument: "viola", pan: -0.25, level: -2, reverb: 0.4, notes: humanize(viola, {seed: 5402, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.04})},
    {name: "Nylon guitar", instrument: "nylon-guitar", pan: -0.1, level: -4, reverb: 0.3, notes: humanize(picking(), {seed: 5403, timing: 0.02, vel: 0.1, length: 0.05, rubato: 0.03})},
    // a slow tape sway (wobble) makes the held chords breathe like warm air moving over grass at night
    {name: "Warm pad", instrument: "warm-pad", pan: 0.1, level: -9, reverb: 0.45, wobble: 0.2, filter: [[at(0), 700], [at(20), 1800], [at(52), 1500], [at(END_BAR), 600]],
      notes: humanize(held(TRIAD, 0.3, RING), {seed: 5404, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Fretless bass", instrument: "fretless-bass", pan: 0, level: -5, reverb: 0.2,
      notes: humanize(held(Object.fromEntries(Object.entries(ROOT).map(([k, v]) => [k, [v]])), 0.4, RING + BASS_RING), {seed: 5405, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
