/**
 * "Slush Light": future bass in E-flat major at 150 BPM (half-time feel: the snare lands on beat 3). Wide detuned-saw
 * chords pump hard under a syncopated kick, a gliding 808 sub slides between the roots, a glassy lead sings the hook
 * and a bandpassed saw "chop" stutters a short motif through a ping-pong delay. The breakdown drops to an electric
 * piano and a pad; the second drop holds the chords through a tempo-synced filter wobble.
 *
 * Harmony (one bar per chord): Ebmaj9 – Cm9 – Abmaj9 – Bb (I – vi – IV – V).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, humanize, repeat, shift, transpose, scaleVel, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 150;

/** Section lengths in bars. */
const INTRO = 8, VERSE = 16, BUILD = 8, DROP_A = 16, BREAK = 8, BUILD_B = 8, DROP_B = 24, OUTRO = 8, END = 1;
/** Bars of the snare roll and of the riser before a drop. */
const ROLL_BARS = 2, RISER_BARS = 2;

const COLOR = {kick: PALETTE[0], snare: PALETTE[1], hats: PALETTE[2], fx: PALETTE[9], sub: PALETTE[6], chords: PALETTE[7], pad: PALETTE[5],
  lead: PALETTE[8], chop: PALETTE[4], keys: PALETTE[3], auto: PALETTE[2]};

const CHORDS = [chord("Eb4", "maj9"), chord("C4", "min9"), chord("Ab3", "maj9"), chord("Bb3", "dom9")];
const ROOTS = ["Eb2", "C2", "Ab1", "Bb1"].map(pitch);
/** Registers (MIDI) the chords, the pad and the keys are voiced around. */
const CHORD_CENTER = pitch("G5"), PAD_CENTER = pitch("D5"), KEYS_CENTER = pitch("Bb4");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.7, snare: 0.65, hats: 0.45, fx: 0.5, sub: 0.35, chords: 0.6, pad: 0.35, lead: 0.6, chop: 0.45, keys: 0.5, reverb: 0.6, delay: 0.5, master: 0.8};

/** The hook over the four chords, twice: a call (4 bars) and a higher answer (4 bars), one text per bar. */
const HOOK = joinBars([
  "G5:3 Bb5:3 G5:2 Eb6:4 D6:2 -:2", "C6:3 Eb6:3 C6:2 G5:4 Bb5:4", "Ab5:3 C6:3 Eb6:2 F6:4 Eb6:2 C6:2", "D6:3 F6:3 D6:2 Bb5:6 -:2",
  "G6:3 Bb6:3 G6:2 Eb6:4 G6:4", "Eb6:3 G6:3 Eb6:2 C6:4 Bb5:4", "Ab5:3 C6:3 Eb6:2 Ab6:4 G6:2 F6:2", "F6:6 D6:2 F6:4 Bb6:4",
]);
/** A quieter line for the verse, under the keys: long notes that follow the chord tones. */
const VERSE_LINE = joinBars([
  "Bb5:8 G5:4 Bb5:4", "C6:8 Bb5:4 G5:4", "Ab5:8 C6:4 Eb6:4", "D6:8 Bb5:6 -:2",
  "G5:8 Bb5:4 D6:4", "Eb6:8 C6:4 Bb5:4", "C6:6 Ab5:2 F5:8", "D6:4 F6:4 D6:4 Bb5:4",
]);
/** The second drop's filter wobble: depth in octaves, and the cutoff (Hz) it swings around (the swing then reaches about 1 kHz to 11 kHz). */
const WOBBLE_DEPTH = 1.6, WOBBLE_CUTOFF = 3500;
/** The chopped motif, one bar of sixteenth steps, played on a chord tone of each bar. */
const CHOP_RHYTHM = "x.x.x.x.x.x...x.";

/**
 * Pure function. The chop motif on one bar of a voiced chord: each hit of the rhythm takes the next of the chord's three lowest tones, an octave up.
 *
 * Examples:
 *     >>> chopBar([63, 67, 70, 74], 0).length  // 8 (one note per "x" of the rhythm)
 */
