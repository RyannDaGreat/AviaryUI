/**
 * "Dripstone": cave music, day pool. D dorian at 60 BPM, no real beat. A low drone and a filtered wind bed hold the room; a glass
 * pad and a soft FM pad move chord by chord (two bars each); single high bell notes fall at uneven times into a long echo and a
 * nine-second reverb, like water in a big dark space; a tine arpeggio and a marimba tune come in over the middle, with a very
 * quiet low-tom heartbeat. The last bars thin back to the drone and wind, so the loop point lands on the first bars.
 *
 * Harmony (two bars per chord): A Dm9 - Bbmaj9 - Gm7 - Am7; B Bbmaj7 - C - Dm9 - Am7.
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, scaleVel, pattern, param, automation, rest, place, randomSequence, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "dripstone", title: "Dripstone", theme: "cave", pool: "day", bpm: 60, swing: 0};

/** Section lengths in bars. */
const INTRO = 4, ROOM = 8, WATER = 8, STONE = 8, HOLLOW = 8, RETURN = 8, OUTRO = 4;
/** Bars per chord. */
const CHORD_BARS = 2;
const COLOR = {drone: PALETTE[6], pad: PALETTE[5], glass: PALETTE[3], wind: PALETTE[1], bell: PALETTE[8], tine: PALETTE[2], marimba: PALETTE[7], heart: PALETTE[0], sub: PALETTE[4], auto: PALETTE[9]};
const LEVEL = {drone: 0.4, pad: 0.34, glass: 0.34, soft: 0.28, wind: 0.34, bell: 0.75, tine: 0.6, marimba: 0.65, heart: 0.45, sub: 0.4, reverb: 0.85, echo: 0.5, master: 1};
/** Pad filter: closed (intro and outro), open resting place, and the hollow dip. */
const PAD_CLOSED = 450, PAD_OPEN = 7000, PAD_DIP = 900;

const PROG_A = [["D", "min9"], ["Bb", "maj9"], ["G", "min7"], ["A", "min7"]];
const PROG_B = [["Bb", "maj7"], ["C", "maj"], ["D", "min9"], ["A", "min7"]];
/** The marimba tune over progression A, one text per bar (sixteenth steps). */
const TUNE_A = joinBars(["-:4 A5:6 D6:6", "C6:8 A5:8", "-:2 D6:6 F6:4 D6:4", "C6:12 -:4", "-:4 Bb5:6 D6:6", "G5:8 F5:8", "-:4 E5:4 A5:4 C6:4", "B5:6 A5:10"]);
/** The tune over progression B: it lifts, then falls home. */
const TUNE_B = joinBars(["-:4 D6:6 F6:6", "E6:8 C6:8", "-:2 A5:6 C6:4 E6:4", "D6:12 -:4", "-:4 F6:6 A6:6", "G6:8 E6:8", "-:4 C6:4 E6:4 A5:4", "A5:16"]);
/** Pitches the drips fall on: a high D dorian pentatonic. */
const DRIP_TONES = ["D6", "F6", "A6", "C7", "D7", "G6", "E6"].map(pitch);

/**
 * Near-pure function (seeded). Single bell notes at uneven times over `bars` bars: each bar holds none, one or two drips, chosen from a seeded sequence.
 *
 * Examples:
 *     >>> drips(4, 1, 0.5).every(n => n.tick < 4 * 384)  // true
 */
function drips(bars, seed, density) {
  const random = randomSequence(seed);
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    for (const slot of [0, 1]) {
      if (random() > density) continue;
      const tick = bar * BAR + (slot * 8 + Math.floor(random() * 8)) * STEP;
      notes.push({tick, pitch: DRIP_TONES[Math.floor(random() * DRIP_TONES.length)], dur: 2 * STEP, vel: 0.35 + random() * 0.3});
    }
  }
  return notes;
}

