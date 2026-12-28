/**
 * "Long Shadows": an original warm piece for the meadow in the late afternoon turning to evening (about 2 minutes 15). Eb major, 60 BPM. Falling lines everywhere: a
 * four-note falling motif (Bb Ab G Eb) in the piano melody (the lead, alone in its track so its rests are the song's rests), a cello that enters in the second section
 * and carries the motif at half speed, and a nylon guitar that arpeggiates under the end. One borrowed chord: the minor iv (Ab minor). Original: the motif and the
 * chord order are written here, not taken from any piece.
 *
 * The motif comes back as: itself, a rising answer (its mirror), the same fall in a new chord, an octave up, stretched to twice its length in the cello, and cut to its
 * first two notes.
 * Form (bars of 4 beats): A 0-6 (7 bars, piano alone), B 7-15 (9, cello enters), C 16-23 (8, the motif high, guitar enters), D 24-33 (10, the last chord rings).
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line, roll, voiceLead} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const up = (notes, semis) => notes.map(n => ({...n, pitch: n.pitch + semis}));
const stretch = (notes, factor) => notes.map(n => ({...n, beat: n.beat * factor, dur: n.dur * factor}));
const shift = (notes, beats) => notes.map(n => ({...n, beat: n.beat + beats}));

/** The chords: [bar, bass root, quality, bars it lasts]. Ab minor (bar 13) is the borrowed minor iv. */
const CHORDS = [
  [0, "Eb3", "maj7", 2], [2, "C3", "min9", 2], [4, "Ab2", "maj7", 2], [6, "Bb2", "sus4", 1],
  [7, "G2", "min7", 2], [9, "Ab2", "maj7", 2], [11, "F2", "min9", 2], [13, "Ab2", "min", 2], [15, "Bb2", "sus4", 1],
  [16, "Eb3", "maj9", 2], [18, "C3", "min9", 2], [20, "Ab2", "maj7#11", 2], [22, "Bb2", "sus4", 2],
  [24, "Eb3", "add9", 3], [27, "Ab2", "maj7", 2], [29, "F2", "min7", 2], [31, "Eb3", "maj9", 3],
];
const END_BAR = 34;
/** The motif, its mirror and the fragment, as [name, offset beats, length beats]. */
const MOTIF = [["Bb4", 0, 1.5], ["Ab4", 1.5, 1], ["G4", 2.5, 1], ["Eb4", 3.5, 3]];
const MIRROR = [["Eb4", 0, 1.5], ["G4", 1.5, 1], ["Bb4", 2.5, 1], ["C5", 3.5, 3]];

/** Left hand: the bass root once per chord, the fifth an octave up a bar later on chords of two bars or more. */
const leftHand = CHORDS.flatMap(([bar, root, quality, bars]) => {
  const notes = [{beat: at(bar), dur: Math.min(bars * BAR, 8), pitch: pitch(root), vel: 0.34}];
  if (bars >= 2) notes.push({beat: at(bar + 1, 1.5), dur: 5, pitch: chord(root, quality)[2] + 12, vel: 0.22});
  return notes;
});

const lead = [
  ...line(at(0), MOTIF, 0.42), ...line(at(3, 2), MIRROR, 0.38), ...line(at(6, 2), [["Bb4", 0, 1.5], ["Ab4", 1.5, 3]], 0.32),
  ...line(at(8), [["D5", 0, 1.5], ["Bb4", 1.5, 1], ["A4", 2.5, 1], ["G4", 3.5, 3]], 0.42),
  ...line(at(12), [["F4", 0, 1.5], ["Ab4", 1.5, 1], ["Bb4", 2.5, 1], ["C5", 3.5, 3]], 0.4),
  ...line(at(14), [["Cb5", 0, 2], ["Bb4", 2, 1], ["Eb4", 3, 5]], 0.4),
  ...up(line(at(16), MOTIF, 0.5), 12), ...line(at(19, 2), MIRROR, 0.4),
  ...line(at(22), [["F5", 0, 2], ["Eb5", 2, 6]], 0.36),
  ...line(at(25), MOTIF, 0.4), ...line(at(28), [["Bb4", 0, 1.5], ["Ab4", 1.5, 5]], 0.34),
  ...line(at(31), [["G4", 0, 3], ["Eb4", 6, 12]], 0.28),
];

/** Cello: from bar 9, long notes under the lead; the motif stretched to twice its length (bar 20); the root of the last chord low and long. */
const cello = [
  ...line(at(9), [["Eb3", 0, 7], ["F3", 8, 8]], 0.34), ...line(at(13), [["Cb4", 0, 6]], 0.3),
  ...line(at(16), [["G3", 0, 8], ["Ab3", 8, 8]], 0.3),
  ...shift(stretch(line(0, MOTIF, 0.4), 2), at(20)),
  ...line(at(28), [["F3", 0, 8]], 0.3), ...line(at(31), [["Eb3", 0, 20]], 0.3),
];

/** Nylon guitar: from the third section an arpeggio of three chord tones (rising, one note every 1.5 beats, each ringing on) once every other bar. */
const guitar = CHORDS.filter(([bar]) => bar >= 18 && bar < 33).flatMap(([bar, root, quality, bars]) => {
  const tones = chord(root, quality).map(p => p + 24).slice(0, 4);
  return Array.from({length: Math.floor(bars / 2) + (bars > 2 ? 1 : 0)}, (_, k) => roll(at(bar + 2 * k, 0.5), [tones[0], tones[2], tones[1], tones[3] ?? tones[0] + 12], 6, 1.5, 0.3)).flat();
});

export const SONG = validateSong({
  id: "meadow/long-shadows", title: "Long Shadows", theme: "meadow", pool: "day", moods: ["dusk"], room: "hall",
  bpm: 60, beatsPerBar: BAR, key: {tonic: "Eb", mode: "major"},
  form: [{name: "A", beat: at(0), bars: 7}, {name: "B", beat: at(7), bars: 9}, {name: "C", beat: at(16), bars: 8}, {name: "D", beat: at(24), bars: END_BAR - 24}],
  tracks: [
    {name: "Piano", instrument: "piano", pan: -0.1, level: 0, reverb: 0.5, notes: humanize(lead, {seed: 41, timing: 0.05, vel: 0.12, length: 0.06, rubato: 0.06})},
    {name: "Left hand", instrument: "piano", pan: -0.15, level: -3, reverb: 0.5, notes: humanize(leftHand, {seed: 42, timing: 0.05, vel: 0.12, length: 0.06, rubato: 0.06})},
    {name: "Cello", instrument: "cello", pan: 0.1, level: -5, reverb: 0.55, notes: humanize(cello, {seed: 43, timing: 0.04, vel: 0.1, length: 0.02, rubato: 0.04})},
    {name: "Nylon guitar", instrument: "nylon-guitar", pan: 0.3, level: -5, reverb: 0.5, notes: humanize(guitar, {seed: 44, timing: 0.05, vel: 0.15, length: 0.08, rubato: 0})},
  ],
});
