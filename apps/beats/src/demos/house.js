/**
 * "Floe Motion": deep house in A minor at 124 BPM. Four-on-the-floor 909 kick, offbeat open hats, claps on 2 and 4,
 * an offbeat octave bass and syncopated minor-7th stabs, both pumping from a sidechain keyed by the kick; a filter
 * sweep opens the stabs on each build, a pad and a slow hook carry the breakdown.
 *
 * Harmony: drop Am7 – Dm7 – Fmaj7 – Em7 (i – iv – VI – v), breakdown Fmaj7 – G – Em7 – Am7 (VI – VII – v – i).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, withSemis, humanize, crescendo, repeat, transpose,
  scaleVel, pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 124;

/** Section lengths in bars. */
const INTRO_A = 8, INTRO_B = 8, BUILD = 8, DROP = 16, BREAK_A = 8, BREAK_B = 8, OUTRO = 8, END = 1;
/** Bars of a snare roll and a riser before a drop. */
const ROLL_BARS = 4, RISER_BARS = 2;

const COLOR = {kick: PALETTE[0], clap: PALETTE[1], hats: PALETTE[2], perc: PALETTE[3], fx: PALETTE[9], bass: PALETTE[6],
  chords: PALETTE[7], pad: PALETTE[5], lead: PALETTE[8], auto: PALETTE[4]};

const DROP_CHORDS = [chord("A4", "min7"), chord("D5", "min7"), chord("F4", "maj7"), chord("E4", "min7")];
const DROP_ROOTS = ["A2", "D3", "F2", "E2"].map(pitch);
const BREAK_CHORDS = [chord("F4", "maj7"), chord("G4", "maj"), chord("E4", "min7"), chord("A4", "min7")];
const BREAK_ROOTS = ["F2", "G2", "E2", "A2"].map(pitch);
/** Registers (MIDI) the stabs and the pad are voiced around. */
const STAB_CENTER = pitch("E5"), PAD_CENTER = pitch("D5");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.9, clap: 0.6, hats: 0.5, perc: 0.45, fx: 0.5, bass: 0.75, chords: 0.5, pad: 0.45, lead: 0.45, reverb: 0.6, delay: 0.5, master: 0.8};