export function build() {
  const space = spaces({decay: 9, time: "1/4d", feedback: 0.5, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const droneBus = voiceBus("Drone", COLOR.drone, space, {volume: LEVEL.drone, lowCut: 30, highCut: 1500, reverb: 0.3});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: PAD_CLOSED, resonance: 1.2, lfoSync: "2/1", lfoDepth: 0.5});
  const padBus = voiceBus("Pad", COLOR.pad, space, {volume: LEVEL.pad, lowCut: 120, effects: [padFilter, createEffect("chorus", {rate: 0.18, depth: 8, mix: 0.45})], reverb: 0.4});
  const glassBus = voiceBus("Glass pad", COLOR.glass, space, {volume: LEVEL.glass, pan: 0.2, lowCut: 300, effects: [createEffect("chorus", {rate: 0.15, depth: 9, mix: 0.5})], reverb: 0.5, echo: 0.1});
  const softBus = voiceBus("Soft pad", COLOR.pad, space, {volume: LEVEL.soft, pan: -0.2, lowCut: 160, reverb: 0.5});
  const windFilter = createEffect("filter", {filterType: "bandpass", cutoff: 900, resonance: 1.5, lfoSync: "2/1", lfoDepth: 1});
  const windBus = voiceBus("Wind", COLOR.wind, space, {volume: LEVEL.wind, lowCut: 250, highCut: 6000, effects: [windFilter], reverb: 0.4});
  const bellBus = voiceBus("Drips", COLOR.bell, space, {volume: LEVEL.bell, pan: 0.1, lowCut: 500, highCut: 9000, reverb: 0.6, echo: 0.6});
  const tineBus = voiceBus("Tine", COLOR.tine, space, {volume: LEVEL.tine, pan: -0.25, lowCut: 300, reverb: 0.45, echo: 0.4});
  const marimbaBus = voiceBus("Marimba", COLOR.marimba, space, {volume: LEVEL.marimba, pan: 0.15, lowCut: 250, reverb: 0.5, echo: 0.35});
  const heartBus = voiceBus("Heartbeat", COLOR.heart, space, {volume: LEVEL.heart, lowCut: 35, highCut: 600, reverb: 0.25});
  const subBus = voiceBus("Sub", COLOR.sub, space, {volume: LEVEL.sub, lowCut: 28, highCut: 300, effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.03, release: 0.25})]});
  const masterTr = master(LEVEL.master);
  const mixer = [masterTr, droneBus, padBus, glassBus, softBus, windBus, bellBus, tineBus, marimbaBus, heartBus, subBus, space.reverb, space.echo];

  const drone = voice("Drone", "drone", droneBus);
  const pad = voice("Dark pad", "padSaw", padBus, {cutoff: 900});
  const glass = voice("Glass pad", "padGlass", glassBus);
  const soft = voice("Soft pad", "padFm", softBus);
  const wind = voice("Wind", "wind", windBus);
  const bell = voice("Drip bell", "bell", bellBus, {aD: 1.6});
  const tine = voice("Tine", "tine", tineBus);
  const marimba = voice("Marimba", "marimba", marimbaBus);
  const sub = voice("Sub", "sub", subBus);
  const heart = drum("Low tom", "tom-low", heartBus, {tune: -9});
  const channels = [drone, pad, glass, soft, wind, bell, tine, marimba, sub, heart];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const holdBar = vel => [{tick: 0, dur: CHORD_BARS * BAR + PAD_OVERLAP, vel}];
  const CENTER = {pad: pitch("D5"), glass: pitch("E5") + 5, soft: pitch("A4"), tine: pitch("A5")};
  const chords = (name, prog) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const rootsLow = roots(prog, pitch("D3"));
    return {
      pad: part("Pad", COLOR.pad, pad, loose(slotNotes(voicings(prog, CENTER.pad), CHORD_BARS * BAR, holdBar(0.7)))),
      glass: part("Glass", COLOR.glass, glass, loose(slotNotes(voicings(prog, CENTER.glass).map(tones => tones.slice(-3)), CHORD_BARS * BAR, holdBar(0.6)))),
      soft: part("Soft pad", COLOR.pad, soft, loose(slotNotes(voicings(prog, CENTER.soft), CHORD_BARS * BAR, holdBar(0.55)))),
      tine: part("Tine", COLOR.tine, tine, loose(arpeggio(voicings(prog, CENTER.tine).flatMap(tones => [tones, tones]), BAR, {stepTicks: 3 * STEP, order: [0, 2, 1, 3, 2, 1], vel: 0.5, gate: 1.4}))),
      sub: part("Sub", COLOR.sub, sub, slotNotes(rootsLow, CHORD_BARS * BAR, [{tick: 0, dur: CHORD_BARS * BAR - STEP, vel: 0.7}])),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B);

  const tuneOf = (name, text, vel, seedOffset) => pattern(name, 8, COLOR.marimba, [[marimba, humanize(melody(text, {gate: 0.9, vel}), {seed: seedOffset, vel: 0.06, timing: DRIFT})]]);
  const tuneA = tuneOf("Marimba tune A", TUNE_A, 0.65, 40), tuneB = tuneOf("Marimba tune B", TUNE_B, 0.7, 41);
  const tuneSoft = tuneOf("Marimba tune (soft)", TUNE_A, 0.4, 42);
  const dripsFor = (name, bars, density, dripSeed) => pattern(name, bars, COLOR.bell, [[bell, drips(bars, dripSeed, density)]]);
  const dripsLight = dripsFor("Drips (few)", 8, 0.3, 1), dripsMore = dripsFor("Drips", 8, 0.55, 2), dripsBreak = dripsFor("Drips (break)", 8, 0.75, 3);
  const dripsEdge = dripsFor("Drips (edge)", 4, 0.3, 4);
  const heartbeat = pattern("Heartbeat", 1, COLOR.heart, [[heart, scaleVel(hits("X.......x......."), 0.38)]]);
  const long = (name, channel, bars, names, vel) => pattern(name, bars, COLOR.drone, [[channel, names.map(each => ({tick: 0, dur: bars * BAR, vel, pitch: pitch(each)}))]]);
  const droneAll = long("Drone", drone, 8, ["D2", "A2"], 0.7);
  const windAll = long("Wind", wind, 8, ["D4", "A4"], 0.6);
  const droneEdge = long("Drone (edge)", drone, 4, ["D2", "A2"], 0.7), windEdge = long("Wind (edge)", wind, 4, ["D4", "A4"], 0.6);

  const padCutoff = param(padBus, "cutoff", padFilter), reverbVolume = param(space.reverb, "volume"), echoVolume = param(space.echo, "volume");
  const auto = {
    open: automation("Pad filter opens", COLOR.auto, padCutoff, [[0, PAD_CLOSED], [ROOM * BAR, PAD_OPEN]]),
    dip: automation("Pad filter dips", COLOR.auto, padCutoff, [[0, PAD_OPEN], [HOLLOW * BAR / 2, PAD_DIP], [HOLLOW * BAR, PAD_OPEN]]),
    close: automation("Pad filter closes", COLOR.auto, padCutoff, [[0, PAD_OPEN], [RETURN * BAR, PAD_CLOSED]]),
    flood: automation("Reverb floods", COLOR.auto, reverbVolume, [[0, LEVEL.reverb], [HOLLOW * BAR / 2, LEVEL.reverb * 1.35], [HOLLOW * BAR, LEVEL.reverb]]),
    echoes: automation("Echo swells", COLOR.auto, echoVolume, [[0, LEVEL.echo], [HOLLOW * BAR / 2, LEVEL.echo * 1.5], [HOLLOW * BAR, LEVEL.echo]]),
  };

  const sections = [
    {name: "Intro", bars: INTRO, play: {Drone: droneEdge, Wind: windEdge, Drips: dripsEdge}},
    {name: "Room", bars: ROOM, play: {Drone: droneAll, Wind: windAll, Pad: A.pad, "Pad filter": auto.open, "Glass pad": [rest(4), place(A.glass, 4)], Drips: dripsLight}},
    {name: "Water", bars: WATER, play: {Drone: droneAll, Wind: windAll, Pad: B.pad, "Glass pad": B.glass, "Soft pad": B.soft, Tine: B.tine, Sub: B.sub, Drips: dripsMore}},
    {name: "Stone", bars: STONE, play: {Drone: droneAll, Pad: A.pad, "Glass pad": A.glass, "Soft pad": A.soft, Tine: A.tine, Sub: A.sub, Marimba: tuneA, Heartbeat: heartbeat, Drips: dripsLight}},
    {name: "Hollow", bars: HOLLOW, play: {Drone: droneAll, Wind: windAll, Pad: B.pad, "Pad filter": auto.dip, "Glass pad": B.glass, "Soft pad": B.soft, Marimba: tuneB, Drips: dripsBreak,
      "Reverb volume": auto.flood, "Echo volume": auto.echoes}},
    {name: "Return", bars: RETURN, play: {Drone: droneAll, Wind: windAll, Pad: A.pad, "Pad filter": auto.close, "Glass pad": A.glass, Tine: A.tine, Sub: A.sub, Marimba: tuneSoft, Drips: dripsLight}},
    {name: "Outro", bars: OUTRO, play: {Drone: droneEdge, Wind: windEdge, Drips: dripsEdge}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
