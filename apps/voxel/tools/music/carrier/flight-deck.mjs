/**
 * "Flight Deck": the soaring theme of the aircraft carrier. D major at 104 BPM, a march with a rolling swing. A horn tune climbs a fifth
 * and steps down over a snare march, warm strings answer it with a counter-line, a glockenspiel sparkles on top. The second tune is in the
 * relative minor (B minor). A quiet "radar" bridge leaves only a pulsing sub, a ping and a solo trumpet; a snare roll and a rising pad lead
 * into the big final statement, the first tune a fourth higher (G major), played twice. The first and last four bars are the same thin
 * pad, glockenspiel and rim tick, so the loop closes.
 *
 * Harmony (one chord per bar): A D - A - Bm - G - D - Em - A - D; B Bm - G - D - A - Bm - G - Em - F#m; radar Bm7 - Gmaj7 - Bm7 - Aadd9 -
 * Bm7 - Gmaj7 - Aadd9 - Aadd9; build C - Am - D - D; final = A a fourth up (G - D - Em - C - G - Am - D - G); thin edge D - A - Bm - G.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, scaleVel, transpose, snareRoll, pattern, param, automation, rest, place, BAR, BEAT, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "flight-deck", title: "Flight Deck", theme: "carrier", pool: "day", bpm: 104, swing: 0.2};

const EDGE = 4, MARCH = 8, MINOR = 8, RADAR = 8, BUILD = 4;
/** Semitones of the final statement: a fourth up. */
const FOURTH = 5;
/** Lengths in seconds of the kit's riser and reverse crash: started so that they end on the next downbeat. */
const RISER_SECONDS = 4, REVERSE_CRASH_SECONDS = 2;
const TICKS_PER_SECOND = BEAT * META.bpm / 60;
const COLOR = {horn: PALETTE[8], brass: PALETTE[7], strings: PALETTE[5], counter: PALETTE[6], glock: PALETTE[2], pad: PALETTE[3], bass: PALETTE[4], drums: PALETTE[0], fx: PALETTE[9], auto: PALETTE[1]};
const LEVEL = {horn: 0.85, brass: 0.5, trumpet: 0.8, strings: 0.5, counter: 0.4, glock: 0.45, pad: 0.4, bass: 0.55, drums: 0.7, ping: 0.4, reverb: 0.6, echo: 0.35, master: 1};
const PAD_DARK = 6000, PAD_LOW = 500, PAD_BRIGHT = 14000;

const PROG_A = [["D", "maj"], ["A", "maj"], ["B", "min"], ["G", "maj"], ["D", "maj"], ["E", "min"], ["A", "maj"], ["D", "maj"]];
const PROG_A_UP = [["G", "maj"], ["D", "maj"], ["E", "min"], ["C", "maj"], ["G", "maj"], ["A", "min"], ["D", "maj"], ["G", "maj"]];
const PROG_B = [["B", "min"], ["G", "maj"], ["D", "maj"], ["A", "maj"], ["B", "min"], ["G", "maj"], ["E", "min"], ["F#", "min"]];
const PROG_RADAR = [["B", "min7"], ["G", "maj7"], ["B", "min7"], ["A", "add9"], ["B", "min7"], ["G", "maj7"], ["A", "add9"], ["A", "add9"]];
const PROG_BUILD = [["C", "maj"], ["A", "min"], ["D", "maj"], ["D", "maj"]];
const PROG_EDGE = [["D", "maj"], ["A", "maj"], ["B", "min"], ["G", "maj"]];

const TUNE_A = joinBars(["D5:4 A5:6 G5:2 F#5:4", "E5:4 A5:8 B5:2 C#6:2", "D6:6 C#6:2 B5:4 F#5:4", "B5:6 A5:2 G5:4 D5:4",
  "F#5:4 D6:6 C#6:2 B5:4", "B5:4 G6:6 F#6:2 E6:4", "E6:6 D6:2 C#6:4 E6:4", "D6:12 -:4"]);
