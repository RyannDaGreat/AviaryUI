/**
 * "Pressure": deep cave music. E-flat minor at 48 BPM, no beat, a very slow pulse of 5 seconds a bar. A bare drone on E-flat and
 * B-flat with a sub under it, a dark saw pad that moves one chord every two bars, a low brass groan that swells over four bars, a
 * wind bed filtered down to a rumble, and sonar-like bell pings that fall into a long, high-feedback echo. In the middle a very
 * quiet low-tom heartbeat starts. The loop begins and ends on the bare drone and wind.
 *
 * Harmony (two bars per chord): A Ebm9 - Bmaj7 - Gbmaj7 - Dbmaj9; B Ebm7 - Gbmaj7 - Abm7 - Bbm7.
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, joinBars, slotNotes, hits,
  humanize, scaleVel, pattern, param, automation, rest, place, randomSequence, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "pressure", title: "Pressure", theme: "deep", pool: "day", bpm: 48, swing: 0};

const EDGE = 4, SINK = 8, PRESS = 8, ABYSS = 8, HOLLOW = 8, SURFACE = 4;
const CHORD_BARS = 2;
const COLOR = {drone: PALETTE[6], pad: PALETTE[5], glass: PALETTE[3], groan: PALETTE[8], wind: PALETTE[1], ping: PALETTE[2], heart: PALETTE[0], sub: PALETTE[4], auto: PALETTE[9]};
const LEVEL = {drone: 0.45, pad: 0.38, glass: 0.3, groan: 0.5, wind: 0.4, ping: 0.7, heart: 0.5, sub: 0.3, reverb: 0.9, echo: 0.55, master: 1};
const PAD_DARK = 380, PAD_OPEN = 3200;

const PROG_A = [["Eb", "min9"], ["B", "maj7"], ["Gb", "maj7"], ["Db", "maj9"]];
const PROG_B = [["Eb", "min7"], ["Gb", "maj7"], ["Ab", "min7"], ["Bb", "min7"]];
const PING_TONES = ["Bb6", "Gb6", "Eb7", "Db7", "Bb5", "F6"].map(pitch);

/**
 * Near-pure function (seeded). One sonar ping every `every` bars at a seeded step of the bar, from PING_TONES.
 *
 * Examples:
 *     >>> pings(8, 2, 1).length  // 4
 */
function pings(bars, every, seed) {
  const random = randomSequence(seed);
  return Array.from({length: Math.floor(bars / every)}, (_, index) => ({
    tick: index * every * BAR + Math.floor(random() * 12) * STEP, pitch: PING_TONES[Math.floor(random() * PING_TONES.length)], dur: 3 * STEP, vel: 0.5 + random() * 0.3}));
}

