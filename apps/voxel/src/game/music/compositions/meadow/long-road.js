/**
 * "One More Hill": an original sung travelling song for the roads (about 75 seconds). D major, 90 BPM, a steady walking pulse. Form (bars of 4 beats): intro 2, verse one 8,
 * refrain 4, verse two 8, refrain 4, outro 2. The Penguin Voice sings; a nylon guitar walks (a bass line in quarter notes with a chord tone between), a light piano plays two-note
 * answers high above the voice in the refrains, a fiddle plays the intro tune and a held line in verse two. Original melody and words (long-road_words.js); not a cover of any song.
 */
import {sing} from "../../../../../../beats/src/demos/sing.js";
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line} from "../author.js";
import {at, barChords, heldPad, shiftBeats, toBeats} from "../folk_kit.js";
import {WORDS} from "./long-road_words.js";
import {TOKENS} from "./long-road_tokens.js";

const INTRO = 2, VERSE = 8, REFRAIN = 4, OUTRO = 2;
const V1 = INTRO, R1 = V1 + VERSE, V2 = R1 + REFRAIN, R2 = V2 + VERSE, END = R2 + REFRAIN;
/** The tune in Beats pitch names (C5 = MIDI 60), 16 steps (a sixteenth each) to the bar. */
const VERSE_TUNE = ["D5:2 F#5:2 A5:4 A5:2 F#5:2 D5:4", "E5:2 F#5:2 A5:2 B5:2 A5:4 F#5:4", "G5:2 B5:2 D6:4 B5:2 A5:2 G5:4", "F#5:2 A5:2 A5:4 F#5:4 D5:4",
  "D6:2 B5:2 A5:4 F#5:2 A5:2 B5:4", "G5:2 A5:2 B5:4 A5:2 G5:2 F#5:4", "E5:2 F#5:2 G5:2 A5:2 B5:4 A5:4", "A5:4 F#5:4 A5:2 D5:6"];
const REFRAIN_TUNE = ["D6:2 D6:2 B5:4 G5:2 B5:2 D6:4", "A5:2 A5:2 F#5:4 A5:2 B5:2 A5:4", "E5:2 F#5:2 A5:4 B5:2 A5:2 E5:4", "F#5:2 A5:2 A5:4 D5:8"];
const SUNG = {tokens: TOKENS, gate: 0.95, vel: 0.62};
const sung = (tune, words, bar) => shiftBeats(toBeats(sing(tune, words, SUNG)), bar);
const lead = [...sung(VERSE_TUNE, WORDS.verseOne, V1), ...sung(REFRAIN_TUNE, WORDS.refrain, R1), ...sung(VERSE_TUNE, WORDS.verseTwo, V2), ...sung(REFRAIN_TUNE, WORDS.refrain, R2)];

/** Chords: [bass root, quality]; the verse is D D G D, Bm G A D, the refrain G D A D. */
const VERSE_CHORDS = [["D3", "maj"], ["D3", "add9"], ["G2", "maj"], ["D3", "maj"], ["B2", "min7"], ["G2", "add9"], ["A2", "sus4", "A2", "maj"], ["D3", "maj"]];
const REFRAIN_CHORDS = [["G2", "maj"], ["D3", "maj"], ["A2", "maj"], ["D3", "add9"]];
const chords = [...barChords(0, [["D3", "maj"], ["A2", "sus4", "A2", "maj"]]), ...barChords(V1, VERSE_CHORDS), ...barChords(R1, REFRAIN_CHORDS), ...barChords(V2, VERSE_CHORDS),
  ...barChords(R2, REFRAIN_CHORDS), {root: "D3", quality: "add9", bar: END, beat: 0, beats: 8}];
const inRange = (from, to) => c => c.bar >= from && c.bar < to;

/** Guitar: a walking bass in quarter notes (root, third, fifth, third) an octave under the chord, a soft chord tone on the offbeats of the refrains. */
const guitar = chords.flatMap(({root, quality, bar, beat, beats}) => {
  const [r, third, fifth] = chord(root, quality), walk = [r, third, fifth, third], refrain = bar >= R1 && bar < V2 || bar >= R2;
  return Array.from({length: Math.floor(beats)}, (_, k) => ({beat: at(bar, beat + k), dur: 0.9, pitch: walk[k % 4], vel: k % 2 ? 0.28 : 0.36}))
    .concat(refrain ? [{beat: at(bar, beat + 0.5), dur: 0.5, pitch: fifth + 12, vel: 0.22}] : []);
});
/** Piano: the chord held softly under the verses (two notes), and in the refrains a high two-note answer after the chord. */
const piano = [...heldPad(chords.filter(inRange(V1, R1)), {from: [55, 59], octave: 12, vel: 0.2, spread: 0.2}).filter((_, i) => i % 3 !== 2),
  ...heldPad(chords.filter(inRange(V2, R2)), {from: [55, 59], octave: 12, vel: 0.2, spread: 0.2}).filter((_, i) => i % 3 !== 2),
  ...[R1, R2].flatMap(r => [2, 3].map(k => ({beat: at(r + k, 3), dur: 1, pitch: pitch("F#6"), vel: 0.26})))];
/** Fiddle: the intro tune (D F# A, then B A F#, D), a tag at the end of each refrain, a held third above the chord in verse two, a last long D. */
const TUNE = [["D5", 0, 1], ["F#5", 1, 1], ["A5", 2, 2], ["B5", 4, 1.5], ["A5", 5.5, 0.5], ["F#5", 6, 2]];
const fiddle = [...line(0, TUNE, 0.4), ...[R1, R2].flatMap(r => line(at(r + 3), [["F#5", 2, 0.5], ["A5", 2.5, 1.5]], 0.32)),
  ...heldPad(chords.filter(inRange(V2 + 4, R2)), {from: [62, 66, 69], octave: 24, vel: 0.2, spread: 0}).filter((_, i) => i % 3 === 1), ...line(at(END), [["D5", 0, 8]], 0.3)];

export const SONG = validateSong({
  id: "meadow/long-road", title: "One More Hill", theme: "meadow", pool: "day", moods: ["day", "dawn"], room: "open",
  bpm: 90, beatsPerBar: 4, key: {tonic: "D", mode: "major"},
  form: [{name: "intro", beat: 0, bars: INTRO}, {name: "verse one", beat: at(V1), bars: VERSE}, {name: "refrain", beat: at(R1), bars: REFRAIN}, {name: "verse two", beat: at(V2), bars: VERSE},
    {name: "refrain", beat: at(R2), bars: REFRAIN}, {name: "outro", beat: at(END), bars: OUTRO}],
  tracks: [
    {name: "Lead voice", instrument: "voice", pan: 0, level: 0, reverb: 0.3, notes: lead},
    {name: "Nylon guitar", instrument: "nylon-guitar", pan: -0.25, level: -5, reverb: 0.35, notes: humanize(guitar, {seed: 51, timing: 0.035, vel: 0.1, length: 0.05, rubato: 0.02})},
    {name: "Piano", instrument: "piano", pan: 0.15, level: -7, reverb: 0.45, notes: humanize(piano, {seed: 52, timing: 0.04, vel: 0.12, length: 0.04, rubato: 0.02})},
    {name: "Fiddle", instrument: "fiddle", pan: 0.3, level: -6, reverb: 0.5, notes: humanize(fiddle, {seed: 53, timing: 0.04, vel: 0.1, length: 0.04, rubato: 0.02})},
  ],
});
