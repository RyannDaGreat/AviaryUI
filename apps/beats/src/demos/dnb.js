/**
 * "Glacier Breaks": liquid-leaning drum and bass in F minor at 174 BPM. A syncopated two-step break with ghost snares
 * (and a chopped variation), a reese bass of detuned unison saws with a slow filter LFO and a filter that opens on each
 * build, a clean sine sub under it, wide atmospheric pads and an FM pluck melody that carries the intro and breakdown.
 *
 * Harmony (two bars per chord): Fm(add9) – Dbmaj7 – Bbm7 – C7 (i – VI – iv – V, the C7 from harmonic minor).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, humanize, crescendo, repeat, transpose, scaleVel,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 174;

/** Section lengths in bars. */
const INTRO = 16, BUILD = 8, DROP = 32, BREAK = 16, OUTRO = 16;
/** Bars per chord, and bars of the snare roll and the riser that lead into a drop. */
const CHORD_BARS = 2, ROLL_BARS = 4, RISER_BARS = 4;
/** One chord slot in ticks. */
const SLOT = CHORD_BARS * BAR;

const COLOR = {drums: PALETTE[0], hats: PALETTE[2], fx: PALETTE[9], reese: PALETTE[7], sub: PALETTE[6], pad: PALETTE[5], pluck: PALETTE[4], auto: PALETTE[3]};

const CHORDS = [chord("F4", "madd9"), chord("Db5", "maj7"), chord("Bb4", "min7"), chord("C5", "dom7")];
/** Sub roots: kept between 34 and 66 Hz so the sub stays audible and never muddy. */
const SUB_ROOTS = ["F2", "Db2", "Bb2", "C3"].map(pitch);
/** The reese sits an octave over the sub. */
const REESE_OCTAVE = 12;
/** Register (MIDI) the pads are voiced around. */
const PAD_CENTER = pitch("Ab5");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.85, snare: 0.65, hats: 0.42, fx: 0.5, reese: 0.5, sub: 0.7, pad: 0.4, pluck: 0.4, reverb: 0.6, delay: 0.45, master: 0.8};

/** The pluck melody, two bars per chord (sixteenth steps): F minor pentatonic with E natural over C7. */
const PLUCK_LINE = [
  "C6:4 Ab5:4 F5:4 G5:4 Ab5:8 -:8",
  "F6:4 Eb6:4 C6:4 Ab5:4 F5:8 -:8",
  "Db6:4 C6:4 Bb5:4 F5:4 Db6:8 -:8",
  "E6:4 G6:4 Bb6:4 G6:4 E6:8 -:8",
].join(" ");

/** The bass rhythm inside each two-bar chord slot: start step and length in steps, locked to the two-step kicks. */
const BASS_RHYTHM = [[0, 10], [10, 6], [16, 6], [22, 4], [26, 6]];
const BASS_RHYTHM_B = [[0, 6], [6, 4], [10, 6], [16, 10], [26, 3], [29, 3]];

/**
 * Pure function. A slot rhythm from [startStep, lengthSteps] pairs, accenting the first hit; for slotNotes().
 *
 * Examples:
 *     >>> stepRhythm([[0, 10], [10, 6]])  // [{tick: 0, dur: 240, vel: 0.9}, {tick: 240, dur: 144, vel: 0.75}]
 */
