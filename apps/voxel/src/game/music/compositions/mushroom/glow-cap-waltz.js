/**
 * "Glowcap Waltz": an original night piece for the mushroom grove, about 2:30. B flat major, 76 BPM, 3/4, a soft hall. Character: whimsical and soft,
 * a glowing grove at night. A music box carries a skipping tune (slightly unsteady, like a wind-up box); a kalimba picks a lilting six-eighths figure
 * whose dotted-eighth echo scatters little glints; in the middle section the kalimba stops and a marimba sings the tune lower and rounder while the
 * music box only sprinkles high notes; a breathy voice pad holds the triads, its filter slowly opening and closing like the glow of the caps; an
 * acoustic bass plucks root and fifth. Major and in 3/4 for the whimsy (a small waltz); the F major chord (V) gives authentic cadences, Eb to Bb a
 * plagal one.
 *
 * The motif: a skip up (F Bb), a leap to D, then down by step (C Bb) and a turn (G F). It is answered a step lower over Eb, rises to F6 (phrase 3),
 * is sung lower by the marimba with its shape turned over (B), and stretched at the end.
 *
 * Form (bars of 3 beats): intro 0-3 (kalimba), A 4-19 (Bb Gm Eb F | Bb Dm Cm F), B 20-35 (Eb Bb Cm Gm | Eb F Gm F: marimba), A' 36-51 (the tune
 * again, ending higher), coda 52-59 (Eb F Bb, the last chord rings).
 * Clash rules kept by hand: pad voicings are triads from C3 up; held melody notes are chord tones or a whole step from every pad tone (checked per
 * chord); the kalimba plays only chord tones; sprinkles are under a beat; only the bass sounds under C3.
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, roll, rng} from "../author.js";

const BAR = 3;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 60;
/** Held notes stop this many beats before the next chord, so a tail never rings into the next harmony. */
const TAIL_GAP = 0.25;
/** The last chord rings this many beats past its bars; the bass root rings BASS_RING beats more, so the tonic is the last sound. */
const RING = 6;
const BASS_RING = 1.5;

const A_CHORDS = [["Bb", 2], ["Gm", 2], ["Eb", 2], ["F", 2], ["Bb", 2], ["Dm", 2], ["Cm", 2], ["F", 2]];
const B_CHORDS = [["Eb", 2], ["Bb", 2], ["Cm", 2], ["Gm", 2], ["Eb", 2], ["F", 2], ["Gm", 2], ["F", 2]];
/** Pure function. [first bar, bars, name] rows from [name, bars] pairs laid end to end from `start`. @example lay(4, [["Bb", 2], ["Gm", 2]]) // [[4, 2, "Bb"], [6, 2, "Gm"]] */
const lay = (start, list) => list.reduce((out, [name, bars]) => [...out, [out.length ? out[out.length - 1][0] + out[out.length - 1][1] : start, bars, name]], []);
/** The chords as [first bar, bars, name]. */
const CHORDS = [...lay(0, [["Bb", 2], ["Eb", 2]]), ...lay(4, A_CHORDS), ...lay(20, B_CHORDS), ...lay(36, A_CHORDS), ...lay(52, [["Eb", 2], ["F", 2], ["Bb", 4]])];

/** Bass root of each chord (the only voice under C3); the fifth above it is plucked on the second bar of a chord. */
const ROOT = {Bb: "Bb1", Gm: "G1", Eb: "Eb2", F: "F2", Cm: "C2", Dm: "D2"};
const FIFTH = 7;
/** Breath-pad triad of each chord, from C3 to Bb3. */
const TRIAD = {Bb: ["D3", "F3", "Bb3"], Gm: ["D3", "G3", "Bb3"], Eb: ["Eb3", "G3", "Bb3"], F: ["C3", "F3", "A3"], Cm: ["C3", "Eb3", "G3"], Dm: ["D3", "F3", "A3"]};
/** The kalimba's four chord tones per chord, low to high (Eb3 to G4). */
const SHAPE = {Bb: ["F3", "Bb3", "D4", "F4"], Gm: ["G3", "Bb3", "D4", "G4"], Eb: ["Eb3", "G3", "Bb3", "Eb4"], F: ["F3", "A3", "C4", "F4"],
  Cm: ["G3", "C4", "Eb4", "G4"], Dm: ["F3", "A3", "D4", "F4"]};
/** The kalimba figure: indexes into SHAPE for the six eighths of a 3/4 bar (low, a skip up, the top, back down: a lilt). */
const LILT = [0, 2, 3, 1, 3, 2];
/** Sprinkles (music box, middle section): chord tones from D6 up (above the marimba's highest C6), under a beat; chance of a bar without one. */
const SPRINKLE_LOWEST = pitch("D6");
const SPRINKLE_LENGTHS = [0.25, 0.5, 0.75];
const SPRINKLE_GAP = 0.3;

