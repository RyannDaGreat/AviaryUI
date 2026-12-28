/**
 * "Bandits Inbound": air combat. E minor at 156 BPM, driving. It opens on a tense staccato string ostinato in eighths and a ticking hat, a
 * riser and a snare roll fall into the first drop (kick, snare, clap, a fast hat pulse, brass stabs on the offbeats, a growling bass); the
 * snarling saw lead joins halfway with a short call tune and its answer. A breakdown goes to pads and a soft lead, the second drop adds a
 * ride, a strip drops to bass and drums, and the last drop doubles the ostinato and the lead an octave higher. The first and last four
 * bars are the same ostinato and ticking hat, so the loop closes. The pads and the ostinato duck to the kick (sidechain).
 *
 * Harmony (one chord per bar): drop Em - C - D - Bm, then Em - C - D - B (the B major from harmonic minor); break Cmaj7 - D - Em7 - Bm7;
 * build C - D - B - B; edge and intro Em - C - D - Bm.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, chord, voicings, roots, rootIn, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, scaleVel, crescendo, transpose, withSemis, snareRoll, pattern, param, automation, rest, place, BAR, BEAT, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "bandits-inbound", title: "Bandits Inbound", theme: "dogfight", pool: "day", bpm: 156, swing: 0};

const EDGE = 4, INTRO = 4, DROP = 16, BREAK = 12, BUILD = 4, STRIP = 8;
/** An octave in semitones: the last drop plays the ostinato and the lead one octave higher. */
const OCTAVE = 12;
/** Lengths in seconds of the kit's riser and reverse crash: started so that they end on the next downbeat. */
const RISER_SECONDS = 4, REVERSE_CRASH_SECONDS = 2;
const TICKS_PER_SECOND = BEAT * META.bpm / 60;
const COLOR = {ost: PALETTE[5], stabs: PALETTE[7], lead: PALETTE[8], soft: PALETTE[6], bass: PALETTE[4], pad: PALETTE[3], kick: PALETTE[1], drums: PALETTE[0], fx: PALETTE[9], auto: PALETTE[2]};
const LEVEL = {kick: 0.8, drums: 0.6, ost: 0.75, stabs: 0.6, lead: 0.8, soft: 0.5, bass: 0.38, sub: 0.28, pad: 0.45, fx: 0.5, reverb: 0.45, echo: 0.3, master: 1};
const OST_CLOSED = 700, OST_OPEN = 3500;

const PROG_EDGE = [["E", "min7"], ["C", "maj7"], ["D", "maj"], ["B", "min7"]];
const PROG_DROP = [["E", "min7"], ["C", "maj7"], ["D", "maj"], ["B", "min7"], ["E", "min7"], ["C", "maj7"], ["D", "maj"], ["B", "maj"]];
const PROG_BREAK = [["C", "maj7"], ["D", "maj"], ["E", "min7"], ["B", "min7"]];
const PROG_BUILD = [["C", "maj7"], ["D", "maj"], ["B", "maj"], ["B", "maj"]];
/** The ostinato's low note: chord roots are moved into the octave from A3 so the ostinato stays under the lead. */
const OST_LOW = pitch("A3");

const CALL = joinBars(["B5:2 -:1 B5:1 E6:4 D6:2 B5:2 -:4", "G5:2 -:1 G5:1 C6:4 B5:2 G5:2 -:4", "A5:2 -:1 A5:1 D6:4 C6:2 A5:2 -:4", "F#5:4 B5:4 D6:4 C#6:2 B5:2",
  "B5:2 -:1 B5:1 E6:4 G6:4 F#6:2 E6:2", "G5:2 -:1 G5:1 C6:4 E6:4 D6:2 C6:2", "A5:2 -:1 A5:1 D6:4 F#6:4 E6:2 D6:2", "F#6:4 D#6:4 B5:8"]);
