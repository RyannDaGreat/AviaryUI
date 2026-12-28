/**
 * "Tar and Fern": Dinosaur Valley, primeval wonder and danger. A minor pentatonic (A C D E G) with a flat second (Bb) as its spice, 98 BPM
 * with a triplet-feel swing. Big tuned toms, a conga and a wood block walk like a herd; a deep marimba plays the bass ostinato; a breathy
 * pan-flute-like voice sings the tune; a far low brass drone and a shaker fill the mist. A slow mist opens it, the herd walks, the flute
 * enters, a bright discovery tune lifts onto the C chord, then a predator bridge brings a tom roll, a brass drone, a pulsing sub and
 * stabs that rub A against Bb. The tune returns with a low whistle under it. The first and last four bars are the same thin mist.
 *
 * Harmony (one chord per bar): herd and tune Am7 - Am7 - Cadd9 - Dsus2 (twice); discovery Cadd9 - Cadd9 - Am7 - Dsus2 (twice); predator
 * Am - Bb (four times); mist Am7 - Am7 - Cadd9 - Dsus2.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, roots, pitch, melody, joinBars, slotNotes, hits,
  humanize, crescendo, transpose, withSemis, pattern, param, automation, rest, place, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "tar-and-fern", title: "Tar and Fern", theme: "dinoland", pool: "day", bpm: 98, swing: 0.5};

const MIST = 4, HERD = 8, WALK = 8, DISCOVERY = 8, PREDATOR = 8, REPRISE = 8;
/** An octave in semitones: the low whistle plays the tune one octave under the flute. */
const OCTAVE = 12;
const COLOR = {toms: PALETTE[0], perc: PALETTE[1], marimba: PALETTE[6], flute: PALETTE[8], whistle: PALETTE[7], drone: PALETTE[4], brass: PALETTE[5], stabs: PALETTE[2], sub: PALETTE[3], fx: PALETTE[9], auto: PALETTE[9]};
const LEVEL = {toms: 0.8, perc: 0.75, shaker: 0.7, marimba: 0.65, flute: 1, whistle: 0.6, drone: 0.35, brass: 0.4, stabs: 0.65, sub: 0.3, reverb: 0.55, echo: 0.3, master: 1};
const DRONE_DARK = 500, DRONE_OPEN = 2500;

const PROG_HERD = [["A", "min7"], ["A", "min7"], ["C", "add9"], ["D", "sus2"], ["A", "min7"], ["A", "min7"], ["C", "add9"], ["D", "sus2"]];
const PROG_DISCOVERY = [["C", "add9"], ["C", "add9"], ["A", "min7"], ["D", "sus2"], ["C", "add9"], ["C", "add9"], ["A", "min7"], ["D", "sus2"]];
const PROG_PREDATOR = [["A", "min"], ["Bb", "maj"], ["A", "min"], ["Bb", "maj"], ["A", "min"], ["Bb", "maj"], ["A", "min"], ["Bb", "maj"]];

const TUNE_A = joinBars(["E5:6 A5:4 C6:6", "D6:6 C6:2 Bb5:2 A5:6", "G5:6 E5:4 G5:6", "A5:8 G5:4 E5:4",
  "E5:6 A5:4 C6:6", "E6:6 D6:2 C6:4 A5:4", "D6:4 C6:4 G5:4 E5:4", "D5:4 E5:4 A5:8"]);
const TUNE_B = joinBars(["G5:4 C6:4 E6:8", "D6:6 E6:2 G6:8", "E6:4 C6:4 A5:8", "A5:6 G5:2 E5:4 D5:4",
  "G5:4 C6:4 E6:4 G6:4", "A6:6 G6:2 E6:8", "D6:4 C6:4 E6:4 A5:4", "E5:6 A5:2 D6:8"]);
const MIST_FLUTE = joinBars(["-:4 E6:8 -:4", "-:16", "-:8 D6:6 -:2", "G5:4 -:12"]);
const MIST_MARIMBA = joinBars(["A3:2 -:6 E4:2 -:6", "-:16", "C4:2 -:6 D4:2 -:6", "-:16"]);

