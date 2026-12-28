/**
 * "Still Water": ambient downtempo in F lydian at 84 BPM. Three slow pad layers (detuned saws behind a filter that
 * a slow LFO sweeps, a glassy high pad and a soft FM pad) and a wind noise bed carry the song; a soft electric piano
 * comps over them, a round sub bass sits under, and a glass-bell melody falls into a long ping-pong echo and a huge
 * reverb. The beat is very quiet: soft kick, snap, brushed shaker and ghost hats. After a pad-only breakdown that
 * closes the filters and floods the reverb, the groove comes back and the song fades into the wind.
 *
 * Harmony (one chord per bar, F lydian: the B is natural, so the II chord is a plain G major):
 *   A  Fmaj9 – Gadd9 – Am7 – Cmaj7
 *   B  Fmaj9 – Gadd9 – Dm7 – Cmaj7
 *   C  Dm7 – Bm7b5 – Fmaj9 – Gadd9 (the breakdown, twice)
 * Chords are voiced open (root, fifth, seventh, ninth, third an octave up), which keeps semitone clashes out of the pads.
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, BEAT, STEP, pitch, chord, hits, melody, slotNotes, arpeggio, humanize, repeat, transpose, scaleVel, strum, joinBars,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 84;
/** Off-beat sixteenths land late by this fraction of the maximum shuffle: a relaxed feel. */
const SWING = 0.25;

/** Section lengths in bars. */
const INTRO = 8, RISE = 8, GROOVE = 12, FULL = 12, BREAKDOWN = 8, RETURN = 8, OUTRO = 10;
/** Bars in one chord loop. */
const LOOP = 4;
/** Ticks a pad note runs into the next bar: the chords cross-fade. */
const PAD_OVERLAP = 2 * STEP;
/** Ticks between the notes of a strummed chord, and how far (ticks) humanized notes may drift off the grid. */
const STRUM_TICKS = 5, DRIFT = 3;

const COLOR = {pad: PALETTE[5], glass: PALETTE[3], soft: PALETTE[7], wind: PALETTE[1], keys: PALETTE[4], bell: PALETTE[8], pluck: PALETTE[2],
  bass: PALETTE[6], drums: PALETTE[0], vinyl: PALETTE[9], fx: PALETTE[9], auto: PALETTE[3]};

/**
 * Pure function. An open voicing of a chord: root, fifth, seventh and ninth in place, the third an octave up. Spread
 * like this the chord has no semitone between its voices (a ninth chord closed up would put the 9th next to the 3rd).
 * The 9th of a minor chord is dropped for the same reason (the 3rd up an octave would sit a semitone above it).
 *
 * Args:
 *     root (string): pitch name of the root, e.g. "F4"
 *     quality (string): a chord quality of compose.js
 *
 * Returns:
 *     number[]: MIDI pitches, lowest first
 *
 * Examples:
 *     >>> openVoicing("F4", "maj9")  // [53, 60, 64, 67, 69]  (F C E G A)
 *     >>> openVoicing("A4", "min7")  // [57, 64, 67, 72]      (A E G C)
 */
function openVoicing(root, quality) {
  const [base, third, ...others] = chord(root, quality);
  const upper = quality.startsWith("min") ? others.filter(tone => tone - base < 12) : others;
  return [base, ...upper, third + 12].sort((a, b) => a - b);
}

/**
 * Pure function. The voicings of a progression.
 *
 * Examples:
 *     >>> voicings([["F4", "maj9"], ["G4", "add9"]])  // [[53, 60, 64, 67, 69], [55, 62, 69, 71]]
 */
const voicings = list => list.map(([root, quality]) => openVoicing(root, quality));

