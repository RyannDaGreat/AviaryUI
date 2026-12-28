/**
 * "Fog Lanterns": swamp, night. C phrygian (C Db Eb F G Ab Bb) at 46 BPM, no beat. Two long drones, a slow pad and a very quiet ghost voice
 * (a fish-like FX and a drifting space tone) open the song; a distant bell plays a short lantern motif into a very long echo, a slow heartbeat
 * (deep kick and a breathing sub) enters with the A part, and a second bell and a few bright drops join in B. A four-bar breakdown leaves the
 * drones and single bells. The last six bars are the intro again, so the loop wraps without a seam: the pad filter and volume return to where
 * the intro starts, and the last chord (Cm) is the first.
 *
 * Harmony (one chord per two bars):
 *   intro / outro  Cm - Db - Cm
 *   A              Cm - Db - Abmaj7 - Cm
 *   B              Fm - Db - Bbm - Db
 *   breakdown      Abmaj7 - Cm
 * The lantern motif is G - Ab - G - F (bars 3-4 of A); B turns it upward from F.
 * Original tune, original arrangement (Penguin Beats, WebSurge Factory presets).
 */
import {
  SongBuilder, STEP, pitch, hits, melody, slotNotes, humanize, transpose, joinBars,
  voicings, roots, holds, param, automation, window_, rest, place,
} from "../lib.mjs";

export const META = {id: "fog-lanterns", title: "Fog Lanterns", theme: "swamp", pool: "night"};
export const BPM = 46;
const INTRO = 6, A_PART = 8, B_PART = 8, BREAK = 4, OUTRO = 6;
const DRIFT = 5;
/** Every chord lasts two bars: the pad changes very slowly. */
const CHORD_BARS = 2;

const PROG_INTRO = [["C", "min"], ["Db", "maj"], ["C", "min"]];
const PROG_A = [["C", "min"], ["Db", "maj"], ["Ab", "maj7"], ["C", "min"]];
const PROG_B = [["F", "min"], ["Db", "maj"], ["Bb", "min"], ["Db", "maj"]];
const PROG_BREAK = [["Ab", "maj7"], ["C", "min"]];

/** Bell lines, one text per bar in sixteenths (a step is 0.33 s). */
const BELL_INTRO = joinBars(["-:16", "-:16", "-:8 G5:8", "-:16", "-:16", "-:16"]);
const BELL_A = joinBars(["-:16", "G5:8 -:8", "-:8 Ab5:4 G5:4", "F5:12 -:4", "-:16", "C6:6 Bb5:2 G5:8", "-:16", "Eb5:8 -:8"]);
const BELL_B = joinBars(["F5:4 Ab5:4 C6:8", "Bb5:6 Ab5:2 F5:8", "Db6:8 C6:4 Ab5:4", "F5:12 -:4", "Bb5:4 Db6:4 F6:8", "Eb6:6 Db6:2 Bb5:8", "Ab5:4 C6:4 F6:4 Eb6:4", "Db6:8 -:8"]);
const BELL_BREAK = joinBars(["-:16", "G5:4 -:12", "-:16", "C5:16"]);
/** The flicker voice: single soft notes an octave below the bell, answering it. */
const FLICKER_B = joinBars(["-:16", "-:16", "-:8 F5:4 -:4", "-:16", "-:16", "-:8 Bb4:4 -:4", "-:16", "-:16"]);
/** Bright drops (a very bright pluck) that add air above 6 kHz. */
const DEW = joinBars(["-:5 Eb6:1 -:10", "-:16", "-:9 G6:1 -:6", "-:16", "-:3 C6:1 -:12", "-:12 F6:1 -:3", "-:16", "-:7 Ab6:1 -:8"]);

