/**
 * "Long Climb": a roller coaster ride in G major at 112 BPM. A chain-lift tick grows louder under a plucked arpeggio that climbs a semitone every
 * four bars (G, Ab, A, Bb) and swelling strings; at the top one bar holds a chord under a reverse crash, then THE DROP: the whole band in
 * sixteenth notes (a four-on-the-floor kick, offbeat hats, a clap, an octave-pumping bass, brass stabs and a bright saw lead with a joyful tune).
 * A loop-the-loop passage spins a tine arpeggio faster and faster, the second drop adds an octave lead, and a music box calms it at the station
 * before the clicks start again. The first and last four bars are the same music box and soft pad, so the loop closes.
 *
 * Harmony (one chord per bar): climb G x4, Ab x4, A x4, Bb x4; top Dsus4 - D; drop G - D - Em - C - G - D - C - D (twice); loop Em - C - G - D (twice);
 * cool-down and station G - D - Em - C.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, chord, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, scaleVel, crescendo, withSemis, snareRoll, pattern, param, automation, place, rest, BAR, BEAT, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "long-climb", title: "Long Climb", theme: "coaster", pool: "day", bpm: 112, swing: 0};

const EDGE = 4, CLIMB = 8, TOP = 2, DROP = 16, LOOP = 8, COOL = 4;
/** Ticks of one thirty-second note: the fastest step of the loop-the-loop arpeggio. */
const THIRTY_SECOND = STEP / 2;
/** Ticks of a sixteenth-note triplet, one step of the third pair of bars of the loop. */
const SIXTEENTH_TRIPLET = BEAT / 6;
/** Lengths in seconds of the kit's riser and reverse crash: started so that they end on the next downbeat. */
const RISER_SECONDS = 4, REVERSE_CRASH_SECONDS = 2;
const TICKS_PER_SECOND = BEAT * META.bpm / 60;
const COLOR = {tick: PALETTE[1], arp: PALETTE[2], strings: PALETTE[5], pad: PALETTE[3], box: PALETTE[7], lead: PALETTE[8], stabs: PALETTE[6], bass: PALETTE[4], kick: PALETTE[0], drums: PALETTE[0], fx: PALETTE[9], auto: PALETTE[9]};
const LEVEL = {kick: 0.9, drums: 0.55, tick: 0.7, arp: 0.65, strings: 0.55, pad: 0.4, box: 0.8, lead: 0.7, stabs: 0.55, bass: 0.55, fx: 0.55, reverb: 0.5, echo: 0.3, master: 1};
const SWELL_START = 0.3, SWELL_MID = 0.6;

const stepped = (root, quality, bars) => Array.from({length: bars}, () => [root, quality]);
const PROG_CLIMB_1 = [...stepped("G", "maj", 4), ...stepped("Ab", "maj", 4)];
const PROG_CLIMB_2 = [...stepped("A", "maj", 4), ...stepped("Bb", "maj", 4)];
const PROG_TOP = [["D", "sus4"], ["D", "maj"]];
const PROG_DROP = [["G", "maj"], ["D", "maj"], ["E", "min"], ["C", "maj"], ["G", "maj"], ["D", "maj"], ["C", "maj"], ["D", "maj"]];
const PROG_LOOP = [["E", "min"], ["C", "maj"], ["G", "maj"], ["D", "maj"], ["E", "min"], ["C", "maj"], ["G", "maj"], ["D", "maj"]];
const PROG_EDGE = [["G", "maj"], ["D", "maj"], ["E", "min"], ["C", "maj"]];

const LEAD_TEXT = joinBars(["G5:2 B5:2 D6:4 B5:2 G5:2 B5:2 D6:2", "A5:2 D6:2 F#6:4 D6:2 A5:2 F#5:2 A5:2", "G5:2 B5:2 E6:4 D6:2 B5:2 G5:4", "E6:4 D6:2 C6:2 E6:4 G6:4",
  "G5:2 B5:2 D6:4 G6:4 F#6:2 E6:2", "D6:4 A5:2 D6:2 F#6:4 A6:4", "G6:4 E6:2 C6:2 E6:4 D6:4", "A5:4 D6:4 F#6:4 A5:4"]);
const BOX_EDGE = joinBars(["B5:4 D6:4 G6:8", "F#6:4 A6:4 D6:8", "G6:4 E6:4 B5:8", "C6:4 E6:4 G6:8"]);
const BOX_COOL = joinBars(["G5:4 B5:4 D6:8", "A5:4 D6:4 F#6:8", "G5:4 B5:4 E6:8", "E6:8 D6:4 C6:4"]);

