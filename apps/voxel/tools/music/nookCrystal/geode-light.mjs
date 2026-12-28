/**
 * "Geode Light": the crystal geode hall, the fossil gallery and the rime hollows. A Lydian at 72 BPM, no beat. Two glass pads shimmer
 * under a slow chorus, a very quiet arpeggio of tines sparkles high up and changes chord every two bars, long bells ring out a slow
 * four-note motif (E F# A G#), a soft round sub sits on the roots and bands of high noise swell like frost. The middle is a
 * whole-tone passage (A B C# D# F G, augmented triads): the same glass, but nothing is in key any more. The first and last four bars
 * are the same thin pad and slow tines, so the loop closes on itself.
 *
 * Harmony (two bars per chord): A Amaj7 - Badd9 - F#m7 - Emaj7; B C#m7 - Badd9 - F#m7 - Amaj7; Strange A+ - B+ - A+ - B+.
 */
import {PALETTE, createEffect, voice, voiceBus, spaces, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio,
  randomSequence, humanize, pattern, param, automation, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "geode-light", title: "Geode Light", theme: "nookCrystal", pool: "day", bpm: 72, swing: 0};

const EDGE = 4, GLOW = 8, FACETS = 8, STRANGE = 8, LIGHT = 8, RIME = 4;
const CHORD_BARS = 2;
const COLOR = {glass: PALETTE[3], rime: PALETTE[2], tine: PALETTE[1], bell: PALETTE[7], sub: PALETTE[4], air: PALETTE[8], auto: PALETTE[9]};
const LEVEL = {glass: 0.4, rime: 0.3, tine: 0.34, bell: 0.7, sub: 0.35, air: 0.3, reverb: 0.95, echo: 0.5, master: 1};
const PAD_DIM = 1800, PAD_BRIGHT = 9000;

const PROG_A = [["A", "maj7"], ["B", "add9"], ["F#", "min7"], ["E", "maj7"]];
const PROG_B = [["C#", "min7"], ["B", "add9"], ["F#", "min7"], ["A", "maj7"]];
/** Two augmented triads, the only chords of the whole-tone scale A B C# D# F G (MIDI, A4 up). */
const STRANGE_SETS = [[57, 61, 65], [59, 63, 67], [61, 65, 69], [63, 67, 71]];
const WHOLE_TONE = [69, 71, 73, 75, 77, 79];
const BELL_A = joinBars(["-:4 E6:12", "-:16", "-:4 F#6:12", "-:16", "-:4 A6:12", "-:16", "-:4 G#6:12", "-:16"]);
const BELL_B = joinBars(["-:4 E6:12", "-:16", "-:4 D#6:12", "-:16", "-:4 A6:12", "-:16", "-:4 C#7:12", "-:16"]);
const BELL_STRANGE = joinBars(["-:16", "-:16", "-:4 F6:12", "-:16", "-:16", "-:16", "-:4 G6:12", "-:16"]);

