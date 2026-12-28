/**
 * "Dandelion Wind": meadow, day. A light country waltz in F major, 3/4 at 108 BPM. A guitar pluck plays root on beat 1 and chord on beats
 * 2 and 3 (oom-pah-pah), a round bass leans on the roots, brushed shaker keeps the sway; a flute sings the tune, a glass bell doubles it
 * an octave up in the second round and the B part rises into a string pad. A short breakdown strips to music box and pad. The last eight
 * bars are the intro again (pad filter closing back to where the intro opens from), so the loop has no seam.
 *
 * Harmony (one chord per bar): A = F - Dm - Bb - C - F - Am - Bb - C7; B = Gm - C - F - Dm - Bb - Am - Gm7 - C7sus4.
 */
import {
  SongBuilder, STEP, pitch, hits, melody, slotNotes, arpeggio, humanize, strum, scaleVel, transpose, joinBars,
  voicings, roots, holds, param, automation, rest, place, barTicks,
} from "../lib.mjs";

export const META = {id: "dandelion-wind", title: "Dandelion Wind", theme: "meadow", pool: "day"};
export const BPM = 108;
const TIME_SIG = {num: 3, den: 4};
/** Sixteenth steps in one 3/4 bar: every melody bar adds up to this. */
const STEPS_PER_BAR = barTicks(TIME_SIG) / STEP;
const INTRO = 8, A_PART = 16, B_PART = 16, A_LAST = 16, BREAKDOWN = 8, B_LAST = 16, OUTRO = 8, LOOP = 8;
const DRIFT = 2, STRUM = 4;
/** Chords in half a progression: a layer that enters at bar 5 plays the second half of the progression. */
const HALF_PROG = 4;

const PROG_A = [["F", "maj"], ["D", "min"], ["Bb", "maj"], ["C", "maj"], ["F", "maj"], ["A", "min"], ["Bb", "maj"], ["C", "dom7"]];
const PROG_B = [["G", "min"], ["C", "maj"], ["F", "maj"], ["D", "min"], ["Bb", "maj"], ["A", "min"], ["G", "min7"], ["C", "7sus4"]];
const TUNE_A = joinBars(["A5:4 C6:4 F6:4", "D6:6 C6:2 A5:4", "Bb5:4 D6:4 F6:4", "E6:6 D6:2 C6:4", "A5:4 C6:4 F6:2 G6:2", "A6:6 G6:2 E6:4", "F6:4 D6:4 Bb5:4", "G5:4 Bb5:4 C6:4"], STEPS_PER_BAR);
const TUNE_B = joinBars(["G5:4 Bb5:4 D6:4", "E6:6 G6:2 E6:4", "F6:4 A6:4 F6:4", "D6:6 F6:2 A6:4", "Bb6:6 A6:2 F6:4", "E6:4 A6:4 G6:4", "F6:6 D6:2 Bb5:4", "F6:4 E6:4 C6:4"], STEPS_PER_BAR);

