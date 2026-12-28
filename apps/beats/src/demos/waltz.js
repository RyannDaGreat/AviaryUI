/**
 * "Ferry Waltz": a cinematic waltz in 3/4 at 104 BPM (quarter notes), A minor turning to A major in the last section.
 * A piano plays the oom-pah-pah, a harp runs arpeggios, a soft pizzicato bass lands on beat 1, and brushed percussion
 * (shaker, rim, a low tom on the downbeat) stays light. A cello sings the first theme and a violin the second, both
 * mono synths with vibrato, glide and a slow attack, swelling in phrases through volume automation and velocity arcs.
 * A pad-less breakdown (piano and harp) leads to a long string crescendo; the finale in A major has the full orchestra,
 * brass and glockenspiel doubling the tune. The outro slows down note by note and ends on a held chord.
 *
 * Harmony (one chord per bar, 12 sixteenth steps per bar):
 *   A  theme    Am – Dm – E7 – Am – F – Dm – E7 – Am
 *   B  theme    C – G – Am – Em – F – Dm – E7 – E7
 *   breakdown   Dm – Am – F – C – Dm – Am – E7 – E7
 *   build       Am – F – C – G – Am – F – E7 – E7
 *   finale      A – D – E7 – A – F#m – D – E7 – A, then A – E – F#m – C#m – D – Bm – E7 – A
 *   outro       A – D – A – E7, then A held
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {barTicks} from "../model/time.js";
import {
  STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, humanize, crescendo, repeat, transpose, scaleVel, strum, joinBars,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 104;
const TIME_SIG = {num: 3, den: 4};
/** Ticks in one 3/4 bar (288), ticks in one beat, and sixteenth steps in one bar (12): every bar of text adds up to this. */
const WALTZ_BAR = barTicks(TIME_SIG);
const WALTZ_BEAT = WALTZ_BAR / TIME_SIG.num;
const STEPS_PER_BAR = WALTZ_BAR / STEP;

/** Section lengths in bars. The outro is 4 bars of waltz, 2 bars that slow down, and 4 bars of the held chord. */
const INTRO = 8, THEME_A = 16, THEME_B = 16, BREAKDOWN = 8, BUILD = 8, FINALE = 16, OUTRO = 10;
const OUTRO_WALTZ = 4, OUTRO_SLOW = 2, OUTRO_HELD = OUTRO - OUTRO_WALTZ - OUTRO_SLOW;
/** Bars in one chord progression. */
const PERIOD = 8;
/** Ticks a pad note runs into the next bar, so two chords overlap; ticks between the notes of a strummed chord; timing drift (ticks). */
const PAD_OVERLAP = STEP, STRUM_TICKS = 4, DRIFT = 2;
/** Ticks of the short pizzicato and of a piano "pah". */
const PIZZICATO = 70, PAH = 84;

const COLOR = {piano: PALETTE[2], harp: PALETTE[3], strings: PALETTE[5], lead: PALETTE[8], bass: PALETTE[6], brass: PALETTE[4], bell: PALETTE[9],
  perc: PALETTE[0], fx: PALETTE[9], auto: PALETTE[3]};

/**
 * Pure function. Chords from [root, quality] pairs.
 *
 * Examples:
 *     >>> chords([["A4", "min"], ["E4", "dom7"]])  // [[57, 60, 64], [52, 56, 59, 62]]
 */
const chords = list => list.map(([root, quality]) => chord(root, quality));

const PROG_A = [["A4", "min"], ["D4", "min"], ["E4", "dom7"], ["A4", "min"], ["F4", "maj"], ["D4", "min"], ["E4", "dom7"], ["A4", "min"]];
const ROOTS_A = ["A2", "D3", "E3", "A2", "F3", "D3", "E3", "A2"].map(pitch);
const PROG_B = [["C4", "maj"], ["G4", "maj"], ["A4", "min"], ["E4", "min"], ["F4", "maj"], ["D4", "min"], ["E4", "dom7"], ["E4", "dom7"]];
const ROOTS_B = ["C3", "G2", "A2", "E3", "F3", "D3", "E3", "E3"].map(pitch);
const PROG_BREAK = [["D4", "min"], ["A4", "min"], ["F4", "maj"], ["C4", "maj"], ["D4", "min"], ["A4", "min"], ["E4", "dom7"], ["E4", "dom7"]];
const ROOTS_BREAK = ["D3", "A2", "F3", "C3", "D3", "A2", "E3", "E3"].map(pitch);
const PROG_BUILD = [["A4", "min"], ["F4", "maj"], ["C4", "maj"], ["G4", "maj"], ["A4", "min"], ["F4", "maj"], ["E4", "dom7"], ["E4", "dom7"]];
const ROOTS_BUILD = ["A2", "F3", "C3", "G2", "A2", "F3", "E3", "E3"].map(pitch);
const PROG_FINALE = [["A4", "maj"], ["D4", "maj"], ["E4", "dom7"], ["A4", "maj"], ["F#4", "min"], ["D4", "maj"], ["E4", "dom7"], ["A4", "maj"],
  ["A4", "maj"], ["E4", "maj"], ["F#4", "min"], ["C#4", "min"], ["D4", "maj"], ["B3", "min"], ["E4", "dom7"], ["A4", "maj"]];
