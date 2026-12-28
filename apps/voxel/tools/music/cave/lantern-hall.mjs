/**
 * "Lantern Hall": cave music, night pool. E minor at 72 BPM. A warm saw pad and a high glass pad hold the chords (two bars each),
 * a tine arpeggio flickers in eighths like lamp light on stone, a round sub follows the roots, and a breathy flute sings a slow tune.
 * The beat is a soft lo-fi kick, a rim ghost and a brushed shaker with a light swing; it leaves for a quiet middle where only the
 * pads, tines and sparse bells play. The first and last four bars are the same thin pad and tine, so the loop closes on itself.
 *
 * Harmony (two bars per chord): A Em9 - Cmaj9 - Am7 - Bm7; B Cmaj7 - D - Em9 - Bm7.
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, scaleVel, pattern, param, automation, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "lantern-hall", title: "Lantern Hall", theme: "cave", pool: "night", bpm: 72, swing: 0.25};

const EDGE = 4, LIGHT = 8, HALL = 8, GLOW = 8, QUIET = 8, REPRISE = 8;
const CHORD_BARS = 2;
const COLOR = {pad: PALETTE[5], glass: PALETTE[3], tine: PALETTE[2], flute: PALETTE[8], sub: PALETTE[4], drums: PALETTE[0], bell: PALETTE[7], auto: PALETTE[9]};
const LEVEL = {pad: 0.36, glass: 0.32, tine: 0.6, flute: 0.8, sub: 0.45, drums: 0.7, bell: 0.7, reverb: 0.75, echo: 0.45, master: 1};
const PAD_DARK = 700, PAD_OPEN = 6500;

const PROG_A = [["E", "min9"], ["C", "maj9"], ["A", "min7"], ["B", "min7"]];
const PROG_B = [["C", "maj7"], ["D", "maj"], ["E", "min9"], ["B", "min7"]];
const FLUTE_A = joinBars(["-:4 B5:6 G5:6", "E5:4 G5:4 B5:8", "C6:6 B5:2 G5:8", "E5:12 -:4", "-:4 C6:6 E6:6", "D6:8 C6:4 A5:4", "-:2 B5:6 D6:4 F#6:4", "E6:8 D6:4 B5:4"]);
const FLUTE_B = joinBars(["-:4 G5:4 C6:4 E6:4", "D6:6 C6:2 B5:8", "-:2 A5:6 D6:4 F#6:4", "E6:6 D6:2 A5:8", "-:4 G5:4 B5:4 E6:4", "F#6:8 E6:4 B5:4", "-:4 D6:4 F#6:4 B6:4", "E6:16"]);
const BELL_TONES = ["B6", "E6", "G6", "B5", "D7"].map(pitch);

export function build() {
  const space = spaces({decay: 6, time: "1/4d", feedback: 0.45, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: PAD_DARK, resonance: 1, lfoSync: "2/1", lfoDepth: 0.4});
  const padBus = voiceBus("Warm pad", COLOR.pad, space, {volume: LEVEL.pad, pan: -0.1, lowCut: 120, effects: [padFilter, createEffect("chorus", {rate: 0.2, depth: 7, mix: 0.4})], reverb: 0.35});
  const glassBus = voiceBus("Glass pad", COLOR.glass, space, {volume: LEVEL.glass, pan: 0.2, lowCut: 300, effects: [createEffect("chorus", {rate: 0.15, depth: 9, mix: 0.5})], reverb: 0.5, echo: 0.1});
  const tineBus = voiceBus("Tine", COLOR.tine, space, {volume: LEVEL.tine, pan: -0.2, lowCut: 300, reverb: 0.4, echo: 0.4});
  const fluteBus = voiceBus("Flute", COLOR.flute, space, {volume: LEVEL.flute, pan: 0.1, lowCut: 250, effects: [createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.02, release: 0.2})], reverb: 0.5, echo: 0.3});
  const bellBus = voiceBus("Bell", COLOR.bell, space, {volume: LEVEL.bell, pan: 0.25, lowCut: 500, highCut: 9000, reverb: 0.6, echo: 0.55});
  const subBus = voiceBus("Sub", COLOR.sub, space, {volume: LEVEL.sub, lowCut: 28, highCut: 400, effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.03, release: 0.25})]});
  const drumBus = voiceBus("Drums", COLOR.drums, space, {volume: LEVEL.drums, lowCut: 40, highCut: 8000,
    effects: [createEffect("distortion", {mode: "crush", bits: 12, downsample: 2, mix: 0.2}), createEffect("compressor", {threshold: -22, ratio: 2.5, attack: 0.02, release: 0.2})], reverb: 0.2});
  const mixer = [master(LEVEL.master), padBus, glassBus, tineBus, fluteBus, bellBus, subBus, drumBus, space.reverb, space.echo];

  const pad = voice("Warm pad", "padSaw", padBus, {cutoff: 1400, aA: 1.8});
  const glass = voice("Glass pad", "padGlass", glassBus);
  const tine = voice("Tine", "tine", tineBus, {aD: 0.7});
  const flute = voice("Flute", "flute", fluteBus);
  const bell = voice("Bell", "bell", bellBus);
  const sub = voice("Sub", "sub", subBus);
  const kick = drum("Soft kick", "kick-lofi", drumBus, {gain: 0.6});
  const rim = drum("Rim", "rim", drumBus, {gain: 0.5});
  const shaker = drum("Brushed shaker", "shaker", drumBus, {cutoff: 7000});
  const channels = [pad, glass, tine, flute, bell, sub, kick, rim, shaker];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  const chords = (name, prog) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const doubled = list => list.flatMap(set => [set, set]);
    return {
      pad: part("Pad", COLOR.pad, pad, loose(slotNotes(voicings(prog, pitch("D5")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.7}]))),
      glass: part("Glass", COLOR.glass, glass, loose(slotNotes(voicings(prog, pitch("G5")).map(tones => tones.slice(-3)), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.6}]))),
      tine: part("Tine", COLOR.tine, tine, loose(arpeggio(doubled(voicings(prog, pitch("A5"))), BAR, {stepTicks: 2 * STEP, order: [0, 1, 2, 3, 2, 1], octaves: 2, vel: 0.55, gate: 1.3}))),
      tineSlow: part("Tine (slow)", COLOR.tine, tine, loose(arpeggio(doubled(voicings(prog, pitch("A5"))), BAR, {stepTicks: 4 * STEP, order: [0, 2, 1, 3], vel: 0.5, gate: 1.8}))),
      sub: part("Sub", COLOR.sub, sub, slotNotes(roots(prog, pitch("E3")), slot, [{tick: 0, dur: 6 * STEP, vel: 0.75}, {tick: 8 * STEP, dur: 6 * STEP, vel: 0.5}, {tick: BAR, dur: slot - BAR - STEP, vel: 0.65}])),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B), edge = chords("edge", PROG_A.slice(0, 2));
  const tune = (name, text, vel, seedBase) => pattern(name, 8, COLOR.flute, [[flute, humanize(melody(text, {gate: 0.97, vel}), {seed: seedBase, vel: 0.06, timing: DRIFT})]]);
  const fluteA = tune("Flute A", FLUTE_A, 0.7, 30), fluteB = tune("Flute B", FLUTE_B, 0.75, 31);
  const bells = pattern("Bells", 8, COLOR.bell, [[bell, BELL_TONES.map((tone, index) => ({tick: (index * 3 + 1) * BAR / 2 + (index % 2) * 3 * STEP, pitch: tone, dur: 2 * STEP, vel: 0.4 + 0.05 * index}))]]);
  const kit = (name, parts) => pattern(name, 1, COLOR.drums, parts.map(([channel, steps]) => [channel, humanize(hits(steps), {seed: ++seed, vel: 0.08, timing: 2})]));
  const beatSoft = kit("Beat (soft)", [[shaker, "o.g.o.g.o.g.o.g."]]);
  const beat = kit("Beat", [[kick, "x.....x...x....."], [rim, "....g.......g..."], [shaker, "o.g.o.g.o.g.o.g."]]);

  const padCutoff = param(padBus, "cutoff", padFilter);
  const auto = {
    open: automation("Pad filter opens", COLOR.auto, padCutoff, [[0, PAD_DARK], [LIGHT * BAR, PAD_OPEN]]),
    dip: automation("Pad filter dips", COLOR.auto, padCutoff, [[0, PAD_OPEN], [QUIET * BAR / 2, 1500], [QUIET * BAR, PAD_OPEN]]),
    close: automation("Pad filter closes", COLOR.auto, padCutoff, [[0, PAD_OPEN], [REPRISE * BAR, PAD_DARK]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {"Warm pad": edge.pad, "Glass pad": edge.glass, Tine: edge.tineSlow}},
    {name: "Light", bars: LIGHT, play: {"Warm pad": A.pad, "Pad filter": auto.open, "Glass pad": A.glass, Tine: A.tine, Sub: A.sub}},
    {name: "Hall", bars: HALL, play: {"Warm pad": B.pad, "Glass pad": B.glass, Tine: B.tine, Sub: B.sub, Flute: fluteB, Drums: beatSoft, Bell: bells}},
    {name: "Glow", bars: GLOW, play: {"Warm pad": A.pad, "Glass pad": A.glass, Tine: A.tine, Sub: A.sub, Flute: fluteA, Drums: beat}},
    {name: "Quiet", bars: QUIET, play: {"Warm pad": B.pad, "Pad filter": auto.dip, "Glass pad": B.glass, Tine: B.tineSlow, Bell: bells}},
    {name: "Reprise", bars: REPRISE, play: {"Warm pad": A.pad, "Pad filter": auto.close, "Glass pad": A.glass, Tine: A.tine, Sub: A.sub, Flute: fluteA, Drums: beatSoft}},
    {name: "Edge out", bars: EDGE, play: {"Warm pad": edge.pad, "Glass pad": edge.glass, Tine: edge.tineSlow}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
