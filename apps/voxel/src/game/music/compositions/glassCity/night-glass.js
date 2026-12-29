/**
 * "Night Glass": an original night piece for the glass city, about 2:45. A major, 68 BPM, 4/4, a hall. Character: clear and cool city lights at
 * night, calm, a little modern. A crystal (a bright, glassy bell) carries the tune with a dotted-eighth ping-pong echo (lights reflected from glass to
 * glass); an electric piano keeps a soft syncopated pulse of chords (on the beat, the and-of-two, beat four); synth strings hold the triads under a
 * filter that opens as the city lights come on and closes at the end; a fretless bass holds the roots. Major for the clearness; the colour comes from
 * the added ninths and sixths in the tune (B over A, F# over A), always a whole step from the chord, never a semitone. The E major chord gives
 * authentic cadences; the middle section turns to the minor chords (C#m, F#m) for the cool.
 *
 * The motif: C# E then a leap to A held, a step up to B and back, falling to F# and E (a rising arpeggio with a ninth on top). It returns higher
 * (A2, to C#6 and D6), slows into long notes in the middle (B), returns (A') ending on E6, and is stretched in the coda.
 *
 * Form (bars of 4 beats): intro 0-3 (A D), A 4-11 (A C#m D E), A2 12-19 (A C#m Bm E), B 20-27 (D E C#m F#m), break 28-29 (Bm E, no tune),
 * A' 30-37, coda 38-43 (D E A, the last chord rings).
 * Clash rules kept by hand: string voicings are triads from D3 to D4; held melody notes are chord tones or a whole step from every string tone (checked
 * per chord); the electric piano plays only chord tones, under the tune; only the bass sounds under C3.
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, roll} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 44;
/** Held notes stop this many beats before the next chord, so a tail never rings into the next harmony. */
const TAIL_GAP = 0.25;
/** The last chord rings this many beats past its bars; the bass root rings BASS_RING beats more, so the tonic is the last sound. */
const RING = 6;
const BASS_RING = 1.5;

/** Pure function. [first bar, bars, name] rows from [name, bars] pairs laid end to end from `start`. @example lay(4, [["A", 2], ["D", 2]]) // [[4, 2, "A"], [6, 2, "D"]] */
const lay = (start, list) => list.reduce((out, [name, bars]) => [...out, [out.length ? out[out.length - 1][0] + out[out.length - 1][1] : start, bars, name]], []);
const A_CHORDS = [["A", 2], ["C#m", 2], ["D", 2], ["E", 2]];
/** The chords as [first bar, bars, name]. */
const CHORDS = [
  ...lay(0, [["A", 2], ["D", 2]]), ...lay(4, A_CHORDS), ...lay(12, [["A", 2], ["C#m", 2], ["Bm", 2], ["E", 2]]),
  ...lay(20, [["D", 2], ["E", 2], ["C#m", 2], ["F#m", 2], ["Bm", 1], ["E", 1]]), ...lay(30, A_CHORDS), ...lay(38, [["D", 2], ["E", 2], ["A", 2]]),
];
/** Bass root of each chord (the only voice under C3). */
const ROOT = {A: "A2", "C#m": "C#2", D: "D2", E: "E2", "F#m": "F#2", Bm: "B1"};
/** Synth-strings triad of each chord, from D3 to D4. */
const TRIAD = {A: ["E3", "A3", "C#4"], "C#m": ["E3", "G#3", "C#4"], D: ["F#3", "A3", "D4"], E: ["E3", "G#3", "B3"], "F#m": ["F#3", "A3", "C#4"], Bm: ["D3", "F#3", "B3"]};
/** Electric-piano chord of each chord (G#3 to F#4, under the tune). */
const STAB = {A: ["A3", "C#4", "E4"], "C#m": ["G#3", "C#4", "E4"], D: ["A3", "D4", "F#4"], E: ["G#3", "B3", "E4"], "F#m": ["A3", "C#4", "F#4"], Bm: ["B3", "D4", "F#4"]};
/** The city pulse: [beat in the bar, length, velocity] of the electric piano's chords: on the beat, the and-of-two, beat four. */
const PULSE = [[0, 1.25, 0.32], [1.5, 1, 0.26], [3, 0.75, 0.22]];