const ROOTS_FINALE = ["A2", "D3", "E3", "A2", "F#3", "D3", "E3", "A2", "A2", "E3", "F#3", "C#3", "D3", "B2", "E3", "A2"].map(pitch);
const PROG_OUTRO = [["A4", "maj"], ["D4", "maj"], ["A4", "maj"], ["E4", "dom7"]];
const ROOTS_OUTRO = ["A2", "D3", "A2", "E3"].map(pitch);
/** The held last chord: A major spread over four octaves (A E A C# E). */
const LAST_CHORD = ["A3", "E4", "A4", "C#5", "E5"].map(pitch);

/** Registers (MIDI) each voice is voiced around: piano chords low, strings above them, brass under the strings, harp on top. */
const PIANO_CENTER = pitch("C5"), STRINGS_CENTER = pitch("E5"), BRASS_CENTER = pitch("G4"), HARP_CENTER = pitch("A5");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {piano: 0.7, harp: 0.6, strings: 0.55, lead: 0.7, bass: 0.95, brass: 0.75, bell: 0.6, perc: 0.6, reverb: 0.6, echo: 0.3, master: 1.15};
/** Factors of a resting volume used by the crescendos, dips and swells. */
const SOFT = 0.45, LOUD = 1.4, REVERB_SWELL = 1.5;
/** The piano of the build grows from this fraction of its velocities to this one. */
const RISE_FROM = 0.6, RISE_TO = 1.15;
/** The lead's volume rises and falls over each four-bar phrase: one factor per bar of the phrase. */
const PHRASE_CURVE = [0.9, 1, 1.08, 0.95];
/** Velocity arcs of a phrase: lowest and highest factor (the note velocity is scaled between them, sine-shaped). */
const ARC_LOW = 0.85, ARC_HIGH = 1.1;
/** Master volume at the very end of the fade. */
const FADE_END = 0.2;
/** First gap (ticks) between the harp notes of the slowing outro arpeggio, and how much each next gap grows. */
const SLOW_FIRST_GAP = 48, SLOW_GROWTH = 1.11;

const THEME_A_TEXT = joinBars(["A5:6 C6:2 E6:4", "D6:6 C6:2 A5:4", "B5:4 G#5:4 D6:4", "A5:12", "C6:6 A5:2 F5:4", "D6:6 F6:2 A5:4", "G#5:4 B5:4 D6:4", "E6:12"], STEPS_PER_BAR);
const THEME_A_END_TEXT = joinBars(["A5:6 C6:2 E6:4", "D6:6 C6:2 A5:4", "B5:4 G#5:4 D6:4", "A5:12", "C6:6 A5:2 F5:4", "D6:6 F6:2 A5:4", "G#5:4 B5:4 D6:4", "A5:8 -:4"], STEPS_PER_BAR);
const THEME_B_TEXT = joinBars(["E6:6 G6:2 E6:4", "D6:6 B5:2 D6:4", "C6:6 E6:2 A6:4", "G6:6 E6:2 B5:4", "A6:6 F6:2 C6:4", "D6:4 F6:4 A6:4", "G#6:4 E6:4 D6:4", "B5:12"], STEPS_PER_BAR);
const BREAK_TEXT = joinBars(["A5:6 D6:6", "C6:6 E6:6", "A5:6 C6:6", "G5:6 E6:6", "F6:6 D6:6", "E6:6 C6:6", "B5:6 G#5:6", "B5:12"], STEPS_PER_BAR);
const BUILD_TEXT = joinBars(["A5:12", "C6:12", "E6:12", "D6:12", "C6:12", "F6:12", "G#6:12", "B6:12"], STEPS_PER_BAR);
const FINALE_TEXT = joinBars(["A5:6 C#6:2 E6:4", "D6:6 F#6:2 A5:4", "B5:4 G#5:4 D6:4", "C#6:4 A5:8", "C#6:6 A5:2 F#5:4", "D6:6 F#6:2 A5:4", "G#5:4 B5:4 D6:4", "E6:12",
  "E6:6 A6:2 E6:4", "G#6:6 E6:2 B5:4", "A6:6 F#6:2 C#6:4", "G#6:6 E6:2 C#6:4", "F#6:6 A6:2 D6:4", "D6:6 F#6:2 B5:4", "G#6:4 E6:4 D6:4", "A6:12"], STEPS_PER_BAR);
