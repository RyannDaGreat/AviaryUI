/**
 * "Lily Mud": swamp, day. C dorian at 52 BPM. A low pad wavers behind a closed filter, a deep sub sits under it, and a low reed plays a slow line;
 * a frog-like pluck bubbles in sparse patterns and a soft low tom marks the time. The B part lifts the reed, adds a bell and a second bubble
 * voice; a four-bar breakdown strips back to pad, one reed note and single drips. The last eight bars are the intro again, so the loop wraps
 * without a seam: the pad filter closes to where the intro opens from, and the last chord (Gm7) leads to the first (Cm9).
 *
 * Harmony (one chord per two bars):
 *   intro / outro  Cm9 - Ebmaj7 - Cm9 - Gm7
 *   A              Cm9 - F7 - Cm9 - Bbmaj7
 *   B              Ebmaj7 - Bbmaj7 - F7 - Gm7
 *   breakdown      Cm9 - Gm7
 * Original tune, original arrangement (Penguin Beats, WebSurge Factory presets).
 */
import {
  SongBuilder, STEP, DRUM_PITCH, pitch, hits, melody, arpeggio, slotNotes, humanize, transpose, joinBars,
  voicings, roots, holds, param, automation, window_, rest, place,
} from "../lib.mjs";

export const META = {id: "lily-mud", title: "Lily Mud", theme: "swamp", pool: "day"};
export const BPM = 52;
const INTRO = 8, A_PART = 8, B_PART = 8, BREAK = 4, OUTRO = 8;
const DRIFT = 4;
/** Every chord lasts two bars: the pad changes slowly. */
const CHORD_BARS = 2;

const PROG_INTRO = [["C", "min9"], ["Eb", "maj7"], ["C", "min9"], ["G", "min7"]];
const PROG_A = [["C", "min9"], ["F", "dom7"], ["C", "min9"], ["Bb", "maj7"]];
const PROG_B = [["Eb", "maj7"], ["Bb", "maj7"], ["F", "dom7"], ["G", "min7"]];
const PROG_BREAK = [["C", "min9"], ["G", "min7"]];

/** The low reed lines, one text per bar in sixteenths (a step is 0.29 s). */
const REED_A = joinBars(["-:4 G4:8 F4:4", "Eb4:8 D4:4 C4:4", "-:4 A4:6 G4:2 F4:4", "Eb4:12 -:4", "-:4 C5:4 Bb4:4 G4:4", "Bb4:6 G4:2 F4:8", "D4:6 F4:2 Bb4:8", "A4:8 G4:8"]);
const REED_B = joinBars(["G4:6 Bb4:2 D5:8", "C5:6 Bb4:2 G4:8", "F4:4 Bb4:4 D5:8", "C5:8 Bb4:4 A4:4", "A4:6 C5:2 Eb5:8", "D5:6 C5:2 A4:8", "Bb4:4 D5:4 G5:8", "F5:6 Eb5:2 D5:8"]);
const REED_BREAK = joinBars(["-:16", "G4:16", "-:16", "Bb4:12 -:4"]);
/** Bell notes over B: a slow, eerie answer to the reed. */
const BELL_B = joinBars(["-:16", "G5:6 -:10", "-:16", "Bb5:4 D6:12", "-:16", "Eb6:6 C6:2 -:8", "-:16", "D6:4 -:12"]);
/** A single drip in the breakdown, one in each of its last two bars. */
const DRIP = joinBars(["-:16", "-:16", "G5:2 -:14", "-:8 Eb5:2 -:6"]);

/** Bright drops (a very bright pluck) that add air above 6 kHz. */
const DEW = joinBars(["-:5 E5:1 -:10", "-:16", "-:9 G5:1 -:6", "-:16", "-:3 Bb5:1 -:12", "-:12 D6:1 -:3", "-:16", "-:7 C6:1 -:8"]);
/** Which of the thirty-two sixteenths of two bars the bubble voices play. */
const BUBBLE_A = "x..x......x.o....x..o....x.....o.", BUBBLE_B = "x..x..o...x.o.x...x....o..x.o...", POPS_B = "..x.............o.......x.......";
const BUBBLE_INTRO = "x.....o.........................";

