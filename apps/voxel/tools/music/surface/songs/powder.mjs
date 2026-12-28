/**
 * "Powder": snow, day. F lydian at 60 BPM, no drums. Each chord lasts two bars, so the harmony drifts like falling snow: a glass pad and a warm pad,
 * a deep sub, glittering stardust, a music box in a long echo and a bell singing a slow tune.
 * The B part turns darker (Dm7 - Bbmaj7) and a dotted "ticking" pluck (three-step notes against the four-step bar) falls through the chords.
 * The last eight bars are the intro again (pad filter closing to where the intro opens from), so the loop has no seam.
 *
 * Harmony (one chord per two bars): A = Fmaj9 - Gadd9 - Dm7 - Cadd9; B = Dm7 - Bbmaj7 - Fmaj9 - C7sus4.
 */
import {
  SongBuilder, STEP, pitch, hits, melody, slotNotes, arpeggio, humanize, transpose, joinBars,
  voicings, roots, holds, param, automation, rest, place,
} from "../lib.mjs";

export const META = {id: "powder", title: "Powder", theme: "snow", pool: "day"};
export const BPM = 60;
const INTRO = 8, A_PART = 16, B_PART = 8, A_LAST = 8, OUTRO = 8, LOOP = 8;
/** Bars one chord lasts. */
const CHORD_BARS = 2;
const DRIFT = 3;
/** Chords in half a progression: a layer that enters after four bars plays the second half of the progression. */
const HALF_PROG = 2;

const PROG_A = [["F", "maj9"], ["G", "add9"], ["D", "min7"], ["C", "add9"]];
const PROG_B = [["D", "min7"], ["Bb", "maj7"], ["F", "maj9"], ["C", "7sus4"]];
const TUNE_A = joinBars(["-:4 C6:6 E6:2 A6:8 G6:4 E6:8", "D6:8 B5:4 A5:4 B5:6 D6:2 A6:8", "F6:8 A6:8 G6:4 F6:4 D6:8", "E6:6 G6:2 D6:8 C6:16"], 32);
const TUNE_B = joinBars(["A5:8 D6:8 F6:8 E6:8", "D6:8 F6:8 A6:8 F6:8", "C6:6 E6:2 G6:8 A6:8 G6:8", "F6:8 G6:8 Bb5:8 C6:8"], 32);