/** The three four-bar progressions, the breakdown and the outro (see the header). */
const PROG_A = [["F4", "maj9"], ["G4", "add9"], ["A4", "min7"], ["C4", "maj7"]];
const PROG_B = [["F4", "maj9"], ["G4", "add9"], ["D4", "min7"], ["C4", "maj7"]];
const PROG_C = [["D4", "min7"], ["B3", "m7b5"], ["F4", "maj9"], ["G4", "add9"]];
const PROG_OUT = [["F4", "maj9"], ["G4", "add9"], ["F4", "maj9"], ["G4", "add9"], ["F4", "maj9"], ["G4", "add9"], ["F4", "maj9"], ["F4", "maj9"], ["F4", "maj9"], ["F4", "maj9"]];
const ROOTS_A = ["F2", "G2", "A2", "C3"].map(pitch);
const ROOTS_B = ["F2", "G2", "D3", "C3"].map(pitch);
const ROOTS_C = ["D3", "B2", "F2", "G2"].map(pitch);
const ROOTS_OUT = ["F2", "G2", "F2", "G2", "F2", "G2", "F2", "F2", "F2", "F2"].map(pitch);

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {pad: 0.36, glass: 0.28, soft: 0.3, wind: 0.3, keys: 0.7, bell: 0.6, pluck: 0.5, bass: 0.8, drums: 0.8, vinyl: 0.25,
  reverb: 0.7, delayLong: 0.5, delayShort: 0.4, master: 1};
/** Factors of a resting volume that the swells use. */
const WIND_SWELL = 1.6, REVERB_SWELL = 1.4, DELAY_SWELL = 1.5;
/** Filter cutoffs (Hz): the pad filter closed at the start, its open resting place, the breakdown dip, the outro end; the keys' breakdown dip. */
const PAD_CLOSED = 300, PAD_OPEN = 12000, PAD_DIP = 1500, PAD_OUTRO = 400, KEYS_DIP = 700, OPEN = 20000;
/** Master volume at the very end of the fade. */
const FADE_END = 0.12;
/** The pad and the wind start the song at this fraction of their resting volume, so the first bars are quiet but not silent. */
const FADE_IN_START = 0.5;

/** Bell melodies over progression A and progression B, one text per bar in sixteenths. */
const BELL_A = joinBars(["-:4 C6:4 E6:6 D6:2", "B5:6 D6:4 A5:6", "C6:4 E6:4 G6:8", "E6:12 B5:4"]);
const BELL_B = joinBars(["A5:4 C6:4 E6:4 G6:4", "A6:8 G6:4 D6:4", "F6:6 E6:2 C6:8", "E6:12 -:4"]);
/** The breakdown bell line over progression C, twice (the second pass climbs). */
const BELL_C = joinBars(["A5:8 F6:4 E6:4", "D6:8 F6:8", "E6:6 C6:2 A5:8", "B5:8 D6:4 A5:4",
  "C6:4 E6:4 A6:8", "F6:6 D6:2 B5:8", "G6:8 E6:4 C6:4", "D6:12 -:4"]);
/** The outro bell line over the first four outro chords (F – G – F – G). */
const BELL_OUT = joinBars(["C6:4 E6:12", "D6:8 B5:8", "A5:12 -:4", "C6:4 -:12"]);

/** Kick, snap and brushed shaker, two bars; the quiet beat of the groove. */
const KICK_STEPS = "x.....o...x..... x.........x.o...";
const SNAP_STEPS = "....x.......x...";
const SHAKER_STEPS = "o.g.o.g.o.g.o.g.";
const HATS_STEPS = "g.g.o.g.g.g.o.g.";
const RIM_STEPS = "......g.......g.";
/** The bass plays a long root, then a softer one that lands off the beat. */
const BASS_RHYTHM = [{tick: 0, dur: 9 * STEP, vel: 0.8}, {tick: 10 * STEP, dur: 5 * STEP, vel: 0.55}];
/** Rhythm of the electric piano comp: a held chord and a soft answer. */
const COMP_RHYTHM = [{tick: 0, dur: 9 * STEP, vel: 0.6}, {tick: 10 * STEP, dur: 5 * STEP, vel: 0.4}];
/** The order the plucks walk through the chord tones (indices into the tones, wrapping). */
const PLUCK_ORDER = [0, 1, 2, 3, 2, 1, 2, 1];

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 84
 */
