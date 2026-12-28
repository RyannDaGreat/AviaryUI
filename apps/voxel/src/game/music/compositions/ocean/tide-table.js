/**
 * "Tide Table": an original slow sea piece (about 2.5 minutes). D major, 58 BPM. The piano (later the harp too) rocks arpeggios of the current chord in waves: each form
 * section is one swell, loud in the middle and ebbing to nothing at both ends (sections of 7, 9, 11 and 9 bars, so the waves are never alike). The cello, which sings the
 * lead like a horn, states a four-note motif and brings it back upside down, in pieces, stretched to twice its length, up a fourth, and an octave higher. One borrowed chord (the Bbmaj7, bVI).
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
  [0, "D3", "add9", 3], [3, "B2", "min7", 2], [5, "G2", "maj7#11", 2], [7, "D3", "sus2", 2], [9, "A2", "sus4", 2], [11, "F#2", "min7", 2], [13, "B2", "min9", 3],
  [16, "G2", "maj7", 2], [18, "Bb2", "maj7", 2], [20, "D3", "maj9", 3], [23, "E2", "min9", 2], [25, "G2", "maj7#11", 2],
  [27, "A2", "sus4", 2], [29, "D3", "add9", 3], [32, "G2", "maj7", 2], [34, "D3", "add9", 2],
];
const END_BAR = 36;
/** The waves: [first bar, bars, peak velocity of the arpeggio, does the harp join]. */
const WAVES = [[0, 7, 0.3, false], [7, 9, 0.42, false], [16, 11, 0.5, true], [27, 9, 0.34, true]];
const MOTIF = [["A3", 0, 2], ["D4", 2, 1.5], ["E4", 3.5, 1], ["C#4", 4.5, 3]];
const INVERTED = [["D4", 0, 2], ["A3", 2, 1.5], ["G3", 3.5, 1], ["B3", 4.5, 3]];
const m = (vel, items = MOTIF) => line(0, items, vel);

const cello = [
  ...place(m(0.4), at(1)), ...place(m(0.38, INVERTED), at(5)),
  ...place(m(0.36).slice(0, 2), at(8)), ...place(shift(m(0.36).slice(0, 2), 2), at(10)),
  ...place(stretch(m(0.42), 2), at(13)),
  ...place(shift(m(0.46), 5), at(17)), ...line(at(19), [["F4", 0, 3], ["D4", 3, 1], ["Bb3", 4, 3]], 0.4),
  ...place(shift(m(0.6), 12), at(22)), ...place(shift(m(0.4, INVERTED), 12), at(25, 2)),
  ...place(m(0.38), at(28)), ...place(m(0.3).slice(0, 2), at(31)), ...line(at(33), [["D4", 0, 8]], 0.3),
];

/** The swell of a wave at a bar: 0 at both ends, 1 in the middle. */
const swell = (bar, [first, bars]) => Math.sin(Math.PI * (bar - first) / bars) ** 1.5;
/** The four arpeggio tones of a chord (three chord tones and the root again an octave up), `octave` octaves above the bass root. */
const arpTones = (root, quality, octave) => { const t = chord(root, quality), four = t.length >= 4 ? t.slice(0, 4) : [...t, t[0] + 12]; return four.map(p => p + 12 * octave); };
const ROCK = [0, 1, 2, 3, 2, 1, 2, 1]; // up and back, one eighth note each (half a beat)

/** Arpeggio waves: an eighth note every half beat while the swell is above the tide line; none below it (the sea draws back). */
const waves = (octave, step, onlyFromWave) => WAVES.filter(w => w[3] || !onlyFromWave).flatMap(wave => {
  const notes = [];
  for (let eighth = 0; eighth < wave[1] * BAR * 2; eighth += step) {
    const beat = at(wave[0]) + eighth / 2, bar = wave[0] + eighth / 8, env = swell(bar, wave);
    if (env < 0.25) continue;
    const [, root, quality] = CHORDS.filter(c => c[0] <= Math.floor(bar)).pop();
    notes.push({beat, dur: 1.5, pitch: arpTones(root, quality, octave)[ROCK[(eighth / step) % 8]], vel: 0.14 + (wave[2] - 0.14) * env});
  }
  return notes;
});

const bass = CHORDS.map(([bar, root, , bars]) => ({beat: at(bar), dur: bars * BAR, pitch: pitch(root), vel: 0.34}));
const strings = (() => {
  const notes = [];
  let previous = chord("D4", "sus2");
  for (const [bar, root, quality, bars] of CHORDS) {
    const tones = chord(root, quality), voiced = voiceLead(previous, [tones[1], tones[2], tones[tones.length - 1]].map(p => p + 24));
    previous = voiced;
    if (bar >= 16) notes.push(...roll(at(bar), voiced, bars * BAR + 0.5, 0.35, bar < 29 ? 0.3 : 0.24));
  }
  return notes;
})();

export const SONG = validateSong({
  id: "ocean/tide-table", title: "Tide Table", theme: "ocean", pool: "day", moods: ["day"], room: "hall",
  bpm: 58, beatsPerBar: BAR, key: {tonic: "D", mode: "major"},
  form: WAVES.map(([first, bars], i) => ({name: "ABCD"[i], beat: at(first), bars})),
  tracks: [
    {name: "Cello", instrument: "cello", pan: -0.1, level: 0, reverb: 0.55, notes: humanize(cello, {seed: 31, timing: 0.05, vel: 0.1, length: 0.03, rubato: 0.05})},
    {name: "Piano", instrument: "piano", pan: -0.2, level: -3, reverb: 0.5, notes: humanize([...waves(2, 1, false), ...bass], {seed: 32, timing: 0.03, vel: 0.1, length: 0.05, rubato: 0.04})},
    {name: "Harp", instrument: "harp", pan: 0.3, level: -5, reverb: 0.55, notes: humanize(waves(3, 2, true), {seed: 33, timing: 0.04, vel: 0.12, length: 0.05, rubato: 0})},
    {name: "Strings", instrument: "slow-strings", pan: 0, level: -8, reverb: 0.6, notes: humanize(strings, {seed: 34, timing: 0.04, vel: 0.1, length: 0.02, rubato: 0})},
  ],
});
