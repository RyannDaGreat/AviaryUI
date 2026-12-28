/**
 * "Black Ice": dark driving techno in A minor at 132 BPM, built in sixteen-bar blocks. A hard kick, offbeat open hats and
 * rolling sixteenth hats; a bass that rolls between the kicks through a tempo-synced filter wobble; a resonant acid line whose
 * cutoff and resonance are swept by automation; minor-seventh stabs thrown into a long ping-pong delay; a dark pad with a
 * wind layer. The breakdown removes the kick and leaves stabs, pad and shaker before the second peak adds an arpeggio.
 *
 * Harmony: the whole song sits on A minor. Stabs: Am7 – Am7 – Am7 – Am7 (first peak), Am7 – Am7 – Fmaj7 – G6 (second peak).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, withSemis, humanize, repeat, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 132;

/** Section lengths in bars. */
const BLOCK = 16, BREAKDOWN = 16, OUTRO = 8, END = 1;
/** Bars of a riser and of a snare roll before the peak returns. */
const RISER_BARS = 4, ROLL_BARS = 2;

const COLOR = {kick: PALETTE[0], clap: PALETTE[1], hats: PALETTE[2], perc: PALETTE[3], fx: PALETTE[9], bass: PALETTE[6], acid: PALETTE[8], stab: PALETTE[7], pad: PALETTE[5],
  arp: PALETTE[4], auto: PALETTE[2]};

const STAB_CHORDS_A = [chord("A4", "min7"), chord("A4", "min7"), chord("A4", "min7"), chord("A4", "min7")];
const STAB_CHORDS_B = [chord("A4", "min7"), chord("A4", "min7"), chord("F4", "maj7"), chord("G4", "maj6")];
const BASS_ROOTS_B = ["A2", "A2", "F2", "G2"].map(pitch);
/** Registers (MIDI) the stabs, pad and arpeggio are voiced around. */
const STAB_CENTER = pitch("E5"), PAD_CENTER = pitch("C5"), ARP_CENTER = pitch("A5");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.9, clap: 0.55, hats: 0.5, perc: 0.5, fx: 0.5, bass: 0.7, acid: 0.55, stab: 0.5, pad: 0.4, arp: 0.38, reverb: 0.55, delay: 0.55, master: 0.8};
/** A gentler master loudness stage than the default: the quiet intro and breakdown stay clearly under the peaks. */
const GENTLE_LOUDNESS = {threshold: -22, ratio: 2, makeup: 10};
/** The acid line's cutoff range (Hz): closed to open. */
const ACID_CLOSED = 250, ACID_OPEN = 4500;