/** Pure function. The tick where a sample of `seconds` length must start to end `bars` bars after a pattern's start. */
const endingAt = (bars, seconds) => Math.round(bars * BAR - seconds * TICKS_PER_SECOND);

export function build() {
  const space = spaces({decay: 3.5, time: "1/8d", feedback: 0.35, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const kickBus = voiceBus("Kick", COLOR.kick, space, {volume: LEVEL.kick, lowCut: 30});
  const pump = (threshold = -30, ratio = 4) => createEffect("compressor", {threshold, ratio, attack: 0.003, release: 0.14, knee: 4, sidechain: kickBus.id});
  const tickBus = voiceBus("Chain ticks", COLOR.tick, space, {volume: LEVEL.tick, pan: -0.1, lowCut: 300, reverb: 0.15});
  const arpBus = voiceBus("Climb arpeggio", COLOR.arp, space, {volume: LEVEL.arp, pan: 0.15, lowCut: 250, reverb: 0.3, echo: 0.3, effects: [pump(-34, 3)]});
  const stringsBus = voiceBus("Strings", COLOR.strings, space, {volume: LEVEL.strings, pan: -0.15, lowCut: 140, reverb: 0.4,
    effects: [createEffect("chorus", {rate: 0.25, depth: 6, mix: 0.3}), pump(-34, 3)]});
  const padBus = voiceBus("Soft pad", COLOR.pad, space, {volume: LEVEL.pad, pan: 0.1, lowCut: 200, reverb: 0.45, effects: [createEffect("chorus", {rate: 0.2, depth: 7, mix: 0.4})]});
  const boxBus = voiceBus("Music box", COLOR.box, space, {volume: LEVEL.box, pan: 0.2, lowCut: 400, highCut: 10000, reverb: 0.5, echo: 0.3});
  const leadBus = voiceBus("Lead", COLOR.lead, space, {volume: LEVEL.lead, lowCut: 250, reverb: 0.25, echo: 0.2,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.2})]});
  const stabBus = voiceBus("Brass stabs", COLOR.stabs, space, {volume: LEVEL.stabs, pan: -0.2, lowCut: 200, reverb: 0.2,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.005, release: 0.1})]});
  const bassBus = voiceBus("Bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 35, highCut: 2000, effects: [pump(-26, 5)]});
  const drumBus = voiceBus("Drums", COLOR.drums, space, {volume: LEVEL.drums, lowCut: 120, reverb: 0.12,
    effects: [createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.012, release: 0.15})]});
  const fxBus = voiceBus("FX", COLOR.fx, space, {volume: LEVEL.fx, lowCut: 60, reverb: 0.3});
  const mixer = [master(LEVEL.master), kickBus, tickBus, arpBus, stringsBus, padBus, boxBus, leadBus, stabBus, bassBus, drumBus, fxBus, space.reverb, space.echo];

  const arp = voice("Climb arpeggio", "pluck", arpBus, {cutoff: 2200, filterEnv: 2.5, gain: 0.4});
  const spin = voice("Loop arpeggio", "tine", arpBus, {aD: 0.3, gain: 0.4});
  const strings = voice("Strings", "strings", stringsBus, {cutoff: 2600, aA: 0.6, aR: 0.8, gain: 0.3});
  const pad = voice("Soft pad", "padGlass", padBus, {gain: 0.25});
  const box = voice("Music box", "tine", boxBus, {mD: 0.25, aD: 1.4, aR: 0.6, gain: 0.35});
  const lead = voice("Lead", "padSaw", leadBus, {wave2: "saw", osc2Detune: 10, unison: 3, spread: 18, cutoff: 5000, resonance: 1, filterEnv: 1.5, keyTrack: 0.6, fA: 0.005, fD: 0.2, fS: 0.7,
    aA: 0.01, aD: 0.2, aS: 0.85, aR: 0.15, lfoRate: 5.5, lfoCutoff: 0, lfoPitch: 6, mono: true, glide: 0.02, gain: 0.3});
  const leadHigh = voice("Lead (octave up)", "padSaw", leadBus, {wave2: "square", unison: 3, cutoff: 6000, filterEnv: 1.2, aA: 0.01, aD: 0.2, aS: 0.85, aR: 0.15, lfoCutoff: 0, mono: true, octave: 1, gain: 0.18});
  const stabs = voice("Brass stabs", "brass", stabBus, {cutoff: 2800, filterEnv: 2.5, aA: 0.01, aD: 0.16, aS: 0.2, aR: 0.1, fD: 0.15, fS: 0.3, gain: 0.32});
  const bass = voice("Bass", "padSaw", bassBus, {wave2: "saw", osc2Detune: 12, unison: 2, spread: 8, cutoff: 900, resonance: 1.2, filterEnv: 1, fA: 0.005, fD: 0.15, fS: 0.5, keyTrack: 0.3,
    aA: 0.005, aD: 0.1, aS: 0.9, aR: 0.05, lfoCutoff: 0, mono: true, gain: 0.4});
  const tick = drum("Chain tick", "perc-wood", tickBus, {gain: 0.8});
  const tickRim = drum("Chain rim", "rim", tickBus, {gain: 0.5});
  const kick = drum("Kick", "kick-909", kickBus);
  const snare = drum("Snare", "snare-tight", drumBus, {gain: 0.7});
  const clap = drum("Clap", "clap", drumBus, {gain: 0.6});
  const hat = drum("Hat", "hat-closed", drumBus, {gain: 0.45});
  const openHat = drum("Open hat", "hat-open", drumBus, {gain: 0.5});
  const shaker = drum("Shaker", "shaker", drumBus, {gain: 0.45});
  const crash = drum("Crash", "crash", fxBus, {gain: 0.6});
  const impact = drum("Impact", "impact", fxBus, {gain: 0.55});
  const riser = drum("Riser", "riser", fxBus, {gain: 0.6});
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus, {gain: 0.7});
  const channels = [arp, spin, strings, pad, box, lead, leadHigh, stabs, bass, tick, tickRim, kick, snare, clap, hat, openHat, shaker, crash, impact, riser, reverseCrash];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const tight = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: 1});
  const held = (name, prog, color, channel, center, vel) => pattern(name, prog.length, color,
    [[channel, loose(slotNotes(voicings(prog, pitch(center)), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel}]))]]);
  /** One close chord per bar rising from the root: the tones that the climbing arpeggio walks up and down over two octaves. */
  const arpTones = prog => prog.map(([name, quality]) => chord(pitch(`${name}4`), quality));
  const climbArp = (name, prog) => pattern(name, prog.length, COLOR.arp, [[arp, tight(arpeggio(arpTones(prog), BAR, {stepTicks: 2 * STEP, order: "updown", octaves: 2, gate: 0.8, vel: 0.65}))]]);
  const dropParts = (label, prog) => ({
    strings: held(`Strings ${label}`, prog, COLOR.strings, strings, "D5", 0.65),
    bass: pattern(`Bass ${label}`, prog.length, COLOR.bass, [[bass, tight(slotNotes(roots(prog, pitch("G2")), BAR, withSemis(hits("xxxxxxxxxxxxxxxx", {dur: STEP - 4}), [0, 12])))]]),
    stabs: pattern(`Stabs ${label}`, prog.length, COLOR.stabs, [[stabs, loose(slotNotes(voicings(prog, pitch("E5")), BAR, hits("x..x..x.x..x..x.", {dur: 2 * STEP})))]]),
    pad: held(`Pad ${label}`, prog, COLOR.pad, pad, "A5", 0.5),
  });
  const D = dropParts("drop", PROG_DROP), L = dropParts("loop", PROG_LOOP), E = dropParts("edge", PROG_EDGE);

  const climb1 = climbArp("Climb 1 arpeggio", PROG_CLIMB_1), climb2 = climbArp("Climb 2 arpeggio", PROG_CLIMB_2);
  const strings1 = held("Strings climb 1", PROG_CLIMB_1, COLOR.strings, strings, "D5", 0.7), strings2 = held("Strings climb 2", PROG_CLIMB_2, COLOR.strings, strings, "D5", 0.7);
  const stringsTop = held("Strings top", PROG_TOP, COLOR.strings, strings, "D5", 0.85);
  const ticks = (name, bars, from, to) => pattern(name, bars, COLOR.tick, [[tick, loose(crescendo(hits("x...".repeat(bars * 4)), from, to))], [tickRim, loose(crescendo(hits("..x.".repeat(bars * 4)), from * 0.5, to * 0.5))]]);
  const ticks1 = ticks("Chain 1", CLIMB, 0.3, 0.7), ticks2 = ticks("Chain 2", CLIMB, 0.7, 1.2);
  const ticksTop = pattern("Chain top", TOP, COLOR.tick, [[tick, hits("x...", {stepTicks: BEAT})]]);
  const topFx = pattern("Top swell", TOP, COLOR.fx, [[riser, hits("x", {offset: endingAt(TOP, RISER_SECONDS)})], [reverseCrash, hits("x", {offset: endingAt(TOP, REVERSE_CRASH_SECONDS)})]]);

  const lead1 = pattern("Lead tune", 8, COLOR.lead, [[lead, loose(melody(LEAD_TEXT, {gate: 0.9, vel: 0.8}))]]);
  const lead2 = pattern("Lead tune (octave up)", 8, COLOR.lead, [[leadHigh, loose(melody(LEAD_TEXT, {gate: 0.9, vel: 0.8}))]]);
  const boxEdge = pattern("Music box (edge)", EDGE, COLOR.box, [[box, loose(melody(BOX_EDGE, {gate: 1.4, vel: 0.6}))]]);
  const boxCool = pattern("Music box (cool-down)", COOL, COLOR.box, [[box, loose(melody(BOX_COOL, {gate: 1.4, vel: 0.55}))]]);

  // The loop-the-loop: the same arpeggio over Em - C - G - D, two bars each at a faster step: eighths, sixteenths, sixteenth triplets, thirty-seconds
  const loopSteps = [2 * STEP, STEP, SIXTEENTH_TRIPLET, THIRTY_SECOND];
  const loopArp = pattern("Loop arpeggio", LOOP, COLOR.arp, [[spin, tight(loopSteps.flatMap((stepTicks, index) =>
    arpeggio(arpTones(PROG_LOOP.slice(2 * index, 2 * index + 2)), BAR, {stepTicks, order: "updown", octaves: 2, gate: 0.9, vel: 0.65}).map(note => ({...note, tick: note.tick + 2 * index * BAR}))))]]);
  const loopRoll = pattern("Loop snare roll", 2, COLOR.drums, [[snare, snareRoll(2)]]);
  const loopFx = pattern("Loop riser", LOOP, COLOR.fx, [[riser, hits("x", {offset: endingAt(LOOP, RISER_SECONDS)})], [reverseCrash, hits("x", {offset: endingAt(LOOP, REVERSE_CRASH_SECONDS)})]]);

  const kit = (name, partsList) => pattern(name, 1, COLOR.drums, partsList.map(([channel, steps]) => [channel, humanize(hits(steps), {seed: ++seed, vel: 0.06, timing: 1})]));
  const dropBeat = kit("Beat (drop)", [[kick, "x...x...x...x..."], [clap, "....x.......x..."], [openHat, "..x...x...x...x."], [hat, "x.x.x.x.x.x.x.x."], [shaker, "ogogogogogogogog"]]);
  const loopBeat = kit("Beat (loop)", [[kick, "x...x...x...x..."], [hat, "x.x.x.x.x.x.x.x."], [openHat, "..x...x...x...x."]]);
  const fill = kit("Fill", [[kick, "x...x...x...xxxx"], [snare, "....x.......xxxx"], [clap, "....x..........."]]);
  const hit = pattern("Hit", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("X")]]);
  const hitSoft = pattern("Impact", 1, COLOR.fx, [[impact, scaleVel(hits("X"), 0.6)]]);

  const stringsVolume = param(stringsBus, "volume");
  const auto = {
    swell1: automation("Strings swell 1", COLOR.auto, stringsVolume, [[0, LEVEL.strings * SWELL_START], [CLIMB * BAR, LEVEL.strings * SWELL_MID]]),
    swell2: automation("Strings swell 2", COLOR.auto, stringsVolume, [[0, LEVEL.strings * SWELL_MID], [CLIMB * BAR, LEVEL.strings]]),
  };

  const edge = {Pad: E.pad, "Music box": boxEdge};
  const dropPlay = {Strings: D.strings, Bass: D.bass, "Brass stabs": D.stabs, Pad: D.pad, FX: [hit, rest(7), hitSoft, rest(7)]};
  const sections = [
    {name: "Station", bars: EDGE, play: edge},
    {name: "Climb", bars: CLIMB, play: {Ticks: ticks1, Arpeggio: climb1, Strings: strings1, "Strings volume": auto.swell1}},
    {name: "Higher", bars: CLIMB, play: {Ticks: ticks2, Arpeggio: climb2, Strings: strings2, "Strings volume": auto.swell2}},
    {name: "Top", bars: TOP, play: {Ticks: ticksTop, Strings: stringsTop, FX: topFx}},
    {name: "The drop", bars: DROP, play: {...dropPlay, Drums: [place(dropBeat, DROP - 1), fill], Lead: lead1}},
    {name: "Loop", bars: LOOP, play: {Strings: L.strings, Bass: L.bass, Pad: L.pad, "Loop arpeggio": loopArp, Drums: [place(loopBeat, 6), loopRoll], FX: loopFx}},
    {name: "Second drop", bars: DROP, play: {...dropPlay, Drums: [place(dropBeat, DROP - 1), fill], Lead: lead1, "Lead octave": lead2}},
    {name: "Cool-down", bars: COOL, play: {Pad: E.pad, "Music box": boxCool, Strings: E.strings}},
    {name: "Station out", bars: EDGE, play: edge},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
