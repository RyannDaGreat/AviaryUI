/**
 * "Iron Column": the Front at rest, but a war front. D minor at 108 BPM, a firm march. A tight snare march (ghost notes, accented
 * backbeat, a snare roll into each new section) rides on a kick, and low timpani-like booms land every second bar. Low strings
 * gallop on the root, a low brass bed holds open fifths, a sub bass pushes the beat. One horn plays a sparse, hard tune that leans
 * on the half step (Eb over D) and the leading tone. No bells, no pad: nothing here is soft. The middle drops to booms, a brass drone
 * and a long snare roll, the last bars repeat the opening so the loop closes.
 *
 * Harmony: A Dm - Dm - Bb - A (i - i - VI - V); B Dm - Eb - Dm - A - Gm - Eb - A - A (the Eb is the half step above the tonic).
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, chord, roots, pitch, melody, joinBars, slotNotes, hits,
  humanize, snareRoll, pattern, rest, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "iron-column", title: "Iron Column", theme: "front", pool: "day", bpm: 108, swing: 0};

const COLOR = {gallop: PALETTE[2], brass: PALETTE[5], stabs: PALETTE[8], horn: PALETTE[3], bass: PALETTE[4], drums: PALETTE[0], fx: PALETTE[9]};
const LEVEL = {gallop: 0.9, brass: 0.6, stabs: 0.65, horn: 0.9, bass: 0.3, drums: 0.9, fx: 0.7, reverb: 0.4, echo: 0.15, master: 1};

const PROG_A = [["D", "min"], ["D", "min"], ["Bb", "maj"], ["A", "maj"]];
const PROG_B = [["D", "min"], ["Eb", "maj"], ["D", "min"], ["A", "maj"], ["G", "min"], ["Eb", "maj"], ["A", "maj"], ["A", "maj"]];
const HORN_A = joinBars(["-:4 D5:6 -:2 F5:4", "E5:2 D5:2 A4:12", "Bb4:6 D5:2 F5:8", "E5:4 C#5:4 A4:8",
  "-:4 D5:4 F5:4 A5:4", "G5:6 F5:2 E5:4 D5:4", "D5:6 Bb4:2 C5:4 D5:4", "E5:8 C#5:4 -:4"]);
const HORN_B = joinBars(["A5:6 -:2 A5:2 Bb5:2 A5:4", "G5:8 Eb5:8", "F5:6 D5:2 E5:4 F5:4", "E5:8 C#5:4 -:4",
  "Bb5:6 A5:2 G5:4 D5:4", "Eb5:4 G5:4 Bb5:8", "A5:8 G5:4 F5:4", "E5:12 -:4"]);

export function build() {
  const space = spaces({decay: 3, time: "1/8d", feedback: 0.25, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const gallopBus = voiceBus("Low strings", COLOR.gallop, space, {volume: LEVEL.gallop, pan: -0.1, lowCut: 60, highCut: 6000, reverb: 0.1,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.12})]});
  const brassBus = voiceBus("Low brass", COLOR.brass, space, {volume: LEVEL.brass, pan: 0.1, lowCut: 70, highCut: 5000, reverb: 0.25,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.2})]});
  const stabBus = voiceBus("Brass stabs", COLOR.stabs, space, {volume: LEVEL.stabs, pan: 0.2, lowCut: 200, reverb: 0.2,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.12})]});
  const hornBus = voiceBus("Horn", COLOR.horn, space, {volume: LEVEL.horn, lowCut: 200, reverb: 0.3, echo: 0.08,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.2}), createEffect("distortion", {mode: "soft", drive: 0.15, mix: 0.25})]});
  const bassBus = voiceBus("Sub bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 40, highCut: 400,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.02, release: 0.2})]});
  const drumBus = voiceBus("Drums", COLOR.drums, space, {volume: LEVEL.drums, lowCut: 55, highCut: 12000, reverb: 0.18,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.012, release: 0.15})]});
  const fxBus = voiceBus("FX", COLOR.fx, space, {volume: LEVEL.fx, lowCut: 50, reverb: 0.3});
  const mixer = [master(LEVEL.master), gallopBus, brassBus, stabBus, hornBus, bassBus, drumBus, fxBus, space.reverb, space.echo];

  const gallop = voice("Gallop strings", "strings", gallopBus, {cutoff: 1500, aA: 0.004, aD: 0.1, aS: 0.2, aR: 0.05, lfoPitch: 0, gain: 0.4});
  const brass = voice("Low brass", "brass", brassBus, {cutoff: 600, filterEnv: 2.2, aA: 0.25, aD: 0.4, aS: 0.85, aR: 0.4, gain: 0.3});
  const stabs = voice("Brass stab", "brass", stabBus, {cutoff: 1000, filterEnv: 2.8, aA: 0.02, aD: 0.16, aS: 0.4, aR: 0.1, gain: 0.34});
  const horn = voice("Horn", "brass", hornBus, {cutoff: 700, filterEnv: 2.4, aA: 0.06, aS: 0.8, aR: 0.2, lfoRate: 4.8, lfoPitch: 5, mono: true, glide: 0.02, gain: 0.34});
  const sub = voice("Sub bass", "sub", bassBus, {aD: 0.2, aS: 0.7, gain: 0.55});
  const kick = drum("Kick", "kick-punch", drumBus, {gain: 0.85});
  const snare = drum("March snare", "snare-tight", drumBus, {gain: 0.75});
  const rim = drum("Rim", "rim", drumBus, {gain: 0.4});
  const timpani = drum("Timpani", "tom-low", drumBus, {gain: 0.8, tune: -6});
  const impact = drum("Impact", "impact", fxBus, {gain: 0.8});
  const riser = drum("Riser", "riser", fxBus, {gain: 0.55});
  const channels = [gallop, brass, stabs, horn, sub, kick, snare, rim, timpani, impact, riser];

  let seed = 0;
  const loose = (notes, vel = 0.05) => humanize(notes, {seed: ++seed, vel, timing: DRIFT});
  const sets = (prog, center) => prog.map(([name, quality]) => chord(pitch(`${name}3`), quality).map(tone => tone + 12 * Math.round((pitch(center) - tone) / 12)));
  const fifths = prog => prog.map(([name]) => [0, 7, 12].map(semis => pitch(`${name}3`) + semis));
  const rep = (clip, times) => Array.from({length: times}, () => clip);

  const GALLOP_STEPS = "X.oox.ooX.oox.oo";  // a gallop: long, short, short, on every beat
  const parts = (label, prog, vel) => {
    const bars = prog.length;
    return {
      gallop: pattern(`Gallop ${label}`, bars, COLOR.gallop, [[gallop, loose(slotNotes(prog.map(([name]) => [pitch(`${name}3`)]), BAR, hits(GALLOP_STEPS, {dur: STEP - 6}).map(note => ({...note, vel: note.vel * vel}))))]]),
      brass: pattern(`Brass ${label}`, bars, COLOR.brass, [[brass, loose(slotNotes(fifths(prog), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel: 0.7}]))]]),
      stabs: pattern(`Stabs ${label}`, bars, COLOR.stabs, [[stabs, loose(slotNotes(sets(prog, "F4"), BAR, hits("x.....x.x.......", {dur: 2 * STEP})))]]),
      bass: pattern(`Bass ${label}`, bars, COLOR.bass, [[sub, loose(slotNotes(roots(prog, pitch("D2")), BAR, hits("x.....x.x...x...", {dur: 3 * STEP})))]]),
    };
  };
  const A = parts("A", PROG_A, 1), B = parts("B", PROG_B, 1), edge = parts("edge", PROG_A, 0.6);
  const tune = (name, text, vel) => pattern(name, 8, COLOR.horn, [[horn, loose(melody(text, {gate: 0.85, vel}))]]);
  const hornA = tune("Horn A", HORN_A, 0.78), hornB = tune("Horn B", HORN_B, 0.85);

  const kit = (name, bars, list) => pattern(name, bars, COLOR.drums, list.map(([channel, steps]) => [channel, loose(hits(steps), 0.06)]));
  const march = kit("March", 1, [[kick, "x.....x.x......."], [snare, "g.g.X.g.g.gxX.gx"], [rim, "..x...x...x...x."]]);
  const marchLight = kit("March (light)", 1, [[kick, "x......."], [snare, "g.g.o.g.g.g.o.g."], [rim, "..x...x...x...x."]]);
  const booms = kit("Booms", 2, [[timpani, "x...............o...........x.o."]]);
  const boomsTick = kit("Booms and ticks", 2, [[timpani, "x...............o...........x.o."], [snare, "....o.......o...g...o.......o..g"]]);
  const hit = pattern("Hit", 1, COLOR.fx, [[impact, hits("X")]]);
  const roll = pattern("Snare roll", 2, COLOR.drums, [[snare, snareRoll(2)]]);
  const riseFx = pattern("Rise", 4, COLOR.fx, [[riser, hits("x", {dur: 4 * BAR})]]);

  const marchThenRoll = (bars, kitPattern) => [...rep(kitPattern, bars - 2), roll];
  const sections = [
    {name: "Intro", bars: 4, play: {"Low strings": edge.gallop, Drums: [marchLight, marchLight, marchLight, marchLight], Timpani: [booms, booms]}},
    {name: "Verse", bars: 8, play: {"Low strings": [A.gallop, A.gallop], "Sub bass": [A.bass, A.bass], "Low brass": [A.brass, A.brass], Drums: marchThenRoll(8, march), Timpani: rep(booms, 4), FX: [hit]}},
    {name: "Horn", bars: 8, play: {"Low strings": [A.gallop, A.gallop], "Sub bass": [A.bass, A.bass], "Low brass": [A.brass, A.brass], "Brass stabs": [rest(4), A.stabs], Horn: hornA, Drums: rep(march, 8), Timpani: rep(booms, 4)}},
    {name: "Brass", bars: 8, play: {"Low strings": [B.gallop], "Sub bass": [B.bass], "Low brass": [B.brass], "Brass stabs": [B.stabs], Horn: hornB, Drums: marchThenRoll(8, march), Timpani: rep(booms, 4), FX: [hit]}},
    {name: "Verse again", bars: 8, play: {"Low strings": [A.gallop, A.gallop], "Sub bass": [A.bass, A.bass], "Low brass": [A.brass, A.brass], "Brass stabs": [A.stabs, A.stabs], Horn: hornA, Drums: rep(march, 8), Timpani: rep(booms, 4)}},
    {name: "Break", bars: 8, play: {"Low brass": [A.brass, A.brass], "Low strings": [rest(4), edge.gallop], Drums: [...rep(boomsTick, 3), roll], Timpani: [...rep(booms, 3), rest(2)], FX: [rest(4), riseFx]}},
    {name: "Last", bars: 12, play: {"Low strings": [A.gallop, A.gallop, A.gallop], "Sub bass": [A.bass, A.bass, A.bass], "Low brass": [A.brass, A.brass, A.brass], "Brass stabs": [A.stabs, A.stabs, A.stabs],
      Horn: [hornB, rest(4)], Drums: rep(march, 12), Timpani: rep(booms, 6), FX: [hit, rest(7), hit, rest(3)]}},
    {name: "Outro", bars: 4, play: {"Low strings": edge.gallop, Drums: [marchLight, marchLight, marchLight, marchLight], Timpani: [booms, booms]}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
