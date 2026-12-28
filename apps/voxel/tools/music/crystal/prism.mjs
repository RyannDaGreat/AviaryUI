/**
 * "Prism": crystal cave music. A lydian at 84 BPM. A glass pad and a soft FM pad shimmer in a high register, a bell arpeggio runs in
 * eighths through a dotted echo, a plucked tine carries a slow tune, and single high bells sparkle at uneven times. A very soft kick
 * and brushed hats give a pulse that ducks the pad and the arpeggio a little (sidechain), like light moving through facets. A quiet
 * middle drops the pulse and lets the bells ring. The first and last four bars are the same thin pad and arpeggio, so the loop closes.
 *
 * Harmony (two bars per chord): A Amaj9 - Badd9 - C#m7 - Eadd9; B F#m7 - Badd9 - Amaj9 - Eadd9. The B major chord is the lydian "II".
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, pattern, param, automation, randomSequence, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "prism", title: "Prism", theme: "crystal", pool: "day", bpm: 84, swing: 0.1};

const EDGE = 4, FACET = 8, REFRACT = 8, SHINE = 8, STILL = 8, BLAZE = 8, LAST = 8;
const CHORD_BARS = 2;
const COLOR = {glass: PALETTE[3], soft: PALETTE[5], arp: PALETTE[8], tine: PALETTE[2], spark: PALETTE[7], sub: PALETTE[4], drums: PALETTE[0], auto: PALETTE[9]};
const LEVEL = {glass: 0.4, soft: 0.3, arp: 0.65, tine: 0.8, spark: 0.7, sub: 0.35, kick: 0.45, hats: 0.35, reverb: 0.7, echo: 0.5, master: 1};
const PAD_CLOSED = 1500, PAD_OPEN = 14000;
const PROG_A = [["A", "maj9"], ["B", "add9"], ["C#", "min7"], ["E", "add9"]];
const PROG_B = [["F#", "min7"], ["B", "add9"], ["A", "maj9"], ["E", "add9"]];
const TUNE_A = joinBars(["-:4 C#6:4 E6:4 F#6:4", "E6:8 C#6:8", "-:2 D#6:6 F#6:4 B6:4", "G#6:8 F#6:4 D#6:4", "-:4 E6:4 G#6:4 B6:4", "A6:8 G#6:4 E6:4", "-:2 B5:6 E6:4 G#6:4", "F#6:6 E6:2 B5:8"]);
const TUNE_B = joinBars(["-:4 A5:4 C#6:4 F#6:4", "E6:6 C#6:2 A5:8", "-:2 B5:6 D#6:4 F#6:4", "E6:8 D#6:8", "-:4 C#6:4 E6:4 A6:4", "G#6:8 E6:4 C#6:4", "-:4 B5:4 E6:4 G#6:4", "B6:8 A6:4 E6:4"]);
const SPARK_TONES = ["E7", "B6", "C#7", "F#7", "A6", "G#6"].map(pitch);

/**
 * Near-pure function (seeded). High single bells at uneven times: up to two per bar, each with probability `density`.
 *
 * Examples:
 *     >>> sparks(2, 1, 1).every(n => n.pitch >= 80)  // true
 */
function sparks(bars, seed, density) {
  const random = randomSequence(seed);
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    for (const half of [0, 1]) {
      if (random() > density) continue;
      notes.push({tick: bar * BAR + (half * 8 + Math.floor(random() * 8)) * STEP, pitch: SPARK_TONES[Math.floor(random() * SPARK_TONES.length)], dur: 2 * STEP, vel: 0.35 + random() * 0.3});
    }
  }
  return notes;
}

