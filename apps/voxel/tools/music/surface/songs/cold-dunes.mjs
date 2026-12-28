/**
 * "Cold Dunes": desert, night. E phrygian dominant (E F G# A B C D) at 62 BPM. A long drone on E and B, a deep sub that breathes, a slow pad and
 * wind open the song; plucks fall into a very long echo, a slow reed line comes in, and one soft low tom marks each bar. The B part moves the reed
 * up and adds a bell and a few bright drops; a four-bar breakdown leaves drone and echoes only. The last eight bars are the intro again,
 * so the loop wraps without a seam: the pad filter closes to where the intro opens from, and the last chord (F) resolves to the first (E).
 *
 * Harmony (one chord per two bars):
 *   intro / outro  E - F - E - F
 *   A              E - F - E - Am - F - E
 *   B              Am - F - Dm - E - F - E
 *   breakdown      F - E
 * Original tune, original arrangement (Penguin Beats, WebSurge Factory presets).
 */
import {
  SongBuilder, STEP, pitch, hits, melody, arpeggio, slotNotes, humanize, transpose, joinBars,
  voicings, roots, holds, param, automation, window_, rest, place,
} from "../lib.mjs";

export const META = {id: "cold-dunes", title: "Cold Dunes", theme: "desert", pool: "night"};
export const BPM = 62;
const INTRO = 8, A_PART = 12, B_PART = 12, BREAK = 4, OUTRO = 8;
const DRIFT = 4;
/** Every chord lasts two bars: the pad changes slowly. */
const CHORD_BARS = 2;

const PROG_INTRO = [["E", "maj"], ["F", "maj"], ["E", "maj"], ["F", "maj"]];
const PROG_A = [["E", "maj"], ["F", "maj"], ["E", "maj"], ["A", "min"], ["F", "maj"], ["E", "maj"]];
const PROG_B = [["A", "min"], ["F", "maj"], ["D", "min"], ["E", "maj"], ["F", "maj"], ["E", "maj"]];
const PROG_BREAK = [["F", "maj"], ["E", "maj"]];

/** The reed lines, one text per bar in sixteenths (a step is 0.24 s). A enters in bar 3 and falls; B starts higher and answers itself. */
const REED_A = joinBars(["-:16", "-:16", "-:4 B5:8 A5:4", "G#5:4 F5:4 E5:8", "-:8 E5:4 F5:4", "G#5:8 B5:8", "C6:8 B5:4 A5:4", "A5:12 -:4",
  "-:4 C6:4 A5:4 F5:4", "G#5:6 F5:2 E5:8", "B5:12 -:4", "-:16"]);
const REED_B = joinBars(["E6:8 D6:4 C6:4", "B5:8 A5:8", "C6:4 F6:4 E6:8", "D6:4 C6:4 A5:8", "D6:6 C6:2 A5:4 F5:4", "A5:8 -:8",
  "G#5:4 B5:4 E6:8", "F6:4 E6:4 D6:4 B5:4", "C6:8 A5:8", "G#5:6 F5:2 E5:8", "B5:8 G#5:8", "E5:16"]);
/** Bell notes over B: the first phrase of the reed an octave up, then single notes. */
const BELL_B = joinBars(["-:16", "-:16", "-:4 B6:8 A6:4", "G#6:4 F6:4 E6:8", "-:16", "-:16", "-:16", "E6:6 -:10", "-:16", "-:16", "-:4 B6:12", "-:16"]);
/** Bright drops (a very bright pluck) that add air above 6 kHz. */
const DEW = joinBars(["-:5 E6:1 -:10", "-:16", "-:9 A6:1 -:6", "-:16", "-:3 C6:1 -:12", "-:12 D6:1 -:3", "-:16", "-:7 B6:1 -:8", "-:16", "-:4 G#6:1 -:11", "-:16", "-:16"]);

/** Mixer volumes: the gain staging of the song in one place. */
const LEVEL = {drone: 0.34, pad: 0.34, sub: 0.34, wind: 0.1, pluck: 0.65, bell: 0.55, dew: 0.4, reed: 0.38, tom: 0.45, reverb: 0.75, delay: 0.55};
const PAD_CLOSED = 1200, PAD_OPEN = 20000;
/** The sub bus volume rises and falls once every two bars: the "breath". */
const BREATH_LOW = 0.45, BREATH_HIGH = 1;
const PRESET = {drone: "Pads/Semihaunt", pad: "Pads/Still", sub: "Basses/Sub 4", pluck: "Plucks/Mystic", bell: "Plucks/Bell 1", dew: "Plucks/Mr. Sparkle", reed: "Winds/Fake Ethno"};
/** Which of the sixteen eighth-notes of a two-bar chord the plucks play. */
const PLUCK_MASK_A = "x.......o...x...", PLUCK_MASK_B = "x..o....x..o.o..", PLUCK_MASK_INTRO = "x...............";