const BREAK_A = joinBars(["E6:8 D6:4 C6:4", "D6:8 A5:8", "B5:8 G5:8", "F#5:16"]);
const BREAK_B = joinBars(["G6:8 E6:4 C6:4", "F#6:8 D6:8", "E6:8 B5:8", "B5:16"]);
const BREAK_C = joinBars(["E6:8 D6:4 C6:4", "D6:8 A5:8", "B5:8 G5:8", "F#5:12 -:4"]);

/** Pure function. The tick where a sample of `seconds` length must start to end `bars` bars after a pattern's start. */
const endingAt = (bars, seconds) => Math.round(bars * BAR - seconds * TICKS_PER_SECOND);
/** Pure function. The four tones of a chord from its root, the root moved into the octave from `low` (a triad has three). */
const ostTones = (prog, low) => prog.map(([name, quality]) => chord(rootIn(name, low), quality));

export function build() {
  const space = spaces({decay: 3, time: "1/8d", feedback: 0.35, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const kickBus = voiceBus("Kick", COLOR.kick, space, {volume: LEVEL.kick, lowCut: 30,
    effects: [createEffect("eq", {lowGain: 2, lowFreq: 60, midGain: -3, midFreq: 350})]});
  const pump = (threshold = -30, ratio = 5) => createEffect("compressor", {threshold, ratio, attack: 0.003, release: 0.14, knee: 4, sidechain: kickBus.id});
  const drumBus = voiceBus("Drums", COLOR.drums, space, {volume: LEVEL.drums, lowCut: 100, reverb: 0.12,
    effects: [createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.012, release: 0.15})]});
  const ostFilter = createEffect("filter", {filterType: "lowpass", cutoff: OST_OPEN, resonance: 1.5, lfoSync: "1/4", lfoDepth: 0.2});
  const ostBus = voiceBus("Ostinato", COLOR.ost, space, {volume: LEVEL.ost, pan: -0.15, lowCut: 150, effects: [ostFilter, pump(-30, 4)], reverb: 0.2, echo: 0.2});
  const stabBus = voiceBus("Brass stabs", COLOR.stabs, space, {volume: LEVEL.stabs, pan: 0.2, lowCut: 200, reverb: 0.2,
    effects: [createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.005, release: 0.1})]});
  const leadBus = voiceBus("Lead", COLOR.lead, space, {volume: LEVEL.lead, lowCut: 280, reverb: 0.25, echo: 0.2,
    effects: [createEffect("distortion", {mode: "soft", drive: 0.35, mix: 0.4}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.2})]});
  const softBus = voiceBus("Soft lead", COLOR.soft, space, {volume: LEVEL.soft, pan: 0.1, lowCut: 250, reverb: 0.5, echo: 0.3});
  const bassBus = voiceBus("Bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 35, highCut: 2500,
    effects: [createEffect("distortion", {mode: "hard", drive: 0.35, tone: 4000, mix: 0.4}), pump(-26)]});
  const subBus = voiceBus("Sub", COLOR.bass, space, {volume: LEVEL.sub, lowCut: 26, highCut: 160, effects: [pump(-28)]});
  const padBus = voiceBus("Pad", COLOR.pad, space, {volume: LEVEL.pad, pan: 0.1, lowCut: 200, effects: [createEffect("chorus", {rate: 0.2, depth: 6, mix: 0.3}), pump(-34)], reverb: 0.35});
  const fxBus = voiceBus("FX", COLOR.fx, space, {volume: LEVEL.fx, lowCut: 60, reverb: 0.25});
  const mixer = [master(LEVEL.master), kickBus, drumBus, ostBus, stabBus, leadBus, softBus, bassBus, subBus, padBus, fxBus, space.reverb, space.echo];

  const ost = voice("Ostinato", "strings", ostBus, {cutoff: 4000, filterEnv: 1.5, fD: 0.1, fS: 0.2, aA: 0.003, aD: 0.1, aS: 0.1, aR: 0.05, unison: 3, spread: 12, gain: 0.3});
  const stabs = voice("Brass stabs", "brass", stabBus, {cutoff: 2800, filterEnv: 2.5, aA: 0.01, aD: 0.16, aS: 0.2, aR: 0.1, fD: 0.15, fS: 0.3, gain: 0.32});
  const lead = voice("Lead", "padSaw", leadBus, {wave2: "square", osc2Detune: 9, unison: 5, spread: 20, cutoff: 3800, resonance: 2, filterEnv: 2.5, keyTrack: 0.6, fA: 0.005, fD: 0.25, fS: 0.6,
    aA: 0.01, aD: 0.2, aS: 0.85, aR: 0.15, lfoRate: 5.5, lfoCutoff: 0, lfoPitch: 8, mono: true, glide: 0.02, gain: 0.3});
  const leadHigh = voice("Lead (octave up)", "padSaw", leadBus, {wave2: "square", unison: 3, cutoff: 5500, filterEnv: 1.5, aA: 0.01, aD: 0.2, aS: 0.85, aR: 0.15, lfoRate: 5.5, lfoPitch: 6, mono: true, octave: 1, gain: 0.2});
  const soft = voice("Soft lead", "flute", softBus, {wave1: "saw", cutoff: 2200, aA: 0.12, aS: 0.8, aR: 0.4, lfoRate: 5, lfoPitch: 14, gain: 0.35});
  const bass = voice("Bass", "padSaw", bassBus, {wave2: "saw", osc2Detune: 15, unison: 3, spread: 10, cutoff: 800, resonance: 1.5, filterEnv: 1.2, fD: 0.2, fS: 0.5, fA: 0.005, keyTrack: 0.3,
    aA: 0.005, aD: 0.2, aS: 0.9, aR: 0.08, mono: true, gain: 0.4});
  const sub = voice("Sub", "sub", subBus, {aR: 0.08, gain: 0.55});
  const pad = voice("Pad", "padSaw", padBus, {cutoff: 1800, gain: 0.2});
  const kick = drum("Kick", "kick-punch", kickBus);
  const snare = drum("Snare", "snare-tight", drumBus, {gain: 0.8});
  const clap = drum("Clap", "clap", drumBus, {gain: 0.55});
  const hat = drum("Hat", "hat-closed", drumBus, {gain: 0.5});
  const openHat = drum("Open hat", "hat-open", drumBus, {gain: 0.45});
  const ride = drum("Ride", "ride", drumBus, {gain: 0.45});
  const tomHigh = drum("Tom high", "tom-high", drumBus, {gain: 0.6});
  const tomMid = drum("Tom mid", "tom-mid", drumBus, {gain: 0.65});
  const tomLow = drum("Tom low", "tom-low", drumBus, {gain: 0.8});
  const crash = drum("Crash", "crash", fxBus, {gain: 0.6});
  const impact = drum("Impact", "impact", fxBus, {gain: 0.55});
  const riser = drum("Riser", "riser", fxBus, {gain: 0.6});
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus, {gain: 0.6});
  const channels = [ost, stabs, lead, leadHigh, soft, bass, sub, pad, kick, snare, clap, hat, openHat, ride, tomHigh, tomMid, tomLow, crash, impact, riser, reverseCrash];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const tight = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: 1});
  const parts = (label, prog) => ({
    ost: pattern(`Ostinato ${label}`, prog.length, COLOR.ost, [[ost, tight(arpeggio(ostTones(prog, OST_LOW), BAR, {stepTicks: 2 * STEP, order: [0, 2, 1, 2, 0, 3, 1, 2], gate: 0.5, vel: 0.65}))]]),
    ostUp: pattern(`Ostinato ${label} (octave up)`, prog.length, COLOR.ost, [[ost, tight(transpose(arpeggio(ostTones(prog, OST_LOW), BAR, {stepTicks: 2 * STEP, order: [0, 2, 1, 2, 0, 3, 1, 2], gate: 0.5, vel: 0.65}), OCTAVE))]]),
    stabs: pattern(`Stabs ${label}`, prog.length, COLOR.stabs, [[stabs, loose(slotNotes(voicings(prog, pitch("D5")), BAR, hits("..x...x...x...x.", {dur: 2 * STEP})))]]),
    bass: pattern(`Bass ${label}`, prog.length, COLOR.bass, [[bass, tight(slotNotes(roots(prog, pitch("E2")), BAR, withSemis(hits("x.xxx.xxx.xxx.xx", {dur: 2 * STEP}), [0, 0, 12, 0, 0, 12, 0])))]]),
    sub: pattern(`Sub ${label}`, prog.length, COLOR.bass, [[sub, slotNotes(roots(prog, pitch("E2")), BAR, [{tick: 0, dur: BAR - STEP, vel: 0.85}])]]),
    pad: pattern(`Pad ${label}`, prog.length, COLOR.pad, [[pad, loose(slotNotes(voicings(prog, pitch("E5")), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel: 0.6}]))]]),
  });
  const E = parts("edge", PROG_EDGE), D = parts("drop", PROG_DROP), G = parts("break", PROG_BREAK), K = parts("build", PROG_BUILD);

  const line = (name, text, channel, color, vel, bars, semis = 0) => pattern(name, bars, color, [[channel, loose(transpose(melody(text, {gate: 0.9, vel}), semis))]]);
  const call = line("Call tune", CALL, lead, COLOR.lead, 0.8, 8), callHigh = line("Call tune (octave up)", CALL, leadHigh, COLOR.lead, 0.8, 8);
  const breakA = line("Break line A", BREAK_A, soft, COLOR.soft, 0.7, 4), breakB = line("Break line B", BREAK_B, soft, COLOR.soft, 0.7, 4), breakC = line("Break line C", BREAK_C, soft, COLOR.soft, 0.65, 4);

  const kit = (name, partsList) => pattern(name, 1, COLOR.drums, partsList.map(([channel, steps]) => [channel, humanize(hits(steps), {seed: ++seed, vel: 0.06, timing: 1})]));
  const tick = kit("Ticking hat", [[hat, "o.o.o.o.o.o.o.o."]]);
  const dropBeat = kit("Beat (drop)", [[kick, "x.....x...x...x."], [snare, "....x.......x..."], [clap, "....x.......x..."], [hat, "xoxoxoxoxoxoxoxo"], [openHat, "......x.......x."]]);
  const dropBeatB = kit("Beat (second drop)", [[kick, "x.x...x.x.x...x."], [snare, "....x.......x..x"], [clap, "....x.......x..."], [hat, "xoxoxoxoxoxoxoxo"], [ride, "x.x.x.x.x.x.x.x."], [openHat, "..x...x...x...x."]]);
  const lastBeat = kit("Beat (last drop)", [[kick, "x...x...x...x..."], [snare, "....x.......x..."], [clap, "....x.......x..x"], [hat, "xxoxxxoxxxoxxxox"], [ride, "x.x.x.x.x.x.x.x."], [openHat, "..x...x...x...x."]]);
  const stripBeat = kit("Beat (strip)", [[kick, "x..x..x...x.x..."], [snare, "........x......."], [hat, "x.x.x.x.x.x.x.xx"]]);
  const heart = kit("Heartbeat", [[tomLow, "X.......x......."]]);
  const fill = kit("Fill", [[kick, "x......."], [snare, "....x..."], [tomHigh, "........x.x....."], [tomMid, "............x.x."], [tomLow, "..............xx"]]);
  const hit = pattern("Hit", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("X")]]);
  const hitSoft = pattern("Impact", 1, COLOR.fx, [[impact, scaleVel(hits("X"), 0.6)]]);

  const rise = (name, bars, prog) => ({
    ost: pattern(`${name}: ostinato`, bars, COLOR.ost, [[ost, tight(crescendo(arpeggio(ostTones(prog, OST_LOW), BAR, {stepTicks: STEP, order: [0, 2, 1, 2], gate: 0.5, vel: 0.6}), 0.5, 1.1))]]),
    snare: pattern(`${name}: snare roll`, bars, COLOR.drums, [[snare, snareRoll(bars)]]),
    fx: pattern(`${name}: riser`, bars, COLOR.fx, [[riser, hits("x", {offset: endingAt(bars, RISER_SECONDS)})], [reverseCrash, hits("x", {offset: endingAt(bars, REVERSE_CRASH_SECONDS)})]]),
  });
  const buildRise = rise("Build", BUILD, PROG_BUILD);
  const introRise = pattern("Intro roll", 2, COLOR.drums, [[snare, snareRoll(2)]]);
  const introFx = pattern("Intro riser", INTRO, COLOR.fx, [[riser, hits("x", {offset: endingAt(INTRO, RISER_SECONDS)})], [reverseCrash, hits("x", {offset: endingAt(INTRO, REVERSE_CRASH_SECONDS)})]]);

  const ostCutoff = param(ostBus, "cutoff", ostFilter);
  const auto = {
    ostDip: automation("Ostinato filter dips", COLOR.auto, ostCutoff, [[0, OST_OPEN], [BREAK * BAR / 3, OST_CLOSED], [BREAK * BAR, OST_OPEN]]),
  };

  const edge = {Ostinato: E.ost, Drums: tick};
  const sections = [
    {name: "Edge in", bars: EDGE, play: edge},
    {name: "Intro", bars: INTRO, play: {Ostinato: E.ost, Drums: tick, Sub: E.sub, Pad: E.pad, Fills: [rest(2), introRise], FX: introFx}},
    {name: "Drop", bars: DROP, play: {Ostinato: D.ost, "Brass stabs": D.stabs, Bass: D.bass, Sub: D.sub, Pad: D.pad, Drums: [place(dropBeat, DROP - 1), fill], Lead: [rest(8), call], FX: [hit]}},
    {name: "Break", bars: BREAK, play: {Ostinato: G.ost, "Ostinato filter": auto.ostDip, Pad: G.pad, Sub: G.sub, "Soft lead": [breakA, breakB, breakC],
      Drums: [place(heart, BREAK)], FX: [hitSoft]}},
    {name: "Build", bars: BUILD, play: {Ostinato: buildRise.ost, Pad: K.pad, Sub: K.sub, Fills: buildRise.snare, FX: buildRise.fx}},
    {name: "Second drop", bars: DROP, play: {Ostinato: [D.ost, D.ost], "Brass stabs": [D.stabs, D.stabs], Bass: [D.bass, D.bass], Sub: [D.sub, D.sub], Pad: [D.pad, D.pad],
      Drums: [place(dropBeatB, DROP - 1), fill], Lead: [call, call], FX: [hit]}},
    {name: "Strip", bars: STRIP, play: {Bass: D.bass, Sub: D.sub, "Brass stabs": D.stabs, Ostinato: [rest(4), place(D.ost, 4)], Drums: [place(stripBeat, STRIP - 1), fill], FX: [hitSoft]}},
    {name: "Build again", bars: BUILD, play: {Ostinato: buildRise.ost, Pad: K.pad, Sub: K.sub, Fills: buildRise.snare, FX: buildRise.fx}},
    {name: "Last drop", bars: DROP, play: {Ostinato: [D.ostUp, D.ostUp], "Brass stabs": [D.stabs, D.stabs], Bass: [D.bass, D.bass], Sub: [D.sub, D.sub], Pad: [D.pad, D.pad],
      Drums: [place(lastBeat, DROP - 1), fill], Lead: [call, call], "Lead octave": [callHigh, callHigh], FX: [hit, rest(7), hitSoft, rest(7)]}},
    {name: "Edge out", bars: EDGE, play: edge},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
