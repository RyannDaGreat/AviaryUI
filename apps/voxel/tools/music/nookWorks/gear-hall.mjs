/**
 * "Gear Hall": clockwork ruins and buried halls. E minor at 84 BPM, no drums but ticks. A music box plays a waltz-like tune in dotted
 * figures, slow brass drones hold the chords two bars each, a staccato pizzicato ostinato runs in 3+3+2 (eighths, then sixteenths), a
 * far cowbell and ride tick with long echoes, and a low sub pulses the roots in quarters. Wood and rim ticks have a different small
 * pattern in every section. The machine speeds up through the middle (eighths, sixteenths, thirty-seconds) and runs down again through
 * quarters to the thin edge. The first and last four bars are the same pad, sparse ticks and far cowbell, so the loop closes.
 *
 * Harmony (two bars per chord): A Em - Cmaj7 - Am7 - B7; B Cmaj7 - D - Gmaj7 - B7; Gears Em - Bm7 - Cmaj7 - D.
 */
import {PALETTE, createEffect, voice, drum, voiceBus, spaces, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, hits, transpose,
  humanize, pattern, param, automation, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "gear-hall", title: "Gear Hall", theme: "nookWorks", pool: "day", bpm: 84, swing: 0};

const EDGE = 4, WAKE = 8, HALL = 8, TURNING = 8, GEARS = 8, SLOWING = 8, WINDING = 4;
const CHORD_BARS = 2;
const COLOR = {box: PALETTE[7], brass: PALETTE[5], pizz: PALETTE[2], tick: PALETTE[0], far: PALETTE[1], sub: PALETTE[4], auto: PALETTE[9]};
const LEVEL = {box: 0.65, brass: 0.4, pizz: 0.5, tick: 0.4, far: 0.45, sub: 0.45, reverb: 0.75, echo: 0.5, master: 1};
const BRASS_DARK = 600, BRASS_OPEN = 2400;
const HALF_STEP = STEP / 2;

const PROG_A = [["E", "min"], ["C", "maj7"], ["A", "min7"], ["B", "dom7"]];
const PROG_B = [["C", "maj7"], ["D", "maj"], ["G", "maj7"], ["B", "dom7"]];
const PROG_C = [["E", "min"], ["B", "min7"], ["C", "maj7"], ["D", "maj"]];
const BOX_A = joinBars(["B5:6 G5:2 E5:6 G5:2", "B5:6 A5:2 G5:8", "C6:6 B5:2 G5:6 E5:2", "E5:6 G5:2 C6:8",
  "A5:6 C6:2 E6:6 C6:2", "D6:6 C6:2 A5:8", "B5:6 D#6:2 F#6:6 D#6:2", "B5:12 -:4"]);
const BOX_B = joinBars(["E6:6 G5:2 C6:6 E6:2", "D6:6 C6:2 B5:8", "A5:6 D6:2 F#6:6 D6:2", "E6:6 D6:2 A5:8",
  "G5:6 B5:2 D6:6 B5:2", "F#6:6 E6:2 D6:8", "D#6:6 F#6:2 B6:6 A6:2", "F#6:6 D#6:2 B5:8"]);
/** Pizzicato figures: which chord tone sounds on each step of a bar (indices into the voicing), and the steps that are accented (3+3+2). */
const PIZZ = {
  eighths: {stepTicks: 2 * STEP, cycle: [0, 2, 1, 2, 0, 2, 3, 1], accents: [0, 3, 6]},
  sixteenths: {stepTicks: STEP, cycle: [0, 2, 1, 2, 0, 2, 1, 3, 0, 2, 1, 2, 0, 3, 1, 2], accents: [0, 6, 12]},
  quarters: {stepTicks: 4 * STEP, cycle: [0, 2, 1, 3], accents: [0]},
};
/** Tick patterns per section, one bar: [wood, rim] step strings (`stepTicks` is a sixteenth unless given). */
const TICKS = {
  edge: {wood: "x.......g.......", rim: "................"},
  wake: {wood: "x.g.x.g.x.g.x.g.", rim: "..g...g...g...g."},
  hall: {wood: "x.xgx.xgx.xgx.xg", rim: "....g.......g..."},
  turning: {wood: "xgxgxgxgxgxgxgxg", rim: "..x...x...x...x."},
  slowing: {wood: "x.o.x.o.x.o.x.o.", rim: "........x......."},
  winding: {wood: "x...o...x...o...", rim: "................"},
};
const GEARS_WOOD = "xoxoxoxoxoxoxoxoxoxoxoxoxoxoxoxo", GEARS_RIM = "..X.......X.......X.......X.....";