const LEVEL = {pad: 0.45, warm: 0.5, box: 0.55, bell: 0.75, sub: 0.45, dust: 0.5, pops: 0.5, glass: 0.4, reverb: 0.75, delay: 0.5};
const PAD_CLOSED = 1200, PAD_OPEN = 20000;

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, reverb: {decay: 9, damping: 5000, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.5, tone: 3500, volume: LEVEL.delay}});
  const slot = CHORD_BARS * s.bar;
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 100, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.12, depth: 9, mix: 0.4}, reverb: 0.45});
  const warmBus = s.bus("Warm pad", {volume: LEVEL.warm, pan: -0.2, lowCut: 120, chorus: {rate: 0.15, depth: 8, mix: 0.35}, reverb: 0.4});
  const glassBus = s.bus("Glass shimmer", {volume: LEVEL.glass, pan: 0.25, lowCut: 500, delay: 0.4, reverb: 0.55});
  const boxBus = s.bus("Music box", {volume: LEVEL.box, pan: -0.15, lowCut: 400, delay: 0.5, reverb: 0.5});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: 0.1, lowCut: 400, delay: 0.55, reverb: 0.6});
  const popsBus = s.bus("Ticks", {volume: LEVEL.pops, pan: 0.2, lowCut: 300, delay: 0.4, reverb: 0.4});
  const subBus = s.bus("Sub", {volume: LEVEL.sub, lowCut: 28, highCut: 400, comp: {threshold: -20}});
  const dustBus = s.bus("Stardust", {volume: LEVEL.dust, lowCut: 300, reverb: 0.55});

  const pad = s.surge("Pad", "Pads/Ghost Pad", padBus);
  const warm = s.surge("Warm", "Pads/MKS-70 Warm Pad", warmBus);
  const glass = s.fm("Glass shimmer", {algorithm: "parallel", ratio1: 1, ratio2: 3.5, ratio3: 5.2, index2: 3, index3: 1.5, mA: 0.001, mD: 1.2, mS: 0, mR: 1, aA: 0.001, aD: 2.5, aS: 0, aR: 1.5, gain: 0.4}, glassBus);
  const box = s.surge("Box", "Plucks/Magic Music Box", boxBus);
  const bell = s.surge("Tune", "Plucks/Fantasy Bell", bellBus);
  const pops = s.surge("Ticks", "Plucks/Delay Pops 5", popsBus);
  const sub = s.surge("Sub", "Basses/Sub 4", subBus);
  const dust = s.surge("Dust", "FX/XG Stardust", dustBus);

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const parts = prog => {
    const bars = prog.length * CHORD_BARS, at = center => voicings(prog, center);
    return {
      pad: s.pattern("Pad", bars, [[pad, loose(holds(at(pitch("E5")), slot, 0.7, 4 * STEP))]]),
      warm: s.pattern("Warm", bars, [[warm, loose(holds(at(pitch("C5")), slot, 0.6, 4 * STEP))]]),
      glass: s.pattern("Glass", bars, [[glass, loose(arpeggio(at(pitch("A5")), slot, {stepTicks: 4 * STEP, order: [4, 3, 2, 1, 2, 3], octaves: 2, vel: 0.5, gate: 2}))]]),
      box: s.pattern("Box", bars, [[box, loose(arpeggio(at(pitch("D6")), slot, {stepTicks: 3 * STEP, order: [0, 2, 1, 3, 4, 3, 1, 2], octaves: 2, vel: 0.5, gate: 1.8}))]]),
      ticks: s.pattern("Ticks", bars, [[pops, loose(arpeggio(at(pitch("D6")), slot, {stepTicks: 3 * STEP, order: [0, 1, 2, 3, 2, 1], octaves: 2, vel: 0.55, gate: 0.6}))]]),
      sub: s.pattern("Sub", bars, [[sub, slotNotes(roots(prog, pitch("F2")), slot, [{tick: 0, dur: slot - STEP, vel: 0.7}])]]),
      dust: s.pattern("Dust", bars, [[dust, slotNotes(at(pitch("D6")).map(tones => tones.slice(-1)), slot, [{tick: 0, dur: slot, vel: 0.5}])]]),
    };
  };
  const A = parts(PROG_A), B = parts(PROG_B), A_LATE = parts(PROG_A.slice(HALF_PROG));
  const tune = (name, text, vel) => s.pattern(name, LOOP, [[bell, loose(melody(text, {gate: 1.15, vel}))]]);
  const tuneA = tune("Tune A", TUNE_A, 0.65), tuneB = tune("Tune B", TUNE_B, 0.7);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: A.pad, Dust: A.dust, "Pad filter": auto.open, Glass: [rest(4), A_LATE.glass]}},
    {name: "A", bars: A_PART, play: {Pad: A.pad, Warm: A.warm, Sub: A.sub, Glass: A.glass, Box: [rest(8), A.box], Tune: [tuneA, tuneA], Dust: A.dust}},
    {name: "B", bars: B_PART, play: {Pad: B.pad, Warm: B.warm, Sub: B.sub, Glass: B.glass, Ticks: B.ticks, Tune: tuneB, Dust: B.dust}},
    {name: "A again", bars: A_LAST, play: {Pad: A.pad, Warm: A.warm, Sub: A.sub, Glass: A.glass, Box: A.box, Ticks: A.ticks, Tune: tuneA}},
    {name: "Outro", bars: OUTRO, play: {Pad: A.pad, Dust: A.dust, "Pad filter": auto.close, Glass: [place(A.glass, 4), rest(4)]}},
  ];
  return s.finish(sections);
}
