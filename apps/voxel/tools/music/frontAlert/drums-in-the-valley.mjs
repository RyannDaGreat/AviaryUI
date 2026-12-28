/**
 * "Drums in the Valley": the Front when enemies are near but not yet shooting, tighter than "Held Breath". D minor at 126 BPM. A
 * sixteenth-note string ostinato gallops on the root in a 3-3-2 pattern and slips up a half step (Eb over D) on its weak notes, taiko
 * toms beat a tresillo under it, and a snare hits on the fourth beat only, like a count. A brass cluster stabs a half step against the
 * chord, one horn plays short, hard phrases. The ostinato's filter opens through the long first build, a snare roll and a riser climb
 * into the hold, the break closes the filter again, and the first and last four bars are the same dark ostinato and toms so the loop closes.
 *
 * Harmony: A Dm - Eb - Dm - A (i - bII - i - V); B Gm - Eb - A - A.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, chord, roots, pitch, melody, joinBars, slotNotes, hits, arpeggio,
  humanize, crescendo, snareRoll, pattern, rest, automation, param, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "drums-in-the-valley", title: "Drums in the Valley", theme: "frontAlert", pool: "day", bpm: 126, swing: 0};

const COLOR = {ostinato: PALETTE[2], brass: PALETTE[5], stabs: PALETTE[8], horn: PALETTE[3], bass: PALETTE[4], drums: PALETTE[0], fx: PALETTE[9], auto: PALETTE[1]};
const LEVEL = {ostinato: 0.9, brass: 0.55, stabs: 0.6, horn: 0.85, bass: 0.3, drums: 0.9, fx: 0.7, reverb: 0.4, echo: 0.15, master: 1};
const OSTINATO_DARK = 800, OSTINATO_OPEN = 5000;  // low-pass cutoff (Hz) of the ostinato bus: muffled, then open
const HALF_STEP = 1;  // semitones: the dissonant note over the root
const TENSION_STEPS = [6, 14];  // sixteenth steps of a bar where the ostinato slips up a half step

const PROG_A = [["D", "min"], ["Eb", "maj"], ["D", "min"], ["A", "maj"]];
const PROG_B = [["G", "min"], ["Eb", "maj"], ["A", "maj"], ["A", "maj"]];
const HORN_A = joinBars(["D5:2 Eb5:2 D5:4 -:8", "Eb5:2 D5:2 Bb4:4 -:8", "F5:2 -:1 F5:2 A5:4 -:7", "E5:2 -:1 E5:2 C#5:4 -:7"]);
const HORN_B = joinBars(["Bb5:2 -:1 Bb5:2 A5:4 G5:7", "G5:2 Eb5:2 Bb4:4 -:8", "A5:4 E5:4 C#6:8", "A5:8 -:8"]);

export function build() {
  const space = spaces({decay: 3, time: "1/8d", feedback: 0.25, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const ostinatoFilter = createEffect("filter", {filterType: "lowpass", cutoff: OSTINATO_DARK, resonance: 1.4, mix: 1});
  const ostinatoBus = voiceBus("Ostinato", COLOR.ostinato, space, {volume: LEVEL.ostinato, pan: -0.15, lowCut: 120, reverb: 0.12,
    effects: [ostinatoFilter, createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.12})]});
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
  const mixer = [master(LEVEL.master), ostinatoBus, brassBus, stabBus, hornBus, bassBus, drumBus, fxBus, space.reverb, space.echo];

  const ostinato = voice("Ostinato strings", "strings", ostinatoBus, {cutoff: 3000, aA: 0.003, aD: 0.09, aS: 0.15, aR: 0.04, lfoPitch: 0, gain: 0.42});
  const brass = voice("Low brass", "brass", brassBus, {cutoff: 600, filterEnv: 2.2, aA: 0.25, aD: 0.4, aS: 0.85, aR: 0.4, gain: 0.3});
  const stabs = voice("Brass cluster", "brass", stabBus, {cutoff: 1000, filterEnv: 2.8, aA: 0.02, aD: 0.16, aS: 0.4, aR: 0.1, gain: 0.3});
  const horn = voice("Horn", "brass", hornBus, {cutoff: 750, filterEnv: 2.4, aA: 0.04, aS: 0.8, aR: 0.15, lfoRate: 4.8, lfoPitch: 5, mono: true, glide: 0.02, gain: 0.34});
  const sub = voice("Sub bass", "sub", bassBus, {aD: 0.2, aS: 0.7, gain: 0.55});
  const kick = drum("Kick", "kick-punch", drumBus, {gain: 0.85});
  const snare = drum("Snare", "snare-fat", drumBus, {gain: 0.75});
  const rim = drum("Rim", "rim", drumBus, {gain: 0.4});
  const taiko = drum("Taiko", "tom-low", drumBus, {gain: 0.9, tune: -5});
  const taikoHigh = drum("Taiko high", "tom-mid", drumBus, {gain: 0.55, tune: -2});
  const impact = drum("Impact", "impact", fxBus, {gain: 0.8});
  const riser = drum("Riser", "riser", fxBus, {gain: 0.55});
  const reverse = drum("Reverse crash", "reverse-crash", fxBus, {gain: 0.55});
  const channels = [ostinato, brass, stabs, horn, sub, kick, snare, rim, taiko, taikoHigh, impact, riser, reverse];

  let seed = 0;
  const loose = (notes, vel = 0.05) => humanize(notes, {seed: ++seed, vel, timing: DRIFT});
  const sets = (prog, center) => prog.map(([name, quality]) => chord(pitch(`${name}3`), quality).map(tone => tone + 12 * Math.round((pitch(center) - tone) / 12)));
  const fifths = prog => prog.map(([name]) => [0, 7, 12].map(semis => pitch(`${name}3`) + semis));
  const clusters = prog => prog.map(([name]) => [0, HALF_STEP, 7].map(semis => pitch(`${name}4`) + semis));
  const rep = (clip, times) => Array.from({length: times}, () => clip);

  const OSTINATO_STEPS = "XooxooxoXooxooxo";  // sixteenths in 3-3-2-3-3-2: accents on 0, 3, 6, 8, 11, 14
  const ostinatoRhythm = vel => hits(OSTINATO_STEPS, {dur: STEP - 6}).map(note => ({...note, vel: note.vel * vel, semis: TENSION_STEPS.includes(note.tick / STEP) ? HALF_STEP : 0}));
  const parts = (label, prog, vel) => ({
    ostinato: pattern(`Ostinato ${label}`, prog.length, COLOR.ostinato, [[ostinato, loose(slotNotes(prog.map(([name]) => [pitch(`${name}4`)]), BAR, ostinatoRhythm(vel)))]]),
    brass: pattern(`Brass ${label}`, prog.length, COLOR.brass, [[brass, loose(slotNotes(fifths(prog), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel: 0.7}]))]]),
    stabs: pattern(`Cluster ${label}`, prog.length, COLOR.stabs, [[stabs, loose(slotNotes(clusters(prog), BAR, hits("x..x..x.........", {dur: 2 * STEP})))]]),
    bass: pattern(`Bass ${label}`, prog.length, COLOR.bass, [[sub, loose(slotNotes(roots(prog, pitch("D2")), BAR, hits("x..x..x.x.x.x...", {dur: 2 * STEP})))]]),
  });
  const A = parts("A", PROG_A, 1), B = parts("B", PROG_B, 1), edge = parts("edge", PROG_A, 0.55);
  const tune = (name, text, vel) => pattern(name, 4, COLOR.horn, [[horn, loose(melody(text, {gate: 0.7, vel}))]]);
  const hornA = tune("Horn A", HORN_A, 0.8), hornB = tune("Horn B", HORN_B, 0.85);
  const rise = pattern("Rise", 4, COLOR.ostinato, [[ostinato, loose(crescendo(arpeggio(sets(PROG_B, "A4"), BAR, {order: "up", stepTicks: STEP, gate: 0.6, vel: 0.55, octaves: 2}), 0.5, 1.1))]]);

  const kit = (name, bars, list) => pattern(name, bars, COLOR.drums, list.map(([channel, steps]) => [channel, loose(hits(steps), 0.06)]));
  const heart = kit("Heartbeat", 1, [[taiko, "x..x..x.x..x..x."], [kick, "x.......x......."]]);
  const drive = kit("Drive", 1, [[kick, "x.....x.x......."], [snare, "............X..g"], [taiko, "x..x..x.x..x..x."], [taikoHigh, "..g...g...g...g."], [rim, "x.x.x.x.x.x.x.x."]]);
  const hit = pattern("Hit", 1, COLOR.fx, [[impact, hits("X")]]);
  const roll = pattern("Snare roll", 4, COLOR.drums, [[snare, snareRoll(4)]]);
  const riseFx = pattern("Rise FX", 4, COLOR.fx, [[riser, hits("x", {dur: 4 * BAR})], [reverse, hits("x", {offset: 3 * BAR})]]);

  const cutoff = param(ostinatoBus, "cutoff", ostinatoFilter);
  const opening = bars => automation("Ostinato filter opens", COLOR.auto, cutoff, [[0, OSTINATO_DARK], [bars * BAR, OSTINATO_OPEN]]);
  const closing = bars => automation("Ostinato filter closes", COLOR.auto, cutoff, [[0, OSTINATO_OPEN], [bars * BAR, OSTINATO_DARK]]);
  const sections = [
    {name: "Intro", bars: 4, play: {Ostinato: edge.ostinato, Drums: rep(heart, 4)}},
    {name: "Tighten", bars: 12, play: {Ostinato: rep(A.ostinato, 3), "Ostinato filter": opening(12), "Sub bass": rep(A.bass, 3), "Low brass": rep(A.brass, 3), Drums: rep(heart, 12)}},
    {name: "Horn", bars: 8, play: {Ostinato: rep(A.ostinato, 2), "Sub bass": rep(A.bass, 2), "Low brass": rep(A.brass, 2), "Brass cluster": [rest(4), A.stabs], Horn: [hornA, hornA], Drums: rep(drive, 8)}},
    {name: "Build", bars: 8, play: {Ostinato: [B.ostinato, rise], "Sub bass": [B.bass, rest(4)], "Low brass": rep(B.brass, 2), "Brass cluster": [B.stabs, rest(4)], Drums: [...rep(drive, 4), roll], FX: [rest(4), riseFx]}},
    {name: "Hold", bars: 16, play: {Ostinato: [A.ostinato, B.ostinato, A.ostinato, B.ostinato], "Sub bass": [A.bass, B.bass, A.bass, B.bass], "Low brass": [A.brass, B.brass, A.brass, B.brass],
      "Brass cluster": [A.stabs, B.stabs, A.stabs, B.stabs], Horn: [hornB, hornA, hornB, hornA], Drums: rep(drive, 16), FX: [hit, rest(7), hit, rest(7)]}},
    {name: "Break", bars: 8, play: {Ostinato: rep(A.ostinato, 2), "Ostinato filter": closing(8), "Low brass": rep(A.brass, 2), Drums: rep(heart, 8)}},
    {name: "Horn again", bars: 8, play: {Ostinato: rep(A.ostinato, 2), "Ostinato filter": opening(8), "Sub bass": rep(A.bass, 2), "Low brass": rep(A.brass, 2), "Brass cluster": rep(A.stabs, 2), Horn: [hornB, hornA], Drums: rep(drive, 8), FX: [hit]}},
    {name: "Outro", bars: 4, play: {Ostinato: edge.ostinato, "Ostinato filter": closing(4), Drums: rep(heart, 4)}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