const TUNE_B = joinBars(["B5:6 D6:2 F#6:8", "E6:4 D6:4 B5:8", "A5:4 D6:6 C#6:2 A5:4", "E6:8 C#6:4 A5:4",
  "D6:4 F#6:6 E6:2 D6:4", "D6:4 G6:6 F#6:2 E6:4", "G6:6 E6:2 B5:4 E6:4", "C#6:8 A5:4 F#5:4"]);
const COUNTER_A = joinBars(["A4:8 F#4:8", "E4:8 C#5:8", "D5:8 B4:8", "D5:8 G4:8", "A4:8 D5:8", "B4:8 G4:8", "E5:8 C#5:8", "D5:16"]);
const COUNTER_B = joinBars(["F#4:8 B4:8", "G4:8 B4:8", "A4:8 F#4:8", "C#5:8 E5:8", "D5:8 B4:8", "B4:8 D5:8", "E5:8 G4:8", "A4:8 F#4:8"]);
const TRUMPET = joinBars(["-:4 F#5:6 B5:6", "D6:8 B5:4 G5:4", "-:4 D6:6 C#6:6", "E6:8 C#6:8", "-:4 F#5:6 B5:6", "D6:6 E6:2 D6:4 B5:4", "C#6:8 E6:8", "E6:12 -:4"]);
const PING = joinBars(["B6:2 -:14", "-:16", "B6:2 -:14", "B6:2 -:6 F#6:2 -:6", "B6:2 -:14", "-:16", "B6:2 -:14", "B6:2 -:6 F#6:2 -:6"]);
const GLOCK_EDGE = joinBars(["A6:2 -:14", "-:16", "F#6:2 -:6 D6:2 -:6", "-:16"]);

/** Pure function. The tick where a sample of `seconds` length must start to end `bars` bars after a pattern's start. */
const endingAt = (bars, seconds) => Math.round(bars * BAR - seconds * TICKS_PER_SECOND);

