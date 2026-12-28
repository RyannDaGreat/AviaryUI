/**
 * "Iron Crown": boss battle music in D minor at 140 BPM. A drone, a heartbeat of taiko and a filtered staccato ostinato open it; the
 * verse drives half-time under the ostinato, a snare roll and riser lead into the brass theme over the full band (choir, strings,
 * taiko, kick and bass pumping together), a second verse climbs, a break strips to bells and choir, and the final theme adds
 * four-on-the-floor kicks and a doubled lead. The last bars return to the drone and the heartbeat, so the loop flows into its head.
 *
 * Harmony (one chord per bar): theme Dm - Bb - C - A (i - VI - VII - V, the A major from harmonic minor), twice;
 * verse B: Dm - Gm - Bb - A; break: Bb - F - Gm - A.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {createChannel, createEffect, PALETTE} from "../../../../beats/src/model/project.js";
import {
  BAR, BEAT, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, withSemis, humanize, crescendo, transpose, scaleVel,
  window_, joinBars, snareRoll, pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "../../../../beats/src/demos/compose.js";

export const BPM = 140;
export const NAME = "Iron Crown";

/** Section lengths in bars. */
const INTRO = 8, VERSE = 16, BUILD = 4, THEME = 16, VERSE_B = 8, BREAK = 8, FINAL = 16, OUTRO = 8;
/** Lengths in seconds of the kit's riser and reverse crash: started so that they end on the next downbeat. */
const RISER_SECONDS = 4, REVERSE_CRASH_SECONDS = 2;
const TICKS_PER_SECOND = BEAT * BPM / 60;
/** Ticks a held chord runs into the next bar, so two chords cross over instead of leaving a hole. */
const PAD_OVERLAP = STEP;
/** Ticks of a staccato ostinato note, and of a brass stab. */
const STACCATO = 14, STAB = 40;
/** Bar of the tom roll in a build. */
const TOM_ROLL_BARS = 2;

const COLOR = {drums: PALETTE[0], kick: PALETTE[1], bass: PALETTE[6], ostinato: PALETTE[4], brass: PALETTE[8], strings: PALETTE[5], choir: PALETTE[7],
  fx: PALETTE[9], bell: PALETTE[3], auto: PALETTE[2]};

const chords = list => list.map(([root, quality]) => chord(root, quality));
const THEME_CHORDS = chords([["D4", "min"], ["Bb3", "maj"], ["C4", "maj"], ["A3", "maj"]]);
const THEME_ROOTS = ["D3", "Bb2", "C3", "A2"].map(pitch);
const VERSE_B_CHORDS = chords([["D4", "min"], ["G3", "min"], ["Bb3", "maj"], ["A3", "maj"]]);
const VERSE_B_ROOTS = ["D3", "G2", "Bb2", "A2"].map(pitch);
const BREAK_CHORDS = chords([["Bb3", "maj"], ["F4", "maj"], ["G3", "min"], ["A3", "maj"]]);
const BREAK_ROOTS = ["Bb2", "F3", "G2", "A2"].map(pitch);
const BRASS_CENTER = pitch("G4"), STRINGS_CENTER = pitch("D5"), CHOIR_CENTER = pitch("A4"), BELL_CENTER = pitch("A5");

/** The brass theme over Dm - Bb - C - A, a call and an answer that climbs and falls back; one text per bar in sixteenths. */
const THEME_LINE = joinBars([
  "D6:6 C6:2 D6:4 F6:4", "F6:6 D6:2 Bb5:4 D6:4", "E6:6 G6:2 E6:4 C6:4", "C#6:6 E6:2 A6:4 G6:2 E6:2",
  "A6:4 G6:2 F6:2 D6:8", "F6:4 G6:4 Bb6:8", "C7:4 Bb6:2 A6:2 G6:8", "A6:2 G6:2 F6:2 E6:2 D6:2 C#6:2 -:4",
]);
/** The bell motif of the break, over Bb - F - Gm - A, twice. */
const BELL_LINE = joinBars(["D6:4 -:4 F6:4 -:4", "C6:4 -:4 A5:4 -:4", "D6:4 -:4 G6:4 -:4", "E6:8 C#6:4 A5:4"]);

