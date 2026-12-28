/**
 * "Long Ago": music for the ages (eras of the world). C major at 64 BPM. A soft electric piano rolls through the chords (two bars each),
 * a music box and later a flute sing a gentle, wistful tune, a warm FM pad and strings fill the room, a quiet woodblock ticks the quarter
 * notes like a clock, and a round bass sits underneath. The middle goes to the minor side (E minor, A minor, D minor) and the quiet part
 * leaves only piano, pad and flute. The first and last four bars are the same pad and piano, so the loop closes.
 *
 * Harmony (two bars per chord): A Cmaj9 - Am7 - Fmaj9 - Gadd9; B Em7 - Am7 - Dm7 - G7sus4.
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, transpose, scaleVel, pattern, param, automation, place, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "long-ago", title: "Long Ago", theme: "age", pool: "day", bpm: 64, swing: 0.15};

const EDGE = 4, DAWN = 8, MEMORY = 8, ROAD = 8, QUIET = 8, RETURN = 8;
const CHORD_BARS = 2;
const COLOR = {keys: PALETTE[4], box: PALETTE[2], flute: PALETTE[8], pad: PALETTE[5], strings: PALETTE[3], tick: PALETTE[1], bass: PALETTE[6], auto: PALETTE[9]};
const LEVEL = {keys: 0.7, box: 0.7, flute: 0.8, pad: 0.36, strings: 0.4, tick: 0.45, bass: 0.5, reverb: 0.65, echo: 0.35, master: 1};
const PAD_DIM = 1100, PAD_OPEN = 6000;
const PROG_A = [["C", "maj9"], ["A", "min7"], ["F", "maj9"], ["G", "add9"]];
const PROG_B = [["E", "min7"], ["A", "min7"], ["D", "min7"], ["G", "7sus4"]];
const TUNE_A = joinBars(["-:4 E6:4 G6:4 E6:4", "D6:8 C6:8", "-:4 C6:4 E6:4 A6:4", "G6:8 E6:8", "-:4 A5:4 C6:4 F6:4", "E6:6 D6:2 C6:8", "-:4 B5:4 D6:4 G6:4", "A6:6 G6:2 D6:8"]);
const TUNE_B = joinBars(["-:4 G5:4 B5:4 E6:4", "D6:8 B5:8", "-:2 C6:6 E6:4 A6:4", "G6:6 E6:2 C6:8", "-:4 F6:4 A6:4 D7:4", "C7:8 A6:4 F6:4", "G5:4 C6:4 D6:4 F6:4", "E6:6 D6:2 G5:8"]);

export function build() {
  const space = spaces({decay: 5, time: "1/4d", feedback: 0.35, tone: 3500, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const keysBus = voiceBus("Piano", COLOR.keys, space, {volume: LEVEL.keys, pan: -0.15, lowCut: 140, highCut: 7000, effects: [createEffect("chorus", {rate: 0.4, depth: 6, mix: 0.3}),
    createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.02, release: 0.25})], reverb: 0.35, echo: 0.2});
  const boxBus = voiceBus("Music box", COLOR.box, space, {volume: LEVEL.box, pan: 0.2, lowCut: 400, highCut: 9000, reverb: 0.5, echo: 0.45});
  const fluteBus = voiceBus("Flute", COLOR.flute, space, {volume: LEVEL.flute, pan: 0.05, lowCut: 250, effects: [createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.02, release: 0.2})], reverb: 0.5, echo: 0.25});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: PAD_OPEN, resonance: 1});
  const padBus = voiceBus("Pad", COLOR.pad, space, {volume: LEVEL.pad, pan: -0.2, lowCut: 130, effects: [padFilter, createEffect("chorus", {rate: 0.2, depth: 8, mix: 0.4})], reverb: 0.45});
  const stringsBus = voiceBus("Strings", COLOR.strings, space, {volume: LEVEL.strings, pan: 0.2, lowCut: 160, effects: [createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.03, release: 0.3})], reverb: 0.5});
  const tickBus = voiceBus("Clock", COLOR.tick, space, {volume: LEVEL.tick, pan: 0.3, lowCut: 500, highCut: 6000, reverb: 0.4, echo: 0.4});
  const bassBus = voiceBus("Bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 28, highCut: 500, effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.03, release: 0.25})]});
  const mixer = [master(LEVEL.master), keysBus, boxBus, fluteBus, padBus, stringsBus, tickBus, bassBus, space.reverb, space.echo];

  const keys = voice("Piano", "epiano", keysBus, {mD: 0.35, aD: 1.8});
  const box = voice("Music box", "tine", boxBus, {ratio2: 5, aD: 0.9, aR: 0.5});
  const flute = voice("Flute", "flute", fluteBus, {lfoPitch: 14, aA: 0.12});
  const pad = voice("Pad", "padFm", padBus);
  const strings = voice("Strings", "strings", stringsBus, {cutoff: 2000, aA: 1, aR: 1.4});
  const tick = drum("Clock tick", "perc-wood", tickBus, {tune: 7, gain: 0.5});
  const bass = voice("Bass", "sub", bassBus, {aD: 0.5, aS: 0.8, aR: 0.3});
  const channels = [keys, box, flute, pad, strings, tick, bass];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  const chords = (name, prog) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const twice = list => list.flatMap(set => [set, set]);
    return {
      keys: part("Piano", COLOR.keys, keys, loose(arpeggio(twice(voicings(prog, pitch("C5"))), BAR, {stepTicks: 2 * STEP, order: [0, 1, 2, 3, 2, 1, 2, 3], octaves: 2, vel: 0.5, gate: 1.8}))),
      keysSlow: part("Piano (slow)", COLOR.keys, keys, loose(arpeggio(twice(voicings(prog, pitch("C5"))), BAR, {stepTicks: 4 * STEP, order: [0, 2, 1, 3], octaves: 2, vel: 0.45, gate: 2.4}))),
      pad: part("Pad", COLOR.pad, pad, loose(slotNotes(voicings(prog, pitch("E5")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.65}]))),
      strings: part("Strings", COLOR.strings, strings, loose(slotNotes(voicings(prog, pitch("G4")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.6}]))),
      bass: part("Bass", COLOR.bass, bass, slotNotes(roots(prog, pitch("C3")), slot, [{tick: 0, dur: 15 * STEP, vel: 0.7}, {tick: BAR, dur: 14 * STEP, vel: 0.55}])),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B), edge = chords("edge", PROG_A.slice(0, 2));
  const tune = (name, channel, text, vel, seedBase, shiftBy = 0) => pattern(name, 8, COLOR.box, [[channel, humanize(transpose(melody(text, {gate: 0.95, vel}), shiftBy), {seed: seedBase, vel: 0.06, timing: DRIFT})]]);
  const boxA = tune("Music box A", box, TUNE_A, 0.7, 110), boxB = tune("Music box B", box, TUNE_B, 0.72, 111);
  const fluteA = tune("Flute A", flute, TUNE_A, 0.65, 112), fluteB = tune("Flute B", flute, TUNE_B, 0.65, 113);
  const clock = pattern("Clock", 1, COLOR.tick, [[tick, humanize(hits("x...x...x...x..."), {seed: 120, vel: 0.1, timing: 1})]]);

  const padCutoff = param(padBus, "cutoff", padFilter);
  const auto = {dim: automation("Pad dims", COLOR.auto, padCutoff, [[0, PAD_OPEN], [QUIET * BAR / 2, PAD_DIM], [QUIET * BAR, PAD_OPEN]])};
  const sections = [
    {name: "Edge in", bars: EDGE, play: {Pad: edge.pad, Piano: edge.keysSlow}},
    {name: "Dawn", bars: DAWN, play: {Pad: A.pad, Piano: A.keys, Bass: A.bass}},
    {name: "Memory", bars: MEMORY, play: {Pad: A.pad, Piano: A.keys, Bass: A.bass, "Music box": boxA, Clock: [place(clock, 8)]}},
    {name: "Road", bars: ROAD, play: {Pad: B.pad, Strings: B.strings, Piano: B.keys, Bass: B.bass, "Music box": boxB, Clock: [place(clock, 8)]}},
    {name: "Quiet", bars: QUIET, play: {Pad: B.pad, "Pad filter": auto.dim, Piano: B.keysSlow, Flute: fluteB}},
    {name: "Return", bars: RETURN, play: {Pad: A.pad, Strings: A.strings, Piano: A.keys, Bass: A.bass, "Music box": boxA, Flute: fluteA, Clock: [place(clock, 8)]}},
    {name: "Edge out", bars: EDGE, play: {Pad: edge.pad, Piano: edge.keysSlow}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