export function build() {
  const space = spaces({decay: 11, time: "1/4d", feedback: 0.6, tone: 2500, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo, echoToReverb: 0.4});
  const droneBus = voiceBus("Drone", COLOR.drone, space, {volume: LEVEL.drone, lowCut: 30, highCut: 1800, reverb: 0.3});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: PAD_DARK, resonance: 1.4, lfoSync: "2/1", lfoDepth: 0.6});
  const padBus = voiceBus("Dark pad", COLOR.pad, space, {volume: LEVEL.pad, lowCut: 90, effects: [padFilter, createEffect("chorus", {rate: 0.1, depth: 9, mix: 0.5})], reverb: 0.45});
  const glassBus = voiceBus("Glass pad", COLOR.glass, space, {volume: LEVEL.glass, pan: 0.25, lowCut: 400, effects: [createEffect("chorus", {rate: 0.12, depth: 10, mix: 0.5})], reverb: 0.6});
  const groanBus = voiceBus("Groan", COLOR.groan, space, {volume: LEVEL.groan, lowCut: 45, highCut: 2500, reverb: 0.5});
  const windFilter = createEffect("filter", {filterType: "bandpass", cutoff: 420, resonance: 1.8, lfoSync: "2/1", lfoDepth: 0.9});
  const windBus = voiceBus("Rumble", COLOR.wind, space, {volume: LEVEL.wind, lowCut: 60, highCut: 2500, effects: [windFilter], reverb: 0.4});
  const pingBus = voiceBus("Pings", COLOR.ping, space, {volume: LEVEL.ping, pan: 0.15, lowCut: 500, highCut: 9000, reverb: 0.65, echo: 0.8});
  const heartBus = voiceBus("Heartbeat", COLOR.heart, space, {volume: LEVEL.heart, lowCut: 30, highCut: 500, reverb: 0.3});
  const subBus = voiceBus("Sub", COLOR.sub, space, {volume: LEVEL.sub, lowCut: 25, highCut: 250, effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.04, release: 0.3})]});
  const mixer = [master(LEVEL.master), droneBus, padBus, glassBus, groanBus, windBus, pingBus, heartBus, subBus, space.reverb, space.echo];

  const drone = voice("Drone", "drone", droneBus, {cutoff: 320});
  const pad = voice("Dark pad", "padSaw", padBus, {cutoff: 700, aA: 3.5, aR: 4.5});
  const glass = voice("Glass pad", "padGlass", glassBus, {cutoff: 3000});
  const groan = voice("Groan", "brass", groanBus, {octave: -1, cutoff: 420, filterEnv: 1.5, fA: 3, fD: 2, aA: 3.5, aS: 0.9, aR: 4, lfoPitch: 9, lfoRate: 0.3, gain: 0.35});
  const wind = voice("Rumble", "wind", windBus, {cutoff: 400, noise: 0.85});
  const ping = voice("Ping", "bell", pingBus, {ratio2: 2.76, ratio3: 5.4, aD: 3.2, mD: 2});
  const sub = voice("Sub", "sub", subBus);
  const heart = drum("Low tom", "tom-low", heartBus, {tune: -12});
  const channels = [drone, pad, glass, groan, wind, ping, sub, heart];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  const chords = (name, prog) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    return {
      pad: part("Pad", COLOR.pad, pad, loose(slotNotes(voicings(prog, pitch("Bb4")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.7}]))),
      glass: part("Glass", COLOR.glass, glass, loose(slotNotes(voicings(prog, pitch("Bb5")).map(tones => tones.slice(-2)), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.5}]))),
      groan: part("Groan", COLOR.groan, groan, slotNotes(roots(prog, pitch("Eb3")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.6}])),
      sub: part("Sub", COLOR.sub, sub, slotNotes(roots(prog, pitch("Eb2")), slot, [{tick: 0, dur: slot - STEP, vel: 0.7}])),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B);
  const long = (name, channel, bars, names, vel) => pattern(name, bars, COLOR.drone, [[channel, names.map(each => ({tick: 0, dur: bars * BAR, vel, pitch: pitch(each)}))]]);
  const droneEdge = long("Drone (edge)", drone, EDGE, ["Eb3", "Bb3"], 0.7), droneAll = long("Drone", drone, 8, ["Eb3", "Bb3"], 0.7);
  const windEdge = long("Rumble (edge)", wind, EDGE, ["Eb3", "Bb3"], 0.6), windAll = long("Rumble", wind, 8, ["Eb3", "Bb3"], 0.6);
  const pingsFew = pattern("Pings (few)", 8, COLOR.ping, [[ping, pings(8, 4, 11)]]), pingsSome = pattern("Pings", 8, COLOR.ping, [[ping, pings(8, 2, 12)]]);
  const pingsMany = pattern("Pings (many)", 8, COLOR.ping, [[ping, pings(8, 1, 13)]]), pingsEdge = pattern("Pings (edge)", 4, COLOR.ping, [[ping, pings(4, 4, 14)]]);
  const heartbeat = pattern("Heartbeat", 2, COLOR.heart, [[heart, scaleVel(hits("X.......x....... ................"), 0.45)]]);

  const padCutoff = param(padBus, "cutoff", padFilter);
  const auto = {
    open: automation("Pad filter opens", COLOR.auto, padCutoff, [[0, PAD_DARK], [SINK * BAR, 1400]]),
    swell: automation("Pad filter swells", COLOR.auto, padCutoff, [[0, 1400], [ABYSS * BAR, PAD_OPEN]]),
    fall: automation("Pad filter falls", COLOR.auto, padCutoff, [[0, PAD_OPEN], [HOLLOW * BAR, PAD_DARK]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {Drone: droneEdge, Rumble: windEdge, Pings: pingsEdge}},
    {name: "Sink", bars: SINK, play: {Drone: droneAll, Rumble: windAll, "Dark pad": A.pad, "Pad filter": auto.open, Sub: A.sub, Pings: pingsFew}},
    {name: "Press", bars: PRESS, play: {Drone: droneAll, Rumble: windAll, "Dark pad": B.pad, Sub: B.sub, Groan: B.groan, Pings: pingsSome, Heartbeat: [place(heartbeat, 8)]}},
    {name: "Abyss", bars: ABYSS, play: {Drone: droneAll, Rumble: windAll, "Dark pad": A.pad, "Pad filter": auto.swell, "Glass pad": A.glass, Sub: A.sub, Groan: A.groan, Pings: pingsMany, Heartbeat: [place(heartbeat, 8)]}},
    {name: "Hollow", bars: HOLLOW, play: {Drone: droneAll, Rumble: windAll, "Dark pad": B.pad, "Pad filter": auto.fall, "Glass pad": B.glass, Pings: pingsSome}},
    {name: "Edge out", bars: SURFACE, play: {Drone: droneEdge, Rumble: windEdge, Pings: pingsEdge}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
