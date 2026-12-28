/**
 * Helpers shared by the sung folk songs (town/harvest-home, meadow/long-road, town/plaza-dance): bar arithmetic, the conversion of sing() notes (ticks) to schema notes (beats),
 * a bass-and-chord guitar pattern, a voice-led held pad. All pure; times are in beats, a bar is 4 beats.
 */
import {chord, voiceLead, roll} from "./author.js";

export const BAR = 4;
const TICKS_PER_BEAT = 96;

/**
 * Pure function. The beat at which a bar starts.
 *
 * @example at(2, 1) // 9
 */
export const at = (bar, beat = 0) => bar * BAR + beat;

/**
 * Pure function. Notes of sing() ({tick, dur} in ticks) as schema notes ({beat, dur} in beats, with their lyric and phonemes).
 *
 * @example toBeats([{tick: 96, dur: 48, pitch: 60, vel: 0.6, lyric: "la", ph: ["L", "AA"]}]) // [{beat: 1, dur: 0.5, pitch: 60, vel: 0.6, lyric: "la", ph: ["L", "AA"]}]
 */
export const toBeats = notes => notes.map(n => ({beat: n.tick / TICKS_PER_BEAT, dur: n.dur / TICKS_PER_BEAT, pitch: n.pitch, vel: n.vel, lyric: n.lyric, ph: n.ph}));

/**
 * Pure function. Notes moved later by a number of bars.
 *
 * @example shiftBeats([{beat: 1, dur: 1}], 2) // [{beat: 9, dur: 1}]
 */
export const shiftBeats = (notes, bars) => notes.map(n => ({...n, beat: n.beat + bars * BAR}));

/**
 * Pure function. One chord per bar from [root, quality] pairs ("D3", "min7"); a 4-item entry [root, quality, root2, quality2] splits the bar in two halves.
 *
 * @example barChords(2, [["G2", "maj"], ["C3", "maj", "D3", "maj"]]).map(c => [c.bar, c.beat, c.beats, c.root]) // [[2, 0, 4, "G2"], [3, 0, 2, "C3"], [3, 2, 2, "D3"]]
 */
export const barChords = (startBar, list) => list.flatMap(([root, quality, root2, quality2], i) => root2
  ? [{root, quality, bar: startBar + i, beat: 0, beats: 2}, {root: root2, quality: quality2, bar: startBar + i, beat: 2, beats: 2}]
  : [{root, quality, bar: startBar + i, beat: 0, beats: BAR}]);

/**
 * Pure function. A "boom-chick" for a guitar or an accordion: the chords' bass note on beats 1 and 3 (root, then fifth), the two upper chord tones an octave up on beats 2 and 4.
 *
 * @param {{root: string, quality: string, bar: number, beat: number, beats: number}[]} chords
 * @param {{vel: number, step?: number}} how - `step` is the beats between pulses (1 = quarter notes)
 * @returns {{beat: number, dur: number, pitch: number, vel: number}[]}
 * @example boomChick([{root: "G2", quality: "maj", bar: 0, beat: 0, beats: 2}], {vel: 0.4}).map(n => [n.beat, n.pitch]) // [[0, 43], [1, 59], [1.06, 62]]
 */
export const boomChick = (chords, {vel, step = 1}) => chords.flatMap(({root, quality, bar, beat, beats}) => {
  const [r, third, fifth] = chord(root, quality);
  return Array.from({length: Math.floor(beats / step)}, (_, k) => {
    const start = at(bar, beat + k * step);
    return k % 2 === 0 ? [{beat: start, dur: step * 1.8, pitch: k % 4 === 0 ? r : fifth, vel}]
      : roll(start, [third + 12, fifth + 12], step * 0.9, 0.06, vel * 0.8);
  }).flat();
});

/**
 * Pure function. A held pad: each chord as three voice-led notes (root, third-ish, fifth), rolled, held for the chord's length.
 *
 * @param {{root: string, quality: string, bar: number, beat: number, beats: number}[]} chords
 * @param {{from: number[], octave: number, vel: number, spread?: number}} how - `from` is the chord before the first (its pitches); `octave` is added to each chord's notes
 * @returns {{beat: number, dur: number, pitch: number, vel: number}[]}
 * @example heldPad([{root: "G2", quality: "maj", bar: 0, beat: 0, beats: 4}], {from: [55, 59, 62], octave: 12, vel: 0.3}).map(n => n.pitch) // [55, 59, 62]
 */
export const heldPad = (chords, {from, octave, vel, spread = 0.3}) => {
  let previous = from;
  return chords.flatMap(({root, quality, bar, beat, beats}) => {
    const tones = voiceLead(previous, chord(root, quality).slice(0, 3).map(p => p + octave));
    previous = tones;
    return roll(at(bar, beat), tones, beats + 0.4, spread, vel);
  });
};

