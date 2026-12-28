/**
 * "Market Morning": town, day. C major at 100 BPM with a light swing. A walking-style bass (root, fifth, root), a soft kick, rim on two and
 * four and a shaker give a gentle bounce; guitar chops on the off-beats and an electric piano comp over a warm pad; a flute plays a
 * bouncy tune and a music box doubles it in the B part. A breakdown thins to pad, piano and bass; the last eight bars are the intro again
 * (pad filter closing to where the intro opens from), so the loop has no seam.
 *
 * Harmony (one chord per bar): A = Cmaj7 - Am7 - Dm7 - G7 - Em7 - Am7 - Dm7 - G7; B = Fmaj7 - Em7 - Dm7 - G7 - Cmaj7 - Am7 - Fmaj7 - G7sus4.
 */
import {
  SongBuilder, STEP, pitch, hits, melody, slotNotes, humanize, strum, transpose, joinBars,
  voicings, roots, holds, param, automation, rest, place,
} from "../lib.mjs";

export const META = {id: "market-morning", title: "Market Morning", theme: "town", pool: "day"};
export const BPM = 100;
const INTRO = 8, A_PART = 16, B_PART = 16, BREAKDOWN = 8, A_LAST = 8, OUTRO = 8, LOOP = 8;
const DRIFT = 3, STRUM = 3;
/** Chords in half a progression: a layer that enters at bar 5 plays the second half of the progression. */
const HALF_PROG = 4;
/** A fifth above the root, in semitones: the bass answer on beat three. */
const FIFTH = 7;

const PROG_A = [["C", "maj7"], ["A", "min7"], ["D", "min7"], ["G", "dom7"], ["E", "min7"], ["A", "min7"], ["D", "min7"], ["G", "dom7"]];
const PROG_B = [["F", "maj7"], ["E", "min7"], ["D", "min7"], ["G", "dom7"], ["C", "maj7"], ["A", "min7"], ["F", "maj7"], ["G", "7sus4"]];
const TUNE_A = joinBars(["E6:2 G6:2 E6:2 C6:2 -:2 D6:2 E6:4", "C6:2 E6:2 A6:4 G6:2 E6:2 C6:4", "D6:2 F6:2 A6:2 F6:2 D6:4 -:4", "B5:2 D6:2 G6:4 F6:2 D6:2 B5:4",
  "G6:2 E6:2 B5:2 E6:2 G6:6 -:2", "E6:2 C6:2 A5:4 C6:2 E6:2 A6:4", "A6:2 F6:2 D6:4 F6:2 A5:2 D6:4", "D6:4 B5:2 D6:2 G6:8"]);
const TUNE_B = joinBars(["A6:4 F6:4 C6:4 A5:4", "G6:4 E6:4 B5:4 E6:4", "F6:2 A6:2 D6:4 A5:2 D6:2 F6:4", "D6:2 B5:2 G5:4 B5:2 D6:2 G6:4",
  "E6:4 G6:4 E6:4 C6:4", "C6:2 E6:2 A6:4 E6:2 C6:2 A5:4", "F6:4 A6:4 C6:4 F6:4", "G6:2 D6:2 B5:4 D6:2 B5:2 G5:4"]);

