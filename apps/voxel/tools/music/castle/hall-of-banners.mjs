/**
 * "Hall of Banners": castle music. B-flat major at 76 BPM, a slow march. An organ pad and a string section hold the chords (one per bar),
 * a harp rolls up through them, and a horn plays a stately tune that a flute answers in the quiet middle. Kick-deep and low toms mark
 * the beat, a rim and a tight snare walk the off-beats, and a crash and a deep impact open the full sections. A long hall reverb and
 * a short echo give the stone room. The first and last four bars are the same organ and harp, so the loop closes.
 *
 * Harmony (one bar per chord): A Bb - Gm - Eb - F; B Gm - Eb - Cm7 - F.
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, transpose, scaleVel, crescendo, pattern, param, automation, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "hall-of-banners", title: "Hall of Banners", theme: "castle", pool: "day", bpm: 76, swing: 0};

const EDGE = 4, GATE = 8, HALL = 8, COURT = 8, QUIET = 8, BANNERS = 8, PROCESSION = 8;
const COLOR = {organ: PALETTE[5], strings: PALETTE[3], harp: PALETTE[2], horn: PALETTE[8], flute: PALETTE[1], brass: PALETTE[7], bass: PALETTE[6], drums: PALETTE[0], fx: PALETTE[9], auto: PALETTE[4]};
const LEVEL = {organ: 0.4, strings: 0.5, harp: 0.6, horn: 0.85, flute: 0.75, brass: 0.5, bass: 0.55, drums: 0.8, fx: 0.6, reverb: 0.7, echo: 0.3, master: 1};
const STRINGS_DIM = 1600, STRINGS_OPEN = 9000;
const PROG_A = [["Bb", "maj"], ["G", "min"], ["Eb", "maj"], ["F", "maj"]];
const PROG_B = [["G", "min"], ["Eb", "maj"], ["C", "min7"], ["F", "maj"]];
const HORN_A = joinBars(["F5:4 Bb5:4 D6:4 C6:2 Bb5:2", "D6:6 Bb5:2 G5:8", "G5:4 Bb5:4 Eb6:4 D6:2 C6:2", "C6:8 A5:4 F5:4", "F5:4 Bb5:4 D6:4 F6:4", "G6:6 F6:2 D6:8", "Eb6:4 D6:4 C6:4 Bb5:4", "C6:12 -:4"]);
const HORN_B = joinBars(["D6:4 G6:4 F6:4 D6:4", "Eb6:6 D6:2 Bb5:8", "C6:4 Eb6:4 G6:4 Eb6:4", "F6:8 C6:4 A5:4", "Bb5:4 D6:4 G6:4 Bb6:4", "G6:6 F6:2 Eb6:8", "Eb6:4 G6:4 Bb6:4 G6:4", "A6:4 F6:4 C6:8"]);

export function build() {
  const space = spaces({decay: 4.5, time: "1/4", feedback: 0.25, tone: 3000, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo, echoToReverb: 0.4});
  const organBus = voiceBus("Organ", COLOR.organ, space, {volume: LEVEL.organ, pan: -0.1, lowCut: 100, effects: [createEffect("chorus", {rate: 0.3, depth: 5, mix: 0.3})], reverb: 0.45});
  const stringsFilter = createEffect("filter", {filterType: "lowpass", cutoff: STRINGS_OPEN, resonance: 1});
  const stringsBus = voiceBus("Strings", COLOR.strings, space, {volume: LEVEL.strings, pan: 0.15, lowCut: 140, effects: [stringsFilter, createEffect("chorus", {rate: 0.3, depth: 5, mix: 0.25}),
    createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.03, release: 0.3})], reverb: 0.45});
  const harpBus = voiceBus("Harp", COLOR.harp, space, {volume: LEVEL.harp, pan: 0.25, lowCut: 250, reverb: 0.5, echo: 0.2});
  const hornBus = voiceBus("Horn", COLOR.horn, space, {volume: LEVEL.horn, lowCut: 160, highCut: 7000, effects: [createEffect("distortion", {mode: "soft", drive: 0.15, mix: 0.25}),
    createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.25})], reverb: 0.35, echo: 0.1});
  const fluteBus = voiceBus("Flute", COLOR.flute, space, {volume: LEVEL.flute, pan: -0.1, lowCut: 250, reverb: 0.5, echo: 0.3});
  const brassBus = voiceBus("Brass chords", COLOR.brass, space, {volume: LEVEL.brass, pan: -0.2, lowCut: 120, highCut: 6000, effects: [createEffect("distortion", {mode: "soft", drive: 0.2, mix: 0.25})], reverb: 0.35});
  const bassBus = voiceBus("Bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 28, highCut: 1500, effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.03, release: 0.25})]});
  const drumBus = voiceBus("Drums", COLOR.drums, space, {volume: LEVEL.drums, lowCut: 28, effects: [createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.015, release: 0.2, knee: 6})], reverb: 0.3});
  const fxBus = voiceBus("FX", COLOR.fx, space, {volume: LEVEL.fx, lowCut: 40, reverb: 0.3});
  const mixer = [master(LEVEL.master), organBus, stringsBus, harpBus, hornBus, fluteBus, brassBus, bassBus, drumBus, fxBus, space.reverb, space.echo];

  const organ = voice("Organ", "organ", organBus, {index2: 0.8, gain: 0.3});
  const strings = voice("Strings", "strings", stringsBus);
  const harp = voice("Harp", "harp", harpBus);
  const horn = voice("Horn", "brass", hornBus, {unison: 3, cutoff: 1100, resonance: 1.5, filterEnv: 3, keyTrack: 0.6, fA: 0.1, fD: 0.3, fS: 0.65, fR: 0.2, aA: 0.09, aD: 0.2, aS: 0.85, aR: 0.3,
    lfoRate: 5, lfoPitch: 10, mono: true, glide: 0.02, gain: 0.4});
  const flute = voice("Flute", "flute", fluteBus);
  const brass = voice("Brass chords", "brass", brassBus);
  const bass = voice("Bass", "sub", bassBus, {wave1: "triangle", sub: 0.5, aD: 0.4, aS: 0.8, aR: 0.2, gain: 0.5});
  const kick = drum("Kick", "kick-deep", drumBus, {tune: -3});
  const tom = drum("Low tom", "tom-low", drumBus, {tune: -5});
  const snare = drum("Snare", "snare-tight", drumBus, {tune: -3, cutoff: 9000});
  const rim = drum("Rim", "rim", drumBus, {gain: 0.6});
  const crash = drum("Crash", "crash", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const channels = [organ, strings, harp, horn, flute, brass, bass, kick, tom, snare, rim, crash, impact];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const hold = vel => [{tick: 0, dur: BAR + PAD_OVERLAP, vel}];
  const chords = (name, prog) => {
    const bars = prog.length;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    return {
      organ: part("Organ", COLOR.organ, organ, loose(slotNotes(voicings(prog, pitch("D5")), BAR, hold(0.7)))),
      strings: part("Strings", COLOR.strings, strings, loose(slotNotes(voicings(prog, pitch("F5")), BAR, hold(0.7)))),
      harp: part("Harp", COLOR.harp, harp, loose(arpeggio(voicings(prog, pitch("D5")), BAR, {stepTicks: 2 * STEP, order: [0, 1, 2, 3, 4, 3, 2, 1], octaves: 2, vel: 0.5, gate: 2.2}))),
      harpSlow: part("Harp (slow)", COLOR.harp, harp, loose(arpeggio(voicings(prog, pitch("D5")), BAR, {stepTicks: 4 * STEP, order: [0, 2, 4, 3], octaves: 2, vel: 0.45, gate: 3}))),
      brass: part("Brass chords", COLOR.brass, brass, loose(slotNotes(voicings(prog, pitch("G4")), BAR, hold(0.6)))),
      bass: part("Bass", COLOR.bass, bass, loose(slotNotes(roots(prog, pitch("Bb2")), BAR, [{tick: 0, dur: 7 * STEP, vel: 0.8}, {tick: 8 * STEP, dur: 6 * STEP, vel: 0.6}]))),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B);
  const tune = (name, channel, text, vel, seedBase, shiftBy = 0) => pattern(name, 8, COLOR.horn, [[channel, humanize(transpose(melody(text, {gate: 0.97, vel}), shiftBy), {seed: seedBase, vel: 0.05, timing: DRIFT})]]);
  const hornA = tune("Horn A", horn, HORN_A, 0.8, 70), hornB = tune("Horn B", horn, HORN_B, 0.85, 71);
  const fluteA = tune("Flute A", flute, HORN_A, 0.65, 72, 12), fluteB = tune("Flute B", flute, HORN_B, 0.65, 73, 12);
  const kit = (name, parts) => pattern(name, 1, COLOR.drums, parts.map(([channel, steps]) => [channel, humanize(hits(steps), {seed: ++seed, vel: 0.05, timing: 2})]));
  const march = kit("March", [[kick, "x.......x......."], [tom, "........x.....x."], [rim, "..g...g...g...g."]]);
  const marchFull = kit("March (full)", [[kick, "X.......x......."], [tom, "..x.....x.....x."], [snare, "....o.......x..."], [rim, "..g...g...g...g."]]);
  const hit = pattern("Hit", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("X")]]);

  const stringsCutoff = param(stringsBus, "cutoff", stringsFilter);
  const auto = {
    dim: automation("Strings dim", COLOR.auto, stringsCutoff, [[0, STRINGS_OPEN], [QUIET * BAR / 2, STRINGS_DIM], [QUIET * BAR, STRINGS_OPEN]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {Organ: A.organ, Harp: A.harpSlow}},
    {name: "Gate", bars: GATE, play: {Organ: [A.organ, A.organ], Strings: [A.strings, A.strings], Harp: [A.harp, A.harp], Bass: [A.bass, A.bass]}},
    {name: "Hall", bars: HALL, play: {Organ: [A.organ, A.organ], Strings: [A.strings, A.strings], Harp: [A.harp, A.harp], Bass: [A.bass, A.bass], Horn: hornA, Drums: march}},
    {name: "Court", bars: COURT, play: {Organ: [B.organ, B.organ], Strings: [B.strings, B.strings], Harp: [B.harp, B.harp], Bass: [B.bass, B.bass], Horn: hornB, Drums: march}},
    {name: "Quiet", bars: QUIET, play: {Organ: [A.organ, B.organ], Strings: [A.strings, B.strings], "Strings filter": auto.dim, Harp: [A.harpSlow, B.harpSlow], Flute: fluteA}},
    {name: "Banners", bars: BANNERS, play: {Organ: [A.organ, A.organ], Strings: [A.strings, A.strings], Harp: [A.harp, A.harp], Bass: [A.bass, A.bass], "Brass chords": [A.brass, A.brass],
      Horn: hornA, Flute: fluteA, Drums: marchFull, FX: [hit]}},
    {name: "Procession", bars: PROCESSION, play: {Organ: [B.organ, B.organ], Strings: [B.strings, B.strings], Harp: [B.harp, B.harp], Bass: [B.bass, B.bass], "Brass chords": [B.brass, B.brass],
      Horn: hornB, Flute: fluteB, Drums: marchFull, FX: [hit]}},
    {name: "Edge out", bars: EDGE, play: {Organ: A.organ, Harp: A.harpSlow}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