function stepRhythm(pairs) {
  return pairs.map(([start, length], index) => ({tick: start * STEP, dur: length * STEP, vel: index === 0 ? 0.9 : 0.75}));
}

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 174
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 350, highCut: 9000}), createEffect("reverb", {decay: 4, predelay: 0.03, damping: 6500, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/4d", feedback: 0.4, tone: 3500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.drums, [createEffect("eq", {lowCut: 30, lowGain: 1.5, lowFreq: 60, midGain: -2, midFreq: 400})], {volume: LEVEL.kick});
  const snareBus = insert("Snare", COLOR.drums, [createEffect("eq", {lowCut: 160, midGain: 1.5, midFreq: 200}), createEffect("compressor", {threshold: -16, ratio: 4, attack: 0.003, release: 0.08})],
    {volume: LEVEL.snare, sends: [[reverb, 0.12]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 700, highGain: 1.5})], {volume: LEVEL.hats, pan: 0.15, sends: [[reverb, 0.06]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 80})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const duck = () => createEffect("compressor", {threshold: -24, ratio: 4, attack: 0.002, release: 0.12, knee: 4, sidechain: kickBus.id});
  const reeseFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 4});
  const reeseBus = insert("Reese", COLOR.reese, [createEffect("eq", {lowCut: 90, midGain: 2, midFreq: 700}), createEffect("distortion", {mode: "soft", drive: 0.45, mix: 0.7}),
    reeseFilter, duck()], {volume: LEVEL.reese});
  const subBus = insert("Sub", COLOR.sub, [createEffect("eq", {lowCut: 25, highCut: 180}), duck()], {volume: LEVEL.sub});
  const padBus = insert("Pads", COLOR.pad, [createEffect("eq", {lowCut: 200}), createEffect("chorus", {rate: 0.25, depth: 7, mix: 0.45}), duck()], {volume: LEVEL.pad, sends: [[reverb, 0.45]]});
  const pluckBus = insert("Pluck", COLOR.pluck, [createEffect("eq", {lowCut: 300})], {volume: LEVEL.pluck, pan: -0.15, sends: [[delay, 0.35], [reverb, 0.3]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.01, release: 0.2, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.06, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, snareBus, hatBus, fxBus, reeseBus, subBus, padBus, pluckBus, reverb, delay];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-dnb", kickBus);
  const snare = drum("Snare", "snare-dnb", snareBus);
  const hat = drum("Hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const shaker = drum("Shaker", "shaker", hatBus);
  const ride = drum("Ride", "ride", hatBus);
  const crash = drum("Crash", "crash", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const reese = createChannel("Reese", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 22, oscMix: 0.5, unison: 3, spread: 25, cutoff: 900, resonance: 3, filterEnv: 0.5,
    keyTrack: 0.3, aA: 0.005, aD: 0.3, aS: 1, aR: 0.08, lfoRate: 0.35, lfoCutoff: 1.2, mono: true, glide: 0.05, gain: 0.45}, {color: COLOR.reese, mixer: reeseBus.id});
  const sub = createChannel("Sub", "synth", {wave1: "sine", wave2: "sine", oscMix: 0, cutoff: 300, resonance: 0, aA: 0.005, aD: 0.3, aS: 1, aR: 0.06, mono: true, glide: 0.05, gain: 0.55},
    {color: COLOR.sub, mixer: subBus.id});
  const pad = createChannel("Atmos pad", "synth", {wave1: "saw", wave2: "triangle", osc2Detune: 10, unison: 5, spread: 30, cutoff: 1500, resonance: 1, filterEnv: 1,
    fA: 2, fD: 3, fS: 0.5, aA: 1.5, aD: 1, aS: 0.9, aR: 3, lfoRate: 0.1, lfoCutoff: 0.6, gain: 0.32}, {color: COLOR.pad, mixer: padBus.id});
  const pluck = createChannel("FM pluck", "fm", {algorithm: "stack", ratio1: 1, ratio2: 2, ratio3: 5, index2: 2.5, index3: 0.8, mA: 0.001, mD: 0.25, mS: 0.05, mR: 0.3,
    aA: 0.002, aD: 0.9, aS: 0.1, aR: 0.6, cutoff: 7000, gain: 0.45}, {color: COLOR.pluck, mixer: pluckBus.id});
  const channels = [kick, snare, hat, openHat, shaker, ride, crash, impact, riser, reverseCrash, reese, sub, pad, pluck];

  // Drums: two-bar breaks
  const tight = (notes, seed, vel = 0.06) => humanize(notes, {seed, vel});
  const hats8 = repeat(hits("x.o.x.o.x.o.x.o."), 2, BAR);
  const hats16 = repeat(hits("xgogxgoxxgogxgog"), 2, BAR);
  const twoStep = pattern("Two-step", 2, COLOR.drums, [[kick, tight(hits("x.........x..... x.........x...o."), 1)],
    [snare, tight(hits("....X..g.g..X..g ....X..g....X.g."), 2)], [hat, tight(hats8, 3, 0.1)]]);
  const chopped = pattern("Chopped break", 2, COLOR.drums, [[kick, tight(hits("x.x.......x..... x.........x.x..."), 4)],
    [snare, tight(hits("....X..g.x..X... ....X..g.g..X.gx"), 5)], [hat, tight(hats8, 6, 0.1)], [openHat, tight(hits("..............o. ......o.........."), 7)]]);
  const twoStepBusy = pattern("Two-step (busy)", 2, COLOR.drums, [[kick, tight(hits("x.........x..... x.........x...o."), 8)],
    [snare, tight(hits("....X..g.g..X..g ....X..g....X.g."), 9)], [hat, tight(hats16, 10, 0.1)], [shaker, tight(repeat(hits("gogogogogogogogo"), 2, BAR), 11)]]);
  const fill = pattern("Snare fill", 1, COLOR.drums, [[kick, hits("x.........x.....")], [snare, crescendo(hits("....X...xgxxXxXX"), 0.6, 1)]]);
  const introBreak = pattern("Intro hats + ride", 2, COLOR.hats, [[hat, tight(scaleVel(hats8, 0.8), 12, 0.1)], [ride, tight(repeat(hits("o...o...o...o..."), 2, BAR), 13)]]);
  const roll = pattern("Snare roll", ROLL_BARS, COLOR.drums, [[snare, crescendo([
    ...hits("x...x...x...x... x.x.x.x.x.x.x.x."), ...hits("xxxxxxxxxxxxxxxx", {offset: 2 * BAR}), ...hits("xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", {offset: 3 * BAR, stepTicks: STEP / 2}),
  ], 0.2, 1)]]);
  const dropHit = pattern("Crash + impact", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("X")]]);
  const riseUp = pattern("Riser", RISER_BARS, COLOR.fx, [[riser, hits("x")], [reverseCrash, hits("x", {offset: (RISER_BARS - 1) * BAR})]]);

  // Bass: sub and reese share the rhythm, the reese an octave up
  const bassLine = (pairs, semis, seed) => tight(slotNotes(SUB_ROOTS.map(root => root + semis), SLOT, stepRhythm(pairs)), seed, 0.04);
  const reeseA = pattern("Reese A", 8, COLOR.reese, [[reese, bassLine(BASS_RHYTHM, REESE_OCTAVE, 14)]]);
  const reeseB = pattern("Reese B", 8, COLOR.reese, [[reese, bassLine(BASS_RHYTHM_B, REESE_OCTAVE, 15)]]);
  const subA = pattern("Sub A", 8, COLOR.sub, [[sub, bassLine(BASS_RHYTHM, 0, 16)]]);
  const subB = pattern("Sub B", 8, COLOR.sub, [[sub, bassLine(BASS_RHYTHM_B, 0, 17)]]);
  const reeseHold = pattern("Reese hold", 8, COLOR.reese, [[reese, slotNotes(SUB_ROOTS.map(root => root + REESE_OCTAVE), SLOT, [{tick: 0, dur: SLOT - STEP, vel: 0.7}])]]);

  // Pads and pluck
  const padNotes = vel => slotNotes(voiceLead(CHORDS, PAD_CENTER), SLOT, [{tick: 0, dur: SLOT - 6, vel}]);
  const pads = pattern("Pads", 8, COLOR.pad, [[pad, padNotes(0.7)]]);
  const padsLow = pattern("Pads (drop)", 8, COLOR.pad, [[pad, padNotes(0.45)]]);
  const pluckLine = pattern("Pluck", 8, COLOR.pluck, [[pluck, humanize(melody(PLUCK_LINE, {gate: 0.9, vel: 0.7}), {seed: 18, vel: 0.06})]]);
  const pluckHigh = pattern("Pluck (octave)", 8, COLOR.pluck, [[pluck, scaleVel(transpose(humanize(melody(PLUCK_LINE, {gate: 0.6, vel: 0.6}), {seed: 19, vel: 0.06}), 12), 0.8)]]);

  // Automation
  const reeseBuild = automation("Reese filter build", COLOR.auto, param(reeseBus, "cutoff", reeseFilter), [[0, 150], [BUILD * BAR, 20000]]);
  const reeseBreak = automation("Reese filter break", COLOR.auto, param(reeseBus, "cutoff", reeseFilter), [[0, 200], [BREAK * BAR / 2, 300], [BREAK * BAR, 20000]]);
  const reeseOutro = automation("Reese filter outro", COLOR.auto, param(reeseBus, "cutoff", reeseFilter), [[0, 20000], [OUTRO * BAR / 2, 250]]);
  const padSwell = automation("Pad swell", COLOR.auto, param(padBus, "volume"), [[0, 0], [INTRO * BAR / 2, LEVEL.pad]]);
  const fadeOut = automation("Outro fade", COLOR.auto, param(master, "volume"), [[0, LEVEL.master], [OUTRO * BAR * 3 / 4, LEVEL.master], [OUTRO * BAR, 0]]);

  const rows = [["Drums", COLOR.drums], ["Hats", COLOR.hats], ["FX", COLOR.fx], ["Reese", COLOR.reese], ["Sub", COLOR.sub], ["Pads", COLOR.pad], ["Pluck", COLOR.pluck],
    ["Reese filter", COLOR.auto], ["Volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const phrase8 = main => [place(main, 7), fill];
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pads: [pads, pads], Pluck: [rest(8), pluckLine], Hats: [rest(8), place(introBreak, 8)], Volume: padSwell}},
    {name: "Build", bars: BUILD, play: {Drums: [place(twoStep, BUILD - ROLL_BARS), roll], Hats: [place(introBreak, BUILD - ROLL_BARS)], FX: [rest(BUILD - RISER_BARS), riseUp],
      Reese: [place(reeseHold, BUILD - 1)], "Reese filter": reeseBuild, Pads: pads, Pluck: pluckLine}},
    {name: "Drop 1", bars: DROP, play: {Drums: [...phrase8(twoStep), ...phrase8(twoStep), ...phrase8(chopped), ...phrase8(chopped)], FX: [dropHit, rest(15), dropHit],
      Reese: [reeseA, reeseA, reeseB, reeseB], Sub: [subA, subA, subB, subB], Pads: padsLow}},
    {name: "Breakdown", bars: BREAK, play: {Pads: [pads, pads], Pluck: [pluckLine, pluckHigh], Reese: [reeseHold, reeseHold], "Reese filter": reeseBreak,
      Hats: [rest(8), place(introBreak, 8 - ROLL_BARS)], Drums: [rest(BREAK - ROLL_BARS), roll], FX: [dropHit, rest(BREAK - 1 - RISER_BARS), riseUp]}},
    {name: "Drop 2", bars: DROP, play: {Drums: [...phrase8(twoStepBusy), ...phrase8(chopped), ...phrase8(twoStepBusy), ...phrase8(chopped)], FX: [dropHit, rest(15), dropHit],
      Reese: [reeseB, reeseA, reeseB, reeseA], Sub: [subB, subA, subB, subA], Pads: padsLow, Pluck: [rest(16), pluckHigh, pluckHigh]}},
    {name: "Outro", bars: OUTRO, play: {Drums: [...phrase8(twoStep), rest(8)], Hats: [rest(8), place(introBreak, 8)], Reese: [reeseA], Sub: [subA], "Reese filter": reeseOutro,
      Pads: [pads, pads], Volume: fadeOut}},
  ];
  return buildProject({name: "Glacier Breaks", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
