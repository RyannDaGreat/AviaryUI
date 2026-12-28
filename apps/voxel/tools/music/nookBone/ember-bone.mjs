/**
 * "Ember and Bone": the ossuary and the magma chamber. C minor at 56 BPM, dread and heat, no beat. Two very low drones a fifth apart
 * (C and G) never move; one slow heartbeat (a deep kick and a low tom) beats under them. A low choir walks the chords by step (Cm, Ab,
 * Bb, Gm, two bars each) like a procession, dark bells toll sparsely, hot crackle of high noise ticks comes and goes, and a very airy
 * flute breathes a four-note motif, varied on each chord. Low noise swells breathe like a furnace. The first and last four bars are the
 * same two drones, thin furnace breath and crackle, so the loop closes on itself.
 *
 * Harmony (two bars per chord): Cm - Ab - Bb - Gm over the C and G drones.
 * Flute motif per chord (four notes): A Cm G C Bb G, Ab Eb C Ab C, Bb D Bb F Bb, Gm D Bb G Bb; B a stepwise variant on later rhythm.
 */
import {PALETTE, createEffect, voice, drum, voiceBus, spaces, master, project, voicings, pitch, melody, joinBars, slotNotes, hits,
  randomSequence, humanize, pattern, param, automation, BAR, STEP, PAD_OVERLAP, DRIFT, DRUM_PITCH} from "../underground_lib.js";

export const META = {id: "ember-bone", title: "Ember and Bone", theme: "nookBone", pool: "day", bpm: 56, swing: 0};

const EDGE = 4, EMBER = 4, PROCESSION = 8, BONE = 8, FURNACE = 8;
const CHORD_BARS = 2;
const COLOR = {drone: PALETTE[5], heart: PALETTE[0], choir: PALETTE[8], bell: PALETTE[7], crackle: PALETTE[1], flute: PALETTE[2], wind: PALETTE[3], auto: PALETTE[9]};
const LEVEL = {drone: 0.5, heart: 0.8, choir: 0.5, bell: 0.55, crackle: 0.3, flute: 0.75, wind: 0.5, reverb: 0.9, echo: 0.45, master: 1};
const DRONE_DARK = 220, DRONE_HOT = 950;

const PROG = [["C", "min"], ["Ab", "maj"], ["Bb", "maj"], ["G", "min"]];
const BELL_TONES = ["C5", "Ab4", "Bb4", "G4"];
const MOTIFS_A = [["G5", "C6", "Bb5", "G5"], ["Eb6", "C6", "Ab5", "C6"], ["D6", "Bb5", "F5", "Bb5"], ["D6", "Bb5", "G5", "Bb5"]];
const MOTIFS_B = [["Eb6", "C6", "G5", "C6"], ["Ab5", "C6", "Eb6", "C6"], ["F6", "D6", "Bb5", "D6"], ["G5", "Bb5", "D6", "G6"]];

/**
 * Pure function. Two bars of melody text for a four-note motif: the first note starts after `lead` steps.
 *
 * Examples:
 *     >>> motifBars(["G5", "C6", "Bb5", "G5"], 4)  // ["-:4 G5:8 C6:4", "Bb5:6 G5:10"]
 */
const motifBars = ([first, second, third, fourth], lead) => [`-:${lead} ${first}:${12 - lead} ${second}:4`, `${third}:6 ${fourth}:10`];
const FLUTE_A = joinBars(MOTIFS_A.flatMap(motif => motifBars(motif, 4)));
const FLUTE_B = joinBars(MOTIFS_B.flatMap(motif => motifBars(motif, 8)));

