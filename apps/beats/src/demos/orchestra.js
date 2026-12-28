/**
 * "Last Stand": orchestral trailer music in D minor at 90 BPM that ends in E major. A quiet piano line and
 * a wind bed open the song; strings swell in, a staccato string ostinato (the engine of the piece) joins with low
 * toms, brass and a choir pad, then a snare roll, a riser and a reverse crash lead into the first hit: the brass
 * theme over the full orchestra. A quiet breakdown (piano, violin, harp, choir) is followed by a bigger build, and
 * the final section lifts the theme from D minor to E minor, adds brass hits and ends on a long E major chord. The
 * outro is a piano line over fading strings.
 *
 * Harmony (one chord per bar):
 *   theme      Dm – Bb – Gm – A – Dm – Bb – C – A            (i – VI – iv – V – i – VI – VII – V)
 *   breakdown  Bb – F – Gm – Dm – Bb – F – A – A
 *   final      Em – C – Am – B – Em – C – D – B, then the coda Am – C – B – E (the theme, a whole step up)
 *   outro      E – C#m – A – B – E – A – E – E
 *
 * Mixer: a big hall reverb and a small echo as sends; every orchestra group has its own bus (strings with a filter that
 * opens and closes, brass and drums with glue compressors); volume and filter automation make the swells.
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, BEAT, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, withSemis, humanize, crescendo, transpose, scaleVel,
  window_, joinBars, snareRoll, pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 90;

/** Section lengths in bars. The outro holds 8 bars of piano melody and 2 bars of the final chord. */
const OPENING = 8, OSTINATO = 8, RISE_A = 4, FIRST_HIT = 8, BREAKDOWN = 8, RISE_B = 4, FINAL_THEME = 8, FINAL_CODA = 4, OUTRO = 10;
const FINAL = FINAL_THEME + FINAL_CODA;
/** Bars of tom roll at the end of each rise. */
const RISE_A_TOM_BARS = 1, RISE_B_TOM_BARS = 2;
/** The final section moves the theme up this many semitones (D minor to E minor). */
const KEY_LIFT = 2;
/** Lengths in seconds of the kit's riser and reverse crash: they are started so that they end on the next downbeat. */
const RISER_SECONDS = 4, REVERSE_CRASH_SECONDS = 2;
/** Ticks per second of song time. */
const TICKS_PER_SECOND = BEAT * BPM / 60;
/** Ticks a pad note runs into the next bar, so two chords of a pad overlap instead of leaving a hole. */
const PAD_OVERLAP = STEP;
/** Sixteenth steps in one bar. */
const STEPS_PER_BAR = BAR / STEP;
/** Ticks of a staccato ostinato note. */
const STACCATO = 14;
/** Ticks of a sounding drum-roll hit and of a brass stab. */
const STAB_TICKS = 36;

const COLOR = {strings: PALETTE[5], ostinato: PALETTE[4], brass: PALETTE[8], choir: PALETTE[7], piano: PALETTE[2], harp: PALETTE[3],
  bass: PALETTE[6], drums: PALETTE[0], fx: PALETTE[9], wind: PALETTE[1], auto: PALETTE[3]};

/**
 * Pure function. Chords from [root, quality] pairs.
 *
 * Examples:
 *     >>> chords([["D4", "min"], ["Bb3", "maj"]])  // [[50, 53, 57], [46, 50, 53]]
 */
const chords = list => list.map(([root, quality]) => chord(root, quality));

/**
 * Pure function. Pitch sets (chords) or single pitches moved up by `semis`.
 *
 * Examples:
 *     >>> lift([[50, 53, 57], 38], 2)  // [[52, 55, 59], 40]
 */
const lift = (sets, semis) => sets.map(set => Array.isArray(set) ? set.map(each => each + semis) : set + semis);

const THEME_CHORDS = chords([["D4", "min"], ["Bb3", "maj"], ["G3", "min"], ["A3", "maj"], ["D4", "min"], ["Bb3", "maj"], ["C4", "maj"], ["A3", "maj"]]);
const THEME_ROOTS = ["D3", "Bb2", "G2", "A2", "D3", "Bb2", "C3", "A2"].map(pitch);
const RISE_A_CHORDS = chords([["Bb3", "maj"], ["G3", "min"], ["A3", "maj"], ["A3", "maj"]]);
const RISE_A_ROOTS = ["Bb2", "G2", "A2", "A2"].map(pitch);
const BREAK_CHORDS = chords([["Bb3", "maj"], ["F4", "maj"], ["G3", "min"], ["D4", "min"], ["Bb3", "maj"], ["F4", "maj"], ["A3", "maj"], ["A3", "maj"]]);
const BREAK_ROOTS = ["Bb2", "F3", "G2", "D3", "Bb2", "F3", "A2", "A2"].map(pitch);
const RISE_B_CHORDS = chords([["G3", "min"], ["A3", "maj"], ["A3", "maj"], ["B3", "maj"]]);
const RISE_B_ROOTS = ["G2", "A2", "A2", "B2"].map(pitch);
const FINAL_CHORDS = [...lift(THEME_CHORDS, KEY_LIFT), ...chords([["A3", "min"], ["C4", "maj"], ["B3", "maj"], ["E4", "maj"]])];
const FINAL_ROOTS = [...lift(THEME_ROOTS, KEY_LIFT), ...["A2", "C3", "B2", "E3"].map(pitch)];
const OUTRO_CHORDS = chords([["E4", "maj"], ["C#4", "min"], ["A3", "maj"], ["B3", "maj"], ["E4", "maj"], ["A3", "maj"], ["E4", "maj"], ["E4", "maj"]]);
const OUTRO_ROOTS = ["E3", "C#3", "A2", "B2", "E3", "A2", "E3", "E3"].map(pitch);
/** The very last chord (E major, spread over four octaves) held by the piano after the melody ends. */
const LAST_CHORD = ["E3", "B3", "E4", "G#4", "B4", "E5"].map(pitch);

