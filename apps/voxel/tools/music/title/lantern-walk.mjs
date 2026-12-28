/**
 * "Lantern Walk": a slow, dusty night song for the title screen, in C major at 78 BPM with a lazy swing. Vinyl crackle and a soft electric piano
 * open it; a lo-fi beat, a round bass and warm pads carry a flute tune; the second tune lifts over F - Em - Am - Dm; a bridge in E minor drops
 * the drums for piano and bells; the last pass brings everything back with a bell doubling the tune; the outro returns to the opening
 * piano and crackle, so the loop flows into its head.
 *
 * Harmony (one chord per bar): A  Cmaj7 - Am7 - Dm7 - G7, twice;  B  Fmaj7 - Em7 - Am7 - Dm7, Fmaj7 - G7 - Cmaj7 - Cmaj7;
 * bridge  Em7 - A7 - Dm7 - G7, Em7 - Am7 - Fmaj7 - G7sus;  intro and outro  Cmaj7 - Am7 - Fmaj7 - G7sus.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {createChannel, createEffect, PALETTE} from "../../../../beats/src/model/project.js";
import {
  BAR, STEP, pitch, chord, hits, melody, slotNotes, arpeggio, humanize, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "../../../../beats/src/demos/compose.js";

export const BPM = 78;
export const NAME = "Lantern Walk";
/** Off-beat sixteenths land late by this fraction of the maximum shuffle: the lazy lo-fi feel. */
const SWING = 0.25;
/** Section lengths in bars. */
const INTRO = 4, A = 8, A2 = 8, B = 8, BRIDGE = 8, FINAL_A = 8, FINAL_B = 8, OUTRO = 4;
/** Ticks a pad note runs into the next bar so chords cross over, and how far humanized notes may drift off the grid (a loose, human feel). */
const PAD_OVERLAP = 2 * STEP, DRIFT = 5;
const COLOR = {pad: PALETTE[5], keys: PALETTE[4], pluck: PALETTE[2], bell: PALETTE[8], lead: PALETTE[3], bass: PALETTE[6], drums: PALETTE[0], dust: PALETTE[9], auto: PALETTE[1]};

const PROG_A = [["C", "maj7"], ["A", "min7"], ["D", "min7"], ["G", "dom7"], ["C", "maj7"], ["A", "min7"], ["D", "min7"], ["G", "dom7"]];
const PROG_B = [["F", "maj7"], ["E", "min7"], ["A", "min7"], ["D", "min7"], ["F", "maj7"], ["G", "dom7"], ["C", "maj7"], ["C", "maj7"]];
const PROG_BRIDGE = [["E", "min7"], ["A", "dom7"], ["D", "min7"], ["G", "dom7"], ["E", "min7"], ["A", "min7"], ["F", "maj7"], ["G", "7sus4"]];
const PROG_INTRO = [["C", "maj7"], ["A", "min7"], ["F", "maj7"], ["G", "7sus4"]];
const BASS_LOW = pitch("C2");
const CENTER = {pad: pitch("E5"), keys: pitch("D5"), pluck: pitch("A5")};

/** The first tune over Cmaj7 - Am7 - Dm7 - G7, twice; one text per bar in sixteenths. */
const TUNE_A = joinBars([
  "E6:6 G6:2 E6:4 D6:4", "C6:6 E6:2 A5:8", "D6:4 F6:4 A6:4 F6:4", "G6:6 F6:2 D6:8",
  "E6:4 G6:4 C7:4 B6:4", "A6:6 G6:2 E6:8", "F6:4 A6:4 D7:4 C7:4", "B6:8 G6:4 -:4",
]);
/** The lifted tune over Fmaj7 - Em7 - Am7 - Dm7, Fmaj7 - G7 - Cmaj7 - Cmaj7. */
const TUNE_B = joinBars([
  "A6:4 C7:4 F7:8", "G6:4 B6:4 E7:8", "E7:6 D7:2 C7:8", "D7:4 A6:4 F6:8",
  "C7:4 A6:4 F6:4 A6:4", "D7:4 B6:4 G6:8", "E7:8 G6:4 E6:4", "C6:12 -:4",
]);
/** The bridge tune over Em7 - A7 - Dm7 - G7, Em7 - Am7 - Fmaj7 - G7sus. */
const TUNE_BRIDGE = joinBars([
  "B5:8 E6:4 G6:4", "C#6:8 E6:8", "A5:6 D6:2 F6:8", "B5:8 D6:4 G6:4",
  "G6:8 E6:4 B5:4", "A5:8 C6:4 E6:4", "F6:8 A5:8", "D6:8 G6:8",
]);
/** The intro and outro bell line over Cmaj7 - Am7 - Fmaj7 - G7sus. */
const TUNE_INTRO = joinBars(["-:8 E6:4 G6:4", "-:16", "-:8 C6:4 A5:4", "-:12 D6:4"]);

