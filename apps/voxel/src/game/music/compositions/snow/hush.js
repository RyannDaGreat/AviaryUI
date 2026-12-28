/**
 * "Hush": an original very slow piece for the snow theme (day pool), about 2.5 minutes. F major with Lydian colours, 56 BPM. A celesta plays a four-note motif high
 * above slow strings that hold suspended chords (sus2, sus4, add9) and almost never resolve them; a glockenspiel joins in the second half; a soft low piano
 * root under each chord. The motif returns in six forms: plain, answered (falling), a minor-mode cousin (new chord), a fragment played twice, stretched to one and a
 * half times its length, and an octave up on the glockenspiel. One borrowed chord: the minor Bb (minor iv) in bars 21-22. Original: the motif and the chord order are
 * written here, not taken from any piece.
 *
 * Form (bars of 4 beats, unequal on purpose): A 0-6 (celesta and root, strings enter at bar 3), B 7-15 (the cousin of the motif, fragments), C 16-26 (stretched motif,
 * glockenspiel, the borrowed Bb minor), D 27-33 (the motif plain again, the last chord rings).
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line, roll, voiceLead} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const up = (notes, semis) => notes.map(n => ({...n, pitch: n.pitch + semis}));
const stretch = (notes, factor) => notes.map(n => ({...n, beat: n.beat * factor, dur: n.dur * factor}));
const END_BAR = 34;

/** The chords: [bar, bass root, quality, bars it lasts]. Bars 21-22 hold the one borrowed chord (Bb minor in F major). */
const CHORDS = [
  [0, "F2", "sus2", 3], [3, "Bb1", "maj7#11", 2], [5, "F2", "add9", 2],
  [7, "D2", "min9", 3], [10, "G2", "sus2", 2], [12, "C2", "sus4", 2], [14, "F2", "maj7", 2],
  [16, "F2", "sus2", 3], [19, "Bb1", "maj7#11", 2], [21, "Bb1", "madd9", 2], [23, "F2", "add9", 2], [25, "C2", "sus4", 1], [26, "C2", "sus2", 1],
  [27, "F2", "maj9", 3], [30, "Bb1", "maj7#11", 2], [32, "F2", "sus2", 2],
];
/** The motif and its variants, as [name, offset beats, length beats]. */
const MOTIF = [["C5", 0, 2], ["F5", 2, 1.5], ["A5", 3.5, 1.5], ["G5", 5, 4]];
const ANSWER = [["A5", 0, 1.5], ["G5", 1.5, 1.5], ["F5", 3, 1], ["C5", 4, 4]];
const COUSIN = [["A4", 0, 2], ["D5", 2, 1.5], ["F5", 3.5, 1.5], ["E5", 5, 3]];

/** The lead, a celesta: phrases of 2 to 3 bars, then 1 to 3 bars of rest. */
const melody = [
  ...line(at(0), MOTIF, 0.4), ...line(at(4, 2), ANSWER, 0.36),
  ...line(at(7, 1), COUSIN, 0.4),
  ...line(at(12), [["C5", 0, 2], ["F5", 2, 1.5]], 0.36), ...line(at(13, 2), [["C5", 0, 1.5], ["F5", 1.5, 5]], 0.34),
  ...stretch(line(0, MOTIF, 0.42), 1.5).map(n => ({...n, beat: n.beat + at(16)})),
  ...line(at(21, 2), [["Db5", 0, 2], ["C5", 2, 1.5], ["Bb4", 3.5, 4]], 0.36), ...line(at(23, 2), ANSWER, 0.34),
  ...line(at(27), MOTIF, 0.36), ...line(at(31), [["F5", 0, 3]], 0.3), ...line(at(32, 2), [["C5", 0, 5.5]], 0.26),
];

/** Strings: three chord tones (thin), voice-led, rolled in slowly like a bow arriving, from bar 3; they swell in the middle and fall away at the end. */
const strings = (() => {
  const notes = [];
  let previous = chord("F3", "sus2");
  for (const [bar, root, quality, bars] of CHORDS) {
    const tones = chord(root, quality).map(p => p + 24);
    const thin = voiceLead(previous, tones.length > 3 ? tones.slice(-3) : tones);
    previous = thin;
    if (bar < 3) continue;
    const swell = 0.22 + 0.16 * Math.sin(Math.PI * Math.min(1, (bar - 3) / 30));
    notes.push(...roll(at(bar), thin, bars * BAR + 1, 0.4, swell));
  }
  return notes;
})();

/** A very soft low root under each chord (piano), one per chord. */
const roots = CHORDS.map(([bar, root, , bars]) => ({beat: at(bar), dur: Math.min(bars * BAR, 12), pitch: pitch(root), vel: 0.26}));

/** Glockenspiel: from bar 16, the motif's fragments and an octave-up answer, very sparse. */
const glock = [
  ...up(line(at(18, 2), [["C5", 0, 1.5], ["F5", 1.5, 3]], 0.3), 12), ...up(line(at(21), [["A5", 0, 1.5], ["G5", 1.5, 5]], 0.26), 12),
  ...up(line(at(29, 1), ANSWER, 0.28), 12), ...up(line(at(32), [["F5", 0, 4]], 0.2), 12),
];

export const SONG = validateSong({
  id: "snow/hush", title: "Hush", theme: "snow", pool: "day", moods: ["snow", "day"], room: "chapel",
  bpm: 56, beatsPerBar: BAR, key: {tonic: "F", mode: "major"},
  form: [{name: "A", beat: at(0), bars: 7}, {name: "B", beat: at(7), bars: 9}, {name: "C", beat: at(16), bars: 11}, {name: "D", beat: at(27), bars: END_BAR - 27}],
  tracks: [
    {name: "Celesta", instrument: "celesta", pan: 0.1, level: 0, reverb: 0.5, notes: humanize(melody, {seed: 31, timing: 0.05, vel: 0.12, length: 0.06, rubato: 0.06})},
    {name: "Slow strings", instrument: "slow-strings", pan: 0, level: -6, reverb: 0.55, notes: humanize(strings, {seed: 32, timing: 0.04, vel: 0.1, length: 0.02, rubato: 0})},
    {name: "Low root", instrument: "piano", pan: -0.2, level: -6, reverb: 0.45, notes: humanize(roots, {seed: 33, timing: 0.05, vel: 0.1, length: 0.04, rubato: 0.04})},
    {name: "Glockenspiel", instrument: "glockenspiel", pan: -0.25, level: -6, reverb: 0.5, notes: humanize(glock, {seed: 34, timing: 0.04, vel: 0.12, length: 0.08, rubato: 0})},
  ],
});
