/**
 * "Empty Lane": the village the plague took. F# minor at 58 BPM, almost no movement, no beat. A detuned music box plays a slow
 * lullaby (eight bars); played again, one note is a semitone wrong. A cold wind bed blows under it, a very soft felt piano (an electric
 * piano with the top taken off) plinks the chords, a low drone holds F#, and a far knock on wood is heard now and then with a long echo.
 * In the middle the music box stops and a thin high string holds a G, a minor second above the F# of the chord (and above the G# of
 * the E chord), for unease. The first and last four bars are the same wind, felt piano and one far knock, so the loop closes.
 *
 * Harmony (two bars per chord): F#m - D - A - E. Dynamics stay small on purpose.
 * Lullaby (music box, F#5 to F#6): bar 1 C# A F# A, bar 2 C# B A, bar 3 D A F# A, bar 4 F# E D, bar 5 E C# A C#, bar 6 E C# A,
 * bar 7 B G# E G#, bar 8 B C#. The wrong pass plays D# for the D of bar 4.
 */
import {PALETTE, createEffect, voice, drum, voiceBus, spaces, master, project, voicings, pitch, melody, joinBars, slotNotes,
  humanize, pattern, param, automation, BAR, STEP, PAD_OVERLAP, DRIFT, DRUM_PITCH} from "../underground_lib.js";

export const META = {id: "empty-lane", title: "Empty Lane", theme: "fallen", pool: "day", bpm: 58, swing: 0};

const EDGE = 4, LULLABY = 8, WRONG = 8, COLD = 8, LAST = 4;
const CHORD_BARS = 2;
const COLOR = {box: PALETTE[7], wind: PALETTE[3], felt: PALETTE[2], drone: PALETTE[5], knock: PALETTE[0], string: PALETTE[8], auto: PALETTE[9]};
const LEVEL = {box: 0.6, wind: 0.4, felt: 0.45, drone: 0.4, knock: 0.55, string: 0.3, reverb: 0.85, echo: 0.5, master: 1};
const WIND_QUIET = 0.2;

const PROG = [["F#", "min"], ["D", "maj"], ["A", "maj"], ["E", "maj"]];
const LULLABY_BARS = ["C#6:4 A5:4 F#5:4 A5:4", "C#6:8 B5:4 A5:4", "D6:4 A5:4 F#5:4 A5:4", "F#6:8 E6:4 D6:4",
  "E6:4 C#6:4 A5:4 C#6:4", "E6:8 C#6:4 A5:4", "B5:4 G#5:4 E5:4 G#5:4", "B5:8 C#6:8"];
const WRONG_NOTE_BAR = 3;
const TUNE = joinBars(LULLABY_BARS);
const TUNE_WRONG = joinBars(LULLABY_BARS.map((bar, index) => index === WRONG_NOTE_BAR ? bar.replace("D6", "D#6") : bar));
const TUNE_HALF = joinBars(LULLABY_BARS.slice(0, LAST));
/** Knocks per pattern: [bar, step, velocity]. */
const KNOCKS = {
  edge: [[1, 10, 0.4]],
  pair: [[1, 6, 0.45], [1, 9, 0.3], [5, 12, 0.4]],
  slow: [[3, 3, 0.4], [6, 8, 0.45], [6, 11, 0.3], [6, 14, 0.2]],
};


