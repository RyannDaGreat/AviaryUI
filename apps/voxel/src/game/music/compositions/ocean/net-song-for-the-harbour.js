/**
 * "Net Song for the Harbour": an original work song for the harbour at day (about 70 seconds). D mixolydian, 96 BPM, a steady heave-ho pulse. Three verses of eight bars:
 * a leader sings two bars, the crowd answers two bars (the refrain), twice in every verse; in the last verse the crowd is doubled a fifth above. Accordion, fiddle, a low drone,
 * a bass and a soft timpani under it. Original melody and original words (net-song-for-the-harbour_words.js); it is not a cover of any song.
 *
 * Form (bars of 4 beats): intro 2, verse one 8, verse two 8, verse three 8, outro 2.
 */
import {melody} from "../../../../../../beats/src/demos/compose.js";
import {sing} from "../../../../../../beats/src/demos/sing.js";
import {pitch, validateSong} from "../schema.js";
import {humanize, line} from "../author.js";
import {WORDS} from "./net-song-for-the-harbour_words.js";
import {TOKENS} from "./net-song-for-the-harbour_tokens.js";

const BAR = 4, TICKS_PER_BEAT = 96, INTRO = 2, VERSE = 8, OUTRO = 2, FIFTH = 7;
const at = (bar, beat = 0) => bar * BAR + beat;
const verseBar = verse => INTRO + verse * VERSE;
const toBeats = notes => notes.map(n => ({beat: n.tick / TICKS_PER_BEAT, dur: n.dur / TICKS_PER_BEAT, pitch: n.pitch, vel: n.vel, lyric: n.lyric, ph: n.ph}));
/** Beats pitch names count C5 = MIDI 60: the tunes are written in them and kept as MIDI numbers. Sings `words` (one text per bar) over `tunes` starting at bar `bar`. */
const sungAt = (bar, tunes, words, vel) => toBeats(sing(tunes, words, {tokens: TOKENS, gate: 0.88, vel, offset: bar * BAR * TICKS_PER_BEAT}));
const up = notes => notes.map(n => ({...n, pitch: n.pitch + FIFTH}));

/** The leader's two lines of each verse (two bars each); verse three climbs on the first line. */
const LEADER = [
  [["G5:4 A5:4 B5:4 A5:4", "G5:4 E5:4 D5:4 E5:4"], ["D5:4 G5:4 A5:2 B5:2 C6:4", "B5:4 A5:4 G5:4 A5:4"]],
  [["G5:4 A5:4 B5:4 B5:4", "G5:4 E5:4 D5:4 E5:4"], ["D5:4 G5:4 A5:2 B5:2 C6:4", "B5:4 A5:4 G5:4 A5:4"]],
  [["B5:4 A5:4 B5:4 D6:4", "G5:4 E5:4 D5:4 E5:4"], ["D5:4 G5:4 A5:2 B5:2 D6:4", "B5:4 A5:4 G5:4 A5:4"]],
];
const LEADER_WORDS = [WORDS.leaderOne, WORDS.leaderTwo, WORDS.leaderThree];
/** The crowd's answer (two bars), the same in every verse except the last word of the second answer. */
const CROWD = ["D5:4 D5:4 G5:4 G5:4", "A5:4 G5:4 E5:2 E5:2 D5:4"];
const CROWD_WORDS = [WORDS.crowdA, WORDS.crowdB];

const leader = [], crowd = [], crowdFifth = [];
for (let v = 0; v < 3; v++) {
  for (let l = 0; l < 2; l++) {
    const start = verseBar(v) + l * 4;
    leader.push(...sungAt(start, LEADER[v][l], LEADER_WORDS[v].slice(l * 2, l * 2 + 2), 0.62));
    const answer = sungAt(start + 2, CROWD, CROWD_WORDS[l], 0.55);
    crowd.push(...answer);
    if (v === 2) crowdFifth.push(...up(sungAt(start + 2, CROWD, CROWD_WORDS[l], 0.42)));
  }
}

/** Chords of a verse, one per bar: D, C (the flat seventh), G, D, D, G, C, D. Thin voicings under the voice: [accordion chord, bass root, bass fifth]. */
const VOICINGS = {D: [[50, 54, 57], 38, 45], C: [[48, 52, 55], 36, 43], G: [[50, 55, 59], 43, 50]};
const VERSE_CHORDS = ["D", "C", "G", "D", "D", "G", "C", "D"];
const barChords = [...Array.from({length: INTRO}, () => "D"), ...[0, 1, 2].flatMap(() => VERSE_CHORDS), ...Array.from({length: OUTRO}, () => "D")];

