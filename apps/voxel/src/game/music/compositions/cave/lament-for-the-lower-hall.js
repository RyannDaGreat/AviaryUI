/**
 * "Lament for the Lower Hall": an original lament for an empty hall in the caves (about 75 seconds). D dorian, 56 BPM. The voice sings alone in the first verse; in the second
 * a low piano, a cello and (from the middle of the verse) a harp join it; in the last verse a harmony voice a third below sings with it, and the piano and cello let the last chord ring.
 * Original melody and original words (lament-for-the-lower-hall_words.js); it is not a cover of any song.
 *
 * Form (bars of 4 beats): intro 2, verse one 4 (voice alone), verse two 6, verse three 4, outro 2.
 */
import {sing, diatonicShift} from "../../../../../../beats/src/demos/sing.js";
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line} from "../author.js";
import {WORDS} from "./lament-for-the-lower-hall_words.js";
import {TOKENS} from "./lament-for-the-lower-hall_tokens.js";

const BAR = 4, TICKS_PER_BEAT = 96, INTRO = 2, ONE = 4, TWO = 6, THREE = 4, OUTRO = 2;
const at = (bar, beat = 0) => bar * BAR + beat;
const ONE_AT = INTRO, TWO_AT = ONE_AT + ONE, THREE_AT = TWO_AT + TWO, OUTRO_AT = THREE_AT + THREE;
const toBeats = notes => notes.map(n => ({beat: n.tick / TICKS_PER_BEAT, dur: n.dur / TICKS_PER_BEAT, pitch: n.pitch, vel: n.vel, lyric: n.lyric, ph: n.ph}));
/** Beats pitch names count C5 = MIDI 60: the tunes are written in them and kept as MIDI numbers. */
const TUNE = {
  one: ["A4:4 D5:4 F5:4 E5:4", "D5:4 C5:4 B4:4 A4:2 -:2", "A4:4 C5:4 D5:2 E5:2 F5:4", "E5:4 D5:4 C5:2 B4:2 D5:2 -:2"],
  two: ["D5:4 F5:4 A5:4 G5:4", "F5:4 E5:4 D5:4 C5:2 -:2", "D5:4 E5:4 F5:4 G5:4", "A5:6 G5:2 F5:4 E5:2 -:2", "D5:4 F5:4 E5:2 D5:2 C5:4", "D5:4 C5:4 B4:2 C5:2 A4:2 -:2"],
  three: ["A5:4 G5:4 F5:4 E5:4", "D5:4 E5:4 F5:4 E5:2 -:2", "C5:4 D5:2 E5:2 F5:2 G5:2 E5:4", "F5:4 E5:2 C5:2 D5:8"],
};
const sungAt = (bar, tunes, words, vel) => toBeats(sing(tunes, words, {tokens: TOKENS, gate: 0.95, vel, offset: bar * BAR * TICKS_PER_BEAT}));
const THIRD_BELOW = -2, C_MAJOR_ROOT = 60;
const voiceThree = sungAt(THREE_AT, TUNE.three, WORDS.verseThree, 0.56);
const lead = [...sungAt(ONE_AT, TUNE.one, WORDS.verseOne, 0.5), ...sungAt(TWO_AT, TUNE.two, WORDS.verseTwo, 0.52), ...voiceThree];
/** The third below, in the notes of C major (= D dorian). */
const harmony = toBeats(diatonicShift(sing(TUNE.three, WORDS.verseThree, {tokens: TOKENS, gate: 0.95, vel: 0.44, offset: THREE_AT * BAR * TICKS_PER_BEAT}), C_MAJOR_ROOT, THIRD_BELOW));

/** The chord of each segment: [first bar, bars, bass root, quality]. Bb (the flat sixth) is the one borrowed colour. */
const CHORDS = [[0, 2, "D2", "min"], [TWO_AT, 2, "D2", "min"], [TWO_AT + 2, 2, "A#2", "maj7"], [TWO_AT + 4, 1, "G2", "min7"], [TWO_AT + 5, 1, "A2", "sus4"],
  [THREE_AT, 1, "D2", "min"], [THREE_AT + 1, 1, "A#2", "maj7"], [THREE_AT + 2, 1, "A2", "sus4"], [THREE_AT + 3, 1, "D2", "min"], [OUTRO_AT, OUTRO, "D2", "madd9"]];