export function build() {
  const space = spaces({decay: 8, time: "1/4d", feedback: 0.5, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const boxBus = voiceBus("Music box", COLOR.box, space, {volume: LEVEL.box, pan: 0.1, lowCut: 400, highCut: 9000, effects: [createEffect("chorus", {rate: 0.11, depth: 14, mix: 0.5})], reverb: 0.6, echo: 0.35});
  const windFilter = createEffect("filter", {filterType: "bandpass", cutoff: 900, resonance: 1.5, lfoSync: "2/1", lfoDepth: 0.6});
  const windBus = voiceBus("Cold wind", COLOR.wind, space, {volume: LEVEL.wind, pan: -0.1, lowCut: 200, highCut: 5000, effects: [windFilter], reverb: 0.5});
  const feltBus = voiceBus("Felt piano", COLOR.felt, space, {volume: LEVEL.felt, pan: -0.15, lowCut: 100, highCut: 2800, reverb: 0.55, echo: 0.1});
  const droneBus = voiceBus("Drone", COLOR.drone, space, {volume: LEVEL.drone, lowCut: 30, highCut: 500, reverb: 0.25});
  const knockBus = voiceBus("Knock", COLOR.knock, space, {volume: LEVEL.knock, pan: 0.3, lowCut: 120, highCut: 3500, reverb: 0.85, echo: 0.9});
  const stringBus = voiceBus("High string", COLOR.string, space, {volume: LEVEL.string, pan: 0.2, lowCut: 700, reverb: 0.7});
  const mixer = [master(LEVEL.master), boxBus, windBus, feltBus, droneBus, knockBus, stringBus, space.reverb, space.echo];

  const box = voice("Music box", "tine", boxBus, {ratio2: 5, index2: 1.2, aD: 1.4, mD: 0.3, aR: 0.6, lfoPitch: 18, gain: 0.38});
  const wind = voice("Cold wind", "wind", windBus, {cutoff: 900, noise: 0.85, aA: 3.5, aS: 0.9, aR: 3.5, fA: 3, fR: 3, filterEnv: 1.2, gain: 0.35});
  const felt = voice("Felt piano", "epiano", feltBus, {cutoff: 2600, aD: 1.8, gain: 0.35});
  const drone = voice("Drone", "drone", droneBus, {cutoff: 200, aA: 4.5, aR: 5, gain: 0.3});
  const knock = drum("Knock", "perc-wood", knockBus, {gain: 0.7, tune: -7});
  const string = voice("High string", "strings", stringBus, {cutoff: 4500, unison: 3, spread: 12, aA: 4.5, aR: 4.5, lfoPitch: 10, gain: 0.16});
  const channels = [box, wind, felt, drone, knock, string];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  const held = (name, bars, color, channel, tone, vel) => pattern(name, bars, color, [[channel, [{tick: 0, pitch: pitch(tone), dur: bars * BAR + PAD_OVERLAP, vel}]]]);
  const tune = (name, text, bars) => pattern(name, bars, COLOR.box, [[box, humanize(melody(text, {gate: 1.1, vel: 0.55}), {seed: ++seed, vel: 0.08, timing: 4})]]);
  const feltPart = (name, prog, vel) => pattern(name, prog.length * CHORD_BARS, COLOR.felt, [[felt,
    loose(slotNotes(voicings(prog, pitch("F#4")), slot, [{tick: 0, dur: 8 * STEP, vel}, {tick: BAR, dur: 6 * STEP, vel: vel * 0.6}]))]]);
  const knocks = (name, list) => pattern(name, 8, COLOR.knock, [[knock, list.map(([bar, step, vel]) => ({tick: bar * BAR + step * STEP, pitch: DRUM_PITCH, dur: STEP, vel}))]]);

  const boxRight = tune("Lullaby", TUNE, 8), boxWrong = tune("Lullaby (wrong)", TUNE_WRONG, 8), boxHalf = tune("Lullaby (half)", TUNE_HALF, LAST);
  const feltFull = feltPart("Felt", PROG, 0.5), feltSoft = feltPart("Felt (soft)", PROG, 0.35), feltEdge = feltPart("Felt (edge)", PROG.slice(0, 2), 0.35);
  const windFor = (name, bars, vel) => pattern(name, bars, COLOR.wind, [[wind, [{tick: 0, pitch: pitch("C#4"), dur: bars * BAR + PAD_OVERLAP, vel}]]]);
  const wind4 = windFor("Wind (4)", EDGE, 0.5), wind8 = windFor("Wind (8)", 8, 0.55), wind8Loud = windFor("Wind (cold)", 8, 0.85);
  const drone8 = held("Drone (8)", 8, COLOR.drone, drone, "F#3", 0.7), drone4 = held("Drone (4)", LAST, COLOR.drone, drone, "F#3", 0.6);
  const highString = held("High string", 8, COLOR.string, string, "G6", 0.6);
  const knockEdge = knocks("Knock (edge)", KNOCKS.edge), knockPair = knocks("Knock (pair)", KNOCKS.pair), knockSlow = knocks("Knock (slow)", KNOCKS.slow);

  const auto = {
    windUp: automation("Wind rises", COLOR.auto, param(windBus, "volume"), [[0, WIND_QUIET], [COLD * BAR, LEVEL.wind * 1.4]]),
    windBack: automation("Wind falls", COLOR.auto, param(windBus, "volume"), [[0, LEVEL.wind * 1.4], [LAST * BAR, WIND_QUIET]]),
    windQuiet: automation("Wind quiet", COLOR.auto, param(windBus, "volume"), [[0, WIND_QUIET], [LULLABY * BAR, LEVEL.wind]]),
    windHold: automation("Wind holds", COLOR.auto, param(windBus, "volume"), [[0, LEVEL.wind], [WRONG * BAR, LEVEL.wind]]),
    windEdge: automation("Wind edge", COLOR.auto, param(windBus, "volume"), [[0, WIND_QUIET], [EDGE * BAR, WIND_QUIET]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {"Cold wind": wind4, "Wind volume": auto.windEdge, "Felt piano": feltEdge, Knock: knockEdge}},
    {name: "Lullaby", bars: LULLABY, play: {"Music box": boxRight, "Cold wind": wind8, "Wind volume": auto.windQuiet, "Felt piano": feltFull}},
    {name: "Wrong", bars: WRONG, play: {"Music box": boxWrong, "Cold wind": wind8, "Wind volume": auto.windHold, "Felt piano": feltFull, Drone: drone8, Knock: knockPair}},
    {name: "Cold", bars: COLD, play: {"Cold wind": wind8Loud, "Wind volume": auto.windUp, "Felt piano": feltSoft, Drone: drone8, "High string": highString, Knock: knockSlow}},
    {name: "Last", bars: LAST, play: {"Music box": boxHalf, "Cold wind": wind4, "Wind volume": auto.windBack, "Felt piano": feltEdge, Drone: drone4}},
    {name: "Edge out", bars: EDGE, play: {"Cold wind": wind4, "Wind volume": auto.windEdge, "Felt piano": feltEdge, Knock: knockEdge}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
