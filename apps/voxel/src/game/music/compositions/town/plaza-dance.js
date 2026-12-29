/**
 * "Lanterns in the Square": an original sung festival dance for city plazas (about 65 seconds). F major, 104 BPM, a bouncing 4/4 with a dotted (long-short) swing in the tune.
 * Form (bars of 4 beats): intro 2, verse one 8, refrain 4, verse two 8, refrain 4 (with a harmony voice a third below), outro 2. The Penguin Voice sings; an accordion plays
 * the oom-pah (bass note, then chord), a pizzicato bass walks, a nylon guitar strums the offbeats, a fiddle plays the intro tune and quick turns between the lines. No percussion.
 * Original melody and words (plaza-dance_words.js); not a cover of any song.
 */
import {sing, diatonicShift} from "../../../../../../beats/src/demos/sing.js";
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line} from "../author.js";
import {at, barChords, boomChick, heldPad, shiftBeats, toBeats} from "../folk_kit.js";
import {WORDS} from "./plaza-dance_words.js";
import {TOKENS} from "./plaza-dance_tokens.js";

const INTRO = 2, VERSE = 8, REFRAIN = 4, OUTRO = 2;
const V1 = INTRO, R1 = V1 + VERSE, V2 = R1 + REFRAIN, R2 = V2 + VERSE, END = R2 + REFRAIN;
/** The tune in Beats pitch names (C5 = MIDI 60), 16 steps (a sixteenth each) to the bar. */
const VERSE_TUNE = ["F5:3 A5:1 C6:3 A5:1 F5:4 C5:4", "A5:3 C6:1 D6:4 C6:2 A5:2 G5:4", "Bb5:3 D6:1 F6:3 D6:1 Bb5:4 D6:4", "C6:2 A5:2 F5:4 A5:4 F5:4",
  "D6:3 C6:1 A5:3 C6:1 D6:4 F6:4", "G5:3 Bb5:1 D6:3 Bb5:1 G5:4 Bb5:4", "G5:2 C6:2 E6:4 D6:2 C6:2 Bb5:4", "A5:2 C6:2 A5:4 F5:8"];
const REFRAIN_TUNE = ["F6:3 E6:1 C6:4 A5:3 C6:1 F6:4", "D6:2 C6:2 Bb5:4 A5:2 Bb5:2 D6:4", "E6:2 D6:2 C6:4 G5:2 C6:2 D6:4", "C6:2 A5:2 F5:4 F5:8"];
const SUNG = {tokens: TOKENS, gate: 0.95, vel: 0.62};
const sung = (tune, words, bar, options = {}) => shiftBeats(toBeats(sing(tune, words, {...SUNG, ...options})), bar);
const refrainTwo = sung(REFRAIN_TUNE, WORDS.refrain, R2);
const lead = [...sung(VERSE_TUNE, WORDS.verseOne, V1), ...sung(REFRAIN_TUNE, WORDS.refrain, R1), ...sung(VERSE_TUNE, WORDS.verseTwo, V2), ...refrainTwo];
/** The harmony voice: the second refrain a third below the lead, a little softer. */
const harmony = shiftBeats(toBeats(diatonicShift(sing(REFRAIN_TUNE, WORDS.refrain, {...SUNG, vel: 0.5}), pitch("F4"), -2)), R2);

/** Chords: [bass root, quality]; the verse is F F Bb F, Dm Gm C F, the refrain F Bb C F. */
const VERSE_CHORDS = [["F2", "maj"], ["F2", "add9"], ["Bb2", "maj"], ["F2", "maj"], ["D3", "min"], ["G2", "min7"], ["C3", "maj", "C3", "sus4"], ["F2", "maj"]];
const REFRAIN_CHORDS = [["F2", "maj"], ["Bb2", "maj"], ["C3", "maj"], ["F2", "add9"]];
const chords = [...barChords(0, [["F2", "maj"], ["C3", "sus4", "C3", "maj"]]), ...barChords(V1, VERSE_CHORDS), ...barChords(R1, REFRAIN_CHORDS), ...barChords(V2, VERSE_CHORDS),
  ...barChords(R2, REFRAIN_CHORDS), {root: "F2", quality: "add9", bar: END, beat: 0, beats: 8}];
const inRange = (from, to) => c => c.bar >= from && c.bar < to;
const refrainChords = chords.filter(c => inRange(R1, V2)(c) || inRange(R2, END)(c));