const OUTRO_TEXT = joinBars(["C#6:6 E6:6", "F#6:6 A5:6", "E6:6 C#6:6", "B5:12"], STEPS_PER_BAR);
const OUTRO_BELL_TEXT = joinBars(["A6:12", "-:12", "E6:12", "-:12"], STEPS_PER_BAR);

/** Brushed percussion, one bar each (12 steps): shaker on every eighth, rim on beats 2 and 3, a low tom on beat 1. */
const SHAKER_STEPS = "x.g.o.g.o.g.", RIM_STEPS = "....o...o...", TOM_STEPS = "X...........", TOM_BUILD_STEPS = "X.......x...";

/**
 * Pure function. Velocities shaped into phrase arcs: each note's velocity is scaled by a sine that rises from ARC_LOW
 * at the start of every phrase to ARC_HIGH in the middle and falls back, so the melody breathes. Velocities stay <= 1.
 *
 * Args:
 *     notes ({tick, pitch, dur, vel}[])
 *     phraseTicks (number): length of one phrase
 *
 * Examples:
 *     >>> phrased([{tick: 0, vel: 0.8}, {tick: 144, vel: 0.8}], 288).map(n => n.vel.toFixed(2))  // ["0.68", "0.88"]
 */
function phrased(notes, phraseTicks) {
  return notes.map(note => {
    const position = (note.tick % phraseTicks) / phraseTicks;
    const factor = ARC_LOW + (ARC_HIGH - ARC_LOW) * Math.sin(Math.PI * position);
    return {...note, vel: Math.min(1, note.vel * factor)};
  });
}

/**
 * Pure function. Onset ticks of a slowing run: the gaps start at `firstGap` and grow by `growth` each step.
 *
 * Examples:
 *     >>> slowingOnsets(4, 48, 1.5)  // [0, 48, 120, 228]
 */
function slowingOnsets(count, firstGap, growth) {
  const onsets = [];
  let tick = 0, gap = firstGap;
  for (let index = 0; index < count; index++) {
    onsets.push(Math.round(tick));
    tick += gap;
    gap *= growth;
  }
  return onsets;
}

/**
 * Pure function. Points of a volume curve that follows PHRASE_CURVE: one point at the start of every bar.
 *
 * Args:
 *     level (number): the resting volume
 *     bars (number)
 *
 * Examples:
 *     >>> phraseCurve(0.5, 4).map(([tick, value]) => [tick, Number(value.toFixed(2))])
 *     >>> // [[0, 0.45], [288, 0.5], [576, 0.54], [864, 0.48]]
 */
function phraseCurve(level, bars) {
  return Array.from({length: bars}, (_, bar) => [bar * WALTZ_BAR, level * PHRASE_CURVE[bar % PHRASE_CURVE.length]]);
}

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().timeSig  // {num: 3, den: 4}
 */