/** Registers (MIDI) each voice is voiced around: low brass under the strings, the choir above them, the harp on top. */
const BRASS_CENTER = pitch("G4"), STRINGS_CENTER = pitch("D5"), CHOIR_CENTER = pitch("A5"), HARP_CENTER = pitch("A5"), PIANO_LH_CENTER = pitch("E4");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {strings: 0.6, ostinato: 0.7, brass: 0.65, choir: 0.5, piano: 0.75, harp: 0.55, bass: 0.5, drums: 0.6, fx: 0.5, wind: 0.25,
  reverb: 0.7, delay: 0.35, master: 0.8};
/** Factors of a bus's resting volume that the swells and dips use. */
const SWELL_UP = 1.2, DIP = 0.6;
/** Filter cutoffs (Hz): closed strings and ostinato, the open filter (off), and the dark outro end. */
const CLOSED = 450, STRINGS_DIM = 1800, OPEN = 20000, OUTRO_DARK = 1500;
/** Master volume at the very end of the fade. */
const FADE_END = 0.2;

/** The opening piano line over Dm – Bb – Gm – A – Dm – Bb – C – A, one text per bar in sixteenths. */
const OPEN_MELODY = joinBars([
  "-:4 A5:4 D6:8", "D6:8 F6:4 D6:4", "G6:8 F6:4 D6:4", "C#6:8 E6:4 A5:4",
  "F6:8 E6:4 D6:4", "D6:8 F6:4 Bb5:4", "G6:8 E6:4 C6:4", "E6:12 -:4",
]);
/** The brass theme: a call (4 bars) and an answer (4 bars) over the theme chords. */
const HOOK = joinBars([
  "A5:4 D6:6 C6:2 D6:4", "D6:4 F6:6 D6:2 Bb5:4", "D6:4 G6:6 F6:2 D6:4", "E6:4 C#6:4 A5:4 C#6:2 E6:2",
  "F6:6 E6:2 D6:4 A5:4", "D6:4 F6:4 G6:6 F6:2", "G6:6 E6:2 C6:4 E6:4", "E6:8 D6:2 C#6:2 A5:4",
]);
/** The coda tune (final chords Am – C – B – E): it climbs to the last E. */
const CODA_HOOK = joinBars(["A5:4 C6:4 E6:8", "G6:8 E6:4 C6:4", "F#6:6 D#6:2 B5:4 D#6:4", "E6:16"]);
/** The breakdown line over Bb – F – Gm – Dm – Bb – F – A – A. */
const BREAK_MELODY = joinBars([
  "F6:8 D6:4 Bb5:4", "C6:8 A5:4 F5:4", "D6:8 Bb5:4 G5:4", "A5:12 -:4",
  "F6:8 D6:4 Bb5:4", "A5:4 C6:4 F6:8", "E6:8 C#6:4 A5:4", "E6:16",
]);
/** The outro line (E major) over E – C#m – A – B – E – A – E – E. */
const OUTRO_MELODY = joinBars([
  "B5:4 E6:8 F#6:4", "G#6:8 E6:4 C#6:4", "A6:8 E6:4 C#6:4", "D#6:8 F#6:4 B5:4",
  "G#6:8 E6:4 B5:4", "C#6:8 E6:4 A5:4", "B5:4 E6:12", "E6:16",
]);

/** The ostinato: sixteenths accented 3+3+3+3+2+2, each bar ending on a rising fifth-octave-fifth figure over its root. */
const OSTINATO_STEPS = "xooxooxooxooxoxo";
const OSTINATO_SEMIS = [0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 7, 12, 7];
const OSTINATO_RHYTHM = withSemis(hits(OSTINATO_STEPS, {dur: STACCATO}), OSTINATO_SEMIS);
/** Two drums share the ostinato accents: the low tom takes steps 0, 6, 12; the mid tom takes 3, 9, 14. */
const TOM_LOW = "X.....x.....x...", TOM_MID = "...x.....x....x.";

/**
 * Pure function. The ostinato for a list of bar roots: the root's octave pattern, `octave` semitones up.
 *
 * Args:
 *     roots (number[]): one root pitch per bar
 *     octave (number): transposition in semitones
 *
 * Returns:
 *     {tick, pitch, dur, vel}[]: 16 notes per bar
 *
 * Examples:
 *     >>> ostinatoNotes([38], 12).map(n => n.pitch).slice(0, 4)  // [50, 50, 50, 50]
 *     >>> ostinatoNotes([38, 34], 12).length                      // 32
 */
function ostinatoNotes(roots, octave) {
  return slotNotes(roots.map(root => root + octave), BAR, OSTINATO_RHYTHM);
}

