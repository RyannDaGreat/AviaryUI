/**
 * "Home with the Gold": an original sung harvest song for the town's farms (about 77 seconds). G major, 84 BPM, a work-song lilt (a long-short pulse in the tune and a boom-chick
 * in the guitar). Form (bars of 4 beats): intro 2, verse one 8, refrain 4, verse two 8, refrain 4, outro 1. The Penguin Voice sings; a nylon guitar plays the boom-chick, an
 * accordion holds the chords in the refrains, a piano adds low notes in verse two, a fiddle plays the intro tune and, an octave above the voice, the second refrain.
 * Original melody and words (harvest-home_words.js); not a cover of any song.
 */
import {sing} from "../../../../../../beats/src/demos/sing.js";
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";
import {at, barChords, boomChick, heldPad, shiftBeats, toBeats} from "../folk_kit.js";
import {WORDS} from "./harvest-home_words.js";
import {TOKENS} from "./harvest-home_tokens.js";

const INTRO = 2, VERSE = 8, REFRAIN = 4, OUTRO = 1;
const V1 = at(INTRO) / 4, R1 = V1 + VERSE, V2 = R1 + REFRAIN, R2 = V2 + VERSE, END = R2 + REFRAIN;
/** The tune in Beats pitch names (C5 = MIDI 60), 16 steps (a sixteenth each) to the bar. */
const VERSE_TUNE = ["D5:2 G5:2 G5:3 B5:1 A5:2 G5:2 G5:4", "A5:2 B5:2 D6:4 A5:2 G5:2 E5:4", "B5:2 B5:2 D6:2 B5:2 A5:2 G5:2 A5:2 B5:2", "D5:2 G5:2 A5:2 B5:2 D6:2 G5:6",
  "E5:3 G5:1 B5:4 A5:2 G5:2 E5:4", "C6:3 B5:1 A5:4 G5:2 A5:2 B5:4", "A5:2 A5:2 B5:2 A5:2 F#5:4 A5:4", "D5:4 G5:4 G5:8"];
const REFRAIN_TUNE = ["G5:2 B5:2 D6:4 B5:2 A5:6", "C6:2 B5:2 A5:4 G5:2 A5:2 B5:4", "A5:2 B5:2 D6:4 B5:2 A5:2 F#5:4", "G5:3 A5:1 B5:4 G5:8"];
const SUNG = {tokens: TOKENS, gate: 0.95, vel: 0.62};
const sung = (tune, words, bar) => shiftBeats(toBeats(sing(tune, words, SUNG)), bar);
const refrainOne = sung(REFRAIN_TUNE, WORDS.refrain, R1), refrainTwo = sung(REFRAIN_TUNE, WORDS.refrain, R2);
const lead = [...sung(VERSE_TUNE, WORDS.verseOne, V1), ...refrainOne, ...sung(VERSE_TUNE, WORDS.verseTwo, V2), ...refrainTwo];

/** Chords: [bass root, quality]; the verse is G G C G, Em C D G, the refrain G C D G. */
const VERSE_CHORDS = [["G2", "maj"], ["G2", "add9"], ["C3", "maj"], ["G2", "maj"], ["E2", "min7"], ["C3", "add9"], ["D3", "maj", "D3", "sus4"], ["G2", "maj"]];
const REFRAIN_CHORDS = [["G2", "maj"], ["C3", "maj"], ["D3", "maj"], ["G2", "add9"]];
const INTRO_CHORDS = [["G2", "maj"], ["D3", "sus4", "D3", "maj"]];
const chords = [...barChords(0, INTRO_CHORDS), ...barChords(V1, VERSE_CHORDS), ...barChords(R1, REFRAIN_CHORDS), ...barChords(V2, VERSE_CHORDS), ...barChords(R2, REFRAIN_CHORDS),
  {root: "G2", quality: "add9", bar: END, beat: 0, beats: 4}];
const inRange = (from, to) => c => c.bar >= from && c.bar < to;

/** Guitar: the boom-chick, a little softer in the verses than in the refrains. */
const guitar = [...boomChick(chords.filter(inRange(0, R1)), {vel: 0.34}), ...boomChick(chords.filter(inRange(R1, V2)), {vel: 0.4}),
  ...boomChick(chords.filter(inRange(V2, R2)), {vel: 0.34}), ...boomChick(chords.filter(inRange(R2, END + 1)), {vel: 0.42})];
/** Accordion: the held chord in both refrains only. */
const accordion = heldPad([...chords.filter(inRange(R1, V2)), ...chords.filter(inRange(R2, END + 1))], {from: [55, 59, 62], octave: 12, vel: 0.27});
/** Piano: the bass root and the fifth above it, once a bar, in verse two and the second refrain. */
const piano = chords.filter(inRange(V2, END + 1)).flatMap(({root, quality, bar, beat, beats}) => [{beat: at(bar, beat), dur: beats, pitch: pitch(root), vel: 0.3}, {beat: at(bar, beat) + 0.1, dur: beats, pitch: pitch(root) + 7, vel: 0.24}]);
/** Fiddle: the intro tune (G A B D, then B A G), a tag after verse one's last bar, the second refrain an octave above the voice, a last long G. */
const TUNE = [["B4", 0, 1], ["D5", 1, 1], ["G5", 2, 2], ["A5", 4, 1.5], ["G5", 5.5, 0.5], ["E5", 6, 1], ["D5", 7, 1]];
const fiddle = [...line(0, TUNE, 0.4), ...line(at(V2) - 2, [["D5", 0, 0.5], ["G5", 0.5, 1.5]], 0.34),
  ...refrainTwo.map(({beat, dur, pitch: p, vel}) => ({beat, dur, pitch: p + 12, vel: vel * 0.42})), ...line(at(END), [["G5", 0, 5]], 0.3)];

export const SONG = validateSong({
  id: "town/harvest-home", title: "Home with the Gold", theme: "town", pool: "day", moods: ["day", "festive"], room: "chamber",
  bpm: 84, beatsPerBar: 4, key: {tonic: "G", mode: "major"},
  form: [{name: "intro", beat: 0, bars: INTRO}, {name: "verse one", beat: at(V1), bars: VERSE}, {name: "refrain", beat: at(R1), bars: REFRAIN}, {name: "verse two", beat: at(V2), bars: VERSE},
    {name: "refrain", beat: at(R2), bars: REFRAIN}, {name: "outro", beat: at(END), bars: OUTRO}],
  tracks: [
    {name: "Lead voice", instrument: "voice", pan: 0, level: 0, reverb: 0.3, notes: lead},
    {name: "Nylon guitar", instrument: "nylon-guitar", pan: -0.25, level: -5, reverb: 0.35, notes: humanize(guitar, {seed: 41, timing: 0.035, vel: 0.1, length: 0.05, rubato: 0.02})},
    {name: "Accordion", instrument: "accordion", pan: 0.2, level: -8, reverb: 0.45, notes: humanize(accordion, {seed: 42, timing: 0.03, vel: 0.08, length: 0.02, rubato: 0})},
    {name: "Piano", instrument: "piano", pan: -0.1, level: -6, reverb: 0.4, notes: humanize(piano, {seed: 43, timing: 0.04, vel: 0.12, length: 0.04, rubato: 0.02})},
    {name: "Fiddle", instrument: "fiddle", pan: 0.3, level: -6, reverb: 0.45, notes: humanize(fiddle, {seed: 44, timing: 0.04, vel: 0.1, length: 0.04, rubato: 0.02})},
  ],
});
