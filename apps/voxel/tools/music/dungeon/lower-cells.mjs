/**
 * "Lower Cells": dungeon music. F-sharp phrygian at 66 BPM. A muffled sub throb in eighths under a dark saw pad that moves one chord every
 * two bars (the flat second, G, leans on the home chord), a low music-box tune in a long echo, woodblock ticks that fall at uneven times,
 * a low brass groan that swells over the bars, and low toms and distant impacts later on. Tense but slow: nothing rushes. The pit section
 * drops the throb and leaves pad, groan and impacts. The first and last four bars are the same drone and ticks, so the loop closes.
 *
 * Harmony (two bars per chord): A F#m - G - F#m - E; B D - E - F#m - G.
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, hits,
  humanize, scaleVel, pattern, param, automation, randomSequence, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "lower-cells", title: "Lower Cells", theme: "dungeon", pool: "day", bpm: 66, swing: 0};

const EDGE = 4, CELL = 8, CORRIDOR = 8, GATE = 8, PIT = 8, RETURN = 8;
const CHORD_BARS = 2;
const COLOR = {drone: PALETTE[6], pad: PALETTE[5], throb: PALETTE[4], tune: PALETTE[2], groan: PALETTE[8], tick: PALETTE[1], toms: PALETTE[0], fx: PALETTE[9], auto: PALETTE[3]};
const LEVEL = {drone: 0.4, pad: 0.38, throb: 0.55, tune: 0.8, groan: 0.5, tick: 0.55, toms: 0.7, fx: 0.7, reverb: 0.8, echo: 0.5, master: 1};
const PAD_DARK = 500, PAD_OPEN = 4200;
const PROG_A = [["F#", "min7"], ["G", "maj7"], ["F#", "min7"], ["E", "maj"]];
const PROG_B = [["D", "maj7"], ["E", "maj"], ["F#", "min7"], ["G", "maj7"]];
const TUNE_A = joinBars(["-:4 C#6:4 D6:4 C#6:4", "A5:12 -:4", "-:4 B5:4 D6:4 B5:4", "G5:12 -:4", "-:4 C#6:4 F#6:4 E6:4", "D6:8 C#6:8", "-:4 B5:4 E6:4 G#6:4", "F#6:12 E6:4"]);
const TUNE_B = joinBars(["-:4 A5:4 D6:4 F#6:4", "E6:8 D6:8", "-:4 G#5:4 B5:4 E6:4", "D6:12 -:4", "-:4 A5:4 C#6:4 F#6:4", "G6:8 F#6:8", "-:4 B5:4 D6:4 G6:4", "F#6:16"]);

/**
 * Near-pure function (seeded). Woodblock ticks at uneven times: each bar holds none, one or two, never on the downbeat.
 *
 * Examples:
 *     >>> ticks(4, 1).every(n => n.tick % 384 !== 0)  // true
 */
function ticks(bars, seed) {
  const random = randomSequence(seed);
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    for (const half of [0, 1]) {
      if (random() < 0.45) continue;
      notes.push({tick: bar * BAR + (half * 8 + 1 + Math.floor(random() * 7)) * STEP, pitch: 60, dur: STEP, vel: 0.25 + random() * 0.3});
    }
  }
  return notes;
}

