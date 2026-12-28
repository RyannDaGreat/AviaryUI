/**
 * "Clover Hours": an original bright midday piece for the meadow (about 2 minutes 15). C major, 72 BPM. Piano melody (the lead, alone in its track so its rests are the
 * song's rests), a left hand, plucked strings that arrive in the second section and a flute that answers in the third. Slow harmony (one chord per 2 to 4 bars), one
 * borrowed chord (Bb major, bVII). Original: the motif and the chord order are written here, not taken from any piece.
 *
 * The motif (E A G D, a rise of a sixth then a step back and a leap) comes back as: itself, its upside-down answer, a fourth higher in a new chord, an octave up in the
 * flute, stretched to twice its length, and cut down to its first two notes.
 * Form (bars of 4 beats, unequal on purpose): A 0-6 (7 bars, piano alone), B 7-15 (9, plucked strings enter), C 16-26 (11, flute enters), D 27-39 (13, the last chord rings).
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line, roll, rng, voiceLead} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const up = (notes, semis) => notes.map(n => ({...n, pitch: n.pitch + semis}));
const stretch = (notes, factor) => notes.map(n => ({...n, beat: n.beat * factor, dur: n.dur * factor}));
const shift = (notes, beats) => notes.map(n => ({...n, beat: n.beat + beats}));

/** The chords: [bar, bass root, quality, bars it lasts]. */
const CHORDS = [
  [0, "C3", "add9", 3], [3, "D3", "sus2", 2], [5, "E3", "min7", 2],
  [7, "F2", "maj7#11", 3], [10, "E3", "min7", 2], [12, "A2", "min9", 2], [14, "Bb2", "maj7", 2],
  [16, "C3", "add9", 3], [19, "A2", "min9", 2], [21, "D3", "sus2", 2], [23, "F2", "maj7#11", 2], [25, "G2", "sus4", 2],
  [27, "C3", "maj9", 4], [31, "F2", "maj7", 3], [34, "D3", "sus2", 2], [36, "C3", "add9", 4],
];
const END_BAR = 40;
/** The motif and its answer, as [name, offset beats, length beats]. */
const MOTIF = [["E4", 0, 1], ["A4", 1, 1], ["G4", 2, 0.5], ["D5", 2.5, 2.5]];
const ANSWER = [["D5", 0, 1], ["G4", 1, 1], ["A4", 2, 0.5], ["E4", 2.5, 3]];

/** Left hand: the bass root once per chord, the tenth or fifth a bar later on long chords. */
const leftHand = CHORDS.flatMap(([bar, root, quality, bars], i) => {
  const tones = chord(root, quality);
  const notes = [{beat: at(bar), dur: Math.min(bars * BAR, 6), pitch: pitch(root), vel: 0.32}];
  if (bars >= 3 || i % 2 === 0) notes.push({beat: at(bar + 1, 2), dur: 5, pitch: tones[2] + 12, vel: 0.22});
  return notes;
});

const lead = [
  ...line(at(0), MOTIF, 0.42), ...line(at(3, 2), ANSWER, 0.38), ...line(at(6), [["E4", 0, 1], ["A4", 1, 2.5]], 0.34),
  ...up(line(at(8), MOTIF, 0.44), 5), ...line(at(12, 2), [["C5", 0, 1.5], ["E5", 1.5, 1], ["D5", 2.5, 3]], 0.4),
  ...line(at(14), [["Bb4", 0, 2], ["A4", 2, 1], ["G4", 3, 4]], 0.42),
  ...line(at(16), MOTIF, 0.5), ...line(at(19, 2), [["C5", 0, 1], ["A4", 1, 1], ["E4", 2, 3]], 0.42),
  ...shift(stretch(line(0, MOTIF, 0.4), 2), at(22)),
  ...line(at(26), [["A4", 0, 1], ["G4", 1, 2.5]], 0.34),
  ...line(at(29), [["G4", 0, 1.5], ["E5", 1.5, 1], ["D5", 2.5, 3]], 0.38),
  ...line(at(33), ANSWER, 0.34), ...shift(stretch(line(0, ANSWER, 0.3), 2), at(36)),
  ...line(at(38, 2), [["E4", 0, 1], ["A4", 1, 8]], 0.26),
];

/** Flute: the motif an octave up answering from bar 18, a long note over the stretched motif, then the answer upside-down in the last section. */
const flute = [
  ...up(line(at(17, 2), ANSWER, 0.4), 12), ...line(at(24), [["E5", 0, 4], ["D5", 4, 3]], 0.3),
  ...up(line(at(30, 2), MOTIF, 0.38), 12), ...line(at(34), [["C6", 0, 3], ["A5", 4, 8]], 0.3),
];

/** Plucked strings: from the second section, two or three plucked chord tones a bar, high, at changing places in the bar (seeded). */
const pizzicato = (() => {
  const r = rng(21), notes = [];
  for (const [bar, root, quality, bars] of CHORDS.filter(c => c[0] >= 7 && c[0] < 38)) {
    const tones = chord(root, quality).map(p => p + 24);
    for (let k = 0; k < bars; k++) {
      if (r() < 0.3) continue;
      const count = 2 + (r() < 0.4 ? 1 : 0);
      for (let j = 0; j < count; j++) notes.push({beat: at(bar + k, [0.5, 1.5, 2.5, 3.5][(j * 2 + Math.floor(r() * 2)) % 4]), dur: 0.4, pitch: tones[Math.floor(r() * tones.length)], vel: 0.28});
    }
  }
  return notes;
})();

export const SONG = validateSong({
  id: "meadow/clover-hours", title: "Clover Hours", theme: "meadow", pool: "day", moods: ["day"], room: "open",
  bpm: 72, beatsPerBar: BAR, key: {tonic: "C", mode: "major"},
  form: [{name: "A", beat: at(0), bars: 7}, {name: "B", beat: at(7), bars: 9}, {name: "C", beat: at(16), bars: 11}, {name: "D", beat: at(27), bars: END_BAR - 27}],
  tracks: [
    {name: "Piano", instrument: "piano", pan: -0.1, level: 0, reverb: 0.45, notes: humanize(lead, {seed: 31, timing: 0.05, vel: 0.12, length: 0.06, rubato: 0.06})},
    {name: "Left hand", instrument: "piano", pan: -0.15, level: -3, reverb: 0.45, notes: humanize(leftHand, {seed: 32, timing: 0.05, vel: 0.12, length: 0.06, rubato: 0.06})},
    {name: "Plucked strings", instrument: "pizzicato", pan: 0.3, level: -5, reverb: 0.4, notes: humanize(pizzicato, {seed: 33, timing: 0.04, vel: 0.15, length: 0.1, rubato: 0})},
    {name: "Flute", instrument: "flute", pan: 0.2, level: -4, reverb: 0.55, notes: humanize(flute, {seed: 34, timing: 0.05, vel: 0.1, length: 0.04, rubato: 0.04})},
  ],
});
