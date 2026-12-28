/**
 * "Thin Ice Dub": reggae turning into dub, in G minor at 74 BPM with a loose swing. A one-drop beat (kick and rim land together
 * on beat 3), a deep rounded bass that leaves a lot of air, offbeat guitar chops and an organ bubble, a melodica tune and a short
 * horn riff. The dub sections drop instruments in and out of the mix and throw the snare, chops and organ into a long dotted
 * echo (the delay return's level is automated), with the chop filter sweeping through a band.
 *
 * Harmony (one bar per chord): Gm7 – Cm7 – Gm7 – D7 (i – iv – i – V), all song.
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, pitch, chord, voiceLead, hits, melody, slotNotes, withSemis, humanize, scaleVel, joinBars,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 74;
/** Loose swing on the offbeat sixteenths of hats, organ bubble and bass. */
const SWING = 0.3;

/** Section lengths in bars. */
const INTRO = 4, GROOVE = 8, TUNE = 8, DUB = 8, OUTRO = 4, END = 1;

const COLOR = {kick: PALETTE[0], snare: PALETTE[1], hats: PALETTE[2], perc: PALETTE[3], fx: PALETTE[9], bass: PALETTE[6], skank: PALETTE[7], organ: PALETTE[5], horns: PALETTE[2],
  tune: PALETTE[8], auto: PALETTE[4]};

const CHORDS = [chord("G4", "min7"), chord("C4", "min7"), chord("G4", "min7"), chord("D4", "dom7")];
const ROOTS = ["G2", "C3", "G2", "D3"].map(pitch);
/** Registers (MIDI) the chops, the organ and the horns are voiced around. */
const SKANK_CENTER = pitch("D5"), ORGAN_CENTER = pitch("G4"), HORN_CENTER = pitch("D6");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.85, snare: 0.7, hats: 0.45, perc: 0.5, fx: 0.5, bass: 0.8, skank: 0.5, organ: 0.45, horns: 0.5, tune: 0.55, spring: 0.5, echo: 0.45, master: 0.8};
/** The echo return's resting level, and how far a throw opens it. */
const ECHO_THROW = 0.9;

/** The melodica tune over Gm – Cm – Gm – D7, twice (call, then a higher answer), one text per bar. */
const TUNE_LINE = joinBars([
  "G5:4 Bb5:4 D6:6 -:2", "C6:4 Eb6:4 D6:4 C6:4", "Bb5:4 G5:4 A5:4 Bb5:4", "A5:6 F#5:2 A5:4 -:4",
  "D6:4 F6:4 G6:6 -:2", "Eb6:4 G6:4 F6:4 Eb6:4", "D6:4 Bb5:4 C6:4 D6:4", "A5:4 F#5:4 G5:8",
]);
/** The horn riff, one text per bar of Gm – Cm – Gm – D7. */
const HORN_RIFF = joinBars([
  "D6:3 -:1 D6:2 F6:2 G6:4 -:4", "C6:3 -:1 Eb6:2 G6:2 Eb6:4 -:4", "D6:3 -:1 D6:2 F6:2 G6:2 Bb6:2 A6:4", "A5:4 F#6:4 A6:4 F#6:2 D6:2",
]);

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().swing  // 0.3
 */
