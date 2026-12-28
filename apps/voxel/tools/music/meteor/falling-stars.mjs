/**
 * "Falling Stars": the meteor storm. A minor at 120 BPM, awe and danger at night. A low string ostinato runs in staccato sixteenths,
 * huge toms and impacts land on irregular steps like rocks, a shimmer of tine and glass falls in descending arpeggios like sparks, a
 * choir pad rises, risers and reverse crashes lead into the hits. In the middle a noble eight-bar theme sounds on a brass-like synth (and
 * again, doubled an octave up on tines), then everything breaks apart into the falling sparks and builds again. The first and last four
 * bars are the same soft ostinato, choir and sparse tines, so the loop closes on itself.
 *
 * Harmony (two bars per chord): A Am - F - C - G; Theme Am - F - C - E.
 * Theme (brass, A5 to E6 and a G6): a rising fifth, a step down, a half close on E; bars 1 to 8 over Am F C E.
 */
import {PALETTE, createEffect, voice, drum, voiceBus, spaces, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, transpose,
  humanize, pattern, param, automation, rest, BAR, STEP, PAD_OVERLAP, DRIFT, DRUM_PITCH} from "../underground_lib.js";

export const META = {id: "falling-stars", title: "Falling Stars", theme: "meteor", pool: "day", bpm: 120, swing: 0};

const EDGE = 4, SECTION = 8, FX_BARS = 2;
const CHORD_BARS = 2;
const COLOR = {strings: PALETTE[5], rocks: PALETTE[0], tine: PALETTE[2], glass: PALETTE[3], choir: PALETTE[8], brass: PALETTE[1], fx: PALETTE[7], auto: PALETTE[9]};
const LEVEL = {strings: 0.55, rocks: 0.8, tine: 0.4, glass: 0.35, choir: 0.45, brass: 0.7, fx: 0.55, reverb: 0.8, echo: 0.35, master: 1};
const STRINGS_DARK = 900;

const PROG_A = [["A", "min"], ["F", "maj"], ["C", "maj"], ["G", "maj"]];
const PROG_T = [["A", "min"], ["F", "maj"], ["C", "maj"], ["E", "maj"]];
const THEME = joinBars(["A5:4 E6:8 D6:2 C6:2", "C6:4 D6:4 E6:8", "F6:8 C6:4 A5:4", "A5:6 G5:2 F5:8",
  "G5:4 C6:4 E6:8", "G6:6 E6:2 D6:8", "E6:6 D6:2 B5:4 G#5:4", "G#5:4 B5:4 E6:8"]);
/** Rock landings per section: [bar, step, sample, velocity]. */
const ROCKS = {
  sparse: [[0, 0, "impact", 0.9], [2, 10, "tom", 0.7], [4, 6, "tom", 0.6], [5, 13, "tom", 0.55], [7, 4, "tom", 0.6]],
  storm: [[0, 0, "impact", 1], [1, 3, "tom", 0.8], [1, 11, "tom", 0.7], [2, 6, "tom", 0.85], [2, 14, "tom", 0.6], [3, 9, "tom", 0.8], [4, 0, "impact", 0.9], [4, 12, "tom", 0.75],
    [5, 5, "tom", 0.8], [5, 7, "tom", 0.6], [6, 10, "tom", 0.85], [6, 14, "tom", 0.7], [7, 2, "tom", 0.8], [7, 9, "tom", 0.7], [7, 13, "tom", 0.9]],
  theme: [[0, 0, "impact", 1], [2, 8, "tom", 0.7], [4, 0, "impact", 0.85], [6, 8, "tom", 0.7], [7, 12, "tom", 0.8], [7, 14, "tom", 0.9]],
  breakUp: [[0, 0, "impact", 0.6], [3, 7, "tom", 0.45], [5, 10, "tom", 0.5]],
  fall: [[0, 0, "impact", 0.8], [3, 9, "tom", 0.6], [6, 4, "tom", 0.5]],
};

