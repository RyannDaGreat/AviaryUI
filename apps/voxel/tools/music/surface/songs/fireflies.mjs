/**
 * "Fireflies": meadow, night. D lydian (the E chord carries the raised fourth, G#) at 60 BPM, no beat. A glass pad and a warm pad breathe
 * under a music box that arpeggiates in a long echo; a bell sings a slow tune; a soft electric piano touches the chords on beats 1 and 3,
 * a deep sub holds the roots. The middle part turns to B minor and G major and sprinkles stardust. The last eight bars are the intro
 * again (the pad filter closes to where the intro opens from), so the loop has no seam.
 *
 * Harmony (one chord per bar): A = Dadd9 - Eadd9 - F#m7 - Gmaj7 - Dadd9 - Eadd9 - Bm7 - A7sus4; B = Bm7 - Gmaj9 - Dadd9 - A7sus4 - Bm7 - Gmaj9 - Em7 - A7.
 */
import {
  SongBuilder, STEP, pitch, hits, melody, slotNotes, arpeggio, humanize, strum, scaleVel, transpose, joinBars,
  voicings, roots, holds, param, automation, rest, place,
} from "../lib.mjs";

export const META = {id: "fireflies", title: "Fireflies", theme: "meadow", pool: "night"};
export const BPM = 60;
const INTRO = 8, A_PART = 16, B_PART = 8, A_LAST = 8, OUTRO = 8, LOOP = 8;
const DRIFT = 3, STRUM = 6;
/** Chords in half a progression: a layer that enters at bar 5 plays the second half of the progression. */
const HALF_PROG = 4;

const PROG_A = [["D", "add9"], ["E", "add9"], ["F#", "min7"], ["G", "maj7"], ["D", "add9"], ["E", "add9"], ["B", "min7"], ["A", "7sus4"]];
const PROG_B = [["B", "min7"], ["G", "maj9"], ["D", "add9"], ["A", "7sus4"], ["B", "min7"], ["G", "maj9"], ["E", "min7"], ["A", "dom7"]];
const TUNE_A = joinBars(["-:4 A5:4 F#6:4 E6:4", "G#6:8 E6:4 B5:4", "A5:6 C#6:2 F#6:8", "F#6:4 D6:4 B5:8",
  "-:4 A5:4 D6:4 F#6:4", "G#6:6 B6:2 G#6:4 E6:4", "D6:8 B5:4 A5:4", "D6:4 E6:4 A5:8"]);
const TUNE_B = joinBars(["B5:8 D6:4 F#6:4", "G6:6 F#6:2 D6:8", "E6:4 F#6:4 A6:8", "G6:6 E6:2 D6:8",
  "D6:4 F#6:4 A6:4 F#6:4", "B6:8 A6:4 F#6:4", "G6:6 E6:2 B5:8", "C#6:6 E6:2 A5:8"]);

const LEVEL = {pad: 0.45, warm: 0.5, keys: 0.45, box: 0.6, bell: 0.75, sub: 0.5, dust: 0.5, reverb: 0.7, delay: 0.5};
const PAD_CLOSED = 1500, PAD_OPEN = 20000;

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, reverb: {decay: 7, damping: 4500, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.5, tone: 3000, volume: LEVEL.delay}});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 100, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.15, depth: 8, mix: 0.4}, reverb: 0.4});
  const warmBus = s.bus("Warm pad", {volume: LEVEL.warm, pan: -0.2, lowCut: 120, chorus: {rate: 0.12, depth: 9, mix: 0.35}, reverb: 0.35});
  const keysBus = s.bus("Keys", {volume: LEVEL.keys, pan: -0.1, lowCut: 150, highCut: 6500, chorus: {rate: 0.4, depth: 6, mix: 0.3}, reverb: 0.4, delay: 0.15});
  const boxBus = s.bus("Music box", {volume: LEVEL.box, pan: 0.15, lowCut: 400, delay: 0.5, reverb: 0.5});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: -0.1, lowCut: 400, delay: 0.55, reverb: 0.55});
  const subBus = s.bus("Sub", {volume: LEVEL.sub, lowCut: 28, highCut: 400, comp: {threshold: -20}});
  const dustBus = s.bus("Stardust", {volume: LEVEL.dust, lowCut: 300, reverb: 0.5});

  const pad = s.surge("Pad", "Pads/Ghost Pad", padBus);
  const warm = s.surge("Warm", "Pads/MKS-70 Warm Pad", warmBus);
  const keys = s.surge("Keys", "Keys/Soft Suitcase", keysBus);
  const box = s.surge("Box", "Plucks/Magic Music Box", boxBus);
  const bell = s.surge("Tune", "Plucks/Fantasy Bell", bellBus);
  const sub = s.surge("Sub", "Basses/Sub 4", subBus);
  const dust = s.surge("Dust", "FX/XG Stardust", dustBus);

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const parts = prog => {
    const bar = s.bar, bars = prog.length, at = center => voicings(prog, center);
    return {
      pad: s.pattern("Pad", bars, [[pad, loose(holds(at(pitch("E5")), bar, 0.7))]]),
      warm: s.pattern("Warm", bars, [[warm, loose(holds(at(pitch("C5")), bar, 0.6))]]),
      keys: s.pattern("Keys", bars, [[keys, loose(strum(slotNotes(at(pitch("C5")), bar, hits("x.....x.......x.", {dur: 6 * STEP})), STRUM))]]),
      box: s.pattern("Box", bars, [[box, loose(arpeggio(at(pitch("D6")), bar, {stepTicks: 2 * STEP, order: [0, 2, 1, 3, 4, 3, 1, 2], octaves: 2, vel: 0.55, gate: 1.6}))]]),
      sub: s.pattern("Sub", bars, [[sub, slotNotes(roots(prog, pitch("D3")), bar, [{tick: 0, dur: bar - STEP, vel: 0.7}])]]),
      dust: s.pattern("Dust", bars, [[dust, slotNotes(at(pitch("D6")).map(tones => tones.slice(-1)), bar, [{tick: 0, dur: bar, vel: 0.5}])]]),
    };
  };
  const A = parts(PROG_A), B = parts(PROG_B), A_LATE = parts(PROG_A.slice(HALF_PROG));
  const tune = (name, text, vel, offset = 0) => s.pattern(name, LOOP, [[bell, loose(transpose(melody(text, {gate: 1.1, vel}), offset))]]);
  const tuneA = tune("Tune A", TUNE_A, 0.65), tuneB = tune("Tune B", TUNE_B, 0.7);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: A.pad, Box: A.box, "Pad filter": auto.open, Warm: [rest(4), A_LATE.warm]}},
    {name: "A", bars: A_PART, play: {Pad: A.pad, Warm: A.warm, Keys: A.keys, Sub: A.sub, Box: A.box, Tune: [tuneA, tuneA]}},
    {name: "B", bars: B_PART, play: {Pad: B.pad, Warm: B.warm, Keys: B.keys, Sub: B.sub, Box: B.box, Tune: tuneB, Dust: B.dust}},
    {name: "A again", bars: A_LAST, play: {Pad: A.pad, Warm: A.warm, Keys: A.keys, Sub: A.sub, Box: A.box, Tune: tuneA, Dust: A.dust}},
    {name: "Outro", bars: OUTRO, play: {Pad: A.pad, Box: A.box, Warm: [place(A.warm, 4), rest(4)], "Pad filter": auto.close}},
  ];
  return s.finish(sections);
}