/** The ostinato: sixteenths accented 3+3+3+3+2+2, ending each bar on a rising fifth-octave-fifth figure over its root. */
const OSTINATO_RHYTHM = withSemis(hits("xooxooxooxooxoxo", {dur: STACCATO}), [0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 7, 12, 7]);
const TOM_LOW = "X.....x.....x...", TOM_MID = "...x.....x....x.";

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.9, snare: 0.6, hats: 0.35, drums: 0.6, bass: 0.62, sub: 0.45, ostinato: 0.62, brass: 0.62, strings: 0.5, choir: 0.5, bell: 0.45, fx: 0.55, wind: 0.3,
  reverb: 0.65, delay: 0.35, master: 0.8};
const DIP = 0.55, SWELL = 1.15;
const CLOSED = 400, OPEN = 20000;

/**
 * Pure function. Tick where a sample of `seconds` length must start to end exactly `bars` bars after a pattern's start.
 *
 * Examples:
 *     >>> endingAt(4, 4)  // 4 bars of 384 ticks minus 4 s of 224 ticks per second = 640
 */
const endingAt = (bars, seconds) => Math.round(bars * BAR - seconds * TICKS_PER_SECOND);

/** Pure function. One sustained chord per bar, slightly overlapping the next. */
const holds = (sets, vel, bars = 1) => slotNotes(sets, bars * BAR, [{tick: 0, dur: bars * BAR + PAD_OVERLAP, vel}]);

/** Pure function. The ostinato over bar roots, `octave` semitones up. */
const ostinatoNotes = (roots, octave) => slotNotes(roots.map(root => root + octave), BAR, OSTINATO_RHYTHM);

