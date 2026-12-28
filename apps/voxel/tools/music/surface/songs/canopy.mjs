/**
 * "Under the Canopy": forest, day. D dorian at 72 BPM with a light swing. A slow pad and a woody pluck arpeggio open the song; a flute
 * plays the tune over soft wood percussion and a round bass, a second flute answers in the rests. The B part climbs to a new tune with strings and
 * a bell, drops to pad, pluck and flute for four bars, then the A tune returns with the bell an octave up. The last eight bars are the intro
 * again, so the loop wraps without a seam: the pad filter closes to where the intro opens from, and the last chord (G) leads to the first (Dm9).
 *
 * Harmony (one chord per bar):
 *   intro / outro  Dm9 - Dm9 - Gadd9 - Gadd9 - Dm9 - Dm9 - Cmaj7 - Gadd9
 *   A              Dm9 - G - Cmaj7 - Am7 - Dm9 - G - Em7 - Am7 - Fmaj7 - G - Am7 - Cmaj7
 *   B              Em7 - Cmaj7 - Dm9 - Am7 - Em7 - Cmaj7 - G - Dm9 - (stripped) Fmaj7 - Cmaj7 - Am7 - G
 * The tune opens on a rising fourth (A to D) and steps up; the B tune turns it around and quotes it again in bar 11.
 * Original tune, original arrangement (Penguin Beats, WebSurge Factory presets).
 */
import {
  SongBuilder, STEP, pitch, hits, melody, slotNotes, arpeggio, humanize, transpose, joinBars,
  voicings, roots, holds, param, automation, window_, rest, place,
} from "../lib.mjs";

export const META = {id: "canopy", title: "Under the Canopy", theme: "forest", pool: "day"};
export const BPM = 72;
const SWING = 0.15;
/** Section lengths in bars; the intro and the outro are the same texture. */
const INTRO = 8, A_PART = 12, B_PART = 12, A_RETURN = 12, OUTRO = 8, B_FULL = 8;
const DRIFT = 3;

const PROG_INTRO = [["D", "min9"], ["D", "min9"], ["G", "add9"], ["G", "add9"], ["D", "min9"], ["D", "min9"], ["C", "maj7"], ["G", "add9"]];
const PROG_A = [["D", "min9"], ["G", "maj"], ["C", "maj7"], ["A", "min7"], ["D", "min9"], ["G", "maj"], ["E", "min7"], ["A", "min7"],
  ["F", "maj7"], ["G", "maj"], ["A", "min7"], ["C", "maj7"]];
const PROG_B = [["E", "min7"], ["C", "maj7"], ["D", "min9"], ["A", "min7"], ["E", "min7"], ["C", "maj7"], ["G", "maj"], ["D", "min9"],
  ["F", "maj7"], ["C", "maj7"], ["A", "min7"], ["G", "maj"]];

/** The A tune, one text per bar in sixteenths (over PROG_A). */
const TUNE_A = joinBars(["-:2 A5:2 D6:4 E6:2 F6:2 E6:4", "D6:6 B5:2 G5:8", "C6:4 E6:4 D6:4 B5:4", "A5:12 -:4",
  "-:2 A5:2 D6:4 F6:2 G6:2 A6:4", "G6:6 F6:2 E6:4 D6:4", "E6:4 G6:4 B5:4 D6:4", "C6:6 B5:2 A5:8",
  "-:2 C6:2 F6:4 E6:2 D6:2 C6:4", "B5:6 D6:2 G6:8", "A6:4 G6:4 E6:4 C6:4", "D6:6 C6:2 B5:4 -:4"]);
/** The B tune (over PROG_B); its last four bars are the stripped part. */
const TUNE_B = joinBars(["B5:4 E6:4 G6:6 F6:2", "E6:6 D6:2 C6:4 G5:4", "A5:4 D6:4 F6:4 E6:4", "C6:6 A5:2 B5:4 -:4",
  "B5:4 E6:4 G6:4 B6:4", "A6:6 G6:2 E6:8", "D6:4 G6:4 B6:4 A6:4", "F6:6 E6:2 D6:8",
  "-:2 A5:2 C6:4 F6:8", "E6:6 D6:2 C6:8", "-:2 A5:2 D6:4 E6:4 F6:4", "E6:6 D6:2 B5:8"]);
