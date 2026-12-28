/**
 * "Morning Clover": meadow, day. G major at 84 BPM with a light swing. A warm pad and a music box open the song; soft electric
 * piano, round bass, a plucked arpeggio and brushed drums join; a flute sings the tune (A, then a higher B part with a glass bell).
 * The last eight bars are the intro again, so the loop wraps without a seam: the pad filter closes to where the intro opens from.
 *
 * Harmony (one chord per bar): A = G - D - Em7 - Cmaj7 - G - Bm7 - Cmaj9 - Dadd9; B = Em7 - Cmaj7 - Am7 - D7sus4 - Em7 - Cmaj7 - Am7 - D7.
 * Original tune, original arrangement (Penguin Beats, WebSurge Factory presets).
 */
import {
  SongBuilder, STEP, pitch, hits, melody, slotNotes, arpeggio, humanize, strum, scaleVel, transpose, joinBars,
  voicings, roots, holds, param, automation, rest, place, withSemis,
} from "../lib.mjs";

export const META = {id: "morning-clover", title: "Morning Clover", theme: "meadow", pool: "day"};
export const BPM = 84;
const INTRO = 8, A_PART = 16, B_PART = 16, A_LAST = 8, OUTRO = 8, LOOP = 8;
const DRIFT = 3, STRUM = 4;
/** Chords in half a progression: a layer that enters at bar 5 plays the second half of the progression. */
const HALF_PROG = 4;

const PROG_A = [["G", "maj"], ["D", "maj"], ["E", "min7"], ["C", "maj7"], ["G", "maj"], ["B", "min7"], ["C", "maj9"], ["D", "add9"]];
const PROG_B = [["E", "min7"], ["C", "maj7"], ["A", "min7"], ["D", "7sus4"], ["E", "min7"], ["C", "maj7"], ["A", "min7"], ["D", "dom7"]];
const TUNE_A = joinBars(["-:2 B5:2 D6:4 B5:2 G5:2 A5:4", "F#5:6 A5:2 D6:8", "E6:4 D6:2 B5:2 G5:4 B5:4", "C6:4 B5:4 G5:8",
  "-:2 B5:2 D6:4 G6:4 F#6:2 D6:2", "D6:6 F#6:2 E6:4 D6:4", "E6:4 D6:4 C6:4 B5:4", "A5:6 B5:2 A5:8"]);
const TUNE_B = joinBars(["B5:4 E6:6 D6:2 B5:4", "C6:4 E6:4 G6:8", "E6:6 C6:2 A5:8", "G5:4 A5:4 C6:4 D6:4",
  "B5:2 E6:4 G6:6 F#6:2 E6:2", "E6:4 G6:4 B6:8", "A6:6 G6:2 E6:4 C6:4", "D6:6 C6:2 A5:8"]);

