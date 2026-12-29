/**
 * "Cloud Steps": an original day piece for the sky (about 2:40). F lydian, 72 BPM, 4/4, room "open".
 * Character: airy and high, nothing heavy. A flute climbs a four-note motif (up a fourth, up a step, up a step: C - F - G - A) as if stepping from cloud to
 * cloud; a harp rolls the chords in light broken arpeggios with only a soft root at the bottom (no bass instrument: the sky has no floor); a new-age pad
 * holds the triads under a filter that opens slowly; in the bridge a space-voice choir hums open fifths. Lydian, not major: the G major chord (II, with its
 * B natural, the raised fourth) is the bright, floating colour; the motif lands on that B again and again. The C major chord (V) gives the authentic cadences.
 *
 * The motif: rising C-F-G-A in A; the B section turns it upside down and starts it high; the bridge plays it at half speed (augmentation) a step higher;
 * A'' answers it with a falling line; the coda stretches its last notes over the final F.
 *
 * Form (bars of 4 beats): intro 0-3 (harp and pad, I-II), A 4-11 (ends on V, half cadence), B 12-19 (inverted, higher, ends on V), A' 20-27 (full cadence),
 * bridge 28-35 (augmented motif, space choir), A'' 36-43 (full cadence), coda 44-47 (the last F rings).
 *
 * Clash rules kept by hand: pads hold plain triads; every flute note of a beat or longer is a chord tone or a whole step from every chord tone; harp notes
 * are chord tones that stop at the bar line; nothing but the harp's root sounds under C3. Original: motif and chord order written here.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 48;
/** The final chord rings this many beats past the last bar line, so the song ends on a held tonic, not a cut. */
const RING_BEATS = 6;
/** The harp's last root outlasts every other note by this much, so the very last sound is the tonic (humanised tails would otherwise leave a lone fifth). */
const ROOT_LAST_BEATS = 2;

/** Chord name -> [harp root, pad triad]. Triads sit between G3 and G4: under the flute (C5 and up), above the harp's root. */
const CHORD = {
  F: ["F2", ["A3", "C4", "F4"]], G: ["G2", ["B3", "D4", "G4"]], Em: ["E2", ["B3", "E4", "G4"]],
  Am: ["A2", ["A3", "C4", "E4"]], Dm: ["D2", ["A3", "D4", "F4"]], C: ["C3", ["G3", "C4", "E4"]],
};
/** One chord per bar, from bar 0. */
const BARS = [
  "F", "G", "F", "G",                              // intro: the lydian I-II sway
  "F", "G", "Em", "Am", "Dm", "G", "C", "C",       // A
  "Am", "G", "F", "C", "Dm", "Am", "G", "C",       // B
  "F", "G", "Am", "F", "Dm", "G", "C", "F",        // A'
  "Dm", "G", "Em", "Am", "Dm", "G", "C", "C",      // bridge
  "F", "G", "Am", "Dm", "F", "G", "C", "F",        // A''
  "G", "F", "C", "F",                              // coda
];

/** Pure function. A melodic phrase placed at a bar. @example phrase(4, [["C5", 0, 1]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** The motif and its first answer (two bars, over I-II). */
const MOTIF = [["C5", 0, 1], ["F5", 1, 1], ["G5", 2, 0.5], ["A5", 2.5, 1.5], ["B5", 4, 1.5], ["A5", 5.5, 0.5], ["G5", 6, 1.5]];