/** Piano: low only (D2 to A3): the root, then the fifth and a colour tone later in the chord; silent in verse one. */
const piano = CHORDS.flatMap(([bar, bars, root, quality]) => {
  const [r, third, fifth, extra] = chord(root, quality), beats = bars * BAR;
  return [{beat: at(bar), dur: beats, pitch: r, vel: 0.34}, {beat: at(bar, 2), dur: beats - 2, pitch: fifth, vel: 0.26}, {beat: at(bar, 3.5), dur: beats - 3.5, pitch: extra ?? third, vel: 0.2}];
});

/** Cello: a long note on the root then one on the fifth, kept at or below G3 so it stays under the voice. */
const CELLO_TOP = 55, OCTAVE = 12;
const fit = p => p + OCTAVE <= CELLO_TOP ? p + OCTAVE : p;
const cello = [{beat: at(1), dur: 7, pitch: pitch("D3"), vel: 0.26}, ...CHORDS.filter(([bar]) => bar >= TWO_AT).flatMap(([bar, bars, root, quality]) => {
  const [r, , fifth] = chord(root, quality), whole = bars * BAR;
  return bars > 1 ? [{beat: at(bar), dur: BAR - 0.2, pitch: fit(r), vel: 0.3}, {beat: at(bar + 1), dur: whole - BAR, pitch: fit(fifth), vel: 0.28}] : [{beat: at(bar), dur: BAR, pitch: fit(r), vel: 0.3}];
}), {beat: at(OUTRO_AT), dur: 8, pitch: pitch("D3"), vel: 0.24}];

/** Harp: a falling three-note pluck above the voice at the end of some bars, from the middle of verse two; a lone high note at the end. */
const harp = [
  ...line(at(TWO_AT + 3, 2.5), [["A5", 0, 1.5], ["F5", 1, 1.5], ["D5", 2, 2]], 0.3),
  ...line(at(TWO_AT + 5, 2.5), [["A5", 0, 1.5], ["E5", 1, 1.5], ["D5", 2, 2]], 0.28),
  ...line(at(THREE_AT + 1, 2.5), [["A5", 0, 1.5], ["F5", 1, 1.5], ["D5", 2, 2]], 0.3),
  ...line(at(THREE_AT + 3, 3), [["A5", 0, 3]], 0.26),
  ...line(at(OUTRO_AT, 1), [["F5", 0, 4], ["A5", 3, 4]], 0.24),
];

export const SONG = validateSong({
  id: "cave/lament-for-the-lower-hall", title: "Lament for the Lower Hall", theme: "cave", pool: "night", moods: ["night"], room: "cave",
  bpm: 56, beatsPerBar: BAR, key: {tonic: "D", mode: "dorian"},
  form: [{name: "intro", beat: 0, bars: INTRO}, {name: "verse one", beat: at(ONE_AT), bars: ONE}, {name: "verse two", beat: at(TWO_AT), bars: TWO}, {name: "verse three", beat: at(THREE_AT), bars: THREE}, {name: "outro", beat: at(OUTRO_AT), bars: OUTRO}],
  tracks: [
    {name: "Voice", instrument: "voice", pan: 0, level: 0, reverb: 0.5, notes: lead},
    {name: "Harmony voice", instrument: "voice", pan: 0.2, level: -5, reverb: 0.55, notes: harmony},
    {name: "Piano", instrument: "piano", pan: -0.2, level: -4, reverb: 0.5, notes: humanize(piano, {seed: 41, timing: 0.05, vel: 0.1, length: 0.04, rubato: 0.03})},
    {name: "Cello", instrument: "cello", pan: 0.1, level: -6, reverb: 0.5, notes: humanize(cello, {seed: 42, timing: 0.04, vel: 0.08, length: 0.02, rubato: 0})},
    {name: "Harp", instrument: "harp", pan: 0.3, level: -5, reverb: 0.55, notes: humanize(harp, {seed: 43, timing: 0.04, vel: 0.1, length: 0.04, rubato: 0})},
  ],
});