export function build() {
  const space = spaces({decay: 9, time: "1/4d", feedback: 0.45, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const glassFilter = createEffect("filter", {filterType: "lowpass", cutoff: PAD_DIM, resonance: 0.8, lfoSync: "2/1", lfoDepth: 0.35});
  const glassBus = voiceBus("Glass pad", COLOR.glass, space, {volume: LEVEL.glass, pan: -0.15, lowCut: 250, effects: [glassFilter, createEffect("chorus", {rate: 0.1, depth: 11, mix: 0.55})], reverb: 0.6});
  const rimeBus = voiceBus("Rime pad", COLOR.rime, space, {volume: LEVEL.rime, pan: 0.2, lowCut: 500, effects: [createEffect("chorus", {rate: 0.17, depth: 9, mix: 0.5})], reverb: 0.7, echo: 0.1});
  const tineBus = voiceBus("Tine", COLOR.tine, space, {volume: LEVEL.tine, pan: 0.1, lowCut: 600, highCut: 12000, reverb: 0.55, echo: 0.55});
  const bellBus = voiceBus("Bell", COLOR.bell, space, {volume: LEVEL.bell, pan: -0.1, lowCut: 450, highCut: 9000, reverb: 0.8, echo: 0.45});
  const subBus = voiceBus("Sub", COLOR.sub, space, {volume: LEVEL.sub, lowCut: 30, highCut: 300, effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.04, release: 0.3})]});
  const airBus = voiceBus("Frost air", COLOR.air, space, {volume: LEVEL.air, pan: 0.05, lowCut: 3000, reverb: 0.5});
  const mixer = [master(LEVEL.master), glassBus, rimeBus, tineBus, bellBus, subBus, airBus, space.reverb, space.echo];

  const glass = voice("Glass pad", "padGlass", glassBus, {aA: 3, aR: 4});
  const rime = voice("Rime pad", "padGlass", rimeBus, {octave: 1, osc2Semi: 7, aA: 3.5, aR: 4.5, gain: 0.2});
  const tine = voice("Tine", "tine", tineBus, {aD: 0.6, mD: 0.25, aR: 0.4});
  const bell = voice("Bell", "bell", bellBus, {aD: 5, mD: 2.5, aR: 3.5});
  const sub = voice("Sub", "sub", subBus, {aA: 0.5, aR: 1.2, gain: 0.45});
  const air = voice("Frost air", "wind", airBus, {cutoff: 6500, resonance: 2, filterEnv: 0.4, noise: 0.9, aA: 5, aR: 4, fA: 4, fR: 4, gain: 0.3});
  const channels = [glass, rime, tine, bell, sub, air];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.08, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  const chords = (name, prog) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const doubled = list => list.flatMap(set => [set, set]);
    const sets = voicings(prog, pitch("E5"));
    return {
      glass: part("Glass", COLOR.glass, glass, loose(slotNotes(sets, slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.65}]))),
      rime: part("Rime", COLOR.rime, rime, loose(slotNotes(voicings(prog, pitch("C5")).map(tones => tones.slice(-3)), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.55}]))),
      tine: part("Tine", COLOR.tine, tine, loose(arpeggio(doubled(sets), BAR, {stepTicks: STEP, octaves: 2, vel: 0.5, gate: 1.8}))),
      tineSlow: part("Tine (slow)", COLOR.tine, tine, loose(arpeggio(doubled(sets), BAR, {stepTicks: 4 * STEP, order: [0, 2, 1, 3], octaves: 2, vel: 0.5, gate: 3}))),
      sub: part("Sub", COLOR.sub, sub, slotNotes(roots(prog, pitch("A2")), slot, [{tick: 0, dur: slot - STEP, vel: 0.7}])),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B), edge = chords("edge", PROG_A.slice(0, 2)), rimeBars = chords("rime", PROG_B.slice(0, 2));

  const random = randomSequence(23);
  const sparkleOrder = Array.from({length: 16}, () => Math.floor(random() * 2 * WHOLE_TONE.length));
  const strange = {
    glass: pattern("Glass strange", STRANGE, COLOR.glass, [[glass, loose(slotNotes(STRANGE_SETS, slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.65}]))]]),
    rime: pattern("Rime strange", STRANGE, COLOR.rime, [[rime, loose(slotNotes(STRANGE_SETS.map(set => set.map(tone => tone - 12)), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.55}]))]]),
    tine: pattern("Tine strange", STRANGE, COLOR.tine, [[tine, loose(arpeggio(Array(8).fill(WHOLE_TONE), BAR, {stepTicks: STEP, order: sparkleOrder, octaves: 2, vel: 0.45, gate: 1.8}))]]),
    sub: pattern("Sub strange", STRANGE, COLOR.sub, [[sub, slotNotes([pitch("A2")], STRANGE * BAR, [{tick: 0, dur: STRANGE * BAR - STEP, vel: 0.6}])]]),
  };
  const bells = (name, text, vel) => pattern(name, 8, COLOR.bell, [[bell, humanize(melody(text, {gate: 1.1, vel}), {seed: ++seed, vel: 0.06, timing: DRIFT})]]);
  const bellA = bells("Bell A", BELL_A, 0.6), bellB = bells("Bell B", BELL_B, 0.6), bellStrange = bells("Bell strange", BELL_STRANGE, 0.55);
  const swell = (name, length) => pattern(name, length, COLOR.air, [[air, [{tick: 0, pitch: pitch("A5"), dur: length * BAR - STEP, vel: 0.6}]]]);
  const airEight = swell("Frost air (8)", 8), airFour = swell("Frost air (4)", 4);

  const glassCutoff = param(glassBus, "cutoff", glassFilter);
  const auto = {
    open: automation("Glass opens", COLOR.auto, glassCutoff, [[0, PAD_DIM], [GLOW * BAR, PAD_BRIGHT]]),
    strange: automation("Glass strange", COLOR.auto, glassCutoff, [[0, PAD_BRIGHT], [STRANGE * BAR / 2, 4000], [STRANGE * BAR, PAD_BRIGHT]]),
    close: automation("Glass closes", COLOR.auto, glassCutoff, [[0, PAD_BRIGHT], [RIME * BAR, PAD_DIM]]),
    tineUp: automation("Tine rises", COLOR.auto, param(tineBus, "volume"), [[0, 0.15], [FACETS * BAR, LEVEL.tine]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {"Glass pad": edge.glass, "Rime pad": edge.rime, Tine: edge.tineSlow}},
    {name: "Glow", bars: GLOW, play: {"Glass pad": A.glass, "Glass filter": auto.open, "Rime pad": A.rime, Sub: A.sub, Bell: bellA, "Frost air": airEight}},
    {name: "Facets", bars: FACETS, play: {"Glass pad": B.glass, "Rime pad": B.rime, Tine: B.tine, "Tine volume": auto.tineUp, Sub: B.sub, Bell: bellB}},
    {name: "Strange", bars: STRANGE, play: {"Glass pad": strange.glass, "Glass filter": auto.strange, "Rime pad": strange.rime, Tine: strange.tine, Sub: strange.sub, Bell: bellStrange, "Frost air": airEight}},
    {name: "Light", bars: LIGHT, play: {"Glass pad": A.glass, "Rime pad": A.rime, Tine: A.tine, Sub: A.sub, Bell: bellA}},
    {name: "Rime", bars: RIME, play: {"Glass pad": rimeBars.glass, "Glass filter": auto.close, "Rime pad": rimeBars.rime, Tine: rimeBars.tineSlow, "Frost air": airFour}},
    {name: "Edge out", bars: EDGE, play: {"Glass pad": edge.glass, "Rime pad": edge.rime, Tine: edge.tineSlow}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