/** Pure function. Notes of a line [name, beat offset, length, vel?] placed at a bar. @example phrase(4, [["C#5", 0, 1]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. One held note per name of `voicing[chord]` for every chord, the chord's length minus TAIL_GAP; the last chord rings `ring` beats on. @example held({A: ["E3"]}, 0.3, 6).length > 0 // true */
const held = (voicing, vel, ring) => CHORDS.flatMap(([bar, bars, name], i) => voicing[name].map(n =>
  ({beat: at(bar), dur: i === CHORDS.length - 1 ? bars * BAR + ring : bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

/** Pure function. The electric piano: PULSE in every bar; the last chord one slow roll that rings. @example pulse().length > 300 // true */
const pulse = () => CHORDS.flatMap(([bar, bars, name], i) => {
  const chord = STAB[name].map(pitch);
  if (i === CHORDS.length - 1) return roll(at(bar), chord, bars * BAR + RING, 0.2, 0.3);
  return Array.from({length: bars}, (_, k) => PULSE.flatMap(([beat, dur, vel]) => chord.map(p => ({beat: at(bar + k, beat), dur, pitch: p, vel})))).flat();
});

/** The A tune (crystal), two four-bar phrases; `end` replaces the last two bars (over E). */
const aTune = (bar, end) => [
  ...phrase(bar, [["C#5", 0, 1], ["E5", 1, 0.5], ["A5", 1.5, 1.5], ["B5", 3, 1], ["A5", 4, 0.5], ["F#5", 4.5, 1.5], ["E5", 6, 2],
    ["G#5", 8, 1.5], ["F#5", 9.5, 0.5], ["E5", 10, 1], ["C#5", 11, 1], ["B4", 12, 2]], 0.5),
  ...phrase(bar + 4, [["D5", 0, 1], ["F#5", 1, 0.5], ["A5", 1.5, 1.5], ["B5", 3, 1], ["A5", 4, 1.5], ["F#5", 5.5, 0.5], ["E5", 6, 2], ...end], 0.5),
];
const A_END = [["G#5", 8, 1], ["F#5", 9, 1], ["E5", 10, 1.5], ["D5", 11.5, 0.5], ["B4", 12, 2]];
const A3_END = [["G#5", 8, 1], ["B5", 9, 1], ["E6", 10, 2], ["D6", 12, 1], ["B5", 13, 1]];

const crystal = [
  ...aTune(4, A_END),
  // A2: higher, to C#6 and D6
  ...phrase(12, [["E5", 0, 1], ["A5", 1, 0.5], ["C#6", 1.5, 1.5], ["B5", 3, 1], ["A5", 4, 1], ["E5", 5, 1], ["F#5", 6, 2],
    ["G#5", 8, 1], ["B5", 9, 1], ["C#6", 10, 2], ["B5", 12, 1.5], ["G#5", 13.5, 0.5], ["E5", 14, 1]], 0.52),
  ...phrase(16, [["F#5", 0, 1], ["B5", 1, 0.5], ["D6", 1.5, 1.5], ["B5", 3, 1], ["A5", 4, 1.5], ["F#5", 5.5, 0.5], ["E5", 6, 2],
    ["G#5", 8, 1.5], ["B5", 9.5, 0.5], ["E5", 10, 2], ["B4", 12, 2]], 0.5),
  // B: long notes, lower, over the minor chords
  ...phrase(20, [["F#5", 0, 3], ["E5", 3, 1], ["D5", 4, 2], ["A4", 6, 2], ["B4", 8, 2], ["E5", 10, 2], ["F#5", 12, 3]], 0.44),
  ...phrase(24, [["E5", 0, 3], ["F#5", 3, 1], ["G#5", 4, 2], ["E5", 6, 2], ["C#5", 8, 2], ["A4", 10, 2], ["B4", 12, 2]], 0.44),
  ...aTune(30, A3_END),
  // coda: slow, down to A
  ...phrase(38, [["F#5", 0, 2], ["A5", 2, 2], ["B5", 4, 4], ["G#5", 8, 3], ["F#5", 11, 1], ["E5", 12, 3], ["B4", 15, 1], ["A4", 16, 12]], 0.42),
];

export const SONG = validateSong({
  id: "glassCity/night-glass", title: "Night Glass", theme: "glassCity", pool: "night", moods: [], room: "hall",
  bpm: 68, beatsPerBar: BAR, key: {tonic: "A", mode: "major"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A2", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "break", beat: at(28), bars: 2}, {name: "A'", beat: at(30), bars: 8}, {name: "coda", beat: at(38), bars: END_BAR - 38}],
  tracks: [
    // a dotted-eighth echo, darker each time and alternating sides: each note is caught again by the glass towers left and right
    {name: "Crystal", instrument: "crystal", pan: 0.1, level: 0, reverb: 0.4, delay: {send: 0.32, beats: 0.75, feedback: 0.4},
      notes: humanize(crystal, {seed: 5801, timing: 0.02, vel: 0.08, length: 0.03, rubato: 0.03})},
    {name: "Electric piano", instrument: "electric-piano", pan: -0.2, level: -6, reverb: 0.3, notes: humanize(pulse(), {seed: 5802, timing: 0.015, vel: 0.08, length: 0.03, rubato: 0.02})},
    // the city lights come on: the strings open from 700 Hz to a clear 3.5 kHz by A2, stay bright, and dim over the coda
    {name: "Synth strings", instrument: "synth-strings", pan: 0.15, level: -9, reverb: 0.45, filter: [[at(0), 700], [at(12), 3500], [at(38), 3000], [at(END_BAR), 600]],
      notes: humanize(held(TRIAD, 0.3, RING), {seed: 5803, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Fretless bass", instrument: "fretless-bass", pan: 0, level: -5, reverb: 0.2,
      notes: humanize(held(Object.fromEntries(Object.entries(ROOT).map(([k, v]) => [k, [v]])), 0.4, RING + BASS_RING), {seed: 5804, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
