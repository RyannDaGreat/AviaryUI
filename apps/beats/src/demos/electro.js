/**
 * "Iceberg Alley": melodic electro house in E minor at 128 BPM. A plucked arpeggio and a filtered four-on-the-floor open
 * the song; a snare roll and a riser lead into a big drop with a detuned-saw lead, rolling off-kick bass and supersaw
 * chord stabs, all ducking under the kick. The breakdown strips to a pad, a glass-bell line and a piano-like arpeggio;
 * the second drop doubles the lead an octave down and adds a counter line.
 *
 * Harmony (one bar per chord): drop Em – C – G – D (i – VI – III – VII), breakdown C – D – Em – B7 (VI – VII – i – V).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, withSemis, humanize, crescendo, repeat, transpose,
  scaleVel, joinBars, snareRoll, pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 128;

/** Section lengths in bars. */
const INTRO_A = 8, INTRO_B = 8, BUILD = 8, DROP = 16, BREAK_A = 8, BREAK_B = 8, OUTRO = 8, END = 1;
/** Bars of a snare roll and of a riser before a drop. */
const ROLL_BARS = 4, RISER_BARS = 2;

const COLOR = {kick: PALETTE[0], clap: PALETTE[1], hats: PALETTE[2], fx: PALETTE[9], bass: PALETTE[6], chords: PALETTE[7],
  pad: PALETTE[5], lead: PALETTE[8], pluck: PALETTE[4], auto: PALETTE[3]};

const DROP_CHORDS = [chord("E4", "min"), chord("C4", "maj"), chord("G4", "maj"), chord("D4", "maj")];
const DROP_ROOTS = ["E2", "C2", "G2", "D2"].map(pitch);
const BREAK_CHORDS = [chord("C4", "maj7"), chord("D4", "maj"), chord("E4", "min7"), chord("B3", "dom7")];
/** Registers (MIDI) the stabs, the pad and the arpeggios are voiced around. */
const STAB_CENTER = pitch("D5"), PAD_CENTER = pitch("B4"), ARP_CENTER = pitch("E5");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.9, clap: 0.6, hats: 0.5, fx: 0.5, bass: 0.75, chords: 0.5, pad: 0.42, lead: 0.5, pluck: 0.42, bell: 0.45, keys: 0.4,
  reverb: 0.6, delay: 0.5, master: 0.8};

