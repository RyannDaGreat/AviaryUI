/**
 * "Slow Tide": ocean, day. E major in 6/8 at 72 BPM (quarter notes): the sea rolls. An electric piano runs eighth-note arpeggios that
 * rise and fall like swell, strings breathe in and out every two bars (volume automation), a flute sings the tune and a glass bell and a
 * music box answer high above it in the B part. Underneath: a deep sub on the roots and a soft kick on the two big beats with a light
 * shaker. A thin breakdown (pad and arpeggio) leads back to the intro; the last eight bars are the intro again (pad filter closing to
 * where the intro opens from), so the loop has no seam.
 *
 * Harmony (one chord per bar): A = Emaj9 - C#m7 - Amaj7 - Badd9 - Emaj9 - G#m7 - Amaj9 - B7sus4; B = C#m9 - Amaj7 - Emaj9 - Badd9 - C#m7 - F#m7 - Amaj7 - B7sus4.
 */
import {
  SongBuilder, STEP, pitch, hits, melody, slotNotes, arpeggio, humanize, strum, scaleVel, transpose, joinBars,
  voicings, roots, holds, param, automation, rest, place, barTicks,
} from "../lib.mjs";

export const META = {id: "slow-tide", title: "Slow Tide", theme: "ocean", pool: "day"};
export const BPM = 72;
const TIME_SIG = {num: 6, den: 8};
/** Sixteenth steps in one 6/8 bar: every melody bar adds up to this. */
const STEPS_PER_BAR = barTicks(TIME_SIG) / STEP;
const INTRO = 8, A_PART = 16, B_PART = 16, A_LAST = 16, BREAKDOWN = 8, OUTRO = 8, LOOP = 8;
const DRIFT = 3;
/** Chords in half a progression: a layer that enters at bar 5 plays the second half of the progression. */
const HALF_PROG = 4;

const PROG_A = [["E", "maj9"], ["C#", "min7"], ["A", "maj7"], ["B", "add9"], ["E", "maj9"], ["G#", "min7"], ["A", "maj9"], ["B", "7sus4"]];
const PROG_B = [["C#", "min9"], ["A", "maj7"], ["E", "maj9"], ["B", "add9"], ["C#", "min7"], ["F#", "min7"], ["A", "maj7"], ["B", "7sus4"]];
const TUNE_A = joinBars(["G#5:4 B5:4 E6:4", "C#6:6 B5:2 G#5:4", "A5:4 C#6:4 E6:4", "D#6:6 C#6:2 B5:4", "G#5:4 B5:4 E6:2 F#6:2", "G#6:6 F#6:2 D#6:4", "E6:4 C#6:4 B5:2 A5:2", "E6:4 F#6:4 B5:4"], STEPS_PER_BAR);
const TUNE_B = joinBars(["E6:6 G#6:2 B6:4", "A6:4 E6:4 C#6:4", "B5:4 E6:4 G#6:4", "F#6:6 D#6:2 B5:4", "C#6:4 E6:4 G#6:4", "A6:6 F#6:2 C#6:4", "C#6:4 E6:4 A6:4", "B6:6 A6:2 F#6:4"], STEPS_PER_BAR);

