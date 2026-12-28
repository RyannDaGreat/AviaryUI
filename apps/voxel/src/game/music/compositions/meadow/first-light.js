/**
 * "First Light": an original sparse piano piece for the meadow at dawn (about 2 minutes). D major, 66 BPM. Slow harmony (one chord per 2 to 4 bars), a four-note
 * motif that comes back in three forms (the first, an answer, an octave higher with the harp, then stretched out), a borrowed Bb chord (modal mixture) in the second
 * half, and a lot of silence between phrases. Original: the motif and the chord order are written here, not taken from any piece.
 *
 * Form (bars of 4 beats): A 0-7 (piano alone, strings enter at 4), B 8-15 (the motif in G lydian colours, then the Bb), C 16-23 (the motif an octave up, harp),
 * D 24-35 (the motif stretched to twice its length, the last chord rings).
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line, roll, voiceLead} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const up = (notes, semis) => notes.map(n => ({...n, pitch: n.pitch + semis}));
const stretch = (notes, factor) => notes.map(n => ({...n, beat: n.beat * factor, dur: n.dur * factor}));

/** The chords: [bar, bass root, quality, bars it lasts]. */
const CHORDS = [
  [0, "D3", "add9", 2], [2, "B2", "min7", 2], [4, "G2", "maj7", 2], [6, "A2", "sus4", 1], [7, "A2", "maj", 1],
  [8, "G2", "maj7#11", 2], [10, "E2", "min9", 2], [12, "B2", "min7", 2], [14, "Bb2", "maj7", 1], [15, "A2", "dom7", 1],
  [16, "D3", "add9", 2], [18, "F#2", "min7", 2], [20, "G2", "maj7", 2], [22, "G2", "madd9", 1], [23, "A2", "sus4", 1],
  [24, "D3", "maj9", 4], [28, "G2", "maj7#11", 2], [30, "D3", "add9", 6],
];
const END_BAR = 36;
/** The motif (D major) and its answer, as [name, offset beats, length beats]. */
const MOTIF = [["F#4", 0, 1.5], ["A4", 1.5, 1], ["E5", 2.5, 3]];
const ANSWER = [["D5", 0, 1], ["B4", 1, 1.5], ["A4", 2.5, 1], ["F#4", 3.5, 4]];
const LYDIAN = [["B4", 0, 1.5], ["D5", 1.5, 1], ["C#5", 2.5, 3]];

/** Strings: the chord of each entry, voice-led around the middle of the staff, rolled in a little late like a bow arriving; silent for the first 4 bars. */
const strings = (() => {
  const notes = [];
  let previous = chord("D4", "add9");
  for (const [bar, root, quality, bars] of CHORDS) {
    const tones = voiceLead(previous, chord(root, quality).map(p => p + 24)); // two octaves up from the bass root: the middle of the staff
    previous = tones;
    if (bar < 4) continue;
    const swell = bar < 16 ? 0.32 : bar < 24 ? 0.42 : 0.3;
    notes.push(...roll(at(bar), tones, bars * BAR + 0.5, 0.35, swell));
  }
  return notes;
})();

/** Left hand: the bass root once per chord, the fifth a little later on every other chord; two chords in the seeded order are left without it (air). */
const leftHand = CHORDS.flatMap(([bar, root, quality, bars], i) => {
  if (i === 5 || i === 13) return [];
  const fifth = chord(root, quality)[2];
  const notes = [{beat: at(bar), dur: Math.min(bars * BAR, 8), pitch: pitch(root), vel: 0.34}];
  if (i % 2 === 0) notes.push({beat: at(bar, 2), dur: Math.min(bars * BAR - 2, 6), pitch: fifth + 12, vel: 0.24});
  return notes;
});

const melody = [
  ...line(at(0), MOTIF, 0.42), ...line(at(2, 2), ANSWER, 0.38),
  ...up(line(at(6), MOTIF, 0.4), -2),
  ...line(at(8), LYDIAN, 0.44), ...line(at(10, 2), [["G4", 0, 1.5], ["E4", 1.5, 1], ["F#4", 2.5, 4]], 0.4),
  ...line(at(14), [["Bb4", 0, 2], ["A4", 2, 1], ["F#4", 3, 5]], 0.42),
  ...up(line(at(16), MOTIF, 0.5), 12), ...up(line(at(18, 2), ANSWER, 0.46), 12),
  ...line(at(20), [["B4", 0, 2], ["A4", 2, 1], ["G4", 3, 1], ["F#4", 4, 3]], 0.42), ...line(at(22), [["Bb4", 0, 2], ["A4", 2, 5]], 0.4),
  ...stretch(line(0, MOTIF, 0.38), 2).map(n => ({...n, beat: n.beat + at(24)})), ...line(at(29), [["D5", 0, 4], ["A4", 8, 6]], 0.34),
  ...line(at(32), [["F#4", 0, 3], ["D4", 6, 12]], 0.3),
];

/** Harp: from bar 16 one rolled chord a bar, high in the staff (the chord tones of the bar's chord, an octave and a half above the root). */
const harp = CHORDS.filter(([bar]) => bar >= 16 && bar < 30).flatMap(([bar, root, quality, bars]) =>
  Array.from({length: Math.max(1, Math.floor(bars / 2))}, (_, k) => roll(at(bar + 2 * k, 0.5), chord(root, quality).map(p => p + 36), 5, 0.5, 0.3)).flat());

const piano = humanize([...melody, ...leftHand], {seed: 11, timing: 0.05, vel: 0.12, length: 0.06, rubato: 0.06});

export const SONG = validateSong({
  id: "meadow/first-light", title: "First Light", theme: "meadow", pool: "day", moods: ["dawn", "day"], room: "hall",
  bpm: 66, beatsPerBar: BAR, key: {tonic: "D", mode: "major"},
  form: [{name: "A", beat: at(0), bars: 8}, {name: "B", beat: at(8), bars: 8}, {name: "C", beat: at(16), bars: 8}, {name: "D", beat: at(24), bars: END_BAR - 24}],
  tracks: [
    {name: "Piano", instrument: "piano", pan: -0.1, level: 0, reverb: 0.45, notes: piano},
    {name: "Strings", instrument: "slow-strings", pan: 0, level: -5, reverb: 0.55, notes: humanize(strings, {seed: 12, timing: 0.04, vel: 0.1, length: 0.02, rubato: 0})},
    {name: "Harp", instrument: "harp", pan: 0.25, level: -4, reverb: 0.5, notes: humanize(harp, {seed: 13, timing: 0.05, vel: 0.15, length: 0.05, rubato: 0})},
  ],
});
