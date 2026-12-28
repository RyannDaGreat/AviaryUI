/**
 * "Held Breath": the Front when enemies are near but not yet shooting. D minor at 92 BPM, the same key as the calm road music so the
 * crossfade between them sounds like one score getting tighter. A staccato string pulse in eighths ticks under everything, a double
 * heartbeat of toms and a ghost snare drive it, the horn plays the road tune in short, clipped phrases, and a high dissonant bell
 * hangs a semitone over the chord. Every four bars the pulse climbs a step; the middle drops to the pulse alone and builds again.
 * The first and last four bars are the same thin pulse and heartbeat, so the loop closes.
 *
 * Harmony (one bar each): Dm - Dm/Bb - Gm - A  (i - VI - iv - V), then Bb - Bb - A - A in the build.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, chord, roots, pitch, melody, joinBars, slotNotes, hits, arpeggio,
  humanize, crescendo, pattern, rest, automation, param, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "held-breath", title: "Held Breath", theme: "frontAlert", pool: "day", bpm: 92, swing: 0};

const COLOR = {pulse: PALETTE[2], strings: PALETTE[5], horn: PALETTE[8], bell: PALETTE[7], bass: PALETTE[4], drums: PALETTE[0], auto: PALETTE[9]};
const LEVEL = {pulse: 0.85, strings: 0.55, horn: 0.95, bell: 0.55, bass: 0.28, drums: 0.6, reverb: 0.55, echo: 0.3, master: 1};
const PULSE_DARK = 900, PULSE_OPEN = 5200;

const PROG_A = [["D", "min"], ["Bb", "maj"], ["G", "min"], ["A", "maj"]];
const PROG_B = [["Bb", "maj"], ["Bb", "maj"], ["A", "maj"], ["A", "maj"]];
const HORN_A = joinBars(["D5:2 -:1 D5:2 -:1 F5:4 A5:6", "Bb5:2 -:1 A5:2 -:1 F5:4 D5:6", "G5:2 -:1 G5:2 -:1 Bb5:4 D6:6", "C#6:4 A5:4 E5:4 C#5:4",
  "D5:2 -:1 F5:2 -:1 A5:4 D6:6", "D6:2 -:1 C6:2 -:1 Bb5:4 F5:6", "G5:4 Bb5:4 A5:4 G5:4", "E5:8 -:8"]);
const HORN_B = joinBars(["-:16", "F5:2 -:1 F5:2 -:1 A5:4 D6:6", "E5:2 -:1 E5:2 -:1 G5:4 C#6:6", "A5:8 E5:8"]);
const BELL_HANG = joinBars(["-:8 Eb6:8", "-:16", "-:8 C#6:8", "E6:4 -:12"]);

export function build() {
  const space = spaces({decay: 4, time: "1/8d", feedback: 0.35, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const pulseFilter = createEffect("filter", {filterType: "lowpass", cutoff: PULSE_DARK, resonance: 1.4, mix: 1});
  const pulseBus = voiceBus("Pulse", COLOR.pulse, space, {volume: LEVEL.pulse, pan: -0.15, lowCut: 140, effects: [pulseFilter], reverb: 0.18});
  const stringsBus = voiceBus("Strings", COLOR.strings, space, {volume: LEVEL.strings, pan: 0.1, lowCut: 120, reverb: 0.35, effects: [createEffect("chorus", {rate: 0.3, depth: 5, mix: 0.3})]});
  const hornBus = voiceBus("Horn", COLOR.horn, space, {volume: LEVEL.horn, lowCut: 220, reverb: 0.35, echo: 0.1,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.2})]});
  const bellBus = voiceBus("Bell", COLOR.bell, space, {volume: LEVEL.bell, pan: 0.3, lowCut: 600, highCut: 9000, reverb: 0.55, echo: 0.45});
  const bassBus = voiceBus("Bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 32, highCut: 600,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.02, release: 0.2})]});
  const drumBus = voiceBus("Drums", COLOR.drums, space, {volume: LEVEL.drums, lowCut: 40, highCut: 9500, reverb: 0.22,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.015, release: 0.18})]});
  const mixer = [master(LEVEL.master), pulseBus, stringsBus, hornBus, bellBus, bassBus, drumBus, space.reverb, space.echo];

  const pulse = voice("String pulse", "strings", pulseBus, {cutoff: 2400, aA: 0.005, aD: 0.12, aS: 0.2, aR: 0.08, lfoPitch: 0, gain: 0.4});
  const strings = voice("Strings", "strings", stringsBus, {cutoff: 1900, aA: 0.7, aR: 1, gain: 0.26});
  const horn = voice("Horn", "brass", hornBus, {cutoff: 650, filterEnv: 2.4, aA: 0.06, aS: 0.7, aR: 0.2, lfoRate: 4.8, lfoPitch: 5, mono: true, glide: 0.02, gain: 0.34});
  const bell = voice("Bell", "bell", bellBus, {gain: 0.3});
  const bass = voice("Bass", "sub", bassBus, {aD: 0.2, aS: 0.7, gain: 0.55});
  const tomLow = drum("Heart low", "tom-low", drumBus, {gain: 0.9, tune: -3});
  const tomMid = drum("Heart high", "tom-mid", drumBus, {gain: 0.55});
  const snare = drum("Ghost snare", "snare-tight", drumBus, {gain: 0.5});
  const rim = drum("Rim", "rim", drumBus, {gain: 0.4});
  const channels = [pulse, strings, horn, bell, bass, tomLow, tomMid, snare, rim];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: 2});
  const sets = (prog, center) => prog.map(([name, quality]) => chord(pitch(`${name}3`), quality).map(tone => tone + 12 * Math.round((pitch(center) - tone) / 12)));
  const eighths = (prog, vel) => pattern(`Pulse ${vel}`, prog.length, COLOR.pulse, [[pulse, loose(slotNotes(prog.map(([name]) => [pitch(`${name}4`)]), BAR,
    Array.from({length: 8}, (_, k) => ({tick: k * 2 * STEP, dur: 2 * STEP - 6, vel: k % 2 ? vel * 0.7 : vel}))))]]);
  const A = {pulse: eighths(PROG_A, 0.7), pulseQuiet: eighths(PROG_A, 0.4), strings: pattern("Strings A", 4, COLOR.strings, [[strings, loose(slotNotes(sets(PROG_A, "F4"), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel: 0.6}]))]]),
    bass: pattern("Bass A", 4, COLOR.bass, [[bass, loose(slotNotes(roots(PROG_A, pitch("D3")), BAR, [{tick: 0, dur: 14 * STEP, vel: 0.8}]))]])};
  const B = {pulse: eighths(PROG_B, 0.8), strings: pattern("Strings B", 4, COLOR.strings, [[strings, loose(slotNotes(sets(PROG_B, "F4"), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel: 0.7}]))]]),
    bass: pattern("Bass B", 4, COLOR.bass, [[bass, loose(slotNotes(roots(PROG_B, pitch("D3")), BAR, [{tick: 0, dur: 14 * STEP, vel: 0.85}]))]]),
    rise: pattern("Rise", 4, COLOR.pulse, [[pulse, loose(crescendo(arpeggio(sets(PROG_B, "A4"), BAR, {order: "up", stepTicks: STEP, gate: 0.6, vel: 0.55, octaves: 2}), 0.5, 1.1))]])};
  const tune = (name, text, vel) => pattern(name, text.split(/\s+/).reduce((n, t) => n + Number(t.split(":")[1]), 0) / 16, COLOR.horn, [[horn, loose(melody(text, {gate: 0.7, vel}))]]);
  const hornA = tune("Horn A", HORN_A, 0.72), hornB = tune("Horn B", HORN_B, 0.8);
  const bellPat = pattern("Bell hang", 4, COLOR.bell, [[bell, loose(melody(BELL_HANG, {gate: 1.4, vel: 0.5}))]]);
  const kit = (name, bars, list) => pattern(name, bars, COLOR.drums, list.map(([channel, steps]) => [channel, loose(hits(steps))]));
  const heart = kit("Heartbeat", 1, [[tomLow, "x.x....."], [tomMid, "....g..."]]);
  const drive = kit("Drive", 1, [[tomLow, "x.x...x.x.x....."], [tomMid, "....x.......g..."], [snare, "........g......g"], [rim, "..x...x...x...x."]]);

  const pulseCutoff = param(pulseBus, "cutoff", pulseFilter);
  const open = automation("Pulse filter opens", COLOR.auto, pulseCutoff, [[0, PULSE_DARK], [8 * BAR, PULSE_OPEN]]);
  const close = automation("Pulse filter closes", COLOR.auto, pulseCutoff, [[0, PULSE_OPEN], [8 * BAR, PULSE_DARK]]);
  const sections = [
    {name: "Intro", bars: 4, play: {Pulse: A.pulseQuiet, Drums: heart}},
    {name: "Tighten", bars: 8, play: {Pulse: [A.pulse, A.pulse], "Pulse filter": open, Strings: [A.strings, A.strings], Bass: [A.bass, A.bass], Drums: heart}},
    {name: "Horn", bars: 8, play: {Pulse: [A.pulse, A.pulse], Strings: [A.strings, A.strings], Bass: [A.bass, A.bass], Horn: hornA, Drums: drive, Bell: [rest(4), bellPat]}},
    {name: "Build", bars: 4, play: {Pulse: B.rise, Strings: B.strings, Bass: B.bass, Drums: drive, Horn: hornB}},
    {name: "Hold", bars: 12, play: {Pulse: [B.pulse, B.pulse, B.pulse], Strings: [B.strings, B.strings, B.strings], Bass: [B.bass, B.bass, B.bass], Bell: [bellPat, bellPat, bellPat], Drums: heart}},
    {name: "Horn again", bars: 8, play: {Pulse: [A.pulse, A.pulse], "Pulse filter": close, Strings: [A.strings, A.strings], Bass: [A.bass, A.bass], Horn: hornA, Drums: drive}},
    {name: "Outro", bars: 4, play: {Pulse: A.pulseQuiet, Drums: heart}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