/** The acid line, two bars of sixteenths ("A2" is 55 Hz; ">" accents). */
const ACID = joinBars([
  "A2:2> A2:1 C3:1 A2:2 -:1 E3:1> A2:2 G2:2 A2:1 A3:1> -:2",
  "A2:2> A2:1 D3:1 A2:2 -:1 E3:1 G3:2> E3:2 D3:1 C3:1 -:2",
]);

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 132
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 300, highCut: 8000}), createEffect("reverb", {decay: 4.5, predelay: 0.03, damping: 5500, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.55, pingpong: true, tone: 3500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 60, midGain: -4, midFreq: 400, midQ: 1.2})], {volume: LEVEL.kick});
  const clapBus = insert("Clap", COLOR.clap, [createEffect("eq", {lowCut: 250})], {volume: LEVEL.clap, sends: [[reverb, 0.3]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 700, highGain: 1})], {volume: LEVEL.hats, pan: 0.12, sends: [[reverb, 0.06]]});
  const percBus = insert("Percussion", COLOR.perc, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.perc, pan: -0.25, sends: [[delay, 0.25], [reverb, 0.2]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 80})], {volume: LEVEL.fx, sends: [[reverb, 0.35]]});
  const pump = (threshold = -30) => createEffect("compressor", {threshold, ratio: 8, attack: 0.002, release: 0.15, knee: 3, sidechain: kickBus.id});
  const bassWobble = createEffect("filter", {filterType: "lowpass", cutoff: 900, resonance: 4, lfoSync: "1/8", lfoDepth: 0.6, mix: 1});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30}), bassWobble, createEffect("distortion", {mode: "soft", drive: 0.3, mix: 0.4}), pump(-26)], {volume: LEVEL.bass});
  const acidBus = insert("Acid", COLOR.acid, [createEffect("eq", {lowCut: 120}), createEffect("distortion", {mode: "hard", drive: 0.35, tone: 7000, mix: 0.5}), pump(-34)],
    {volume: LEVEL.acid, sends: [[delay, 0.25], [reverb, 0.12]]});
  const stabBus = insert("Stabs", COLOR.stab, [createEffect("eq", {lowCut: 300, highCut: 9000}), pump(-34)], {volume: LEVEL.stab, pan: 0.15, sends: [[delay, 0.6], [reverb, 0.4]]});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 160}), createEffect("chorus", {rate: 0.2, depth: 8, mix: 0.4}), pump()], {volume: LEVEL.pad, sends: [[reverb, 0.45]]});
  const arpBus = insert("Arp", COLOR.arp, [createEffect("eq", {lowCut: 350}), pump(-34)], {volume: LEVEL.arp, pan: -0.2, sends: [[delay, 0.45], [reverb, 0.2]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master, GENTLE_LOUDNESS);
  const mixer = [master, kickBus, clapBus, hatBus, percBus, fxBus, bassBus, acidBus, stabBus, padBus, arpBus, reverb, delay];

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
  const wood = drum("Wood block", "perc-wood", percBus);
  const crash = drum("Crash", "crash", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const bass = createChannel("Bass", "synth", {wave1: "saw", wave2: "square", oscMix: 0.3, sub: 0.5, cutoff: 900, resonance: 2, filterEnv: 1.5, keyTrack: 0.2,
    fD: 0.1, fS: 0.3, aA: 0.002, aD: 0.15, aS: 0.7, aR: 0.04, mono: true, gain: 0.55}, {color: COLOR.bass, mixer: bassBus.id});
  const acid = createChannel("Acid line", "synth", {wave1: "saw", wave2: "saw", oscMix: 0, cutoff: ACID_CLOSED, resonance: 14, filterEnv: 3.5, keyTrack: 0.3, fD: 0.25, fS: 0.05, fR: 0.1,
    aA: 0.003, aD: 0.3, aS: 0.8, aR: 0.08, mono: true, glide: 0.06, gain: 0.4}, {color: COLOR.acid, mixer: acidBus.id});
  const stab = createChannel("Stab", "synth", {wave1: "square", wave2: "saw", osc2Detune: 8, unison: 2, spread: 12, cutoff: 2200, resonance: 3, filterEnv: 2.5, fD: 0.12, fS: 0,
    aA: 0.002, aD: 0.22, aS: 0, aR: 0.12, gain: 0.4}, {color: COLOR.stab, mixer: stabBus.id});
  const pad = createChannel("Dark pad", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 14, unison: 5, spread: 30, cutoff: 900, resonance: 2, filterEnv: 1, fA: 2, fD: 2, fS: 0.5,
    aA: 1.5, aD: 1, aS: 0.85, aR: 2, lfoRate: 0.15, lfoCutoff: 0.8, gain: 0.28}, {color: COLOR.pad, mixer: padBus.id});
  const wind = createChannel("Wind", "synth", {wave1: "triangle", wave2: "sine", oscMix: 0.3, noise: 0.7, filterType: "bandpass", cutoff: 800, resonance: 3, filterEnv: 3, keyTrack: 0.3,
    fA: 2.5, fD: 1, fS: 0.5, fR: 1.5, aA: 1.5, aD: 1, aS: 0.9, aR: 1.5, lfoRate: 0.15, lfoCutoff: 0.8, gain: 0.5}, {color: COLOR.pad, mixer: padBus.id});
  const arp = createChannel("Arp", "synth", {wave1: "square", wave2: "saw", oscMix: 0.3, osc2Semi: 12, cutoff: 2500, resonance: 2, filterEnv: 2, keyTrack: 0.5, fD: 0.12, fS: 0.1,
    aD: 0.18, aS: 0.1, aR: 0.1, gain: 0.35}, {color: COLOR.arp, mixer: arpBus.id});
  const channels = [kick, clap, snare, hat, openHat, shaker, ride, rim, conga, wood, crash, impact, riser, reverseCrash, bass, acid, stab, pad, wind, arp];

  // Drums
  const kickBeat = pattern("Kick", 1, COLOR.kick, [[kick, humanize(hits("x...x...x...x..."), {seed: 1, vel: 0.03})]]);
  const kickEnd = pattern("Kick end", 1, COLOR.kick, [[kick, hits("X")], [crash, hits("X")]]);
  const hatsOffbeat = pattern("Hats (offbeat)", 1, COLOR.hats, [[openHat, humanize(hits("..x...x...x...x."), {seed: 2, vel: 0.05})]]);
  const hatsRolling = pattern("Hats", 2, COLOR.hats, [[openHat, humanize(repeat(hits("..x...x...x...x."), 2, BAR), {seed: 3, vel: 0.05})],
    [hat, humanize(repeat(hits("xgxgxgxgxgxgxgxg"), 2, BAR), {seed: 4, vel: 0.08})]]);
  const hatsPeak = pattern("Hats + ride", 2, COLOR.hats, [[openHat, humanize(repeat(hits("..x...x...x...x."), 2, BAR), {seed: 5, vel: 0.05})],
    [hat, humanize(repeat(hits("xgxgxgxgxgxgxgxg"), 2, BAR), {seed: 6, vel: 0.08})], [ride, humanize(repeat(hits("x...x...x...x..."), 2, BAR), {seed: 7, vel: 0.05})],
    [shaker, humanize(repeat(hits("gogogogogogogogo"), 2, BAR), {seed: 8})]]);
  const shakerBreak = pattern("Shaker", 2, COLOR.hats, [[shaker, humanize(repeat(hits("g.o.g.o.g.o.g.o."), 2, BAR), {seed: 9})]]);
  const clapBeat = pattern("Clap", 1, COLOR.clap, [[clap, hits("....x.......x...")]]);
  const clapFill = pattern("Clap fill", 1, COLOR.clap, [[clap, hits("....x.......x...")], [snare, hits("..........x.xxxX")]]);
  const perc = pattern("Percussion", 2, COLOR.perc, [[rim, humanize(hits("...x......x..x.. ...x...x..x....."), {seed: 10})], [conga, humanize(hits("......o.g.....o. ......o.....g.o."), {seed: 11})],
    [wood, humanize(hits("..........g..... ..g.........g..."), {seed: 12})]]);
  const roll = pattern("Snare roll", ROLL_BARS, COLOR.clap, [[snare, snareRoll(ROLL_BARS)]]);
  const dropHit = pattern("Crash + impact", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("x")]]);
  const riseUp = pattern("Riser", RISER_BARS, COLOR.fx, [[riser, hits("x")], [reverseCrash, hits("x", {offset: (RISER_BARS - 1) * BAR})]]);

  // Bass: rolling between the kicks
  const rolling = withSemis(hits(".xxx.xxx.xxx.xxx", {dur: 20}), [0, 0, 12, 0]);
  const bassRoll = pattern("Bass", 2, COLOR.bass, [[bass, humanize(slotNotes([pitch("A2"), pitch("A2")], BAR, rolling), {seed: 13, vel: 0.05})]]);
  const bassChanges = pattern("Bass (changes)", 4, COLOR.bass, [[bass, humanize(slotNotes(BASS_ROOTS_B, BAR, rolling), {seed: 14, vel: 0.05})]]);

  // Acid, stabs, pad, arpeggio
  const acidLine = pattern("Acid line", 2, COLOR.acid, [[acid, humanize(melody(ACID, {gate: 0.9, vel: 0.7}), {seed: 15, vel: 0.05})]]);
  const stabRhythm = hits("..x....x...x....", {dur: 24});
  const stabsA = pattern("Stabs", 4, COLOR.stab, [[stab, humanize(slotNotes(voiceLead(STAB_CHORDS_A, STAB_CENTER), BAR, stabRhythm), {seed: 16, vel: 0.06})]]);
  const stabsB = pattern("Stabs (changes)", 4, COLOR.stab, [[stab, humanize(slotNotes(voiceLead(STAB_CHORDS_B, STAB_CENTER), BAR, stabRhythm), {seed: 17, vel: 0.06})]]);
  const held = [{tick: 0, dur: BAR - 6, vel: 0.7}];
  const padHold = pattern("Pad", 4, COLOR.pad, [[pad, slotNotes(voiceLead([chord("A3", "madd9"), chord("A3", "madd9"), chord("F3", "maj7"), chord("G3", "maj6")], PAD_CENTER), BAR, held)]]);
  const padDrone = pattern("Pad (drone)", 4, COLOR.pad, [[pad, slotNotes(Array(4).fill(voiceLead([chord("A3", "madd9")], PAD_CENTER)[0]), BAR, held)]]);
  const windHold = pattern("Wind", 4, COLOR.pad, [[wind, [{tick: 0, pitch: pitch("A4"), dur: 4 * BAR, vel: 0.6}]]]);
  const arpLoop = pattern("Arp", 4, COLOR.arp, [[arp, humanize(arpeggio(voiceLead(STAB_CHORDS_B, ARP_CENTER), BAR, {stepTicks: STEP, order: [0, 1, 2, 3, 2, 1, 3, 2], octaves: 1, vel: 0.75}), {seed: 18, vel: 0.05})]]);

  // Automation (curves end at the param's resting value)
  const acidSweep = automation("Acid cutoff", COLOR.auto, param(acid, "cutoff"), [[0, ACID_CLOSED], [BLOCK * BAR / 2, ACID_OPEN], [BLOCK * BAR, ACID_CLOSED]]);
  const acidReso = automation("Acid resonance", COLOR.auto, param(acid, "resonance"), [[0, 6], [BLOCK * BAR / 2, 18], [BLOCK * BAR, 14]]);
  const acidSweepB = automation("Acid cutoff 2", COLOR.auto, param(acid, "cutoff"), [[0, ACID_CLOSED], [BLOCK * BAR, ACID_OPEN]]);
  const wobbleDepth = automation("Bass wobble", COLOR.auto, param(bassBus, "lfoDepth", bassWobble), [[0, 0.2], [BLOCK * BAR, 1.2]]);
  const padSwell = automation("Pad swell", COLOR.auto, param(padBus, "volume"), [[0, 0], [BLOCK * BAR / 2, LEVEL.pad]]);
  const stabDelay = automation("Stab delay send", COLOR.auto, param(stabBus, "volume"), [[0, LEVEL.stab], [BREAKDOWN * BAR / 2, LEVEL.stab * 1.2], [BREAKDOWN * BAR, LEVEL.stab]]);

  const rows = [["Kick", COLOR.kick], ["Clap", COLOR.clap], ["Hats", COLOR.hats], ["Percussion", COLOR.perc], ["FX", COLOR.fx], ["Bass", COLOR.bass], ["Acid", COLOR.acid], ["Stabs", COLOR.stab],
    ["Pad", COLOR.pad], ["Wind", COLOR.pad], ["Arp", COLOR.arp], ["Acid cutoff", COLOR.auto], ["Acid resonance", COLOR.auto], ["Bass wobble", COLOR.auto], ["Pad volume", COLOR.auto], ["Stab volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const clap16 = [place(clapBeat, BLOCK - 1), clapFill];
  const half = BLOCK / 2;
  const sections = [
    {name: "Intro", bars: BLOCK, play: {Kick: kickBeat, Hats: [rest(half), place(hatsOffbeat, half)], Percussion: [rest(half), place(perc, half)], Pad: [rest(half), place(padDrone, half)], "Pad volume": padSwell, Wind: [rest(half), place(windHold, half)]}},
    {name: "Groove", bars: BLOCK, play: {Kick: kickBeat, Clap: [rest(half), place(clapBeat, half - 1), clapFill], Hats: hatsRolling, Percussion: perc, Bass: bassRoll, "Bass wobble": wobbleDepth,
      Stabs: [rest(half), place(stabsA, half)], Pad: padDrone, FX: [rest(BLOCK - RISER_BARS), riseUp]}},
    {name: "Acid", bars: BLOCK, play: {Kick: kickBeat, Clap: clap16, Hats: hatsRolling, Percussion: perc, Bass: bassRoll, Acid: acidLine, "Acid cutoff": acidSweep, "Acid resonance": acidReso, Stabs: stabsA, Pad: padDrone,
      FX: [dropHit]}},
    {name: "Peak", bars: BLOCK, play: {Kick: kickBeat, Clap: clap16, Hats: hatsPeak, Percussion: perc, Bass: bassRoll, Acid: acidLine, Stabs: stabsA, Pad: padDrone, FX: [dropHit, rest(half - 1), dropHit]}},
    {name: "Breakdown", bars: BREAKDOWN, play: {Hats: shakerBreak, Pad: padHold, Stabs: stabsB, "Stab volume": stabDelay, FX: [dropHit, rest(BREAKDOWN - 1 - RISER_BARS), riseUp],
      Clap: [rest(half), place(clapBeat, half - ROLL_BARS), roll], Kick: [rest(BREAKDOWN - 4), place(kickBeat, 4)], Percussion: [rest(half), place(perc, half)], Wind: windHold}},
    {name: "Peak 2", bars: BLOCK, play: {Kick: kickBeat, Clap: clap16, Hats: hatsPeak, Percussion: perc, Bass: bassChanges, "Bass wobble": wobbleDepth, Acid: acidLine, "Acid cutoff": acidSweepB, Stabs: stabsB,
      Pad: padHold, Arp: arpLoop, FX: [dropHit, rest(half - 1), dropHit]}},
    {name: "Outro", bars: OUTRO, play: {Kick: kickBeat, Hats: hatsRolling, Percussion: perc, Bass: [place(bassRoll, OUTRO / 2)], Pad: padDrone, Stabs: [place(stabsA, OUTRO / 2)]}},
    {name: "End", bars: END, play: {Kick: kickEnd}},
  ];
  return buildProject({name: "Black Ice", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