export function build() {
  const space = spaces({decay: 7, time: "1/4d", feedback: 0.4, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const stringsFilter = createEffect("filter", {filterType: "lowpass", cutoff: STRINGS_DARK, resonance: 1.2});
  const stringsBus = voiceBus("Low strings", COLOR.strings, space, {volume: LEVEL.strings, pan: -0.1, lowCut: 60, effects: [stringsFilter, createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.12})], reverb: 0.2});
  const rocksBus = voiceBus("Rocks", COLOR.rocks, space, {volume: LEVEL.rocks, lowCut: 35, highCut: 9000, effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.02, release: 0.25})], reverb: 0.4, echo: 0.1});
  const tineBus = voiceBus("Sparks (tine)", COLOR.tine, space, {volume: LEVEL.tine, pan: 0.2, lowCut: 700, reverb: 0.5, echo: 0.5});
  const glassBus = voiceBus("Sparks (glass)", COLOR.glass, space, {volume: LEVEL.glass, pan: -0.25, lowCut: 800, highCut: 11000, reverb: 0.6, echo: 0.4});
  const choirBus = voiceBus("Choir pad", COLOR.choir, space, {volume: LEVEL.choir, pan: 0.05, lowCut: 160, highCut: 8000, effects: [createEffect("chorus", {rate: 0.2, depth: 8, mix: 0.4})], reverb: 0.7});
  const brassBus = voiceBus("Brass", COLOR.brass, space, {volume: LEVEL.brass, lowCut: 120, effects: [createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.03, release: 0.2})], reverb: 0.45, echo: 0.15});
  const fxBus = voiceBus("Fx", COLOR.fx, space, {volume: LEVEL.fx, lowCut: 200, reverb: 0.3});
  const mixer = [master(LEVEL.master), stringsBus, rocksBus, tineBus, glassBus, choirBus, brassBus, fxBus, space.reverb, space.echo];

  const strings = voice("Low strings", "strings", stringsBus, {cutoff: 4000, aA: 0.01, aD: 0.12, aS: 0.25, aR: 0.08, unison: 3, lfoPitch: 0, gain: 0.3});
  const impact = drum("Impact", "impact", rocksBus, {gain: 0.9});
  const tom = drum("Rock tom", "tom-low", rocksBus, {gain: 0.9, tune: -5});
  const tine = voice("Sparks (tine)", "tine", tineBus, {aD: 0.5, mD: 0.18, aR: 0.3});
  const glass = voice("Sparks (glass)", "bell", glassBus, {aD: 0.9, mD: 0.5, aR: 0.6, gain: 0.3});
  const choir = voice("Choir pad", "choir", choirBus, {aA: 3, aR: 3.5, lfoPitch: 6, gain: 0.28});
  const brass = voice("Brass", "brass", brassBus, {cutoff: 1500, aA: 0.1, aR: 0.4, gain: 0.3});
  const brassLow = voice("Brass (low)", "brass", brassBus, {cutoff: 1000, octave: -1, aA: 0.12, aR: 0.4, gain: 0.24});
  const riser = drum("Riser", "riser", fxBus, {gain: 0.6});
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus, {gain: 0.7});
  const channels = [strings, impact, tom, tine, glass, choir, brass, brassLow, riser, reverseCrash];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.07, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  /** The ostinato: sixteenths through root, fifth and octave of each chord (one chord per two bars), accents on the beats. */
  const OSTINATO = [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 2, 0, 1, 0, 1, 2];
  const ostinato = (prog, accent) => roots(prog, pitch("A2")).flatMap((root, index) => Array.from({length: slot / STEP}, (_, k) => ({
    tick: index * slot + k * STEP, pitch: root + [0, 7, 12][OSTINATO[k % 16]], dur: Math.round(STEP * 0.8), vel: accent * (k % 4 === 0 ? 1 : 0.6)})));
  const sparks = (prog, {stepTicks, octaves, vel, gate}) => arpeggio(prog.flatMap(set => [set, set]), BAR, {order: "down", stepTicks, octaves, vel, gate});
  const parts = (name, prog, {ostinatoLevel = 0.75, sparkVel = 0.45} = {}) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const sets = voicings(prog, pitch("E5"));
    return {
      strings: part("Strings", COLOR.strings, strings, loose(ostinato(prog, ostinatoLevel))),
      stringsSoft: part("Strings (soft)", COLOR.strings, strings, loose(ostinato(prog, 0.45))),
      tines: part("Tines", COLOR.tine, tine, loose(sparks(sets, {stepTicks: STEP, octaves: 3, vel: sparkVel, gate: 1.6}))),
      tinesSoft: part("Tines (soft)", COLOR.tine, tine, loose(sparks(sets, {stepTicks: 2 * STEP, octaves: 3, vel: sparkVel * 0.7, gate: 2}))),
      tinesDrift: part("Tines (drift)", COLOR.tine, tine, loose(sparks(sets, {stepTicks: 3 * STEP, octaves: 3, vel: sparkVel * 0.8, gate: 2}))),
      glass: part("Glass", COLOR.glass, glass, loose(sparks(voicings(prog, pitch("A5")), {stepTicks: 2 * STEP, octaves: 2, vel: sparkVel * 0.8, gate: 1.8}))),
      choir: part("Choir", COLOR.choir, choir, loose(slotNotes(voicings(prog, pitch("A4")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.6}]))),
    };
  };
  const A = parts("A", PROG_A), T = parts("T", PROG_T), edge = parts("edge", PROG_A.slice(0, 2), {sparkVel: 0.4});
  const brassTune = (name, shiftBy) => pattern(name, 8, COLOR.brass, [[brass, humanize(transpose(melody(THEME, {gate: 0.97, vel: 0.75}), shiftBy), {seed: ++seed, vel: 0.06, timing: DRIFT})],
    [brassLow, humanize(transpose(melody(THEME, {gate: 0.97, vel: 0.6}), shiftBy), {seed: ++seed, vel: 0.06, timing: DRIFT})]]);
  const tuneBrass = brassTune("Theme brass", 0);
  const tuneTines = pattern("Theme tines", 8, COLOR.tine, [[tine, humanize(transpose(melody(THEME, {gate: 0.7, vel: 0.5}), 12), {seed: ++seed, vel: 0.06, timing: DRIFT})]]);
  const rocks = (name, list) => pattern(name, SECTION, COLOR.rocks, [
    [impact, list.filter(([, , kind]) => kind === "impact").map(([bar, step, , vel]) => ({tick: bar * BAR + step * STEP, pitch: DRUM_PITCH, dur: STEP, vel}))],
    [tom, list.filter(([, , kind]) => kind === "tom").map(([bar, step, , vel]) => ({tick: bar * BAR + step * STEP, pitch: DRUM_PITCH, dur: STEP, vel}))]]);
  const rock = Object.fromEntries(Object.entries(ROCKS).map(([name, list]) => [name, rocks(`Rocks ${name}`, list)]));
  const fx = pattern("Fx rise", FX_BARS, COLOR.fx, [[riser, [{tick: 0, pitch: DRUM_PITCH, dur: FX_BARS * BAR, vel: 0.7}]], [reverseCrash, [{tick: BAR, pitch: DRUM_PITCH, dur: BAR, vel: 0.75}]]]);
  const withFx = () => [rest(SECTION - FX_BARS), fx];

  const stringsCutoff = param(stringsBus, "cutoff", stringsFilter);
  const sweep = (name, from, to, bars = SECTION) => automation(name, COLOR.auto, stringsCutoff, [[0, from], [bars * BAR, to]]);
  const volume = (name, bus, from, to, bars = SECTION) => automation(name, COLOR.auto, param(bus, "volume"), [[0, from], [bars * BAR, to]]);
  const auto = {
    open1: sweep("Strings open 1", STRINGS_DARK, 1500), open2: sweep("Strings open 2", 1500, 2600), theme: sweep("Strings theme", 2600, 2000), open3: sweep("Strings open 3", 2000, 3000),
    theme2: sweep("Strings theme 2", 3000, 2400), rise: sweep("Strings rise", STRINGS_DARK, 2600), fall: sweep("Strings fall", 2600, STRINGS_DARK),
    choirUp: volume("Choir rises", choirBus, 0.15, LEVEL.choir), choirFade: volume("Choir fades", choirBus, 0.4, 0.1), choirRise: volume("Choir rises (big)", choirBus, 0.2, 0.65),
    choirDown: volume("Choir falls", choirBus, 0.5, 0.2), choirFull: volume("Choir full", choirBus, LEVEL.choir, 0.55),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {"Low strings": edge.stringsSoft, "Sparks (tine)": edge.tinesSoft, "Choir pad": edge.choir}},
    {name: "Falling", bars: SECTION, play: {"Low strings": A.stringsSoft, "Strings filter": auto.open1, Rocks: rock.sparse, "Sparks (tine)": A.tinesSoft, "Choir pad": A.choir, "Choir volume": auto.choirUp, Fx: withFx()}},
    {name: "Storm", bars: SECTION, play: {"Low strings": A.strings, "Strings filter": auto.open2, Rocks: rock.storm, "Sparks (tine)": A.tines, "Sparks (glass)": A.glass, "Choir pad": A.choir, "Choir volume": auto.choirFull, Fx: withFx()}},
    {name: "Theme", bars: SECTION, play: {"Low strings": T.strings, "Strings filter": auto.theme, Rocks: rock.theme, "Sparks (tine)": T.tinesSoft, "Choir pad": T.choir, Brass: tuneBrass}},
    {name: "Storm again", bars: SECTION, play: {"Low strings": A.strings, "Strings filter": auto.open3, Rocks: rock.storm, "Sparks (tine)": A.tines, "Sparks (glass)": A.glass, "Choir pad": A.choir, Fx: withFx()}},
    {name: "Theme high", bars: SECTION, play: {"Low strings": T.strings, "Strings filter": auto.theme2, Rocks: rock.theme, "Sparks (tine)": tuneTines, "Sparks (glass)": T.glass, "Choir pad": T.choir, Brass: tuneBrass}},
    {name: "Break", bars: SECTION, play: {Rocks: rock.breakUp, "Sparks (tine)": A.tinesDrift, "Sparks (glass)": A.glass, "Choir pad": A.choir, "Choir volume": auto.choirFade, Fx: withFx()}},
    {name: "Rise", bars: SECTION, play: {"Low strings": A.stringsSoft, "Strings filter": auto.rise, Rocks: rock.sparse, "Sparks (tine)": A.tinesSoft, "Choir pad": A.choir, "Choir volume": auto.choirRise, Fx: withFx()}},
    {name: "Last fall", bars: SECTION, play: {"Low strings": A.strings, "Strings filter": auto.fall, Rocks: rock.fall, "Sparks (tine)": A.tines, "Sparks (glass)": A.glass, "Choir pad": A.choir, "Choir volume": auto.choirDown}},
    {name: "Edge out", bars: EDGE, play: {"Low strings": edge.stringsSoft, "Sparks (tine)": edge.tinesSoft, "Choir pad": edge.choir}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
