/**
 * "Moss and Owls": forest, night. A dorian at 54 BPM, no beat. A dark pad and a low wind bed open the song; a sub breathes under them, a music box
 * and a bell drop slow notes into a long echo, a near owl and a far owl call to each other, and a heartbeat tom enters in the middle.
 * The middle section climbs an octave and then strips back to pad and wind. The last eight bars are the intro again, so the loop wraps
 * without a seam: the pad filter closes to where the intro opens from, and the last chord (Em7) leads to the first (Am9).
 *
 * Harmony (one chord per two bars):
 *   intro / outro  Am9 - Dadd9 - Am9 - Em7
 *   A              Am9 - Fmaj7 - Dadd9 - Em7
 *   B              Am9 - Cmaj7 - Dadd9 - Em7
 *   C              Fmaj7 - Cmaj7 - Dadd9 - Em7 (bars 5 to 8 strip back)
 * The bell motif is E - C - D - A (bar 1 of B); A and C quote its first two notes, C turns it upward.
 * Original tune, original arrangement (Penguin Beats, WebSurge Factory presets).
 */
import {
  SongBuilder, pitch, hits, melody, slotNotes, humanize, transpose, shift, joinBars,
  voicings, roots, holds, param, automation, window_, rest, place,
} from "../lib.mjs";

export const META = {id: "moss-and-owls", title: "Moss and Owls", theme: "forest", pool: "night"};
export const BPM = 54;
const SECTION = 8, OUTRO = 8;
const DRIFT = 4;
/** Every chord lasts two bars: the pad changes slowly. */
const CHORD_BARS = 2;

const PROG_INTRO = [["A", "min9"], ["D", "add9"], ["A", "min9"], ["E", "min7"]];
const PROG_A = [["A", "min9"], ["F", "maj7"], ["D", "add9"], ["E", "min7"]];
const PROG_B = [["A", "min9"], ["C", "maj7"], ["D", "add9"], ["E", "min7"]];
const PROG_C = [["F", "maj7"], ["C", "maj7"], ["D", "add9"], ["E", "min7"]];

/** Music box and bell lines, one text per bar in sixteenths (a step is 0.28 s). */
const BOX_A = joinBars(["-:16", "E6:6 -:2 C6:8", "-:16", "A5:6 C6:2 E6:8", "-:16", "D6:6 -:2 A5:8", "-:16", "B5:6 -:2 E6:8"]);
const BELL_B = joinBars(["E6:4 C6:4 D6:4 A5:4", "-:8 B5:4 A5:4", "G5:4 C6:4 E6:8", "D6:6 C6:2 -:8",
  "F#6:4 A6:4 E6:8", "D6:8 -:8", "B5:4 E6:4 G6:4 E6:4", "A5:12 -:4"]);
const BELL_C = joinBars(["A5:4 C6:4 F6:4 E6:4", "C6:6 A5:2 -:8", "E6:4 G6:4 C7:8", "B6:6 G6:2 E6:8",
  "F#6:2 -:14", "-:16", "-:16", "E6:2 -:14"]);
/** Sparse dew drops (a very bright pluck) that add air above 6 kHz; one text for B, the same for the first half of C. */
const DEW = joinBars(["-:5 E6:1 -:10", "-:16", "-:9 A6:1 -:6", "-:16", "-:3 C6:1 -:12", "-:12 D6:1 -:3", "-:16", "-:7 B6:1 -:8"]);
const BOX_B = joinBars(["-:16", "-:16", "-:16", "E6:4 -:12", "-:16", "-:16", "-:16", "-:16"]);
/** One bar each: the near owl (low) hoots a short note and a long one; the far owl answers higher and earlier in the bar. */
const OWL_NEAR = joinBars(["-:8 E4:2 -:2 C4:4"]);
const OWL_FAR = joinBars(["-:4 G4:2 -:2 E4:6 -:2"]);

