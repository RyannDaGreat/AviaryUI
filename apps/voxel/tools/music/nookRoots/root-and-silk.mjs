/**
 * "Root and Silk": the root caverns and the silk warren. D Dorian at 64 BPM, no beat. A marimba turns a five-note wooden figure over the
 * bars (five eighths against an eight-eighth bar, so it only lines up every five bars, a 3+2 feel), a low wooden flute sings a slow tune,
 * a bowed string pad with a wide detune holds the chords, a bass clarinet-like square follows the roots in groups of five sixteenths, and
 * single high sine harmonics glide like threads of silk. A tiny rim click ticks in 3+2. The first and last four bars are the same thin
 * strings, marimba and click, so the loop closes on itself.
 *
 * Harmony (two bars per chord): A Dm7 - Gmaj6 - Am7 - Cmaj7; B Fmaj7 - Em7 - Gmaj6 - Dm7.
 */
import {PALETTE, createEffect, voice, drum, voiceBus, spaces, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, hits,
  humanize, pattern, param, automation, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "root-and-silk", title: "Root and Silk", theme: "nookRoots", pool: "day", bpm: 64, swing: 0};

const EDGE = 4, ROOTS = 4, FLUTE = 8, WARREN = 8, HUSH = 4, RETURN = 8;
const CHORD_BARS = 2;
const FIGURE = 5;  // steps of the wooden figure: 5 eighths, repeated, against an 8-eighth bar
const COLOR = {marimba: PALETTE[2], flute: PALETTE[8], strings: PALETTE[5], bass: PALETTE[4], silk: PALETTE[7], click: PALETTE[0], auto: PALETTE[9]};
const LEVEL = {marimba: 0.6, flute: 0.8, strings: 0.38, bass: 0.5, silk: 0.35, click: 0.4, reverb: 0.8, echo: 0.4, master: 1};
const MARIMBA_DULL = 2200, MARIMBA_BRIGHT = 8000;

const PROG_A = [["D", "min7"], ["G", "maj6"], ["A", "min7"], ["C", "maj7"]];
const PROG_B = [["F", "maj7"], ["E", "min7"], ["G", "maj6"], ["D", "min7"]];
const FLUTE_A = joinBars(["-:4 D5:6 F5:2 A5:4", "G5:6 F5:2 E5:4 D5:4", "B5:6 A5:2 G5:4 D5:4", "E5:8 G5:4 A5:4",
  "C6:6 A5:2 G5:4 E5:4", "A5:8 G5:4 E5:4", "G5:6 E5:2 C5:4 D5:4", "D5:12 -:4"]);
const FLUTE_B = joinBars(["A5:6 C6:2 A5:4 F5:4", "G5:6 E5:2 F5:4 A5:4", "B5:6 A5:2 G5:4 E5:4", "D5:8 E5:4 G5:4",
  "B5:6 G5:2 D5:4 E5:4", "G5:8 A5:4 B5:4", "A5:6 F5:2 D5:4 F5:4", "D5:16"]);
const SILK_A = joinBars(["-:16", "A6:16", "-:16", "D7:8 B6:8", "E7:16", "C7:16", "G6:16", "B6:12 -:4"]);
const SILK_B = joinBars(["C7:16", "A6:16", "B6:16", "G6:16", "D7:16", "B6:16", "A6:16", "F6:12 -:4"]);