export function build() {
  const space = spaces({decay: 6, time: "1/4d", feedback: 0.5, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const boxBus = voiceBus("Music box", COLOR.box, space, {volume: LEVEL.box, pan: 0.15, lowCut: 400, highCut: 11000, reverb: 0.5, echo: 0.35});
  const brassBus = voiceBus("Brass drone", COLOR.brass, space, {volume: LEVEL.brass, pan: -0.1, lowCut: 100, effects: [createEffect("chorus", {rate: 0.15, depth: 6, mix: 0.3})], reverb: 0.5});
  const pizzBus = voiceBus("Pizzicato", COLOR.pizz, space, {volume: LEVEL.pizz, pan: -0.2, lowCut: 200, highCut: 6000, effects: [createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.01, release: 0.15})], reverb: 0.3, echo: 0.15});
  const tickBus = voiceBus("Ticks", COLOR.tick, space, {volume: LEVEL.tick, pan: 0.1, lowCut: 250, highCut: 9000, effects: [createEffect("compressor", {threshold: -22, ratio: 2.5, attack: 0.01, release: 0.15})], reverb: 0.25, echo: 0.1});
  const farBus = voiceBus("Far metal", COLOR.far, space, {volume: LEVEL.far, pan: 0.3, lowCut: 500, highCut: 6000, reverb: 0.7, echo: 0.8});
  const subBus = voiceBus("Sub", COLOR.sub, space, {volume: LEVEL.sub, lowCut: 28, highCut: 320, effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.03, release: 0.2})]});
  const mixer = [master(LEVEL.master), boxBus, brassBus, pizzBus, tickBus, farBus, subBus, space.reverb, space.echo];

  const box = voice("Music box", "tine", boxBus, {ratio2: 5, index2: 1.4, aD: 1.1, mD: 0.3, aR: 0.6, gain: 0.4});
  const brass = voice("Brass drone", "brass", brassBus, {cutoff: BRASS_DARK, filterEnv: 1, fA: 1.5, fD: 2, aA: 2, aD: 1, aR: 2.2, lfoPitch: 3, gain: 0.28});
  const pizz = voice("Pizzicato", "pluck", pizzBus, {cutoff: 1100, gain: 0.4});
  const wood = drum("Wood tick", "perc-wood", tickBus, {gain: 0.7});
  const rim = drum("Rim tick", "rim", tickBus, {gain: 0.4});
  const cowbell = drum("Cowbell", "cowbell", farBus, {gain: 0.4, cutoff: 5000});
  const ride = drum("Ride", "ride", farBus, {gain: 0.3});
  const sub = voice("Sub", "sub", subBus, {aD: 0.2, aR: 0.2});
  const channels = [box, brass, pizz, wood, rim, cowbell, ride, sub];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  /** The pizzicato: one chord tone per step through each two-bar chord, accents on the 3+3+2 steps. */
  const ostinato = (sets, {stepTicks, cycle, accents}, accent) => sets.flatMap((tones, index) => Array.from({length: slot / stepTicks}, (_, k) => {
    const place = k % (BAR / stepTicks);
    return {tick: index * slot + k * stepTicks, pitch: tones[cycle[place % cycle.length] % tones.length], dur: stepTicks, vel: accent * (accents.includes(place) ? 1 : 0.6)};
  }));
  const pulse = [0, 4, 8, 12, 16, 20, 24, 28].map((step, index) => ({tick: step * STEP, dur: 3 * STEP, vel: index % 2 ? 0.45 : 0.75}));
  /** The music box running: sixteenths up and down through the chord tones and their octave. */
  const run = sets => sets.flatMap((tones, index) => Array.from({length: slot / STEP}, (_, k) => {
    const spread = [...tones, ...tones.map(tone => tone + 12)];
    return {tick: index * slot + k * STEP, pitch: spread[[0, 1, 2, 3, 4, 5, 4, 3][k % 8] % spread.length], dur: STEP, vel: k % 8 === 0 ? 0.55 : 0.38};
  }));
  const chords = (name, prog) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const sets = voicings(prog, pitch("E5"));
    return {
      brass: part("Brass", COLOR.brass, brass, loose(slotNotes(voicings(prog, pitch("E4")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.65}]))),
      sub: part("Sub", COLOR.sub, sub, slotNotes(roots(prog, pitch("E2")), slot, pulse)),
      eighths: part("Pizz (8ths)", COLOR.pizz, pizz, loose(ostinato(sets, PIZZ.eighths, 0.7))),
      sixteenths: part("Pizz (16ths)", COLOR.pizz, pizz, loose(ostinato(sets, PIZZ.sixteenths, 0.7))),
      quarters: part("Pizz (4ths)", COLOR.pizz, pizz, loose(ostinato(sets, PIZZ.quarters, 0.5))),
      boxRun: part("Box run", COLOR.box, box, loose(run(sets))),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B), C = chords("C", PROG_C), edge = chords("edge", PROG_A.slice(0, 2)), winding = chords("winding", PROG_A.slice(0, 2));
  const tune = (name, text, vel, shiftBy = 0) => pattern(name, 8, COLOR.box, [[box, humanize(transpose(melody(text, {gate: 0.95, vel}), shiftBy), {seed: ++seed, vel: 0.07, timing: DRIFT})]]);
  const boxA = tune("Box A", BOX_A, 0.65), boxB = tune("Box B", BOX_B, 0.65), boxAHigh = tune("Box A (high)", BOX_A, 0.6, 12), boxBSoft = tune("Box B (soft)", BOX_B, 0.5);
  const ticks = (name, {wood: woodText, rim: rimText}, stepTicks = STEP, bars = 1) => pattern(name, bars, COLOR.tick, [
    [wood, humanize(hits(woodText, {stepTicks, dur: stepTicks}), {seed: ++seed, vel: 0.08, timing: 1})],
    [rim, humanize(hits(rimText, {stepTicks, dur: stepTicks}), {seed: ++seed, vel: 0.08, timing: 1})]]);
  const tick = Object.fromEntries(Object.entries(TICKS).map(([name, texts]) => [name, ticks(`Ticks ${name}`, texts)]));
  tick.gears = ticks("Ticks gears", {wood: GEARS_WOOD, rim: GEARS_RIM}, HALF_STEP);
  const far = (name, bars, cowText, rideText) => pattern(name, bars, COLOR.far, [
    [cowbell, humanize(hits(cowText), {seed: ++seed, vel: 0.08, timing: 2})], [ride, humanize(hits(rideText), {seed: ++seed, vel: 0.08, timing: 2})]]);
  /** A step string of `length` steps with `mark` at the given steps. */
  const at = (length, steps, mark = "g") => Array.from({length}, (_, index) => steps.includes(index) ? mark : ".").join("");
  const farSparse = far("Far sparse", 2, at(32, [18]), at(32, [27]));
  const farTick = far("Far tick", 2, at(32, [4, 12, 23]), at(32, [16, 29]));

  const brassCutoff = param(brass, "cutoff");
  const tickVolume = param(tickBus, "volume");
  const auto = {
    open: automation("Brass opens", COLOR.auto, brassCutoff, [[0, BRASS_DARK], [GEARS * BAR, BRASS_OPEN]]),
    close: automation("Brass closes", COLOR.auto, brassCutoff, [[0, BRASS_OPEN], [SLOWING * BAR, BRASS_DARK]]),
    dark: automation("Brass dark", COLOR.auto, brassCutoff, [[0, BRASS_DARK], [WAKE * BAR, BRASS_DARK]]),
    tickUp: automation("Ticks rise", COLOR.auto, tickVolume, [[0, 0.35], [GEARS * BAR, 0.65]]),
    tickDown: automation("Ticks fall", COLOR.auto, tickVolume, [[0, 0.5], [SLOWING * BAR, 0.3]]),
    tickBase: automation("Ticks base", COLOR.auto, tickVolume, [[0, LEVEL.tick], [WAKE * BAR, LEVEL.tick]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {"Brass drone": edge.brass, Ticks: tick.edge, "Far metal": farSparse}},
    {name: "Wake", bars: WAKE, play: {"Brass drone": A.brass, "Brass cutoff": auto.dark, Sub: A.sub, Pizzicato: A.eighths, Ticks: tick.wake, "Ticks volume": auto.tickBase, "Music box": boxA, "Far metal": farTick}},
    {name: "Hall", bars: HALL, play: {"Brass drone": B.brass, Sub: B.sub, Pizzicato: B.eighths, Ticks: tick.hall, "Music box": boxB, "Far metal": farTick}},
    {name: "Turning", bars: TURNING, play: {"Brass drone": A.brass, Sub: A.sub, Pizzicato: A.sixteenths, Ticks: tick.turning, "Music box": boxAHigh, "Far metal": farTick}},
    {name: "Gears", bars: GEARS, play: {"Brass drone": C.brass, "Brass cutoff": auto.open, Sub: C.sub, Pizzicato: C.sixteenths, Ticks: tick.gears, "Ticks volume": auto.tickUp, "Music box": C.boxRun, "Far metal": farTick}},
    {name: "Slowing", bars: SLOWING, play: {"Brass drone": B.brass, "Brass cutoff": auto.close, Sub: B.sub, Pizzicato: B.eighths, Ticks: tick.slowing, "Ticks volume": auto.tickDown, "Music box": boxBSoft, "Far metal": farTick}},
    {name: "Winding", bars: WINDING, play: {"Brass drone": winding.brass, "Brass cutoff": auto.dark, "Ticks volume": auto.tickBase, Sub: winding.sub, Pizzicato: winding.quarters, Ticks: tick.winding, "Far metal": farSparse}},
    {name: "Edge out", bars: EDGE, play: {"Brass drone": edge.brass, "Ticks volume": auto.tickBase, Ticks: tick.edge, "Far metal": farSparse}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