/** The drop hook over Em – C – G – D, one text per bar in sixteenths: a call (4 bars), then a higher answer (4 bars). */
const HOOK = joinBars([
  "B5:2 E6:2 G6:4 F#6:2 E6:2 B5:4", "C6:2 E6:2 G6:4 E6:2 C6:2 G5:4", "D6:2 G6:2 B6:4 A6:2 G6:2 D6:4", "A5:2 D6:2 F#6:4 E6:2 D6:2 A6:4",
  "E6:3 G6:3 B6:2 A6:2 G6:6", "G6:3 E6:3 C7:2 B6:2 G6:6", "D6:3 G6:3 B6:2 D7:2 B6:6", "A6:3 F#6:3 D6:2 E6:2 F#6:2 A6:4",
]);
/** A counter line for the second drop, in the gaps of the hook (eighths). */
const COUNTER = joinBars([
  "-:8 E5:4 G5:4", "-:8 C5:4 E5:4", "-:8 D5:4 G5:4", "-:8 F#5:4 A5:4",
  "-:8 B5:4 E6:4", "-:8 G5:4 C6:4", "-:8 B5:4 D6:4", "-:4 A5:4 F#5:4 D5:4",
]);
/** The slow breakdown bell line over C – D – Em – B7, twice (the second pass climbs). */
const BELL_LINE = joinBars([
  "E6:6 D6:2 C6:8", "F#6:6 E6:2 D6:8", "G6:6 F#6:2 E6:4 B5:4", "D#6:8 F#6:4 B5:4",
  "G6:6 E6:2 C6:8", "A6:6 F#6:2 D6:8", "B6:6 A6:2 G6:4 E6:4", "F#6:8 D#6:4 B5:4",
]);
/** The intro pluck arpeggio, two bars per loop. */
const ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 3];

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 128
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 9000}), createEffect("reverb", {decay: 3, predelay: 0.03, damping: 7000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.4, tone: 4500, mix: 1}), createEffect("eq", {lowCut: 350})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 70, midGain: -3, midFreq: 350, midQ: 1.2})], {volume: LEVEL.kick});
  const clapBus = insert("Clap", COLOR.clap, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.clap, sends: [[reverb, 0.22]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 600, highGain: 2})], {volume: LEVEL.hats, pan: 0.1, sends: [[reverb, 0.07]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 60})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const pump = (threshold = -30) => createEffect("compressor", {threshold, ratio: 8, attack: 0.002, release: 0.17, knee: 3, sidechain: kickBus.id});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30, midGain: -2, midFreq: 300}),
    createEffect("distortion", {mode: "soft", drive: 0.25, mix: 0.4}), pump()], {volume: LEVEL.bass});
  const chordFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 2});
  const chordBus = insert("Chords", COLOR.chords, [createEffect("eq", {lowCut: 200}), chordFilter, createEffect("chorus", {mix: 0.3}), pump(-34)],
    {volume: LEVEL.chords, sends: [[reverb, 0.2], [delay, 0.1]]});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 160}), createEffect("chorus", {rate: 0.3, depth: 6, mix: 0.4}), pump()], {volume: LEVEL.pad, sends: [[reverb, 0.4]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 260, highGain: 1.5}), createEffect("distortion", {mode: "soft", drive: 0.2, mix: 0.3}), pump(-26)],
    {volume: LEVEL.lead, sends: [[delay, 0.25], [reverb, 0.18]]});
  const pluckFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 3});
  const pluckBus = insert("Pluck", COLOR.pluck, [createEffect("eq", {lowCut: 300}), pluckFilter, pump(-34)], {volume: LEVEL.pluck, pan: -0.15, sends: [[delay, 0.35], [reverb, 0.2]]});
  const bellBus = insert("Bell", COLOR.pluck, [createEffect("eq", {lowCut: 350, highCut: 9000})], {volume: LEVEL.bell, pan: 0.2, sends: [[delay, 0.3], [reverb, 0.4]]});
  const keysBus = insert("Keys", COLOR.chords, [createEffect("eq", {lowCut: 180})], {volume: LEVEL.keys, pan: -0.1, sends: [[reverb, 0.3]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, clapBus, hatBus, fxBus, bassBus, chordBus, padBus, leadBus, pluckBus, bellBus, keysBus, reverb, delay];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-punch", kickBus);
  const clap = drum("Clap", "clap", clapBus);
  const snare = drum("Snare", "snare-tight", clapBus);
  const hat = drum("Closed hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const shaker = drum("Shaker", "shaker", hatBus);
  const crash = drum("Crash", "crash", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const bass = createChannel("Bass", "synth", {wave1: "saw", wave2: "square", oscMix: 0.3, sub: 0.5, cutoff: 700, resonance: 3, filterEnv: 2, keyTrack: 0.3,
    fD: 0.12, fS: 0.2, aA: 0.002, aD: 0.2, aS: 0.7, aR: 0.04, mono: true, gain: 0.55}, {color: COLOR.bass, mixer: bassBus.id});
  const stab = createChannel("Chord stab", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 14, unison: 5, spread: 30, cutoff: 3200, resonance: 1.5, filterEnv: 1.5,
    fD: 0.2, fS: 0.3, aA: 0.003, aD: 0.3, aS: 0.4, aR: 0.15, gain: 0.3}, {color: COLOR.chords, mixer: chordBus.id});
  const pad = createChannel("Pad", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 12, unison: 5, spread: 25, cutoff: 1500, filterEnv: 1, fA: 1.2, fD: 2, fS: 0.5,
    aA: 0.8, aD: 1, aS: 0.85, aR: 1.5, lfoRate: 0.2, lfoCutoff: 0.4, gain: 0.3}, {color: COLOR.pad, mixer: padBus.id});
  const lead = createChannel("Saw lead", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 14, unison: 7, spread: 40, cutoff: 6000, resonance: 1.5, filterEnv: 1,
    fD: 0.3, fS: 0.6, aA: 0.005, aD: 0.2, aS: 0.85, aR: 0.2, lfoRate: 5.5, lfoPitch: 6, gain: 0.3}, {color: COLOR.lead, mixer: leadBus.id});
  const counter = createChannel("Counter pluck", "synth", {wave1: "saw", wave2: "square", oscMix: 0.3, osc2Semi: 12, unison: 2, spread: 10, cutoff: 1100, filterEnv: 3,
    fD: 0.2, fS: 0.05, aD: 0.3, aS: 0.1, aR: 0.2, gain: 0.4}, {color: COLOR.pluck, mixer: pluckBus.id});
  const pluck = createChannel("Arp pluck", "synth", {wave1: "square", wave2: "saw", oscMix: 0.3, osc2Semi: 12, cutoff: 2200, resonance: 2, filterEnv: 2.5,
    fD: 0.12, fS: 0.1, aD: 0.18, aS: 0.1, aR: 0.1, gain: 0.35}, {color: COLOR.pluck, mixer: pluckBus.id});
  const bell = createChannel("Glass bell", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 3.5, ratio3: 5.2, index2: 3, index3: 1.5, mD: 1.2, mS: 0,
    aD: 2.5, aS: 0, aR: 1.5, gain: 0.45}, {color: COLOR.pluck, mixer: bellBus.id});
  const keys = createChannel("Keys", "synth", {wave1: "triangle", wave2: "sine", oscMix: 0.25, osc2Semi: 12, unison: 2, spread: 8, cutoff: 3500, filterEnv: 0.5,
    fD: 0.4, fS: 0.3, aD: 0.9, aS: 0.3, aR: 0.35, gain: 0.3}, {color: COLOR.chords, mixer: keysBus.id});
  const channels = [kick, clap, snare, hat, openHat, shaker, crash, impact, riser, reverseCrash, bass, stab, pad, lead, counter, pluck, bell, keys];

  // Drums
  const kickBeat = pattern("Kick", 1, COLOR.kick, [[kick, humanize(hits("x...x...x...x..."), {seed: 1, vel: 0.03})]]);
  const kickEnd = pattern("Kick end", 1, COLOR.kick, [[kick, hits("X...............")]]);
  const clapBeat = pattern("Clap", 1, COLOR.clap, [[clap, hits("....x.......x...")]]);
  const clapFill = pattern("Clap fill", 1, COLOR.clap, [[clap, hits("....x.......x...")], [snare, crescendo(hits("..........o.xxxX"), 0.6, 1)]]);
  const hatsIntro = pattern("Hats intro", 2, COLOR.hats, [[openHat, humanize(repeat(hits("..o...o...o...o."), 2, BAR), {seed: 2, vel: 0.05})]]);
  const hatsDrop = pattern("Hats", 2, COLOR.hats, [[hat, humanize(repeat(hits("xgxgxgxgxgxgxgxg"), 2, BAR), {seed: 3, vel: 0.06})],
    [openHat, humanize(repeat(hits("..x...x...x...x."), 2, BAR), {seed: 4, vel: 0.05})]]);
  const hatsDrop2 = pattern("Hats + shaker", 2, COLOR.hats, [[hat, humanize(repeat(hits("xgxgxgxgxgxgxgxg"), 2, BAR), {seed: 5, vel: 0.06})],
    [openHat, humanize(repeat(hits("..x...x...x...x."), 2, BAR), {seed: 6, vel: 0.05})],
    [shaker, humanize(repeat(hits("gogogogogogogogo"), 2, BAR), {seed: 7, vel: 0.05})]]);
  const hatsBreak = pattern("Shaker", 2, COLOR.hats, [[shaker, humanize(repeat(hits("g.o.g.o.g.o.g.o."), 2, BAR), {seed: 8})]]);
  const roll = pattern("Snare roll", ROLL_BARS, COLOR.clap, [[snare, snareRoll(ROLL_BARS)]]);
  const dropHit = pattern("Crash + impact", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("x")]]);
  const riseUp = pattern("Riser", RISER_BARS, COLOR.fx, [[riser, hits("x")], [reverseCrash, hits("x", {offset: (RISER_BARS - 1) * BAR})]]);

  // Bass: rolling sixteenths in the gaps between kicks, octave jumps on the last notes
  const rolling = withSemis(hits(".xxx.xxx.xxx.xxx", {dur: 20}), [0, 0, 12, 0]);
  const bassDrop = pattern("Bass", 4, COLOR.bass, [[bass, humanize(slotNotes(DROP_ROOTS, BAR, rolling), {seed: 10, vel: 0.05})]]);
  const bassSimple = pattern("Bass (offbeat)", 4, COLOR.bass, [[bass, humanize(slotNotes(DROP_ROOTS, BAR, hits("..x...x...x...x.", {dur: 36})), {seed: 11, vel: 0.05})]]);
  const bassHold = pattern("Bass hold", 4, COLOR.bass, [[bass, slotNotes(DROP_ROOTS.map(each => each + 12), BAR, [{tick: 0, dur: BAR - STEP, vel: 0.55}])]]);

  // Chords and melodies
  const stabRhythm = hits("x..x..x.x..x..x.", {dur: 40});
  const stabs = pattern("Stabs", 4, COLOR.chords, [[stab, humanize(slotNotes(voiceLead(DROP_CHORDS, STAB_CENTER), BAR, stabRhythm), {seed: 12, vel: 0.05})]]);
  const stabsHeld = pattern("Chords (held)", 4, COLOR.chords, [[stab, scaleVel(slotNotes(voiceLead(DROP_CHORDS, STAB_CENTER), BAR, [{tick: 0, dur: BAR - 6, vel: 0.6}]), 0.8)]]);
  const sustained = [{tick: 0, dur: BAR - 6, vel: 0.7}];
  const padBreak = pattern("Pad", 4, COLOR.pad, [[pad, slotNotes(voiceLead(BREAK_CHORDS, PAD_CENTER), BAR, sustained)]]);
  const padDrop = pattern("Pad (drop)", 4, COLOR.pad, [[pad, scaleVel(slotNotes(voiceLead(DROP_CHORDS, PAD_CENTER), BAR, sustained), 0.6)]]);
  const padEnd = pattern("Pad end", 1, COLOR.pad, [[pad, slotNotes([[pitch("E4"), pitch("B4"), pitch("G5"), pitch("F#5")]], BAR, [{tick: 0, dur: BAR, vel: 0.6}])]]);
  const arp = pattern("Arp", 2, COLOR.pluck, [[pluck, humanize(arpeggio(voiceLead([chord("E4", "min7"), chord("C4", "maj7")], ARP_CENTER), BAR, {stepTicks: STEP, order: ARP_ORDER, vel: 0.75}), {seed: 13, vel: 0.05})]]);
  const arpDrop = pattern("Arp (drop)", 4, COLOR.pluck, [[pluck, scaleVel(humanize(arpeggio(voiceLead(DROP_CHORDS, ARP_CENTER), BAR, {stepTicks: STEP, order: ARP_ORDER, vel: 0.75}), {seed: 14, vel: 0.05}), 0.7)]]);
  const hook = pattern("Hook", 8, COLOR.lead, [[lead, humanize(melody(HOOK, {gate: 0.85}), {seed: 15, vel: 0.06})]]);
  const hookBig = pattern("Hook (octaves)", 8, COLOR.lead, [[lead, humanize(melody(HOOK, {gate: 0.85}), {seed: 16, vel: 0.06})],
    [lead, scaleVel(transpose(melody(HOOK, {gate: 0.85}), -12), 0.75)]]);
  const counterLine = pattern("Counter", 8, COLOR.pluck, [[counter, humanize(melody(COUNTER, {gate: 0.7, vel: 0.65}), {seed: 17, vel: 0.05})]]);
  const bellLine = pattern("Bell line", 8, COLOR.pluck, [[bell, humanize(melody(BELL_LINE, {gate: 0.95, vel: 0.65}), {seed: 18, vel: 0.05})]]);
  const keysArp = pattern("Keys arpeggio", 4, COLOR.chords, [[keys, humanize(arpeggio(voiceLead(BREAK_CHORDS, PAD_CENTER), BAR, {stepTicks: STEP * 2, order: "updown", octaves: 2, vel: 0.6}), {seed: 19, vel: 0.06})]]);

  // Automation (every curve ends at the param's resting value)
  const arpOpen = automation("Arp filter", COLOR.auto, param(pluckBus, "cutoff", pluckFilter), [[0, 350], [INTRO_A * BAR, 20000]]);
  const chordSweep = automation("Chord filter build", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 250], [BUILD * BAR, 20000]]);
  const outroClose = automation("Chord filter outro", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 20000], [OUTRO * BAR, 400]]);
  const padSwell = automation("Pad swell", COLOR.auto, param(padBus, "volume"), [[0, 0], [BREAK_A * BAR / 2, LEVEL.pad]]);

  const rows = [["Kick", COLOR.kick], ["Clap", COLOR.clap], ["Hats", COLOR.hats], ["Snare", COLOR.clap], ["FX", COLOR.fx], ["Bass", COLOR.bass], ["Chords", COLOR.chords],
    ["Pad", COLOR.pad], ["Lead", COLOR.lead], ["Pluck", COLOR.pluck], ["Bell", COLOR.pluck], ["Keys", COLOR.chords], ["Arp filter", COLOR.auto], ["Chord filter", COLOR.auto], ["Pad volume", COLOR.auto]]
    .map(([name, color]) => ({name, color}));
  const clap8 = [place(clapBeat, 7), clapFill];
  const sections = [
    {name: "Intro A", bars: INTRO_A, play: {Kick: kickBeat, Hats: hatsIntro, Pluck: arp, "Arp filter": arpOpen}},
    {name: "Intro B", bars: INTRO_B, play: {Kick: kickBeat, Clap: clap8, Hats: hatsDrop, Pluck: arp, Bass: bassSimple, FX: [rest(INTRO_B - RISER_BARS), riseUp]}},
    {name: "Build", bars: BUILD, play: {Kick: [place(kickBeat, BUILD - 1)], Clap: [place(clapBeat, BUILD - ROLL_BARS)], Hats: hatsDrop, Chords: stabsHeld, "Chord filter": chordSweep,
      Pluck: arpDrop, Snare: [rest(BUILD - ROLL_BARS), roll], FX: [dropHit, rest(BUILD - 1 - RISER_BARS), riseUp]}},
    {name: "Drop 1", bars: DROP, play: {Kick: kickBeat, Clap: [...clap8, ...clap8], Hats: hatsDrop, Bass: bassDrop, Chords: stabs, Lead: hook, FX: [dropHit, rest(DROP / 2 - 1), dropHit]}},
    {name: "Breakdown A", bars: BREAK_A, play: {Hats: hatsBreak, Pad: padBreak, "Pad volume": padSwell, Bell: bellLine, FX: [dropHit]}},
    {name: "Breakdown B", bars: BREAK_B, play: {Hats: hatsBreak, Pad: padBreak, Bell: bellLine, Keys: keysArp, Bass: bassHold,
      Clap: [place(clapBeat, BREAK_B - ROLL_BARS)], Snare: [rest(BREAK_B - ROLL_BARS), roll], FX: [rest(BREAK_B - RISER_BARS), riseUp]}},
    {name: "Drop 2", bars: DROP, play: {Kick: kickBeat, Clap: [...clap8, ...clap8], Hats: hatsDrop2, Bass: bassDrop, Chords: stabs, Lead: hookBig, Pluck: counterLine, Pad: padDrop, FX: [dropHit, rest(DROP / 2 - 1), dropHit]}},
    {name: "Outro", bars: OUTRO, play: {Kick: kickBeat, Clap: clap8, Hats: hatsDrop, Bass: [place(bassSimple, OUTRO / 2)], Chords: stabs, "Chord filter": outroClose}},
    {name: "End", bars: END, play: {Kick: kickEnd, Pad: padEnd, FX: dropHit}},
  ];
  return buildProject({name: "Iceberg Alley", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