export default function build() {
  // Mixer
  const reverb = insert("Hall", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 9000}), createEffect("reverb", {decay: 4.5, predelay: 0.03, damping: 5500, mix: 1})], {volume: LEVEL.reverb});
  const echo = insert("Echo", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.4, pingpong: true, tone: 3500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 60, midGain: -3, midFreq: 350})], {volume: LEVEL.kick});
  const pump = (threshold = -30) => createEffect("compressor", {threshold, ratio: 6, attack: 0.003, release: 0.16, knee: 4, sidechain: kickBus.id});
  const drumBus = insert("Drums", COLOR.drums, [createEffect("eq", {lowCut: 35, lowGain: 2, lowFreq: 80}), createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.015, release: 0.2, knee: 6})],
    {volume: LEVEL.drums, sends: [[reverb, 0.22]]});
  const snareBus = insert("Snare", COLOR.drums, [createEffect("eq", {lowCut: 150, midGain: 1.5, midFreq: 250}), createEffect("compressor", {threshold: -16, ratio: 4, attack: 0.004, release: 0.1})],
    {volume: LEVEL.snare, sends: [[reverb, 0.25]]});
  const hatBus = insert("Hats", COLOR.drums, [createEffect("eq", {lowCut: 700, highGain: 1})], {volume: LEVEL.hats, pan: 0.15, sends: [[reverb, 0.06]]});
  const bassFilter = createEffect("filter", {filterType: "lowpass", cutoff: 1800, resonance: 2.5, lfoSync: "1/8", lfoDepth: 0, mix: 1});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30}), bassFilter, createEffect("distortion", {mode: "hard", drive: 0.35, tone: 6000, mix: 0.45}), pump(-26)], {volume: LEVEL.bass});
  const subBus = insert("Sub", COLOR.bass, [createEffect("eq", {lowCut: 26, highCut: 180}), pump(-28)], {volume: LEVEL.sub});
  const ostinatoFilter = createEffect("filter", {filterType: "lowpass", cutoff: OPEN, resonance: 1.5});
  const ostinatoBus = insert("Ostinato", COLOR.ostinato, [createEffect("eq", {lowCut: 100}), ostinatoFilter,
    createEffect("compressor", {threshold: -26, ratio: 3, attack: 0.005, release: 0.1})], {volume: LEVEL.ostinato, sends: [[reverb, 0.15]]});
  const brassBus = insert("Brass", COLOR.brass, [createEffect("eq", {lowCut: 120, midGain: -2, midFreq: 1500}), createEffect("distortion", {mode: "soft", drive: 0.25, mix: 0.3}),
    createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.25})], {volume: LEVEL.brass, sends: [[reverb, 0.3], [echo, 0.08]]});
  const stringsFilter = createEffect("filter", {filterType: "lowpass", cutoff: OPEN, resonance: 1});
  const stringsBus = insert("Strings", COLOR.strings, [createEffect("eq", {lowCut: 130}), stringsFilter, createEffect("chorus", {rate: 0.3, depth: 5, mix: 0.25}), pump(-34)],
    {volume: LEVEL.strings, sends: [[reverb, 0.4]]});
  const choirBus = insert("Choir", COLOR.choir, [createEffect("eq", {lowCut: 180}), pump(-36)], {volume: LEVEL.choir, sends: [[reverb, 0.5]]});
  const bellBus = insert("Bells", COLOR.bell, [createEffect("eq", {lowCut: 400, highCut: 9000})], {volume: LEVEL.bell, pan: 0.15, sends: [[echo, 0.45], [reverb, 0.55]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 40})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const windBus = insert("Wind", COLOR.fx, [createEffect("eq", {lowCut: 200, highCut: 6000})], {volume: LEVEL.wind, sends: [[reverb, 0.3]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, drumBus, snareBus, hatBus, bassBus, subBus, ostinatoBus, brassBus, stringsBus, choirBus, bellBus, fxBus, windBus, reverb, echo];

  // Instruments
  const synth = (name, params, bus) => createChannel(name, "synth", params, {color: bus.color, mixer: bus.id});
  const fm = (name, params, bus) => createChannel(name, "fm", params, {color: bus.color, mixer: bus.id});
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const surge = (name, preset, bus, params = {}) => createChannel(name, "websurge", {patch: `Factory/${preset}`, octave: 0, gain: 0.8, ...params}, {color: bus.color, mixer: bus.id});
  const STACCATO_PARAMS = {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 3, spread: 15, cutoff: 1800, resonance: 0.8, filterEnv: 2, keyTrack: 0.5, fD: 0.09, fS: 0.35,
    aA: 0.004, aD: 0.1, aS: 0.2, aR: 0.05, gain: 0.35};
  const BRASS_PARAMS = {wave1: "saw", wave2: "saw", osc2Detune: 6, unison: 3, spread: 15, cutoff: 900, resonance: 2, filterEnv: 2.6, keyTrack: 0.5, fA: 0.06, fD: 0.2, fS: 0.55, fR: 0.12,
    aA: 0.04, aD: 0.2, aS: 0.75, aR: 0.15, gain: 0.35};
  const ostinatoLow = synth("Ostinato", STACCATO_PARAMS, ostinatoBus);
  const ostinatoHigh = synth("Ostinato high", {...STACCATO_PARAMS, cutoff: 3500, octave: 1, gain: 0.25}, ostinatoBus);
  const brassLead = synth("Brass lead", {...BRASS_PARAMS, cutoff: 1100, resonance: 1.5, filterEnv: 3, keyTrack: 0.6, fD: 0.3, fS: 0.65, fR: 0.2, aA: 0.07, aR: 0.25, aS: 0.85,
    lfoRate: 5, lfoPitch: 10, mono: true, glide: 0.02, gain: 0.4}, brassBus);
  const brassHigh = synth("Brass lead (octave)", {...BRASS_PARAMS, cutoff: 2200, resonance: 1.2, filterEnv: 2, aA: 0.06, mono: true, octave: 1, gain: 0.25}, brassBus);
  const brassSwell = synth("Brass swell", {...BRASS_PARAMS, cutoff: 700, resonance: 1.5, filterEnv: 3, fA: 0.5, fD: 0.8, fS: 0.7, fR: 0.4, aA: 0.35, aD: 0.4, aS: 0.85, aR: 0.5, lfoRate: 5, lfoPitch: 5, gain: 0.3}, brassBus);
  const brassHits = surge("Brass hits", "Brass/Synth Brass 2", brassBus, {gain: 0.7});
  const strings = synth("Strings", {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 5, spread: 18, cutoff: 2800, resonance: 0.7, filterEnv: 0, keyTrack: 0.5, aA: 0.35, aD: 0.5, aS: 0.9, aR: 0.6,
    lfoRate: 5.5, lfoPitch: 4, gain: 0.28}, stringsBus);
  const choir = surge("Choir", "Pads/Retro Choir", choirBus, {gain: 0.8});
  const bell = fm("Glass bell", {algorithm: "parallel", ratio1: 1, ratio2: 3.5, ratio3: 5.2, index2: 3, index3: 1.5, mA: 0.001, mD: 1.2, mS: 0, mR: 1, aA: 0.001, aD: 2.5, aS: 0, aR: 1.5, gain: 0.4}, bellBus);
  const bass = synth("Bass", {wave1: "saw", wave2: "square", oscMix: 0.35, sub: 0.4, cutoff: 700, resonance: 2.2, filterEnv: 2, keyTrack: 0.3, fD: 0.12, fS: 0.3, aA: 0.003, aD: 0.2, aS: 0.8, aR: 0.05,
    mono: true, gain: 0.5}, bassBus);
  const sub = synth("Sub", {wave1: "sine", wave2: "sine", oscMix: 0, cutoff: 300, resonance: 0, aA: 0.01, aD: 0.3, aS: 1, aR: 0.08, mono: true, gain: 0.55}, subBus);
  const wind = synth("Wind", {wave1: "triangle", wave2: "sine", oscMix: 0.3, noise: 0.7, filterType: "bandpass", cutoff: 800, resonance: 3, filterEnv: 3, keyTrack: 0.3, fA: 2.5, fD: 1, fS: 0.5, fR: 1.5,
    aA: 1.5, aD: 1, aS: 0.9, aR: 1.5, lfoRate: 0.15, lfoCutoff: 0.8, gain: 0.35}, windBus);
  const kick = drum("Kick", "kick-punch", kickBus);
  const bigDrum = drum("Big drum", "kick-deep", drumBus, {tune: -5});
  const snare = drum("Snare", "snare-fat", snareBus);
  const clap = drum("Clap", "clap", snareBus, {gain: 0.6});
  const hat = drum("Hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const taikoLow = drum("Taiko low", "tom-low", drumBus, {tune: -7});
  const taikoMid = drum("Taiko mid", "tom-mid", drumBus, {tune: -5});
  const impact = drum("Impact", "impact", fxBus);
  const crash = drum("Crash", "crash", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const channels = [kick, bigDrum, snare, clap, hat, openHat, taikoLow, taikoMid, bass, sub, ostinatoLow, ostinatoHigh, brassLead, brassHigh, brassSwell, brassHits, strings, choir, bell, wind, impact, crash, riser, reverseCrash];

  // Chords and bass for each progression
  const loose = (notes, seed, vel = 0.05, timing = 2) => humanize(notes, {seed, vel, timing});
  const set = (name, chordSet, roots, seed) => {
    const bars = roots.length;
    return {
      strings: pattern(`Strings ${name}`, bars, COLOR.strings, [[strings, holds(voiceLead(chordSet, STRINGS_CENTER), 0.7)]]),
      brass: pattern(`Brass chords ${name}`, bars, COLOR.brass, [[brassSwell, holds(voiceLead(chordSet, BRASS_CENTER), 0.8)]]),
      choir: pattern(`Choir ${name}`, bars, COLOR.choir, [[choir, holds(voiceLead(chordSet, CHOIR_CENTER), 0.7)]]),
      ostinato: pattern(`Ostinato ${name}`, bars, COLOR.ostinato, [[ostinatoLow, loose(ostinatoNotes(roots, 12), seed, 0.06)]]),
      ostinatoFull: pattern(`Ostinato ${name} (full)`, bars, COLOR.ostinato, [[ostinatoLow, loose(scaleVel(ostinatoNotes(roots, 12), 1.1), seed + 1, 0.05)], [ostinatoHigh, loose(ostinatoNotes(roots, 24), seed + 2, 0.05)]]),
      bass: pattern(`Bass ${name}`, bars, COLOR.bass, [[bass, loose(slotNotes(roots, BAR, withSemis(hits("x.xx.xx.x.xx.x.x", {dur: STEP * 1.6}), [0, 0, 12, 0, 0, 12, 0, 0, 0, 12])), seed + 3, 0.05)]]),
      bassHalf: pattern(`Bass ${name} (half-time)`, bars, COLOR.bass, [[bass, loose(slotNotes(roots, BAR, [{tick: 0, dur: 6 * STEP, vel: 0.9}, {tick: 6 * STEP, dur: 2 * STEP, vel: 0.6}, {tick: 8 * STEP, dur: 6 * STEP, vel: 0.85}, {tick: 14 * STEP, dur: STEP, vel: 0.6, semis: 12}]), seed + 4, 0.04)]]),
      sub: pattern(`Sub ${name}`, bars, COLOR.bass, [[sub, slotNotes(roots.map(root => root), BAR, [{tick: 0, dur: BAR - STEP, vel: 0.85}])]]),
      stabs: pattern(`Brass hits ${name}`, bars, COLOR.brass, [[brassHits, loose(slotNotes(voiceLead(chordSet, pitch("E4")), BAR, [{tick: 0, dur: STAB, vel: 0.9}, {tick: 6 * STEP, dur: STAB, vel: 0.7}]), seed + 5, 0.04)]]),
    };
  };
  const T = set("theme", THEME_CHORDS, THEME_ROOTS, 10), V = set("verse B", VERSE_B_CHORDS, VERSE_B_ROOTS, 20), B = set("break", BREAK_CHORDS, BREAK_ROOTS, 30);

  // Theme and the break's bells
  const theme = transpose(melody(THEME_LINE, {gate: 0.95, vel: 0.85}), 0);
  const themeLead = pattern("Brass theme", 8, COLOR.brass, [[brassLead, loose(theme, 40, 0.05)]]);
  const themeOctave = pattern("Brass theme (octave)", 8, COLOR.brass, [[brassHigh, loose(theme, 41, 0.05)]]);
  const bells = pattern("Bells", 8, COLOR.bell, [[bell, loose(melody(BELL_LINE + " " + BELL_LINE, {gate: 0.95, vel: 0.65}), 42, 0.05)]]);

  // Drums
  const kitLoose = (name, bars, parts) => pattern(name, bars, COLOR.drums, parts.map(([channel, steps, amount = 0.06]) => [channel, humanize(hits(steps), {seed: steps.length + bars, vel: amount, timing: 1})]));
  const heart = kitLoose("Heartbeat", 1, [[taikoLow, "X.......x.......", 0.03]]);
  const verseBeat = kitLoose("Beat (verse)", 2, [[kick, "x.....x...x..... x..x..x.....x.x.", 0.04], [snare, "........x....... ........x......x"], [clap, "........x....... ........x......."],
    [taikoLow, ".....g.......g.. ..............g."], [hat, "x.x.x.x.x.x.x.x. x.x.x.x.x.x.xgxg", 0.1]]);
  const themeBeat = kitLoose("Beat (theme)", 2, [[kick, "x..x..x.x..x..x. x..x..x.x.x...x.", 0.04], [snare, "....x.......x... ....x.......x..x"], [clap, "....x.......x... ....x.......x..."],
    [hat, "xgxgxgxgxgxgxgxg xgxgxgxgxgxgxgxg", 0.1], [openHat, "..x...x...x...x. ..x...x...x...x."]]);
  const finalBeat = kitLoose("Beat (final)", 2, [[kick, "x...x...x...x... x...x...x...x..x", 0.03], [snare, "....x.......x... ....x.......x.xx"], [clap, "....x.......x... ....x.......x..."],
    [hat, "xxgxxxgxxxgxxxgx xxgxxxgxxxgxxxgx", 0.1], [openHat, "..x...x...x...x. ..x...x...x...x."], [taikoLow, "X..x..x.X..x..x. X..x..x.X..x....", 0.05], [taikoMid, "...x..x.....x... ...x..x.....x.x."]]);
  const breakBeat = kitLoose("Beat (break)", 1, [[taikoLow, "X.......x.......", 0.03], [kick, "x.......x.......", 0.03], [snare, "........x.......", 0.03]]);
  const bigSparse = kitLoose("Big drum", 1, [[bigDrum, "X...............", 0.02]]);
  const bigClimax = kitLoose("Big drum (climax)", 1, [[bigDrum, "X.......x.......", 0.02]]);
  const tomsDrive = pattern("Taiko drive", 1, COLOR.drums, [[taikoLow, hits(TOM_LOW)], [taikoMid, hits(TOM_MID)]]);
  const hit = pattern("Hit", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("X")]]);
  const hitSoft = pattern("Impact", 1, COLOR.fx, [[impact, scaleVel(hits("X"), 0.7)]]);

  // Rises into a downbeat: snare roll, tom roll, riser and reverse crash, the ostinato stops one beat early
  const rise = (name, bars, roots, chordSet, seed) => {
    const stopped = notes => window_(notes, 0, bars * BAR - BEAT);
    return {
      ostinato: pattern(`${name}: ostinato`, bars, COLOR.ostinato, [[ostinatoLow, loose(stopped(crescendo(ostinatoNotes(roots, 12), 0.6, 1.1)), seed, 0.05)],
        [ostinatoHigh, loose(stopped(crescendo(ostinatoNotes(roots, 24), 0.5, 1.1)), seed + 1, 0.05)]]),
      snare: pattern(`${name}: snare roll`, bars, COLOR.drums, [[snare, snareRoll(bars)]]),
      toms: pattern(`${name}: toms`, TOM_ROLL_BARS, COLOR.drums, [[taikoLow, crescendo(hits("x.".repeat(8 * TOM_ROLL_BARS)), 0.4, 1)], [taikoMid, crescendo(hits(".x".repeat(8 * TOM_ROLL_BARS)), 0.4, 1)]]),
      fx: pattern(`${name}: riser`, bars, COLOR.fx, [[riser, hits("x", {offset: endingAt(bars, RISER_SECONDS)})], [reverseCrash, hits("x", {offset: endingAt(bars, REVERSE_CRASH_SECONDS)})]]),
    };
  };
  const buildRise = rise("Build", BUILD, ["Bb2", "Bb2", "A2", "A2"].map(pitch), chords([["Bb3", "maj"], ["Bb3", "maj"], ["A3", "maj"], ["A3", "maj"]]), 50);
  const breakRise = rise("Break build", 4, ["Bb2", "F3", "G2", "A2"].map(pitch), BREAK_CHORDS, 60);
  const buildStrings = pattern("Build: strings", BUILD, COLOR.strings, [[strings, holds(voiceLead(chords([["Bb3", "maj"], ["Bb3", "maj"], ["A3", "maj"], ["A3", "maj"]]), STRINGS_CENTER), 0.8)]]);
  const buildBrass = pattern("Build: brass", BUILD, COLOR.brass, [[brassSwell, holds(voiceLead(chords([["Bb3", "maj"], ["Bb3", "maj"], ["A3", "maj"], ["A3", "maj"]]), BRASS_CENTER), 0.85)]]);

  // Intro and outro: a drone D with a fifth, a heartbeat, wind; the ostinato breathes behind a closed filter
  const droneNotes = (bars, vel) => ["D3", "A3"].map(name => ({tick: 0, dur: bars * BAR, vel, pitch: pitch(name)}));
  const droneSub = pattern("Drone (sub)", INTRO, COLOR.bass, [[sub, [{tick: 0, dur: INTRO * BAR, vel: 0.85, pitch: pitch("D3")}]]]);
  const droneWind = pattern("Wind", INTRO, COLOR.fx, [[wind, droneNotes(INTRO, 0.65)]]);
  const droneStrings = pattern("Drone strings", INTRO, COLOR.strings, [[strings, [{tick: 0, dur: INTRO * BAR, vel: 0.5, pitch: pitch("D4")}, {tick: 0, dur: INTRO * BAR, vel: 0.5, pitch: pitch("A4")}, {tick: 0, dur: INTRO * BAR, vel: 0.5, pitch: pitch("F5")}]]]);
  const ostinatoDim = pattern("Ostinato (dim)", 4, COLOR.ostinato, [[ostinatoLow, loose(scaleVel(ostinatoNotes(THEME_ROOTS, 12), 0.7), 70, 0.05)]]);
  const impacts = pattern("Impacts", 4, COLOR.fx, [[impact, scaleVel(hits("X"), 0.55)]]);

  // Automation: every curve ends where the next part expects the parameter
  const stringsVolume = param(stringsBus, "volume"), ostinatoCutoff = param(ostinatoBus, "cutoff", ostinatoFilter), bassCutoff = param(bassBus, "cutoff", bassFilter);
  const auto = {
    ostinatoOpen: automation("Ostinato filter opens", COLOR.auto, ostinatoCutoff, [[0, CLOSED], [INTRO * BAR, OPEN]]),
    ostinatoClose: automation("Ostinato filter closes", COLOR.auto, ostinatoCutoff, [[0, OPEN], [OUTRO * BAR, CLOSED]]),
    windIn: automation("Wind swell", COLOR.auto, param(windBus, "volume"), [[0, LEVEL.wind * DIP], [INTRO * BAR, LEVEL.wind]]),
    windOut: automation("Wind fades", COLOR.auto, param(windBus, "volume"), [[0, LEVEL.wind], [OUTRO * BAR, LEVEL.wind * DIP]]),
    stringsIn: automation("Strings swell", COLOR.auto, stringsVolume, [[0, LEVEL.strings * DIP], [INTRO * BAR, LEVEL.strings * DIP]]),
    stringsRise: automation("Strings crescendo", COLOR.auto, stringsVolume, [[0, LEVEL.strings * DIP], [BUILD * BAR, LEVEL.strings * SWELL]]),
    stringsSettle: automation("Strings settle", COLOR.auto, stringsVolume, [[0, LEVEL.strings * SWELL], [BAR, LEVEL.strings]]),
    stringsBreak: automation("Strings dip", COLOR.auto, stringsVolume, [[0, LEVEL.strings], [BAR, LEVEL.strings * DIP]]),
    stringsOut: automation("Strings fade", COLOR.auto, stringsVolume, [[0, LEVEL.strings], [OUTRO * BAR, LEVEL.strings * DIP]]),
    bassOpen: automation("Bass filter opens", COLOR.auto, bassCutoff, [[0, 700], [VERSE * BAR, 2600]]),
    bassSettle: automation("Bass filter settles", COLOR.auto, bassCutoff, [[0, 2600], [BAR, 1800]]),
    reverbBreak: automation("Hall swells", COLOR.auto, param(reverb, "volume"), [[0, LEVEL.reverb], [BREAK * BAR / 2, LEVEL.reverb * 1.5], [BREAK * BAR, LEVEL.reverb]]),
  };

  const rows = [["Drums", "drums"], ["Fills", "drums"], ["Bass", "bass"], ["Sub", "bass"], ["Ostinato", "ostinato"], ["Brass theme", "brass"], ["Brass octave", "brass"], ["Brass chords", "brass"],
    ["Brass hits", "brass"], ["Strings", "strings"], ["Choir", "choir"], ["Bells", "bell"], ["FX", "fx"], ["Wind", "fx"], ["Ostinato filter", "auto"], ["Bass filter", "auto"], ["Strings volume", "auto"],
    ["Wind volume", "auto"], ["Hall volume", "auto"]].map(([name, color]) => ({name, color: COLOR[color]}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {Sub: droneSub, Wind: droneWind, Strings: droneStrings, Drums: [place(heart, INTRO)], Ostinato: [rest(4), ostinatoDim], "Ostinato filter": auto.ostinatoOpen, "Wind volume": auto.windIn,
      "Strings volume": auto.stringsIn, FX: [impacts, rest(4)]}},
    {name: "Verse", bars: VERSE, play: {Drums: verseBeat, Bass: T.bassHalf, Sub: T.sub, Ostinato: T.ostinato,
      Strings: [rest(8), T.strings, T.strings], "Brass hits": [rest(12), T.stabs], "Bass filter": auto.bassOpen, FX: [hit]}},
    {name: "Build", bars: BUILD, play: {Ostinato: buildRise.ostinato, Strings: buildStrings, "Brass chords": buildBrass, Drums: [rest(BUILD - TOM_ROLL_BARS), buildRise.toms], Fills: buildRise.snare, FX: buildRise.fx, "Strings volume": auto.stringsRise}},
    {name: "Theme", bars: THEME, play: {Drums: themeBeat, Bass: T.bass, Sub: T.sub, Ostinato: T.ostinatoFull, "Brass theme": [themeLead, themeLead], "Brass octave": [rest(8), themeOctave], "Brass chords": T.brass,
      Strings: T.strings, Choir: T.choir, FX: [hit, rest(7), hitSoft, rest(7)], "Strings volume": auto.stringsSettle}},
    {name: "Verse B", bars: VERSE_B, play: {Drums: verseBeat, Bass: V.bass, Sub: V.sub, Ostinato: V.ostinatoFull, Strings: V.strings, "Brass hits": V.stabs, Choir: [rest(4), V.choir], "Bass filter": auto.bassSettle, FX: [hit]}},
    {name: "Break", bars: BREAK, play: {Drums: [place(breakBeat, 4), rest(4)], Bells: bells, Choir: B.choir, Strings: B.strings, Sub: B.sub, Ostinato: [rest(4), breakRise.ostinato], Fills: [rest(4), breakRise.snare], "Brass chords": [rest(4), B.brass],
      FX: [rest(4), breakRise.fx], "Strings volume": auto.stringsBreak, "Hall volume": auto.reverbBreak}},
    {name: "Final", bars: FINAL, play: {Drums: finalBeat, Bass: T.bass, Sub: T.sub, Ostinato: T.ostinatoFull, "Brass theme": [themeLead, themeLead], "Brass octave": [themeOctave, themeOctave], "Brass chords": T.brass,
      "Brass hits": T.stabs, Strings: T.strings, Choir: T.choir, Bells: [rest(8), bells], FX: [hit, rest(7), hit, rest(7)], "Strings volume": auto.stringsSettle}},
    {name: "Outro", bars: OUTRO, play: {Sub: droneSub, Wind: droneWind, Strings: droneStrings, Drums: [place(heart, OUTRO)], Ostinato: [place(ostinatoDim, 4), rest(4)], "Ostinato filter": auto.ostinatoClose, "Wind volume": auto.windOut,
      "Strings volume": auto.stringsOut, FX: [rest(4), impacts]}},
  ];
  return buildProject({name: NAME, bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
