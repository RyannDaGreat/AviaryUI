/**
 * "Thin Air": an original high-mountain piece (about 2.5 minutes). A mixolydian, 54 BPM. Wide open fifths and suspended chords (no thirds) in slow strings and a low piano,
 * one horn line, and long silences. The horn's four-note motif (a fifth up, a step down, a fifth down) comes back upside down, in pieces, stretched, up a fourth, and finally
 * alone on one long note. One borrowed chord (the Fmaj7, bVI). A little high piano falls from bar 16 like loose snow.
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line, roll, voiceLead} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const shift = (notes, semis) => notes.map(n => ({...n, pitch: n.pitch + semis}));
const stretch = (notes, factor) => notes.map(n => ({...n, beat: n.beat * factor, dur: n.dur * factor}));
const place = (notes, beat) => notes.map(n => ({...n, beat: n.beat + beat}));

/** The chords: [bar, bass root, quality, bars it lasts]. */
const CHORDS = [
  [0, "A2", "5", 3], [3, "A2", "sus2", 2], [5, "E2", "sus4", 2], [7, "D3", "sus2", 3], [10, "G2", "sus2", 2], [12, "A2", "sus4", 2], [14, "E2", "5", 2],
  [16, "F2", "maj7", 2], [18, "G2", "sus2", 3], [21, "A2", "sus2", 3], [24, "D3", "sus2", 2], [26, "E2", "sus4", 2], [28, "A2", "5", 3], [31, "A2", "sus2", 3],
];
const END_BAR = 34;
const MOTIF = [["E4", 0, 3], ["B4", 3, 2], ["A4", 5, 1.5], ["E4", 6.5, 4]];
const INVERTED = [["B4", 0, 3], ["E4", 3, 2], ["F#4", 5, 1.5], ["B4", 6.5, 4]];
const m = (vel, items = MOTIF) => line(0, items, vel);

const horn = [
  ...place(m(0.34), at(2)), ...place(m(0.36, INVERTED), at(8)), ...place(m(0.3).slice(0, 2), at(13)),
  ...place(stretch(m(0.4), 1.5), at(17)), ...place(shift(m(0.62), 5), at(23)),
  ...place(m(0.36), at(28)), ...line(at(31), [["E4", 0, 8]], 0.28),
];

/** Piano: a low root with its fifth above on every chord (left out of one: air), and from bar 16 a high single note (a chord tone, three octaves up) now and then. */
const piano = [
  ...CHORDS.flatMap(([bar, root, quality, bars], i) => i === 5 ? [] : [{beat: at(bar), dur: Math.min(bars * BAR, 10), pitch: pitch(root), vel: 0.34}, {beat: at(bar, 0.4), dur: Math.min(bars * BAR, 10), pitch: pitch(root) + 7, vel: 0.26}]),
  ...CHORDS.filter(([bar]) => bar >= 16).flatMap(([bar, root, quality, bars], i) => { const t = chord(root, quality); return [{beat: at(bar, 1.5 + (i % 3)), dur: 6, pitch: t[(i + 1) % t.length] + 36, vel: 0.24}]; }),
];

/** Slow strings: from bar 3, open voicings (two or three tones, no thirds) voice-led, rolled late and quietly swelling; the last chord is longer. */
const strings = (() => {
  const notes = [];
  let previous = chord("E4", "5");
  for (const [bar, root, quality, bars] of CHORDS) {
    const tones = chord(root, quality), voiced = voiceLead(previous, tones.map(p => p + 24));
    previous = voiced;
    if (bar >= 3) notes.push(...roll(at(bar), voiced, bars * BAR + (bar === 31 ? 4 : 0.5), 0.4, bar < 16 ? 0.26 : 0.34));
  }
  return notes;
})();

export const SONG = validateSong({
  id: "mountain/thin-air", title: "Thin Air", theme: "mountain", pool: "day", moods: ["day"], room: "chapel",
  bpm: 54, beatsPerBar: BAR, key: {tonic: "A", mode: "mixolydian"},
  form: [{name: "A", beat: at(0), bars: 7}, {name: "B", beat: at(7), bars: 9}, {name: "C", beat: at(16), bars: 11}, {name: "D", beat: at(27), bars: END_BAR - 27}],
  tracks: [
    {name: "Horn", instrument: "horn", pan: 0.1, level: 0, reverb: 0.6, notes: humanize(horn, {seed: 41, timing: 0.05, vel: 0.1, length: 0.03, rubato: 0.05})},
    {name: "Piano", instrument: "piano", pan: -0.2, level: -3, reverb: 0.55, notes: humanize(piano, {seed: 42, timing: 0.05, vel: 0.12, length: 0.05, rubato: 0.05})},
    {name: "Strings", instrument: "slow-strings", pan: 0, level: -8, reverb: 0.6, notes: humanize(strings, {seed: 43, timing: 0.04, vel: 0.1, length: 0.02, rubato: 0})},
  ],
});
