/**
 * "Lantern Wood": an original, slow forest piece (about 2.5 minutes). E dorian, 62 BPM. A flute carries a four-note motif that the piano states first; the flute then
 * answers with it turned upside down, breaks it into fragments, stretches it to twice its length, moves it up a fourth, and the cello plays it two octaves down. Low strings
 * hold the chords, soft piano marks them, and pizzicato drops fall in at uneven places like light through leaves. One borrowed chord (the Cmaj7, bVI).
 * Original: the motif and the chord order are written here, not taken from any piece.
 *
 * Form (bars of 4 beats): A 0-6 (7 bars, piano then flute), B 7-15 (9), C 16-26 (11, the pizzicato and the pad arrive), D 27-37 (11, the motif comes home, the last chord rings).
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line, rng, roll, voiceLead} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const shift = (notes, semis) => notes.map(n => ({...n, pitch: n.pitch + semis}));
const stretch = (notes, factor) => notes.map(n => ({...n, beat: n.beat * factor, dur: n.dur * factor}));
const place = (notes, beat) => notes.map(n => ({...n, beat: n.beat + beat}));

/** The chords: [bar, bass root, quality, bars it lasts]. */
const CHORDS = [
  [0, "E2", "min9", 3], [3, "A2", "add9", 2], [5, "B2", "sus4", 2], [7, "G2", "add9", 2], [9, "D2", "sus2", 2], [11, "A2", "add9", 3], [14, "E2", "min7", 2],
  [16, "F#2", "min7", 3], [19, "B2", "sus4", 2], [21, "C3", "maj7", 2], [23, "G2", "maj7", 3], [26, "A2", "maj7#11", 2],
  [28, "E2", "min9", 3], [31, "D2", "add9", 2], [33, "A2", "add9", 2], [35, "E2", "min9", 3],
];
const END_BAR = 38;
/** The motif (4 notes, as [name, offset beats, length beats]) and its inversion (down a fourth, up a step, up a third). */
const MOTIF = [["B4", 0, 1.5], ["E5", 1.5, 1], ["D5", 2.5, 0.5], ["B4", 3, 2.5]];
const INVERTED = [["E5", 0, 1.5], ["B4", 1.5, 1], ["C#5", 2.5, 0.5], ["E5", 3, 2.5]];
const m = (vel, items = MOTIF) => line(0, items, vel);

const flute = [
  ...place(m(0.36, INVERTED), at(2, 2)),
  ...place(m(0.4), at(7)),
  ...place([...m(0.38).slice(0, 2), ...place(m(0.34).slice(0, 2), 5), ...line(0, [["D5", 10, 3]], 0.34)], at(9, 2)),
  ...place(stretch(m(0.42), 2), at(13)),
  ...place(shift(m(0.44), 5), at(17)),
  ...line(at(21), [["E5", 0, 2], ["G5", 2, 1.5], ["E5", 3.5, 3]], 0.4),
  ...place(shift(m(0.58, INVERTED), 3), at(24, 2)),
  ...place(m(0.4), at(28)), ...place(m(0.34, INVERTED), at(30, 2)),
  ...place(m(0.3).slice(0, 2), at(33, 2)), ...line(at(35, 2), [["E5", 0, 7]], 0.28),
];

/** Cello: the chord's root held under each chord from bar 3 (swelling), and the motif two octaves down at bar 23. */
const cello = [
  ...CHORDS.filter(([bar]) => bar >= 3).map(([bar, root, , bars]) => ({beat: at(bar), dur: bars * BAR - 0.5, pitch: pitch(root) + 12, vel: bar < 16 ? 0.28 : 0.36})),
  ...place(shift(m(0.4), -24), at(22, 2)),
];

/** Piano: the motif first (bars 0-1), then a low root and a thin rolled chord (three tones, an octave and a half up) on every chord; the bass is left out of two chords (air). */
const piano = (() => {
  const notes = [...m(0.36)];
  let previous = chord("E3", "sus2").map(p => p + 12);
  CHORDS.forEach(([bar, root, quality], i) => {
    const tones = chord(root, quality), upper = voiceLead(previous, [tones[1], tones[2], tones[tones.length - 1]].map(p => p + 24));
    previous = upper;
    if (i !== 6 && i !== 12) notes.push({beat: at(bar), dur: 8, pitch: pitch(root), vel: 0.34});
    if (bar > 1) notes.push(...roll(at(bar, 2), upper, 6, 0.3, 0.26));
  });
  return notes;
})();

/** Pizzicato: from bar 7, three drops per chord at seeded uneven places, each a chord tone. */
const pizzicato = (() => {
  const r = rng(5), notes = [];
  for (const [bar, root, quality, bars] of CHORDS.filter(([bar]) => bar >= 7)) {
    const tones = chord(root, quality);
    for (let k = 0; k < 3; k++) notes.push({beat: at(bar) + 1 + r() * (bars * BAR - 2), dur: 1, pitch: tones[Math.floor(r() * tones.length)] + (r() < 0.5 ? 24 : 36), vel: 0.22 + r() * 0.16});
  }
  return notes;
})();

/** Slow strings: from bar 16, a voice-led three-tone chord per chord, rolled late, quietly swelling. */
const strings = (() => {
  const notes = [];
  let previous = chord("E4", "sus2");
  for (const [bar, root, quality, bars] of CHORDS) {
    const tones = chord(root, quality), voiced = voiceLead(previous, [tones[1], tones[2], tones[tones.length - 1]].map(p => p + 24));
    previous = voiced;
    if (bar >= 16) notes.push(...roll(at(bar), voiced, bars * BAR + 0.5, 0.35, bar < 28 ? 0.3 : 0.24));
  }
  return notes;
})();

export const SONG = validateSong({
  id: "forest/lantern-wood", title: "Lantern Wood", theme: "forest", pool: "day", moods: ["day"], room: "hall",
  bpm: 62, beatsPerBar: BAR, key: {tonic: "E", mode: "dorian"},
  form: [{name: "A", beat: at(0), bars: 7}, {name: "B", beat: at(7), bars: 9}, {name: "C", beat: at(16), bars: 11}, {name: "D", beat: at(27), bars: END_BAR - 27}],
  tracks: [
    {name: "Flute", instrument: "flute", pan: 0.1, level: 0, reverb: 0.5, notes: humanize(flute, {seed: 21, timing: 0.05, vel: 0.1, length: 0.04, rubato: 0.05})},
    {name: "Piano", instrument: "piano", pan: -0.2, level: -2, reverb: 0.45, notes: humanize(piano, {seed: 22, timing: 0.05, vel: 0.12, length: 0.06, rubato: 0.06})},
    {name: "Cello", instrument: "cello", pan: -0.1, level: -5, reverb: 0.5, notes: humanize(cello, {seed: 23, timing: 0.04, vel: 0.08, length: 0.02, rubato: 0})},
    {name: "Pizzicato", instrument: "pizzicato", pan: 0.3, level: -5, reverb: 0.5, notes: humanize(pizzicato, {seed: 24, timing: 0.03, vel: 0.12, length: 0.05, rubato: 0})},
    {name: "Strings", instrument: "slow-strings", pan: 0, level: -8, reverb: 0.6, notes: humanize(strings, {seed: 25, timing: 0.04, vel: 0.1, length: 0.02, rubato: 0})},
  ],
});