/** Mixer volumes: the gain staging of the song in one place. */
const LEVEL = {pad: 0.3, growth: 0.18, sub: 0.2, bass: 0.18, reed: 0.55, bubble: 0.6, pops: 0.45, bell: 0.5, dew: 0.5, tom: 0.45, reverb: 0.7, delay: 0.45};
const PAD_CLOSED = 700, PAD_OPEN = 1600;
/** The pad starts the intro at this fraction of its volume and ends the outro there: the loop's quiet point. */
const PAD_QUIET = 0.5;
const PRESET = {pad: "Pads/Flux Capacitor", growth: "Pads/Growth", sub: "Basses/Sub 4", bass: "Basses/Smoothie", reed: "Winds/Low", bubble: "Plucks/Frog",
  pops: "Plucks/Sinus Verby Pops", dew: "Plucks/Mr. Sparkle", bell: "Plucks/Bell 1"};
/** The low tom is tuned four semitones down: its 82 Hz boom becomes the root C (65 Hz), so it does not add a foreign pitch class. */
const TOM_PITCH = DRUM_PITCH - 4;

/**
 * Pure function. Keep only the notes whose slot in `mask` is not ".".
 *
 * Examples:
 *     >>> keepSlots([{tick: 0}, {tick: 24}, {tick: 48}], "x.x.", 96, 24).map(n => n.tick)  // [0, 48]
 */