/** Accordion: the oom-pah (bass, chord, fifth, chord) throughout, an octave above the guitar's own bass, softer in the verses. */
const accordion = [...boomChick(chords.filter(c => !refrainChords.includes(c) && c.bar < END), {vel: 0.3}), ...boomChick(refrainChords, {vel: 0.38}),
  ...heldPad(chords.filter(c => c.bar >= END), {from: [53, 57, 60], octave: 12, vel: 0.26})];
/** Pizzicato: a walking bass of quarter notes (root, fifth, root an octave up, fifth), no walk in the intro's first bar. */
const pizzicato = chords.filter(c => c.bar < END).flatMap(({root, quality, bar, beat, beats}) => {
  const [r, , fifth] = chord(root, quality), walk = [r, fifth, r + 12, fifth];
  return Array.from({length: Math.floor(beats)}, (_, k) => ({beat: at(bar, beat + k), dur: 0.5, pitch: walk[k % 4], vel: k % 2 ? 0.3 : 0.38}));
});
/** Guitar: the offbeat strum (a two-note chord on the "and" of 2 and 4), in the refrains only. */
const guitar = refrainChords.flatMap(({root, quality, bar, beat, beats}) => {
  const [, third, fifth] = chord(root, quality);
  return Array.from({length: Math.floor(beats / 2)}, (_, k) => [third + 12, fifth + 12].map((p, i) => ({beat: at(bar, beat + 1.5 + 2 * k) + i * 0.05, dur: 0.4, pitch: p, vel: 0.26})))
    .flat();
});
/** Fiddle: the intro tune (F A C, then D C A, F), quick turns at the end of verse lines (every fourth bar), and a long last F. */
const TUNE = [["F5", 0, 0.75], ["A5", 0.75, 0.25], ["C6", 1, 1], ["D6", 2, 0.75], ["C6", 2.75, 0.25], ["A5", 3, 1], ["F5", 4, 1.5], ["G5", 5.5, 0.5], ["A5", 6, 2]];
const TURN = [["C6", 0, 0.5], ["D6", 0.5, 0.5], ["C6", 1, 0.5], ["A5", 1.5, 0.5]];
const fiddle = [...line(0, TUNE, 0.42), ...[V1, V2].flatMap(v => [3, 7].map(k => line(at(v + k, 3.5), [["A5", 0, 0.25], ["C6", 0.25, 0.25]], 0.3)).flat()),
  ...[R1, R2].flatMap(r => line(at(r + 3, 2), TURN, 0.3)), ...line(at(END), [["F5", 0, 7]], 0.3)];

export const SONG = validateSong({
  id: "town/plaza-dance", title: "Lanterns in the Square", theme: "town", pool: "day", moods: ["day", "dusk", "festive"], room: "chamber",
  bpm: 104, beatsPerBar: 4, key: {tonic: "F", mode: "major"},
  form: [{name: "intro", beat: 0, bars: INTRO}, {name: "verse one", beat: at(V1), bars: VERSE}, {name: "refrain", beat: at(R1), bars: REFRAIN}, {name: "verse two", beat: at(V2), bars: VERSE},
    {name: "refrain with harmony", beat: at(R2), bars: REFRAIN}, {name: "outro", beat: at(END), bars: OUTRO}],
  tracks: [
    {name: "Lead voice", instrument: "voice", pan: 0, level: 0, reverb: 0.3, notes: lead},
    {name: "Harmony voice", instrument: "voice", pan: 0.25, level: -4, reverb: 0.35, notes: harmony},
    {name: "Accordion", instrument: "accordion", pan: 0.2, level: -7, reverb: 0.4, notes: humanize(accordion, {seed: 61, timing: 0.03, vel: 0.1, length: 0.04, rubato: 0.02})},
    {name: "Pizzicato", instrument: "pizzicato", pan: -0.2, level: -6, reverb: 0.3, notes: humanize(pizzicato, {seed: 62, timing: 0.03, vel: 0.1, length: 0.05, rubato: 0.02})},
    {name: "Nylon guitar", instrument: "nylon-guitar", pan: -0.35, level: -8, reverb: 0.35, notes: humanize(guitar, {seed: 63, timing: 0.03, vel: 0.1, length: 0.05, rubato: 0.02})},
    {name: "Fiddle", instrument: "fiddle", pan: 0.3, level: -6, reverb: 0.45, notes: humanize(fiddle, {seed: 64, timing: 0.03, vel: 0.1, length: 0.04, rubato: 0.02})},
  ],
});