export function build() {
  const space = spaces({decay: 5.5, time: "1/8d", feedback: 0.5, tone: 4500, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const kickBus = voiceBus("Kick", COLOR.drums, space, {volume: LEVEL.kick, lowCut: 35, highCut: 4000});
  const hatBus = voiceBus("Hats", COLOR.drums, space, {volume: LEVEL.hats, pan: 0.2, lowCut: 700, reverb: 0.15});
  const pump = (threshold = -34) => createEffect("compressor", {threshold, ratio: 3, attack: 0.005, release: 0.25, knee: 6, sidechain: kickBus.id});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: PAD_CLOSED, resonance: 1, lfoSync: "2/1", lfoDepth: 0.4});
  const glassBus = voiceBus("Glass pad", COLOR.glass, space, {volume: LEVEL.glass, pan: 0.15, lowCut: 250, effects: [padFilter, createEffect("chorus", {rate: 0.2, depth: 9, mix: 0.5}), pump()], reverb: 0.5, echo: 0.1});
  const softBus = voiceBus("Soft pad", COLOR.soft, space, {volume: LEVEL.soft, pan: -0.2, lowCut: 200, effects: [createEffect("chorus", {rate: 0.14, depth: 9, mix: 0.4}), pump()], reverb: 0.5});
  const arpBus = voiceBus("Arpeggio", COLOR.arp, space, {volume: LEVEL.arp, pan: -0.15, lowCut: 400, highCut: 10000, effects: [pump(-36)], reverb: 0.4, echo: 0.55});
  const tineBus = voiceBus("Tune", COLOR.tine, space, {volume: LEVEL.tine, pan: 0.1, lowCut: 300, reverb: 0.45, echo: 0.3});
  const sparkBus = voiceBus("Sparkle", COLOR.spark, space, {volume: LEVEL.spark, pan: 0.3, lowCut: 700, highCut: 12000, reverb: 0.6, echo: 0.6});
  const subBus = voiceBus("Sub", COLOR.sub, space, {volume: LEVEL.sub, lowCut: 28, highCut: 400, effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.03, release: 0.25})]});
  const mixer = [master(LEVEL.master), kickBus, hatBus, glassBus, softBus, arpBus, tineBus, sparkBus, subBus, space.reverb, space.echo];

  const glass = voice("Glass pad", "padGlass", glassBus, {unison: 5, aA: 2});
  const soft = voice("Soft pad", "padFm", softBus, {index2: 2.2, ratio3: 3});
  const arp = voice("Bell arpeggio", "bell", arpBus, {aD: 1.4, gain: 0.35});
  const tune = voice("Tune", "tine", tineBus, {aD: 0.9, aR: 0.4});
  const spark = voice("Sparkle", "bell", sparkBus, {ratio2: 4.2, ratio3: 7.1, aD: 3});
  const sub = voice("Sub", "sub", subBus);
  const kick = drum("Soft kick", "kick-lofi", kickBus, {gain: 0.55});
  const hat = drum("Brushed hat", "hat-closed", hatBus, {cutoff: 9000});
  const shaker = drum("Shaker", "shaker", hatBus, {cutoff: 8000});
  const channels = [glass, soft, arp, tune, spark, sub, kick, hat, shaker];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  const chords = (name, prog) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const twice = list => list.flatMap(set => [set, set]);
    return {
      glass: part("Glass", COLOR.glass, glass, loose(slotNotes(voicings(prog, pitch("C6")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.65}]))),
      soft: part("Soft pad", COLOR.soft, soft, loose(slotNotes(voicings(prog, pitch("E5")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.6}]))),
      arp: part("Arpeggio", COLOR.arp, arp, loose(arpeggio(twice(voicings(prog, pitch("A5"))), BAR, {stepTicks: 2 * STEP, order: [0, 2, 1, 3, 2, 4, 3, 1], octaves: 2, vel: 0.55, gate: 1.1}))),
      arpSlow: part("Arpeggio (slow)", COLOR.arp, arp, loose(arpeggio(twice(voicings(prog, pitch("A5"))), BAR, {stepTicks: 4 * STEP, order: [0, 2, 1, 3], vel: 0.5, gate: 1.8}))),
      sub: part("Sub", COLOR.sub, sub, slotNotes(roots(prog, pitch("E3")), slot, [{tick: 0, dur: slot - STEP, vel: 0.65}])),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B), edge = chords("edge", PROG_A.slice(0, 2));
  const tuneOf = (name, text, vel, seedBase) => pattern(name, 8, COLOR.tine, [[tune, humanize(melody(text, {gate: 0.95, vel}), {seed: seedBase, vel: 0.06, timing: DRIFT})]]);
  const tuneA = tuneOf("Tune A", TUNE_A, 0.7, 50), tuneB = tuneOf("Tune B", TUNE_B, 0.75, 51);
  const sparkle = (name, density, sparkSeed) => pattern(name, 8, COLOR.spark, [[spark, sparks(8, sparkSeed, density)]]);
  const sparkFew = sparkle("Sparkle (few)", 0.35, 1), sparkMore = sparkle("Sparkle", 0.6, 2), sparkMany = sparkle("Sparkle (many)", 0.85, 3);
  const edgeSpark = pattern("Sparkle (edge)", 4, COLOR.spark, [[spark, sparks(4, 4, 0.3)]]);
  const kit = (name, parts) => pattern(name, 1, COLOR.drums, parts.map(([channel, steps]) => [channel, humanize(hits(steps), {seed: ++seed, vel: 0.06, timing: 2})]));
  const pulse = kit("Pulse", [[kick, "x...x...x...x..."], [hat, "..g...g...g...g."], [shaker, "g.o.g.o.g.o.g.o."]]);
  const pulseBig = kit("Pulse (full)", [[kick, "x...x...x...x..."], [hat, "g.g.g.g.g.g.g.g."], [shaker, "o.o.o.o.o.o.o.o."]]);

  const padCutoff = param(glassBus, "cutoff", padFilter);
  const auto = {
    open: automation("Pad filter opens", COLOR.auto, padCutoff, [[0, PAD_CLOSED], [FACET * BAR, PAD_OPEN]]),
    dip: automation("Pad filter dips", COLOR.auto, padCutoff, [[0, PAD_OPEN], [STILL * BAR / 2, 2500], [STILL * BAR, PAD_OPEN]]),
    close: automation("Pad filter closes", COLOR.auto, padCutoff, [[0, PAD_OPEN], [LAST * BAR, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {"Glass pad": edge.glass, "Bell arpeggio": edge.arpSlow, Sparkle: edgeSpark}},
    {name: "Facet", bars: FACET, play: {"Glass pad": A.glass, "Pad filter": auto.open, "Soft pad": A.soft, "Bell arpeggio": A.arp, Sparkle: sparkFew, Sub: A.sub}},
    {name: "Refract", bars: REFRACT, play: {"Glass pad": B.glass, "Soft pad": B.soft, "Bell arpeggio": B.arp, Sparkle: sparkMore, Sub: B.sub, Pulse: pulse}},
    {name: "Shine", bars: SHINE, play: {"Glass pad": A.glass, "Soft pad": A.soft, "Bell arpeggio": A.arp, Tune: tuneA, Sparkle: sparkMore, Sub: A.sub, Pulse: pulse}},
    {name: "Still", bars: STILL, play: {"Glass pad": B.glass, "Pad filter": auto.dip, "Soft pad": B.soft, "Bell arpeggio": B.arpSlow, Sparkle: sparkMany}},
    {name: "Blaze", bars: BLAZE, play: {"Glass pad": B.glass, "Soft pad": B.soft, "Bell arpeggio": B.arp, Tune: tuneB, Sparkle: sparkMany, Sub: B.sub, Pulse: pulseBig}},
    {name: "Last", bars: LAST, play: {"Glass pad": A.glass, "Pad filter": auto.close, "Soft pad": A.soft, "Bell arpeggio": A.arp, Tune: tuneA, Sparkle: sparkFew, Sub: A.sub, Pulse: pulse}},
    {name: "Edge out", bars: EDGE, play: {"Glass pad": edge.glass, "Bell arpeggio": edge.arpSlow, Sparkle: edgeSpark}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