/** The second flute: short answers where the tune rests (bars 4 and 12 of A; bars 4 and 9 of B). */
const ANSWER_A = joinBars(["-:16", "-:16", "-:16", "-:12 C6:2 D6:2", "-:16", "-:16", "-:16", "-:16", "-:16", "-:16", "-:16", "-:12 E6:2 D6:2"]);
const ANSWER_B = joinBars(["-:16", "-:16", "-:16", "-:12 B5:2 C6:2", "-:16", "-:16", "-:16", "-:16", "-:16", "A5:2 -:14", "-:16", "-:16"]);

/** Mixer volumes: the gain staging of the song in one place. */
const LEVEL = {kick: 0.4, bass: 0.5, pad: 0.4, warm: 0.45, strings: 0.7, pluck: 0.55, bell: 0.6, flute: 0.75, answer: 0.5, perc: 0.55, reverb: 0.6, delay: 0.4};
const PAD_CLOSED = 1800, PAD_OPEN = 20000;
/** Surge presets (Factory). */
const PRESET = {pad: "Pads/Ghost Pad", warm: "Pads/MKS-70 Warm Pad", strings: "Polysynths/Juno-60 Strings", pluck: "Plucks/Woody", bell: "Plucks/Fantasy Bell",
  flute: "Winds/Dreamy Flute", answer: "Winds/Flute 1", bass: "Basses/Smoothie"};

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, swing: SWING, reverb: {decay: 3.8, volume: LEVEL.reverb}, delay: {time: "1/4d", feedback: 0.38, volume: LEVEL.delay}});
  const kickBus = s.bus("Heartbeat", {volume: LEVEL.kick, lowCut: 35});
  const percBus = s.bus("Wood", {volume: LEVEL.perc, highCut: 9000, reverb: 0.2, comp: {threshold: -22, ratio: 2.5}});
  const bassBus = s.bus("Bass", {volume: LEVEL.bass, lowCut: 30, highCut: 1500, comp: {threshold: -22}});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 100, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.2, depth: 6, mix: 0.3}, pump: kickBus, reverb: 0.35});
  const warmBus = s.bus("Warm pad", {volume: LEVEL.warm, pan: -0.2, lowCut: 120, pump: kickBus, reverb: 0.3});
  const stringsBus = s.bus("Strings", {volume: LEVEL.strings, pan: 0.2, lowCut: 200, reverb: 0.4});
  const pluckBus = s.bus("Plucks", {volume: LEVEL.pluck, pan: 0.2, lowCut: 300, pump: kickBus, delay: 0.3, reverb: 0.3});
  const bellBus = s.bus("Bell", {volume: LEVEL.bell, pan: 0.15, lowCut: 400, delay: 0.4, reverb: 0.45});
  const fluteBus = s.bus("Flute", {volume: LEVEL.flute, lowCut: 250, comp: {threshold: -24}, delay: 0.25, reverb: 0.4});
  const answerBus = s.bus("Second flute", {volume: LEVEL.answer, pan: -0.3, lowCut: 250, delay: 0.3, reverb: 0.45});

  const pad = s.surge("Pad", PRESET.pad, padBus);
  const warm = s.surge("Warm", PRESET.warm, warmBus);
  const strings = s.surge("Strings", PRESET.strings, stringsBus);
  const pluck = s.surge("Pluck", PRESET.pluck, pluckBus);
  const bell = s.surge("Bell", PRESET.bell, bellBus);
  const flute = s.surge("Tune", PRESET.flute, fluteBus, {gain: 1});
  const answer = s.surge("Answer", PRESET.answer, answerBus, {gain: 1});
  const bass = s.surge("Bass", PRESET.bass, bassBus);
  const kick = s.drum("Soft kick", "kick-lofi", kickBus, {gain: 0.5});
  const wood = s.drum("Wood block", "perc-wood", percBus, {gain: 0.7});
  const conga = s.drum("Conga", "conga", percBus, {gain: 0.4});
  const shaker = s.drum("Shaker", "shaker", percBus, {cutoff: 7000});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  /** Pure function (apart from ids). A pattern of `bars` bars playing `notes` only from bar `from` to bar `to` (the rest of the pattern is silent). */
  const play = (name, bars, instrument, notes, from = 0, to = bars) => s.pattern(name, bars, [[instrument, window_(notes, from * s.bar, to * s.bar)]]);
  const chords = prog => {
    const bar = s.bar, at = center => voicings(prog, center);
    const arp = vel => arpeggio(at(pitch("A5")), bar, {stepTicks: 2 * STEP, order: [0, 2, 1, 3, 2, 4, 3, 1], octaves: 2, vel, gate: 0.9});
    return {
      pad: loose(holds(at(pitch("E5")), bar, 0.7)), warm: loose(holds(at(pitch("C5")), bar, 0.65)), strings: holds(at(pitch("G5")), bar, 0.65),
      pluckSoft: loose(arp(0.45)), pluck: loose(arp(0.65)),
      bass: loose(slotNotes(roots(prog, pitch("C3")), bar, [{tick: 0, dur: 6 * STEP, vel: 0.75}, {tick: 8 * STEP, dur: 6 * STEP, vel: 0.55}])),
    };
  };
  const I = chords(PROG_INTRO), A = chords(PROG_A), B = chords(PROG_B);
  const tune = (text, vel, offset = 0) => loose(transpose(melody(text, {gate: 0.97, vel}), offset));
  const tuneA = tune(TUNE_A, 0.72), tuneB = tune(TUNE_B, 0.78);
  const answerA = tune(ANSWER_A, 0.6), answerB = tune(ANSWER_B, 0.6);
  const bellA = tune(TUNE_A, 0.45, 12), bellB = tune(TUNE_B, 0.5, 12);

  // Wood percussion (two bars): a woody pulse, a quiet conga answer and a brushed shaker; the soft kick is the key of the pad "breath".
  const beat = (name, woodText, congaText) => s.pattern(name, 2, [
    [kick, humanize(hits("x.......o....... x.......o..x...."), {seed: 90, vel: 0.05})],
    [wood, humanize(hits(woodText), {seed: 91, vel: 0.1})],
    [conga, humanize(hits(congaText), {seed: 92, vel: 0.1})],
    [shaker, humanize(hits("o.g.o.g.o.g.o.g. o.g.o.g.o.g.o.g."), {seed: 93, vel: 0.1})]]);
  const beatA = beat("Beat A", "..o...x...o...g. ..o...x...o.x...", "................ ..........g.....");
  const beatB = beat("Beat B", "..o...x...o.o.g. ..o...x...o.x.g.", "....o.......o... ......o.....o.g.");

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const fullB = B_FULL, bellFrom = 8;
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: play("Pad", INTRO, pad, I.pad), "Pad filter": auto.open, Pluck: play("Pluck soft", INTRO, pluck, I.pluckSoft), Warm: play("Warm", INTRO, warm, I.warm, 4)}},
    {name: "A", bars: A_PART, play: {Pad: play("Pad", A_PART, pad, A.pad), Warm: play("Warm", A_PART, warm, A.warm), Bass: play("Bass", A_PART, bass, A.bass, 4),
      Pluck: play("Pluck soft", A_PART, pluck, A.pluckSoft, 4), Beat: [rest(4), place(beatA, 8)], Tune: play("Tune A", A_PART, flute, tuneA), Answer: play("Answer A", A_PART, answer, answerA),
      Bell: play("Bell A", A_PART, bell, bellA, bellFrom)}},
    {name: "B", bars: B_PART, play: {Pad: play("Pad", B_PART, pad, B.pad), Warm: play("Warm", B_PART, warm, B.warm), Strings: play("Strings", B_PART, strings, B.strings, 0, fullB),
      Bass: play("Bass", B_PART, bass, B.bass, 0, fullB), Pluck: play("Pluck", B_PART, pluck, [...window_(B.pluck, 0, fullB * s.bar), ...window_(B.pluckSoft, fullB * s.bar, B_PART * s.bar)]),
      Beat: [place(beatB, fullB), rest(B_PART - fullB)], Tune: play("Tune B", B_PART, flute, tuneB), Answer: play("Answer B", B_PART, answer, answerB), Bell: play("Bell B", B_PART, bell, bellB, 0, fullB)}},
    {name: "A return", bars: A_RETURN, play: {Pad: play("Pad", A_RETURN, pad, A.pad), Warm: play("Warm", A_RETURN, warm, A.warm), Strings: play("Strings", A_RETURN, strings, A.strings),
      Bass: play("Bass", A_RETURN, bass, A.bass), Pluck: play("Pluck", A_RETURN, pluck, A.pluck), Beat: beatB, Tune: play("Tune A", A_RETURN, flute, tuneA),
      Answer: play("Answer A", A_RETURN, answer, answerA), Bell: play("Bell A", A_RETURN, bell, bellA)}},
    {name: "Outro", bars: OUTRO, play: {Pad: play("Pad", OUTRO, pad, I.pad), "Pad filter": auto.close, Pluck: play("Pluck soft", OUTRO, pluck, I.pluckSoft), Warm: play("Warm", OUTRO, warm, I.warm, 0, 4)}},
  ];
  return s.finish(sections);
}