const LEVEL = {guitar: 0.6, bass: 0.5, pad: 0.4, strings: 0.8, box: 0.55, bell: 0.65, flute: 0.8, shaker: 0.45, reverb: 0.55, delay: 0.35};
const PAD_CLOSED = 2000, PAD_OPEN = 20000;

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, timeSig: TIME_SIG, reverb: {decay: 3.2, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.35, volume: LEVEL.delay}});
  const bassBus = s.bus("Bass", {volume: LEVEL.bass, lowCut: 30, highCut: 1500, comp: {threshold: -22}});
  const guitarBus = s.bus("Guitar", {volume: LEVEL.guitar, pan: -0.2, lowCut: 160, reverb: 0.25, delay: 0.1});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 100, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.2, depth: 6, mix: 0.3}, reverb: 0.35});
  const stringsBus = s.bus("Strings", {volume: LEVEL.strings, pan: 0.2, lowCut: 200, reverb: 0.4});
  const boxBus = s.bus("Music box", {volume: LEVEL.box, pan: 0.15, lowCut: 400, delay: 0.4, reverb: 0.4});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: -0.1, lowCut: 400, delay: 0.35, reverb: 0.45});
  const fluteBus = s.bus("Flute", {volume: LEVEL.flute, lowCut: 250, comp: {threshold: -24}, delay: 0.2, reverb: 0.35});
  const shakerBus = s.bus("Brushes", {volume: LEVEL.shaker, highCut: 9000, pan: 0.1, reverb: 0.15});

  const guitar = s.surge("Guitar", "Plucks/Guitar", guitarBus);
  const pad = s.surge("Pad", "Pads/MKS-70 Warm Pad", padBus);
  const strings = s.surge("Strings", "Polysynths/Juno-60 Strings", stringsBus);
  const box = s.surge("Box", "Plucks/Magic Music Box", boxBus);
  const bell = s.surge("Bell", "Plucks/Fantasy Bell", bellBus);
  const flute = s.surge("Tune", "Winds/Dreamy Flute", fluteBus, {gain: 1});
  const bass = s.surge("Bass", "Basses/Smoothie", bassBus);
  const shaker = s.drum("Shaker", "shaker", shakerBus, {cutoff: 7500});
  const rim = s.drum("Rim", "rim", shakerBus, {gain: 0.4});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const parts = prog => {
    const bar = s.bar, bars = prog.length, at = center => voicings(prog, center);
    const rootNotes = roots(prog, pitch("D3"));
    const oomPah = [...slotNotes(rootNotes, bar, [{tick: 0, dur: 3 * STEP, vel: 0.8}]),
      ...slotNotes(at(pitch("C5")), bar, hits("....x...x...", {dur: 3 * STEP}).map(hit => ({...hit, vel: hit.vel * 0.7})))];
    return {
      guitar: s.pattern("Guitar", bars, [[guitar, loose(strum(oomPah, STRUM))]]),
      guitarRoll: s.pattern("Guitar roll", bars, [[guitar, loose(arpeggio(at(pitch("A5")), bar, {stepTicks: 2 * STEP, order: [0, 1, 2, 1, 2, 3], octaves: 2, vel: 0.6, gate: 1.4}))]]),
      pad: s.pattern("Pad", bars, [[pad, loose(holds(at(pitch("C5")), bar, 0.65))]]),
      strings: s.pattern("Strings", bars, [[strings, holds(at(pitch("G5")), bar, 0.7)]]),
      box: s.pattern("Box", bars, [[box, loose(arpeggio(at(pitch("D6")), bar, {stepTicks: 2 * STEP, order: [0, 2, 1, 3, 2, 1], octaves: 2, vel: 0.55, gate: 1.4}))]]),
      bass: s.pattern("Bass", bars, [[bass, loose([...slotNotes(rootNotes, bar, [{tick: 0, dur: 5 * STEP, vel: 0.8}]), ...slotNotes(rootNotes.map(root => root + 7), bar, [{tick: 2 * 4 * STEP, dur: 2 * STEP, vel: 0.45}])])]]),
    };
  };
  const A = parts(PROG_A), B = parts(PROG_B), B_LATE = parts(PROG_B.slice(HALF_PROG));
  const tune = (name, instrument, text, vel, offset = 0) => s.pattern(name, LOOP, [[instrument, loose(transpose(melody(text, {gate: 0.97, vel}), offset))]]);
  const fluteA = tune("Tune A", flute, TUNE_A, 0.72), fluteB = tune("Tune B", flute, TUNE_B, 0.78);
  const bellA = tune("Bell A", bell, TUNE_A, 0.45, 12), bellB = tune("Bell B", bell, TUNE_B, 0.5, 12);
  const brushes = s.pattern("Brushes", 1, [[shaker, humanize(hits("x.g.o.g.o.g."), {seed: 90, vel: 0.1})], [rim, humanize(hits("....o...o..."), {seed: 91, vel: 0.1})]]);
  const brushesLight = s.pattern("Brushes light", 1, [[shaker, humanize(hits("o.g.g.g.g.g."), {seed: 92, vel: 0.1})]]);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: A.pad, Guitar: A.guitarRoll, "Pad filter": auto.open, Brushes: [rest(4), place(brushesLight, 4)]}},
    {name: "A", bars: A_PART, play: {Pad: A.pad, Guitar: A.guitar, Bass: A.bass, Brushes: brushes, Tune: [fluteA, fluteA], Box: [rest(8), A.box]}},
    {name: "B", bars: B_PART, play: {Pad: B.pad, Strings: B.strings, Guitar: B.guitar, Bass: B.bass, Brushes: brushes, Tune: [fluteB, fluteB], Bell: [bellB, bellB]}},
    {name: "A again", bars: A_LAST, play: {Pad: A.pad, Strings: A.strings, Guitar: A.guitar, Bass: A.bass, Brushes: brushes, Tune: [fluteA, fluteA], Bell: [bellA, bellA], Box: A.box}},
    {name: "Breakdown", bars: BREAKDOWN, play: {Pad: B.pad, Box: B.box, Guitar: B.guitarRoll, Strings: B.strings, Bass: [rest(4), B_LATE.bass]}},
    {name: "B again", bars: B_LAST, play: {Pad: B.pad, Strings: B.strings, Guitar: B.guitar, Bass: B.bass, Brushes: brushes, Tune: [fluteB, fluteB], Bell: [bellB, bellB], Box: B.box}},
    {name: "Outro", bars: OUTRO, play: {Pad: A.pad, Guitar: A.guitarRoll, "Pad filter": auto.close, Brushes: [place(brushesLight, 4), rest(4)]}},
  ];
  return s.finish(sections);
}