export function build() {
  // Mixer
  const reverb = insert("Hall reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 9000}),
    createEffect("reverb", {decay: 3.4, predelay: 0.03, damping: 5500, mix: 1})], {volume: LEVEL.reverb});
  const echo = insert("Echo", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.3, tone: 3500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.echo, sends: [[reverb, 0.2]]});
  const pianoBus = insert("Piano", COLOR.piano, [createEffect("eq", {lowCut: 70, highCut: 9000})], {volume: LEVEL.piano, pan: -0.15, sends: [[reverb, 0.3]]});
  const harpBus = insert("Harp", COLOR.harp, [createEffect("eq", {lowCut: 250})], {volume: LEVEL.harp, pan: 0.25, sends: [[reverb, 0.4], [echo, 0.15]]});
  const stringsBus = insert("Strings", COLOR.strings, [createEffect("eq", {lowCut: 120}), createEffect("chorus", {rate: 0.3, depth: 5, mix: 0.25}),
    createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.03, release: 0.3})], {volume: LEVEL.strings, sends: [[reverb, 0.35]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 150, highGain: 1}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.2})],
    {volume: LEVEL.lead, pan: 0.05, sends: [[reverb, 0.32], [echo, 0.08]]});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 35, highCut: 1500}), createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.02, release: 0.2})],
    {volume: LEVEL.bass, sends: [[reverb, 0.08]]});
  const brassBus = insert("Brass", COLOR.brass, [createEffect("eq", {lowCut: 120}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.03, release: 0.3})],
    {volume: LEVEL.brass, sends: [[reverb, 0.35]]});
  const bellBus = insert("Glockenspiel", COLOR.bell, [createEffect("eq", {lowCut: 500, highCut: 10000})], {volume: LEVEL.bell, pan: 0.3, sends: [[reverb, 0.5], [echo, 0.25]]});
  const percBus = insert("Percussion", COLOR.perc, [createEffect("eq", {lowCut: 40, highCut: 9000}), createEffect("compressor", {threshold: -22, ratio: 2.5, attack: 0.02, release: 0.2})],
    {volume: LEVEL.perc, sends: [[reverb, 0.2]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.03, release: 0.3, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, pianoBus, harpBus, stringsBus, leadBus, bassBus, brassBus, bellBus, percBus, reverb, echo];

  // Instruments
  const synth = (name, params, bus) => createChannel(name, "synth", params, {color: bus.color, mixer: bus.id});
  const fm = (name, params, bus) => createChannel(name, "fm", params, {color: bus.color, mixer: bus.id});
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const SOLO = {wave1: "saw", wave2: "triangle", oscMix: 0.3, unison: 2, spread: 8, resonance: 0.7, filterEnv: 1.5, keyTrack: 0.6, fA: 0.15, fD: 0.6, fS: 0.6,
    aD: 0.3, aS: 0.85, aR: 0.3, lfoRate: 5.2, mono: true, gain: 0.4};
  const STRING_PARAMS = {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 5, spread: 18, cutoff: 2800, resonance: 0.7, filterEnv: 0, keyTrack: 0.5,
    aA: 0.35, aD: 0.5, aS: 0.9, aR: 0.6, lfoRate: 5.5, lfoPitch: 4, gain: 0.28};
  const piano = synth("Piano", {wave1: "triangle", wave2: "sine", oscMix: 0.25, osc2Semi: 12, unison: 2, spread: 8, cutoff: 3500, resonance: 0.8, filterEnv: 0.5, keyTrack: 0.5,
    fD: 0.4, fS: 0.3, aA: 0.004, aD: 1.2, aS: 0.15, aR: 0.4, gain: 0.35}, pianoBus);
  const harp = fm("Harp", {algorithm: "pair", ratio1: 1, ratio2: 7, ratio3: 3, index2: 1.8, index3: 1, mA: 0.001, mD: 0.12, mS: 0, mR: 0.1,
    aA: 0.001, aD: 0.8, aS: 0, aR: 0.4, gain: 0.4}, harpBus);
  const strings = synth("Strings", STRING_PARAMS, stringsBus);
  const cello = synth("Cello", {...SOLO, cutoff: 1800, aA: 0.14, glide: 0.06, lfoPitch: 16}, leadBus);
  const violin = synth("Violin", {...SOLO, cutoff: 4200, aA: 0.09, glide: 0.04, lfoPitch: 22, gain: 0.35}, leadBus);
  const bass = synth("Pizzicato bass", {wave1: "triangle", wave2: "sine", oscMix: 0.5, sub: 0.3, cutoff: 700, resonance: 0.8, filterEnv: 1.5, keyTrack: 0.3, fD: 0.15, fS: 0,
    aA: 0.003, aD: 0.35, aS: 0, aR: 0.12, mono: true, gain: 0.55}, bassBus);
  const bassLong = synth("Bass (held)", {wave1: "triangle", wave2: "sine", oscMix: 0.5, sub: 0.3, cutoff: 500, resonance: 0.7, filterEnv: 0, keyTrack: 0.3,
    aA: 0.2, aD: 0.5, aS: 0.9, aR: 1.5, mono: true, gain: 0.5}, bassBus);
  const brass = synth("Brass", {wave1: "saw", wave2: "saw", osc2Detune: 6, unison: 3, spread: 15, cutoff: 700, resonance: 1.5, filterEnv: 2.5, keyTrack: 0.5,
    fA: 0.4, fD: 0.8, fS: 0.7, fR: 0.4, aA: 0.3, aD: 0.4, aS: 0.85, aR: 0.5, lfoRate: 5, lfoPitch: 5, gain: 0.3}, brassBus);
  const bell = fm("Glockenspiel", {algorithm: "parallel", ratio1: 1, ratio2: 3.5, ratio3: 5.2, index2: 3, index3: 1.5, mA: 0.001, mD: 1.2, mS: 0, mR: 1,
    aA: 0.001, aD: 2.5, aS: 0, aR: 1.5, gain: 0.4}, bellBus);
  const shaker = drum("Brushed shaker", "shaker", percBus, {cutoff: 8000});
  const rim = drum("Rim", "rim", percBus, {gain: 0.5});
  const tom = drum("Low tom", "tom-low", percBus, {tune: -4});
  const kick = drum("Soft kick", "kick-lofi", percBus, {gain: 0.6});
  const channels = [piano, harp, strings, cello, violin, bass, bassLong, brass, bell, shaker, rim, tom, kick];

  // The accompaniment of each progression: piano waltz, harp, string pad, pizzicato bass and brass
  const accompaniment = (name, list, roots) => {
    const voiced = voiceLead(chords(list), PIANO_CENTER), bars = list.length;
    const oom = slotNotes(roots.map(root => root + 12), WALTZ_BAR, [{tick: 0, dur: PAH, vel: 0.7}]);
    const pah = slotNotes(voiced, WALTZ_BAR, [{tick: WALTZ_BEAT, dur: PAH, vel: 0.45}, {tick: 2 * WALTZ_BEAT, dur: PAH, vel: 0.38}]);
    const waltz = humanize(strum([...oom, ...pah], STRUM_TICKS), {seed: 1, vel: 0.06, timing: DRIFT});
    const harpSets = voiceLead(chords(list), HARP_CENTER);
    const pad = (center, vel) => slotNotes(voiceLead(chords(list), center), WALTZ_BAR, [{tick: 0, dur: WALTZ_BAR + PAD_OVERLAP, vel}]);
    return {
      piano: pattern(`Piano ${name}`, bars, COLOR.piano, [[piano, waltz]], WALTZ_BAR),
      pianoSoft: pattern(`Piano ${name} (soft)`, bars, COLOR.piano, [[piano, scaleVel(waltz, 0.7)]], WALTZ_BAR),
      harp: pattern(`Harp ${name}`, bars, COLOR.harp, [[harp, humanize(arpeggio(harpSets, WALTZ_BAR, {stepTicks: STEP * 2, order: [0, 1, 2, 3, 4, 3], octaves: 2, vel: 0.55, gate: 2}), {seed: 2, vel: 0.07})]], WALTZ_BAR),
      strings: pattern(`Strings ${name}`, bars, COLOR.strings, [[strings, humanize(phrased(pad(STRINGS_CENTER, 0.65), PERIOD / 2 * WALTZ_BAR), {seed: 3, vel: 0.04})]], WALTZ_BAR),
      stringsSoft: pattern(`Strings ${name} (soft)`, bars, COLOR.strings, [[strings, scaleVel(pad(STRINGS_CENTER, 0.65), 0.7)]], WALTZ_BAR),
      bass: pattern(`Bass ${name}`, bars, COLOR.bass, [[bass, humanize(slotNotes(roots, WALTZ_BAR, [{tick: 0, dur: PIZZICATO, vel: 0.8}, {tick: 2 * WALTZ_BEAT, dur: PIZZICATO, vel: 0.5, semis: 7}]), {seed: 4, vel: 0.05, timing: DRIFT})]], WALTZ_BAR),
      pianoRise: pattern(`Piano ${name} (crescendo)`, bars, COLOR.piano, [[piano, crescendo(waltz, RISE_FROM, RISE_TO)]], WALTZ_BAR),
      brass: pattern(`Brass ${name}`, bars, COLOR.brass, [[brass, slotNotes(voiceLead(chords(list), BRASS_CENTER), WALTZ_BAR, [{tick: 0, dur: WALTZ_BAR + PAD_OVERLAP, vel: 0.6}])]], WALTZ_BAR),
    };
  };
  const A = accompaniment("A", PROG_A, ROOTS_A), B = accompaniment("B", PROG_B, ROOTS_B), BRK = accompaniment("breakdown", PROG_BREAK, ROOTS_BREAK);
  const BLD = accompaniment("build", PROG_BUILD, ROOTS_BUILD);
  const A_LATE = accompaniment("A (second half)", PROG_A.slice(PERIOD / 2), ROOTS_A.slice(PERIOD / 2));
  const BLD_LATE = accompaniment("build (second half)", PROG_BUILD.slice(PERIOD / 2), ROOTS_BUILD.slice(PERIOD / 2));
  const FIN1 = accompaniment("finale 1", PROG_FINALE.slice(0, PERIOD), ROOTS_FINALE.slice(0, PERIOD));
  const FIN2 = accompaniment("finale 2", PROG_FINALE.slice(PERIOD), ROOTS_FINALE.slice(PERIOD));
  const OUT = accompaniment("outro", PROG_OUTRO, ROOTS_OUTRO);

  // Melodies: phrases of four bars get a velocity arc
  const PHRASE = PERIOD / 2 * WALTZ_BAR;
  const tune = (text, vel, seed) => humanize(phrased(melody(text, {gate: 1.02, vel}), PHRASE), {seed, vel: 0.05, timing: DRIFT});
  const celloA = pattern("Cello theme A", PERIOD, COLOR.lead, [[cello, tune(THEME_A_TEXT, 0.7, 10)]], WALTZ_BAR);
  const celloAEnd = pattern("Cello theme A (end)", PERIOD, COLOR.lead, [[cello, tune(THEME_A_END_TEXT, 0.7, 11)]], WALTZ_BAR);
  const violinB = pattern("Violin theme B", PERIOD, COLOR.lead, [[violin, tune(THEME_B_TEXT, 0.72, 12)]], WALTZ_BAR);
  const violinAHigh = pattern("Violin theme A (octave)", PERIOD, COLOR.lead, [[violin, scaleVel(transpose(tune(THEME_A_END_TEXT, 0.7, 13), 12), 0.7)]], WALTZ_BAR);
  const pianoBreak = pattern("Piano breakdown melody", BREAKDOWN, COLOR.piano, [[piano, humanize(melody(BREAK_TEXT, {gate: 1.1, vel: 0.6}), {seed: 14, vel: 0.06, timing: DRIFT})],
    [piano, slotNotes(voiceLead(chords(PROG_BREAK), PIANO_CENTER), WALTZ_BAR, [{tick: 0, dur: WALTZ_BAR, vel: 0.3}])]], WALTZ_BAR);
  const violinBuild = pattern("Violin build", BUILD, COLOR.lead, [[violin, crescendo(humanize(melody(BUILD_TEXT, {gate: 1.02, vel: 0.7}), {seed: 15, vel: 0.04}), 0.6, 1.1)]], WALTZ_BAR);
  const finaleTune = (center, seed) => humanize(phrased(transpose(melody(FINALE_TEXT, {gate: 1.02, vel: 0.85}), center), PHRASE), {seed, vel: 0.04, timing: DRIFT});
  const violinFinale = pattern("Violin finale", FINALE, COLOR.lead, [[violin, finaleTune(0, 16)]], WALTZ_BAR);
  const celloFinale = pattern("Cello finale", FINALE, COLOR.lead, [[cello, scaleVel(finaleTune(-12, 17), 0.8)]], WALTZ_BAR);
  const bellFinale = pattern("Glockenspiel finale", FINALE, COLOR.bell, [[bell, scaleVel(finaleTune(12, 18), 0.5)]], WALTZ_BAR);
  const violinOutro = pattern("Violin outro", OUTRO_WALTZ, COLOR.lead, [[violin, humanize(melody(OUTRO_TEXT, {gate: 1.02, vel: 0.55}), {seed: 19, vel: 0.05})]], WALTZ_BAR);
  const bellOutro = pattern("Glockenspiel outro", OUTRO_HELD, COLOR.bell, [[bell, melody(OUTRO_BELL_TEXT, {gate: 1.5, vel: 0.55})]], WALTZ_BAR);

  // Percussion
  const loose = (notes, seed) => humanize(notes, {seed, vel: 0.1, timing: DRIFT});
  const brushes = pattern("Brushes", 1, COLOR.perc, [[shaker, loose(hits(SHAKER_STEPS), 20)]], WALTZ_BAR);
  const brushesRim = pattern("Brushes + rim", 1, COLOR.perc, [[shaker, loose(hits(SHAKER_STEPS), 21)], [rim, loose(scaleVel(hits(RIM_STEPS), 0.6), 22)]], WALTZ_BAR);
  const withTom = pattern("Brushes + tom", 1, COLOR.perc, [[shaker, loose(hits(SHAKER_STEPS), 23)], [rim, loose(scaleVel(hits(RIM_STEPS), 0.6), 24)], [tom, loose(scaleVel(hits(TOM_STEPS), 0.5), 25)]], WALTZ_BAR);
  const buildDrums = pattern("Tom build", BUILD, COLOR.perc, [[tom, crescendo(repeat(hits(TOM_BUILD_STEPS), BUILD, WALTZ_BAR), 0.35, 1)],
    [shaker, loose(repeat(hits(SHAKER_STEPS), BUILD, WALTZ_BAR), 26)], [rim, loose(scaleVel(repeat(hits(RIM_STEPS), BUILD, WALTZ_BAR), 0.6), 27)]], WALTZ_BAR);
  const finaleDrums = pattern("Finale drums", 1, COLOR.perc, [[shaker, loose(hits(SHAKER_STEPS), 28)], [rim, loose(scaleVel(hits(RIM_STEPS), 0.7), 29)],
    [tom, hits(TOM_STEPS)], [kick, scaleVel(hits(TOM_STEPS), 0.8)]], WALTZ_BAR);

  // Outro: the arpeggio slows down, then one held chord
  const slowTones = [57, 64, 69, 73, 76, 73, 69, 64];
  const slowHarp = pattern("Harp (slowing)", OUTRO_SLOW, COLOR.harp, [[harp, slowingOnsets(slowTones.length, SLOW_FIRST_GAP, SLOW_GROWTH).map((tick, index) =>
    ({tick, pitch: slowTones[index], dur: 4 * STEP, vel: 0.5 - index * 0.02}))]], WALTZ_BAR);
  const slowPiano = pattern("Piano (slowing)", OUTRO_SLOW, COLOR.piano, [[piano, [{tick: 0, pitch: pitch("A3"), dur: 2 * WALTZ_BEAT, vel: 0.45},
    {tick: WALTZ_BAR, pitch: pitch("E4"), dur: 2 * WALTZ_BEAT, vel: 0.35}]]], WALTZ_BAR);
  const heldPiano = pattern("Piano (held chord)", OUTRO_HELD, COLOR.piano, [[piano, strum(LAST_CHORD.map(tone => ({tick: 0, pitch: tone, dur: OUTRO_HELD * WALTZ_BAR, vel: 0.55})), 2 * STRUM_TICKS)]], WALTZ_BAR);
  const heldStrings = pattern("Strings (held chord)", OUTRO_HELD, COLOR.strings, [[strings, LAST_CHORD.slice(0, 4).map(tone => ({tick: 0, pitch: tone, dur: OUTRO_HELD * WALTZ_BAR, vel: 0.5}))]], WALTZ_BAR);
  const heldHarp = pattern("Harp (held chord)", OUTRO_HELD, COLOR.harp, [[harp, humanize(LAST_CHORD.map((tone, index) => ({tick: index * STEP, pitch: tone + 12, dur: 4 * STEP, vel: 0.5})), {seed: 30, vel: 0.04})]], WALTZ_BAR);
  const heldBass = pattern("Bass (held chord)", OUTRO_HELD, COLOR.bass, [[bassLong, [{tick: 0, pitch: pitch("A2"), dur: OUTRO_HELD * WALTZ_BAR, vel: 0.6}]]], WALTZ_BAR);
  const stringsOutro = pattern("Strings outro", OUTRO_WALTZ + OUTRO_SLOW, COLOR.strings, [[strings, slotNotes(voiceLead(chords([...PROG_OUTRO, ["A4", "maj"], ["A4", "maj"]]), STRINGS_CENTER), WALTZ_BAR,
    [{tick: 0, dur: WALTZ_BAR + PAD_OVERLAP, vel: 0.5}])]], WALTZ_BAR);

  // Automation: every curve ends where the next section expects the parameter
  const stringsVolume = param(stringsBus, "volume"), reverbVolume = param(reverb, "volume");
  const auto = {
    stringsIn: automation("Strings fade in", COLOR.auto, stringsVolume, [[0, 0], [PERIOD / 2 * WALTZ_BAR, LEVEL.strings]]),
    leadA: automation("Cello phrasing", COLOR.auto, param(leadBus, "volume"), phraseCurve(LEVEL.lead, THEME_A)),
    leadB: automation("Violin phrasing", COLOR.auto, param(leadBus, "volume"), phraseCurve(LEVEL.lead, THEME_B)),
    stringsDip: automation("Strings drop out", COLOR.auto, stringsVolume, [[0, LEVEL.strings], [WALTZ_BAR, LEVEL.strings * SOFT]]),
    reverbBloom: automation("Reverb blooms", COLOR.auto, reverbVolume, [[0, LEVEL.reverb], [BREAKDOWN * WALTZ_BAR / 2, LEVEL.reverb * REVERB_SWELL], [BREAKDOWN * WALTZ_BAR, LEVEL.reverb]]),
    stringsRise: automation("Strings crescendo", COLOR.auto, stringsVolume, [[0, LEVEL.strings * SOFT], [BUILD * WALTZ_BAR, LEVEL.strings * LOUD]]),
    brassIn: automation("Brass swell", COLOR.auto, param(brassBus, "volume"), [[0, 0], [PERIOD / 2 * WALTZ_BAR, LEVEL.brass]]),
    percRise: automation("Percussion crescendo", COLOR.auto, param(percBus, "volume"), [[0, LEVEL.perc * SOFT], [BUILD * WALTZ_BAR, LEVEL.perc * LOUD]]),
    leadFinale: automation("Lead phrasing (finale)", COLOR.auto, param(leadBus, "volume"), phraseCurve(LEVEL.lead * LOUD, FINALE)),
    stringsOut: automation("Strings fade", COLOR.auto, stringsVolume, [[0, LEVEL.strings * LOUD], [OUTRO * WALTZ_BAR, LEVEL.strings * SOFT]]),
    reverbOut: automation("Reverb widens", COLOR.auto, reverbVolume, [[0, LEVEL.reverb], [OUTRO * WALTZ_BAR, LEVEL.reverb * REVERB_SWELL]]),
    masterFade: automation("Master fade", COLOR.auto, param(master, "volume"), [[0, LEVEL.master], [(OUTRO_WALTZ + OUTRO_SLOW) * WALTZ_BAR, LEVEL.master], [OUTRO * WALTZ_BAR, FADE_END]]),
  };

  // Arrangement
  const rows = [["Piano", COLOR.piano], ["Harp", COLOR.harp], ["Strings", COLOR.strings], ["Cello", COLOR.lead], ["Violin", COLOR.lead], ["Bass", COLOR.bass], ["Brass", COLOR.brass],
    ["Glockenspiel", COLOR.bell], ["Percussion", COLOR.perc], ["Strings volume", COLOR.auto], ["Lead volume", COLOR.auto], ["Brass volume", COLOR.auto],
    ["Percussion volume", COLOR.auto], ["Reverb volume", COLOR.auto], ["Master volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {Piano: A.pianoSoft, Harp: [rest(PERIOD / 2), A_LATE.harp], Strings: [rest(PERIOD / 2), A_LATE.stringsSoft],
      "Strings volume": [rest(PERIOD / 2), place(auto.stringsIn, PERIOD / 2)]}},
    {name: "Theme A", bars: THEME_A, play: {Piano: [A.piano, A.piano], Harp: [rest(PERIOD), A.harp], Strings: [A.stringsSoft, A.strings], Cello: [celloA, celloAEnd], Bass: [A.bass, A.bass],
      Percussion: [place(brushes, PERIOD), place(brushesRim, PERIOD)], "Lead volume": auto.leadA}},
    {name: "Theme B", bars: THEME_B, play: {Piano: [B.piano, A.piano], Harp: [B.harp, A.harp], Strings: [B.strings, A.strings], Violin: [violinB, violinAHigh], Cello: [rest(PERIOD), celloAEnd],
      Bass: [B.bass, A.bass], Percussion: [place(brushesRim, PERIOD), place(withTom, PERIOD)], "Lead volume": auto.leadB}},
    {name: "Breakdown", bars: BREAKDOWN, play: {Piano: pianoBreak, Harp: BRK.harp, Strings: BRK.stringsSoft, "Strings volume": auto.stringsDip, "Reverb volume": auto.reverbBloom}},
    {name: "Build", bars: BUILD, play: {Piano: BLD.pianoRise, Harp: BLD.harp, Strings: BLD.strings, Violin: violinBuild, Bass: BLD.bass, Brass: [rest(PERIOD / 2), BLD_LATE.brass],
      Percussion: buildDrums, "Strings volume": auto.stringsRise, "Brass volume": [rest(PERIOD / 2), place(auto.brassIn, PERIOD / 2)], "Percussion volume": auto.percRise}},
    {name: "Finale", bars: FINALE, play: {Piano: [FIN1.piano, FIN2.piano], Harp: [FIN1.harp, FIN2.harp], Strings: [FIN1.strings, FIN2.strings], Violin: violinFinale, Cello: celloFinale,
      Bass: [FIN1.bass, FIN2.bass], Brass: [FIN1.brass, FIN2.brass], Glockenspiel: bellFinale, Percussion: finaleDrums, "Lead volume": auto.leadFinale}},
    {name: "Outro", bars: OUTRO, play: {Piano: [OUT.piano, slowPiano, heldPiano], Harp: [OUT.harp, slowHarp, heldHarp], Strings: [stringsOutro, heldStrings], Violin: [violinOutro],
      Bass: [OUT.bass, rest(OUTRO_SLOW), heldBass], Glockenspiel: [rest(OUTRO_WALTZ + OUTRO_SLOW), bellOutro], "Strings volume": auto.stringsOut, "Reverb volume": auto.reverbOut,
      "Master volume": auto.masterFade}},
  ];
  return buildProject({name: "Ferry Waltz", bpm: BPM, swing: 0, timeSig: TIME_SIG, channels, mixer, arrangement: arrange(sections, rows, WALTZ_BAR)});
}
