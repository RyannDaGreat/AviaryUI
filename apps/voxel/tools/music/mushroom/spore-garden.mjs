/**
 * "Spore Garden": mushroom grove music. G mixolydian at 100 BPM with a bouncy swing. A rubbery bass, woodblock, conga and snap beat, a
 * marimba hook that jumps in octaves, music-box tines that tumble down the chords, and a wobbly FM pad with fast chorus: playful and a
 * little odd, like something growing in the dark. The break drops to pad, tines and shaker; the last section doubles the hook an octave up.
 * The first and last four bars are the same pad and tines, so the loop closes.
 *
 * Harmony (one bar per chord): A Gadd9 - Fmaj7 - Cadd9 - D7sus4; B Em7 - Cadd9 - D7 - G.
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, transpose, scaleVel, pattern, param, automation, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "spore-garden", title: "Spore Garden", theme: "mushroom", pool: "day", bpm: 100, swing: 0.35};

const EDGE = 4, SPROUT = 8, BLOOM = 8, GROVE = 8, DAMP = 8, CAP = 8, DANCE = 8, DUSK = 8;
const COLOR = {pad: PALETTE[7], tine: PALETTE[2], marimba: PALETTE[3], bass: PALETTE[6], drums: PALETTE[0], perc: PALETTE[1], auto: PALETTE[9]};
const LEVEL = {pad: 0.4, tine: 0.6, marimba: 0.85, bass: 0.7, kick: 0.6, perc: 0.55, reverb: 0.55, echo: 0.4, master: 1};
const PROG_A = [["G", "add9"], ["F", "maj7"], ["C", "add9"], ["D", "7sus4"]];
const PROG_B = [["E", "min7"], ["C", "add9"], ["D", "dom7"], ["G", "maj"]];
const HOOK_A = joinBars(["D6:2 -:2 B5:2 D6:2 G6:4 A6:2 -:2", "A6:2 -:2 F6:2 A6:2 C7:4 -:4", "G6:2 -:2 E6:2 G6:2 E6:4 D6:2 -:2", "D6:4 G6:4 A6:4 C7:2 -:2",
  "D6:2 -:2 B5:2 D6:2 G6:4 B6:2 -:2", "A6:2 -:2 F6:2 A6:2 C7:2 A6:2 F6:4", "G6:2 -:2 E6:2 G6:2 C7:4 B6:2 -:2", "A6:4 D6:4 G6:8"]);
const HOOK_B = joinBars(["B5:4 E6:4 G6:4 -:4", "E6:2 G6:2 C7:4 B6:4 G6:4", "A6:4 F#6:4 D6:4 -:4", "G6:8 D6:4 B5:4",
  "B5:4 E6:4 B6:4 G6:4", "C7:4 G6:4 E6:4 C6:4", "D6:2 F#6:2 A6:4 C7:4 A6:4", "G6:12 -:4"]);

export function build() {
  const space = spaces({decay: 3.5, time: "1/8d", feedback: 0.35, tone: 3800, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const kickBus = voiceBus("Kick", COLOR.drums, space, {volume: LEVEL.kick, lowCut: 35, highCut: 5000});
  const pump = () => createEffect("compressor", {threshold: -34, ratio: 3, attack: 0.005, release: 0.22, knee: 6, sidechain: kickBus.id});
  const padBus = voiceBus("Wobbly pad", COLOR.pad, space, {volume: LEVEL.pad, pan: -0.15, lowCut: 150, effects: [createEffect("chorus", {rate: 0.9, depth: 10, mix: 0.5}), pump()], reverb: 0.3, echo: 0.1});
  const tineBus = voiceBus("Tines", COLOR.tine, space, {volume: LEVEL.tine, pan: 0.25, lowCut: 350, effects: [pump()], reverb: 0.3, echo: 0.45});
  const marimbaBus = voiceBus("Marimba", COLOR.marimba, space, {volume: LEVEL.marimba, pan: -0.05, lowCut: 250, effects: [createEffect("chorus", {rate: 0.5, depth: 4, mix: 0.25})], reverb: 0.3, echo: 0.25});
  const bassBus = voiceBus("Bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 35, highCut: 1500, effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.02, release: 0.2})]});
  const percBus = voiceBus("Percussion", COLOR.perc, space, {volume: LEVEL.perc, pan: -0.2, lowCut: 120, highCut: 9000,
    effects: [createEffect("distortion", {mode: "crush", bits: 12, downsample: 2, mix: 0.15})], reverb: 0.2, echo: 0.1});
  const mixer = [master(LEVEL.master), kickBus, padBus, tineBus, marimbaBus, bassBus, percBus, space.reverb, space.echo];

  const pad = voice("Wobbly pad", "padFm", padBus, {lfoPitch: 16, index2: 2, ratio3: 3, gain: 0.24});
  const tine = voice("Music box", "tine", tineBus, {ratio2: 5, aD: 0.45});
  const marimba = voice("Marimba", "marimba", marimbaBus);
  const bass = voice("Bass", "sub", bassBus, {wave1: "triangle", wave2: "saw", oscMix: 0.15, cutoff: 650, filterEnv: 1.4, fD: 0.16, fS: 0.2, aD: 0.2, aS: 0.35, aR: 0.1, gain: 0.5});
  const kick = drum("Kick", "kick-lofi", kickBus, {gain: 0.6});
  const snap = drum("Snap", "snap", percBus, {gain: 0.6});
  const wood = drum("Woodblock", "perc-wood", percBus);
  const conga = drum("Conga", "conga", percBus, {tune: 3});
  const shaker = drum("Shaker", "shaker", percBus, {cutoff: 8000});
  const channels = [pad, tine, marimba, bass, kick, snap, wood, conga, shaker];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.07, timing: DRIFT});
  const chords = (name, prog) => {
    const bars = prog.length;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    return {
      pad: part("Pad", COLOR.pad, pad, loose(slotNotes(voicings(prog, pitch("D5")), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel: 0.65}]))),
      tines: part("Tines", COLOR.tine, tine, loose(arpeggio(voicings(prog, pitch("A5")), BAR, {stepTicks: 2 * STEP, order: [3, 2, 1, 0, 1, 2, 3, 4], octaves: 2, vel: 0.55, gate: 0.9}))),
      tinesSlow: part("Tines (slow)", COLOR.tine, tine, loose(arpeggio(voicings(prog, pitch("A5")), BAR, {stepTicks: 4 * STEP, order: [0, 2, 1, 3], vel: 0.5, gate: 1.3}))),
      bass: part("Bass", COLOR.bass, bass, loose(slotNotes(roots(prog, pitch("G2")), BAR, [{tick: 0, dur: 3 * STEP, vel: 0.85}, {tick: 6 * STEP, dur: 2 * STEP, vel: 0.6},
        {tick: 8 * STEP, dur: 3 * STEP, vel: 0.75}, {tick: 12 * STEP, dur: 2 * STEP, vel: 0.55, semis: 12}].map(hit => ({...hit, semis: hit.semis ?? 0}))))),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B), edge = chords("edge", PROG_A);
  const hook = (name, text, vel, seedBase, over = 0) => pattern(name, 8, COLOR.marimba, [[marimba, humanize(transpose(melody(text, {gate: 0.8, vel}), over), {seed: seedBase, vel: 0.07, timing: DRIFT})]]);
  const hookA = hook("Hook A", HOOK_A, 0.75, 60), hookB = hook("Hook B", HOOK_B, 0.78, 61);
  const hookUp = pattern("Hook A (octaves)", 8, COLOR.marimba, [[marimba, humanize(melody(HOOK_A, {gate: 0.8, vel: 0.75}), {seed: 62, vel: 0.07, timing: DRIFT})],
    [marimba, scaleVel(transpose(melody(HOOK_A, {gate: 0.8, vel: 0.75}), -12), 0.6)]]);
  const kit = (name, parts) => pattern(name, 1, COLOR.drums, parts.map(([channel, steps]) => [channel, humanize(hits(steps), {seed: ++seed, vel: 0.08, timing: 2})]));
  const beat = kit("Beat", [[kick, "x.....x...x....."], [snap, "....x.......x..."], [wood, "..g...g..g..g..."], [shaker, "o.g.o.g.o.g.o.g."]]);
  const beatFull = kit("Beat (full)", [[kick, "x.....x..x.x...."], [snap, "....x.......x..o"], [wood, "..g...g..g..g.g."], [conga, "......o..o..o..."], [shaker, "oxgxoxgxoxgxoxgx"]]);
  const beatBreak = kit("Beat (break)", [[shaker, "o.g.o.g.o.g.o.g."], [wood, "..g.......g....."]]);

  const sections = [
    {name: "Edge in", bars: EDGE, play: {"Wobbly pad": edge.pad, "Music box": edge.tinesSlow}},
    {name: "Sprout", bars: SPROUT, play: {"Wobbly pad": [A.pad, A.pad], "Music box": [A.tines, A.tines], Bass: [A.bass, A.bass], Percussion: beatBreak}},
    {name: "Bloom", bars: BLOOM, play: {"Wobbly pad": [A.pad, A.pad], "Music box": [A.tines, A.tines], Bass: [A.bass, A.bass], Marimba: hookA, Percussion: beat}},
    {name: "Grove", bars: GROVE, play: {"Wobbly pad": [B.pad, B.pad], "Music box": [B.tines, B.tines], Bass: [B.bass, B.bass], Marimba: hookB, Percussion: beat}},
    {name: "Damp", bars: DAMP, play: {"Wobbly pad": [A.pad, B.pad], "Music box": [A.tinesSlow, B.tinesSlow], Percussion: beatBreak}},
    {name: "Cap", bars: CAP, play: {"Wobbly pad": [A.pad, A.pad], "Music box": [A.tines, A.tines], Bass: [A.bass, A.bass], Marimba: hookA, Percussion: beatFull}},
    {name: "Dance", bars: DANCE, play: {"Wobbly pad": [B.pad, B.pad], "Music box": [B.tines, B.tines], Bass: [B.bass, B.bass], Marimba: hookUp, Percussion: beatFull}},
    {name: "Dusk", bars: DUSK, play: {"Wobbly pad": [A.pad, A.pad], "Music box": [A.tines, A.tines], Bass: [A.bass, A.bass], Marimba: hookB, Percussion: beat}},
    {name: "Edge out", bars: EDGE, play: {"Wobbly pad": edge.pad, "Music box": edge.tinesSlow}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