const LEVEL = {kick: 0.45, drums: 0.5, bass: 0.34, pad: 0.35, keys: 0.6, guitar: 0.7, flute: 0.8, box: 0.5, reverb: 0.4, delay: 0.25};
const PAD_CLOSED = 2200, PAD_OPEN = 20000;

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, swing: 0.2, reverb: {decay: 2.5, volume: LEVEL.reverb}, delay: {time: "1/8d", feedback: 0.3, volume: LEVEL.delay}});
  const kickBus = s.bus("Kick", {volume: LEVEL.kick, lowCut: 35});
  const drumBus = s.bus("Percussion", {volume: LEVEL.drums, highCut: 9500, reverb: 0.15});
  const bassBus = s.bus("Bass", {volume: LEVEL.bass, lowCut: 30, highCut: 1500, comp: {threshold: -22}});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 120, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.2, depth: 7, mix: 0.3}, pump: kickBus, reverb: 0.3});
  const keysBus = s.bus("Keys", {volume: LEVEL.keys, pan: -0.15, lowCut: 150, chorus: {rate: 0.4, depth: 6, mix: 0.25}, reverb: 0.25});
  const guitarBus = s.bus("Guitar", {volume: LEVEL.guitar, pan: 0.25, lowCut: 200, reverb: 0.25, delay: 0.1});
  const fluteBus = s.bus("Flute", {volume: LEVEL.flute, lowCut: 250, comp: {threshold: -24}, delay: 0.2, reverb: 0.3});
  const boxBus = s.bus("Music box", {volume: LEVEL.box, pan: -0.2, lowCut: 400, delay: 0.25, reverb: 0.3});

  const pad = s.surge("Pad", "Pads/MKS-70 Warm Pad", padBus);
  const keys = s.surge("Keys", "Keys/Soft Suitcase", keysBus);
  const guitar = s.surge("Guitar", "Plucks/Guitar", guitarBus);
  const flute = s.surge("Tune", "Winds/Dreamy Flute", fluteBus);
  const box = s.surge("Box", "Plucks/Magic Music Box", boxBus);
  const bass = s.surge("Bass", "Basses/Smoothie", bassBus);
  const kick = s.drum("Soft kick", "kick-lofi", kickBus, {gain: 0.6});
  const rim = s.drum("Rim", "rim", drumBus, {gain: 0.5});
  const shaker = s.drum("Shaker", "shaker", drumBus, {cutoff: 7500});
  const hat = s.drum("Ghost hat", "hat-closed", drumBus, {gain: 0.35});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const parts = prog => {
    const bar = s.bar, bars = prog.length, at = center => voicings(prog, center);
    const low = roots(prog, pitch("C3"));
    return {
      pad: s.pattern("Pad", bars, [[pad, loose(holds(at(pitch("E5")), bar, 0.55))]]),
      keys: s.pattern("Keys", bars, [[keys, loose(strum(slotNotes(at(pitch("C5")), bar, hits("x..x..x...x.x...", {dur: 3 * STEP})), STRUM))]]),
      guitar: s.pattern("Guitar", bars, [[guitar, loose(strum(slotNotes(at(pitch("D5")), bar, hits("..x...x...x...x.", {dur: 3 * STEP})), STRUM))]]),
      bass: s.pattern("Bass", bars, [[bass, loose([
        ...slotNotes(low, bar, [{tick: 0, dur: 6 * STEP, vel: 0.8}, {tick: 12 * STEP, dur: 3 * STEP, vel: 0.6}]),
        ...slotNotes(low.map(root => root + FIFTH), bar, [{tick: 8 * STEP, dur: 3 * STEP, vel: 0.65}])])]]),
    };
  };
  const A = parts(PROG_A), B = parts(PROG_B), A_LATE = parts(PROG_A.slice(HALF_PROG));
  const tune = (name, instrument, text, vel, offset = 0) => s.pattern(name, LOOP, [[instrument, loose(transpose(melody(text, {gate: 0.85, vel}), offset))]]);
  const fluteA = tune("Tune A", flute, TUNE_A, 0.7), fluteB = tune("Tune B", flute, TUNE_B, 0.75);
  const boxB = tune("Box B", box, TUNE_B, 0.5, 12), boxA = tune("Box A", box, TUNE_A, 0.45, 12);
  const beat = s.pattern("Beat", 2, [[kick, humanize(hits("x.......x....... x.......x..x...."), {seed: 90, vel: 0.05})], [rim, humanize(hits("....g.......g... ....g.......g..g"), {seed: 91, vel: 0.1})],
    [shaker, humanize(hits("o.g.o.g.o.g.o.g. o.g.o.g.o.g.o.g."), {seed: 92, vel: 0.1})], [hat, humanize(hits("..g...g...g...g. ..g...g...g...g."), {seed: 93, vel: 0.1})]]);
  const beatLight = s.pattern("Beat light", 2, [[shaker, humanize(hits("g.g.g.g.g.g.g.g. g.g.g.g.g.g.g.g."), {seed: 94, vel: 0.1})]]);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: A.pad, "Pad filter": auto.open, Keys: [rest(4), A_LATE.keys], Bass: [rest(4), A_LATE.bass], Beat: [rest(4), place(beatLight, 4)]}},
    {name: "A", bars: A_PART, play: {Pad: A.pad, Keys: A.keys, Guitar: A.guitar, Bass: A.bass, Beat: beat, Tune: [rest(8), fluteA]}},
    {name: "B", bars: B_PART, play: {Pad: B.pad, Keys: B.keys, Guitar: B.guitar, Bass: B.bass, Beat: beat, Tune: [fluteB, fluteB], Box: [boxB, boxB]}},
    {name: "Breakdown", bars: BREAKDOWN, play: {Pad: B.pad, Keys: B.keys, Bass: B.bass, Beat: beatLight}},
    {name: "A again", bars: A_LAST, play: {Pad: A.pad, Keys: A.keys, Guitar: A.guitar, Bass: A.bass, Beat: beat, Tune: fluteA, Box: boxA}},
    {name: "Outro", bars: OUTRO, play: {Pad: A.pad, "Pad filter": auto.close, Keys: [place(A.keys, 4), rest(4)], Bass: [place(A.bass, 4), rest(4)], Beat: [place(beatLight, 4), rest(4)]}},
  ];
  return s.finish(sections);
}