/** Pure function. Notes of a line [name, beat offset, length, vel?] placed at a bar. @example phrase(4, [["F5", 0, 0.5]], 0.5)[0].beat // 12 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);
/** Pure function. The chords whose first bar is in [from, to). @example inBars(0, 4).length // 2 */
const inBars = (from, to) => CHORDS.filter(([bar]) => bar >= from && bar < to);
/** Pure function. A pitch raised by octaves until it is at least `lowest`. @example atLeast(58, 86) // 94 */
const atLeast = (p, lowest) => (p >= lowest ? p : atLeast(p + 12, lowest));

/** Pure function. The pad: each chord's triad held, the chord's length minus TAIL_GAP; the last chord rings. @example pad().length // 66 */
const pad = () => CHORDS.flatMap(([bar, bars, name], i) => TRIAD[name].map(n =>
  ({beat: at(bar), dur: i === CHORDS.length - 1 ? bars * BAR + RING : bars * BAR - TAIL_GAP, pitch: pitch(n), vel: 0.3})));

/** Pure function. The bass: the root on the first bar of each chord, the fifth on the second; the last root rings. @example bass().length > 30 // true */
const bass = () => CHORDS.flatMap(([bar, bars, name], i) => {
  const root = pitch(ROOT[name]);
  if (i === CHORDS.length - 1) return [{beat: at(bar), dur: bars * BAR + RING + BASS_RING, pitch: root, vel: 0.4}];
  return Array.from({length: bars}, (_, k) => ({beat: at(bar + k), dur: BAR - TAIL_GAP - 0.5, pitch: k % 2 ? root + FIFTH : root, vel: k % 2 ? 0.3 : 0.38}));
});

/** Pure function. The kalimba: LILT on every bar of the chords in [from, to); with `end`, the last chord is one slow roll. @example kalimba(0, 4).length // 24 */
const kalimba = (from, to, end = false) => inBars(from, to).flatMap(([bar, bars, name]) => {
  const shape = SHAPE[name].map(pitch);
  if (end && bar === CHORDS[CHORDS.length - 1][0]) return roll(at(bar), shape, bars * BAR + RING, 0.4, 0.3);
  return Array.from({length: bars}, (_, k) => LILT.map((s, e) => ({beat: at(bar + k, e / 2), dur: 0.5, pitch: shape[s], vel: e === 0 ? 0.34 : 0.25}))).flat();
});

/** Near-pure function (seeded). Sprinkles over the chords in [from, to): at most one per bar, a chord tone from D6 up, under a beat, off the beat. @example sprinkles(1, 20, 36).every(n => n.dur < 1) // true */
function sprinkles(seed, from, to) {
  const r = rng(seed), notes = [];
  for (const [bar, bars, name] of inBars(from, to)) for (let b = bar; b < bar + bars; b++) {
    if (r() < SPRINKLE_GAP) continue;
    const tone = atLeast(pitch(TRIAD[name][Math.floor(r() * 3)]), SPRINKLE_LOWEST);
    notes.push({beat: at(b) + 0.5 + Math.floor(r() * 4) / 2, dur: SPRINKLE_LENGTHS[Math.floor(r() * 3)], pitch: tone, vel: 0.2 + r() * 0.12});
  }
  return notes;
}

/** The A tune (music box): four four-bar phrases, each ending with a breath; `last` is the final phrase (A' ends higher). */
const aTune = (bar, last) => [
  ...phrase(bar, [["F5", 0, 0.5], ["Bb5", 0.5, 0.5], ["D6", 1, 1], ["C6", 2, 1], ["Bb5", 3, 1.5], ["G5", 4.5, 0.5], ["F5", 5, 1],
    ["G5", 6, 1], ["Bb5", 7, 1], ["D6", 8, 1], ["C6", 9, 1], ["Bb5", 10, 1]], 0.5),
  ...phrase(bar + 4, [["Eb6", 0, 0.5], ["D6", 0.5, 0.5], ["C6", 1, 1], ["Bb5", 2, 1], ["G5", 3, 2], ["F5", 5, 1],
    ["A5", 6, 1], ["C6", 7, 0.5], ["A5", 7.5, 0.5], ["F5", 8, 1], ["G5", 9, 2]], 0.48),
  ...phrase(bar + 8, [["D6", 0, 1], ["F6", 1, 1], ["D6", 2, 1], ["C6", 3, 1.5], ["Bb5", 4.5, 0.5], ["F5", 5, 1],
    ["A5", 6, 1], ["G5", 7, 0.5], ["F5", 7.5, 0.5], ["D5", 8, 1], ["F5", 9, 2]], 0.52),
  ...phrase(bar + 12, last, 0.5),
];
const A_END = [["Eb5", 0, 1], ["G5", 1, 1], ["C6", 2, 1], ["Bb5", 3, 1.5], ["G5", 4.5, 0.5], ["F5", 5, 1], ["A5", 6, 1.5], ["C6", 7.5, 0.5], ["A5", 8, 1], ["F5", 9, 1]];
const A2_END = [["Eb5", 0, 1], ["G5", 1, 1], ["C6", 2, 1], ["Eb6", 3, 1.5], ["D6", 4.5, 0.5], ["C6", 5, 1], ["A5", 6, 1], ["C6", 7, 1], ["F6", 8, 1], ["Eb6", 9, 1], ["C6", 10, 1]];