export function build() {
  const space = spaces({decay: 10, time: "1/4d", feedback: 0.5, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const droneFilter = createEffect("filter", {filterType: "lowpass", cutoff: 1400, resonance: 0.8, lfoSync: "2/1", lfoDepth: 0.25});
  const droneBus = voiceBus("Drones", COLOR.drone, space, {volume: LEVEL.drone, lowCut: 24, effects: [droneFilter, createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.05, release: 0.4})], reverb: 0.2});
  const heartBus = voiceBus("Heart", COLOR.heart, space, {volume: LEVEL.heart, lowCut: 30, highCut: 3000, effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.25})], reverb: 0.35});
  const choirBus = voiceBus("Choir", COLOR.choir, space, {volume: LEVEL.choir, pan: 0.05, lowCut: 100, highCut: 5000, effects: [createEffect("chorus", {rate: 0.14, depth: 8, mix: 0.4})], reverb: 0.7, echo: 0.1});
  const bellBus = voiceBus("Bell", COLOR.bell, space, {volume: LEVEL.bell, pan: -0.2, lowCut: 250, highCut: 6500, reverb: 0.8, echo: 0.6});
  const crackleBus = voiceBus("Crackle", COLOR.crackle, space, {volume: LEVEL.crackle, pan: 0.25, lowCut: 4000, reverb: 0.2, echo: 0.2});
  const fluteBus = voiceBus("Flute", COLOR.flute, space, {volume: LEVEL.flute, pan: 0.1, lowCut: 350, effects: [createEffect("compressor", {threshold: -26, ratio: 3, attack: 0.03, release: 0.25})], reverb: 0.75, echo: 0.45});
  const windBus = voiceBus("Furnace", COLOR.wind, space, {volume: LEVEL.wind, pan: -0.1, lowCut: 40, highCut: 3000, reverb: 0.4});
  const mixer = [master(LEVEL.master), droneBus, heartBus, choirBus, bellBus, crackleBus, fluteBus, windBus, space.reverb, space.echo];

  const droneC = voice("Drone C", "drone", droneBus, {aA: 4.5, aR: 5, gain: 0.3});
  const droneG = voice("Drone G", "drone", droneBus, {osc2Detune: 14, lfoRate: 0.05, aA: 5, aR: 5, gain: 0.22});
  const kick = drum("Heart (lub)", "kick-deep", heartBus, {gain: 0.8});
  const tom = drum("Heart (dub)", "tom-low", heartBus, {gain: 0.55, tune: -5});
  const choir = voice("Choir", "choir", choirBus, {aA: 2.2, aR: 3.2, lfoPitch: 6, gain: 0.3});
  const bell = voice("Bell", "bell", bellBus, {aD: 4.5, mD: 2.2, aR: 3.5, gain: 0.35});
  const crackle = drum("Crackle", "hat-pedal", crackleBus, {gain: 0.5, tune: 7});
  const flute = voice("Bone flute", "flute", fluteBus, {cutoff: 3300, noise: 0.3, aA: 0.25, aR: 0.8, lfoPitch: 9, gain: 0.42});
  const wind = voice("Furnace", "wind", windBus, {cutoff: 380, resonance: 2, filterEnv: 1.6, noise: 0.95, fA: 2.2, fR: 2.5, aA: 2.4, aS: 0.9, aR: 2.6, gain: 0.4});
  const channels = [droneC, droneG, kick, tom, choir, bell, crackle, flute, wind];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  const held = (name, bars, color, channel, tone, vel) => pattern(name, bars, color, [[channel, [{tick: 0, pitch: pitch(tone), dur: bars * BAR + PAD_OVERLAP, vel}]]]);
  const drones = bars => ({c: held(`Drone C (${bars})`, bars, COLOR.drone, droneC, "C3", 0.8), g: held(`Drone G (${bars})`, bars, COLOR.drone, droneG, "G3", 0.7)});
  const drone4 = drones(4), drone8 = drones(8);
  const choirSets = voicings(PROG, pitch("G4"));
  const choirPart = pattern("Choir", 8, COLOR.choir, [[choir, loose(slotNotes(choirSets, slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.6}]))]]);
  const bells = pattern("Bells", 8, COLOR.bell, [[bell, BELL_TONES.map((name, index) => ({tick: index * slot + BAR + 8 * STEP, pitch: pitch(name), dur: 4 * STEP, vel: 0.45}))]]);
  const bellsSparse = pattern("Bells (sparse)", 4, COLOR.bell, [[bell, [{tick: BAR + 8 * STEP, pitch: pitch("C5"), dur: 4 * STEP, vel: 0.4}, {tick: 2 * BAR + 8 * STEP, pitch: pitch("G4"), dur: 4 * STEP, vel: 0.35}]]]);
  const flutes = (name, text, vel) => pattern(name, 8, COLOR.flute, [[flute, humanize(melody(text, {gate: 0.95, vel}), {seed: ++seed, vel: 0.08, timing: DRIFT})]]);
  const fluteA = flutes("Flute A", FLUTE_A, 0.6), fluteB = flutes("Flute B", FLUTE_B, 0.65);
  const breath = (name, bars, vel) => pattern(name, bars, COLOR.wind, [[wind, Array.from({length: bars / CHORD_BARS}, (_, index) => ({tick: index * slot, pitch: pitch("C3"), dur: slot - 2 * STEP, vel}))]]);
  const breath4 = breath("Furnace breath (4)", 4, 0.4), breath8 = breath("Furnace breath (8)", 8, 0.55), breath8Hot = breath("Furnace breath (hot)", 8, 0.85);
  const crackles = (name, bars, perBar, crackleSeed) => {
    const random = randomSequence(crackleSeed);
    const notes = Array.from({length: bars}, (_, bar) => Array.from({length: perBar + Math.floor(random() * 3)}, () =>
      ({tick: bar * BAR + Math.floor(random() * BAR / STEP) * STEP, pitch: DRUM_PITCH, dur: STEP, vel: 0.15 + 0.3 * random()}))).flat();
    return pattern(name, bars, COLOR.crackle, [[crackle, notes]]);
  };
  const crackle4 = crackles("Crackle (4)", 4, 1, 5), crackle8 = crackles("Crackle (8)", 8, 3, 6), crackle8Hot = crackles("Crackle (hot)", 8, 6, 7);
  const kit = (name, bars, lub, dub) => pattern(name, bars, COLOR.heart, [[kick, humanize(hits(lub), {seed: ++seed, vel: 0.05, timing: 2})], [tom, humanize(hits(dub), {seed: ++seed, vel: 0.05, timing: 2})]]);
  const heart = kit("Heart", 1, "x...............", "...o............");
  const heartSlow = kit("Heart (slow)", 2, "x...............................", "...o............................");
  const heartHard = kit("Heart (hard)", 1, "X...............", "...x............");

  const auto = {
    droneHot: automation("Drones heat", COLOR.auto, param(droneBus, "cutoff", droneFilter), [[0, 1400], [FURNACE * BAR / 2, 3200], [FURNACE * BAR, 1400]]),
    choirUp: automation("Choir rises", COLOR.auto, param(choirBus, "volume"), [[0, 0.2], [PROCESSION * BAR, LEVEL.choir]]),
    choirHold: automation("Choir holds", COLOR.auto, param(choirBus, "volume"), [[0, LEVEL.choir], [BONE * BAR, 0.4]]),
    choirFull: automation("Choir full", COLOR.auto, param(choirBus, "volume"), [[0, 0.4], [FURNACE * BAR / 2, 0.65], [FURNACE * BAR, 0.3]]),
    furnaceDown: automation("Furnace falls", COLOR.auto, param(windBus, "volume"), [[0, 0.7], [FURNACE * BAR, LEVEL.wind]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {"Drone C": drone4.c, "Drone G": drone4.g, Furnace: breath4, Crackle: crackle4}},
    {name: "Ember", bars: EMBER, play: {"Drone C": drone4.c, "Drone G": drone4.g, Heart: heart, Furnace: breath4, Crackle: crackle4, Bell: bellsSparse}},
    {name: "Procession", bars: PROCESSION, play: {"Drone C": drone8.c, "Drone G": drone8.g, Heart: heartSlow, Choir: choirPart, "Choir volume": auto.choirUp, Bell: bells, Furnace: breath8, Crackle: crackle8}},
    {name: "Bone", bars: BONE, play: {"Drone C": drone8.c, "Drone G": drone8.g, Heart: heart, Choir: choirPart, "Choir volume": auto.choirHold, "Bone flute": fluteA, Bell: bells, Furnace: breath8, Crackle: crackle8}},
    {name: "Furnace", bars: FURNACE, play: {"Drone C": drone8.c, "Drone G": drone8.g, "Drone filter": auto.droneHot, Heart: heartHard, Choir: choirPart, "Choir volume": auto.choirFull, "Bone flute": fluteB,
      Bell: bells, Furnace: breath8Hot, "Furnace volume": auto.furnaceDown, Crackle: crackle8Hot}},
    {name: "Edge out", bars: EDGE, play: {"Drone C": drone4.c, "Drone G": drone4.g, Furnace: breath4, Crackle: crackle4}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
