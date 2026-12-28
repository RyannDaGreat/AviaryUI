/**
 * "Starlight Ladder": sky, night. E-flat lydian (the F chord carries the raised fourth, A) at 58 BPM, no beat. A glass pad and a warm
 * pad, strings behind them, a deep sub; a music box climbs each chord like a ladder (eighth notes up through three octaves, a long echo
 * catching them) and a bell and a soft sine lead sing the tune. The B part moves to A-flat and G minor. The last eight bars are the intro
 * again (pad filter closing to where the intro opens from), so the loop has no seam.
 *
 * Harmony (one chord per bar): A = Ebmaj9 - Fadd9 - Gm7 - Bbadd9 - Ebmaj9 - Fadd9 - Cm7 - Bb7sus4; B = Abmaj7 - Bbadd9 - Gm7 - Cm7 - Abmaj7 - Fm7 - Bb7sus4 - Bb7.
 */
import {
  SongBuilder, STEP, pitch, melody, slotNotes, arpeggio, humanize, transpose, joinBars,
  voicings, roots, holds, param, automation, rest, place,
} from "../lib.mjs";

export const META = {id: "starlight-ladder", title: "Starlight Ladder", theme: "sky", pool: "night"};
export const BPM = 58;
const INTRO = 8, A_PART = 16, B_PART = 8, A_LAST = 8, OUTRO = 8, LOOP = 8;
const DRIFT = 3;
/** Chords in half a progression: a layer that enters at bar 5 plays the second half of the progression. */
const HALF_PROG = 4;

const PROG_A = [["Eb", "maj9"], ["F", "add9"], ["G", "min7"], ["Bb", "add9"], ["Eb", "maj9"], ["F", "add9"], ["C", "min7"], ["Bb", "7sus4"]];
const PROG_B = [["Ab", "maj7"], ["Bb", "add9"], ["G", "min7"], ["C", "min7"], ["Ab", "maj7"], ["F", "min7"], ["Bb", "7sus4"], ["Bb", "dom7"]];
const TUNE_A = joinBars(["-:4 Bb5:4 G6:4 F6:4", "A6:6 G6:2 F6:8", "D6:8 Bb5:4 G5:4", "C6:6 D6:2 F6:8",
  "-:4 Bb5:4 Eb6:4 G6:4", "A6:8 F6:8", "G6:8 Eb6:4 C6:4", "Ab5:4 Bb5:4 Eb6:8"]);
const TUNE_B = joinBars(["C6:8 Eb6:4 G6:4", "D6:6 F6:2 Bb6:8", "Bb5:4 D6:4 G6:8", "Eb6:8 G6:4 Bb5:4",
  "C6:4 Eb6:4 Ab6:8", "F6:8 Ab5:4 C6:4", "Eb6:6 F6:2 Ab5:8", "D6:8 F6:4 Ab5:4"]);

const LEVEL = {pad: 0.45, warm: 0.5, strings: 0.6, box: 0.55, bell: 0.7, lead: 0.35, sub: 0.45, dust: 0.45, reverb: 0.75, delay: 0.5};
const PAD_CLOSED = 1100, PAD_OPEN = 16000;

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, reverb: {decay: 8, damping: 4800, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.5, tone: 3200, volume: LEVEL.delay}});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 100, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.12, depth: 9, mix: 0.4}, reverb: 0.45});
  const warmBus = s.bus("Warm pad", {volume: LEVEL.warm, pan: -0.2, lowCut: 120, chorus: {rate: 0.15, depth: 8, mix: 0.35}, reverb: 0.4});
  const stringsBus = s.bus("Strings", {volume: LEVEL.strings, pan: 0.2, lowCut: 200, reverb: 0.5});
  const boxBus = s.bus("Music box", {volume: LEVEL.box, pan: -0.2, lowCut: 400, delay: 0.55, reverb: 0.5});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: 0.15, lowCut: 400, delay: 0.55, reverb: 0.6});
  const leadBus = s.bus("Lead", {volume: LEVEL.lead, lowCut: 250, delay: 0.35, reverb: 0.5});
  const subBus = s.bus("Sub", {volume: LEVEL.sub, lowCut: 28, highCut: 400, comp: {threshold: -20}});
  const dustBus = s.bus("Stardust", {volume: LEVEL.dust, lowCut: 300, reverb: 0.55});

  const pad = s.surge("Pad", "Pads/Ghost Pad", padBus);
  const warm = s.surge("Warm", "Pads/MKS-70 Warm Pad", warmBus);
  const strings = s.surge("Strings", "Polysynths/Juno-60 Strings", stringsBus);
  const box = s.surge("Ladder", "Plucks/Magic Music Box", boxBus);
  const bell = s.surge("Tune", "Plucks/Fantasy Bell", bellBus);
  const lead = s.surge("Voice", "Leads/Sine Lead", leadBus);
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
      ladder: s.pattern("Ladder", bars, [[box, loose(arpeggio(at(pitch("C5")), bar, {stepTicks: 2 * STEP, order: [0, 1, 2, 3, 4, 5, 6, 7], octaves: 3, vel: 0.5, gate: 1.8}))]]),
      sub: s.pattern("Sub", bars, [[sub, slotNotes(roots(prog, pitch("Eb2")), bar, [{tick: 0, dur: bar - STEP, vel: 0.7}])]]),
      dust: s.pattern("Dust", bars, [[dust, slotNotes(at(pitch("D6")).map(tones => tones.slice(-1)), bar, [{tick: 0, dur: bar, vel: 0.5}])]]),
    };
  };
  const A = parts(PROG_A), B = parts(PROG_B), A_LATE = parts(PROG_A.slice(HALF_PROG));
  const tune = (name, instrument, text, vel, offset = 0) => s.pattern(name, LOOP, [[instrument, loose(transpose(melody(text, {gate: 1.1, vel}), offset))]]);
  const bellA = tune("Tune A", bell, TUNE_A, 0.65), bellB = tune("Tune B", bell, TUNE_B, 0.7);
  const leadA = tune("Voice A", lead, TUNE_A, 0.5, -12), leadB = tune("Voice B", lead, TUNE_B, 0.55, -12);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: A.pad, Dust: A.dust, "Pad filter": auto.open, Ladder: [rest(4), A_LATE.ladder], Warm: [rest(4), A_LATE.warm]}},
    {name: "A", bars: A_PART, play: {Pad: A.pad, Warm: A.warm, Strings: A.strings, Sub: A.sub, Ladder: A.ladder, Tune: [bellA, bellA], Voice: [rest(8), leadA], Dust: A.dust}},
    {name: "B", bars: B_PART, play: {Pad: B.pad, Warm: B.warm, Strings: B.strings, Sub: B.sub, Ladder: B.ladder, Tune: bellB, Voice: leadB, Dust: B.dust}},
    {name: "A again", bars: A_LAST, play: {Pad: A.pad, Warm: A.warm, Strings: A.strings, Sub: A.sub, Ladder: A.ladder, Tune: bellA, Voice: leadA}},
    {name: "Outro", bars: OUTRO, play: {Pad: A.pad, Dust: A.dust, "Pad filter": auto.close, Ladder: [place(A.ladder, 4), rest(4)], Warm: [place(A.warm, 4), rest(4)]}},
  ];
  return s.finish(sections);
}