export function build() {
  const space = spaces({decay: 7, time: "1/4d", feedback: 0.5, tone: 2800, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo, echoToReverb: 0.35});
  const droneBus = voiceBus("Drone", COLOR.drone, space, {volume: LEVEL.drone, lowCut: 30, highCut: 1500, reverb: 0.3});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: PAD_DARK, resonance: 1.3, lfoSync: "2/1", lfoDepth: 0.5});
  const padBus = voiceBus("Dark pad", COLOR.pad, space, {volume: LEVEL.pad, pan: -0.1, lowCut: 100, effects: [padFilter, createEffect("chorus", {rate: 0.13, depth: 8, mix: 0.45})], reverb: 0.4});
  const throbBus = voiceBus("Throb", COLOR.throb, space, {volume: LEVEL.throb, lowCut: 35, highCut: 600, effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.15})], reverb: 0.1});
  const tuneBus = voiceBus("Music box", COLOR.tune, space, {volume: LEVEL.tune, pan: 0.2, lowCut: 300, highCut: 7000, reverb: 0.55, echo: 0.6});
  const groanBus = voiceBus("Groan", COLOR.groan, space, {volume: LEVEL.groan, lowCut: 45, highCut: 2500, reverb: 0.5});
  const tickBus = voiceBus("Ticks", COLOR.tick, space, {volume: LEVEL.tick, pan: -0.25, lowCut: 400, highCut: 6000, reverb: 0.5, echo: 0.5});
  const tomBus = voiceBus("Toms", COLOR.toms, space, {volume: LEVEL.toms, lowCut: 30, highCut: 3000, effects: [createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.015, release: 0.2})], reverb: 0.5});
  const fxBus = voiceBus("Impacts", COLOR.fx, space, {volume: LEVEL.fx, lowCut: 35, reverb: 0.6});
  const mixer = [master(LEVEL.master), droneBus, padBus, throbBus, tuneBus, groanBus, tickBus, tomBus, fxBus, space.reverb, space.echo];

  const drone = voice("Drone", "drone", droneBus, {cutoff: 300});
  const pad = voice("Dark pad", "padSaw", padBus, {cutoff: 800});
  const throb = voice("Throb", "sub", throbBus, {wave1: "saw", wave2: "square", oscMix: 0.2, sub: 0.6, cutoff: 260, aA: 0.005, aD: 0.18, aS: 0.2, aR: 0.12, gain: 0.55});
  const tune = voice("Music box", "tine", tuneBus, {ratio2: 5.5, ratio3: 2.3, aD: 1.4, aR: 0.8});
  const groan = voice("Groan", "brass", groanBus, {octave: -1, cutoff: 380, filterEnv: 1.6, fA: 3, fD: 2, aA: 3, aS: 0.9, aR: 3.5, lfoPitch: 8, lfoRate: 0.3, gain: 0.35});
  const tick = drum("Woodblock", "perc-wood", tickBus, {tune: 5});
  const tom = drum("Low tom", "tom-low", tomBus, {tune: -8});
  const tomMid = drum("Mid tom", "tom-mid", tomBus, {tune: -10});
  const impact = drum("Impact", "impact", fxBus, {tune: -5});
  const channels = [drone, pad, throb, tune, groan, tick, tom, tomMid, impact];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  const chords = (name, prog) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const rootLow = roots(prog, pitch("F#2"));
    return {
      pad: part("Pad", COLOR.pad, pad, loose(slotNotes(voicings(prog, pitch("C#5")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.7}]))),
      groan: part("Groan", COLOR.groan, groan, slotNotes(rootLow.map(root => root + 12), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.6}])),
      throb: part("Throb", COLOR.throb, throb, loose(slotNotes(rootLow, slot, hits("X.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.", {dur: 2 * STEP})))),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B);
  const long = (name, channel, bars, names, vel) => pattern(name, bars, COLOR.drone, [[channel, names.map(each => ({tick: 0, dur: bars * BAR, vel, pitch: pitch(each)}))]]);
  const droneEdge = long("Drone (edge)", drone, EDGE, ["F#2", "C#3"], 0.7), droneAll = long("Drone", drone, 8, ["F#2", "C#3"], 0.7);
  const tuneOf = (name, text, vel, seedBase) => pattern(name, 8, COLOR.tune, [[tune, humanize(melody(text, {gate: 0.9, vel}), {seed: seedBase, vel: 0.06, timing: DRIFT})]]);
  const tuneA = tuneOf("Tune A", TUNE_A, 0.65, 80), tuneB = tuneOf("Tune B", TUNE_B, 0.7, 81);
  const ticksPattern = (name, bars, tickSeed) => pattern(name, bars, COLOR.tick, [[tick, ticks(bars, tickSeed)]]);
  const ticksEdge = ticksPattern("Ticks (edge)", 4, 5), ticksMain = ticksPattern("Ticks", 8, 6), ticksMore = ticksPattern("Ticks (more)", 8, 7);
  const tomBeat = pattern("Toms", 2, COLOR.toms, [[tom, scaleVel(hits("X.......x.....x. ........x......."), 0.55)], [tomMid, scaleVel(hits("................ ..........x....."), 0.45)]]);
  const hit = pattern("Impact", 4, COLOR.fx, [[impact, hits("x" + ".".repeat(15))]]);

  const padCutoff = param(padBus, "cutoff", padFilter);
  const auto = {
    open: automation("Pad filter opens", COLOR.auto, padCutoff, [[0, PAD_DARK], [CELL * BAR, 1800]]),
    swell: automation("Pad filter swells", COLOR.auto, padCutoff, [[0, 1800], [PIT * BAR / 2, PAD_OPEN], [PIT * BAR, 1800]]),
    close: automation("Pad filter closes", COLOR.auto, padCutoff, [[0, 1800], [RETURN * BAR, PAD_DARK]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {Drone: droneEdge, Woodblock: ticksEdge}},
    {name: "Cell", bars: CELL, play: {Drone: droneAll, "Dark pad": A.pad, "Pad filter": auto.open, Throb: A.throb, Woodblock: ticksMain}},
    {name: "Corridor", bars: CORRIDOR, play: {Drone: droneAll, "Dark pad": B.pad, Throb: B.throb, "Music box": tuneB, Woodblock: ticksMain}},
    {name: "Gate", bars: GATE, play: {Drone: droneAll, "Dark pad": A.pad, Throb: A.throb, "Music box": tuneA, Groan: A.groan, "Low tom": tomBeat, Woodblock: ticksMore}},
    {name: "Pit", bars: PIT, play: {Drone: droneAll, "Dark pad": B.pad, "Pad filter": auto.swell, Groan: B.groan, Impact: [hit, hit], "Low tom": tomBeat, Woodblock: ticksMain}},
    {name: "Return", bars: RETURN, play: {Drone: droneAll, "Dark pad": A.pad, "Pad filter": auto.close, Throb: A.throb, "Music box": tuneA, Woodblock: ticksMain}},
    {name: "Edge out", bars: EDGE, play: {Drone: droneEdge, Woodblock: ticksEdge}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
