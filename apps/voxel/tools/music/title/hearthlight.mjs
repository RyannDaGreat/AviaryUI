/**
 * "Hearthlight": the title-screen song, in F major at 96 BPM. A soft electric piano arpeggio and a ghost pad open it; the tune
 * (a flute over a music box) arrives over a warm pad, round bass and a light beat; the second pass adds plucks and strings; a lifted
 * second tune climbs on Bb - C - Dm - Am; a bridge in G minor and D minor thins to piano and bells; the last pass puts everything
 * together with a bell doubling the tune; the outro lands back on the opening arpeggio so the loop flows into its head.
 *
 * Harmony (one chord per bar): A  F - Am - Bb - C, F - Dm - Bb - C;  B  Bb - C - Dm - Am, Bb - C - F - Csus;
 * bridge  Gm - Dm - Bb - C, Gm - Am - Bb - C;  intro and outro  F - Am - Bb - C.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {createChannel, createEffect, PALETTE} from "../../../../beats/src/model/project.js";
import {
  BAR, STEP, pitch, chord, hits, melody, slotNotes, arpeggio, humanize, scaleVel, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "../../../../beats/src/demos/compose.js";

export const BPM = 96;
export const NAME = "Hearthlight";
/** Off-beat sixteenths land late by this fraction of the maximum shuffle: a relaxed, human feel. */
const SWING = 0.15;
/** Section lengths in bars. */
const INTRO = 4, A = 8, A2 = 8, B = 8, BRIDGE = 8, FINAL_A = 8, FINAL_B = 8, OUTRO = 4;
/** Ticks a pad note runs into the next bar so chords cross over, and how far humanized notes may drift off the grid. */
const PAD_OVERLAP = 2 * STEP, DRIFT = 3;
const COLOR = {pad: PALETTE[5], warm: PALETTE[7], strings: PALETTE[6], keys: PALETTE[4], pluck: PALETTE[2], bell: PALETTE[8], lead: PALETTE[3], bass: PALETTE[6], drums: PALETTE[0], fx: PALETTE[9], auto: PALETTE[1]};

const PROG_A = [["F", "maj"], ["A", "min"], ["Bb", "maj"], ["C", "maj"], ["F", "maj"], ["D", "min"], ["Bb", "maj"], ["C", "maj"]];
const PROG_B = [["Bb", "maj"], ["C", "maj"], ["D", "min"], ["A", "min"], ["Bb", "maj"], ["C", "maj"], ["F", "maj"], ["C", "sus4"]];
const PROG_BRIDGE = [["G", "min"], ["D", "min"], ["Bb", "maj"], ["C", "maj"], ["G", "min"], ["A", "min"], ["Bb", "maj"], ["C", "maj"]];
const PROG_INTRO = PROG_A.slice(0, 4);
const BASS_LOW = pitch("D2");
/** Registers (MIDI) the chords are voiced around: pads, warm pad, strings, electric piano, plucks. */
const CENTER = {ghost: pitch("E5"), warm: pitch("C5"), strings: pitch("G5"), keys: pitch("C5"), pluck: pitch("A5")};

/** The first tune over F - Am - Bb - C, F - Dm - Bb - C; one text per bar in sixteenths. */
const TUNE_A = joinBars([
  "A5:4 C6:4 F6:6 E6:2", "E6:4 C6:4 A5:8", "D6:4 F6:4 Bb6:6 A6:2", "G6:6 E6:2 D6:4 C6:4",
  "A5:4 C6:4 F6:4 G6:4", "A6:6 F6:2 D6:4 F6:4", "D6:6 F6:2 Bb6:8", "G6:4 E6:4 C6:4 -:4",
]);
/** The lifted tune over Bb - C - Dm - Am, Bb - C - F - Csus. */
const TUNE_B = joinBars([
  "F6:4 D6:4 F6:4 Bb6:4", "G6:6 C7:2 G6:8", "F6:4 A6:4 D7:8", "C7:6 A6:2 E6:8",
  "D7:4 C7:4 Bb6:4 A6:4", "G6:4 C7:4 E7:8", "F7:8 C7:4 A6:4", "G6:8 -:8",
]);
/** The bridge tune over Gm - Dm - Bb - C, Gm - Am - Bb - C. */
const TUNE_BRIDGE = joinBars([
  "D6:8 Bb5:4 D6:4", "A5:8 F5:4 A5:4", "D6:6 F6:2 D6:8", "E6:8 G6:4 E6:4",
  "Bb5:8 D6:4 F6:4", "C6:8 E6:4 A5:4", "D6:4 F6:4 Bb6:8", "C7:8 G6:4 E6:4",
]);
/** The intro and outro bell line over F - Am - Bb - C. */
const TUNE_INTRO = joinBars(["-:8 C6:4 E6:4", "-:16", "-:8 D6:4 F6:4", "-:12 G6:4"]);