const LEVEL = {kick: 0.5, snare: 0.4, hats: 0.3, bass: 0.55, pad: 0.4, keys: 0.7, pluck: 0.45, bell: 0.65, lead: 0.75, dust: 0.35, reverb: 0.55, delay: 0.4, master: 0.8};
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
  const reverb = insert("Hall", COLOR.dust, [createEffect("eq", {lowCut: 200, highCut: 7500}), createEffect("reverb", {decay: 3.8, predelay: 0.03, damping: 4500, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Echo", COLOR.dust, [createEffect("delay", {time: "1/8d", feedback: 0.4, tone: 3500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay, sends: [[reverb, 0.3]]});
  const kickBus = insert("Kick", COLOR.drums, [createEffect("eq", {lowCut: 35})], {volume: LEVEL.kick});
  const snareBus = insert("Snare", COLOR.drums, [createEffect("eq", {lowCut: 150, highCut: 7000})], {volume: LEVEL.snare, sends: [[reverb, 0.3]]});
  const hatBus = insert("Hats", COLOR.drums, [createEffect("eq", {lowCut: 500, highCut: 9000})], {volume: LEVEL.hats, pan: 0.15, sends: [[reverb, 0.1]]});
  const dustBus = insert("Vinyl", COLOR.dust, [createEffect("eq", {lowCut: 300, highCut: 9000})], {volume: LEVEL.dust});
  const pump = (threshold = -34) => createEffect("compressor", {threshold, ratio: 3, attack: 0.005, release: 0.2, knee: 6, sidechain: kickBus.id});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30, highCut: 2500}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.2})], {volume: LEVEL.bass});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 100, highCut: 8000}), createEffect("chorus", {rate: 0.2, depth: 6, mix: 0.3}), pump()], {volume: LEVEL.pad, sends: [[reverb, 0.3]]});
  const keysBus = insert("Keys", COLOR.keys, [createEffect("eq", {lowCut: 150, highCut: 8000}), createEffect("chorus", {rate: 0.5, depth: 5, mix: 0.35})], {volume: LEVEL.keys, pan: -0.15, sends: [[reverb, 0.3], [delay, 0.1]]});
  const pluckBus = insert("Plucks", COLOR.pluck, [createEffect("eq", {lowCut: 300, highCut: 8000}), pump(-36)], {volume: LEVEL.pluck, pan: 0.2, sends: [[delay, 0.35], [reverb, 0.3]]});
  const bellBus = insert("Bells", COLOR.bell, [createEffect("eq", {lowCut: 400, highCut: 9000})], {volume: LEVEL.bell, pan: -0.1, sends: [[delay, 0.4], [reverb, 0.45]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 300, highCut: 9000})], {volume: LEVEL.lead, sends: [[delay, 0.25], [reverb, 0.35]]});
  const master = masterTrack([createEffect("eq", {lowCut: 25}), createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0})], LEVEL.master, GENTLE_LOUDNESS);
  const mixer = [master, kickBus, snareBus, hatBus, dustBus, bassBus, padBus, keysBus, pluckBus, bellBus, leadBus, reverb, delay];

  const surge = (role, preset, bus, params = {}) => createChannel(`${role}: ${preset.split("/").at(-1)}`, "websurge", {patch: `Factory/${preset}`, octave: 0, gain: 0.8, ...params}, {color: bus.color, mixer: bus.id});
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const ghost = surge("Pad", "Pads/Ghost Pad", padBus), keys = surge("Keys", "Keys/Soft Suitcase", keysBus), pluck = surge("Pluck", "Plucks/Late Fall", pluckBus);
  const box = surge("Bell", "Plucks/Magic Music Box", bellBus), bell = surge("Hook", "Plucks/Fantasy Bell", bellBus), flute = surge("Tune", "Winds/Dreamy Flute", leadBus, {gain: 1});
  const bass = surge("Bass", "Basses/Smoothie", bassBus);
  const kick = drum("Kick", "kick-lofi", kickBus), snare = drum("Snare", "snare-lofi", snareBus), hat = drum("Closed hat", "hat-closed", hatBus), shaker = drum("Shaker", "shaker", hatBus);
  const vinyl = drum("Vinyl", "vinyl", dustBus);
  const channels = [kick, snare, hat, shaker, vinyl, bass, ghost, keys, pluck, box, bell, flute];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const holdRhythm = vel => [{tick: 0, dur: BAR + PAD_OVERLAP, vel}];
  const set = (name, prog) => {
    const bars = prog.length, roots = prog.map(([root]) => BASS_LOW + ((pitch(`${root}0`) - BASS_LOW) % 12 + 12) % 12);
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const arpOf = (center, order, vel, gate, stepTicks = 2 * STEP) => loose(arpeggio(voicings(prog, center), BAR, {stepTicks, order, octaves: 2, vel, gate}));
    const comp = hits("x.....x...x..x..", {dur: 4 * STEP}).map(note => ({...note, vel: note.vel * 0.7}));
    return {
      ghost: part("Pad", COLOR.pad, ghost, loose(slotNotes(voicings(prog, CENTER.pad), BAR, holdRhythm(0.7)))),
      keysArp: part("Keys (arpeggio)", COLOR.keys, keys, arpOf(CENTER.keys, [0, 1, 2, 3, 2, 1, 2, 1], 0.55, 1.6)),
      keys: part("Keys", COLOR.keys, keys, loose(slotNotes(voicings(prog, CENTER.keys).map(tones => tones.slice(1)), BAR, comp))),
      pluck: part("Pluck", COLOR.pluck, pluck, arpOf(CENTER.pluck, [0, 1, 2, 3, 2, 1, 2, 1], 0.5, 1.4)),
      bass: part("Bass", COLOR.bass, bass, loose(slotNotes(roots, BAR, [{tick: 0, dur: 6 * STEP, vel: 0.85}, {tick: 7 * STEP, dur: 2 * STEP, vel: 0.55, semis: 12}, {tick: 10 * STEP, dur: 5 * STEP, vel: 0.75, semis: 7}]))),
      bassLong: part("Bass (long)", COLOR.bass, bass, slotNotes(roots, BAR, [{tick: 0, dur: BAR - STEP, vel: 0.7}])),
    };
  };
  const SA = set("A", PROG_A), SB = set("B", PROG_B), SBR = set("bridge", PROG_BRIDGE), SI = set("intro", PROG_INTRO);

  const tune = (name, channel, bars, text, vel, semis = 0) => pattern(name, bars, COLOR.lead, [[channel, loose(melody(text, {gate: 0.97, vel}).map(note => ({...note, pitch: note.pitch + semis})))]]);
  const fluteA = tune("Flute A", flute, 8, TUNE_A, 0.7), boxA = tune("Music box A", box, 8, TUNE_A, 0.45, 12);
  const fluteB = tune("Flute B", flute, 8, TUNE_B, 0.75), bellB = tune("Bell B", bell, 8, TUNE_B, 0.6, 12);
  const bridgeKeys = tune("Keys bridge tune", keys, 8, TUNE_BRIDGE, 0.6), bridgeBox = tune("Music box bridge", box, 8, TUNE_BRIDGE, 0.45, 12);
  const introBell = tune("Bell intro", box, 4, TUNE_INTRO, 0.5);

  const kit = (name, bars, parts) => pattern(name, bars, COLOR.drums, parts.map(([channel, steps, amount = 0.08]) => [channel, humanize(hits(steps), {seed: steps.length + bars, vel: amount, timing: 3})]));
  const beatA = kit("Beat A", 1, [[kick, "x.....x..x......"], [snare, "....x.......x..."], [hat, "x.x.x.x.x.x.x.xg"], [shaker, "..o...o...o...o."]]);
  const beatB = kit("Beat B", 1, [[kick, "x.....x..x.x...."], [snare, "....x.......x..x"], [hat, "xoxgxoxgxoxgxoxg"], [shaker, "o.o.o.o.o.o.o.o."]]);
  const beatSoft = kit("Beat soft", 1, [[kick, "x.......x......."], [hat, "..o...o...o...o."]]);
  const fill = pattern("Fill", 1, COLOR.drums, [[snare, snareRoll(1)]]);
  const crackle = pattern("Crackle", 1, COLOR.dust, [[vinyl, hits("x")]]);

  const padVolume = param(padBus, "volume");
  const auto = {
    padIn: automation("Pad swell", COLOR.auto, padVolume, [[0, LEVEL.pad * SWELL_START], [INTRO * BAR, LEVEL.pad]]),
    padOut: automation("Pad fades", COLOR.auto, padVolume, [[0, LEVEL.pad], [OUTRO * BAR, LEVEL.pad * SWELL_START]]),
    hallBridge: automation("Hall swells", COLOR.auto, param(reverb, "volume"), [[0, LEVEL.reverb], [BRIDGE * BAR / 2, LEVEL.reverb * 1.5], [BRIDGE * BAR, LEVEL.reverb]]),
  };
  const rows = [["Kit", "drums"], ["Fills", "drums"], ["Vinyl", "dust"], ["Bass", "bass"], ["Pad", "pad"], ["Keys", "keys"], ["Pluck", "pluck"], ["Flute", "lead"], ["Bell", "bell"],
    ["Pad volume", "auto"], ["Hall volume", "auto"]].map(([name, color]) => ({name, color: COLOR[color]}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {Vinyl: [place(crackle, INTRO)], Pad: SI.ghost, Keys: SI.keysArp, Bell: introBell, "Pad volume": auto.padIn}},
    {name: "A", bars: A, play: {Vinyl: [place(crackle, A)], Kit: beatA, Pad: SA.ghost, Keys: SA.keys, Bass: SA.bass, Flute: fluteA, Bell: boxA, Fills: [rest(A - 1), fill]}},
    {name: "A2", bars: A2, play: {Vinyl: [place(crackle, A2)], Kit: beatB, Pad: SA.ghost, Keys: SA.keys, Pluck: SA.pluck, Bass: SA.bass, Flute: fluteA, Bell: boxA, Fills: [rest(A2 - 1), fill]}},
    {name: "B", bars: B, play: {Vinyl: [place(crackle, B)], Kit: beatB, Pad: SB.ghost, Keys: SB.keys, Pluck: SB.pluck, Bass: SB.bass, Flute: fluteB, Bell: bellB, Fills: [rest(B - 1), fill]}},
    {name: "Bridge", bars: BRIDGE, play: {Vinyl: [place(crackle, BRIDGE)], Kit: [rest(4), place(beatSoft, 4)], Pad: SBR.ghost, Keys: bridgeKeys, Bell: bridgeBox, Bass: [rest(4), place(SBR.bassLong, 4)], "Hall volume": auto.hallBridge, Fills: [rest(BRIDGE - 1), fill]}},
    {name: "Final A", bars: FINAL_A, play: {Vinyl: [place(crackle, FINAL_A)], Kit: beatB, Pad: SA.ghost, Keys: SA.keys, Pluck: SA.pluck, Bass: SA.bass, Flute: fluteA, Bell: boxA, Fills: [rest(FINAL_A - 1), fill]}},
    {name: "Final B", bars: FINAL_B, play: {Vinyl: [place(crackle, FINAL_B)], Kit: beatB, Pad: SB.ghost, Keys: SB.keys, Pluck: SB.pluck, Bass: SB.bass, Flute: fluteB, Bell: bellB, Fills: [rest(FINAL_B - 1), fill]}},
    {name: "Outro", bars: OUTRO, play: {Vinyl: [place(crackle, OUTRO)], Kit: [place(beatSoft, 2), rest(2)], Pad: SI.ghost, Keys: SI.keysArp, Bell: introBell, Bass: [place(SI.bassLong, 2), rest(2)], "Pad volume": auto.padOut}},
  ];
  return buildProject({name: NAME, bpm: BPM, swing: SWING, channels, mixer, arrangement: arrange(sections, rows)});
}