/** Accordion: the off-beat chord (beats two and four), the oom-pah of the heave. Starts in the second bar of the intro. */
const accordion = barChords.flatMap((name, bar) => bar < 1 ? [] : [1, 3].map(b => ({beat: at(bar, b), dur: 1.3, pitch: 0, vel: 0.3 - (b === 3 ? 0.03 : 0), chordName: name}))
  .flatMap(({chordName, ...n}) => VOICINGS[chordName][0].map(p => ({...n, pitch: p}))));
/** Bass: root on beat one, fifth on beat three; it comes in with verse two. */
const bass = barChords.flatMap((name, bar) => bar < verseBar(1) ? [] : [{beat: at(bar), dur: 1.6, pitch: VOICINGS[name][1], vel: 0.42}, {beat: at(bar, 2), dur: 1.6, pitch: VOICINGS[name][2], vel: 0.34}]);
/** Drone: the low D held under whole verses (the mixolydian pedal), a fifth added in the last verse. */
const drone = [{beat: 0, dur: at(INTRO + VERSE), pitch: 38, vel: 0.3}, {beat: at(INTRO + VERSE), dur: at(2 * VERSE + OUTRO), pitch: 38, vel: 0.3}, {beat: at(verseBar(2)), dur: at(VERSE + OUTRO), pitch: 45, vel: 0.22}];
/** Timpani: a soft stomp on beats one and three of every crowd bar, and of the whole last verse's leader lines on beat one. */
const timpani = [0, 1, 2].flatMap(v => [0, 1].flatMap(l => [2, 3].flatMap(b => [0, 2].map(beat => ({beat: at(verseBar(v) + l * 4 + b, beat), dur: 1, pitch: beat ? 33 : 38, vel: beat ? 0.26 : 0.34})))));

/** Fiddle: a hook in the intro and the outro (above the voice), short pickups at the end of the leader's second bar in verses two and three, a run into the last refrain. */
const HOOK = [["D5", 0, 1], ["E5", 1, 1], ["G5", 2, 1], ["A5", 3, 1], ["B5", 4, 1.5], ["A5", 5.5, 0.5], ["G5", 6, 2]];
const pickup = bar => line(at(bar, 3), [["E5", 0, 0.5], ["G5", 0.5, 0.5]], 0.34);
const fiddle = [...line(0, HOOK, 0.42), ...line(at(INTRO + 3 * VERSE), HOOK, 0.36),
  ...[1, 2].flatMap(v => [1, 5].map(b => pickup(verseBar(v) + b)).flat()),
  ...line(at(verseBar(2) + 7, 2), [["D5", 0, 0.5], ["E5", 0.5, 0.5], ["G5", 1, 0.5], ["A5", 1.5, 0.5]], 0.4)];

export const SONG = validateSong({
  id: "ocean/net-song-for-the-harbour", title: "Net Song for the Harbour", theme: "ocean", pool: "day", moods: ["day"], room: "hall",
  bpm: 96, beatsPerBar: BAR, key: {tonic: "D", mode: "mixolydian"},
  form: [{name: "intro", beat: 0, bars: INTRO}, {name: "verse one", beat: at(verseBar(0)), bars: VERSE}, {name: "verse two", beat: at(verseBar(1)), bars: VERSE},
    {name: "verse three", beat: at(verseBar(2)), bars: VERSE}, {name: "outro", beat: at(INTRO + 3 * VERSE), bars: OUTRO}],
  tracks: [
    {name: "Leader", instrument: "voice", pan: -0.05, level: 0, reverb: 0.3, notes: leader},
    {name: "Crowd", instrument: "voice", pan: 0.15, level: -2, reverb: 0.35, notes: crowd},
    {name: "Crowd a fifth above", instrument: "voice", pan: 0.3, level: -6, reverb: 0.4, notes: crowdFifth},
    {name: "Accordion", instrument: "accordion", pan: -0.25, level: -7, reverb: 0.35, notes: humanize(accordion, {seed: 31, timing: 0.03, vel: 0.1, length: 0.05, rubato: 0.02})},
    {name: "Fiddle", instrument: "fiddle", pan: 0.3, level: -6, reverb: 0.4, notes: humanize(fiddle, {seed: 32, timing: 0.03, vel: 0.1, length: 0.04, rubato: 0})},
    {name: "Bass", instrument: "acoustic-bass", pan: 0, level: -5, reverb: 0.2, notes: humanize(bass, {seed: 33, timing: 0.02, vel: 0.08, length: 0.05, rubato: 0.02})},
    {name: "Drone", instrument: "contrabass", pan: 0, level: -9, reverb: 0.4, notes: drone},
    {name: "Timpani", instrument: "timpani", pan: 0, level: -9, reverb: 0.45, notes: humanize(timpani, {seed: 34, timing: 0.03, vel: 0.1, length: 0, rubato: 0})},
  ],
});