const keepSlots = (notes, mask, spanTicks, slotTicks) => notes.filter(note => mask[Math.floor((note.tick % spanTicks) / slotTicks)] !== ".");

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, reverb: {decay: 5, damping: 3500, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.45, tone: 2500, volume: LEVEL.delay, toReverb: 0.4}});
  const tomBus = s.bus("Pulse", {volume: LEVEL.tom, lowCut: 35, highCut: 1500, reverb: 0.3});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, pan: -0.15, lowCut: 80, filter: {cutoff: PAD_OPEN, lfoSync: "2/1", lfoDepth: 0.35}, chorus: {rate: 0.2, depth: 10, mix: 0.5}, pump: tomBus, reverb: 0.4});
  const growthBus = s.bus("Growth", {volume: LEVEL.growth, pan: 0.2, lowCut: 150, highCut: 3000, chorus: {rate: 0.12, depth: 9, mix: 0.4}, reverb: 0.5});
  const subBus = s.bus("Sub", {volume: LEVEL.sub, lowCut: 28, highCut: 300, comp: {threshold: -20}});
  const bassBus = s.bus("Bass", {volume: LEVEL.bass, lowCut: 30, highCut: 700, comp: {threshold: -22}});
  const reedBus = s.bus("Low reed", {volume: LEVEL.reed, pan: -0.1, lowCut: 90, highCut: 3500, comp: {threshold: -24}, delay: 0.2, reverb: 0.4});
  const bubbleBus = s.bus("Bubbles", {volume: LEVEL.bubble, pan: 0.2, lowCut: 250, pump: tomBus, delay: 0.4, reverb: 0.4});
  const popsBus = s.bus("Pops", {volume: LEVEL.pops, pan: -0.3, lowCut: 350, delay: 0.5, reverb: 0.5});
  const dewBus = s.bus("Drops", {volume: LEVEL.dew, pan: 0.3, lowCut: 500, delay: 0.5, reverb: 0.6});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: 0.1, lowCut: 400, delay: 0.55, reverb: 0.55});

  const pad = s.surge("Pad", PRESET.pad, padBus);
  const growth = s.surge("Growth", PRESET.growth, growthBus);
  const sub = s.surge("Sub", PRESET.sub, subBus);
  const bass = s.surge("Bass", PRESET.bass, bassBus);
  const reed = s.surge("Low reed", PRESET.reed, reedBus, {gain: 1});
  const bubble = s.surge("Bubbles", PRESET.bubble, bubbleBus);
  const pops = s.surge("Pops", PRESET.pops, popsBus);
  const dew = s.surge("Drops", PRESET.dew, dewBus);
  const bell = s.surge("Bell", PRESET.bell, bellBus);
  const tom = s.drum("Low tom", "tom-low", tomBus, {gain: 0.6});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  /** Pure function (apart from ids). A pattern of `bars` bars playing `notes` only from bar `from` to bar `to`. */
  const play = (name, bars, instrument, notes, from = 0, to = bars) => s.pattern(name, bars, [[instrument, window_(notes, from * s.bar, to * s.bar)]]);
  const slow = CHORD_BARS * s.bar;
  const chords = prog => {
    const at = center => voicings(prog, center);
    const bubbles = (mask, vel, center, order) => keepSlots(arpeggio(at(pitch(center)), slow, {stepTicks: STEP, order, octaves: 2, vel, gate: 1.2}), mask, slow, STEP);
    return {
      pad: loose(holds(at(pitch("C5")), slow, 0.7, s.bar)), growth: loose(holds(at(pitch("G5")), slow, 0.5, s.bar)),
      sub: slotNotes(roots(prog, pitch("F2")), slow, [{tick: 0, dur: slow, vel: 0.7}]),
      bass: loose(slotNotes(roots(prog, pitch("F3")).flatMap(root => [root, root]), s.bar, [{tick: 0, dur: 6 * STEP, vel: 0.7}, {tick: 8 * STEP, dur: 4 * STEP, vel: 0.5}])),
      bubbleIntro: loose(bubbles(BUBBLE_INTRO, 0.5, "C5", [0, 2, 1, 3])), bubbleA: loose(bubbles(BUBBLE_A, 0.6, "C5", [0, 2, 1, 3, 4, 2, 3, 1])),
      bubbleB: loose(bubbles(BUBBLE_B, 0.65, "C5", [3, 1, 2, 0, 4, 3, 2, 1])), popsB: loose(bubbles(POPS_B, 0.55, "G5", [0, 1, 2, 3, 2, 1])),
    };
  };
  const I = chords(PROG_INTRO), A = chords(PROG_A), B = chords(PROG_B), K = chords(PROG_BREAK);
  const line = (text, vel, offset = 0) => loose(transpose(melody(text, {gate: 0.98, vel}), offset));
  /** One soft tom hit a bar, and an answering ghost a beat and a half later. */
  const pulse = s.pattern("Pulse", 2, [[tom, humanize(hits("x.....o......... x...............", {pitch: TOM_PITCH}), {seed: 70, vel: 0.05})]]);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const padVolume = param(padBus, "volume");
  const auto = {
    fadeIn: automation("Pad swells", "#7fa05a", padVolume, [[0, LEVEL.pad * PAD_QUIET], [INTRO * s.bar, LEVEL.pad]]),
    fadeOut: automation("Pad settles", "#7fa05a", padVolume, [[0, LEVEL.pad], [OUTRO * s.bar, LEVEL.pad * PAD_QUIET]]),
    open: automation("Pad filter opens", "#7fa05a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#7fa05a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: play("Pad", INTRO, pad, I.pad), "Pad filter": auto.open, "Pad volume": auto.fadeIn, Growth: play("Growth", INTRO, growth, I.growth, 4),
      Bubbles: play("Bubbles", INTRO, bubble, I.bubbleIntro, 4), "Low reed": play("Reed", INTRO, reed, line(REED_A, 0.5), 4, 5)}},
    {name: "A", bars: A_PART, play: {Pad: play("Pad", A_PART, pad, A.pad), Growth: play("Growth", A_PART, growth, A.growth), Sub: play("Sub", A_PART, sub, A.sub),
      Bass: play("Bass", A_PART, bass, A.bass), Drops: play("Drops", A_PART, dew, line(DEW, 0.45), 4), "Low reed": play("Reed A", A_PART, reed, line(REED_A, 0.65)), Bubbles: play("Bubbles A", A_PART, bubble, A.bubbleA), Pulse: pulse}},
    {name: "B", bars: B_PART, play: {Pad: play("Pad", B_PART, pad, B.pad), Growth: play("Growth", B_PART, growth, B.growth), Sub: play("Sub", B_PART, sub, B.sub),
      Bass: play("Bass", B_PART, bass, B.bass), "Low reed": play("Reed B", B_PART, reed, line(REED_B, 0.7)), Bubbles: play("Bubbles B", B_PART, bubble, B.bubbleB),
      Pops: play("Pops B", B_PART, pops, B.popsB), Drops: play("Drops", B_PART, dew, line(DEW, 0.55)), Bell: play("Bell B", B_PART, bell, line(BELL_B, 0.55)), Pulse: pulse}},
    {name: "Breakdown", bars: BREAK, play: {Pad: play("Pad", BREAK, pad, K.pad), Growth: play("Growth", BREAK, growth, K.growth), "Low reed": play("Reed", BREAK, reed, line(REED_BREAK, 0.55)),
      Bell: play("Drip", BREAK, bell, line(DRIP, 0.5)), Sub: play("Sub", BREAK, sub, K.sub)}},
    {name: "Outro", bars: OUTRO, play: {Pad: play("Pad", OUTRO, pad, I.pad), "Pad filter": auto.close, "Pad volume": auto.fadeOut, Growth: play("Growth", OUTRO, growth, I.growth, 4),
      Bubbles: play("Bubbles", OUTRO, bubble, I.bubbleIntro, 4), "Low reed": play("Reed", OUTRO, reed, line(REED_A, 0.5), 4, 5)}},
  ];
  return s.finish(sections);
}
