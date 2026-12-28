/**
 * "Salt Wind": an original restrained modal piece for the desert theme (day pool), about 2.3 minutes. D Dorian, 60 BPM. A nylon guitar plays a four-note motif over a low
 * cello drone (D and A held for whole sections); the guitar's chords leave the third out (root, fifth, ninth) so the mode stays open; a fiddle joins in the second half
 * with long notes. The motif returns in six forms: plain, answered (falling), stretched to twice its length, a fragment played twice, an octave up on the fiddle, and a
 * Phrygian cousin (flat second, Eb) in the one borrowed chord, Eb major over the D drone (bars 21-22). Original: the motif and the chord order are written here, not
 * taken from any piece.
 *
 * Form (bars of 4 beats, unequal on purpose): A 0-6 (drone alone for a bar, then the guitar), B 7-15 (guitar chords enter, stretched motif), C 16-26 (fiddle enters, the
 * Phrygian bars), D 27-33 (the motif plain, the answer, the last D rings with the drone).
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line, roll, voiceLead} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const up = (notes, semis) => notes.map(n => ({...n, pitch: n.pitch + semis}));
const stretch = (notes, factor) => notes.map(n => ({...n, beat: n.beat * factor, dur: n.dur * factor}));
const END_BAR = 34;

/** The chords: [bar, chord root, quality, bars it lasts]. Bars 21-22 hold the one borrowed chord (Eb major, the flat second of D). */
const CHORDS = [
  [0, "D3", "madd9", 4], [4, "G3", "add9", 3],
  [7, "D3", "madd9", 3], [10, "C3", "sus2", 2], [12, "A2", "min7", 2], [14, "G3", "add9", 2],
  [16, "D3", "madd9", 3], [19, "G3", "add9", 2], [21, "Eb3", "maj7", 2], [23, "C3", "sus2", 2], [25, "A2", "sus4", 2],
  [27, "D3", "madd9", 3], [30, "G3", "sus2", 2], [32, "D3", "sus2", 2],
];
/** The motif and its variants, as [name, offset beats, length beats]. */
const MOTIF = [["D4", 0, 1.5], ["E4", 1.5, 0.5], ["F4", 2, 1], ["A4", 3, 3]];
const ANSWER = [["G4", 0, 1], ["F4", 1, 1], ["E4", 2, 1], ["D4", 3, 4]];
const PHRYGIAN = [["Bb4", 0, 1.5], ["A4", 1.5, 0.5], ["G4", 2, 1], ["Eb4", 3, 4]];
const FRAGMENT = [["D4", 0, 1.5], ["E4", 1.5, 0.5], ["F4", 2, 4]];

/** The lead, a nylon guitar: phrases of 1.5 to 3 bars, then 1 to 3 bars of rest. It is silent in bars 0 (drone only), 16-18 (the fiddle's entry). */
const melody = [
  ...line(at(1), MOTIF, 0.4), ...line(at(4, 2), ANSWER, 0.36),
  ...stretch(line(0, MOTIF, 0.4), 2).map(n => ({...n, beat: n.beat + at(7, 2)})),
  ...line(at(12, 2), FRAGMENT, 0.36), ...line(at(14, 2), [["D4", 0, 1.5], ["E4", 1.5, 0.5], ["D4", 2, 5]], 0.34),
  ...line(at(19), MOTIF, 0.4), ...line(at(21, 1), PHRYGIAN, 0.38),
  ...line(at(25, 2), FRAGMENT, 0.32),
  ...line(at(27, 1), MOTIF, 0.34), ...line(at(30, 2), ANSWER, 0.3), ...line(at(32, 2), [["D4", 0, 4]], 0.26),
];

/** Guitar chords (second guitar track): three chord tones (the third left out where the chord has four or more), voice-led, rolled; from bar 7, again two bars later on long chords. */
const chords = (() => {
  const notes = [];
  let previous = chord("D3", "madd9").slice(1);
  for (const [bar, root, quality, bars] of CHORDS) {
    const tones = chord(root, quality);
    const thin = voiceLead(previous, tones.length > 3 ? tones.slice(-3) : tones);
    previous = thin;
    if (bar < 7) continue;
    notes.push(...roll(at(bar), thin, 6, 0.3, 0.3));
    if (bars >= 3) notes.push(...roll(at(bar + 2), thin, 5, 0.3, 0.22));
  }
  return notes;
})();

/** Cello drone: D2 and A2 held for whole sections (re-struck at each section's start and at the long chords), softly. */
const drone = [[0, 7], [7, 9], [16, 11], [27, 7]].flatMap(([bar, bars]) => [
  {beat: at(bar), dur: bars * BAR + 0.5, pitch: pitch("D2"), vel: 0.32},
  {beat: at(bar, 0.5), dur: bars * BAR, pitch: pitch("A2"), vel: 0.24},
]);

/** Fiddle: from bar 16, long notes: the motif an octave up stretched to 1.5 times, the answer an octave up, the Phrygian line, and one last held note. */
const fiddle = [
  ...up(stretch(line(0, MOTIF, 0.3), 1.5), 12).map(n => ({...n, beat: n.beat + at(17)})),
  ...up(line(at(23, 2), ANSWER, 0.3), 12), ...up(line(at(21, 2), [["G4", 0, 2], ["Eb4", 2, 5]], 0.26), 12),
  ...line(at(28), [["A4", 0, 8]], 0.26), ...up(line(at(31, 2), [["F4", 0, 2], ["D4", 2, 8]], 0.24), 12),
];

export const SONG = validateSong({
  id: "desert/salt-wind", title: "Salt Wind", theme: "desert", pool: "day", moods: ["day"], room: "open",
  bpm: 60, beatsPerBar: BAR, key: {tonic: "D", mode: "dorian"},
  form: [{name: "A", beat: at(0), bars: 7}, {name: "B", beat: at(7), bars: 9}, {name: "C", beat: at(16), bars: 11}, {name: "D", beat: at(27), bars: END_BAR - 27}],
  tracks: [
    {name: "Nylon guitar", instrument: "nylon-guitar", pan: 0.1, level: 0, reverb: 0.4, notes: humanize(melody, {seed: 41, timing: 0.05, vel: 0.12, length: 0.06, rubato: 0.06})},
    {name: "Guitar chords", instrument: "nylon-guitar", pan: -0.25, level: -5, reverb: 0.4, notes: humanize(chords, {seed: 42, timing: 0.05, vel: 0.12, length: 0.05, rubato: 0.04})},
    {name: "Cello drone", instrument: "cello", pan: 0, level: -6, reverb: 0.45, notes: humanize(drone, {seed: 43, timing: 0.03, vel: 0.08, length: 0.01, rubato: 0})},
    {name: "Fiddle", instrument: "fiddle", pan: 0.3, level: -5, reverb: 0.5, notes: humanize(fiddle, {seed: 44, timing: 0.05, vel: 0.12, length: 0.03, rubato: 0})},
  ],
});
