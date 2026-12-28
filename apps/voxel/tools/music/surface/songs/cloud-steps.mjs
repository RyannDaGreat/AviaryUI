/**
 * "Cloud Steps": sky, day. C lydian (the D chord carries the raised fourth, F#) at 80 BPM with a soft pulse. Wide strings and a glass pad
 * float; a sine sequencer turns the root of each bar into a shimmering ostinato; an electric piano and a plucked arpeggio (ticking in
 * dotted eighths) move under a sine lead that sings the tune, doubled by a bell an octave up in the B part. A gentle kick, rim and shaker
 * keep a pulse; the pad and pluck breathe with it (light sidechain). A breakdown thins to pad, sequence and bell, and the last eight bars
 * are the intro again (pad filter closing to where the intro opens from), so the loop has no seam.
 *
 * Harmony (one chord per bar): A = Cmaj9 - Dadd9 - Em7 - Fmaj7 - Cmaj9 - Gadd9 - Am7 - Fmaj9; B = Am9 - Fmaj7 - Cmaj9 - Gadd9 - Em7 - Am7 - Dm9 - G7sus4.
 */
import {
  SongBuilder, STEP, pitch, hits, melody, slotNotes, arpeggio, humanize, strum, scaleVel, transpose, joinBars,
  voicings, roots, holds, param, automation, rest, place,
} from "../lib.mjs";

export const META = {id: "cloud-steps", title: "Cloud Steps", theme: "sky", pool: "day"};
export const BPM = 80;
const INTRO = 8, A_PART = 16, B_PART = 16, BREAKDOWN = 8, A_LAST = 8, OUTRO = 8, LOOP = 8;
const DRIFT = 3, STRUM = 4;
/** Chords in half a progression: a layer that enters at bar 5 plays the second half of the progression. */
const HALF_PROG = 4;

const PROG_A = [["C", "maj9"], ["D", "add9"], ["E", "min7"], ["F", "maj7"], ["C", "maj9"], ["G", "add9"], ["A", "min7"], ["F", "maj9"]];
const PROG_B = [["A", "min9"], ["F", "maj7"], ["C", "maj9"], ["G", "add9"], ["E", "min7"], ["A", "min7"], ["D", "min9"], ["G", "7sus4"]];
const TUNE_A = joinBars(["G5:4 C6:4 E6:4 G6:4", "F#6:6 E6:2 D6:4 A5:4", "G5:4 B5:4 E6:8", "A5:4 C6:4 F6:4 E6:4",
  "E6:6 D6:2 C6:4 G5:4", "B5:4 D6:4 G6:8", "E6:4 C6:4 A5:4 C6:4", "A5:6 C6:2 G5:8"]);
const TUNE_B = joinBars(["E6:8 C6:4 A5:4", "F6:6 A6:2 G6:8", "E6:4 G6:4 E6:8", "D6:6 B5:2 G5:8",
  "B5:4 E6:4 G6:8", "A6:6 G6:2 E6:4 C6:4", "F6:4 A6:4 D6:8", "G5:4 C6:4 F6:4 D6:4"]);