/**
 * Pure function. Keep only the arpeggio notes whose slot in `mask` is not ".".
 *
 * Examples:
 *     >>> keepSlots([{tick: 0}, {tick: 48}, {tick: 96}], "x.x.", 192, 48).map(n => n.tick)  // [0, 96]
 */
const keepSlots = (notes, mask, spanTicks, slotTicks) => notes.filter(note => mask[Math.floor((note.tick % spanTicks) / slotTicks)] !== ".");

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, reverb: {decay: 6.5, damping: 4500, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.55, tone: 2800, volume: LEVEL.delay, toReverb: 0.4}});
  const tomBus = s.bus("Pulse", {volume: LEVEL.tom, lowCut: 35, highCut: 1500, reverb: 0.3});
  const droneBus = s.bus("Drone", {volume: LEVEL.drone, lowCut: 60, chorus: {rate: 0.1, depth: 9, mix: 0.4}, pump: tomBus, reverb: 0.4});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, pan: -0.15, lowCut: 120, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.14, depth: 8, mix: 0.4}, pump: tomBus, reverb: 0.45});
  const windBus = s.bus("Wind", {volume: LEVEL.wind, lowCut: 250, highCut: 6000, filter: {filterType: "bandpass", cutoff: 1200, resonance: 1.5, lfoSync: "2/1", lfoDepth: 1}, reverb: 0.4});
  const subBus = s.bus("Sub", {volume: LEVEL.sub, lowCut: 28, highCut: 300, comp: {threshold: -20}});
  const pluckBus = s.bus("Plucks", {volume: LEVEL.pluck, pan: 0.15, lowCut: 350, delay: 0.6, reverb: 0.5});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: -0.2, lowCut: 400, delay: 0.6, reverb: 0.55});
  const dewBus = s.bus("Drops", {volume: LEVEL.dew, pan: 0.3, lowCut: 500, delay: 0.5, reverb: 0.6});
  const reedBus = s.bus("Reed", {volume: LEVEL.reed, pan: 0.05, lowCut: 250, highCut: 5000, comp: {threshold: -24}, delay: 0.4, reverb: 0.6});

  const drone = s.surge("Drone", PRESET.drone, droneBus);
  const pad = s.surge("Pad", PRESET.pad, padBus);
  const wind = s.synth("Wind", {wave1: "triangle", wave2: "sine", oscMix: 0.3, noise: 0.7, filterType: "bandpass", cutoff: 800, resonance: 3, filterEnv: 3, keyTrack: 0.3,
    fA: 2.5, fD: 1, fS: 0.5, fR: 1.5, aA: 1.5, aD: 1, aS: 0.9, aR: 1.5, lfoRate: 0.15, lfoCutoff: 0.8, gain: 0.35}, windBus);
  const sub = s.surge("Sub", PRESET.sub, subBus);
  const pluck = s.surge("Pluck", PRESET.pluck, pluckBus);
  const bell = s.surge("Bell", PRESET.bell, bellBus);
  const dew = s.surge("Drops", PRESET.dew, dewBus);
  const reed = s.surge("Reed", PRESET.reed, reedBus, {gain: 1});
  const tom = s.drum("Low tom", "tom-low", tomBus, {gain: 0.6});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  /** Pure function (apart from ids). A pattern of `bars` bars playing `notes` only from bar `from` to bar `to`. */
  const play = (name, bars, instrument, notes, from = 0, to = bars) => s.pattern(name, bars, [[instrument, window_(notes, from * s.bar, to * s.bar)]]);
  const slow = CHORD_BARS * s.bar;
  const chords = prog => {
    const at = center => voicings(prog, center);
    const arp = (mask, vel) => keepSlots(arpeggio(at(pitch("A5")), slow, {stepTicks: 2 * STEP, order: [0, 2, 1, 3, 2, 1, 3, 2], octaves: 2, vel, gate: 1.4}), mask, slow, 2 * STEP);
    return {
      pad: loose(holds(at(pitch("D5")), slow, 0.7, s.bar)), sub: slotNotes(roots(prog, pitch("E2")), slow, [{tick: 0, dur: slow, vel: 0.7}]),
      pluckIntro: loose(arp(PLUCK_MASK_INTRO, 0.55)), pluckA: loose(arp(PLUCK_MASK_A, 0.6)), pluckB: loose(arp(PLUCK_MASK_B, 0.65)),
    };
  };
  const I = chords(PROG_INTRO), A = chords(PROG_A), B = chords(PROG_B), K = chords(PROG_BREAK);
  const line = (text, vel, offset = 0) => loose(transpose(melody(text, {gate: 0.98, vel}), offset));
  /** The drone: E and the fifth B held for the whole section. */
  const droneNotes = bars => ["E3", "B3"].map(name => ({tick: 0, dur: bars * s.bar, vel: 0.6, pitch: pitch(name)}));
  const windNotes = bars => ["A3", "E4"].map(name => ({tick: 0, dur: bars * s.bar, vel: 0.6, pitch: pitch(name)}));
  /** One soft tom hit a bar; the second pattern adds the answering hit that makes it a heartbeat. */
  const pulse = s.pattern("Pulse", 2, [[tom, humanize(hits("x............... x..............."), {seed: 70, vel: 0.05})]]);
  const beat = s.pattern("Pulse B", 2, [[tom, humanize(hits("x...........o... x..............."), {seed: 71, vel: 0.05})]]);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const subVolume = param(subBus, "volume");
  /** Pure function (apart from the id). The sub breathing for `bars` bars: low and high once every two bars, ending where it began. */
  const breath = (name, bars) => automation(name, "#d9a066", subVolume, Array.from({length: bars + 1}, (_, k) => [k * s.bar, k % 2 ? LEVEL.sub * BREATH_LOW : LEVEL.sub * BREATH_HIGH]));
  const auto = {
    open: automation("Pad filter opens", "#d9a066", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#d9a066", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Drone: play("Drone", INTRO, drone, droneNotes(INTRO)), Pad: play("Pad", INTRO, pad, I.pad), "Pad filter": auto.open,
      Wind: play("Wind", INTRO, wind, windNotes(INTRO)), Plucks: play("Plucks", INTRO, pluck, I.pluckIntro, 2)}},
    {name: "A", bars: A_PART, play: {Drone: play("Drone", A_PART, drone, droneNotes(A_PART)), Pad: play("Pad", A_PART, pad, A.pad), Wind: play("Wind", A_PART, wind, windNotes(A_PART)),
      Sub: play("Sub", A_PART, sub, A.sub), "Sub breath": breath("Sub breathes", A_PART), Plucks: play("Plucks A", A_PART, pluck, A.pluckA), Reed: play("Reed A", A_PART, reed, line(REED_A, 0.6)),
      Pulse: pulse}},
    {name: "B", bars: B_PART, play: {Drone: play("Drone", B_PART, drone, droneNotes(B_PART)), Pad: play("Pad", B_PART, pad, B.pad), Wind: play("Wind", B_PART, wind, windNotes(B_PART)),
      Sub: play("Sub", B_PART, sub, B.sub), "Sub breath": breath("Sub breathes", B_PART), Plucks: play("Plucks B", B_PART, pluck, B.pluckB), Reed: play("Reed B", B_PART, reed, line(REED_B, 0.65)),
      Bell: play("Bell B", B_PART, bell, line(BELL_B, 0.55)), Drops: play("Drops", B_PART, dew, line(DEW, 0.55)), Pulse: beat}},
    {name: "Breakdown", bars: BREAK, play: {Drone: play("Drone", BREAK, drone, droneNotes(BREAK)), Wind: play("Wind", BREAK, wind, windNotes(BREAK)), Plucks: play("Plucks", BREAK, pluck, K.pluckA),
      Bell: play("Bell", BREAK, bell, line("-:16 E6:4 -:12 -:16 -:16", 0.5)), Pad: play("Pad", BREAK, pad, K.pad)}},
    {name: "Outro", bars: OUTRO, play: {Drone: play("Drone", OUTRO, drone, droneNotes(OUTRO)), Pad: play("Pad", OUTRO, pad, I.pad), "Pad filter": auto.close,
      Wind: play("Wind", OUTRO, wind, windNotes(OUTRO)), Plucks: play("Plucks", OUTRO, pluck, I.pluckIntro, 2)}},
  ];
  return s.finish(sections);
}