const FLUTE = [
  // A: the motif, then up to the B over Em, breathe on Am
  ...phrase(4, MOTIF, 0.5),
  ...phrase(6, [["E5", 0, 0.5], ["G5", 0.5, 0.5], ["B5", 1, 2], ["A5", 3, 0.5], ["G5", 3.5, 0.5], ["E5", 4, 2.5]], 0.48),
  // A: the motif over Dm, to the half cadence on C
  ...phrase(8, [["D5", 0, 1], ["F5", 1, 1], ["G5", 2, 0.5], ["A5", 2.5, 1.5], ["B5", 4, 1.5], ["D6", 5.5, 0.5], ["B5", 6, 0.5], ["A5", 6.5, 0.5], ["G5", 7, 1]], 0.5),
  ...phrase(10, [["C6", 0, 1], ["G5", 1, 1], ["E5", 2, 2], ["D5", 4, 1], ["C5", 5, 2]], 0.46),
  // B: the motif upside down, starting high
  ...phrase(12, [["E6", 0, 1.5], ["C6", 1.5, 0.5], ["B5", 2, 0.5], ["A5", 2.5, 1.5], ["G5", 4, 1], ["B5", 5, 1], ["D6", 6, 2]], 0.56),
  ...phrase(14, [["C6", 0, 1.5], ["A5", 1.5, 0.5], ["F5", 2, 1], ["G5", 3, 1], ["E5", 4, 3]], 0.52),
  ...phrase(16, [["F5", 0, 1], ["A5", 1, 1], ["D6", 2, 1.5], ["C6", 3.5, 0.5], ["C6", 4, 1.5], ["B5", 5.5, 0.5], ["A5", 6, 1], ["E5", 7, 1]], 0.55),
  ...phrase(18, [["D5", 0, 0.5], ["G5", 0.5, 0.5], ["B5", 1, 2], ["A5", 3, 1], ["G5", 4, 3]], 0.5),
  // A': the motif returns; this time it reaches the full cadence C - F
  ...phrase(20, MOTIF, 0.5),
  ...phrase(22, [["E5", 0, 0.5], ["A5", 0.5, 0.5], ["C6", 1, 2], ["B5", 3, 0.5], ["A5", 3.5, 0.5], ["F5", 4, 2.5]], 0.48),
  ...phrase(24, [["D5", 0, 1], ["F5", 1, 1], ["A5", 2, 0.5], ["D6", 2.5, 1.5], ["B5", 4, 1.5], ["A5", 5.5, 0.5], ["G5", 6, 1], ["D5", 7, 1]], 0.5),
  ...phrase(26, [["E5", 0, 1], ["G5", 1, 1], ["C6", 2, 2], ["A5", 4, 3]], 0.46),
  // bridge: the motif at half speed, a step higher (D - G - A - B), then once more over Dm - G
  ...phrase(28, [["D5", 0, 2], ["G5", 2, 2], ["A5", 4, 2], ["B5", 6, 2], ["B5", 8, 3]], 0.44),
  ...phrase(31, [["C6", 0, 2], ["A5", 2, 1]], 0.42),
  ...phrase(32, [["F5", 0, 2], ["A5", 2, 2], ["B5", 4, 2], ["D6", 6, 2], ["E6", 8, 2], ["D6", 10, 1], ["C6", 11, 1], ["G5", 12, 3]], 0.48),
  // A'': the motif, a falling answer, the motif once more and home
  ...phrase(36, MOTIF, 0.52),
  ...phrase(38, [["E5", 0, 1], ["A5", 1, 1], ["C6", 2, 1.5], ["A5", 3.5, 0.5], ["D6", 4, 1.5], ["C6", 5.5, 0.5], ["A5", 6, 1.5]], 0.5),
  ...phrase(40, [["C5", 0, 1], ["F5", 1, 1], ["G5", 2, 0.5], ["A5", 2.5, 1.5], ["B5", 4, 1.5], ["A5", 5.5, 0.5], ["G5", 6, 1], ["D6", 7, 1]], 0.48),
  ...phrase(42, [["C6", 0, 1.5], ["G5", 1.5, 0.5], ["E5", 2, 2], ["F5", 4, 3]], 0.44),
  // coda: the motif's top stretched, then the tonic held
  ...phrase(44, [["D6", 0, 2], ["B5", 2, 2], ["A5", 4, 3]], 0.38),
  ...phrase(46, [["G5", 0, 2], ["E5", 2, 2], ["F5", 4, 4 + RING_BEATS]], 0.34),
];