export function build() {
  const space = spaces({decay: 7, time: "1/4d", feedback: 0.4, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const marimbaBus = voiceBus("Marimba", COLOR.marimba, space, {volume: LEVEL.marimba, pan: -0.2, lowCut: 120, reverb: 0.35, echo: 0.2});
  const fluteBus = voiceBus("Flute", COLOR.flute, space, {volume: LEVEL.flute, pan: 0.1, lowCut: 200, effects: [createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.02, release: 0.2})], reverb: 0.5, echo: 0.25});
  const stringsBus = voiceBus("Bowed strings", COLOR.strings, space, {volume: LEVEL.strings, pan: 0.15, lowCut: 140, effects: [createEffect("chorus", {rate: 0.18, depth: 9, mix: 0.45})], reverb: 0.5});
  const bassBus = voiceBus("Bass clarinet", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 40, highCut: 900, effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.03, release: 0.25})], reverb: 0.15});
  const silkBus = voiceBus("Silk", COLOR.silk, space, {volume: LEVEL.silk, pan: -0.25, lowCut: 700, reverb: 0.8, echo: 0.5});
  const clickBus = voiceBus("Click", COLOR.click, space, {volume: LEVEL.click, pan: 0.2, lowCut: 300, highCut: 8000, reverb: 0.3, echo: 0.5});
  const mixer = [master(LEVEL.master), marimbaBus, fluteBus, stringsBus, bassBus, silkBus, clickBus, space.reverb, space.echo];

  const marimba = voice("Marimba", "marimba", marimbaBus, {cutoff: MARIMBA_DULL, aD: 0.5, mD: 0.12, gain: 0.5});
  const flute = voice("Flute", "flute", fluteBus, {cutoff: 2600, noise: 0.1, aA: 0.14, aR: 0.5, lfoPitch: 10, gain: 0.42});
  const strings = voice("Bowed strings", "strings", stringsBus, {osc2Detune: 34, spread: 40, cutoff: 1800, aA: 1.8, aR: 2.2, lfoPitch: 7, gain: 0.26});
  const clarinet = voice("Bass clarinet", "sub", bassBus, {wave1: "square", wave2: "triangle", oscMix: 0.3, sub: 0, cutoff: 650, aA: 0.08, aD: 0.2, aS: 0.8, aR: 0.2, gain: 0.45});
  const silk = voice("Silk", "sub", silkBus, {wave1: "sine", wave2: "sine", oscMix: 0, sub: 0, cutoff: 9000, aA: 1.4, aD: 0.5, aS: 0.9, aR: 2.4, glide: 0.7, lfoRate: 5.8, lfoPitch: 22, gain: 0.22});
  const rimClick = drum("Rim click", "rim", clickBus, {gain: 0.5});
  const channels = [marimba, flute, strings, clarinet, silk, rimClick];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.07, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  /** The wooden figure: a five-eighth cycle through the chord tones, restarted on every chord, accents on its first and fourth eighth (3+2). */
  const figure = (sets, accent) => sets.flatMap((tones, index) => Array.from({length: slot / (2 * STEP)}, (_, k) => {
    const place = k % FIGURE;
    return {tick: index * slot + k * 2 * STEP, pitch: tones[[0, 2, 1, 3, 2][place] % tones.length], dur: 3 * STEP,
      vel: accent * (place === 0 ? 1 : place === 3 ? 0.8 : 0.55)};
  }));
  const chords = (name, prog) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const sets = voicings(prog, pitch("D5"));
    const groupsOfFive = [{tick: 0, dur: 9 * STEP, vel: 0.75}, {tick: 10 * STEP, dur: 9 * STEP, vel: 0.55}, {tick: 20 * STEP, dur: 11 * STEP, vel: 0.6}];
    return {
      marimba: part("Marimba", COLOR.marimba, marimba, loose(figure(sets, 0.75))),
      marimbaSoft: part("Marimba (soft)", COLOR.marimba, marimba, loose(figure(sets, 0.5))),
      strings: part("Strings", COLOR.strings, strings, loose(slotNotes(voicings(prog, pitch("A4")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.65}]))),
      bass: part("Bass", COLOR.bass, clarinet, loose(slotNotes(roots(prog, pitch("D3")), slot, groupsOfFive))),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B), edge = chords("edge", PROG_A.slice(0, 2));
  const tune = (name, text, vel, bars = 8) => pattern(name, bars, COLOR.flute, [[flute, humanize(melody(text, {gate: 0.96, vel}), {seed: ++seed, vel: 0.07, timing: DRIFT})]]);
  const fluteA = tune("Flute A", FLUTE_A, 0.7), fluteB = tune("Flute B", FLUTE_B, 0.75);
  const threads = (name, text) => pattern(name, 8, COLOR.silk, [[silk, humanize(melody(text, {gate: 1.15, vel: 0.5}), {seed: ++seed, vel: 0.06, timing: DRIFT})]]);
  const silkA = threads("Silk A", SILK_A), silkB = threads("Silk B", SILK_B);
  const clicks = (name, bars, text, vel) => pattern(name, bars, COLOR.click, [[rimClick, humanize(hits(text), {seed: ++seed, vel, timing: 2})]]);
  const tick = clicks("Click", 1, "g..o.g..o.g..o..", 0.05), tickSoft = clicks("Click (soft)", 1, "g....g....g....g", 0.04);

  const auto = {
    open: automation("Marimba opens", COLOR.auto, param(marimba, "cutoff"), [[0, MARIMBA_DULL], [FLUTE * BAR, MARIMBA_BRIGHT]]),
    stay: automation("Marimba bright", COLOR.auto, param(marimba, "cutoff"), [[0, MARIMBA_BRIGHT], [WARREN * BAR, MARIMBA_BRIGHT]]),
    hush: automation("Marimba dims", COLOR.auto, param(marimba, "cutoff"), [[0, MARIMBA_BRIGHT], [HUSH * BAR, MARIMBA_DULL]]),
    dull: automation("Marimba dull", COLOR.auto, param(marimba, "cutoff"), [[0, MARIMBA_DULL], [EDGE * BAR, MARIMBA_DULL]]),
    stringsUp: automation("Strings swell", COLOR.auto, param(stringsBus, "volume"), [[0, LEVEL.strings], [WARREN * BAR / 2, 0.55], [WARREN * BAR, LEVEL.strings]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {Marimba: edge.marimbaSoft, "Bowed strings": edge.strings, Click: tickSoft}},
    {name: "Roots", bars: ROOTS, play: {Marimba: edge.marimba, "Bowed strings": edge.strings, "Bass clarinet": edge.bass, Click: tick}},
    {name: "Flute", bars: FLUTE, play: {Marimba: A.marimba, "Marimba cutoff": auto.open, "Bowed strings": A.strings, "Bass clarinet": A.bass, Flute: fluteA, Click: tick}},
    {name: "Warren", bars: WARREN, play: {Marimba: B.marimba, "Marimba cutoff": auto.stay, "Bowed strings": B.strings, "Strings volume": auto.stringsUp, "Bass clarinet": B.bass, Flute: fluteB, Silk: silkB,
      Click: tick}},
    {name: "Hush", bars: HUSH, play: {Marimba: edge.marimbaSoft, "Marimba cutoff": auto.hush, "Bowed strings": edge.strings, Silk: pattern("Silk hush", 4, COLOR.silk, [[silk, humanize(melody(joinBars(["-:16", "A6:16", "-:16", "D7:12 -:4"]), {gate: 1.15, vel: 0.45}), {seed: 77, vel: 0.06, timing: DRIFT})]])}},
    {name: "Return", bars: RETURN, play: {Marimba: A.marimba, "Bowed strings": A.strings, "Bass clarinet": A.bass, "Marimba cutoff": auto.stay, Flute: fluteA, Silk: silkA, Click: tick}},
    {name: "Edge out", bars: EDGE, play: {Marimba: edge.marimbaSoft, "Marimba cutoff": auto.dull, "Bowed strings": edge.strings, Click: tickSoft}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
