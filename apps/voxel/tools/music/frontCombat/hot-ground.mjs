/**
 * "Hot Ground": the Front when the shooting starts. D minor at 138 BPM, the key of the calm and alert pieces. Taiko-style toms drive
 * eighths under a kick and a fat snare backbeat, a staccato string ostinato runs in sixteenths, brass stabs hit the offbeats and the
 * horn plays a short, hard tune. A snare roll and a riser lead into the drop where a saw lead doubles the horn an octave up; the
 * bridge goes half-time on toms and a choir pad, then the last drop comes back with everything. The first and last four bars are the
 * same ostinato and toms, so the loop closes.
 *
 * Harmony (one bar each): Dm - Bb - Gm - A; bridge Bb - C - Dm - A.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, chord, roots, pitch, melody, joinBars, slotNotes, hits,
  humanize, snareRoll, pattern, rest, BAR, BEAT, STEP, PAD_OVERLAP} from "../underground_lib.js";

export const META = {id: "hot-ground", title: "Hot Ground", theme: "frontCombat", pool: "day", bpm: 138, swing: 0};

const COLOR = {ostinato: PALETTE[2], stabs: PALETTE[8], horn: PALETTE[3], lead: PALETTE[1], pad: PALETTE[5], bass: PALETTE[4], drums: PALETTE[0], fx: PALETTE[9]};
const LEVEL = {ostinato: 0.8, stabs: 0.7, horn: 0.9, lead: 0.55, pad: 0.45, bass: 0.4, drums: 0.7, fx: 0.7, reverb: 0.45, echo: 0.25, master: 1};
const RISER_SECONDS = 4, TICKS_PER_SECOND = BEAT * META.bpm / 60;

const PROG_A = [["D", "min"], ["Bb", "maj"], ["G", "min"], ["A", "maj"]];
const PROG_BRIDGE = [["Bb", "maj"], ["C", "maj"], ["D", "min"], ["A", "maj"]];
const HORN = joinBars(["D5:3 D5:1 F5:4 A5:4 D6:4", "D6:3 D6:1 C6:4 Bb5:4 F5:4", "G5:3 G5:1 Bb5:4 D6:4 G6:4", "E6:4 C#6:4 A5:4 E5:4",
  "F5:2 A5:2 D6:4 F6:4 E6:2 D6:2", "D6:4 C6:4 Bb5:4 D6:4", "G6:4 F6:4 D6:4 Bb5:4", "A5:2 C#6:2 E6:4 A6:8"]);

export function build() {
  const space = spaces({decay: 3, time: "1/8d", feedback: 0.3, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const kickBus = voiceBus("Kick", COLOR.drums, space, {volume: 0.85, lowCut: 30});
  const pump = () => createEffect("compressor", {threshold: -30, ratio: 5, attack: 0.004, release: 0.12, knee: 4, sidechain: kickBus.id});
  const ostinatoBus = voiceBus("Ostinato", COLOR.ostinato, space, {volume: LEVEL.ostinato, pan: -0.15, lowCut: 160, reverb: 0.12, effects: [pump()]});
  const stabBus = voiceBus("Brass stabs", COLOR.stabs, space, {volume: LEVEL.stabs, pan: 0.2, lowCut: 220, reverb: 0.25, effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.12})]});
  const hornBus = voiceBus("Horn", COLOR.horn, space, {volume: LEVEL.horn, lowCut: 220, reverb: 0.3, echo: 0.1, effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.015, release: 0.15})]});
  const leadBus = voiceBus("Lead", COLOR.lead, space, {volume: LEVEL.lead, pan: 0.1, lowCut: 300, reverb: 0.3, echo: 0.2, effects: [createEffect("distortion", {mode: "soft", drive: 0.2, mix: 0.3})]});
  const padBus = voiceBus("Choir pad", COLOR.pad, space, {volume: LEVEL.pad, lowCut: 200, reverb: 0.5, effects: [pump()]});
  const bassBus = voiceBus("Bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 32, highCut: 900, effects: [pump()]});
  const drumBus = voiceBus("Drums", COLOR.drums, space, {volume: LEVEL.drums, lowCut: 40, highCut: 12000, reverb: 0.15,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3.5, attack: 0.01, release: 0.15})]});
  const fxBus = voiceBus("FX", COLOR.fx, space, {volume: LEVEL.fx, lowCut: 60, reverb: 0.3});
  const mixer = [master(LEVEL.master), kickBus, ostinatoBus, stabBus, hornBus, leadBus, padBus, bassBus, drumBus, fxBus, space.reverb, space.echo];

  const ostinato = voice("String ostinato", "strings", ostinatoBus, {cutoff: 2600, aA: 0.003, aD: 0.1, aS: 0.15, aR: 0.05, lfoPitch: 0, gain: 0.42});
  const stabs = voice("Brass stab", "brass", stabBus, {cutoff: 1100, filterEnv: 2.6, aA: 0.02, aD: 0.18, aS: 0.4, aR: 0.12, gain: 0.34});
  const horn = voice("Horn", "brass", hornBus, {cutoff: 800, filterEnv: 2.4, aA: 0.03, aS: 0.7, aR: 0.12, lfoRate: 5, lfoPitch: 4, mono: true, gain: 0.34});
  const lead = voice("Saw lead", "strings", leadBus, {cutoff: 3600, octave: 1, filterEnv: 1.5, unison: 5, spread: 20, aA: 0.01, aS: 0.85, aR: 0.15, mono: true, gain: 0.22});
  const pad = voice("Choir pad", "choir", padBus, {gain: 0.28});
  const bass = voice("Bass", "sub", bassBus, {aD: 0.18, aS: 0.65, gain: 0.55});
  const kick = drum("Kick", "kick-punch", kickBus, {gain: 0.9});
  const snare = drum("Snare", "snare-fat", drumBus, {gain: 0.7});
  const clap = drum("Clap", "clap", drumBus, {gain: 0.4});
  const taiko = drum("Taiko", "tom-low", drumBus, {gain: 0.85, tune: -5});
  const taikoHigh = drum("Taiko high", "tom-mid", drumBus, {gain: 0.55, tune: -2});
  const hat = drum("Hat", "hat-closed", drumBus, {gain: 0.45});
  const impact = drum("Impact", "impact", fxBus, {gain: 0.8});
  const crash = drum("Crash", "crash", fxBus, {gain: 0.5});
  const riser = drum("Riser", "riser", fxBus, {gain: 0.6});
  const reverse = drum("Reverse crash", "reverse-crash", fxBus, {gain: 0.6});
  const channels = [ostinato, stabs, horn, lead, pad, bass, kick, snare, clap, taiko, taikoHigh, hat, impact, crash, riser, reverse];

  let seed = 0;
  const loose = (notes, vel = 0.05) => humanize(notes, {seed: ++seed, vel, timing: 1});
  const sets = (prog, center) => prog.map(([name, quality]) => chord(pitch(`${name}3`), quality).map(tone => tone + 12 * Math.round((pitch(center) - tone) / 12)));
  const OSTINATO_STEPS = [0, 1, 3, 4, 6, 8, 9, 11, 12, 14];
  const ostinatoLine = (prog, vel) => slotNotes(prog.map(([name]) => [pitch(`${name}4`)]), BAR, OSTINATO_STEPS.map(step => ({tick: step * STEP, dur: STEP - 4, vel: step % 4 ? vel * 0.75 : vel})));
  const parts = (label, prog, vel) => ({
    ostinato: pattern(`Ostinato ${label}`, prog.length, COLOR.ostinato, [[ostinato, loose(ostinatoLine(prog, vel))]]),
    stabs: pattern(`Stabs ${label}`, prog.length, COLOR.stabs, [[stabs, loose(slotNotes(sets(prog, "F4"), BAR, hits("..x...x...x.....", {dur: 2 * STEP})))]]),
    pad: pattern(`Pad ${label}`, prog.length, COLOR.pad, [[pad, loose(slotNotes(sets(prog, "A4"), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel: 0.6}]))]]),
    bass: pattern(`Bass ${label}`, prog.length, COLOR.bass, [[bass, loose(slotNotes(roots(prog, pitch("D3")), BAR, hits("x..x..x...x.x...", {dur: 2 * STEP})))]]),
  });
  const A = parts("A", PROG_A, 0.75), G = parts("bridge", PROG_BRIDGE, 0.5), edge = parts("edge", PROG_A, 0.45);
  const tune = vel => pattern("Horn tune", 8, COLOR.horn, [[horn, loose(melody(HORN, {gate: 0.8, vel}))]]);
  const hornTune = tune(0.85);
  const leadTune = pattern("Lead tune", 8, COLOR.lead, [[lead, loose(melody(HORN, {gate: 0.85, vel: 0.7}))]]);

  const kit = (name, bars, list) => pattern(name, bars, COLOR.drums, list.map(([channel, steps]) => [channel, loose(hits(steps), 0.06)]));
  const toms = kit("Toms", 1, [[taiko, "x.x.x.x.x.x.x.x."], [taikoHigh, "..g...g...g...g."]]);
  const beat = kit("Beat", 1, [[kick, "x.....x.x.x....."], [snare, "....x.......x..."], [clap, "....x.......x..."], [taiko, "x.x.x.x.x.x.x.x."], [hat, "..x...x...x...x."]]);
  const beatDrop = kit("Beat (drop)", 1, [[kick, "x...x...x..x.x.."], [snare, "....x.......x..g"], [clap, "....x.......x..."], [taiko, "x.xxx.xxx.xxx.xx"], [taikoHigh, "..g...g...g...g."], [hat, "xxxxxxxxxxxxxxxx"]]);
  const half = kit("Half-time", 1, [[taiko, "x.......x......."], [kick, "x.......x......."], [snare, "........x......."]]);
  const hit = pattern("Hit", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("X")]]);
  const riseFx = pattern("Rise", 4, COLOR.fx, [[riser, hits("x", {offset: Math.round(4 * BAR - RISER_SECONDS * TICKS_PER_SECOND)})], [reverse, hits("x", {offset: Math.round(4 * BAR - 2 * TICKS_PER_SECOND)})]]);
  const rollPattern = pattern("Snare roll", 4, COLOR.drums, [[snare, snareRoll(4)]]);
  const riseOstinato = pattern("Rise ostinato", 4, COLOR.ostinato, [[ostinato, loose(slotNotes(PROG_A.map(([name]) => [pitch(`${name}4`)]), BAR,
    Array.from({length: 16}, (_, k) => ({tick: k * STEP, dur: STEP - 4, vel: 0.5 + 0.03 * k}))))]]);

  const sections = [
    {name: "Intro", bars: 4, play: {Ostinato: edge.ostinato, Drums: toms}},
    {name: "Verse", bars: 8, play: {Ostinato: [A.ostinato, A.ostinato], Bass: [A.bass, A.bass], "Brass stabs": [rest(4), A.stabs], Drums: beat, FX: [hit]}},
    {name: "Horn", bars: 8, play: {Ostinato: [A.ostinato, A.ostinato], Bass: [A.bass, A.bass], "Brass stabs": [A.stabs, A.stabs], Horn: hornTune, Drums: beat}},
    {name: "Verse again", bars: 8, play: {Ostinato: [A.ostinato, A.ostinato], Bass: [A.bass, A.bass], "Brass stabs": [A.stabs, A.stabs], Drums: beat, FX: [hit]}},
    {name: "Rise", bars: 4, play: {Ostinato: riseOstinato, Drums: rollPattern, FX: riseFx, "Choir pad": A.pad}},
    {name: "Drop", bars: 16, play: {Ostinato: [A.ostinato, A.ostinato, A.ostinato, A.ostinato], Bass: [A.bass, A.bass, A.bass, A.bass], "Brass stabs": [A.stabs, A.stabs, A.stabs, A.stabs],
      Horn: [hornTune, hornTune], "Saw lead": [rest(8), leadTune], "Choir pad": [A.pad, A.pad, A.pad, A.pad], Drums: beatDrop, FX: [hit, rest(7), hit, rest(7)]}},
    {name: "Bridge", bars: 8, play: {"Choir pad": [G.pad, G.pad], Ostinato: [G.ostinato, G.ostinato], Bass: [G.bass, G.bass], Drums: half, FX: [hit]}},
    {name: "Last", bars: 12, play: {Ostinato: [A.ostinato, A.ostinato, A.ostinato], Bass: [A.bass, A.bass, A.bass], "Brass stabs": [A.stabs, A.stabs, A.stabs], Horn: [hornTune, rest(4)],
      "Saw lead": [leadTune, rest(4)], "Choir pad": [A.pad, A.pad, A.pad], Drums: beatDrop, FX: [hit]}},
    {name: "Outro", bars: 4, play: {Ostinato: edge.ostinato, Drums: toms}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