function chopBar(tones, bar) {
  const [first, third, fifth] = tones;
  const cycle = [fifth + 12, first + 12, third + 12, fifth + 12];
  return hits(CHOP_RHYTHM, {dur: STEP}).map((note, index) => ({...note, tick: note.tick + bar * BAR, pitch: cycle[index % cycle.length]}));
}

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 150
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 10000}), createEffect("reverb", {decay: 3.2, predelay: 0.03, damping: 8000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.45, pingpong: true, tone: 5000, mix: 1}), createEffect("eq", {lowCut: 300})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 70, midGain: -3, midFreq: 350})], {volume: LEVEL.kick});
  const snareBus = insert("Snare", COLOR.snare, [createEffect("eq", {lowCut: 180, midGain: 1.5, midFreq: 2500}), createEffect("compressor", {threshold: -16, ratio: 4, attack: 0.004, release: 0.1})],
    {volume: LEVEL.snare, sends: [[reverb, 0.2]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 500, highGain: 2})], {volume: LEVEL.hats, pan: 0.12, sends: [[reverb, 0.06]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 70})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const pump = (threshold = -34, release = 0.24) => createEffect("compressor", {threshold, ratio: 10, attack: 0.002, release, knee: 3, sidechain: kickBus.id});
  const subBus = insert("Sub", COLOR.sub, [createEffect("eq", {lowCut: 25, highCut: 400}), pump(-26, 0.14)], {volume: LEVEL.sub});
  const wobble = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 3, lfoSync: "1/8", lfoDepth: 0, mix: 1});
  const chordBus = insert("Chords", COLOR.chords, [createEffect("eq", {lowCut: 160}), wobble, createEffect("chorus", {rate: 0.4, depth: 7, mix: 0.4}), pump()],
    {volume: LEVEL.chords, sends: [[reverb, 0.25], [delay, 0.1]]});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 180}), pump()], {volume: LEVEL.pad, sends: [[reverb, 0.45]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 280, highGain: 2}), createEffect("chorus", {rate: 0.5, depth: 5, mix: 0.3}), pump(-28, 0.12)],
    {volume: LEVEL.lead, sends: [[delay, 0.3], [reverb, 0.25]]});
  const chopBus = insert("Chop", COLOR.chop, [createEffect("eq", {lowCut: 350}), pump(-30, 0.12)], {volume: LEVEL.chop, pan: 0.15, sends: [[delay, 0.5], [reverb, 0.3]]});
  const keysFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 1.5});
  const keysBus = insert("Keys", COLOR.keys, [createEffect("eq", {lowCut: 150}), keysFilter, createEffect("chorus", {mix: 0.25})], {volume: LEVEL.keys, pan: -0.1, sends: [[reverb, 0.35]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, snareBus, hatBus, fxBus, subBus, chordBus, padBus, leadBus, chopBus, keysBus, reverb, delay];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-punch", kickBus);
  const clap = drum("Clap", "clap", snareBus);
  const snare = drum("Snare", "snare-fat", snareBus);
  const snap = drum("Snap", "snap", snareBus);
  const hat = drum("Closed hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const shaker = drum("Shaker", "shaker", hatBus);
  const crash = drum("Crash", "crash", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const sub = createChannel("Slide sub", "bass808", {decay: 1.8, pitchDrop: 6, dropTime: 0.05, click: 0.15, drive: 0.35, cutoff: 900, glide: 0.14, gain: 0.7}, {color: COLOR.sub, mixer: subBus.id});
  const chords = createChannel("Saw chords", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 22, unison: 7, spread: 60, cutoff: 5000, resonance: 1.2, filterEnv: 1, keyTrack: 0.5,
    fD: 0.3, fS: 0.6, aA: 0.01, aD: 0.4, aS: 0.85, aR: 0.25, gain: 0.3}, {color: COLOR.chords, mixer: chordBus.id});
  const pad = createChannel("Pad", "synth", {wave1: "triangle", wave2: "saw", oscMix: 0.4, osc2Detune: 10, unison: 3, spread: 20, cutoff: 1800, fA: 1, fD: 1.5, fS: 0.6,
    aA: 0.9, aD: 1, aS: 0.85, aR: 1.4, lfoRate: 0.25, lfoCutoff: 0.4, gain: 0.3}, {color: COLOR.pad, mixer: padBus.id});
  const lead = createChannel("Glass lead", "synth", {wave1: "saw", wave2: "square", oscMix: 0.3, osc2Semi: 12, osc2Detune: 9, unison: 3, spread: 22, cutoff: 5500, resonance: 1, filterEnv: 1,
    fD: 0.3, fS: 0.6, aA: 0.01, aD: 0.3, aS: 0.8, aR: 0.3, lfoRate: 5.5, lfoPitch: 10, mono: true, glide: 0.07, gain: 0.45}, {color: COLOR.lead, mixer: leadBus.id});
  const chop = createChannel("Chop", "synth", {wave1: "saw", wave2: "square", oscMix: 0.3, unison: 2, spread: 14, filterType: "bandpass", cutoff: 1500, resonance: 5, filterEnv: 1.5, keyTrack: 0.8,
    fD: 0.08, fS: 0, aA: 0.002, aD: 0.12, aS: 0.3, aR: 0.08, gain: 0.45}, {color: COLOR.chop, mixer: chopBus.id});
  const keys = createChannel("Electric piano", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 14, ratio3: 1, index2: 1.2, index3: 1.5, mD: 0.25, mS: 0.1,
    aD: 1.6, aS: 0.2, aR: 0.4, gain: 0.5}, {color: COLOR.keys, mixer: keysBus.id});
  const channels = [kick, clap, snare, snap, hat, openHat, shaker, crash, impact, riser, reverseCrash, sub, chords, pad, lead, chop, keys];

  // Drums: half-time, snare on beat 3, syncopated kick
  const kickA = hits("x.....x...x.x...");
  const kickB = hits("x.....x..x..x.x.");
  const drop = pattern("Drums (drop)", 2, COLOR.kick, [
    [kick, humanize([...kickA, ...shift(kickB, BAR)], {seed: 1, vel: 0.04})],
    [clap, repeat(hits("........x......."), 2, BAR)], [snare, repeat(hits("........X......."), 2, BAR)],
    [hat, humanize(repeat(hits("xoxoxoxoxoxoxoxo"), 2, BAR), {seed: 2, vel: 0.08})], [openHat, repeat(hits("..............x."), 2, BAR)]]);
  const dropFill = pattern("Drums (fill)", 2, COLOR.kick, [
    [kick, humanize([...kickA, ...hits("x.....x.....x.x.", {offset: BAR})], {seed: 3, vel: 0.04})],
    [clap, hits("........x...............")], [snare, [...hits("........X......."), ...hits("....o.o.o.xxxxXX", {offset: BAR})]],
    [hat, humanize(repeat(hits("xoxoxoxoxoxoxoxo"), 2, BAR), {seed: 4, vel: 0.08})]]);
  const dropB = pattern("Drums (drop 2)", 2, COLOR.kick, [
    [kick, humanize([...kickB, ...shift(kickA, BAR)], {seed: 5, vel: 0.04})],
    [clap, repeat(hits("........x......."), 2, BAR)], [snare, repeat(hits("........X......."), 2, BAR)], [snap, repeat(hits("....o.......o..."), 2, BAR)],
    [hat, humanize(repeat(hits("xgxoxgxoxgxoxgxo"), 2, BAR), {seed: 6, vel: 0.08})], [openHat, repeat(hits("..x...x...x...x."), 2, BAR)],
    [shaker, humanize(repeat(hits("gogogogogogogogo"), 2, BAR), {seed: 7})]]);
  const verseBeat = pattern("Drums (verse)", 2, COLOR.kick, [
    [kick, humanize(hits("x.........x.....x.........x....."), {seed: 8, vel: 0.03})],
    [snap, repeat(hits("........o......."), 2, BAR)], [hat, humanize(repeat(hits("x.o.x.o.x.o.x.o."), 2, BAR), {seed: 9})], [shaker, repeat(hits("g.g.g.g.g.g.g.g."), 2, BAR)]]);
  const hatsBreak = pattern("Shaker", 2, COLOR.hats, [[shaker, humanize(repeat(hits("g.o.g.o.g.o.g.o."), 2, BAR), {seed: 10})]]);
  const roll = pattern("Snare roll", ROLL_BARS, COLOR.snare, [[snare, snareRoll(ROLL_BARS)]]);
  const dropHit = pattern("Crash + impact", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("x")]]);
  const riseUp = pattern("Riser", RISER_BARS, COLOR.fx, [[riser, hits("x")], [reverseCrash, hits("x", {offset: (RISER_BARS - 1) * BAR})]]);

  // Sub: roots with a slide up to the next root in the last bar of a loop
  const subRhythm = [{tick: 0, dur: 6 * STEP, vel: 0.85}, {tick: 6 * STEP, dur: 4 * STEP, vel: 0.7}, {tick: 10 * STEP, dur: 6 * STEP + STEP / 2, vel: 0.8}];
  const subLoop = pattern("Sub", 4, COLOR.sub, [[sub, humanize(slotNotes(ROOTS, BAR, subRhythm), {seed: 11, vel: 0.04})]]);
  const subHold = pattern("Sub (long)", 4, COLOR.sub, [[sub, slotNotes(ROOTS, BAR, [{tick: 0, dur: BAR - STEP, vel: 0.7}])]]);

  // Chords, pad, keys
  const voiced = voiceLead(CHORDS, CHORD_CENTER);
  const held = [{tick: 0, dur: BAR - 6, vel: 0.75}];
  const stabs = hits("x..x..x...x.x...", {dur: 40});
  const chordsHeld = pattern("Chords (held)", 4, COLOR.chords, [[chords, slotNotes(voiced, BAR, held)]]);
  const chordsStab = pattern("Chords (stabs)", 4, COLOR.chords, [[chords, humanize(slotNotes(voiced, BAR, stabs), {seed: 12, vel: 0.05})]]);
  const padLoop = pattern("Pad", 4, COLOR.pad, [[pad, slotNotes(voiceLead(CHORDS, PAD_CENTER), BAR, held)]]);
  const keysComp = [{tick: 0, dur: 9 * STEP, vel: 0.6}, {tick: 10 * STEP, dur: 5 * STEP, vel: 0.45}];
  const keysLoop = pattern("Keys", 4, COLOR.keys, [[keys, humanize(slotNotes(voiceLead(CHORDS, KEYS_CENTER), BAR, keysComp), {seed: 13, vel: 0.06, timing: 2})]]);
  const keysArp = pattern("Keys arpeggio", 4, COLOR.keys, [[keys, humanize(arpeggio(voiceLead(CHORDS, KEYS_CENTER), BAR, {stepTicks: STEP * 2, order: "updown", octaves: 2, vel: 0.6}), {seed: 14, vel: 0.06})]]);

  // Melodies and chop
  const hook = pattern("Hook", 8, COLOR.lead, [[lead, humanize(melody(HOOK, {gate: 0.95}), {seed: 15, vel: 0.06})]]);
  const hookBig = pattern("Hook (octave)", 8, COLOR.lead, [[lead, humanize(melody(HOOK, {gate: 0.95}), {seed: 16, vel: 0.06})], [lead, scaleVel(transpose(melody(HOOK, {gate: 0.95}), -12), 0.6)]]);
  const verseLine = pattern("Verse line", 8, COLOR.lead, [[lead, scaleVel(humanize(melody(VERSE_LINE, {gate: 1.02, vel: 0.6}), {seed: 17, vel: 0.05}), 0.9)]]);
  const chopLoop = pattern("Chop", 4, COLOR.chop, [[chop, humanize(voiceLead(CHORDS, CHORD_CENTER).flatMap((tones, bar) => chopBar(tones, bar)), {seed: 18, vel: 0.06})]]);

  // Automation
  const chordSweep = automation("Chord filter build", COLOR.auto, param(chordBus, "cutoff", wobble), [[0, 300], [BUILD * BAR, 20000]]);
  const chordSweepB = automation("Chord filter build 2", COLOR.auto, param(chordBus, "cutoff", wobble), [[0, 300], [BUILD_B * BAR, 20000]]);
  const wobbleDepth = automation("Wobble depth", COLOR.auto, param(chordBus, "lfoDepth", wobble), [[0, WOBBLE_DEPTH], [(DROP_B - 2) * BAR, WOBBLE_DEPTH], [DROP_B * BAR, 0]]);
  const wobbleCutoff = automation("Wobble cutoff", COLOR.auto, param(chordBus, "cutoff", wobble), [[0, WOBBLE_CUTOFF], [(DROP_B - 2) * BAR, WOBBLE_CUTOFF], [DROP_B * BAR, 20000]]);
  const keysOpen = automation("Keys filter intro", COLOR.auto, param(keysBus, "cutoff", keysFilter), [[0, 500], [INTRO * BAR, 20000]]);
  const keysClose = automation("Keys filter outro", COLOR.auto, param(keysBus, "cutoff", keysFilter), [[0, 20000], [OUTRO * BAR, 400]]);

  const rows = [["Kick", COLOR.kick], ["Hats", COLOR.hats], ["FX", COLOR.fx], ["Sub", COLOR.sub], ["Chords", COLOR.chords], ["Pad", COLOR.pad], ["Lead", COLOR.lead],
    ["Chop", COLOR.chop], ["Keys", COLOR.keys], ["Snare", COLOR.snare], ["Chord filter", COLOR.auto], ["Wobble depth", COLOR.auto], ["Wobble cutoff", COLOR.auto], ["Keys filter", COLOR.auto]].map(([name, color]) => ({name, color}));
  const dropDrums = [place(drop, DROP_A - 2), dropFill];
  const sections = [
    {name: "Intro", bars: INTRO, play: {Keys: keysArp, Pad: padLoop, Hats: hatsBreak, "Keys filter": keysOpen}},
    {name: "Verse", bars: VERSE, play: {Kick: [place(verseBeat, VERSE)], Sub: subLoop, Keys: keysLoop, Pad: padLoop, Lead: [verseLine, verseLine]}},
    {name: "Build", bars: BUILD, play: {Kick: [rest(BUILD - ROLL_BARS), place(verseBeat, ROLL_BARS)], Sub: subHold, Chords: chordsHeld, "Chord filter": chordSweep, Keys: keysLoop,
      Snare: [rest(BUILD - ROLL_BARS), roll], FX: [rest(BUILD - RISER_BARS), riseUp]}},
    {name: "Drop 1", bars: DROP_A, play: {Kick: dropDrums, Sub: subLoop, Chords: chordsHeld, Lead: hook, Chop: chopLoop, FX: [dropHit, rest(DROP_A / 2 - 1), dropHit]}},
    {name: "Breakdown", bars: BREAK, play: {Hats: hatsBreak, Pad: padLoop, Keys: keysLoop, Lead: verseLine, FX: [dropHit]}},
    {name: "Build 2", bars: BUILD_B, play: {Kick: [rest(BUILD_B - ROLL_BARS), place(verseBeat, ROLL_BARS)], Sub: subHold, Chords: chordsHeld, "Chord filter": chordSweepB, Chop: chopLoop, Keys: keysArp,
      Snare: [rest(BUILD_B - ROLL_BARS), roll], FX: [rest(BUILD_B - RISER_BARS), riseUp]}},
    {name: "Drop 2", bars: DROP_B, play: {Kick: [place(dropB, DROP_B - 2), dropFill], Sub: subLoop, Chords: [place(chordsStab, DROP_B / 2), place(chordsHeld, DROP_B / 2)], "Wobble depth": wobbleDepth, "Wobble cutoff": wobbleCutoff,
      Lead: [place(hookBig, DROP_B / 3), place(hookBig, DROP_B / 3), place(hook, DROP_B / 3)], Chop: chopLoop, Pad: padLoop, FX: [dropHit, rest(DROP_B / 2 - 1), dropHit]}},
    {name: "Outro", bars: OUTRO, play: {Kick: [place(verseBeat, OUTRO / 2)], Sub: [place(subLoop, OUTRO / 2)], Keys: keysLoop, Pad: padLoop, "Keys filter": keysClose}},
    {name: "End", bars: END, play: {Keys: [place(keysLoop, END)], FX: dropHit}},
  ];
  return buildProject({name: "Slush Light", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
