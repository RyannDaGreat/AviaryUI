/**
 * "Greywater Road": the Front at rest. D minor at 76 BPM, a slow march. Low strings hold the chords, one solo horn plays a plain tune
 * over a rim-and-tom march, a high bell answers it, and a muted pluck walks the roots. The middle drops to strings alone, the end
 * lands on the opening bars so the loop closes.
 *
 * Harmony: A Dm - Bb - Gm - A (i - VI - iv - V); B Bb - F - Gm - A. One bar each.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, chord, roots, pitch, melody, joinBars, slotNotes, hits,
  humanize, scaleVel, pattern, rest, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "greywater-road", title: "Greywater Road", theme: "front", pool: "day", bpm: 76, swing: 0};

const COLOR = {strings: PALETTE[5], horn: PALETTE[8], bell: PALETTE[7], bass: PALETTE[4], drums: PALETTE[0], pad: PALETTE[3]};
const LEVEL = {strings: 0.5, horn: 0.8, bell: 0.55, bass: 0.55, drums: 0.7, pad: 0.35, reverb: 0.65, echo: 0.3, master: 1};

const PROG_A = [["D", "min"], ["Bb", "maj"], ["G", "min"], ["A", "maj"]];
const PROG_B = [["Bb", "maj"], ["F", "maj"], ["G", "min"], ["A", "maj"]];
const HORN_A = joinBars(["A4:6 D5:4 F5:6", "F5:8 D5:4 Bb4:4", "G5:6 F5:2 D5:4 Bb4:4", "C#5:4 E5:4 A5:8",
  "D5:4 F5:4 A5:8", "Bb5:6 A5:2 F5:8", "G5:4 Bb5:4 A5:4 G5:4", "E5:8 D5:4 C#5:4"]);
const HORN_B = joinBars(["D5:6 F5:2 Bb5:8", "A5:6 G5:2 F5:4 C5:4", "D5:4 G5:4 Bb5:4 A5:4", "A5:8 G5:4 E5:4",
  "Bb5:8 A5:4 F5:4", "A5:6 C6:2 A5:4 F5:4", "G5:4 Bb5:4 D6:8", "C#6:4 E6:4 A5:8"]);
const BELL_ANSWER = joinBars(["-:16", "-:16", "-:12 D6:4", "E6:8 -:8"]);

export function build() {
  const space = spaces({decay: 5, time: "1/4d", feedback: 0.4, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const stringsBus = voiceBus("Low strings", COLOR.strings, space, {volume: LEVEL.strings, pan: -0.1, lowCut: 90, reverb: 0.4,
    effects: [createEffect("chorus", {rate: 0.25, depth: 6, mix: 0.3})]});
  const hornBus = voiceBus("Horn", COLOR.horn, space, {volume: LEVEL.horn, lowCut: 200, reverb: 0.5, echo: 0.12,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.03, release: 0.25})]});
  const bellBus = voiceBus("Bell", COLOR.bell, space, {volume: LEVEL.bell, pan: 0.25, lowCut: 500, highCut: 9000, reverb: 0.6, echo: 0.4});
  const bassBus = voiceBus("Pluck bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 35, highCut: 700, reverb: 0.1,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.02, release: 0.2})]});
  const padBus = voiceBus("Cold pad", COLOR.pad, space, {volume: LEVEL.pad, pan: 0.15, lowCut: 160, reverb: 0.5});
  const drumBus = voiceBus("Drums", COLOR.drums, space, {volume: LEVEL.drums, lowCut: 40, highCut: 9000, reverb: 0.28,
    effects: [createEffect("compressor", {threshold: -22, ratio: 2.5, attack: 0.02, release: 0.2})]});
  const mixer = [master(LEVEL.master), stringsBus, hornBus, bellBus, bassBus, padBus, drumBus, space.reverb, space.echo];

  const strings = voice("Low strings", "strings", stringsBus, {cutoff: 1700, aA: 0.9, aR: 1.2, gain: 0.3});
  const horn = voice("Horn", "brass", hornBus, {cutoff: 560, filterEnv: 2.2, aA: 0.18, aS: 0.8, aR: 0.35, lfoRate: 4.6, lfoPitch: 6, mono: true, glide: 0.03, gain: 0.34});
  const bell = voice("Bell", "bell", bellBus, {gain: 0.32});
  const pluck = voice("Muted pluck", "pluck", bassBus, {cutoff: 480, filterEnv: 2, gain: 0.55});
  const pad = voice("Cold pad", "padGlass", padBus, {gain: 0.22});
  const rim = drum("Rim", "rim", drumBus, {gain: 0.55});
  const tomLow = drum("March tom", "tom-low", drumBus, {gain: 0.8, tune: -4});
  const tomMid = drum("Snare tom", "tom-mid", drumBus, {gain: 0.5});
  const channels = [strings, horn, bell, pluck, pad, rim, tomLow, tomMid];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const chordSets = (prog, center) => prog.map(([name, quality]) => chord(pitch(`${name}3`), quality).map(tone => tone + 12 * Math.round((pitch(center) - tone) / 12)));
  const held = (name, prog, color, channel, center, vel) => pattern(name, prog.length, color,
    [[channel, loose(slotNotes(chordSets(prog, center), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel}]))]]);
  const parts = (label, prog) => ({
    strings: held(`Strings ${label}`, prog, COLOR.strings, strings, "F4", 0.65),
    pad: held(`Pad ${label}`, prog, COLOR.pad, pad, "A5", 0.5),
    bass: pattern(`Bass ${label}`, prog.length, COLOR.bass, [[pluck, loose(slotNotes(roots(prog, pitch("D3")), BAR,
      [{tick: 0, dur: 6 * STEP, vel: 0.8}, {tick: 8 * STEP, dur: 4 * STEP, vel: 0.55}, {tick: 12 * STEP, dur: 3 * STEP, vel: 0.45}]))]]),
  });
  const A = parts("A", PROG_A), B = parts("B", PROG_B);
  const tune = (name, text, vel) => pattern(name, 8, COLOR.horn, [[horn, loose(melody(text, {gate: 0.96, vel}))]]);
  const hornA = tune("Horn A", HORN_A, 0.72), hornB = tune("Horn B", HORN_B, 0.78);
  const bells = pattern("Bell answer", 4, COLOR.bell, [[bell, loose(melody(BELL_ANSWER, {gate: 1.2, vel: 0.55}))]]);

  const kit = (name, bars, partsList) => pattern(name, bars, COLOR.drums, partsList.map(([channel, steps]) => [channel, loose(hits(steps))]));
  const march = kit("March", 1, [[tomLow, "x.......x...g..."], [rim, "....x.g.....x.g."], [tomMid, "........g......."]]);
  const marchSoft = kit("March (soft)", 1, [[tomLow, "x......."], [rim, "....g..."]]);
  const heart = kit("Heart", 1, [[tomLow, "x.....g........."]]);

  const sections = [
    {name: "Intro", bars: 4, play: {Strings: A.strings, "Cold pad": A.pad, Drums: heart}},
    {name: "A", bars: 8, play: {Strings: [A.strings, A.strings], "Cold pad": [A.pad, A.pad], Bass: [A.bass, A.bass], Horn: hornA, Drums: march}},
    {name: "B", bars: 8, play: {Strings: [B.strings, B.strings], "Cold pad": [B.pad, B.pad], Bass: [B.bass, B.bass], Horn: hornB, Bell: [rest(4), bells], Drums: march}},
    {name: "A again", bars: 8, play: {Strings: [A.strings, A.strings], "Cold pad": [A.pad, A.pad], Bass: [A.bass, A.bass], Horn: hornA, Bell: [bells, bells], Drums: marchSoft}},
    {name: "Quiet", bars: 8, play: {Strings: [B.strings, B.strings], "Cold pad": [B.pad, B.pad], Bell: [bells, bells], Drums: heart}},
    {name: "Last", bars: 8, play: {Strings: [A.strings, A.strings], "Cold pad": [A.pad, A.pad], Bass: [A.bass, A.bass], Horn: hornB, Drums: march}},
    {name: "Outro", bars: 4, play: {Strings: A.strings, "Cold pad": A.pad, Drums: heart}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
