/**
 * "Lullaby for the Long Night": an original sung lullaby for the town at night (about 80 seconds). C major, 60 BPM, two verses of eight bars sung by the Penguin Voice
 * (the second with a harmony a third below), a soft piano, a string pad, a harp, and a four-note music-box tune in the intro and outro. Original melody and original words
 * (lullaby-for-the-long-night_words.js); it is not a cover of any song.
 *
 * Form (bars of 4 beats): intro 2, verse one 8, verse two 8, outro 2.
 */
import {melody} from "../../../../../../beats/src/demos/compose.js";
import {sing, diatonicShift} from "../../../../../../beats/src/demos/sing.js";
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line, roll, voiceLead} from "../author.js";
import {WORDS} from "./lullaby-for-the-long-night_words.js";
import {TOKENS} from "./lullaby-for-the-long-night_tokens.js";

const BAR = 4, TICKS_PER_BEAT = 96, INTRO = 2, VERSE = 8, OUTRO = 2;
const at = (bar, beat = 0) => bar * BAR + beat;
/** Beats pitch names count C5 = MIDI 60: the tune is written in them and kept as MIDI numbers. */
const VOCAL = ["E5:3 E5:1 G5:4 A5:2 G5:2 E5:4", "A5:3 A5:1 C6:4 B5:2 A5:2 G5:4", "G5:2 G5:2 A5:2 G5:2 E5:4 F5:2 E5:2", "D5:2 E5:2 G5:2 E5:2 D5:2 C5:2 C5:4",
  "E5:2 G5:2 A5:2 C6:2 A5:2 G5:2 E5:2 G5:2", "A5:2 G5:2 E5:2 G5:2 A5:2 G5:2 E5:2 D5:2", "E5:3 G5:1 A5:4 G5:2 E5:2 D5:2 C5:2", "D5:2 E5:2 G5:4 E5:2 D5:2 C5:4"];
const SUNG = {tokens: TOKENS, gate: 0.95, vel: 0.62};
const toBeats = notes => notes.map(n => ({beat: n.tick / TICKS_PER_BEAT, dur: n.dur / TICKS_PER_BEAT, pitch: n.pitch, vel: n.vel, lyric: n.lyric, ph: n.ph}));
const shiftBeats = (notes, bars) => notes.map(n => ({...n, beat: n.beat + bars * BAR}));

const verseOne = toBeats(sing(VOCAL, WORDS.verseOne, SUNG)), verseTwo = toBeats(sing(VOCAL, WORDS.verseTwo, SUNG));
const harmony = toBeats(diatonicShift(sing(VOCAL, WORDS.verseTwo, {...SUNG, vel: 0.5}), pitch("C4"), -2));
const lead = [...shiftBeats(verseOne, INTRO), ...shiftBeats(verseTwo, INTRO + VERSE)];

/** One chord a bar for each verse: [bass root, quality] (the seventh bar is split: Dm7 then Gsus4). */
const BARS = [["C3", "maj"], ["A2", "min7"], ["F2", "add9"], ["C3", "add9"], ["F2", "maj7"], ["A2", "min7"], ["D3", "min7"], ["C3", "maj"]];
const verseChords = start => BARS.flatMap(([root, quality], i) => {
  const bar = start + i;
  const notes = [{root, quality, bar, beat: 0, beats: BAR}];
  return i === 6 ? [{root, quality, bar, beat: 0, beats: 2}, {root: "G2", quality: "sus4", bar, beat: 2, beats: 2}] : notes;
});
const chords = [...verseChords(INTRO), ...verseChords(INTRO + VERSE), {root: "C3", quality: "maj7", bar: INTRO + 2 * VERSE, beat: 0, beats: OUTRO * BAR}];

/** Piano: a broken chord every bar (root, fifth, octave, third: slow eighths), softer in the second verse. */
const piano = chords.flatMap(({root, quality, bar, beat, beats}) => {
  const [r, third, fifth] = chord(root, quality), vel = bar < INTRO + VERSE ? 0.3 : 0.26;
  const order = [r, fifth + 12, r + 12, third + 12], eighths = Math.floor(beats / 0.5);
  return Array.from({length: eighths}, (_, k) => ({beat: at(bar, beat + k * 0.5), dur: 1.5, pitch: order[k % order.length] + (k >= order.length ? 12 : 0), vel: vel * (k % 2 ? 0.8 : 1)}));
});

/** Strings: the chord held under the verses, voice-led. */
const strings = (() => {
  let previous = chord("C4", "maj");
  return chords.filter(c => c.bar >= INTRO).flatMap(({root, quality, bar, beat, beats}) => {
    const tones = voiceLead(previous, chord(root, quality).map(p => p + 24));
    previous = tones;
    return roll(at(bar, beat), tones, beats + 0.5, 0.3, 0.26);
  });
})();

/** Harp: a rising run at the end of every second bar in verse two. */
const harp = Array.from({length: VERSE / 2}, (_, k) => roll(at(INTRO + VERSE + 2 * k + 1, 3), [pitch("C5"), pitch("E5"), pitch("G5"), pitch("C6")], 3, 0.25, 0.3)).flat();

/** The music-box tune of the intro and the outro: E G A G, then a rest. */
const TUNE = [["E5", 0, 1.5], ["G5", 2, 1.5], ["A5", 4, 1.5], ["G5", 6, 2]];
const box = [...line(at(0), TUNE, 0.4), ...line(at(INTRO + 2 * VERSE), TUNE, 0.34)];

export const SONG = validateSong({
  id: "town/lullaby-for-the-long-night", title: "Lullaby for the Long Night", theme: "town", pool: "night", moods: ["night", "dusk"], room: "chamber",
  bpm: 60, beatsPerBar: BAR, key: {tonic: "C", mode: "major"},
  form: [{name: "intro", beat: 0, bars: INTRO}, {name: "verse one", beat: at(INTRO), bars: VERSE}, {name: "verse two", beat: at(INTRO + VERSE), bars: VERSE}, {name: "outro", beat: at(INTRO + 2 * VERSE), bars: OUTRO}],
  tracks: [
    {name: "Lead voice", instrument: "voice", pan: 0, level: 0, reverb: 0.3, notes: lead},
    {name: "Harmony voice", instrument: "voice", pan: 0.25, level: -4, reverb: 0.35, notes: shiftBeats(harmony, INTRO + VERSE)},
    {name: "Piano", instrument: "piano", pan: -0.15, level: -4, reverb: 0.4, notes: humanize(piano, {seed: 21, timing: 0.04, vel: 0.12, length: 0.05, rubato: 0.03})},
    {name: "Strings", instrument: "slow-strings", pan: 0, level: -9, reverb: 0.5, notes: humanize(strings, {seed: 22, timing: 0.03, vel: 0.08, length: 0.02, rubato: 0})},
    {name: "Harp", instrument: "harp", pan: 0.3, level: -6, reverb: 0.5, notes: humanize(harp, {seed: 23, timing: 0.03, vel: 0.1, length: 0.04, rubato: 0})},
    {name: "Music box", instrument: "music-box", pan: -0.3, level: -5, reverb: 0.55, notes: box},
  ],
});
