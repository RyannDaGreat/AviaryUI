/**
 * "Moon Under Glass": an original very sparse night piece for the meadow (about 2 minutes 20). G lydian, 56 BPM. A celesta melody (the lead, alone in its track so its rests are
 * the song's rests), a low piano that plays single notes, a quiet warm pad that enters in the second section and swells, and a music box that joins in the third. One
 * borrowed chord: Eb major (bVI). Original: the motif and the chord order are written here, not taken from any piece.
 *
 * The motif (D G F# B, a fourth up, a step down, a fall of a fifth) comes back as: itself, its mirror, a fourth lower in a new chord, an octave up in the music box,
 * stretched to twice its length, and cut to its first two notes.
 * Form (bars of 4 beats): A 0-6 (7 bars, celesta and low piano), B 7-15 (9, the pad enters), C 16-22 (7, the music box enters), D 23-31 (9, the last chord rings).
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line, voiceLead} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const up = (notes, semis) => notes.map(n => ({...n, pitch: n.pitch + semis}));
const stretch = (notes, factor) => notes.map(n => ({...n, beat: n.beat * factor, dur: n.dur * factor}));
const shift = (notes, beats) => notes.map(n => ({...n, beat: n.beat + beats}));

/** The chords: [bar, bass root, quality, bars it lasts]. Eb major (bar 13) is the borrowed bVI. */
const CHORDS = [
  [0, "G2", "add9", 4], [4, "C3", "maj7#11", 3],
  [7, "E3", "min9", 3], [10, "D3", "sus2", 2], [12, "B2", "min7", 1], [13, "Eb3", "maj7", 2], [15, "D3", "sus4", 1],
  [16, "C3", "maj7#11", 3], [19, "G2", "add9", 2], [21, "A2", "min7", 2],
  [23, "G2", "maj9", 4], [27, "D3", "sus2", 2], [29, "C3", "maj7#11", 2], [31, "G2", "add9", 5],
];
const END_BAR = 36;
/** The motif, its mirror and the fragment, as [name, offset beats, length beats]. */
const MOTIF = [["D5", 0, 2], ["G5", 2, 1.5], ["F#5", 3.5, 1], ["B4", 4.5, 4]];
const MIRROR = [["B5", 0, 2], ["F#5", 2, 1.5], ["G5", 3.5, 1], ["D6", 4.5, 4]];

/** Low piano: the bass root once per chord, nothing else (single notes with long silences between). */
const low = CHORDS.map(([bar, root], i) => ({beat: at(bar), dur: 8, pitch: pitch(root), vel: i % 3 === 0 ? 0.26 : 0.2}));

const lead = [
  ...line(at(0, 2), MOTIF, 0.34), ...line(at(4, 2), MIRROR, 0.3),
  ...line(at(8), [["A4", 0, 2], ["D5", 2, 1.5], ["C5", 3.5, 1], ["F4", 4.5, 4]], 0.3),
  ...line(at(12, 2), [["F5", 0, 2], ["G5", 2, 1.5], ["Bb4", 3.5, 4]], 0.3),
  ...line(at(16, 2), [["D5", 0, 2], ["G5", 2, 5]], 0.32),
  ...shift(stretch(line(0, MOTIF, 0.34), 2), at(19, 2)),
  ...line(at(25), [["D5", 0, 2], ["G5", 2, 6]], 0.28),
  ...line(at(29, 2), MIRROR, 0.26), ...line(at(33), [["G5", 0, 3], ["D5", 4, 12]], 0.22),
];

/** Pad: a three-note voicing of every chord from bar 7 (voice led, around the middle of the staff), entering softly and swelling in the third section. */
const pad = (() => {
  const notes = [];
  let previous = chord("G3", "add9").slice(0, 3);
  for (const [bar, root, quality, bars] of CHORDS) {
    const t = chord(root, quality), tones = voiceLead(previous, [t[0] + 24, t[2] + 24, t[t.length - 1] + 12]);
    previous = tones;
    if (bar < 7) continue;
    notes.push(...tones.map((p, i) => ({beat: at(bar) + i * 0.4, dur: bars * BAR + 1, pitch: p, vel: bar >= 16 && bar < 23 ? 0.3 : 0.2})));
  }
  return notes;
})();

/** Music box: from the third section, the motif an octave up and the first two notes of it, very sparse. */
const musicBox = [
  ...up(line(at(21, 2), MOTIF, 0.3), 12), ...line(at(26, 2), [["D6", 0, 3], ["G6", 3, 4]], 0.26), ...line(at(30), [["B5", 0, 3], ["D6", 4, 8]], 0.22),
];

export const SONG = validateSong({
  id: "meadow/moon-under-glass", title: "Moon Under Glass", theme: "meadow", pool: "night", moods: ["night"], room: "chapel",
  bpm: 56, beatsPerBar: BAR, key: {tonic: "G", mode: "lydian"},
  form: [{name: "A", beat: at(0), bars: 7}, {name: "B", beat: at(7), bars: 9}, {name: "C", beat: at(16), bars: 7}, {name: "D", beat: at(23), bars: END_BAR - 23}],
  tracks: [
    {name: "Celesta", instrument: "celesta", pan: 0.1, level: 0, reverb: 0.6, notes: humanize(lead, {seed: 51, timing: 0.05, vel: 0.12, length: 0.06, rubato: 0.05})},
    {name: "Low piano", instrument: "piano", pan: -0.15, level: -6, reverb: 0.55, notes: humanize(low, {seed: 52, timing: 0.05, vel: 0.12, length: 0.06, rubato: 0.05})},
    {name: "Warm pad", instrument: "warm-pad", pan: 0, level: -6, reverb: 0.6, notes: humanize(pad, {seed: 53, timing: 0.04, vel: 0.1, length: 0.02, rubato: 0})},
    {name: "Music box", instrument: "music-box", pan: -0.3, level: -5, reverb: 0.6, notes: humanize(musicBox, {seed: 54, timing: 0.05, vel: 0.15, length: 0.05, rubato: 0})},
  ],
});
