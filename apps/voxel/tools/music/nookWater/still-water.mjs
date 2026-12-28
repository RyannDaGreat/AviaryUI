/**
 * "Still Water": the drowned cathedral and the sunken library. F Lydian at 60 BPM, no beat. An organ and a glass pad hold the chords
 * two bars each, a deep sub sits on the roots, a harp lets single drops fall into long echoes, and a choir sings long chords in the
 * middle. A far bell tolls at the end of each four-bar phrase and a high tine drips at irregular spots. The first and last four bars
 * are the same thin organ, glass and drips, so the loop closes on itself.
 *
 * Harmony (two bars per chord): A Fmaj7 - Gadd9 - Am7 - Dm7; B Am7 - Dm7 - Gadd9 - Cmaj7; Deep Dm7 - Fmaj7 - Bm7b5 - Cmaj7.
 * The tune is on the harp in the Choir and Return parts (eight bars over the A chords, a rising arpeggio that steps back down).
 */
import {PALETTE, createEffect, voice, voiceBus, spaces, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, closeVoicing,
  chord, randomSequence, humanize, pattern, param, automation, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "still-water", title: "Still Water", theme: "nookWater", pool: "day", bpm: 60, swing: 0};

const EDGE = 4, SURFACE = 8, CHOIR = 8, DEEP = 8, RETURN = 8;
const CHORD_BARS = 2;
const COLOR = {organ: PALETTE[5], glass: PALETTE[3], harp: PALETTE[2], choir: PALETTE[8], sub: PALETTE[4], bell: PALETTE[7], drip: PALETTE[1], auto: PALETTE[9]};
const LEVEL = {organ: 0.4, glass: 0.32, harp: 0.6, choir: 0.5, sub: 0.5, bell: 0.55, drip: 0.4, reverb: 0.95, echo: 0.55, master: 1};

const PROG_A = [["F", "maj7"], ["G", "add9"], ["A", "min7"], ["D", "min7"]];
const PROG_B = [["A", "min7"], ["D", "min7"], ["G", "add9"], ["C", "maj7"]];
const PROG_C = [["D", "min7"], ["F", "maj7"], ["B", "m7b5"], ["C", "maj7"]];
const BELL_TONES = {A: ["D6", "F6"], B: ["A5", "E6"], C: ["C6", "G6"]};
const HARP_TUNE = joinBars(["A5:4 C6:4 E6:8", "D6:6 C6:2 A5:8", "B5:4 D6:4 G6:8", "E6:6 D6:2 B5:8",
  "C6:4 E6:4 G6:8", "E6:6 D6:2 C6:8", "F6:4 E6:4 D6:4 A5:4", "A5:12 -:4"]);