export function build() {
  const spring = insert("Spring reverb", COLOR.fx, [createEffect("eq", {lowCut: 300, highCut: 6500}), createEffect("reverb", {decay: 1.8, predelay: 0.01, damping: 5000, mix: 1})], {volume: LEVEL.spring});
  const echo = insert("Echo", COLOR.fx, [createEffect("delay", {time: "1/4d", feedback: 0.62, pingpong: true, tone: 2800, mix: 1}), createEffect("eq", {lowCut: 300, highCut: 5000})], {volume: LEVEL.echo, sends: [[spring, 0.2]]});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 35, lowGain: 2, lowFreq: 70, midGain: -2, midFreq: 300})], {volume: LEVEL.kick});
  const snareBus = insert("Rim and snare", COLOR.snare, [createEffect("eq", {lowCut: 200}), createEffect("compressor", {threshold: -16, ratio: 3, attack: 0.004, release: 0.1})],
    {volume: LEVEL.snare, sends: [[spring, 0.25], [echo, 0.3]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 600, highCut: 9000})], {volume: LEVEL.hats, pan: 0.15, sends: [[spring, 0.08]]});
  const percBus = insert("Percussion", COLOR.perc, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.perc, pan: -0.25, sends: [[echo, 0.25], [spring, 0.15]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 80})], {volume: LEVEL.fx, sends: [[spring, 0.3]]});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30, highCut: 1800, lowGain: 2, lowFreq: 80}), createEffect("compressor", {threshold: -18, ratio: 4, attack: 0.02, release: 0.2})], {volume: LEVEL.bass});
  const chopBand = createEffect("filter", {filterType: "bandpass", cutoff: 2500, resonance: 1.5, mix: 1});
  const skankBus = insert("Chops", COLOR.skank, [createEffect("eq", {lowCut: 250, highCut: 7000}), chopBand], {volume: LEVEL.skank, pan: 0.2, sends: [[echo, 0.3], [spring, 0.2]]});
  const organBus = insert("Organ", COLOR.organ, [createEffect("eq", {lowCut: 200, highCut: 6000}), createEffect("chorus", {rate: 0.8, depth: 4, mix: 0.3})], {volume: LEVEL.organ, pan: -0.2, sends: [[echo, 0.25], [spring, 0.25]]});
  const hornBus = insert("Horns", COLOR.horns, [createEffect("eq", {lowCut: 300, highCut: 7500}), createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.008, release: 0.12})],
    {volume: LEVEL.horns, pan: 0.1, sends: [[echo, 0.2], [spring, 0.3]]});
  const tuneBus = insert("Melodica", COLOR.tune, [createEffect("eq", {lowCut: 300, highCut: 6500})], {volume: LEVEL.tune, sends: [[echo, 0.35], [spring, 0.25]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, snareBus, hatBus, percBus, fxBus, bassBus, skankBus, organBus, hornBus, tuneBus, spring, echo];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-lofi", kickBus);
  const rim = drum("Rim", "rim", snareBus);
  const snare = drum("Snare", "snare-lofi", snareBus);
  const hat = drum("Hat", "hat-closed", hatBus, {cutoff: 9000});
  const openHat = drum("Open hat", "hat-open", hatBus, {cutoff: 8000});
  const shaker = drum("Shaker", "shaker", hatBus);
  const conga = drum("Conga", "conga", percBus);
  const woodblock = drum("Wood block", "perc-wood", percBus);
  const tomLow = drum("Tom low", "tom-low", percBus);
  const impact = drum("Impact", "impact", fxBus);
  const bass = createChannel("Bass", "synth", {wave1: "sine", wave2: "triangle", oscMix: 0.3, sub: 0.35, cutoff: 700, resonance: 0.7, filterEnv: 0.5, keyTrack: 0.2,
    aA: 0.01, aD: 0.4, aS: 0.7, aR: 0.12, mono: true, glide: 0.02, gain: 0.6}, {color: COLOR.bass, mixer: bassBus.id});
  const chop = createChannel("Guitar chop", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 3, ratio3: 1, index2: 2.2, index3: 0.8, mD: 0.08, mS: 0, aD: 0.14, aS: 0, aR: 0.06, gain: 0.5},
    {color: COLOR.skank, mixer: skankBus.id});
  const organ = createChannel("Organ", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 2, ratio3: 4, index2: 0.6, index3: 0.4, mA: 0.01, mD: 0.1, mS: 1, mR: 0.08,
    aA: 0.01, aD: 0.1, aS: 1, aR: 0.08, gain: 0.3}, {color: COLOR.organ, mixer: organBus.id});
  const horns = createChannel("Horns", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 6, unison: 3, spread: 15, cutoff: 1300, resonance: 1.5, filterEnv: 2.2, keyTrack: 0.5,
    fA: 0.05, fD: 0.2, fS: 0.55, fR: 0.12, aA: 0.04, aD: 0.2, aS: 0.75, aR: 0.15, gain: 0.3}, {color: COLOR.horns, mixer: hornBus.id});
  const tune = createChannel("Melodica", "synth", {wave1: "square", wave2: "triangle", oscMix: 0.4, osc2Semi: 12, cutoff: 3000, resonance: 1.5, filterEnv: 0.4,
    aA: 0.04, aD: 0.1, aS: 0.9, aR: 0.12, lfoRate: 5, lfoPitch: 10, mono: true, glide: 0.03, gain: 0.45}, {color: COLOR.tune, mixer: tuneBus.id});
  const channels = [kick, rim, snare, hat, openHat, shaker, conga, woodblock, tomLow, impact, bass, chop, organ, horns, tune];

  // Drums: one drop (beat 3), swung eighth hats
  const oneDrop = pattern("Beat", 1, COLOR.kick, [[kick, humanize(hits("........x......."), {seed: 1, vel: 0.03})], [rim, humanize(hits("........x......."), {seed: 2, vel: 0.03})],
    [hat, humanize(hits("x.o.x.o.x.o.x.o."), {seed: 3, vel: 0.07})], [shaker, humanize(hits("..g...g...g...g."), {seed: 4})]]);
  const beatFull = pattern("Beat (with snare)", 1, COLOR.kick, [[kick, humanize(hits("........x.....x."), {seed: 5, vel: 0.03})], [rim, hits("........x.......")], [snare, hits("............g...")],
    [hat, humanize(hits("x.o.x.o.x.o.x.o."), {seed: 6, vel: 0.07})], [openHat, hits("..............o."), ], [shaker, humanize(hits("g.g.g.g.g.g.g.g."), {seed: 7})]]);
  const dubBeat = pattern("Beat (dub)", 1, COLOR.kick, [[kick, hits("........x.......")], [rim, hits("........x.......")], [snare, humanize(hits("............o..."), {seed: 8})]]);
  const fillBar = pattern("Fill", 1, COLOR.perc, [[rim, hits("........x.......")], [kick, hits("........x.......")], [tomLow, hits("............x.x.")], [snare, hits("..............xx")]]);
  const percLoop = pattern("Percussion", 2, COLOR.perc, [[conga, humanize(hits("..x...o...x.g... ..x...o...x...og"), {seed: 9, vel: 0.07})], [woodblock, humanize(hits("........g....... ........g...g..."), {seed: 10})]]);
  const thud = pattern("Impact", 1, COLOR.fx, [[impact, hits("x")]]);

  // Bass: root, fifth, octave with lots of space
  const bassFeel = withSemis(hits("x.....x...x.x...", {dur: 40}), [0, 7, 0, 12]);
  const bassLoop = pattern("Bass", 4, COLOR.bass, [[bass, humanize(slotNotes(ROOTS, BAR, bassFeel), {seed: 11, vel: 0.05})]]);
  const bassSparse = pattern("Bass (sparse)", 4, COLOR.bass, [[bass, humanize(slotNotes(ROOTS, BAR, hits("........x.....x.", {dur: 70})), {seed: 12, vel: 0.05})]]);

  // Chops, organ, horns, tune
  const voicedSkank = voiceLead(CHORDS, SKANK_CENTER);
  const skankLoop = pattern("Chops", 4, COLOR.skank, [[chop, humanize(slotNotes(voicedSkank, BAR, hits("..x...x...x...x.", {dur: 18})), {seed: 13, vel: 0.06})]]);
  const bubble = pattern("Organ bubble", 4, COLOR.organ, [[organ, humanize(slotNotes(voiceLead(CHORDS, ORGAN_CENTER), BAR, hits("..x.x...x.x...x.", {dur: 18})), {seed: 14, vel: 0.06})]]);
  const organHold = pattern("Organ (held)", 4, COLOR.organ, [[organ, scaleVel(slotNotes(voiceLead(CHORDS, ORGAN_CENTER), BAR, [{tick: 0, dur: BAR - 6, vel: 0.6}]), 0.8)]]);
  const hornRiff = pattern("Horn riff", 4, COLOR.horns, [[horns, humanize(melody(HORN_RIFF, {gate: 0.7}), {seed: 15, vel: 0.05})]]);
  const hornStabs = pattern("Horn stabs", 4, COLOR.horns, [[horns, humanize(slotNotes(voiceLead(CHORDS, HORN_CENTER), BAR, hits("..x.....x.......", {dur: 30})), {seed: 16, vel: 0.05})]]);
  const tuneLine = pattern("Melodica tune", 8, COLOR.tune, [[tune, humanize(melody(TUNE_LINE, {gate: 0.95, vel: 0.7}), {seed: 17, vel: 0.05, timing: 2})]]);

  // Automation: echo throws, a sweeping band on the chops, a closing echo
  const throwOnce = (name, bars) => automation(name, COLOR.auto, param(echo, "volume"), [[0, LEVEL.echo], [bars * BAR - 2 * BAR, LEVEL.echo], [bars * BAR - BAR, ECHO_THROW], [bars * BAR, LEVEL.echo]]);
  const echoDubA = throwOnce("Echo throw", DUB);
  const echoDubB = automation("Echo build", COLOR.auto, param(echo, "volume"), [[0, LEVEL.echo], [DUB * BAR / 2, ECHO_THROW * 0.8], [DUB * BAR, LEVEL.echo]]);
  const echoOutro = automation("Echo tail", COLOR.auto, param(echo, "volume"), [[0, LEVEL.echo], [OUTRO * BAR, ECHO_THROW]]);
  const chopSweep = automation("Chop band", COLOR.auto, param(skankBus, "cutoff", chopBand), [[0, 600], [DUB * BAR / 2, 5000], [DUB * BAR, 2500]]);

  const rows = [["Drums", COLOR.kick], ["Percussion", COLOR.perc], ["FX", COLOR.fx], ["Bass", COLOR.bass], ["Chops", COLOR.skank], ["Organ", COLOR.organ], ["Horns", COLOR.horns], ["Melodica", COLOR.tune],
    ["Echo level", COLOR.auto], ["Chop band", COLOR.auto]].map(([name, color]) => ({name, color}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {Drums: oneDrop, Bass: bassSparse, FX: [thud]}},
    {name: "Groove", bars: GROOVE, play: {Drums: [place(oneDrop, GROOVE - 1), fillBar], Percussion: percLoop, Bass: bassLoop, Chops: skankLoop, Organ: [rest(GROOVE / 2), place(bubble, GROOVE / 2)]}},
    {name: "Tune", bars: TUNE, play: {Drums: [place(beatFull, TUNE - 1), fillBar], Percussion: percLoop, Bass: bassLoop, Chops: skankLoop, Organ: bubble, Horns: [rest(TUNE - 4), hornRiff], Melodica: tuneLine}},
    {name: "Dub A", bars: DUB, play: {Drums: [place(dubBeat, DUB / 2), place(oneDrop, DUB / 2)], Bass: bassLoop, Chops: [rest(DUB / 2), place(skankLoop, DUB / 2)], Organ: [place(organHold, DUB / 2), rest(DUB / 2)],
      "Echo level": echoDubA, "Chop band": chopSweep, Percussion: [rest(DUB / 2), place(percLoop, DUB / 2)]}},
    {name: "Groove B", bars: GROOVE, play: {Drums: [place(beatFull, GROOVE - 1), fillBar], Percussion: percLoop, Bass: bassLoop, Chops: skankLoop, Organ: bubble, Horns: hornStabs, Melodica: tuneLine}},
    {name: "Dub B", bars: DUB, play: {Drums: [rest(DUB / 4), place(dubBeat, DUB / 2), rest(DUB / 4)], Bass: [place(bassLoop, DUB / 2), rest(DUB / 4), place(bassSparse, DUB / 4)], Chops: [rest(DUB / 4), place(skankLoop, DUB / 2)],
      Horns: [rest(DUB / 2), hornRiff], "Echo level": echoDubB, Organ: organHold}},
    {name: "Outro", bars: OUTRO, play: {Drums: [place(oneDrop, OUTRO)], Bass: bassSparse, Organ: organHold, "Echo level": echoOutro}},
    {name: "End", bars: END, play: {Drums: [place(dubBeat, END)], FX: [thud]}},
  ];
  return buildProject({name: "Thin Ice Dub", bpm: BPM, swing: SWING, channels, mixer, arrangement: arrange(sections, rows)});
}