const LEVEL = {kick: 0.45, snare: 0.4, hats: 0.3, perc: 0.3, bass: 0.5, pad: 0.4, warm: 0.55, strings: 1, keys: 0.65, pluck: 0.5, bell: 0.7, lead: 0.7, flute: 0.8, fx: 0.7, reverb: 0.6, delay: 0.4, master: 0.8};
const GENTLE_LOUDNESS = {threshold: -24, ratio: 1.5, makeup: 6.5};
const SWELL_START = 0.2;

/** Pure function. An open voicing: root, fifth, seventh in place, the third an octave up (no semitone between voices), moved by octaves to sit nearest `center`. */
const openVoicing = (name, quality, center) => {
  const [base, third, ...others] = chord(`${name}0`, quality);
  const tones = [base, ...others.filter(tone => tone - base < 12), third + 12].sort((a, b) => a - b);
  const mean = tones.reduce((sum, tone) => sum + tone, 0) / tones.length;
  return tones.map(tone => tone + 12 * Math.round((center - mean) / 12));
};
const voicings = (prog, center) => prog.map(([name, quality]) => openVoicing(name, quality, center));

export default function build() {
  const reverb = insert("Hall", COLOR.fx, [createEffect("eq", {lowCut: 200, highCut: 9000}), createEffect("reverb", {decay: 4.5, predelay: 0.03, damping: 6000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Echo", COLOR.fx, [createEffect("delay", {time: "1/4d", feedback: 0.4, tone: 4500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay, sends: [[reverb, 0.3]]});
  const kickBus = insert("Kick", COLOR.drums, [createEffect("eq", {lowCut: 35})], {volume: LEVEL.kick});
  const snareBus = insert("Snare", COLOR.drums, [createEffect("eq", {lowCut: 150})], {volume: LEVEL.snare, sends: [[reverb, 0.3]]});
  const hatBus = insert("Hats", COLOR.drums, [createEffect("eq", {lowCut: 500})], {volume: LEVEL.hats, pan: 0.15, sends: [[reverb, 0.1]]});
  const percBus = insert("Percussion", COLOR.drums, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.perc, sends: [[reverb, 0.25]]});
  const pump = (threshold = -34) => createEffect("compressor", {threshold, ratio: 3, attack: 0.005, release: 0.2, knee: 6, sidechain: kickBus.id});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.2})], {volume: LEVEL.bass});
  const padBus = insert("Pads", COLOR.pad, [createEffect("eq", {lowCut: 100}), createEffect("chorus", {rate: 0.2, depth: 6, mix: 0.3}), pump()], {volume: LEVEL.pad, sends: [[reverb, 0.3]]});
  const warmBus = insert("Warm pad", COLOR.warm, [createEffect("eq", {lowCut: 120}), pump()], {volume: LEVEL.warm, pan: -0.2, sends: [[reverb, 0.3]]});
  const stringsBus = insert("Strings", COLOR.strings, [createEffect("eq", {lowCut: 200}), pump()], {volume: LEVEL.strings, pan: 0.2, sends: [[reverb, 0.4]]});
  const keysBus = insert("Keys", COLOR.keys, [createEffect("eq", {lowCut: 150}), createEffect("chorus", {rate: 0.5, depth: 5, mix: 0.3})], {volume: LEVEL.keys, pan: -0.15, sends: [[reverb, 0.3], [delay, 0.1]]});
  const pluckBus = insert("Plucks", COLOR.pluck, [createEffect("eq", {lowCut: 300}), pump(-36)], {volume: LEVEL.pluck, pan: 0.2, sends: [[delay, 0.35], [reverb, 0.3]]});
  const bellBus = insert("Bells", COLOR.bell, [createEffect("eq", {lowCut: 400})], {volume: LEVEL.bell, pan: -0.1, sends: [[delay, 0.4], [reverb, 0.45]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 300})], {volume: LEVEL.lead, sends: [[delay, 0.25], [reverb, 0.35]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 120})], {volume: LEVEL.fx, sends: [[reverb, 0.4]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master, GENTLE_LOUDNESS);
  const mixer = [master, kickBus, snareBus, hatBus, percBus, bassBus, padBus, warmBus, stringsBus, keysBus, pluckBus, bellBus, leadBus, fxBus, reverb, delay];

  const surge = (role, preset, bus, params = {}) => createChannel(`${role}: ${preset.split("/").at(-1)}`, "websurge", {patch: `Factory/${preset}`, octave: 0, gain: 0.8, ...params}, {color: bus.color, mixer: bus.id});
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const ghost = surge("Pad", "Pads/Ghost Pad", padBus), warm = surge("Pad", "Pads/MKS-70 Warm Pad", warmBus), strings = surge("Strings", "Polysynths/Juno-60 Strings", stringsBus);
  const keys = surge("Keys", "Keys/Soft Suitcase", keysBus), pluck = surge("Pluck", "Plucks/Late Fall", pluckBus), box = surge("Bell", "Plucks/Magic Music Box", bellBus);
  const bell = surge("Hook", "Plucks/Fantasy Bell", bellBus), flute = surge("Tune", "Winds/Dreamy Flute", leadBus, {gain: 1}), bass = surge("Bass", "Basses/Smoothie", bassBus);
  const rise = surge("Riser", "Sequences/Filter Buildup", fxBus, {gain: 0.5}), glitter = surge("FX", "FX/XG Stardust", fxBus, {gain: 0.6});
  const kick = drum("Kick", "kick-deep", kickBus), snare = drum("Snare", "snare-fat", snareBus), rim = drum("Rim", "rim", snareBus), hat = drum("Closed hat", "hat-closed", hatBus);
  const shaker = drum("Shaker", "shaker", percBus), ride = drum("Ride", "ride", percBus), tomMid = drum("Tom mid", "tom-mid", snareBus), crash = drum("Crash", "crash", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const channels = [kick, snare, rim, hat, shaker, ride, tomMid, crash, reverseCrash, bass, ghost, warm, strings, keys, pluck, box, bell, flute, rise, glitter];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const holdRhythm = vel => [{tick: 0, dur: BAR + PAD_OVERLAP, vel}];
  const set = (name, prog) => {
    const bars = prog.length, roots = prog.map(([root]) => BASS_LOW + ((pitch(`${root}0`) - BASS_LOW) % 12 + 12) % 12);
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const arpOf = (center, order, vel, gate, stepTicks = 2 * STEP) => loose(arpeggio(voicings(prog, center), BAR, {stepTicks, order, octaves: 2, vel, gate}));
    return {
      ghost: part("Pad", COLOR.pad, ghost, loose(slotNotes(voicings(prog, CENTER.ghost), BAR, holdRhythm(0.7)))),
      warm: part("Warm pad", COLOR.warm, warm, loose(slotNotes(voicings(prog, CENTER.warm), BAR, holdRhythm(0.65)))),
      strings: part("Strings", COLOR.strings, strings, loose(slotNotes(voicings(prog, CENTER.strings), BAR, holdRhythm(0.7)))),
      keysArp: part("Keys (arpeggio)", COLOR.keys, keys, arpOf(CENTER.keys, [0, 1, 2, 3, 2, 1, 2, 1], 0.55, 1.6)),
      keys: part("Keys", COLOR.keys, keys, loose(slotNotes(voicings(prog, CENTER.keys).map(tones => tones.slice(1)), BAR, hits("x.....x...x.....", {dur: 5 * STEP}).map(note => ({...note, vel: note.vel * 0.7}))))),
      pluck: part("Pluck", COLOR.pluck, pluck, arpOf(CENTER.pluck, [0, 1, 2, 3, 2, 1, 2, 1], 0.55, 1.4)),
      bass: part("Bass", COLOR.bass, bass, loose(slotNotes(roots, BAR, [{tick: 0, dur: 6 * STEP, vel: 0.85}, {tick: 6 * STEP, dur: 2 * STEP, vel: 0.55, semis: 7}, {tick: 8 * STEP, dur: 6 * STEP, vel: 0.75}]))),
      bassLong: part("Bass (long)", COLOR.bass, bass, slotNotes(roots, BAR, [{tick: 0, dur: BAR - STEP, vel: 0.7}])),
    };
  };
  const SA = set("A", PROG_A), SB = set("B", PROG_B), SBR = set("bridge", PROG_BRIDGE), SI = set("intro", PROG_INTRO);

  const tune = (name, channel, bars, text, vel, semis = 0) => pattern(name, bars, COLOR.lead, [[channel, loose(melody(text, {gate: 0.97, vel}).map(note => ({...note, pitch: note.pitch + semis})))]]);
  const fluteA = tune("Flute A", flute, 8, TUNE_A, 0.7), boxA = tune("Music box A", box, 8, TUNE_A, 0.5, 12);
  const fluteB = tune("Flute B", flute, 8, TUNE_B, 0.75), bellB = tune("Bell B", bell, 8, TUNE_B, 0.6, 12), boxB = tune("Music box B", box, 8, TUNE_B, 0.55);
  const bridgeKeys = tune("Keys bridge tune", keys, 8, TUNE_BRIDGE, 0.55), bridgeBox = tune("Music box bridge", box, 8, TUNE_BRIDGE, 0.45, 12);
  const introBell = tune("Bell intro", box, 4, TUNE_INTRO, 0.5);

  const kit = (name, bars, parts) => pattern(name, bars, COLOR.drums, parts.map(([channel, steps, amount = 0.08]) => [channel, humanize(hits(steps), {seed: steps.length + bars, vel: amount, timing: 2})]));
  const beatA = kit("Beat A", 1, [[kick, "x.....x...x....."], [rim, "....o.......o..."], [shaker, "o.o.o.o.o.o.o.o."]]);
  const beatB = kit("Beat B", 1, [[kick, "x.....x..x.x...."], [snare, "....x.......x..."], [hat, "x.x.x.x.x.x.x.xg"], [shaker, "..o...o...o...o."]]);
  const beatEnd = kit("Beat end", 1, [[kick, "x.....x..x.x...."], [snare, "....x.......x..."], [hat, "xoxoxoxoxoxoxoxo"], [ride, "x...x...x...x..."]]);
  const beatSoft = kit("Beat soft", 1, [[kick, "x.......x......."], [shaker, "..o...o...o...o."]]);
  const fill = pattern("Fill", 1, COLOR.drums, [[snare, snareRoll(1)], [tomMid, hits("..........x.x.x.")]]);
  const hit = pattern("Crash", 1, COLOR.fx, [[crash, hits("x")]]);
  const back = pattern("Reverse crash", 1, COLOR.fx, [[reverseCrash, hits("x")]]);
  const riseLong = pattern("Riser", 2, COLOR.fx, [[rise, [{tick: 0, dur: 2 * BAR - STEP, pitch: pitch("F4"), vel: 0.7}]]]);
  const sparkle = pattern("Sparkle", 4, COLOR.fx, [[glitter, [{tick: 0, dur: 4 * BAR - STEP, pitch: pitch("C6"), vel: 0.5}]]]);

  const warmVolume = param(warmBus, "volume"), padVolume = param(padBus, "volume");
  const auto = {
    padIn: automation("Pad swell", COLOR.auto, padVolume, [[0, LEVEL.pad * SWELL_START], [INTRO * BAR, LEVEL.pad]]),
    padOut: automation("Pad fades", COLOR.auto, padVolume, [[0, LEVEL.pad], [OUTRO * BAR, LEVEL.pad * SWELL_START]]),
    hallBridge: automation("Hall swells", COLOR.auto, param(reverb, "volume"), [[0, LEVEL.reverb], [BRIDGE * BAR / 2, LEVEL.reverb * 1.5], [BRIDGE * BAR, LEVEL.reverb]]),
    warmDip: automation("Warm pad dips", COLOR.auto, warmVolume, [[0, LEVEL.warm], [BRIDGE * BAR / 2, LEVEL.warm * 0.5], [BRIDGE * BAR, LEVEL.warm]]),
  };
  const rows = [["Kit", "drums"], ["Fills", "drums"], ["Bass", "bass"], ["Ghost pad", "pad"], ["Warm pad", "warm"], ["Strings", "strings"], ["Keys", "keys"], ["Pluck", "pluck"], ["Flute", "lead"], ["Bell", "bell"], ["FX", "fx"],
    ["Pad volume", "auto"], ["Hall volume", "auto"], ["Warm volume", "auto"]].map(([name, color]) => ({name, color: COLOR[color]}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {"Ghost pad": SI.ghost, Keys: SI.keysArp, Bell: introBell, "Pad volume": auto.padIn, FX: [sparkle]}},
    {name: "A", bars: A, play: {Kit: beatA, "Ghost pad": SA.ghost, "Warm pad": SA.warm, Keys: SA.keys, Bass: SA.bass, Flute: fluteA, Bell: boxA, Fills: [rest(A - 1), fill], FX: [hit]}},
    {name: "A2", bars: A2, play: {Kit: beatB, "Ghost pad": SA.ghost, "Warm pad": SA.warm, Keys: SA.keys, Pluck: SA.pluck, Bass: SA.bass, Flute: fluteA, Bell: boxA, Strings: [rest(4), place(SA.strings, 4)], Fills: [rest(A2 - 1), fill], FX: [hit]}},
    {name: "B", bars: B, play: {Kit: beatB, "Ghost pad": SB.ghost, "Warm pad": SB.warm, Strings: SB.strings, Keys: SB.keys, Pluck: SB.pluck, Bass: SB.bass, Flute: fluteB, Bell: boxB, FX: [hit, rest(B - 3), riseLong], Fills: [rest(B - 1), fill]}},
    {name: "Bridge", bars: BRIDGE, play: {Kit: [rest(4), place(beatSoft, 4)], "Ghost pad": SBR.ghost, "Warm pad": SBR.warm, Keys: bridgeKeys, Bell: bridgeBox, Bass: [rest(4), place(SBR.bassLong, 4)], "Hall volume": auto.hallBridge, "Warm volume": auto.warmDip,
      FX: [rest(BRIDGE - 2), riseLong], Fills: [rest(BRIDGE - 1), fill]}},
    {name: "Final A", bars: FINAL_A, play: {Kit: beatB, "Ghost pad": SA.ghost, "Warm pad": SA.warm, Strings: SA.strings, Keys: SA.keys, Pluck: SA.pluck, Bass: SA.bass, Flute: fluteA, Bell: boxA, FX: [hit], Fills: [rest(FINAL_A - 1), fill]}},
    {name: "Final B", bars: FINAL_B, play: {Kit: beatEnd, "Ghost pad": SB.ghost, "Warm pad": SB.warm, Strings: SB.strings, Keys: SB.keys, Pluck: SB.pluck, Bass: SB.bass, Flute: fluteB, Bell: bellB, FX: [hit], Fills: [rest(FINAL_B - 1), fill]}},
    {name: "Outro", bars: OUTRO, play: {Kit: [place(beatSoft, 2), rest(2)], "Ghost pad": SI.ghost, "Warm pad": [place(SI.warm, 2), rest(2)], Keys: SI.keysArp, Bell: introBell, Bass: [place(SI.bassLong, 2), rest(2)], "Pad volume": auto.padOut}},
  ];
  return buildProject({name: NAME, bpm: BPM, swing: SWING, channels, mixer, arrangement: arrange(sections, rows)});
}