const musicBox = [
  ...aTune(4, A_END),
  ...sprinkles(5601, 20, 36),
  ...aTune(36, A2_END),
  // coda: the motif slowed, then the tonic
  ...phrase(52, [["Bb5", 0, 2], ["G5", 2, 1], ["C6", 3, 3], ["A5", 6, 2], ["F5", 8, 1], ["G5", 9, 1], ["A5", 10, 1], ["Bb5", 12, 12]], 0.44),
];

/** Marimba: the tune of B, lower and rounder, the motif's shape turned over (it falls where the music box rose). */
const marimba = [
  ...phrase(20, [["G5", 0, 1], ["F5", 1, 1], ["Eb5", 2, 1], ["Bb4", 3, 2], ["C5", 5, 1], ["D5", 6, 1], ["F5", 7, 1], ["Bb5", 8, 2], ["G5", 10, 1]], 0.5),
  ...phrase(24, [["Eb5", 0, 1], ["G5", 1, 1], ["C6", 2, 1], ["Bb5", 3, 2], ["G5", 5, 1], ["Bb5", 6, 1], ["A5", 7, 0.5], ["G5", 7.5, 0.5], ["D5", 8, 2]], 0.5),
  ...phrase(28, [["C6", 0, 1], ["Bb5", 1, 1], ["G5", 2, 1], ["Eb5", 3, 2], ["F5", 5, 1], ["A5", 6, 1], ["C6", 7, 1], ["A5", 8, 1], ["F5", 9, 2]], 0.52),
  ...phrase(32, [["G5", 0, 1.5], ["F5", 1.5, 0.5], ["D5", 2, 1], ["Bb4", 3, 2], ["C5", 5, 1], ["C5", 6, 1], ["F5", 7, 1], ["A5", 8, 1], ["G5", 9, 1], ["F5", 10, 1]], 0.5),
  // the last chord, rolled softly under the music box
  ...roll(at(56), ["D4", "F4", "Bb4"].map(pitch), 4 * BAR + RING, 0.5, 0.28),
];

export const SONG = validateSong({
  id: "mushroom/glow-cap-waltz", title: "Glowcap Waltz", theme: "mushroom", pool: "night", moods: [], room: "hall",
  bpm: 76, beatsPerBar: BAR, key: {tonic: "Bb", mode: "major"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 16}, {name: "B", beat: at(20), bars: 16}, {name: "A'", beat: at(36), bars: 16},
    {name: "coda", beat: at(52), bars: END_BAR - 52}],
  tracks: [
    // a slight tape-like sway: the tune is a wind-up music box, a little unsteady
    {name: "Music box", instrument: "music-box", pan: 0.15, level: 0, reverb: 0.45, wobble: 0.15, notes: humanize(musicBox, {seed: 5602, timing: 0.02, vel: 0.1, length: 0.03, rubato: 0.03})},
    {name: "Marimba", instrument: "marimba", pan: -0.2, level: -2, reverb: 0.4, notes: humanize(marimba, {seed: 5603, timing: 0.02, vel: 0.1, length: 0.03, rubato: 0.03})},
    // a dotted-eighth echo, darker each time and alternating sides: every pluck leaves little glints around the grove
    {name: "Kalimba", instrument: "kalimba", pan: -0.3, level: -5, reverb: 0.35, delay: {send: 0.3, beats: 0.75, feedback: 0.35},
      notes: humanize([...kalimba(0, 20), ...kalimba(36, END_BAR, true)], {seed: 5604, timing: 0.02, vel: 0.1, length: 0.03, rubato: 0.03})},
    // the glow: the filter opens and closes over each eight bars, so the pad pulses slowly like the caps
    {name: "Breath pad", instrument: "space-voice", pan: 0.05, level: -9, reverb: 0.5,
      filter: [[at(0), 600], [at(8), 1800], [at(16), 700], [at(24), 2000], [at(32), 800], [at(40), 1900], [at(48), 800], [at(56), 1500], [at(END_BAR), 500]],
      notes: humanize(pad(), {seed: 5605, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Acoustic bass", instrument: "acoustic-bass", pan: 0, level: -5, reverb: 0.25, notes: humanize(bass(), {seed: 5606, timing: 0.02, vel: 0.06, length: 0, rubato: 0.02})},
  ],
});