/** Mixer volumes: the gain staging of the song in one place. */
const LEVEL = {drone: 0.3, pad: 0.3, sub: 0.22, fish: 0.06, space: 0.06, wind: 0.1, bell: 0.7, flicker: 0.55, dew: 0.5, heart: 0.4, reverb: 0.8, delay: 0.5};
/** The heartbeat keeps only what lies under the pitched music: its 150 Hz start would add foreign pitch classes. */
const HEART_HIGH_CUT = 110;
const PAD_CLOSED = 900, PAD_OPEN = 20000;
/** The pad starts the intro at this fraction of its volume and ends the outro there: the loop's quiet point. */
const PAD_QUIET = 0.5;
const PRESET = {drone: "Pads/Semihaunt", pad: "Pads/Still", sub: "Basses/Sub 4", fish: "FX/Spooky Fish", space: "FX/Space Adventure 2", bell: "Plucks/Bell 1",
  flicker: "Plucks/Fog", dew: "Plucks/Mr. Sparkle"};

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, reverb: {decay: 8, damping: 4000, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.55, tone: 2500, volume: LEVEL.delay, toReverb: 0.45}});
  const heartBus = s.bus("Heartbeat", {volume: LEVEL.heart, lowCut: 30, highCut: HEART_HIGH_CUT, reverb: 0.2});
  const droneBus = s.bus("Drone", {volume: LEVEL.drone, lowCut: 60, chorus: {rate: 0.08, depth: 10, mix: 0.4}, pump: heartBus, reverb: 0.45});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, pan: -0.15, lowCut: 120, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.12, depth: 9, mix: 0.4}, pump: heartBus, reverb: 0.5});
  const subBus = s.bus("Sub", {volume: LEVEL.sub, lowCut: 28, highCut: 300, comp: {threshold: -20}});
  const fishBus = s.bus("Ghost fish", {volume: LEVEL.fish, pan: 0.35, lowCut: 200, highCut: 4000, reverb: 0.7, delay: 0.2});
  const spaceBus = s.bus("Ghost tone", {volume: LEVEL.space, pan: -0.35, lowCut: 200, highCut: 4000, reverb: 0.7, delay: 0.2});
  const windBus = s.bus("Wind", {volume: LEVEL.wind, lowCut: 250, highCut: 6000, filter: {filterType: "bandpass", cutoff: 1200, resonance: 1.5, lfoSync: "2/1", lfoDepth: 1}, reverb: 0.4});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: 0.15, lowCut: 400, delay: 0.7, reverb: 0.6});
  const flickerBus = s.bus("Flicker", {volume: LEVEL.flicker, pan: -0.25, lowCut: 300, delay: 0.6, reverb: 0.65});
  const dewBus = s.bus("Drops", {volume: LEVEL.dew, pan: 0.3, lowCut: 500, delay: 0.5, reverb: 0.6});

  const drone = s.surge("Drone", PRESET.drone, droneBus);
  const pad = s.surge("Pad", PRESET.pad, padBus);
  const sub = s.surge("Sub", PRESET.sub, subBus);
  const fish = s.surge("Ghost fish", PRESET.fish, fishBus);
  const space = s.surge("Ghost tone", PRESET.space, spaceBus);
  const wind = s.synth("Wind", {wave1: "triangle", wave2: "sine", oscMix: 0.3, noise: 0.7, filterType: "bandpass", cutoff: 800, resonance: 3, filterEnv: 3, keyTrack: 0.3,
    fA: 2.5, fD: 1, fS: 0.5, fR: 1.5, aA: 1.5, aD: 1, aS: 0.9, aR: 1.5, lfoRate: 0.15, lfoCutoff: 0.8, gain: 0.35}, windBus);
  const bell = s.surge("Bell", PRESET.bell, bellBus);
  const flicker = s.surge("Flicker", PRESET.flicker, flickerBus);
  const dew = s.surge("Drops", PRESET.dew, dewBus);
  const heart = s.drum("Heartbeat kick", "kick-deep", heartBus, {gain: 0.6});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  /** Pure function (apart from ids). A pattern of `bars` bars playing `notes` only from bar `from` to bar `to`. */
  const play = (name, bars, instrument, notes, from = 0, to = bars) => s.pattern(name, bars, [[instrument, window_(notes, from * s.bar, to * s.bar)]]);
  const slow = CHORD_BARS * s.bar;
  const chords = prog => {
    const at = center => voicings(prog, center);
    return {pad: loose(holds(at(pitch("D5")), slow, 0.7, s.bar)), sub: slotNotes(roots(prog, pitch("F2")), slow, [{tick: 0, dur: slow, vel: 0.7}])};
  };
  const I = chords(PROG_INTRO), A = chords(PROG_A), B = chords(PROG_B), K = chords(PROG_BREAK);
  const line = (text, vel, offset = 0) => loose(transpose(melody(text, {gate: 0.98, vel}), offset));
  /** The drone: C and the fifth G held for the whole section. */
  const held = (names, bars, vel) => names.map(name => ({tick: 0, dur: bars * s.bar, vel, pitch: pitch(name)}));
  /** A heartbeat once a bar: a firm "lub" and a softer "dub" close behind it. */
  const pulse = s.pattern("Heartbeat", 2, [[heart, humanize(hits("x.o............. x.o............."), {seed: 70, vel: 0.05})]]);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const padVolume = param(padBus, "volume");
  const auto = {
    open: automation("Pad filter opens", "#6b8f9a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#6b8f9a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
    fadeIn: automation("Pad swells", "#6b8f9a", padVolume, [[0, LEVEL.pad * PAD_QUIET], [INTRO * s.bar, LEVEL.pad]]),
    fadeOut: automation("Pad settles", "#6b8f9a", padVolume, [[0, LEVEL.pad], [OUTRO * s.bar, LEVEL.pad * PAD_QUIET]]),
  };
  /** The ghost voices: the fish plays one long low note in each part, the space tone one in the middle of A and B. */
  const ghost = (name, bars, instrument, notes, at, bars_) => s.pattern(name, bars, [[instrument, notes.map(note => ({...note, tick: at * s.bar, dur: bars_ * s.bar}))]]);
  const sections = [
    {name: "Intro", bars: INTRO, play: {Drone: play("Drone", INTRO, drone, held(["C3", "G3"], INTRO, 0.6)), Pad: play("Pad", INTRO, pad, I.pad), "Pad filter": auto.open, "Pad volume": auto.fadeIn,
      Wind: play("Wind", INTRO, wind, held(["A3", "E4"], INTRO, 0.6)), "Ghost fish": ghost("Fish", INTRO, fish, held(["C4"], 1, 0.5), 3, 3),
      Bell: play("Bell", INTRO, bell, line(BELL_INTRO, 0.5))}},
    {name: "A", bars: A_PART, play: {Drone: play("Drone", A_PART, drone, held(["C3", "G3"], A_PART, 0.6)), Pad: play("Pad", A_PART, pad, A.pad), Sub: play("Sub", A_PART, sub, A.sub),
      Wind: play("Wind", A_PART, wind, held(["A3", "E4"], A_PART, 0.6)), "Ghost tone": ghost("Tone", A_PART, space, held(["Eb4"], 1, 0.5), 3, 4),
      Bell: play("Bell A", A_PART, bell, line(BELL_A, 0.6)), Drops: play("Drops", A_PART, dew, line(DEW, 0.45)), Heartbeat: pulse}},
    {name: "B", bars: B_PART, play: {Drone: play("Drone", B_PART, drone, held(["C3", "G3"], B_PART, 0.6)), Pad: play("Pad", B_PART, pad, B.pad), Sub: play("Sub", B_PART, sub, B.sub),
      Wind: play("Wind", B_PART, wind, held(["A3", "E4"], B_PART, 0.6)), "Ghost fish": ghost("Fish", B_PART, fish, held(["F4"], 1, 0.5), 4, 4),
      Bell: play("Bell B", B_PART, bell, line(BELL_B, 0.65)), Flicker: play("Flicker", B_PART, flicker, line(FLICKER_B, 0.55)), Drops: play("Drops", B_PART, dew, line(DEW, 0.55)), Heartbeat: pulse}},
    {name: "Breakdown", bars: BREAK, play: {Drone: play("Drone", BREAK, drone, held(["C3", "G3"], BREAK, 0.6)), Pad: play("Pad", BREAK, pad, K.pad), Wind: play("Wind", BREAK, wind, held(["A3", "E4"], BREAK, 0.6)),
      "Ghost tone": ghost("Tone", BREAK, space, held(["Ab3"], 1, 0.5), 0, 4), Bell: play("Bell", BREAK, bell, line(BELL_BREAK, 0.5))}},
    {name: "Outro", bars: OUTRO, play: {Drone: play("Drone", OUTRO, drone, held(["C3", "G3"], OUTRO, 0.6)), Pad: play("Pad", OUTRO, pad, I.pad), "Pad filter": auto.close, "Pad volume": auto.fadeOut,
      Wind: play("Wind", OUTRO, wind, held(["A3", "E4"], OUTRO, 0.6)), "Ghost fish": ghost("Fish", OUTRO, fish, held(["C4"], 1, 0.5), 3, 3), Bell: play("Bell", OUTRO, bell, line(BELL_INTRO, 0.5))}},
  ];
  return s.finish(sections);
}