export function build() {
  // Mixer
  const reverb = insert("Big reverb", COLOR.fx, [createEffect("eq", {lowCut: 200, highCut: 8000}),
    createEffect("reverb", {decay: 9, predelay: 0.05, damping: 4500, mix: 1})], {volume: LEVEL.reverb});
  const delayLong = insert("Long echo", COLOR.fx, [createEffect("delay", {time: "1/4d", feedback: 0.55, pingpong: true, tone: 3000, mix: 1}), createEffect("eq", {lowCut: 400})],
    {volume: LEVEL.delayLong, sends: [[reverb, 0.3]]});
  const delayShort = insert("Short echo", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.4, pingpong: true, tone: 3500, mix: 1}), createEffect("eq", {lowCut: 400})],
    {volume: LEVEL.delayShort, sends: [[reverb, 0.2]]});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: OPEN, resonance: 1.2, lfoSync: "2/1", lfoDepth: 0.6});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 90}), padFilter, createEffect("chorus", {rate: 0.2, depth: 8, mix: 0.45})],
    {volume: LEVEL.pad, sends: [[reverb, 0.35]]});
  const glassBus = insert("Glass pad", COLOR.glass, [createEffect("eq", {lowCut: 300}), createEffect("chorus", {rate: 0.15, depth: 9, mix: 0.5})],
    {volume: LEVEL.glass, pan: 0.15, sends: [[reverb, 0.5], [delayLong, 0.1]]});
  const softFilter = createEffect("filter", {filterType: "lowpass", cutoff: 5000, resonance: 0.8, lfoSync: "1/1", lfoDepth: 0.4});
  const softBus = insert("Soft pad", COLOR.soft, [createEffect("eq", {lowCut: 150}), softFilter, createEffect("chorus", {rate: 0.12, depth: 10, mix: 0.4})],
    {volume: LEVEL.soft, pan: -0.15, sends: [[reverb, 0.45]]});
  const windFilter = createEffect("filter", {filterType: "bandpass", cutoff: 1200, resonance: 1.5, lfoSync: "2/1", lfoDepth: 1});
  const windBus = insert("Wind", COLOR.wind, [createEffect("eq", {lowCut: 250, highCut: 7000}), windFilter], {volume: LEVEL.wind, sends: [[reverb, 0.4]]});
  const keysFilter = createEffect("filter", {filterType: "lowpass", cutoff: OPEN, resonance: 1});
  const keysBus = insert("Electric piano", COLOR.keys, [createEffect("eq", {lowCut: 140, highCut: 6500}), keysFilter, createEffect("chorus", {rate: 0.5, depth: 6, mix: 0.4}),
    createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.02, release: 0.25})], {volume: LEVEL.keys, pan: -0.1, sends: [[reverb, 0.35], [delayShort, 0.15]]});
  const bellBus = insert("Bell", COLOR.bell, [createEffect("eq", {lowCut: 400, highCut: 9000})], {volume: LEVEL.bell, pan: 0.15, sends: [[delayLong, 0.55], [reverb, 0.55]]});
  const pluckBus = insert("Pluck", COLOR.pluck, [createEffect("eq", {lowCut: 300})], {volume: LEVEL.pluck, pan: -0.2, sends: [[delayShort, 0.45], [reverb, 0.4]]});
  const bassBus = insert("Sub bass", COLOR.bass, [createEffect("eq", {lowCut: 28, highCut: 400}),
    createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.03, release: 0.25})], {volume: LEVEL.bass});
  const drumBus = insert("Drums", COLOR.drums, [createEffect("eq", {lowCut: 40, highCut: 8000}),
    createEffect("distortion", {mode: "crush", bits: 12, downsample: 2, mix: 0.2}), createEffect("compressor", {threshold: -22, ratio: 2.5, attack: 0.02, release: 0.2})],
    {volume: LEVEL.drums, sends: [[reverb, 0.18]]});
  const vinylBus = insert("Vinyl", COLOR.vinyl, [createEffect("eq", {lowCut: 400, highCut: 8000})], {volume: LEVEL.vinyl});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.03, release: 0.3, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, padBus, glassBus, softBus, windBus, keysBus, bellBus, pluckBus, bassBus, drumBus, vinylBus, reverb, delayLong, delayShort];

  // Instruments
  const synth = (name, params, bus) => createChannel(name, "synth", params, {color: bus.color, mixer: bus.id});
  const fm = (name, params, bus) => createChannel(name, "fm", params, {color: bus.color, mixer: bus.id});
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const pad = synth("Deep pad", {wave1: "saw", wave2: "saw", osc2Detune: 12, unison: 5, spread: 28, cutoff: 1200, resonance: 0.8, filterEnv: 0.8, keyTrack: 0.4,
    fA: 3, fD: 3, fS: 0.7, fR: 3, aA: 2.5, aD: 2, aS: 0.9, aR: 3.5, lfoRate: 0.12, lfoCutoff: 0.3, gain: 0.22}, padBus);
  const glass = synth("Glass pad", {wave1: "triangle", wave2: "sine", osc2Semi: 12, osc2Detune: 9, oscMix: 0.5, unison: 3, spread: 22, cutoff: 5000, resonance: 0.6, filterEnv: 0,
    keyTrack: 0.5, aA: 3, aD: 1, aS: 0.9, aR: 4, lfoRate: 0.2, lfoPitch: 6, gain: 0.25}, glassBus);
  const soft = fm("Soft pad", {algorithm: "stack", ratio1: 1, ratio2: 1, ratio3: 2, index2: 1.5, index3: 0.5, feedback: 0.1, mA: 0.6, mD: 0.8, mS: 0.7, mR: 1,
    aA: 1.5, aD: 0.8, aS: 0.8, aR: 3, lfoPitch: 4, gain: 0.25}, softBus);
  const wind = synth("Wind", {wave1: "triangle", wave2: "sine", oscMix: 0.3, noise: 0.7, filterType: "bandpass", cutoff: 800, resonance: 3, filterEnv: 3, keyTrack: 0.3,
    fA: 2.5, fD: 1, fS: 0.5, fR: 1.5, aA: 1.5, aD: 1, aS: 0.9, aR: 1.5, lfoRate: 0.15, lfoCutoff: 0.8, gain: 0.35}, windBus);
  const keys = fm("Electric piano", {algorithm: "parallel", ratio1: 1, ratio2: 14, ratio3: 1, index2: 1.2, index3: 1.5, feedback: 0, mA: 0.001, mD: 0.25, mS: 0.1, mR: 0.2,
    aA: 0.002, aD: 1.4, aS: 0.15, aR: 0.35, gain: 0.45}, keysBus);
  const bell = fm("Glass bell", {algorithm: "parallel", ratio1: 1, ratio2: 3.5, ratio3: 5.2, index2: 3, index3: 1.5, mA: 0.001, mD: 1.2, mS: 0, mR: 1,
    aA: 0.001, aD: 2.5, aS: 0, aR: 1.5, gain: 0.4}, bellBus);
  const pluck = fm("Tine pluck", {algorithm: "pair", ratio1: 1, ratio2: 7, ratio3: 3, index2: 2, index3: 1.2, mA: 0.001, mD: 0.12, mS: 0, mR: 0.1,
    aA: 0.001, aD: 0.5, aS: 0, aR: 0.2, gain: 0.4}, pluckBus);
  const sub = synth("Sub bass", {wave1: "sine", wave2: "triangle", oscMix: 0.2, sub: 0.4, cutoff: 500, resonance: 0.7, filterEnv: 0, keyTrack: 0, aA: 0.01, aD: 0.3, aS: 0.9,
    aR: 0.2, mono: true, glide: 0.03, gain: 0.5}, bassBus);
  const kick = drum("Soft kick", "kick-lofi", drumBus, {gain: 0.6});
  const snap = drum("Snap", "snap", drumBus, {gain: 0.6});
  const rim = drum("Rim", "rim", drumBus, {gain: 0.5});
  const shaker = drum("Brushed shaker", "shaker", drumBus, {cutoff: 7000});
  const hat = drum("Ghost hat", "hat-closed", drumBus, {cutoff: 6000});
  const vinyl = drum("Vinyl", "vinyl", vinylBus);
  const channels = [pad, glass, soft, wind, keys, bell, pluck, sub, kick, snap, rim, shaker, hat, vinyl];

  // Chords: pads, comp, plucks and bass for each progression
  const set = (name, list, roots) => {
    const voiced = voicings(list), bars = list.length;
    const padHold = (vel, tones = voiced) => slotNotes(tones, BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel}]);
    const compSets = voiced.map(tones => tones.slice(1));
    const pluckSets = compSets.map(tones => tones.map(tone => tone + 12));
    return {
      pad: pattern(`Pad ${name}`, bars, COLOR.pad, [[pad, humanize(padHold(0.7), {seed: 1, vel: 0.04})]]),
      glass: pattern(`Glass pad ${name}`, bars, COLOR.glass, [[glass, humanize(padHold(0.6, voiced.map(tones => tones.slice(-3))), {seed: 2, vel: 0.04})]]),
      soft: pattern(`Soft pad ${name}`, bars, COLOR.soft, [[soft, humanize(padHold(0.6), {seed: 3, vel: 0.04})]]),
      keys: pattern(`Keys ${name}`, bars, COLOR.keys, [[keys, humanize(strum(slotNotes(compSets, BAR, COMP_RHYTHM), STRUM_TICKS), {seed: 4, vel: 0.07, timing: DRIFT})]]),
      keysSoft: pattern(`Keys ${name} (soft)`, bars, COLOR.keys, [[keys, humanize(scaleVel(strum(slotNotes(compSets, BAR, COMP_RHYTHM), STRUM_TICKS), 0.7), {seed: 5, vel: 0.05, timing: DRIFT})]]),
      keysSlow: pattern(`Keys ${name} (arpeggio)`, bars, COLOR.keys, [[keys, humanize(arpeggio(compSets, BAR, {stepTicks: BEAT, order: [0, 1, 2, 1], vel: 0.5, gate: 1.8}), {seed: 6, vel: 0.06, timing: DRIFT})]]),
      pluck: pattern(`Pluck ${name}`, bars, COLOR.pluck, [[pluck, humanize(arpeggio(pluckSets, BAR, {stepTicks: STEP * 2, order: PLUCK_ORDER, vel: 0.55, gate: 1.5}), {seed: 7, vel: 0.08, timing: DRIFT})]]),
      bass: pattern(`Bass ${name}`, bars, COLOR.bass, [[sub, humanize(slotNotes(roots, BAR, BASS_RHYTHM), {seed: 8, vel: 0.05, timing: DRIFT})]]),
      bassHold: pattern(`Bass ${name} (long)`, bars, COLOR.bass, [[sub, slotNotes(roots, BAR, [{tick: 0, dur: BAR - STEP / 2, vel: 0.65}])]]),
    };
  };
  const A = set("A", PROG_A, ROOTS_A), B = set("B", PROG_B, ROOTS_B), C = set("C", [...PROG_C, ...PROG_C], [...ROOTS_C, ...ROOTS_C]), OUT = set("outro", PROG_OUT, ROOTS_OUT);
  const C_LATE = set("C (second pass)", PROG_C, ROOTS_C);

  // Melodies
  const bellPattern = (name, text, bars, vel, seed, doubled = false) => pattern(name, bars, COLOR.bell, [
    [bell, humanize(melody(text, {gate: 0.95, vel}), {seed, vel: 0.05, timing: DRIFT})],
    ...(doubled ? [[bell, humanize(scaleVel(transpose(melody(text, {gate: 0.95, vel}), 12), 0.55), {seed: seed + 1, vel: 0.05, timing: DRIFT})]] : [])]);
  const bellA = bellPattern("Bell A", BELL_A, LOOP, 0.7, 10), bellB = bellPattern("Bell B", BELL_B, LOOP, 0.7, 11);
  const bellAHigh = bellPattern("Bell A (octaves)", BELL_A, LOOP, 0.75, 12, true), bellBHigh = bellPattern("Bell B (octaves)", BELL_B, LOOP, 0.75, 13, true);
  const bellBSoft = bellPattern("Bell B (soft)", BELL_B, LOOP, 0.45, 14);
  const bellBreak = bellPattern("Bell breakdown", BELL_C, BREAKDOWN, 0.65, 15);
  const bellOut = bellPattern("Bell outro", BELL_OUT, LOOP, 0.5, 16);

  // Beat
  const loose = (notes, seed) => humanize(notes, {seed, vel: 0.1, timing: DRIFT});
  const beat = pattern("Beat", 2, COLOR.drums, [[kick, loose(hits(KICK_STEPS), 20)], [snap, loose(repeat(hits(SNAP_STEPS), 2, BAR), 21)], [shaker, loose(repeat(hits(SHAKER_STEPS), 2, BAR), 22)]]);
  const beatFull = pattern("Beat (full)", 2, COLOR.drums, [[kick, loose(hits(KICK_STEPS), 23)], [snap, loose(repeat(hits(SNAP_STEPS), 2, BAR), 24)], [shaker, loose(repeat(hits(SHAKER_STEPS), 2, BAR), 25)],
    [hat, loose(repeat(hits(HATS_STEPS), 2, BAR), 26)], [rim, loose(repeat(hits(RIM_STEPS), 2, BAR), 27)]]);
  const shakerOnly = pattern("Shaker", 2, COLOR.drums, [[shaker, loose(scaleVel(repeat(hits(SHAKER_STEPS), 2, BAR), 0.8), 28)]]);
  const crackle = pattern("Vinyl", 1, COLOR.vinyl, [[vinyl, hits("x")]]);

  // Wind: a held fourth and fifth over the root
  const windNotes = (bars, vel) => ["C4", "G4"].map(name => ({tick: 0, dur: bars * BAR, vel, pitch: pitch(name)}));
  const windIntro = pattern("Wind", INTRO, COLOR.wind, [[wind, windNotes(INTRO, 0.65)]]);
  const windBreak = pattern("Wind (breakdown)", BREAKDOWN, COLOR.wind, [[wind, windNotes(BREAKDOWN, 0.65)]]);
  const windOut = pattern("Wind (outro)", OUTRO, COLOR.wind, [[wind, windNotes(OUTRO, 0.6)]]);

  // Automation: every curve ends where the next section expects the parameter
  const padCutoff = param(padBus, "cutoff", padFilter), keysCutoff = param(keysBus, "cutoff", keysFilter);
  const windVolume = param(windBus, "volume"), reverbVolume = param(reverb, "volume"), delayVolume = param(delayLong, "volume");
  const auto = {
    padIn: automation("Pad fade in", COLOR.auto, param(padBus, "volume"), [[0, LEVEL.pad * FADE_IN_START], [4 * BAR, LEVEL.pad]]),
    padOpen: automation("Pad filter opens", COLOR.auto, padCutoff, [[0, PAD_CLOSED], [INTRO * BAR, PAD_OPEN]]),
    windIn: automation("Wind swell", COLOR.auto, windVolume, [[0, LEVEL.wind * FADE_IN_START], [INTRO * BAR, LEVEL.wind]]),
    glassIn: automation("Glass pad fade in", COLOR.auto, param(glassBus, "volume"), [[0, 0], [4 * BAR, LEVEL.glass]]),
    padDip: automation("Pad filter dips", COLOR.auto, padCutoff, [[0, PAD_OPEN], [BREAKDOWN * BAR / 2, PAD_DIP], [BREAKDOWN * BAR, PAD_OPEN]]),
    keysDip: automation("Keys filter dips", COLOR.auto, keysCutoff, [[0, OPEN], [BREAKDOWN * BAR / 2, KEYS_DIP], [BREAKDOWN * BAR, OPEN]]),
    windRise: automation("Wind swells", COLOR.auto, windVolume, [[0, LEVEL.wind], [BREAKDOWN * BAR, LEVEL.wind * WIND_SWELL]]),
    reverbFlood: automation("Reverb floods", COLOR.auto, reverbVolume, [[0, LEVEL.reverb], [BREAKDOWN * BAR / 2, LEVEL.reverb * REVERB_SWELL], [BREAKDOWN * BAR, LEVEL.reverb]]),
    echoFlood: automation("Echo swells", COLOR.auto, delayVolume, [[0, LEVEL.delayLong], [BREAKDOWN * BAR / 2, LEVEL.delayLong * DELAY_SWELL], [BREAKDOWN * BAR, LEVEL.delayLong]]),
    padClose: automation("Pad filter closes", COLOR.auto, padCutoff, [[0, PAD_OPEN], [OUTRO * BAR, PAD_OUTRO]]),
    windFade: automation("Wind outro", COLOR.auto, windVolume, [[0, LEVEL.wind * WIND_SWELL], [OUTRO * BAR, LEVEL.wind]]),
    masterFade: automation("Master fade", COLOR.auto, param(master, "volume"), [[0, LEVEL.master], [2 * BAR, LEVEL.master], [OUTRO * BAR, FADE_END]]),
  };

  // Arrangement
  const rows = [["Deep pad", COLOR.pad], ["Glass pad", COLOR.glass], ["Soft pad", COLOR.soft], ["Wind", COLOR.wind], ["Electric piano", COLOR.keys], ["Bell", COLOR.bell],
    ["Pluck", COLOR.pluck], ["Sub bass", COLOR.bass], ["Drums", COLOR.drums], ["Vinyl", COLOR.vinyl],
    ["Pad volume", COLOR.auto], ["Pad filter", COLOR.auto], ["Glass volume", COLOR.auto], ["Wind volume", COLOR.auto], ["Keys filter", COLOR.auto], ["Reverb volume", COLOR.auto],
    ["Echo volume", COLOR.auto], ["Master volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {"Deep pad": [A.pad, B.pad], "Glass pad": [rest(4), B.glass], Wind: windIntro, Bell: [rest(4), bellBSoft], Vinyl: crackle,
      "Pad volume": [place(auto.padIn, 4), rest(4)], "Pad filter": auto.padOpen, "Wind volume": auto.windIn, "Glass volume": [rest(4), place(auto.glassIn, 4)]}},
    {name: "Rise", bars: RISE, play: {"Deep pad": [A.pad, B.pad], "Glass pad": [A.glass, B.glass], "Soft pad": [rest(4), B.soft], "Electric piano": [A.keysSoft, B.keysSoft],
      Bell: [bellA, bellB], "Sub bass": [rest(4), B.bassHold], Drums: [rest(4), place(shakerOnly, 4)], Vinyl: crackle}},
    {name: "Groove", bars: GROOVE, play: {"Deep pad": [A.pad, B.pad, A.pad], "Glass pad": [A.glass, B.glass, A.glass], "Electric piano": [A.keys, B.keys, A.keys],
      Bell: [bellA, bellB, rest(4)], Pluck: [rest(8), A.pluck], "Sub bass": [A.bass, B.bass, A.bass], Drums: beat, Vinyl: crackle}},
    {name: "Full", bars: FULL, play: {"Deep pad": [A.pad, B.pad, A.pad], "Glass pad": [A.glass, B.glass, A.glass], "Soft pad": [A.soft, B.soft, A.soft],
      "Electric piano": [A.keys, B.keys, A.keys], Bell: [bellAHigh, bellBHigh, bellAHigh], Pluck: [A.pluck, B.pluck, A.pluck], "Sub bass": [A.bass, B.bass, A.bass],
      Drums: beatFull, Vinyl: crackle}},
    {name: "Breakdown", bars: BREAKDOWN, play: {"Deep pad": [rest(4), C_LATE.pad], "Glass pad": C.glass, "Soft pad": C.soft, Wind: windBreak, "Electric piano": C.keysSlow, Bell: bellBreak,
      "Sub bass": [rest(4), C_LATE.bassHold], Vinyl: crackle, "Pad filter": auto.padDip, "Keys filter": auto.keysDip, "Wind volume": auto.windRise,
      "Reverb volume": auto.reverbFlood, "Echo volume": auto.echoFlood}},
    {name: "Return", bars: RETURN, play: {"Deep pad": [A.pad, B.pad], "Glass pad": [A.glass, B.glass], "Soft pad": [A.soft, B.soft], "Electric piano": [A.keys, B.keys],
      Bell: [bellAHigh, bellBHigh], Pluck: [A.pluck, B.pluck], "Sub bass": [A.bass, B.bass], Drums: beatFull, Vinyl: crackle}},
    {name: "Outro", bars: OUTRO, play: {"Deep pad": OUT.pad, "Glass pad": OUT.glass, "Soft pad": OUT.soft, Wind: windOut, "Electric piano": OUT.keysSlow, Bell: [bellOut],
      "Sub bass": [OUT.bassHold], Vinyl: crackle, "Pad filter": auto.padClose, "Wind volume": auto.windFade, "Master volume": auto.masterFade}},
  ];
  return buildProject({name: "Still Water", bpm: BPM, swing: SWING, channels, mixer, arrangement: arrange(sections, rows)});
}
