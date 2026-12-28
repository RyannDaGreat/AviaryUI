/**
 * "Lantern Swell": ocean, night. D major at 50 BPM, no drums. Two pads and strings sit like a calm harbour; a plucked arpeggio (one note
 * per beat, climbing two octaves) lights the lanterns one by one; a low flute sings the tune and a bell answers it an octave up. The deep
 * sub rolls under the roots. The B part moves to B minor and G. The last eight bars are the intro again (pad filter closing to where the
 * intro opens from), so the loop has no seam.
 *
 * Harmony (one chord per bar): A = Dmaj9 - Bm7 - Gmaj9 - Aadd9 - Dmaj9 - F#m7 - Gmaj7 - A7sus4; B = Bm9 - Gmaj7 - Dmaj9 - Aadd9 - Bm7 - Em7 - Gmaj7 - A7sus4.
 */
import {
  SongBuilder, STEP, pitch, melody, slotNotes, arpeggio, humanize, transpose, joinBars,
  voicings, roots, holds, param, automation, rest, place,
} from "../lib.mjs";

export const META = {id: "lantern-swell", title: "Lantern Swell", theme: "ocean", pool: "night"};
export const BPM = 50;
const INTRO = 8, A_PART = 16, B_PART = 8, OUTRO = 8, LOOP = 8;
const DRIFT = 3;
/** Chords in half a progression: a layer that enters at bar 5 plays the second half of the progression. */
const HALF_PROG = 4;

const PROG_A = [["D", "maj9"], ["B", "min7"], ["G", "maj9"], ["A", "add9"], ["D", "maj9"], ["F#", "min7"], ["G", "maj7"], ["A", "7sus4"]];
const PROG_B = [["B", "min9"], ["G", "maj7"], ["D", "maj9"], ["A", "add9"], ["B", "min7"], ["E", "min7"], ["G", "maj7"], ["A", "7sus4"]];
const TUNE_A = joinBars(["F#5:4 A5:4 D6:8", "D6:6 C#6:2 B5:8", "B5:4 D6:4 G6:4 F#6:4", "E6:6 C#6:2 A5:8",
  "A5:4 D6:4 F#6:8", "E6:6 C#6:2 A5:8", "B5:4 D6:4 G6:8", "E6:6 C#6:2 -:8"]);
const TUNE_B = joinBars(["D6:8 F#6:4 B5:4", "B5:4 D6:4 G6:8", "F#6:6 A6:2 D6:8", "E6:4 A5:4 C#6:8",
  "B5:6 D6:2 F#6:8", "G6:4 E6:4 B5:8", "D6:4 G6:4 B6:4 A6:4", "G6:4 E6:4 C#6:8"]);

const LEVEL = {pad: 0.45, warm: 0.5, strings: 0.6, lantern: 0.55, flute: 0.7, bell: 0.55, sub: 0.45, dust: 0.4, reverb: 0.8, delay: 0.45};
const PAD_CLOSED = 1200, PAD_OPEN = 16000;

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, reverb: {decay: 9, damping: 4800, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.45, tone: 3200, volume: LEVEL.delay}});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 100, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.12, depth: 9, mix: 0.4}, reverb: 0.45});
  const warmBus = s.bus("Warm pad", {volume: LEVEL.warm, pan: -0.2, lowCut: 120, chorus: {rate: 0.15, depth: 8, mix: 0.35}, reverb: 0.4});
  const stringsBus = s.bus("Strings", {volume: LEVEL.strings, pan: 0.2, lowCut: 200, reverb: 0.5});
  const lanternBus = s.bus("Lanterns", {volume: LEVEL.lantern, pan: -0.25, lowCut: 300, delay: 0.5, reverb: 0.5});
  const fluteBus = s.bus("Flute", {volume: LEVEL.flute, lowCut: 250, delay: 0.3, reverb: 0.55});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: 0.2, lowCut: 400, delay: 0.5, reverb: 0.6});
  const subBus = s.bus("Sub", {volume: LEVEL.sub, lowCut: 28, highCut: 400, comp: {threshold: -20}});
  const dustBus = s.bus("Stardust", {volume: LEVEL.dust, lowCut: 300, reverb: 0.55});

  const pad = s.surge("Pad", "Pads/Ghost Pad", padBus);
  const warm = s.surge("Warm", "Pads/MKS-70 Warm Pad", warmBus);
  const strings = s.surge("Strings", "Polysynths/Juno-60 Strings", stringsBus);
  const lantern = s.surge("Lanterns", "Plucks/Late Fall", lanternBus);
  const flute = s.surge("Flute", "Winds/Dreamy Flute", fluteBus);
  const bell = s.surge("Bell", "Plucks/Fantasy Bell", bellBus);
  const sub = s.surge("Sub", "Basses/Sub 4", subBus);
  const dust = s.surge("Dust", "FX/XG Stardust", dustBus);

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const parts = prog => {
    const bar = s.bar, bars = prog.length, at = center => voicings(prog, center);
    return {
      pad: s.pattern("Pad", bars, [[pad, loose(holds(at(pitch("E5")), bar, 0.7))]]),
      warm: s.pattern("Warm", bars, [[warm, loose(holds(at(pitch("C5")), bar, 0.6))]]),
      strings: s.pattern("Strings", bars, [[strings, holds(at(pitch("G5")), bar, 0.6)]]),
      lanterns: s.pattern("Lanterns", bars, [[lantern, loose(arpeggio(at(pitch("C5")), bar, {stepTicks: 4 * STEP, order: [0, 1, 2, 3], octaves: 2, vel: 0.55, gate: 2.2}))]]),
      sub: s.pattern("Sub", bars, [[sub, slotNotes(roots(prog, pitch("D2")), bar, [{tick: 0, dur: bar - STEP, vel: 0.7}])]]),
      dust: s.pattern("Dust", bars, [[dust, slotNotes(at(pitch("D6")).map(tones => tones.slice(-1)), bar, [{tick: 0, dur: bar, vel: 0.5}])]]),
    };
  };
  const A = parts(PROG_A), B = parts(PROG_B), A_LATE = parts(PROG_A.slice(HALF_PROG));
  const tune = (name, instrument, text, vel, offset = 0) => s.pattern(name, LOOP, [[instrument, loose(transpose(melody(text, {gate: 1.05, vel}), offset))]]);
  const fluteA = tune("Flute A", flute, TUNE_A, 0.6, -12), fluteB = tune("Flute B", flute, TUNE_B, 0.65, -12);
  const bellA = tune("Bell A", bell, TUNE_A, 0.5), bellB = tune("Bell B", bell, TUNE_B, 0.55);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: A.pad, Dust: A.dust, "Pad filter": auto.open, Lanterns: [rest(4), A_LATE.lanterns], Warm: [rest(4), A_LATE.warm]}},
    {name: "A", bars: A_PART, play: {Pad: A.pad, Warm: A.warm, Strings: A.strings, Sub: A.sub, Lanterns: A.lanterns, Flute: [rest(8), fluteA], Bell: [bellA, rest(8)], Dust: A.dust}},
    {name: "B", bars: B_PART, play: {Pad: B.pad, Warm: B.warm, Strings: B.strings, Sub: B.sub, Lanterns: B.lanterns, Flute: fluteB, Bell: bellB, Dust: B.dust}},
    {name: "Outro", bars: OUTRO, play: {Pad: A.pad, Dust: A.dust, "Pad filter": auto.close, Lanterns: [place(A.lanterns, 4), rest(4)], Warm: [place(A.warm, 4), rest(4)]}},
  ];
  return s.finish(sections);
}
