/**
 * "Frost Clock": snow, night. G minor at 56 BPM, no drums. A dark glass pad and a warm pad hold two-bar chords; a small clock (an FM
 * tine plucked on every beat, one note high, one low) ticks in a long echo; a bell sings a slow tune and a music box arpeggiates
 * in the B part. Underneath, a deep sub. The last eight bars are the intro again (pad filter closing to where the intro opens from),
 * so the loop has no seam.
 *
 * Harmony (one chord per two bars): A = Gm9 - Ebmaj9 - Bbmaj7 - D7sus4; B = Cm9 - Abmaj7 - Ebmaj9 - D7.
 */
import {
  SongBuilder, STEP, BEAT, pitch, hits, melody, slotNotes, arpeggio, humanize, transpose, joinBars,
  voicings, roots, holds, param, automation, rest, place,
} from "../lib.mjs";

export const META = {id: "frost-clock", title: "Frost Clock", theme: "snow", pool: "night"};
export const BPM = 56;
const INTRO = 8, A_PART = 16, B_PART = 8, A_LAST = 8, OUTRO = 8, LOOP = 8;
/** Bars one chord lasts, and sixteenth steps in two bars (the length of each tune text below). */
const CHORD_BARS = 2, STEPS_PER_PHRASE = 32;
const DRIFT = 3;

const PROG_A = [["G", "min9"], ["Eb", "maj9"], ["Bb", "maj7"], ["D", "7sus4"]];
const PROG_B = [["C", "min9"], ["Ab", "maj7"], ["Eb", "maj9"], ["D", "dom7"]];
const TUNE_A = joinBars(["D6:8 F6:8 Bb6:8 A6:4 G6:4", "G6:8 Bb5:8 D6:8 F6:8", "A5:12 F6:4 D6:8 Bb5:8", "C6:8 A5:8 G5:16"], STEPS_PER_PHRASE);
const TUNE_B = joinBars(["Eb6:8 G6:8 D6:8 C6:8", "C6:8 Eb6:8 G6:12 Eb6:4", "Bb5:8 D6:8 F6:8 G6:8", "F#6:8 A6:8 D6:8 A5:8"], STEPS_PER_PHRASE);

const LEVEL = {pad: 0.45, warm: 0.5, clock: 0.35, box: 0.5, bell: 0.75, sub: 0.45, dust: 0.45, reverb: 0.75, delay: 0.5};
const PAD_CLOSED = 1000, PAD_OPEN = 14000;
/** The clock's two notes: a high tick and a lower tock, one per beat. */
const TICK = pitch("G6"), TOCK = pitch("D6");

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, reverb: {decay: 8, damping: 4500, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.5, tone: 3000, volume: LEVEL.delay}});
  const slot = CHORD_BARS * s.bar;
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 100, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.12, depth: 9, mix: 0.4}, reverb: 0.45});
  const warmBus = s.bus("Warm pad", {volume: LEVEL.warm, pan: -0.2, lowCut: 120, chorus: {rate: 0.15, depth: 8, mix: 0.35}, reverb: 0.4});
  const clockBus = s.bus("Clock", {volume: LEVEL.clock, pan: 0.3, lowCut: 500, delay: 0.5, reverb: 0.35});
  const boxBus = s.bus("Music box", {volume: LEVEL.box, pan: -0.2, lowCut: 400, delay: 0.5, reverb: 0.5});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: 0.1, lowCut: 400, delay: 0.55, reverb: 0.6});
  const subBus = s.bus("Sub", {volume: LEVEL.sub, lowCut: 28, highCut: 400, comp: {threshold: -20}});
  const dustBus = s.bus("Stardust", {volume: LEVEL.dust, lowCut: 300, reverb: 0.55});

  const pad = s.surge("Pad", "Pads/Ghost Pad", padBus);
  const warm = s.surge("Warm", "Pads/MKS-70 Warm Pad", warmBus);
  const clock = s.fm("Clock", {algorithm: "pair", ratio1: 1, ratio2: 7, ratio3: 3, index2: 2, index3: 1.2, mA: 0.001, mD: 0.1, mS: 0, mR: 0.1, aA: 0.001, aD: 0.35, aS: 0, aR: 0.2, gain: 0.4}, clockBus);
  const box = s.surge("Box", "Plucks/Magic Music Box", boxBus);
  const bell = s.surge("Tune", "Plucks/Fantasy Bell", bellBus);
  const sub = s.surge("Sub", "Basses/Sub 4", subBus);
  const dust = s.surge("Dust", "FX/XG Stardust", dustBus);

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const ticks = bars => Array.from({length: bars * 4}, (_, beat) => ({tick: beat * BEAT, pitch: beat % 2 ? TOCK : TICK, dur: STEP, vel: beat % 2 ? 0.3 : 0.4}));
  const parts = prog => {
    const bars = prog.length * CHORD_BARS, at = center => voicings(prog, center);
    return {
      pad: s.pattern("Pad", bars, [[pad, loose(holds(at(pitch("E5")), slot, 0.7, 4 * STEP))]]),
      warm: s.pattern("Warm", bars, [[warm, loose(holds(at(pitch("C5")), slot, 0.6, 4 * STEP))]]),
      box: s.pattern("Box", bars, [[box, loose(arpeggio(at(pitch("D6")), slot, {stepTicks: 4 * STEP, order: [0, 2, 1, 3, 4, 3], octaves: 2, vel: 0.5, gate: 1.8}))]]),
      sub: s.pattern("Sub", bars, [[sub, slotNotes(roots(prog, pitch("G2")), slot, [{tick: 0, dur: slot - STEP, vel: 0.7}])]]),
      dust: s.pattern("Dust", bars, [[dust, slotNotes(at(pitch("D6")).map(tones => tones.slice(-1)), slot, [{tick: 0, dur: slot, vel: 0.5}])]]),
    };
  };
  const A = parts(PROG_A), B = parts(PROG_B);
  const clockTicks = s.pattern("Clock", LOOP, [[clock, loose(ticks(LOOP))]]);
  const tune = (name, text, vel) => s.pattern(name, LOOP, [[bell, loose(melody(text, {gate: 1.15, vel}))]]);
  const tuneA = tune("Tune A", TUNE_A, 0.65), tuneB = tune("Tune B", TUNE_B, 0.7);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: A.pad, Clock: [rest(4), place(clockTicks, 4)], "Pad filter": auto.open, Dust: A.dust}},
    {name: "A", bars: A_PART, play: {Pad: A.pad, Warm: A.warm, Sub: A.sub, Clock: clockTicks, Tune: [tuneA, tuneA], Dust: A.dust}},
    {name: "B", bars: B_PART, play: {Pad: B.pad, Warm: B.warm, Sub: B.sub, Clock: clockTicks, Box: B.box, Tune: tuneB, Dust: B.dust}},
    {name: "A again", bars: A_LAST, play: {Pad: A.pad, Warm: A.warm, Sub: A.sub, Clock: clockTicks, Box: A.box, Tune: tuneA}},
    {name: "Outro", bars: OUTRO, play: {Pad: A.pad, Dust: A.dust, "Pad filter": auto.close, Clock: [place(clockTicks, 4), rest(4)]}},
  ];
  return s.finish(sections);
}