/** The hook over the drop progression, one bar per chord (sixteenth steps). */
const HOOK = [
  "E6:2 -:1 E6:1 -:2 G6:2 -:2 A6:2 G6:1 E6:1 -:2",
  "D6:2 -:1 C6:1 -:2 A5:3 -:3 C6:2 D6:2",
  "E6:2 -:1 E6:1 -:2 G6:2 -:2 A6:2 C7:2 A6:2",
  "G6:2 -:1 E6:1 -:2 D6:3 -:1 B5:2 D6:2 E6:2",
].join(" ");
/** The slow breakdown line over Fmaj7 – G – Em7 – Am7. */
const BREAK_LINE = "C6:6 A5:2 -:2 C6:2 E6:4 D6:6 B5:2 -:2 D6:2 G6:4 E6:6 D6:2 -:2 B5:2 G5:4 A5:12 -:4";

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 124
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 9000}), createEffect("reverb", {decay: 2.6, predelay: 0.03, damping: 7000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.38, tone: 4000, mix: 1}), createEffect("eq", {lowCut: 300})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 70, midGain: -3, midFreq: 350, midQ: 1.2})], {volume: LEVEL.kick});
  const clapBus = insert("Clap", COLOR.clap, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.clap, sends: [[reverb, 0.25]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 500, highGain: 2})], {volume: LEVEL.hats, pan: 0.1, sends: [[reverb, 0.08]]});
  const percBus = insert("Perc", COLOR.perc, [createEffect("eq", {lowCut: 150})], {volume: LEVEL.perc, pan: -0.25, sends: [[delay, 0.25], [reverb, 0.15]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 60})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const pump = () => createEffect("compressor", {threshold: -30, ratio: 8, attack: 0.002, release: 0.16, knee: 3, sidechain: kickBus.id});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30, midGain: -2, midFreq: 300}), pump()], {volume: LEVEL.bass});
  const chordFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 3});
  const chordBus = insert("Chords", COLOR.chords, [createEffect("eq", {lowCut: 180}), chordFilter, createEffect("chorus", {mix: 0.3}), pump()],
    {volume: LEVEL.chords, sends: [[reverb, 0.2], [delay, 0.15]]});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 150}), pump()], {volume: LEVEL.pad, sends: [[reverb, 0.35]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 250, highGain: 1.5})], {volume: LEVEL.lead, sends: [[delay, 0.25], [reverb, 0.2]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, clapBus, hatBus, percBus, fxBus, bassBus, chordBus, padBus, leadBus, reverb, delay];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-909", kickBus);
  const clap = drum("Clap", "clap", clapBus);
  const snare = drum("Snare", "snare-tight", clapBus);
  const hat = drum("Closed hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const shaker = drum("Shaker", "shaker", hatBus);
  const ride = drum("Ride", "ride", hatBus);
  const rim = drum("Rim", "rim", percBus);
  const conga = drum("Conga", "conga", percBus);
  const crash = drum("Crash", "crash", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const bass = createChannel("Bass", "synth", {wave1: "saw", wave2: "square", oscMix: 0.3, sub: 0.5, cutoff: 380, resonance: 4, filterEnv: 2.2, keyTrack: 0.3,
    fA: 0.001, fD: 0.16, fS: 0.1, fR: 0.1, aA: 0.002, aD: 0.25, aS: 0.6, aR: 0.06, mono: true, gain: 0.55}, {color: COLOR.bass, mixer: bassBus.id});
  const stab = createChannel("Stab", "synth", {wave1: "square", wave2: "saw", osc2Detune: 8, unison: 2, spread: 12, cutoff: 1800, resonance: 3, filterEnv: 2.5,
    fD: 0.12, fS: 0, aA: 0.002, aD: 0.22, aS: 0, aR: 0.12, gain: 0.45}, {color: COLOR.chords, mixer: chordBus.id});
  const pad = createChannel("Pad", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 12, unison: 5, spread: 25, cutoff: 1500, filterEnv: 1, fA: 1.2, fD: 2, fS: 0.5,
    aA: 0.8, aD: 1, aS: 0.85, aR: 1.5, lfoRate: 0.2, lfoCutoff: 0.4, gain: 0.35}, {color: COLOR.pad, mixer: padBus.id});
  const lead = createChannel("Pluck", "synth", {wave1: "saw", wave2: "square", osc2Semi: 12, oscMix: 0.35, unison: 3, spread: 18, cutoff: 1200, filterEnv: 3,
    fD: 0.2, fS: 0.05, aD: 0.35, aS: 0.15, aR: 0.2, gain: 0.45}, {color: COLOR.lead, mixer: leadBus.id});
  const channels = [kick, clap, snare, hat, openHat, shaker, ride, rim, conga, crash, impact, riser, reverseCrash, bass, stab, pad, lead];

  // Drums
  const kickBeat = pattern("Kick", 1, COLOR.kick, [[kick, humanize(hits("x...x...x...x..."), {seed: 1, vel: 0.03})]]);
  const kickEnd = pattern("Kick end", 1, COLOR.kick, [[kick, hits("X...............")]]);
  const clapBeat = pattern("Clap", 1, COLOR.clap, [[clap, hits("....x.......x...")]]);
  const clapFill = pattern("Clap fill", 1, COLOR.clap, [[clap, hits("....x.......x...")], [snare, crescendo(hits("..........o.xxxX"), 0.6, 1)]]);
  const hatsIntro = pattern("Hats intro", 2, COLOR.hats, [[hat, humanize(repeat(hits("..o...o...o...o."), 2, BAR), {seed: 2})]]);
  const closed = repeat(hits("xg.gxg.gxg.gxg.g"), 2, BAR);
  const offbeatOpen = repeat(hits("..x...x...x...x."), 2, BAR);
  const hatsDrop = pattern("Hats", 2, COLOR.hats, [[hat, humanize(closed, {seed: 3})], [openHat, humanize(offbeatOpen, {seed: 4, vel: 0.05})]]);
  const hatsDrop2 = pattern("Hats + ride", 2, COLOR.hats, [[hat, humanize(closed, {seed: 5})], [openHat, humanize(offbeatOpen, {seed: 6, vel: 0.05})],
    [shaker, humanize(repeat(hits("gogogogogogogogo"), 2, BAR), {seed: 7})], [ride, humanize(repeat(hits("o...o...o...o..."), 2, BAR), {seed: 8})]]);
  const hatsBreak = pattern("Shaker", 2, COLOR.hats, [[shaker, humanize(repeat(hits("g.o.g.o.g.o.g.o."), 2, BAR), {seed: 9})]]);
  const perc = pattern("Perc", 2, COLOR.perc, [[rim, humanize(hits("...x......x..x.. ...x...x..x....."), {seed: 10})],
    [conga, humanize(hits("......o.g.....o. ......o.....g.o."), {seed: 11})]]);
  const roll = pattern("Snare roll", ROLL_BARS, COLOR.clap, [[snare, crescendo([
    ...hits("x...x...x...x..."), ...hits("x.x.x.x.x.x.x.x.", {offset: BAR}), ...hits("xxxxxxxxxxxxxxxx", {offset: 2 * BAR}),
    ...hits("xxxxxxxxxxxx", {offset: 3 * BAR}), ...hits("xxxxxxxx", {offset: 3 * BAR + 12 * STEP, stepTicks: STEP / 2}),
  ], 0.25, 1)]]);
  const dropHit = pattern("Crash + impact", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("x")]]);
  const riseUp = pattern("Riser", RISER_BARS, COLOR.fx, [[riser, hits("x")], [reverseCrash, hits("x", {offset: (RISER_BARS - 1) * BAR})]]);

  // Bass
  const bassDrop = pattern("Bass", 4, COLOR.bass, [[bass, humanize(slotNotes(DROP_ROOTS, BAR, withSemis(hits("..xo..xo..xo..xo", {dur: 22}), [0, 12])), {seed: 12, vel: 0.05})]]);
  const bassRoll = pattern("Bass rolling", 4, COLOR.bass, [[bass, humanize(slotNotes(DROP_ROOTS, BAR, withSemis(hits(".xxo.xxo.xxo.xxo", {dur: 20}), [0, 0, 12])), {seed: 13, vel: 0.05})]]);
  const bassBreak = pattern("Bass hold", 4, COLOR.bass, [[bass, slotNotes(BREAK_ROOTS, BAR, [{tick: 0, dur: BAR - STEP, vel: 0.6}])]]);

  // Chords and lead
  const stabRhythm = hits("..x..x....x..x..", {dur: 36});
  const stabs = pattern("Stabs", 4, COLOR.chords, [[stab, humanize(slotNotes(voiceLead(DROP_CHORDS, STAB_CENTER), BAR, stabRhythm), {seed: 14, vel: 0.06})]]);
  const breakStabs = pattern("Stabs (break)", 4, COLOR.chords, [[stab, humanize(slotNotes(voiceLead(BREAK_CHORDS, STAB_CENTER), BAR, stabRhythm), {seed: 15, vel: 0.06})]]);
  const sustained = [{tick: 0, dur: BAR - 6, vel: 0.7}];
  const padBreak = pattern("Pad", 4, COLOR.pad, [[pad, slotNotes(voiceLead(BREAK_CHORDS, PAD_CENTER), BAR, sustained)]]);
  const padDrop = pattern("Pad (drop)", 4, COLOR.pad, [[pad, scaleVel(slotNotes(voiceLead(DROP_CHORDS, PAD_CENTER), BAR, sustained), 0.6)]]);
  const padEnd = pattern("Pad end", 1, COLOR.pad, [[pad, slotNotes([closeA()], BAR, [{tick: 0, dur: BAR, vel: 0.6}])]]);
  const hook = pattern("Hook", 4, COLOR.lead, [[lead, humanize(melody(HOOK, {gate: 0.8}), {seed: 16, vel: 0.06})]]);
  const hookDouble = pattern("Hook (octaves)", 4, COLOR.lead, [[lead, humanize(melody(HOOK, {gate: 0.8}), {seed: 17, vel: 0.06})],
    [lead, scaleVel(transpose(melody(HOOK, {gate: 0.8}), -12), 0.7)]]);
  const breakLine = pattern("Break line", 4, COLOR.lead, [[lead, humanize(melody(BREAK_LINE, {gate: 0.95, vel: 0.65}), {seed: 18, vel: 0.05})]]);

  // Automation (curves end at the param's resting value, so nothing is left filtered after a clip)
  const chordSweep = automation("Stab filter build", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 250], [BUILD * BAR, 20000]]);
  const breakSweep = automation("Stab filter break", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 400], [BREAK_B * BAR, 20000]]);
  const outroClose = automation("Stab filter outro", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 20000], [OUTRO * BAR, 500]]);
  const bassOpen = automation("Bass cutoff intro", COLOR.auto, param(bass, "cutoff", undefined), [[0, 120], [INTRO_B * BAR, 380]]);
  const padSwell = automation("Pad swell", COLOR.auto, param(padBus, "volume"), [[0, 0], [BREAK_A * BAR / 2, LEVEL.pad]]);

  const rows = ["Kick", "Clap", "Hats", "Perc", "Snare", "FX", "Bass", "Chords", "Pad", "Lead", "Stab filter", "Bass filter", "Pad volume"]
    .map((name, index) => ({name, color: index < 10 ? [COLOR.kick, COLOR.clap, COLOR.hats, COLOR.perc, COLOR.clap, COLOR.fx, COLOR.bass, COLOR.chords, COLOR.pad, COLOR.lead][index] : COLOR.auto}));
  const kick8 = [place(kickBeat, 8)];
  const clap8 = [place(clapBeat, 7), clapFill];
  const sections = [
    {name: "Intro A", bars: INTRO_A, play: {Kick: kick8, Hats: hatsIntro}},
    {name: "Intro B", bars: INTRO_B, play: {Kick: kick8, Clap: clap8, Hats: hatsIntro, Perc: perc, Bass: bassDrop, "Bass filter": bassOpen,
      FX: [rest(INTRO_B - RISER_BARS), riseUp]}},
    {name: "Build", bars: BUILD, play: {Kick: [place(kickBeat, BUILD - 1)], Clap: [place(clapBeat, BUILD - ROLL_BARS)], Hats: hatsDrop, Perc: perc, Bass: [place(bassDrop, BUILD - 1)],
      Chords: stabs, "Stab filter": chordSweep, Snare: [rest(BUILD - ROLL_BARS), roll], FX: [dropHit, rest(BUILD - 1 - RISER_BARS), riseUp]}},
    {name: "Drop 1", bars: DROP, play: {Kick: kickBeat, Clap: [...clap8, ...clap8], Hats: hatsDrop, Perc: perc, Bass: bassDrop, Chords: stabs,
      Lead: [rest(DROP / 2), place(hook, DROP / 2)], FX: [dropHit, rest(DROP / 2 - 1), dropHit]}},
    {name: "Breakdown A", bars: BREAK_A, play: {Hats: hatsBreak, Pad: padBreak, "Pad volume": padSwell, Lead: breakLine, FX: [dropHit]}},
    {name: "Breakdown B", bars: BREAK_B, play: {Hats: hatsBreak, Perc: perc, Pad: padBreak, Lead: breakLine, Bass: bassBreak, Chords: breakStabs, "Stab filter": breakSweep,
      Clap: [place(clapBeat, BREAK_B - ROLL_BARS)], Snare: [rest(BREAK_B - ROLL_BARS), roll], FX: [rest(BREAK_B - RISER_BARS), riseUp]}},
    {name: "Drop 2", bars: DROP, play: {Kick: kickBeat, Clap: [...clap8, ...clap8], Hats: hatsDrop2, Perc: perc, Bass: bassRoll, Chords: stabs, Pad: padDrop,
      Lead: hookDouble, FX: [dropHit, rest(DROP / 2 - 1), dropHit]}},
    {name: "Outro", bars: OUTRO, play: {Kick: kickBeat, Clap: clap8, Hats: hatsDrop, Perc: perc, Bass: [place(bassDrop, OUTRO / 2)], Chords: stabs, "Stab filter": outroClose}},
    {name: "End", bars: END, play: {Kick: kickEnd, Pad: padEnd, FX: dropHit}},
  ];
  return buildProject({name: "Floe Motion", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}

/**
 * Pure function. The closing A minor (add 9) chord for the last bar.
 *
 * Examples:
 *     >>> closeA()  // [57, 60, 64, 71]
 */
function closeA() {
  return [pitch("A4"), pitch("C5"), pitch("E5"), pitch("B5")];
}
