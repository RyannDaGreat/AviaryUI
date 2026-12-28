/**
 * "Clear Skyline": glass city music. C-sharp minor at 92 BPM. A soft four-on-the-floor kick pumps a wide glass pad, a saw pad and a plucked
 * arpeggio (sidechain), an electric piano plays offbeat chords, a sub follows the roots, and a glassy bell tune floats over it through a
 * ping-pong echo. Clean and calm rather than loud: hats and a snap stay quiet. The break takes the kick out and lets the pads open up.
 * The first and last four bars are the same thin pad and arpeggio, so the loop closes.
 *
 * Harmony (one bar per chord): A C#m9 - Amaj7 - Eadd9 - Badd9; B Amaj7 - Badd9 - C#m9 - G#m7.
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, transpose, scaleVel, pattern, param, automation, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "clear-skyline", title: "Clear Skyline", theme: "glassCity", pool: "day", bpm: 92, swing: 0};

const EDGE = 4, RISE = 8, SKYLINE = 8, GLASS = 8, BREAK = 8, AGAIN = 8, GLOW = 8, FADE = 8;
const COLOR = {glass: PALETTE[3], pad: PALETTE[5], arp: PALETTE[2], keys: PALETTE[4], bell: PALETTE[8], sub: PALETTE[6], drums: PALETTE[0], auto: PALETTE[9]};
const LEVEL = {glass: 0.4, pad: 0.34, arp: 0.6, keys: 0.6, bell: 0.8, sub: 0.45, kick: 0.6, hats: 0.4, reverb: 0.6, echo: 0.5, master: 1};
const PAD_CLOSED = 1200, PAD_OPEN = 12000;
const PROG_A = [["C#", "min9"], ["A", "maj7"], ["E", "add9"], ["B", "add9"]];
const PROG_B = [["A", "maj7"], ["B", "add9"], ["C#", "min9"], ["G#", "min7"]];
const BELL_A = joinBars(["-:4 G#5:4 B5:4 C#6:4", "E6:8 C#6:4 A5:4", "G#5:4 B5:4 E6:6 -:2", "D#6:8 B5:4 F#5:4", "-:4 G#5:4 B5:4 C#6:4", "E6:6 F#6:2 E6:4 C#6:4", "B5:4 E6:4 G#6:8", "F#6:8 D#6:4 B5:4"]);
const BELL_B = joinBars(["-:4 C#6:4 E6:4 G#6:4", "F#6:8 D#6:8", "-:2 G#5:6 B5:4 E6:4", "D#6:6 C#6:2 G#5:8", "-:4 E6:4 G#6:4 B6:4", "A6:6 G#6:2 E6:8", "-:4 D#6:4 G#6:4 B6:4", "B6:8 G#6:4 D#6:4"]);

export function build() {
  const space = spaces({decay: 4.5, time: "1/8d", feedback: 0.45, tone: 4000, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const kickBus = voiceBus("Kick", COLOR.drums, space, {volume: LEVEL.kick, lowCut: 35, highCut: 4500});
  const hatBus = voiceBus("Hats", COLOR.drums, space, {volume: LEVEL.hats, pan: 0.2, lowCut: 600, highCut: 12000, reverb: 0.15});
  const pump = (threshold = -34) => createEffect("compressor", {threshold, ratio: 4, attack: 0.004, release: 0.22, knee: 6, sidechain: kickBus.id});
  const glassFilter = createEffect("filter", {filterType: "lowpass", cutoff: PAD_CLOSED, resonance: 1, lfoSync: "2/1", lfoDepth: 0.4});
  const glassBus = voiceBus("Glass pad", COLOR.glass, space, {volume: LEVEL.glass, pan: 0.15, lowCut: 250, effects: [glassFilter, createEffect("chorus", {rate: 0.2, depth: 9, mix: 0.5}), pump()], reverb: 0.45, echo: 0.1});
  const padBus = voiceBus("Saw pad", COLOR.pad, space, {volume: LEVEL.pad, pan: -0.2, lowCut: 150, effects: [createEffect("filter", {filterType: "lowpass", cutoff: 3500, resonance: 1}), createEffect("chorus", {rate: 0.15, depth: 8, mix: 0.4}), pump()], reverb: 0.35});
  const arpBus = voiceBus("Arpeggio", COLOR.arp, space, {volume: LEVEL.arp, pan: -0.1, lowCut: 350, effects: [pump(-36)], reverb: 0.3, echo: 0.55});
  const keysBus = voiceBus("Keys", COLOR.keys, space, {volume: LEVEL.keys, pan: 0.2, lowCut: 200, effects: [createEffect("chorus", {rate: 0.4, depth: 6, mix: 0.35}), pump(-36)], reverb: 0.3, echo: 0.3});
  const bellBus = voiceBus("Bell tune", COLOR.bell, space, {volume: LEVEL.bell, lowCut: 350, highCut: 10000, reverb: 0.5, echo: 0.5});
  const subBus = voiceBus("Sub", COLOR.sub, space, {volume: LEVEL.sub, lowCut: 28, highCut: 400, effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.03, release: 0.25}), pump(-30)]});
  const mixer = [master(LEVEL.master), kickBus, hatBus, glassBus, padBus, arpBus, keysBus, bellBus, subBus, space.reverb, space.echo];

  const glass = voice("Glass pad", "padGlass", glassBus, {unison: 5, aA: 1.5});
  const pad = voice("Saw pad", "padSaw", padBus, {cutoff: 2200, aA: 1.5});
  const arp = voice("Arpeggio", "pluck", arpBus, {cutoff: 1500, filterEnv: 3, gain: 0.35});
  const keys = voice("Keys", "epiano", keysBus);
  const bell = voice("Bell tune", "bell", bellBus, {aD: 1.8, ratio3: 5.8});
  const sub = voice("Sub", "sub", subBus, {aD: 0.35, aS: 0.8});
  const kick = drum("Kick", "kick-deep", kickBus, {gain: 0.7});
  const hat = drum("Hat", "hat-closed", hatBus, {cutoff: 10000});
  const snap = drum("Snap", "snap", hatBus, {gain: 0.55});
  const channels = [glass, pad, arp, keys, bell, sub, kick, hat, snap];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const hold = vel => [{tick: 0, dur: BAR + PAD_OVERLAP, vel}];
  const chords = (name, prog) => {
    const bars = prog.length;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    return {
      glass: part("Glass", COLOR.glass, glass, loose(slotNotes(voicings(prog, pitch("D#6")), BAR, hold(0.65)))),
      pad: part("Saw pad", COLOR.pad, pad, loose(slotNotes(voicings(prog, pitch("G#4")), BAR, hold(0.65)))),
      arp: part("Arpeggio", COLOR.arp, arp, loose(arpeggio(voicings(prog, pitch("C#5")), BAR, {stepTicks: STEP, order: [0, 2, 1, 3, 2, 4, 3, 2], octaves: 2, vel: 0.55, gate: 0.7}))),
      arpSlow: part("Arpeggio (slow)", COLOR.arp, arp, loose(arpeggio(voicings(prog, pitch("C#5")), BAR, {stepTicks: 2 * STEP, order: [0, 2, 1, 3], octaves: 2, vel: 0.5, gate: 1}))),
      keys: part("Keys", COLOR.keys, keys, loose(slotNotes(voicings(prog, pitch("E5")), BAR, hits("..x....x..x.....", {dur: 3 * STEP}).map(hit => ({...hit, vel: hit.vel * 0.8}))))),
      sub: part("Sub", COLOR.sub, sub, loose(slotNotes(roots(prog, pitch("C#3")), BAR, [{tick: 0, dur: 5 * STEP, vel: 0.8}, {tick: 6 * STEP, dur: 2 * STEP, vel: 0.55}, {tick: 8 * STEP, dur: 5 * STEP, vel: 0.7}, {tick: 14 * STEP, dur: STEP, vel: 0.5}]))),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B);
  const bellOf = (name, text, vel, seedBase) => pattern(name, 8, COLOR.bell, [[bell, humanize(melody(text, {gate: 0.9, vel}), {seed: seedBase, vel: 0.06, timing: DRIFT})]]);
  const bellA = bellOf("Bell tune A", BELL_A, 0.7, 90), bellB = bellOf("Bell tune B", BELL_B, 0.75, 91);
  const kit = (name, parts) => pattern(name, 1, COLOR.drums, parts.map(([channel, steps]) => [channel, humanize(hits(steps), {seed: ++seed, vel: 0.05, timing: 2})]));
  const beat = kit("Beat", [[kick, "x...x...x...x..."], [hat, "..g...g...g...g."], [snap, "....g.......g..."]]);
  const beatFull = kit("Beat (full)", [[kick, "x...x...x...x..."], [hat, "..x...x...x...x."], [snap, "....o.......o..."]]);
  const kickOnly = kit("Kick", [[kick, "x...x...x...x..."]]);

  const padCutoff = param(glassBus, "cutoff", glassFilter);
  const auto = {
    open: automation("Pad filter opens", COLOR.auto, padCutoff, [[0, PAD_CLOSED], [RISE * BAR, PAD_OPEN]]),
    dip: automation("Pad filter dips", COLOR.auto, padCutoff, [[0, PAD_OPEN], [BREAK * BAR / 2, 3000], [BREAK * BAR, PAD_OPEN]]),
    close: automation("Pad filter closes", COLOR.auto, padCutoff, [[0, PAD_OPEN], [FADE * BAR, PAD_CLOSED]]),
  };
  const twice = ref => [ref, ref];
  const sections = [
    {name: "Edge in", bars: EDGE, play: {"Glass pad": A.glass, Arpeggio: A.arpSlow}},
    {name: "Rise", bars: RISE, play: {"Glass pad": twice(A.glass), "Pad filter": auto.open, "Saw pad": twice(A.pad), Arpeggio: twice(A.arp), Sub: twice(A.sub)}},
    {name: "Skyline", bars: SKYLINE, play: {"Glass pad": twice(A.glass), "Saw pad": twice(A.pad), Arpeggio: twice(A.arp), Keys: twice(A.keys), Sub: twice(A.sub), "Bell tune": bellA, Kick: beat}},
    {name: "Glass", bars: GLASS, play: {"Glass pad": twice(B.glass), "Saw pad": twice(B.pad), Arpeggio: twice(B.arp), Keys: twice(B.keys), Sub: twice(B.sub), "Bell tune": bellB, Kick: beat}},
    {name: "Break", bars: BREAK, play: {"Glass pad": twice(B.glass), "Pad filter": auto.dip, "Saw pad": twice(B.pad), Arpeggio: twice(B.arpSlow)}},
    {name: "Again", bars: AGAIN, play: {"Glass pad": twice(A.glass), "Saw pad": twice(A.pad), Arpeggio: twice(A.arp), Keys: twice(A.keys), Sub: twice(A.sub), "Bell tune": bellB, Kick: beat}},
    {name: "Glow", bars: GLOW, play: {"Glass pad": twice(B.glass), "Saw pad": twice(B.pad), Arpeggio: twice(B.arp), Keys: twice(B.keys), Sub: twice(B.sub), "Bell tune": bellA, Kick: beatFull}},
    {name: "Fade", bars: FADE, play: {"Glass pad": twice(A.glass), "Pad filter": auto.close, "Saw pad": twice(A.pad), Arpeggio: twice(A.arp), Sub: twice(A.sub), Kick: kickOnly}},
    {name: "Edge out", bars: EDGE, play: {"Glass pad": A.glass, Arpeggio: A.arpSlow}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