export function build() {
  const space = spaces({decay: 9, time: "1/4d", feedback: 0.5, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const organFilter = createEffect("filter", {filterType: "lowpass", cutoff: 1800, resonance: 0.8, lfoSync: "2/1", lfoDepth: 0.3});
  const organBus = voiceBus("Organ", COLOR.organ, space, {volume: LEVEL.organ, pan: -0.1, lowCut: 90, effects: [organFilter], reverb: 0.55});
  const glassBus = voiceBus("Glass pad", COLOR.glass, space, {volume: LEVEL.glass, pan: 0.2, lowCut: 300, effects: [createEffect("chorus", {rate: 0.12, depth: 10, mix: 0.5})], reverb: 0.6, echo: 0.1});
  const harpBus = voiceBus("Harp", COLOR.harp, space, {volume: LEVEL.harp, pan: -0.15, lowCut: 250, reverb: 0.5, echo: 0.8});
  const choirBus = voiceBus("Choir", COLOR.choir, space, {volume: LEVEL.choir, pan: 0.05, lowCut: 220, highCut: 7000,
    effects: [createEffect("chorus", {rate: 0.2, depth: 8, mix: 0.35})], reverb: 0.75, echo: 0.1});
  const subBus = voiceBus("Sub", COLOR.sub, space, {volume: LEVEL.sub, lowCut: 28, highCut: 300, effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.04, release: 0.3})]});
  const bellBus = voiceBus("Bell", COLOR.bell, space, {volume: LEVEL.bell, pan: 0.25, lowCut: 400, highCut: 8000, reverb: 0.8, echo: 0.5});
  const dripBus = voiceBus("Drip", COLOR.drip, space, {volume: LEVEL.drip, pan: 0.3, lowCut: 600, reverb: 0.5, echo: 0.9});
  const mixer = [master(LEVEL.master), organBus, glassBus, harpBus, choirBus, subBus, bellBus, dripBus, space.reverb, space.echo];

  const organ = voice("Organ", "organ", organBus, {aA: 0.9, aR: 1.6, gain: 0.3});
  const glass = voice("Glass pad", "padGlass", glassBus);
  const harp = voice("Harp", "harp", harpBus, {aD: 1.8, aR: 1.4, mD: 0.2});
  const choir = voice("Choir", "choir", choirBus, {aA: 1.4, aR: 2.6, lfoPitch: 7});
  const sub = voice("Sub", "sub", subBus, {aA: 0.4, aR: 1.2});
  const bell = voice("Bell", "bell", bellBus, {aD: 4, mD: 2.2, aR: 3});
  const drip = voice("Drip", "tine", dripBus, {aD: 0.4, mD: 0.15, aR: 0.4});
  const channels = [organ, glass, harp, choir, sub, bell, drip];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.07, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  /** Drops: one to three high chord tones per chord, at seeded irregular steps. */
  const drops = (prog, dropSeed) => {
    const random = randomSequence(dropSeed);
    return prog.flatMap(([name, quality], index) => {
      const tones = closeVoicing(chord(`${name}0`, quality), pitch("E6"));
      const count = 1 + Math.floor(random() * 3);
      return Array.from({length: count}, () => ({tick: index * slot + Math.floor(random() * 2 * BAR / STEP) * STEP, pitch: tones[Math.floor(random() * tones.length)], dur: 2 * STEP, vel: 0.35 + 0.3 * random()}));
    });
  };
  const bellNotes = tones => tones.map((name, index) => ({tick: (index + 1) * 4 * BAR - 4 * STEP, pitch: pitch(name), dur: 4 * STEP, vel: 0.5}));
  const chords = (name, prog, tonesName) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const doubled = list => list.flatMap(set => [set, set]);
    const bellBars = prog.length * CHORD_BARS === 8 ? bellNotes(BELL_TONES[tonesName]) : [];
    return {
      organ: part("Organ", COLOR.organ, organ, loose(slotNotes(voicings(prog, pitch("D4")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.65}]))),
      glass: part("Glass", COLOR.glass, glass, loose(slotNotes(voicings(prog, pitch("G5")).map(tones => tones.slice(-3)), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.55}]))),
      choir: part("Choir", COLOR.choir, choir, loose(slotNotes(voicings(prog, pitch("A4")).map(tones => tones.slice(0, 3)), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.6}]))),
      sub: part("Sub", COLOR.sub, sub, slotNotes(roots(prog, pitch("C3")), slot, [{tick: 0, dur: slot - STEP, vel: 0.7}])),
      arp: part("Harp drops", COLOR.harp, harp, loose(arpeggio(doubled(voicings(prog, pitch("A5"))), BAR, {stepTicks: 4 * STEP, order: [0, 2, 1, 3, 2, 1], octaves: 2, vel: 0.5, gate: 2}))),
      drips: part("Drips", COLOR.drip, drip, bars === 8 ? loose(drops(prog, 11 + prog.length * 3 + tonesName.charCodeAt(0))) : loose(drops(prog, 7))),
      bells: bellBars.length ? part("Bell", COLOR.bell, bell, bellBars) : null,
    };
  };
  const A = chords("A", PROG_A, "A"), B = chords("B", PROG_B, "B"), C = chords("C", PROG_C, "C"), edge = chords("edge", PROG_A.slice(0, 2), "A");
  const tune = pattern("Harp tune", 8, COLOR.harp, [[harp, humanize(melody(HARP_TUNE, {gate: 1.6, vel: 0.62}), {seed: 41, vel: 0.07, timing: DRIFT})]]);

  const auto = {
    glassUp: automation("Glass swells", COLOR.auto, param(glassBus, "volume"), [[0, 0.15], [SURFACE * BAR, LEVEL.glass]]),
    choirUp: automation("Choir rises", COLOR.auto, param(choirBus, "volume"), [[0, 0.1], [CHOIR * BAR / 2, LEVEL.choir], [CHOIR * BAR, 0.35]]),
    organOpen: automation("Organ opens", COLOR.auto, param(organBus, "cutoff", organFilter), [[0, 1800], [DEEP * BAR / 2, 5200], [DEEP * BAR, 1500]]),
    choirDeep: automation("Choir deep", COLOR.auto, param(choirBus, "volume"), [[0, 0.35], [DEEP * BAR / 2, LEVEL.choir], [DEEP * BAR, 0.3]]),
    glassDown: automation("Glass fades", COLOR.auto, param(glassBus, "volume"), [[0, LEVEL.glass], [RETURN * BAR, 0.15]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {Organ: edge.organ, "Glass pad": edge.glass, Drip: edge.drips}},
    {name: "Surface", bars: SURFACE, play: {Organ: A.organ, "Glass pad": A.glass, "Glass volume": auto.glassUp, Sub: A.sub, Harp: A.arp, Bell: A.bells, Drip: A.drips}},
    {name: "Choir", bars: CHOIR, play: {Organ: B.organ, "Glass pad": B.glass, Choir: B.choir, "Choir volume": auto.choirUp, Sub: B.sub, Harp: tune, Bell: B.bells, Drip: B.drips}},
    {name: "Deep", bars: DEEP, play: {Organ: C.organ, "Organ filter": auto.organOpen, "Glass pad": C.glass, Choir: C.choir, "Choir volume": auto.choirDeep, Sub: C.sub, Harp: C.arp, Bell: C.bells, Drip: C.drips}},
    {name: "Return", bars: RETURN, play: {Organ: A.organ, "Glass pad": A.glass, "Glass volume": auto.glassDown, Sub: A.sub, Harp: tune, Bell: A.bells, Drip: A.drips}},
    {name: "Edge out", bars: EDGE, play: {Organ: edge.organ, "Glass pad": edge.glass, Drip: edge.drips}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