export function build() {
  const space = spaces({decay: 5, time: "1/4d", feedback: 0.4, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const tomBus = voiceBus("Toms", COLOR.toms, space, {volume: LEVEL.toms, lowCut: 40, highCut: 7000, reverb: 0.25,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.02, release: 0.2})]});
  const percBus = voiceBus("Percussion", COLOR.perc, space, {volume: LEVEL.perc, pan: 0.2, lowCut: 120, reverb: 0.25, echo: 0.1});
  const shakerBus = voiceBus("Shaker", COLOR.perc, space, {volume: LEVEL.shaker, pan: -0.25, lowCut: 1200, reverb: 0.2});
  const marimbaBus = voiceBus("Marimba bass", COLOR.marimba, space, {volume: LEVEL.marimba, lowCut: 35, highCut: 3500, reverb: 0.2,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.01, release: 0.2})]});
  const fluteBus = voiceBus("Flute", COLOR.flute, space, {volume: LEVEL.flute, pan: 0.1, lowCut: 250, reverb: 0.5, echo: 0.25,
    effects: [createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.02, release: 0.2})]});
  const whistleBus = voiceBus("Low whistle", COLOR.whistle, space, {volume: LEVEL.whistle, pan: -0.2, lowCut: 200, reverb: 0.5, echo: 0.15});
  const droneFilter = createEffect("filter", {filterType: "lowpass", cutoff: DRONE_DARK, resonance: 1, lfoSync: "2/1", lfoDepth: 0.4});
  const droneBus = voiceBus("Mist drone", COLOR.drone, space, {volume: LEVEL.drone, lowCut: 28, effects: [droneFilter], reverb: 0.3});
  const brassBus = voiceBus("Low brass", COLOR.brass, space, {volume: LEVEL.brass, lowCut: 40, reverb: 0.45, echo: 0.1,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.05, release: 0.3})]});
  const stabBus = voiceBus("Stabs", COLOR.stabs, space, {volume: LEVEL.stabs, pan: 0.15, lowCut: 250, reverb: 0.4, echo: 0.2});
  const subBus = voiceBus("Sub", COLOR.sub, space, {volume: LEVEL.sub, lowCut: 26, highCut: 400,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.03, release: 0.25})]});
  const mixer = [master(LEVEL.master), tomBus, percBus, shakerBus, marimbaBus, fluteBus, whistleBus, droneBus, brassBus, stabBus, subBus, space.reverb, space.echo];

  const marimba = voice("Marimba bass", "marimba", marimbaBus, {gain: 0.6});
  const marimbaHigh = voice("Marimba", "marimba", marimbaBus, {aD: 0.5, gain: 0.45});
  const flute = voice("Pan flute", "flute", fluteBus, {noise: 0.14, cutoff: 4200, aA: 0.07, aS: 0.8, aR: 0.3, lfoPitch: 9, gain: 0.45});
  const whistle = voice("Low whistle", "flute", whistleBus, {noise: 0.05, cutoff: 2400, aA: 0.12, lfoPitch: 8, gain: 0.4});
  const drone = voice("Mist drone", "drone", droneBus, {gain: 0.32});
  const brass = voice("Low brass drone", "brass", brassBus, {cutoff: 480, filterEnv: 1.2, aA: 2.5, aD: 1, aS: 0.9, aR: 3, fA: 2, unison: 3, gain: 0.3});
  const stabs = voice("Stabs", "strings", stabBus, {cutoff: 3000, filterEnv: 2, fD: 0.12, fS: 0.2, aA: 0.005, aD: 0.18, aS: 0.15, aR: 0.12, gain: 0.3});
  const sub = voice("Sub pulse", "sub", subBus, {aD: 0.2, aS: 0.6, aR: 0.1, gain: 0.55});
  const tomLow = drum("Tom low", "tom-low", tomBus, {tune: -7, gain: 0.9});
  const tomMid = drum("Tom mid", "tom-mid", tomBus, {tune: -4, gain: 0.7});
  const tomHigh = drum("Tom high", "tom-high", tomBus, {tune: -2, gain: 0.6});
  const conga = drum("Conga", "conga", percBus, {gain: 0.7});
  const wood = drum("Wood block", "perc-wood", percBus, {gain: 0.6});
  const shaker = drum("Shaker", "shaker", shakerBus, {gain: 0.7});
  const channels = [marimba, marimbaHigh, flute, whistle, drone, brass, stabs, sub, tomLow, tomMid, tomHigh, conga, wood, shaker];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const tight = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: 2});
  /** One long note per chord tone of the drone (root and fifth), held the whole pattern. */
  const longNotes = (name, bars, color, channel, pitches, vel) => pattern(name, bars, color, [[channel, pitches.map(each => ({tick: 0, dur: bars * BAR + PAD_OVERLAP, vel, pitch: each}))]]);
  const parts = (label, prog) => ({
    marimba: pattern(`Marimba bass ${label}`, prog.length, COLOR.marimba, [[marimba, tight(slotNotes(roots(prog, pitch("A2")), BAR,
      withSemis(hits("X..o..x.o..x.o..", {dur: 2 * STEP}), [0, 7, 12, 7, 0, 7])))]]),
    subPulse: pattern(`Sub pulse ${label}`, prog.length, COLOR.sub, [[sub, tight(slotNotes(roots(prog, pitch("A2")), BAR, hits("x.x.x.x.x.x.x.x.", {dur: 2 * STEP})))]]),
  });
  const H = parts("herd", PROG_HERD), D = parts("discovery", PROG_DISCOVERY), P = parts("predator", PROG_PREDATOR);

  const root = pitch("A2"), fifth = pitch("E3");
  const mistDrone = longNotes("Mist drone (edge)", MIST, COLOR.drone, drone, [root, fifth, pitch("A3")], 0.55);
  const herdDrone = longNotes("Mist drone", HERD, COLOR.drone, drone, [root, fifth, pitch("A3")], 0.6);
  const brassDrone = longNotes("Low brass drone", HERD, COLOR.brass, brass, [root, fifth], 0.7);
  const line = (name, text, channel, color, vel, semis = 0) => pattern(name, 8, color, [[channel, loose(transpose(melody(text, {gate: 0.96, vel}), semis))]]);
  const tuneA = line("Tune A", TUNE_A, flute, COLOR.flute, 0.75), tuneB = line("Tune B", TUNE_B, flute, COLOR.flute, 0.8);
  const whistleA = line("Whistle A", TUNE_A, whistle, COLOR.whistle, 0.6, -OCTAVE), whistleB = line("Whistle B", TUNE_B, whistle, COLOR.whistle, 0.6, -OCTAVE);
  const mistFlute = pattern("Mist flute", MIST, COLOR.flute, [[flute, loose(melody(MIST_FLUTE, {gate: 1, vel: 0.5}))]]);
  const mistMarimba = pattern("Mist marimba", MIST, COLOR.marimba, [[marimbaHigh, loose(melody(MIST_MARIMBA, {gate: 1, vel: 0.55}))]]);
  const stabNotes = [pitch("A4"), pitch("Bb4"), pitch("E5")];
  const stabBar = (steps, bar, extra = []) => [...stabNotes, ...extra].flatMap(each => hits(steps, {dur: 2 * STEP, offset: bar * BAR}).map(hit => ({...hit, pitch: each})));
  const stabsA = pattern("Stabs", 4, COLOR.stabs, [[stabs, loose([...stabBar("x......x........", 0), ...stabBar("x...............", 1),
    ...stabBar("x......x.....x..", 2, [pitch("F5")]), ...stabBar("x.......x.......", 3)])]]);

  const kit = (name, bars, partsList) => pattern(name, bars, COLOR.toms, partsList.map(([channel, steps]) => [channel, humanize(hits(steps), {seed: ++seed, vel: 0.07, timing: 2})]));
  const herdBeat = kit("Herd", 1, [[tomLow, "X.......x...x..."], [tomMid, "....x.....g...x."], [conga, "..g.g.x...g.g.x."], [wood, "o.....o...o....."], [shaker, "o.o.o.o.o.o.o.o."]]);
  const herdFull = kit("Herd (full)", 1, [[tomLow, "X.......x...x..."], [tomMid, "....x.....g...x."], [tomHigh, "..........g.g..x"], [conga, "..g.g.x...g.g.x."], [wood, "o...o.o...o.o..."], [shaker, "x.o.x.o.x.o.x.o."]]);
  const mistBeat = kit("Mist beat", 2, [[tomLow, "X.............g."], [shaker, "g.g.g.g.g.g.g.g.g.g.g.g.g.g.g.g."]]);
  const predBeat = kit("Predator", 1, [[tomLow, "X..x..x.X..x..x."], [tomMid, "........g...g..."], [shaker, "..g...g...g...g."]]);
  const fill = kit("Fill", 1, [[tomLow, "X.......x......."], [tomMid, "........x.x....."], [tomHigh, "............x.x."], [conga, "..............xx"]]);
  const roll = pattern("Tom roll", 2, COLOR.toms, [[tomMid, crescendo(hits("x".repeat(32)), 0.3, 1)], [tomLow, crescendo(hits("x...".repeat(8)), 0.3, 1)]]);

  const droneCutoff = param(droneBus, "cutoff", droneFilter);
  const auto = {
    menace: automation("Drone filter opens", COLOR.auto, droneCutoff, [[0, DRONE_DARK], [PREDATOR * BAR, DRONE_OPEN]]),
    settle: automation("Drone filter settles", COLOR.auto, droneCutoff, [[0, DRONE_OPEN], [4 * BAR, DRONE_DARK]]),
  };

  const edge = {"Mist drone": mistDrone, Marimba: mistMarimba, Flute: mistFlute, Toms: mistBeat};
  const sections = [
    {name: "Mist", bars: MIST, play: edge},
    {name: "Herd", bars: HERD, play: {"Mist drone": herdDrone, "Marimba bass": H.marimba, Toms: [place(herdBeat, 7), fill]}},
    {name: "Walk", bars: WALK, play: {"Mist drone": herdDrone, "Marimba bass": H.marimba, Flute: tuneA, Toms: [place(herdBeat, 7), fill]}},
    {name: "Discovery", bars: DISCOVERY, play: {"Mist drone": herdDrone, "Marimba bass": D.marimba, Flute: tuneB, Toms: [place(herdFull, 7), fill]}},
    {name: "Herd again", bars: HERD, play: {"Mist drone": herdDrone, "Low brass": brassDrone, "Marimba bass": H.marimba, Flute: tuneA, Whistle: whistleA, Toms: [place(herdFull, 7), fill]}},
    {name: "Predator", bars: PREDATOR, play: {"Mist drone": herdDrone, "Drone filter": auto.menace, "Low brass": brassDrone, "Sub pulse": P.subPulse, Stabs: [rest(4), stabsA], Toms: [place(predBeat, 6), roll]}},
    {name: "Reprise", bars: REPRISE, play: {"Mist drone": herdDrone, "Drone filter": [place(auto.settle, 4), rest(4)], "Low brass": brassDrone, "Marimba bass": H.marimba, Flute: tuneA, Whistle: whistleA, Toms: [place(herdFull, 7), fill]}},
    {name: "Discovery again", bars: DISCOVERY, play: {"Mist drone": herdDrone, "Low brass": brassDrone, "Marimba bass": D.marimba, Flute: tuneB, Whistle: whistleB, Toms: [place(herdFull, 7), fill]}},
    {name: "Mist out", bars: MIST, play: edge},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