/** Harp broken chord per bar: [beat offset, interval above the root, length]; lengths are cut at the bar line so no note rings into the next chord. */
const HARP_PATTERN = [[0, 0, 4], [1, 7, 1.5], [1.5, 12, 1.5], [2.5, "third", 1.5], [3, 19, 1]];
/** Harp velocity per section: softer in the intro and coda, fuller in B and A''. */
const harpVel = bar => (bar < 4 || bar >= 44 ? 0.3 : bar >= 12 && bar < 20 ? 0.42 : 0.36);

/** Pure function. The third of a chord above its root, in semitones (minor chords are named with "m"). @example thirdOf("Am") // 3 */
const thirdOf = name => (name.endsWith("m") ? 3 : 4) + 12;

const HARP = BARS.flatMap((name, bar) => {
  const root = pitch(CHORD[name][0]), last = bar === END_BAR - 1;
  return HARP_PATTERN.map(([beat, iv, len]) => ({
    beat: at(bar, beat), dur: last ? len + RING_BEATS + (iv === 0 ? ROOT_LAST_BEATS : 0) : Math.min(len, BAR - beat), pitch: root + (iv === "third" ? thirdOf(name) : iv), vel: harpVel(bar) * (beat === 0 ? 1 : 0.8),
  }));
});

/** Pad: the triad of each bar, held to the bar line (the last one rings). */
const PAD = BARS.flatMap((name, bar) => CHORD[name][1].map(n => ({beat: at(bar), dur: bar === END_BAR - 1 ? BAR + RING_BEATS : BAR, pitch: pitch(n), vel: 0.34})));

/** Space choir in the bridge: the root and fifth of each chord around middle C, an open, wordless hum. */
const CHOIR = BARS.slice(28, 36).flatMap((name, i) => {
  const root = pitch(CHORD[name][0]) + 24;
  return [{beat: at(28 + i), dur: BAR, pitch: root, vel: 0.3}, {beat: at(28 + i), dur: BAR, pitch: root + 7, vel: 0.26}];
});

export const SONG = validateSong({
  id: "sky/cloud-steps", title: "Cloud Steps", theme: "sky", pool: "day", moods: ["day"], room: "open",
  bpm: 72, beatsPerBar: BAR, key: {tonic: "F", mode: "lydian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "B", beat: at(12), bars: 8}, {name: "A'", beat: at(20), bars: 8},
    {name: "bridge", beat: at(28), bars: 8}, {name: "A''", beat: at(36), bars: 8}, {name: "coda", beat: at(44), bars: END_BAR - 44}],
  tracks: [
    // a soft dotted-quarter echo, darker each repeat: the flute's line hangs in the open air behind it
    {name: "Flute", instrument: "flute", pan: 0.1, level: 0, reverb: 0.4, delay: {send: 0.22, beats: 1.5, feedback: 0.3},
      notes: humanize(FLUTE, {seed: 7201, timing: 0.03, vel: 0.08, length: 0.03, rubato: 0.05})},
    {name: "Harp", instrument: "harp", pan: -0.25, level: -3, reverb: 0.45, notes: humanize(HARP, {seed: 7202, timing: 0.02, vel: 0.1, length: 0, rubato: 0.03})},
    // the cloud pad starts muffled and opens over the intro and A, widest in the bridge, closing again in the coda: the sky clearing, then evening haze
    {name: "Cloud pad", instrument: "new-age-pad", pan: 0, level: -8, reverb: 0.6,
      filter: [[0, 500], [at(12), 2600], [at(28), 4000], [at(44), 2600], [at(END_BAR), 900]],
      notes: humanize(PAD, {seed: 7203, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    // the choir only in the bridge, its filter opening as it enters so it fades in like a far-off voice rather than starting
    {name: "Space choir", instrument: "space-voice", pan: 0.3, level: -10, reverb: 0.7, filter: [[at(28), 600], [at(32), 3000], [at(36), 1200]],
      notes: humanize(CHOIR, {seed: 7204, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