/**
 * Pure function. One sustained chord per bar (a pad), slightly overlapping the next bar.
 *
 * Args:
 *     sets (number[][]): the voiced chords
 *     vel (number): velocity
 *     bars (number): how many bars each chord holds (default 1)
 *
 * Examples:
 *     >>> holds([[57, 60, 64]], 0.6).map(n => [n.tick, n.dur])  // [[0, 408], [0, 408], [0, 408]]
 */
function holds(sets, vel, bars = 1) {
  return slotNotes(sets, bars * BAR, [{tick: 0, dur: bars * BAR + PAD_OVERLAP, vel}]);
}

/**
 * Pure function. Tick where a sample of `seconds` length must start to end exactly `bars` bars after a pattern's start.
 *
 * Examples:
 *     >>> endingAt(4, 4)  // 4 bars of 384 ticks minus 4 s of 144 ticks per second = 960
 */
function endingAt(bars, seconds) {
  return Math.round(bars * BAR - seconds * TICKS_PER_SECOND);
}

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 90
 */
export function build() {
  // Mixer
  const reverb = insert("Hall reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 9000}),
    createEffect("reverb", {decay: 5.5, predelay: 0.04, damping: 5500, mix: 1})], {volume: LEVEL.reverb});
  const echo = insert("Echo", COLOR.fx, [createEffect("delay", {time: "1/4d", feedback: 0.35, tone: 3500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay});
  const stringsFilter = createEffect("filter", {filterType: "lowpass", cutoff: OPEN, resonance: 1});
  const stringsBus = insert("Strings", COLOR.strings, [createEffect("eq", {lowCut: 120}), stringsFilter, createEffect("chorus", {rate: 0.3, depth: 5, mix: 0.25}),
    createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.03, release: 0.3})], {volume: LEVEL.strings, sends: [[reverb, 0.4]]});
  const ostinatoFilter = createEffect("filter", {filterType: "lowpass", cutoff: OPEN, resonance: 1.5});
  const ostinatoBus = insert("Ostinato", COLOR.ostinato, [createEffect("eq", {lowCut: 100}), ostinatoFilter,
    createEffect("compressor", {threshold: -26, ratio: 3, attack: 0.005, release: 0.1})], {volume: LEVEL.ostinato, sends: [[reverb, 0.15]]});
  const brassBus = insert("Brass", COLOR.brass, [createEffect("eq", {lowCut: 100, midGain: -2, midFreq: 1500}), createEffect("distortion", {mode: "soft", drive: 0.2, mix: 0.25}),
    createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.25})], {volume: LEVEL.brass, sends: [[reverb, 0.3]]});
  const choirBus = insert("Choir", COLOR.choir, [createEffect("eq", {lowCut: 180}), createEffect("chorus", {rate: 0.25, depth: 7, mix: 0.4})],
    {volume: LEVEL.choir, sends: [[reverb, 0.55]]});
  const pianoBus = insert("Piano", COLOR.piano, [createEffect("eq", {lowCut: 80, highCut: 9000})], {volume: LEVEL.piano, pan: -0.1, sends: [[reverb, 0.35], [echo, 0.12]]});
  const harpBus = insert("Harp", COLOR.harp, [createEffect("eq", {lowCut: 250})], {volume: LEVEL.harp, pan: 0.25, sends: [[reverb, 0.5], [echo, 0.2]]});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 28, highCut: 1800}), createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.03, release: 0.25})],
    {volume: LEVEL.bass});
  const drumBus = insert("Drums", COLOR.drums, [createEffect("eq", {lowCut: 28, lowGain: 2, lowFreq: 80}),
    createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.015, release: 0.2, knee: 6})], {volume: LEVEL.drums, sends: [[reverb, 0.22]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 40})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const windBus = insert("Wind", COLOR.wind, [createEffect("eq", {lowCut: 200, highCut: 6000})], {volume: LEVEL.wind, sends: [[reverb, 0.3]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.3, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, stringsBus, ostinatoBus, brassBus, choirBus, pianoBus, harpBus, bassBus, drumBus, fxBus, windBus, reverb, echo];

  // Instruments
  const synth = (name, params, bus) => createChannel(name, "synth", params, {color: bus.color, mixer: bus.id});
  const fm = (name, params, bus) => createChannel(name, "fm", params, {color: bus.color, mixer: bus.id});
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const STRING_PARAMS = {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 5, spread: 18, cutoff: 2800, resonance: 0.7, filterEnv: 0, keyTrack: 0.5,
    aA: 0.35, aD: 0.5, aS: 0.9, aR: 0.6, lfoRate: 5.5, lfoPitch: 4, gain: 0.28};
  const STACCATO_PARAMS = {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 3, spread: 15, cutoff: 1800, resonance: 0.8, filterEnv: 2, keyTrack: 0.5,
    fD: 0.09, fS: 0.35, aA: 0.004, aD: 0.1, aS: 0.2, aR: 0.05, gain: 0.35};
  const BRASS_PARAMS = {wave1: "saw", wave2: "saw", osc2Detune: 6, unison: 3, spread: 15, cutoff: 900, resonance: 2, filterEnv: 2.6, keyTrack: 0.5,
    fA: 0.06, fD: 0.2, fS: 0.55, fR: 0.12, aA: 0.04, aD: 0.2, aS: 0.75, aR: 0.15, gain: 0.35};
  const strings = synth("Strings", STRING_PARAMS, stringsBus);
  const violins = synth("Violins", {...STRING_PARAMS, unison: 3, cutoff: 4500, aA: 0.12, mono: true, glide: 0.03, lfoPitch: 14, gain: 0.4}, stringsBus);
  const ostinato = synth("Ostinato strings", STACCATO_PARAMS, ostinatoBus);
  const ostinatoHigh = synth("Ostinato high", {...STACCATO_PARAMS, cutoff: 3500, octave: 1, gain: 0.25}, ostinatoBus);
  const brassSwell = synth("Brass swell", {...BRASS_PARAMS, cutoff: 700, resonance: 1.5, filterEnv: 3, fA: 0.5, fD: 0.8, fS: 0.7, fR: 0.4, aA: 0.35, aD: 0.4, aS: 0.85, aR: 0.5,
    lfoRate: 5, lfoPitch: 5, gain: 0.3}, brassBus);
  const brassLead = synth("Brass lead", {...BRASS_PARAMS, unison: 3, cutoff: 1100, resonance: 1.5, filterEnv: 3, keyTrack: 0.6, fD: 0.3, fS: 0.65, fR: 0.2, aA: 0.07, aR: 0.25,
    aS: 0.85, lfoRate: 5, lfoPitch: 10, mono: true, glide: 0.02, gain: 0.4}, brassBus);
  const brassHits = synth("Brass hits", {...BRASS_PARAMS, aS: 0.5, aR: 0.35, gain: 0.35}, brassBus);
  const choir = fm("Choir", {algorithm: "stack", ratio1: 1, ratio2: 1, ratio3: 2, index2: 1.5, index3: 0.5, feedback: 0.1, mA: 0.6, mD: 0.8, mS: 0.7, mR: 1,
    aA: 0.5, aD: 0.8, aS: 0.8, aR: 1.2, lfoPitch: 4, gain: 0.28}, choirBus);
  const piano = synth("Piano", {wave1: "triangle", wave2: "sine", oscMix: 0.25, osc2Semi: 12, unison: 2, spread: 8, cutoff: 3500, resonance: 0.8, filterEnv: 0.5, keyTrack: 0.5,
    fD: 0.4, fS: 0.3, aA: 0.004, aD: 1.3, aS: 0.15, aR: 0.5, gain: 0.35}, pianoBus);
  const harp = fm("Harp", {algorithm: "pair", ratio1: 1, ratio2: 7, ratio3: 3, index2: 1.8, index3: 1, mA: 0.001, mD: 0.12, mS: 0, mR: 0.1,
    aA: 0.001, aD: 0.9, aS: 0, aR: 0.4, gain: 0.4}, harpBus);
  const bass = synth("Basses", {wave1: "saw", wave2: "triangle", oscMix: 0.4, sub: 0.5, cutoff: 500, resonance: 0.8, filterEnv: 1, keyTrack: 0.3, fD: 0.3, fS: 0.5,
    aA: 0.04, aD: 0.4, aS: 0.9, aR: 0.2, mono: true, gain: 0.55}, bassBus);
  const wind = synth("Wind", {wave1: "triangle", wave2: "sine", oscMix: 0.3, noise: 0.7, filterType: "bandpass", cutoff: 800, resonance: 3, filterEnv: 3, keyTrack: 0.3,
    fA: 2.5, fD: 1, fS: 0.5, fR: 1.5, aA: 1.5, aD: 1, aS: 0.9, aR: 1.5, lfoRate: 0.15, lfoCutoff: 0.8, gain: 0.35}, windBus);
  const taikoLow = drum("Taiko low", "tom-low", drumBus, {tune: -7});
  const taikoMid = drum("Taiko mid", "tom-mid", drumBus, {tune: -5});
  const bigDrum = drum("Big drum", "kick-deep", drumBus, {tune: -5});
  const snare = drum("Side snare", "snare-tight", drumBus, {tune: -3, cutoff: 9000});
  const impact = drum("Impact", "impact", fxBus);
  const crash = drum("Crash", "crash", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const channels = [strings, violins, ostinato, ostinatoHigh, brassSwell, brassLead, brassHits, choir, piano, harp, bass, wind, taikoLow, taikoMid, bigDrum, snare,
    impact, crash, riser, reverseCrash];

  // Patterns: opening
  const openPiano = pattern("Piano opening", OPENING, COLOR.piano, [
    [piano, humanize(melody(OPEN_MELODY, {vel: 0.6, gate: 1.1}), {seed: 1, vel: 0.06, timing: 2})],
    [piano, humanize(crescendo(arpeggio(voiceLead(THEME_CHORDS, PIANO_LH_CENTER), BAR, {stepTicks: STEP * 2, order: [0, 1, 2, 1, 0, 1, 2, 1], vel: 0.38, gate: 1.6}), 0.7, 1.2),
      {seed: 2, vel: 0.05, timing: 2})]]);
  const stringsLate = pattern("Strings (second half)", 4, COLOR.strings, [[strings, holds(voiceLead(THEME_CHORDS, STRINGS_CENTER).slice(4), 0.6)]]);
  const harpLate = pattern("Harp sparkle", 4, COLOR.harp, [[harp, humanize(arpeggio(voiceLead(THEME_CHORDS, HARP_CENTER).slice(4), BAR, {stepTicks: BEAT, order: [2, 3, 4, 3], octaves: 2, vel: 0.4, gate: 3}), {seed: 3, vel: 0.05})]]);
  const windBed = pattern("Wind", OPENING, COLOR.wind, [[wind, ["D4", "A4"].map(name => ({tick: 0, dur: OPENING * BAR, vel: 0.65, pitch: pitch(name)}))]]);

  // Patterns: ostinato section and builds
  const stringsTheme = pattern("Strings", 8, COLOR.strings, [[strings, holds(voiceLead(THEME_CHORDS, STRINGS_CENTER), 0.65)]]);
  const ostinatoLow = pattern("Ostinato", 8, COLOR.ostinato, [[ostinato, humanize(ostinatoNotes(THEME_ROOTS, 12), {seed: 4, vel: 0.06})]]);
  const bassHold = notes => [[bass, humanize(slotNotes(notes, BAR, [{tick: 0, dur: BAR - STEP / 2, vel: 0.8}]), {seed: 5, vel: 0.04})]];
  const bassTheme = pattern("Basses", 8, COLOR.bass, bassHold(THEME_ROOTS));
  const brassLate = pattern("Brass swell (second half)", 4, COLOR.brass, [[brassSwell, holds(voiceLead(THEME_CHORDS, BRASS_CENTER).slice(4), 0.5)]]);
  const choirLate = pattern("Choir (second half)", 4, COLOR.choir, [[choir, holds(voiceLead(THEME_CHORDS, CHOIR_CENTER).slice(4), 0.45)]]);
  const harpTheme = pattern("Harp arpeggio", 8, COLOR.harp, [[harp, humanize(arpeggio(voiceLead(THEME_CHORDS, HARP_CENTER), BAR, {stepTicks: STEP * 2, order: "updown", octaves: 2, vel: 0.45, gate: 2}), {seed: 6, vel: 0.06})]]);
  const tomDrive = pattern("Taiko drive", 1, COLOR.drums, [[taikoLow, hits(TOM_LOW)], [taikoMid, hits(TOM_MID)]]);
  const tomSoft = pattern("Taiko soft", 1, COLOR.drums, [[taikoLow, scaleVel(hits(TOM_LOW), 0.6)], [taikoMid, scaleVel(hits(TOM_MID), 0.6)]]);
  const bigSparse = pattern("Big drum (bar)", 1, COLOR.drums, [[bigDrum, hits("X...............")]]);
  const bigClimax = pattern("Big drum (climax)", 1, COLOR.drums, [[bigDrum, hits("X.......x.......")]]);

  // Rises: a snare roll, a riser and a reverse crash that land on the next downbeat; the ostinato stops one beat early
  const riseBlock = (name, bars, chordSet, rootSet, seed, tomBars) => {
    const voiced = voiceLead(chordSet, STRINGS_CENTER);
    const stopped = notes => window_(notes, 0, bars * BAR - BEAT);
    return {
      ostinato: pattern(`${name}: ostinato`, bars, COLOR.ostinato, [[ostinato, humanize(stopped(crescendo(ostinatoNotes(rootSet, 12), 0.6, 1.1)), {seed, vel: 0.05})],
        [ostinatoHigh, humanize(stopped(crescendo(ostinatoNotes(rootSet, 24), 0.5, 1.1)), {seed: seed + 1, vel: 0.05})]]),
      strings: pattern(`${name}: strings`, bars, COLOR.strings, [[strings, holds(voiced, 0.7)]]),
      brass: pattern(`${name}: brass`, bars, COLOR.brass, [[brassSwell, holds(voiceLead(chordSet, BRASS_CENTER), 0.75)]]),
      choir: pattern(`${name}: choir`, bars, COLOR.choir, [[choir, holds(voiceLead(chordSet, CHOIR_CENTER), 0.65)]]),
      bass: pattern(`${name}: basses`, bars, COLOR.bass, bassHold(rootSet)),
      snare: pattern(`${name}: snare roll`, bars, COLOR.drums, [[snare, snareRoll(bars)]]),
      toms: pattern(`${name}: tom roll`, tomBars, COLOR.drums, [[taikoLow, crescendo(hits("x.".repeat(STEPS_PER_BAR / 2 * tomBars)), 0.4, 1)],
        [taikoMid, crescendo(hits(".x".repeat(STEPS_PER_BAR / 2 * tomBars)), 0.4, 1)]]),
      fx: pattern(`${name}: riser`, bars, COLOR.fx, [[riser, hits("x", {offset: endingAt(bars, RISER_SECONDS)})],
        [reverseCrash, hits("x", {offset: endingAt(bars, REVERSE_CRASH_SECONDS)})]]),
    };
  };
  const riseA = riseBlock("Rise A", RISE_A, RISE_A_CHORDS, RISE_A_ROOTS, 10, RISE_A_TOM_BARS);
  const riseB = riseBlock("Rise B", RISE_B, RISE_B_CHORDS, RISE_B_ROOTS, 20, RISE_B_TOM_BARS);
  const hit = pattern("Hit", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("X")]]);
  const hitSoft = pattern("Hit (soft)", 1, COLOR.fx, [[impact, scaleVel(hits("X"), 0.7)]]);

  // Patterns: first hit (the theme) and the final
  const themeSection = (name, bars, chordSet, rootSet, hook, semis, seed) => {
    const theme = transpose(melody(hook, {gate: 0.95, vel: 0.85}), semis);
    return {
      lead: pattern(`${name}: brass theme`, bars, COLOR.brass, [[brassLead, humanize(theme, {seed, vel: 0.05})]]),
      violins: pattern(`${name}: violins`, bars, COLOR.strings, [[violins, humanize(transpose(theme, 12), {seed: seed + 1, vel: 0.05})]]),
      strings: pattern(`${name}: strings`, bars, COLOR.strings, [[strings, holds(voiceLead(chordSet, STRINGS_CENTER), 0.8)]]),
      brass: pattern(`${name}: brass chords`, bars, COLOR.brass, [[brassSwell, holds(voiceLead(chordSet, BRASS_CENTER), 0.85)]]),
      choir: pattern(`${name}: choir`, bars, COLOR.choir, [[choir, holds(voiceLead(chordSet, CHOIR_CENTER), 0.75)]]),
      ostinato: pattern(`${name}: ostinato`, bars, COLOR.ostinato, [[ostinato, humanize(scaleVel(ostinatoNotes(rootSet, 12), 1.1), {seed: seed + 2, vel: 0.05})],
        [ostinatoHigh, humanize(ostinatoNotes(rootSet, 24), {seed: seed + 3, vel: 0.05})]]),
      bass: pattern(`${name}: basses`, bars, COLOR.bass, [[bass, humanize(slotNotes(rootSet, BAR, withSemis(hits("x.x.x.x.x.x.x.x.", {dur: STEP * 2 - 4}), [0, 0, 0, 0, 0, 0, 0, 12])), {seed: seed + 4, vel: 0.04})]]),
      harp: pattern(`${name}: harp`, bars, COLOR.harp, [[harp, humanize(arpeggio(voiceLead(chordSet, HARP_CENTER), BAR, {stepTicks: STEP, order: "updown", octaves: 2, vel: 0.5, gate: 2.5}), {seed: seed + 5, vel: 0.06})]]),
      toms: pattern(`${name}: toms`, 1, COLOR.drums, [[taikoLow, hits(TOM_LOW)], [taikoMid, hits(TOM_MID)]]),
      stabs: pattern(`${name}: brass hits`, bars, COLOR.brass, [[brassHits, humanize(slotNotes(voiceLead(chordSet, pitch("E4")), BAR, [{tick: 0, dur: STAB_TICKS, vel: 0.9}, {tick: 6 * STEP, dur: STAB_TICKS, vel: 0.7}]), {seed: seed + 6, vel: 0.04})]]),
    };
  };
  const first = themeSection("First hit", FIRST_HIT, THEME_CHORDS, THEME_ROOTS, HOOK, 0, 30);
  const finalTheme = themeSection("Final", FINAL_THEME, FINAL_CHORDS.slice(0, FINAL_THEME), FINAL_ROOTS.slice(0, FINAL_THEME), HOOK, KEY_LIFT, 40);
  const coda = themeSection("Coda", FINAL_CODA, FINAL_CHORDS.slice(FINAL_THEME), FINAL_ROOTS.slice(FINAL_THEME), CODA_HOOK, 0, 50);
  const codaHits = pattern("Coda hits", FINAL_CODA, COLOR.drums, [[taikoLow, hits("X..x..x.X..x.x.." + "X...............".repeat(FINAL_CODA - 1))], [taikoMid, hits("...x..x.........")]]);

  // Patterns: breakdown and outro
  const breakPiano = pattern("Piano breakdown", BREAKDOWN, COLOR.piano, [
    [piano, humanize(melody(BREAK_MELODY, {vel: 0.6, gate: 1.1}), {seed: 60, vel: 0.06, timing: 2})],
    [piano, humanize(arpeggio(voiceLead(BREAK_CHORDS, PIANO_LH_CENTER), BAR, {stepTicks: STEP * 2, order: [0, 1, 2, 1, 0, 1, 2, 1], vel: 0.35, gate: 1.6}), {seed: 61, vel: 0.05, timing: 2})]]);
  const breakViolins = pattern("Violin line", BREAKDOWN, COLOR.strings, [[violins, humanize(transpose(melody(BREAK_MELODY, {vel: 0.5, gate: 1.02}), 12), {seed: 62, vel: 0.05})]]);
  const breakStrings = pattern("Strings breakdown", BREAKDOWN, COLOR.strings, [[strings, holds(voiceLead(BREAK_CHORDS, STRINGS_CENTER), 0.5)]]);
  const breakChoir = pattern("Choir breakdown", BREAKDOWN, COLOR.choir, [[choir, holds(voiceLead(BREAK_CHORDS, CHOIR_CENTER), 0.6)]]);
  const breakHarp = pattern("Harp breakdown", BREAKDOWN, COLOR.harp, [[harp, humanize(arpeggio(voiceLead(BREAK_CHORDS, HARP_CENTER), BAR, {stepTicks: BEAT, order: [2, 3, 4, 5], octaves: 2, vel: 0.4, gate: 3}), {seed: 63, vel: 0.05})]]);
  const breakBass = pattern("Basses breakdown", BREAKDOWN, COLOR.bass, bassHold(BREAK_ROOTS));
  const heartbeat = pattern("Heartbeat", 1, COLOR.drums, [[taikoLow, scaleVel(hits("X.......x......."), 0.5)]]);
  const outroPiano = pattern("Piano outro", OUTRO, COLOR.piano, [
    [piano, humanize(melody(OUTRO_MELODY, {vel: 0.55, gate: 1.1}), {seed: 70, vel: 0.06, timing: 2})],
    [piano, humanize(arpeggio(voiceLead(OUTRO_CHORDS, PIANO_LH_CENTER), BAR, {stepTicks: STEP * 2, order: [0, 1, 2, 1, 0, 1, 2, 1], vel: 0.33, gate: 1.6}), {seed: 71, vel: 0.05, timing: 2})],
    [piano, slotNotes([LAST_CHORD], BAR, [{tick: 0, dur: 2 * BAR, vel: 0.5}]).map(note => ({...note, tick: note.tick + (OUTRO - 2) * BAR}))]]);
  const outroStrings = pattern("Strings outro", OUTRO, COLOR.strings, [[strings, holds(voiceLead(OUTRO_CHORDS, STRINGS_CENTER), 0.55)],
    [strings, holds([voiceLead(OUTRO_CHORDS, STRINGS_CENTER).at(-1)], 0.5, 2).map(note => ({...note, tick: note.tick + (OUTRO - 2) * BAR}))]]);
  const outroChoir = pattern("Choir outro", OUTRO, COLOR.choir, [[choir, holds(voiceLead(OUTRO_CHORDS, CHOIR_CENTER), 0.5)],
    [choir, holds([voiceLead(OUTRO_CHORDS, CHOIR_CENTER).at(-1)], 0.45, 2).map(note => ({...note, tick: note.tick + (OUTRO - 2) * BAR}))]]);
  const outroHarp = pattern("Harp outro", OUTRO - 2, COLOR.harp, [[harp, humanize(arpeggio(voiceLead(OUTRO_CHORDS, HARP_CENTER).slice(0, OUTRO - 2), BAR, {stepTicks: BEAT, order: [2, 3, 4, 5], octaves: 2, vel: 0.35, gate: 3}), {seed: 72, vel: 0.05})]]);
  const outroBass = pattern("Basses outro", OUTRO, COLOR.bass, [[bass, slotNotes(OUTRO_ROOTS.slice(0, OUTRO - 2), BAR, [{tick: 0, dur: BAR - STEP / 2, vel: 0.6}])]]);
  const outroWind = pattern("Wind outro", OUTRO, COLOR.wind, [[wind, [{tick: 0, dur: OUTRO * BAR, vel: 0.6, pitch: pitch("E4")}]]]);

  // Automation: every curve ends where the next section expects the parameter
  const ownColor = COLOR.auto;
  const stringsVolume = param(stringsBus, "volume"), stringsCutoff = param(stringsBus, "cutoff", stringsFilter);
  const swellL = LEVEL.strings * SWELL_UP, dipL = LEVEL.strings * DIP;
  const auto = {
    stringsIn: automation("Strings fade in", ownColor, stringsVolume, [[0, 0], [4 * BAR, LEVEL.strings]]),
    stringsOpen: automation("Strings filter opens", ownColor, stringsCutoff, [[0, CLOSED], [4 * BAR, OPEN]]),
    windIn: automation("Wind swell", ownColor, param(windBus, "volume"), [[0, 0], [OPENING * BAR, LEVEL.wind]]),
    ostinatoOpen: automation("Ostinato filter opens", ownColor, param(ostinatoBus, "cutoff", ostinatoFilter), [[0, CLOSED], [OSTINATO * BAR, OPEN]]),
    brassIn: automation("Brass swell", ownColor, param(brassBus, "volume"), [[0, 0], [4 * BAR, LEVEL.brass]]),
    choirIn: automation("Choir swell", ownColor, param(choirBus, "volume"), [[0, 0], [4 * BAR, LEVEL.choir]]),
    stringsRiseA: automation("Strings crescendo A", ownColor, stringsVolume, [[0, LEVEL.strings], [RISE_A * BAR, swellL]]),
    stringsBreak: automation("Strings dip", ownColor, stringsVolume, [[0, swellL], [BAR, dipL]]),
    stringsDark: automation("Strings filter dims", ownColor, stringsCutoff, [[0, OPEN], [3 * BAR, STRINGS_DIM]]),
    stringsRiseB: automation("Strings crescendo B", ownColor, stringsVolume, [[0, dipL], [RISE_B * BAR, swellL]]),
    stringsBright: automation("Strings filter opens again", ownColor, stringsCutoff, [[0, STRINGS_DIM], [RISE_B * BAR, OPEN]]),
    brassRiseB: automation("Brass crescendo B", ownColor, param(brassBus, "volume"), [[0, LEVEL.brass * DIP], [RISE_B * BAR, LEVEL.brass * SWELL_UP]]),
    choirBreak: automation("Choir fades in", ownColor, param(choirBus, "volume"), [[0, LEVEL.choir * DIP], [BREAKDOWN * BAR, LEVEL.choir]]),
    stringsOutro: automation("Strings outro", ownColor, stringsVolume, [[0, swellL], [OUTRO * BAR, dipL]]),
    stringsOutroFilter: automation("Strings filter closes", ownColor, stringsCutoff, [[0, OPEN], [OUTRO * BAR, OUTRO_DARK]]),
    masterFade: automation("Master fade", ownColor, param(master, "volume"), [[0, LEVEL.master], [(OUTRO - 2) * BAR, LEVEL.master * 0.7], [OUTRO * BAR, FADE_END]]),
  };

  // Arrangement
  const rows = [["Piano", COLOR.piano], ["Harp", COLOR.harp], ["Strings", COLOR.strings], ["Violins", COLOR.strings], ["Ostinato", COLOR.ostinato],
    ["Brass chords", COLOR.brass], ["Brass theme", COLOR.brass], ["Brass hits", COLOR.brass], ["Choir", COLOR.choir], ["Basses", COLOR.bass],
    ["Taiko", COLOR.drums], ["Big drum", COLOR.drums], ["Snare", COLOR.drums], ["FX", COLOR.fx], ["Wind", COLOR.wind],
    ["Strings volume", ownColor], ["Strings filter", ownColor], ["Ostinato filter", ownColor], ["Brass volume", ownColor], ["Choir volume", ownColor],
    ["Wind volume", ownColor], ["Master volume", ownColor]].map(([name, color]) => ({name, color}));
  const sections = [
    {name: "Opening", bars: OPENING, play: {Piano: openPiano, Strings: [rest(4), stringsLate], Harp: [rest(4), harpLate], Wind: windBed,
      "Strings volume": [rest(4), place(auto.stringsIn, 4)], "Strings filter": [rest(4), place(auto.stringsOpen, 4)], "Wind volume": auto.windIn}},
    {name: "Ostinato", bars: OSTINATO, play: {Strings: stringsTheme, Ostinato: ostinatoLow, Basses: bassTheme, Harp: harpTheme,
      "Brass chords": [rest(4), brassLate], Choir: [rest(4), choirLate], Taiko: [rest(4), place(tomSoft, 4)], "Big drum": [rest(4), place(bigSparse, 4)],
      "Ostinato filter": auto.ostinatoOpen, "Brass volume": [rest(4), place(auto.brassIn, 4)], "Choir volume": [rest(4), place(auto.choirIn, 4)]}},
    {name: "Rise A", bars: RISE_A, play: {Ostinato: riseA.ostinato, Strings: riseA.strings, "Brass chords": riseA.brass, Choir: riseA.choir, Basses: riseA.bass,
      Snare: riseA.snare, Taiko: [place(tomDrive, RISE_A - RISE_A_TOM_BARS), riseA.toms],
      FX: riseA.fx, "Strings volume": auto.stringsRiseA}},
    {name: "First hit", bars: FIRST_HIT, play: {Ostinato: first.ostinato, Strings: first.strings, "Brass chords": first.brass, "Brass theme": first.lead, Violins: first.violins,
      Choir: first.choir, Basses: first.bass, Harp: first.harp, Taiko: first.toms, "Big drum": bigClimax, FX: [hit, rest(FIRST_HIT / 2 - 1), hitSoft, rest(FIRST_HIT / 2 - 1)]}},
    {name: "Breakdown", bars: BREAKDOWN, play: {Piano: breakPiano, Violins: [rest(4), place(breakViolins, 4)], Strings: breakStrings, Choir: breakChoir, Harp: breakHarp,
      Basses: [rest(4), place(breakBass, 4)], Taiko: [rest(4), place(heartbeat, 4)], Wind: windBed,
      "Strings volume": auto.stringsBreak, "Strings filter": auto.stringsDark, "Choir volume": auto.choirBreak}},
    {name: "Rise B", bars: RISE_B, play: {Ostinato: riseB.ostinato, Strings: riseB.strings, "Brass chords": riseB.brass, Choir: riseB.choir, Basses: riseB.bass,
      Snare: riseB.snare, Taiko: [place(tomDrive, RISE_B - RISE_B_TOM_BARS), riseB.toms], FX: riseB.fx, "Strings volume": auto.stringsRiseB, "Strings filter": auto.stringsBright, "Brass volume": auto.brassRiseB}},
    {name: "Final", bars: FINAL, play: {Ostinato: [finalTheme.ostinato, coda.ostinato], Strings: [finalTheme.strings, coda.strings], "Brass chords": [finalTheme.brass, coda.brass],
      "Brass theme": [finalTheme.lead, coda.lead], Violins: [finalTheme.violins, coda.violins], Choir: [finalTheme.choir, coda.choir], Basses: [finalTheme.bass, coda.bass],
      Harp: [finalTheme.harp, coda.harp], Taiko: [place(finalTheme.toms, FINAL_THEME), codaHits], "Big drum": [place(bigClimax, FINAL_THEME), place(bigClimax, FINAL_CODA - 1), rest(1)],
      "Brass hits": [finalTheme.stabs, coda.stabs], FX: [hit, rest(FINAL_THEME / 2 - 1), hitSoft, rest(FINAL_THEME / 2 - 1), hit, rest(FINAL_CODA - 2), hit]}},
    {name: "Outro", bars: OUTRO, play: {Piano: outroPiano, Strings: outroStrings, Choir: outroChoir, Harp: [outroHarp], Basses: outroBass, Wind: outroWind,
      "Strings volume": auto.stringsOutro, "Strings filter": auto.stringsOutroFilter, "Master volume": auto.masterFade}},
  ];
  return buildProject({name: "Last Stand", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