const LEVEL = {kick: 0.4, drums: 0.4, bass: 0.45, pad: 0.4, strings: 0.8, seq: 0.5, keys: 0.55, pluck: 0.5, lead: 0.5, bell: 0.6, reverb: 0.65, delay: 0.45};
const PAD_CLOSED = 2200, PAD_OPEN = 20000;

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, swing: 0.1, reverb: {decay: 5, volume: LEVEL.reverb}, delay: {time: "1/8d", feedback: 0.4, volume: LEVEL.delay}});
  const kickBus = s.bus("Kick", {volume: LEVEL.kick, lowCut: 35});
  const drumBus = s.bus("Brushes", {volume: LEVEL.drums, highCut: 9000, reverb: 0.2});
  const bassBus = s.bus("Bass", {volume: LEVEL.bass, lowCut: 30, highCut: 1500, comp: {threshold: -22}});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 100, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.15, depth: 8, mix: 0.35}, pump: kickBus, reverb: 0.4});
  const stringsBus = s.bus("Strings", {volume: LEVEL.strings, pan: 0.2, lowCut: 200, pump: kickBus, reverb: 0.45});
  const seqBus = s.bus("Sequence", {volume: LEVEL.seq, pan: -0.25, lowCut: 160, pump: kickBus, delay: 0.3, reverb: 0.35});
  const keysBus = s.bus("Keys", {volume: LEVEL.keys, pan: -0.1, lowCut: 150, chorus: {rate: 0.4, depth: 6, mix: 0.3}, reverb: 0.35, delay: 0.15});
  const pluckBus = s.bus("Plucks", {volume: LEVEL.pluck, pan: 0.25, lowCut: 300, pump: kickBus, delay: 0.4, reverb: 0.35});
  const leadBus = s.bus("Lead", {volume: LEVEL.lead, lowCut: 250, comp: {threshold: -24}, delay: 0.25, reverb: 0.4});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: -0.15, lowCut: 400, delay: 0.4, reverb: 0.5});

  const pad = s.surge("Pad", "Pads/Ghost Pad", padBus);
  const strings = s.surge("Strings", "Polysynths/Juno-60 Strings", stringsBus);
  const sequence = s.surge("Sequence", "Sequences/Sine Sequencer 1", seqBus);
  const keys = s.surge("Keys", "Keys/Soft Suitcase", keysBus);
  const pluck = s.surge("Pluck", "Plucks/Delay Pops 5", pluckBus);
  const lead = s.surge("Tune", "Leads/Sine Lead", leadBus, {gain: 1});
  const bell = s.surge("Bell", "Plucks/Fantasy Bell", bellBus);
  const bass = s.surge("Bass", "Basses/Smoothie", bassBus);
  const kick = s.drum("Soft kick", "kick-lofi", kickBus, {gain: 0.6});
  const rim = s.drum("Rim", "rim", drumBus, {gain: 0.5});
  const shaker = s.drum("Shaker", "shaker", drumBus, {cutoff: 7500});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const parts = prog => {
    const bar = s.bar, bars = prog.length, at = center => voicings(prog, center);
    return {
      pad: s.pattern("Pad", bars, [[pad, loose(holds(at(pitch("E5")), bar, 0.7))]]),
      strings: s.pattern("Strings", bars, [[strings, holds(at(pitch("G5")), bar, 0.7)]]),
      sequence: s.pattern("Sequence", bars, [[sequence, slotNotes(roots(prog, pitch("C4")), bar, [{tick: 0, dur: bar - STEP, vel: 0.7}])]]),
      keys: s.pattern("Keys", bars, [[keys, loose(strum(slotNotes(at(pitch("C5")), bar, hits("x..x..x...x.x...", {dur: 4 * STEP})), STRUM))]]),
      pluck: s.pattern("Pluck", bars, [[pluck, loose(arpeggio(at(pitch("D6")), bar, {stepTicks: 3 * STEP, order: [0, 1, 2, 3, 2, 1], octaves: 2, vel: 0.6, gate: 0.6}))]]),
      bass: s.pattern("Bass", bars, [[bass, loose(slotNotes(roots(prog, pitch("C3")), bar, [{tick: 0, dur: 10 * STEP, vel: 0.75}, {tick: 10 * STEP, dur: 5 * STEP, vel: 0.5}]))]]),
    };
  };
  const A = parts(PROG_A), B = parts(PROG_B), A_LATE = parts(PROG_A.slice(HALF_PROG));
  const tune = (name, instrument, text, vel, offset = 0) => s.pattern(name, LOOP, [[instrument, loose(transpose(melody(text, {gate: 0.97, vel}), offset))]]);
  const leadA = tune("Tune A", lead, TUNE_A, 0.72), leadB = tune("Tune B", lead, TUNE_B, 0.78);
  const bellA = tune("Bell A", bell, TUNE_A, 0.45, 12), bellB = tune("Bell B", bell, TUNE_B, 0.5, 12);
  const beat = s.pattern("Beat", 2, [[kick, humanize(hits("x.....o...x..... x.....o...x...o."), {seed: 90, vel: 0.05})], [rim, humanize(hits("....g.......g... ....g.......g..g"), {seed: 91, vel: 0.1})],
    [shaker, humanize(hits("o.g.o.g.o.g.o.g. o.g.o.g.o.g.o.g."), {seed: 92, vel: 0.1})]]);
  const beatLight = s.pattern("Beat light", 2, [[shaker, humanize(hits("g.g.g.g.g.g.g.g. g.g.g.g.g.g.g.g."), {seed: 93, vel: 0.1})]]);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: A.pad, Sequence: [rest(4), A_LATE.sequence], "Pad filter": auto.open, Strings: [rest(4), A_LATE.strings]}},
    {name: "A", bars: A_PART, play: {Pad: A.pad, Strings: A.strings, Sequence: A.sequence, Keys: A.keys, Bass: A.bass, Beat: beat, Tune: [leadA, leadA], Pluck: [rest(8), A.pluck]}},
    {name: "B", bars: B_PART, play: {Pad: B.pad, Strings: B.strings, Sequence: B.sequence, Keys: B.keys, Bass: B.bass, Beat: beat, Pluck: B.pluck, Tune: [leadB, leadB], Bell: [bellB, bellB]}},
    {name: "Breakdown", bars: BREAKDOWN, play: {Pad: B.pad, Sequence: B.sequence, Strings: B.strings, Bell: bellB, Beat: [rest(4), place(beatLight, 4)]}},
    {name: "A again", bars: A_LAST, play: {Pad: A.pad, Strings: A.strings, Sequence: A.sequence, Keys: A.keys, Bass: A.bass, Beat: beat, Pluck: A.pluck, Tune: leadA, Bell: bellA}},
    {name: "Outro", bars: OUTRO, play: {Pad: A.pad, Sequence: [place(A.sequence, 4), rest(4)], "Pad filter": auto.close, Strings: [place(A.strings, 4), rest(4)]}},
  ];
  return s.finish(sections);
}