export function build() {
  const space = spaces({decay: 4.5, time: "1/4d", feedback: 0.4, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const hornBus = voiceBus("Horn", COLOR.horn, space, {volume: LEVEL.horn, lowCut: 160, reverb: 0.3, echo: 0.1,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.03, release: 0.25})]});
  const brassBus = voiceBus("Brass section", COLOR.brass, space, {volume: LEVEL.brass, pan: -0.1, lowCut: 130, reverb: 0.35,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.2})]});
  const trumpetBus = voiceBus("Trumpet", COLOR.horn, space, {volume: LEVEL.trumpet, pan: 0.15, lowCut: 300, reverb: 0.45, echo: 0.4});
  const stringsBus = voiceBus("Strings", COLOR.strings, space, {volume: LEVEL.strings, pan: -0.15, lowCut: 120, reverb: 0.4,
    effects: [createEffect("chorus", {rate: 0.25, depth: 6, mix: 0.3})]});
  const counterBus = voiceBus("Counter", COLOR.counter, space, {volume: LEVEL.counter, pan: 0.2, lowCut: 180, reverb: 0.4});
  const glockBus = voiceBus("Glockenspiel", COLOR.glock, space, {volume: LEVEL.glock, pan: 0.3, lowCut: 600, highCut: 12000, reverb: 0.5, echo: 0.3});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: PAD_DARK, resonance: 1, lfoSync: "2/1", lfoDepth: 0.3});
  const padBus = voiceBus("Rising pad", COLOR.pad, space, {volume: LEVEL.pad, lowCut: 180, effects: [padFilter, createEffect("chorus", {rate: 0.2, depth: 7, mix: 0.4})], reverb: 0.4});
  const bassBus = voiceBus("Bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 30, highCut: 600,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.02, release: 0.2})]});
  const pingBus = voiceBus("Radar ping", COLOR.glock, space, {volume: LEVEL.ping, pan: -0.3, lowCut: 700, highCut: 9000, reverb: 0.5, echo: 0.7});
  const drumBus = voiceBus("Drums", COLOR.drums, space, {volume: LEVEL.drums, lowCut: 40, highCut: 12000, reverb: 0.15,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.015, release: 0.2})]});
  const fxBus = voiceBus("FX", COLOR.fx, space, {volume: 0.5, lowCut: 60, reverb: 0.3});
  const mixer = [master(LEVEL.master), hornBus, brassBus, trumpetBus, stringsBus, counterBus, glockBus, padBus, bassBus, pingBus, drumBus, fxBus, space.reverb, space.echo];

  const horn = voice("Horn", "brass", hornBus, {cutoff: 1600, filterEnv: 2.4, aA: 0.08, aS: 0.85, aR: 0.3, lfoRate: 5, lfoPitch: 6, mono: true, glide: 0.02, gain: 0.34});
  const hornLow = voice("Horn (octave down)", "brass", hornBus, {cutoff: 1100, filterEnv: 2.2, aA: 0.1, aS: 0.85, aR: 0.3, mono: true, octave: -1, gain: 0.3});
  const brassPad = voice("Brass chords", "brass", brassBus, {cutoff: 1400, filterEnv: 1.6, aA: 0.45, aD: 0.6, aS: 0.9, aR: 0.6, unison: 3, gain: 0.26});
  const stabs = voice("Brass stabs", "brass", brassBus, {cutoff: 2600, filterEnv: 2.5, aA: 0.015, aD: 0.18, aS: 0.2, aR: 0.12, fD: 0.15, fS: 0.3, gain: 0.32});
  const trumpet = voice("Trumpet", "brass", trumpetBus, {wave2: "square", unison: 1, cutoff: 2600, filterEnv: 2, fA: 0.05, aA: 0.05, aS: 0.8, aR: 0.3, lfoRate: 5.5, lfoPitch: 10, mono: true, glide: 0.03, gain: 0.3});
  const strings = voice("Strings", "strings", stringsBus, {cutoff: 2600, aA: 0.5, aR: 0.8, gain: 0.3});
  const counter = voice("Counter-line", "strings", counterBus, {cutoff: 2200, aA: 0.2, aR: 0.5, lfoPitch: 7, mono: true, glide: 0.04, gain: 0.3});
  const glock = voice("Glockenspiel", "bell", glockBus, {ratio2: 4, ratio3: 7.1, index2: 1.6, index3: 0.8, mD: 0.5, aD: 1.2, gain: 0.3});
  const ping = voice("Radar ping", "bell", pingBus, {ratio2: 2, ratio3: 3, index2: 0.6, aD: 0.7, gain: 0.35});
  const pad = voice("Rising pad", "padSaw", padBus, {gain: 0.2});
  const bass = voice("Bass", "sub", bassBus, {aD: 0.2, aS: 0.7, aR: 0.12, gain: 0.55});
  const kick = drum("Kick", "kick-punch", drumBus, {gain: 0.8});
  const snare = drum("March snare", "snare-tight", drumBus, {gain: 0.75});
  const hat = drum("Hat", "hat-closed", drumBus, {gain: 0.4});
  const rim = drum("Rim", "rim", drumBus, {gain: 0.5});
  const tomHigh = drum("Tom high", "tom-high", drumBus, {gain: 0.6});
  const tomMid = drum("Tom mid", "tom-mid", drumBus, {gain: 0.65});
  const tomLow = drum("Tom low", "tom-low", drumBus, {gain: 0.75});
  const crash = drum("Crash", "crash", fxBus, {gain: 0.6});
  const impact = drum("Impact", "impact", fxBus, {gain: 0.5});
  const riser = drum("Riser", "riser", fxBus, {gain: 0.6});
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus, {gain: 0.6});
  const channels = [horn, hornLow, brassPad, stabs, trumpet, strings, counter, glock, ping, pad, bass, kick, snare, hat, rim, tomHigh, tomMid, tomLow, crash, impact, riser, reverseCrash];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const held = (name, prog, color, channel, center, vel) => pattern(name, prog.length, color,
    [[channel, loose(slotNotes(voicings(prog, pitch(center)), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel}]))]]);
  const tune = (name, text, channel, color, vel, semis = 0) => pattern(name, 8, color, [[channel, loose(transpose(melody(text, {gate: 0.96, vel}), semis))]]);

  const parts = (label, prog) => ({
    strings: held(`Strings ${label}`, prog, COLOR.strings, strings, "E5", 0.65),
    brass: held(`Brass chords ${label}`, prog, COLOR.brass, brassPad, "D5", 0.6),
    pad: held(`Pad ${label}`, prog, COLOR.pad, pad, "A5", 0.55),
    bass: pattern(`Bass ${label}`, prog.length, COLOR.bass, [[bass, loose(slotNotes(roots(prog, pitch("D3")), BAR,
      [{tick: 0, dur: 6 * STEP, vel: 0.85}, {tick: 8 * STEP, dur: 6 * STEP, vel: 0.65, semis: 7}]))]]),
    stabs: pattern(`Stabs ${label}`, prog.length, COLOR.brass, [[stabs, loose(slotNotes(voicings(prog, pitch("A5")), BAR, hits("..x.....x.x.....", {dur: 2 * STEP})))]]),
    glock: pattern(`Glock ${label}`, prog.length, COLOR.glock, [[glock, loose(arpeggio(voicings(prog, pitch("A5")), BAR, {stepTicks: 2 * STEP, order: [0, 2, 4, 2, 1, 3, 5, 3], octaves: 2, vel: 0.5, gate: 1.4}))]]),
  });
  const A = parts("A", PROG_A), B = parts("B", PROG_B), U = parts("up", PROG_A_UP), R = parts("radar", PROG_RADAR), K = parts("build", PROG_BUILD), E = parts("edge", PROG_EDGE);

  const hornA = tune("Horn A", TUNE_A, horn, COLOR.horn, 0.75), hornALow = tune("Horn A (low)", TUNE_A, hornLow, COLOR.horn, 0.7);
  const hornB = tune("Horn B", TUNE_B, horn, COLOR.horn, 0.7), hornBLow = tune("Horn B (low)", TUNE_B, hornLow, COLOR.horn, 0.65);
  const hornUp = tune("Horn final", TUNE_A, horn, COLOR.horn, 0.85, FOURTH), hornUpLow = tune("Horn final (low)", TUNE_A, hornLow, COLOR.horn, 0.8, FOURTH);
  const counterA = tune("Counter A", COUNTER_A, counter, COLOR.counter, 0.6), counterB = tune("Counter B", COUNTER_B, counter, COLOR.counter, 0.6);
  const counterUp = tune("Counter final", COUNTER_A, counter, COLOR.counter, 0.7, FOURTH);
  const trumpetSolo = tune("Trumpet solo", TRUMPET, trumpet, COLOR.horn, 0.7);
  const trumpetUp = tune("Trumpet final", TUNE_A, trumpet, COLOR.horn, 0.6, FOURTH);
  const pings = pattern("Radar ping", 8, COLOR.glock, [[ping, loose(melody(PING, {gate: 1, vel: 0.6}))]]);
  const edgeGlock = pattern("Glock edge", 4, COLOR.glock, [[glock, loose(melody(GLOCK_EDGE, {gate: 1.2, vel: 0.5}))]]);
  const radarSub = pattern("Radar sub", 8, COLOR.bass, [[bass, loose(slotNotes(roots(PROG_RADAR, pitch("D3")), BAR, hits("x.o.x.o.x.o.x.o.", {dur: 2 * STEP}).map(hit => ({...hit, vel: hit.vel * 0.9}))))]]);

  const kit = (name, bars, partsList) => pattern(name, bars, COLOR.drums, partsList.map(([channel, steps]) => [channel, humanize(hits(steps), {seed: ++seed, vel: 0.06, timing: 2})]));
  const march = kit("March", 1, [[kick, "x.......x.....x."], [snare, "..g.x..g..g.x.g."], [hat, "x.x.x.x.x.x.x.x."]]);
  const marchFull = kit("March (full)", 1, [[kick, "x.....x.x.....x."], [snare, "..g.X..g..gxX.gg"], [hat, "xgxgxgxgxgxgxgxg"], [tomLow, "........x......."]]);
  const marchLight = kit("March (light)", 1, [[kick, "x.......x......."], [snare, "....x.......x..."], [hat, "x.x.x.x.x.x.x.x."]]);
  const fill = kit("Fill", 1, [[kick, "x.......x......."], [snare, "....x.......g.g."], [tomHigh, "........x.x....."], [tomMid, "............x.x."], [tomLow, "..............xx"]]);
  const rimTick = kit("Rim tick", 1, [[rim, "x...x...x...x..."]]);
  const rimEdge = pattern("Rim edge", 4, COLOR.drums, [[rim, scaleVel(humanize(hits("x...x...x...x...".repeat(4)), {seed: ++seed, vel: 0.05, timing: 1}), 0.6)]]);
  const crashHit = pattern("Crash hit", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("x")]]);
  const buildRoll = pattern("Build snare roll", BUILD, COLOR.drums, [[snare, snareRoll(BUILD)]]);
  const buildFx = pattern("Build riser", BUILD, COLOR.fx, [[riser, hits("x", {offset: endingAt(BUILD, RISER_SECONDS)})], [reverseCrash, hits("x", {offset: endingAt(BUILD, REVERSE_CRASH_SECONDS)})]]);

  const padCutoff = param(padBus, "cutoff", padFilter), stringsVolume = param(stringsBus, "volume");
  const auto = {
    padRise: automation("Pad rises", COLOR.auto, padCutoff, [[0, PAD_LOW], [BUILD * BAR, PAD_BRIGHT]]),
    padSettle: automation("Pad settles", COLOR.auto, padCutoff, [[0, PAD_BRIGHT], [EDGE * BAR, PAD_DARK]]),
    stringsSwell: automation("Strings swell", COLOR.auto, stringsVolume, [[0, LEVEL.strings * 0.6], [BUILD * BAR, LEVEL.strings]]),
  };

  const edge = {Pad: E.pad, Glockenspiel: edgeGlock, Drums: rimEdge};
  const sections = [
    {name: "Edge in", bars: EDGE, play: edge},
    {name: "March", bars: MARCH, play: {Horn: hornA, "Horn low": hornALow, Strings: A.strings, Bass: A.bass, "Brass stabs": A.stabs, Drums: [place(march, 7), fill], FX: [crashHit]}},
    {name: "Minor", bars: MINOR, play: {Horn: hornB, Strings: B.strings, Counter: counterB, Bass: B.bass, Glockenspiel: B.glock, Pad: B.pad, Drums: [place(marchLight, 7), fill]}},
    {name: "March again", bars: MARCH, play: {Horn: hornA, "Horn low": hornALow, Strings: A.strings, Counter: counterA, Glockenspiel: A.glock, Bass: A.bass, "Brass chords": A.brass,
      "Brass stabs": A.stabs, Pad: A.pad, Drums: [place(march, 7), fill], FX: [crashHit]}},
    {name: "Minor again", bars: MINOR, play: {Horn: hornB, "Horn low": hornBLow, Strings: B.strings, Counter: counterB, Glockenspiel: B.glock, "Brass chords": B.brass, Bass: B.bass,
      "Brass stabs": B.stabs, Pad: B.pad, Drums: [place(march, 7), fill]}},
    {name: "Radar", bars: RADAR, play: {Bass: radarSub, Pad: R.pad, Trumpet: trumpetSolo, Ping: pings, Strings: R.strings, Drums: rimTick, FX: [crashHit]}},
    {name: "Build", bars: BUILD, play: {Strings: K.strings, "Strings volume": auto.stringsSwell, "Brass chords": K.brass, Pad: K.pad, "Pad filter": auto.padRise, Bass: K.bass, Fills: buildRoll, FX: buildFx}},
    {name: "Final", bars: MARCH, play: {Horn: hornUp, "Horn low": hornUpLow, "Brass chords": U.brass, Strings: U.strings, Counter: counterUp, Glockenspiel: U.glock, Bass: U.bass,
      "Brass stabs": U.stabs, Pad: U.pad, Drums: [place(marchFull, 7), fill], FX: [crashHit]}},
    {name: "Final again", bars: MARCH, play: {Horn: hornUp, "Horn low": hornUpLow, Trumpet: trumpetUp, "Brass chords": U.brass, Strings: U.strings, Counter: counterUp, Glockenspiel: U.glock,
      Bass: U.bass, "Brass stabs": U.stabs, Pad: U.pad, Drums: [place(marchFull, 7), fill], FX: [crashHit]}},
    {name: "Edge out", bars: EDGE, play: {...edge, "Pad filter": auto.padSettle}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