const LEVEL = {kick: 0.45, bass: 0.5, pad: 0.4, warm: 0.5, strings: 0.8, keys: 0.6, pluck: 0.5, box: 0.55, bell: 0.7, flute: 0.75, drums: 0.5, reverb: 0.6, delay: 0.4};
const PAD_CLOSED = 1800, PAD_OPEN = 20000;

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, swing: 0.2, reverb: {decay: 3.6, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.38, volume: LEVEL.delay}});
  const kickBus = s.bus("Kick", {volume: LEVEL.kick, lowCut: 35});
  const drumBus = s.bus("Brushes", {volume: LEVEL.drums, highCut: 8500, reverb: 0.15, crush: {}, comp: {threshold: -22, ratio: 2.5}});
  const bassBus = s.bus("Bass", {volume: LEVEL.bass, lowCut: 30, highCut: 1500, comp: {threshold: -22}});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 100, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.2, depth: 6, mix: 0.3}, pump: kickBus, reverb: 0.35});
  const warmBus = s.bus("Warm pad", {volume: LEVEL.warm, pan: -0.2, lowCut: 120, pump: kickBus, reverb: 0.3});
  const stringsBus = s.bus("Strings", {volume: LEVEL.strings, pan: 0.2, lowCut: 200, reverb: 0.4});
  const keysBus = s.bus("Keys", {volume: LEVEL.keys, pan: -0.15, lowCut: 150, chorus: {rate: 0.5, depth: 5, mix: 0.3}, reverb: 0.3, delay: 0.1});
  const pluckBus = s.bus("Plucks", {volume: LEVEL.pluck, pan: 0.2, lowCut: 300, pump: kickBus, delay: 0.3, reverb: 0.3});
  const boxBus = s.bus("Music box", {volume: LEVEL.box, pan: -0.1, lowCut: 400, delay: 0.35, reverb: 0.4});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: 0.15, lowCut: 400, delay: 0.4, reverb: 0.45});
  const fluteBus = s.bus("Flute", {volume: LEVEL.flute, lowCut: 250, comp: {threshold: -24}, delay: 0.25, reverb: 0.35});

  const pad = s.surge("Pad", "Pads/Ghost Pad", padBus);
  const warm = s.surge("Warm", "Pads/MKS-70 Warm Pad", warmBus);
  const strings = s.surge("Strings", "Polysynths/Juno-60 Strings", stringsBus);
  const keys = s.surge("Keys", "Keys/Soft Suitcase", keysBus);
  const pluck = s.surge("Pluck", "Plucks/Late Fall", pluckBus);
  const box = s.surge("Box", "Plucks/Magic Music Box", boxBus);
  const bell = s.surge("Bell", "Plucks/Fantasy Bell", bellBus);
  const flute = s.surge("Tune", "Winds/Dreamy Flute", fluteBus, {gain: 1});
  const bass = s.surge("Bass", "Basses/Smoothie", bassBus);
  const kick = s.drum("Soft kick", "kick-lofi", kickBus, {gain: 0.6});
  const rim = s.drum("Rim", "rim", drumBus, {gain: 0.5});
  const shaker = s.drum("Shaker", "shaker", drumBus, {cutoff: 7000});
  const hat = s.drum("Ghost hat", "hat-closed", drumBus, {cutoff: 6000});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const parts = (prog, bars = prog.length) => {
    const bar = s.bar;
    const at = center => voicings(prog, center);
    return {
      pad: s.pattern("Pad", bars, [[pad, loose(holds(at(pitch("E5")), bar, 0.7))]]),
      warm: s.pattern("Warm", bars, [[warm, loose(holds(at(pitch("C5")), bar, 0.65))]]),
      strings: s.pattern("Strings", bars, [[strings, holds(at(pitch("G5")), bar, 0.7)]]),
      keysSoft: s.pattern("Keys soft", bars, [[keys, loose(scaleVel(slotNotes(at(pitch("C5")), bar, hits("x.....x...x.....", {dur: 5 * STEP})), 0.75))]]),
      keys: s.pattern("Keys", bars, [[keys, loose(strum(slotNotes(at(pitch("C5")), bar, hits("x..x..x...x.x...", {dur: 4 * STEP})), STRUM))]]),
      pluck: s.pattern("Pluck", bars, [[pluck, loose(arpeggio(at(pitch("A5")), bar, {stepTicks: 2 * STEP, order: [0, 2, 1, 3, 2, 4, 3, 1], octaves: 2, vel: 0.65, gate: 0.8}))]]),
      box: s.pattern("Box", bars, [[box, loose(arpeggio(at(pitch("D6")), bar, {stepTicks: 2 * STEP, order: [0, 1, 2, 3, 4, 3, 2, 1], octaves: 2, vel: 0.6, gate: 1.4}))]]),
      bass: s.pattern("Bass", bars, [[bass, loose(slotNotes(roots(prog, pitch("C3")), bar, [{tick: 0, dur: 10 * STEP, vel: 0.75}, {tick: 10 * STEP, dur: 5 * STEP, vel: 0.5}]))]]),
    };
  };
  const A = parts(PROG_A), B = parts(PROG_B), A_LATE = parts(PROG_A.slice(HALF_PROG));
  const tune = (name, instrument, text, vel, offset = 0) => s.pattern(name, LOOP, [[instrument, loose(transpose(melody(text, {gate: 0.97, vel}), offset))]]);
  const fluteA = tune("Tune A", flute, TUNE_A, 0.72), fluteB = tune("Tune B", flute, TUNE_B, 0.78);
  const bellA = tune("Bell A", bell, TUNE_A, 0.45, 12), bellB = tune("Bell B", bell, TUNE_B, 0.5, 12);

  const beat = s.pattern("Beat", 2, [[kick, humanize(hits("x.....o...x..... x.......o.x....."), {seed: 90, vel: 0.05})], [rim, humanize(hits("....o.......o... ....o.......o..g"), {seed: 91, vel: 0.1})],
    [shaker, humanize(hits("o.g.o.g.o.g.o.g. o.g.o.g.o.g.o.g."), {seed: 92, vel: 0.1})], [hat, humanize(hits("..g...g...g...g. ..g...g...g...gg"), {seed: 93, vel: 0.1})]]);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: A.pad, Box: A.box, "Pad filter": auto.open, Warm: [rest(4), A_LATE.warm]}},
    {name: "A one", bars: A_PART, play: {Pad: A.pad, Warm: A.warm, Keys: [A.keysSoft, A.keys], Bass: A.bass, Pluck: [rest(8), A.pluck], Beat: beat, Tune: [fluteA, fluteA], Bell: [rest(8), bellA], Box: [A.box, rest(8)]}},
    {name: "B", bars: B_PART, play: {Pad: B.pad, Warm: B.warm, Strings: B.strings, Keys: B.keys, Bass: B.bass, Pluck: B.pluck, Beat: beat, Tune: [fluteB, fluteB], Bell: [bellB, bellB]}},
    {name: "A two", bars: A_LAST, play: {Pad: A.pad, Warm: A.warm, Strings: A.strings, Keys: A.keys, Bass: A.bass, Pluck: A.pluck, Beat: beat, Tune: fluteA, Bell: bellA}},
    {name: "Outro", bars: OUTRO, play: {Pad: A.pad, Box: A.box, Warm: [place(A.warm, 4), rest(4)], "Pad filter": auto.close}},
  ];
  return s.finish(sections);
}