/** Mixer volumes: the gain staging of the song in one place. */
const LEVEL = {pad: 0.3, warm: 0.4, high: 0.3, wind: 0.12, sub: 0.38, dew: 0.5, box: 0.7, bell: 0.7, owl: 0.8, far: 0.6, heart: 0.4, reverb: 0.75, delay: 0.5};
const PAD_CLOSED = 1200, PAD_OPEN = 20000;
/** The sub bus volume rises and falls once every two bars: the "breath". */
const BREATH_LOW = 0.45, BREATH_HIGH = 1;
const PRESET = {dew: "Plucks/Mr. Sparkle", pad: "Pads/Flux Capacitor", warm: "Pads/MKS-70 Warm Pad", high: "Pads/Growth", sub: "Basses/Sub 4", box: "Plucks/Magic Music Box", bell: "Plucks/Fantasy Bell", owl: "Winds/Low"};

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, reverb: {decay: 7, damping: 4500, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.5, tone: 2800, volume: LEVEL.delay, toReverb: 0.4}});
  const heartBus = s.bus("Heartbeat", {volume: LEVEL.heart, lowCut: 35, highCut: 1500, reverb: 0.3});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 90, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.12, depth: 8, mix: 0.4}, pump: heartBus, reverb: 0.4});
  const warmBus = s.bus("Warm pad", {volume: LEVEL.warm, pan: -0.2, lowCut: 120, chorus: {rate: 0.15, depth: 9, mix: 0.35}, pump: heartBus, reverb: 0.4});
  const highBus = s.bus("High pad", {volume: LEVEL.high, pan: 0.2, lowCut: 300, chorus: {rate: 0.18, depth: 9, mix: 0.4}, reverb: 0.55, delay: 0.1});
  const windBus = s.bus("Wind", {volume: LEVEL.wind, lowCut: 250, highCut: 6000, filter: {filterType: "bandpass", cutoff: 1200, resonance: 1.5, lfoSync: "2/1", lfoDepth: 1}, reverb: 0.4});
  const subBus = s.bus("Sub", {volume: LEVEL.sub, lowCut: 28, highCut: 300, comp: {threshold: -20}});
  const boxBus = s.bus("Music box", {volume: LEVEL.box, pan: -0.15, lowCut: 400, delay: 0.55, reverb: 0.5});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: 0.2, lowCut: 400, delay: 0.6, reverb: 0.55});
  const dewBus = s.bus("Dew", {volume: LEVEL.dew, pan: 0.3, lowCut: 500, delay: 0.5, reverb: 0.6});
  const owlBus = s.bus("Near owl", {volume: LEVEL.owl, pan: -0.1, lowCut: 100, highCut: 3500, comp: {threshold: -22}, delay: 0.15, reverb: 0.5});
  const farBus = s.bus("Far owl", {volume: LEVEL.far, pan: 0.4, lowCut: 150, highCut: 2500, delay: 0.35, reverb: 0.85});

  const pad = s.surge("Pad", PRESET.pad, padBus);
  const warm = s.surge("Warm", PRESET.warm, warmBus);
  const high = s.surge("High", PRESET.high, highBus);
  const wind = s.synth("Wind", {wave1: "triangle", wave2: "sine", oscMix: 0.3, noise: 0.7, filterType: "bandpass", cutoff: 800, resonance: 3, filterEnv: 3, keyTrack: 0.3,
    fA: 2.5, fD: 1, fS: 0.5, fR: 1.5, aA: 1.5, aD: 1, aS: 0.9, aR: 1.5, lfoRate: 0.15, lfoCutoff: 0.8, gain: 0.35}, windBus);
  const sub = s.surge("Sub", PRESET.sub, subBus);
  const dew = s.surge("Dew", PRESET.dew, dewBus);
  const box = s.surge("Box", PRESET.box, boxBus);
  const bell = s.surge("Bell", PRESET.bell, bellBus);
  const owl = s.surge("Near owl", PRESET.owl, owlBus, {gain: 1});
  const far = s.surge("Far owl", PRESET.owl, farBus, {gain: 1});
  const heart = s.drum("Heartbeat tom", "tom-low", heartBus, {gain: 0.6});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  /** Pure function (apart from ids). A pattern of `bars` bars playing `notes` only from bar `from` to bar `to`. */
  const play = (name, bars, instrument, notes, from = 0, to = bars) => s.pattern(name, bars, [[instrument, window_(notes, from * s.bar, to * s.bar)]]);
  const slow = CHORD_BARS * s.bar;
  const chords = prog => {
    const at = center => voicings(prog, center);
    return {
      pad: loose(holds(at(pitch("D5")), slow, 0.7, s.bar)), warm: loose(holds(at(pitch("A4")), slow, 0.6, s.bar)), high: loose(holds(at(pitch("A5")), slow, 0.5, s.bar)),
      sub: slotNotes(roots(prog, pitch("E2")), slow, [{tick: 0, dur: slow, vel: 0.7}]),
    };
  };
  const I = chords(PROG_INTRO), A = chords(PROG_A), B = chords(PROG_B), C = chords(PROG_C);
  const line = (text, vel, offset = 0) => loose(transpose(melody(text, {gate: 0.98, vel}), offset));
  const windNotes = bars => ["A3", "E4"].map(name => ({tick: 0, dur: bars * s.bar, vel: 0.6, pitch: pitch(name)}));
  /** Two heartbeats a bar: a firm "lub" and a softer "dub". */
  const heartbeat = s.pattern("Heartbeat", 2, [[heart, humanize(hits("x..o............ x..o............"), {seed: 77, vel: 0.05})]]);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const subVolume = param(subBus, "volume");
  /** Pure function (apart from the id). The sub breathing for `bars` bars: low and high once every two bars, ending where it began. */
  const breath = (name, bars) => automation(name, "#4fb39a", subVolume, Array.from({length: bars + 1}, (_, k) => [k * s.bar, k % 2 ? LEVEL.sub * BREATH_LOW : LEVEL.sub * BREATH_HIGH]));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [SECTION * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };

  /** Pure function (apart from ids). A pattern of `bars` bars with one owl call (a one-bar text) at each bar index in `at`. */
  const calls = (name, bars, instrument, text, vel, at) => s.pattern(name, bars, [[instrument, at.flatMap(index => shift(line(text, vel), index * s.bar))]]);
  const sections = [
    {name: "Intro", bars: SECTION, play: {Pad: play("Pad", SECTION, pad, I.pad), "Pad filter": auto.open, Wind: play("Wind", SECTION, wind, windNotes(SECTION)),
      Warm: play("Warm", SECTION, warm, I.warm, 4), "Near owl": calls("Near owl", SECTION, owl, OWL_NEAR, 0.65, [6])}},
    {name: "A", bars: SECTION, play: {Pad: play("Pad", SECTION, pad, A.pad), Warm: play("Warm", SECTION, warm, A.warm), Wind: play("Wind", SECTION, wind, windNotes(SECTION)),
      Sub: play("Sub", SECTION, sub, A.sub), "Sub breath": breath("Sub breathes", SECTION), "Music box": play("Box A", SECTION, box, line(BOX_A, 0.55)),
      "Far owl": calls("Far owl", SECTION, far, OWL_FAR, 0.55, [3, 7])}},
    {name: "B", bars: SECTION, play: {Pad: play("Pad", SECTION, pad, B.pad), Warm: play("Warm", SECTION, warm, B.warm), Wind: play("Wind", SECTION, wind, windNotes(SECTION)),
      Sub: play("Sub", SECTION, sub, B.sub), "Sub breath": breath("Sub breathes", SECTION), Bell: play("Bell B", SECTION, bell, line(BELL_B, 0.6)),
      "Music box": play("Box B", SECTION, box, line(BOX_B, 0.5)), Dew: play("Dew", SECTION, dew, line(DEW, 0.6)), Heartbeat: heartbeat, "Near owl": calls("Near owl", SECTION, owl, OWL_NEAR, 0.65, [3, 7]),
      "Far owl": calls("Far owl", SECTION, far, OWL_FAR, 0.55, [4])}},
    {name: "C", bars: SECTION, play: {Pad: play("Pad", SECTION, pad, C.pad), Warm: play("Warm", SECTION, warm, C.warm, 0, 4), "High pad": play("High", SECTION, high, C.high, 0, 4),
      Wind: play("Wind", SECTION, wind, windNotes(SECTION)), Sub: play("Sub", SECTION, sub, C.sub, 0, 4), "Sub breath": breath("Sub breathes", SECTION),
      Bell: play("Bell C", SECTION, bell, line(BELL_C, 0.6)), Dew: play("Dew", SECTION, dew, line(DEW, 0.55)), Heartbeat: [place(heartbeat, 4), rest(4)]}},
    {name: "Outro", bars: OUTRO, play: {Pad: play("Pad", OUTRO, pad, I.pad), "Pad filter": auto.close, Wind: play("Wind", OUTRO, wind, windNotes(OUTRO)),
      Warm: play("Warm", OUTRO, warm, I.warm, 0, 4), "Near owl": calls("Near owl", OUTRO, owl, OWL_NEAR, 0.65, [5])}},
  ];
  return s.finish(sections);
}