const LEVEL = {keys: 0.6, strings: 0.8, pad: 0.4, box: 0.5, bell: 0.65, flute: 0.8, sub: 0.5, kick: 0.45, shaker: 0.4, reverb: 0.65, delay: 0.4};
const PAD_CLOSED = 1800, PAD_OPEN = 20000;
/** The strings swell: volume factor at the trough and the crest of each two-bar wave. */
const SWELL_LOW = 0.6, SWELL_HIGH = 1.1, SWELL_BARS = 2;

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, timeSig: TIME_SIG, reverb: {decay: 5, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.4, volume: LEVEL.delay}});
  const kickBus = s.bus("Kick", {volume: LEVEL.kick, lowCut: 35});
  const shakerBus = s.bus("Shaker", {volume: LEVEL.shaker, highCut: 9000, pan: 0.15, reverb: 0.2});
  const subBus = s.bus("Sub", {volume: LEVEL.sub, lowCut: 28, highCut: 400, comp: {threshold: -20}});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 100, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.18, depth: 7, mix: 0.35}, pump: kickBus, reverb: 0.4});
  const stringsBus = s.bus("Strings", {volume: LEVEL.strings, pan: 0.2, lowCut: 200, reverb: 0.45});
  const keysBus = s.bus("Keys", {volume: LEVEL.keys, pan: -0.15, lowCut: 150, highCut: 7000, chorus: {rate: 0.4, depth: 6, mix: 0.3}, reverb: 0.35, delay: 0.2});
  const boxBus = s.bus("Music box", {volume: LEVEL.box, pan: 0.2, lowCut: 400, delay: 0.4, reverb: 0.45});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: -0.1, lowCut: 400, delay: 0.4, reverb: 0.5});
  const fluteBus = s.bus("Flute", {volume: LEVEL.flute, lowCut: 250, comp: {threshold: -24}, delay: 0.25, reverb: 0.4});

  const pad = s.surge("Pad", "Pads/Ghost Pad", padBus);
  const strings = s.surge("Strings", "Polysynths/Juno-60 Strings", stringsBus);
  const keys = s.surge("Keys", "Keys/Soft Suitcase", keysBus);
  const box = s.surge("Box", "Plucks/Magic Music Box", boxBus);
  const bell = s.surge("Bell", "Plucks/Fantasy Bell", bellBus);
  const flute = s.surge("Tune", "Winds/Dreamy Flute", fluteBus, {gain: 1});
  const sub = s.surge("Sub", "Basses/Sub 4", subBus);
  const kick = s.drum("Soft kick", "kick-lofi", kickBus, {gain: 0.6});
  const shaker = s.drum("Shaker", "shaker", shakerBus, {cutoff: 7500});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const parts = prog => {
    const bar = s.bar, bars = prog.length, at = center => voicings(prog, center);
    return {
      pad: s.pattern("Pad", bars, [[pad, loose(holds(at(pitch("D5")), bar, 0.65))]]),
      strings: s.pattern("Strings", bars, [[strings, holds(at(pitch("G5")), bar, 0.7)]]),
      keys: s.pattern("Keys", bars, [[keys, loose(arpeggio(at(pitch("C5")), bar, {stepTicks: 2 * STEP, order: [0, 1, 2, 3, 2, 1], octaves: 2, vel: 0.65, gate: 1.5}))]]),
      keysHigh: s.pattern("Keys high", bars, [[keys, loose(arpeggio(at(pitch("A5")), bar, {stepTicks: 2 * STEP, order: [0, 1, 2, 3, 4, 2], octaves: 2, vel: 0.55, gate: 1.5}))]]),
      box: s.pattern("Box", bars, [[box, loose(arpeggio(at(pitch("D6")), bar, {stepTicks: 2 * STEP, order: [0, 2, 4, 3, 1, 2], octaves: 2, vel: 0.5, gate: 1.4}))]]),
      sub: s.pattern("Sub", bars, [[sub, loose(slotNotes(roots(prog, pitch("E2")), bar, [{tick: 0, dur: 8 * STEP, vel: 0.75}, {tick: 6 * STEP, dur: 4 * STEP, vel: 0.5}]))]]),
    };
  };
  const A = parts(PROG_A), B = parts(PROG_B), A_LATE = parts(PROG_A.slice(HALF_PROG));
  const tune = (name, instrument, text, vel, offset = 0) => s.pattern(name, LOOP, [[instrument, loose(transpose(melody(text, {gate: 0.97, vel}), offset))]]);
  const fluteA = tune("Tune A", flute, TUNE_A, 0.72), fluteB = tune("Tune B", flute, TUNE_B, 0.78);
  const bellA = tune("Bell A", bell, TUNE_A, 0.45, 12), bellB = tune("Bell B", bell, TUNE_B, 0.5, 12);
  const beat = s.pattern("Beat", 1, [[kick, humanize(hits("x.....o....."), {seed: 90, vel: 0.05})], [shaker, humanize(hits("o.g.o.g.o.g."), {seed: 91, vel: 0.1})]]);
  const beatLight = s.pattern("Beat light", 1, [[shaker, humanize(hits("g.g.g.g.g.g."), {seed: 92, vel: 0.1})]]);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const stringsVolume = param(stringsBus, "volume");
  const waves = bars => automation("Strings swell", "#4aa6d6", stringsVolume,
    Array.from({length: bars / SWELL_BARS * 2 + 1}, (_, index) => [index * SWELL_BARS * s.bar / 2, LEVEL.strings * (index % 2 ? SWELL_HIGH : SWELL_LOW)]));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
    swell16: waves(16), swell8: waves(8),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: A.pad, Keys: [rest(4), A_LATE.keys], "Pad filter": auto.open, Beat: [rest(4), place(beatLight, 4)]}},
    {name: "A", bars: A_PART, play: {Pad: A.pad, Strings: A.strings, "Strings volume": auto.swell16, Keys: A.keys, Sub: A.sub, Beat: beat, Tune: [fluteA, fluteA]}},
    {name: "B", bars: B_PART, play: {Pad: B.pad, Strings: B.strings, "Strings volume": auto.swell16, Keys: B.keysHigh, Sub: B.sub, Beat: beat, Tune: [fluteB, fluteB], Bell: [bellB, bellB], Box: B.box}},
    {name: "A again", bars: A_LAST, play: {Pad: A.pad, Strings: A.strings, "Strings volume": auto.swell16, Keys: A.keys, Sub: A.sub, Beat: beat, Tune: [fluteA, fluteA], Bell: [bellA, bellA], Box: A.box}},
    {name: "Breakdown", bars: BREAKDOWN, play: {Pad: B.pad, Keys: B.keysHigh, Strings: B.strings, "Strings volume": auto.swell8, Box: B.box, Beat: [rest(4), place(beatLight, 4)]}},
    {name: "Outro", bars: OUTRO, play: {Pad: A.pad, Keys: [place(A.keys, 6), rest(2)], "Pad filter": auto.close, Beat: [place(beatLight, 4), rest(4)]}},
  ];
  return s.finish(sections);
}
