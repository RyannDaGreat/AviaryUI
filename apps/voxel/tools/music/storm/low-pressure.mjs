/**
 * "Low Pressure": storm music in E minor at 100 BPM. Rain (high noise) and wind (a moving band of noise) hold the whole song; distant
 * thunder is a deep tom and an impact thrown into a huge reverb. A low pad on Em, a pulsing eighth-note sub and a plucked arpeggio in a
 * dotted echo build the first section; kick and snare, an ostinato of strings and a low flute tune take over; the peak doubles
 * the tune on brass with choir and rolling toms; a lull leaves rain, pad and a lone electric piano; the last bars return to the
 * rain and wind so the loop flows into its head.
 *
 * Harmony (one chord per bar): A  Em - Em - C - D;  B  Em - C - Am - B;  peak  C - D - Em - B;  lull  Am - Em - C - B.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {createChannel, createEffect, PALETTE} from "../../../../beats/src/model/project.js";
import {
  BAR, BEAT, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, withSemis, humanize, crescendo, transpose, scaleVel, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "../../../../beats/src/demos/compose.js";

export const BPM = 100;
export const NAME = "Low Pressure";
/** Section lengths in bars. */
const INTRO = 8, A = 12, B = 12, PEAK = 12, LULL = 8, RETURN = 8;
const PAD_OVERLAP = STEP, DRIFT = 3;
const COLOR = {rain: PALETTE[5], wind: PALETTE[1], thunder: PALETTE[0], pad: PALETTE[7], strings: PALETTE[6], bass: PALETTE[6], pluck: PALETTE[4], lead: PALETTE[8], brass: PALETTE[2], keys: PALETTE[3], fx: PALETTE[9], auto: PALETTE[2]};

const chords = list => list.map(([root, quality]) => chord(root, quality));
const PROG_A = chords([["E4", "min"], ["E4", "min"], ["C4", "maj"], ["D4", "maj"]]), ROOTS_A = ["E2", "E2", "C2", "D2"].map(pitch);
const PROG_B = chords([["E4", "min"], ["C4", "maj"], ["A3", "min"], ["B3", "maj"]]), ROOTS_B = ["E2", "C2", "A2", "B2"].map(pitch);
const PROG_PEAK = chords([["C4", "maj"], ["D4", "maj"], ["E4", "min"], ["B3", "maj"]]), ROOTS_PEAK = ["C2", "D2", "E2", "B2"].map(pitch);
const PROG_LULL = chords([["A3", "min"], ["E4", "min"], ["C4", "maj"], ["B3", "maj"]]), ROOTS_LULL = ["A2", "E2", "C2", "B2"].map(pitch);
const PAD_CENTER = pitch("B4"), STRINGS_CENTER = pitch("E5"), CHOIR_CENTER = pitch("G5"), KEYS_CENTER = pitch("B4"), ARP_CENTER = pitch("E5");

/** The low flute tune over Em - Em - C - D, twice (the second pass climbs); one text per bar in sixteenths. */
const TUNE = joinBars([
  "B5:8 G5:4 E5:4", "F#5:6 G5:2 B5:8", "C6:6 B5:2 G5:8", "A5:4 F#5:4 D5:4 F#5:4",
  "B5:4 E6:4 D6:4 B5:4", "G5:6 B5:2 E6:8", "E6:6 D6:2 C6:4 G5:4", "D6:8 A5:4 F#5:4",
]);
/** The lull's piano line over Am - Em - C - B. */
const LULL_LINE = joinBars(["E6:8 C6:4 A5:4", "B5:8 G5:4 E5:4", "G5:6 E5:2 C6:8", "D#6:8 F#6:4 B5:4"]);
/** Where the rolling thunder hits (sixteenth steps of a two-bar pattern) and how hard: uneven, like far thunder. */
const THUNDER_STEPS = "x..g.o.g..x.g.gg ..o.g.....g.o.g.";
const THUNDER_FAR = "X............... ................";

const LEVEL = {rain: 0.45, wind: 0.35, thunder: 0.8, pad: 0.45, strings: 0.55, bass: 0.7, sub: 0.55, pluck: 0.5, lead: 0.7, brass: 0.6, keys: 0.55, kick: 0.8, snare: 0.55, toms: 0.6, fx: 0.55, reverb: 0.7, hugeReverb: 0.55, delay: 0.5, master: 0.8};
const DIP = 0.5;

const holds = (sets, vel) => slotNotes(sets, BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel}]);

export default function build() {
  const reverb = insert("Hall", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 8500}), createEffect("reverb", {decay: 4.5, predelay: 0.03, damping: 5000, mix: 1})], {volume: LEVEL.reverb});
  const huge = insert("Thunder hall", COLOR.fx, [createEffect("eq", {lowCut: 60, highCut: 3500}), createEffect("reverb", {decay: 10, predelay: 0.06, damping: 2500, mix: 1})], {volume: LEVEL.hugeReverb});
  const echo = insert("Echo", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.5, pingpong: true, tone: 3200, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay, sends: [[reverb, 0.3]]});
  const kickBus = insert("Kick", COLOR.thunder, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 60})], {volume: LEVEL.kick});
  const snareBus = insert("Snare", COLOR.thunder, [createEffect("eq", {lowCut: 160}), createEffect("compressor", {threshold: -16, ratio: 4, attack: 0.004, release: 0.12})], {volume: LEVEL.snare, sends: [[huge, 0.3]]});
  const tomBus = insert("Toms", COLOR.thunder, [createEffect("eq", {lowCut: 35, highCut: 2500}), createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.02, release: 0.2})], {volume: LEVEL.toms, sends: [[huge, 0.5], [reverb, 0.2]]});
  const thunderBus = insert("Thunder", COLOR.thunder, [createEffect("eq", {lowCut: 30, highCut: 700})], {volume: LEVEL.thunder, sends: [[huge, 0.7]]});
  const rainFilter = createEffect("filter", {filterType: "bandpass", cutoff: 5500, resonance: 0.6, lfoSync: "2/1", lfoDepth: 0.15});
  const rainBus = insert("Rain", COLOR.rain, [createEffect("eq", {lowCut: 1200, highCut: 14000}), rainFilter], {volume: LEVEL.rain, pan: 0, sends: [[reverb, 0.12]]});
  const windFilter = createEffect("filter", {filterType: "bandpass", cutoff: 700, resonance: 2, lfoSync: "2/1", lfoDepth: 1});
  const windBus = insert("Wind", COLOR.wind, [createEffect("eq", {lowCut: 150, highCut: 5000}), windFilter], {volume: LEVEL.wind, sends: [[reverb, 0.35]]});
  const pump = (threshold = -30) => createEffect("compressor", {threshold, ratio: 4, attack: 0.004, release: 0.2, knee: 4, sidechain: kickBus.id});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 1, lfoSync: "2/1", lfoDepth: 0.4});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 100}), padFilter, createEffect("chorus", {rate: 0.18, depth: 7, mix: 0.4}), pump(-34)], {volume: LEVEL.pad, sends: [[reverb, 0.4]]});
  const stringsBus = insert("Strings", COLOR.strings, [createEffect("eq", {lowCut: 160}), createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.01, release: 0.12})], {volume: LEVEL.strings, sends: [[reverb, 0.3]]});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30}), createEffect("distortion", {mode: "soft", drive: 0.25, mix: 0.35}), pump(-26)], {volume: LEVEL.bass});
  const subBus = insert("Sub", COLOR.bass, [createEffect("eq", {lowCut: 26, highCut: 160}), pump(-28)], {volume: LEVEL.sub});
  const pluckBus = insert("Plucks", COLOR.pluck, [createEffect("eq", {lowCut: 300}), pump(-36)], {volume: LEVEL.pluck, pan: 0.2, sends: [[echo, 0.5], [reverb, 0.3]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 250}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.2})], {volume: LEVEL.lead, sends: [[echo, 0.25], [reverb, 0.45]]});
  const brassBus = insert("Brass", COLOR.brass, [createEffect("eq", {lowCut: 150}), createEffect("distortion", {mode: "soft", drive: 0.25, mix: 0.3})], {volume: LEVEL.brass, sends: [[reverb, 0.35]]});
  const keysBus = insert("Keys", COLOR.keys, [createEffect("eq", {lowCut: 160, highCut: 6500}), createEffect("chorus", {rate: 0.4, depth: 5, mix: 0.35})], {volume: LEVEL.keys, pan: -0.15, sends: [[reverb, 0.45], [echo, 0.2]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 60})], {volume: LEVEL.fx, sends: [[huge, 0.4], [reverb, 0.3]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master, {threshold: -24, ratio: 2, makeup: 9});
  const mixer = [master, kickBus, snareBus, tomBus, thunderBus, rainBus, windBus, padBus, stringsBus, bassBus, subBus, pluckBus, leadBus, brassBus, keysBus, fxBus, reverb, huge, echo];

  const synth = (name, params, bus) => createChannel(name, "synth", params, {color: bus.color, mixer: bus.id});
  const fm = (name, params, bus) => createChannel(name, "fm", params, {color: bus.color, mixer: bus.id});
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const surge = (name, preset, bus, params = {}) => createChannel(name, "websurge", {patch: `Factory/${preset}`, octave: 0, gain: 0.8, ...params}, {color: bus.color, mixer: bus.id});
  const rain = synth("Rain", {wave1: "triangle", wave2: "sine", oscMix: 0, noise: 1, filterType: "highpass", cutoff: 2500, resonance: 0.5, filterEnv: 0, keyTrack: 0, aA: 2, aD: 1, aS: 1, aR: 3, lfoRate: 0.3, lfoCutoff: 0.2, gain: 0.7}, rainBus);
  const wind = synth("Wind", {wave1: "triangle", wave2: "sine", oscMix: 0.3, noise: 0.7, filterType: "bandpass", cutoff: 800, resonance: 3, filterEnv: 3, keyTrack: 0.3, fA: 2.5, fD: 1, fS: 0.5, fR: 1.5, aA: 1.5, aD: 1, aS: 0.9, aR: 1.5, lfoRate: 0.15, lfoCutoff: 0.8, gain: 0.5}, windBus);
  const pad = synth("Dark pad", {wave1: "saw", wave2: "saw", osc2Detune: 12, unison: 5, spread: 28, cutoff: 1100, resonance: 1.5, filterEnv: 1, fA: 2, fD: 2, fS: 0.5, aA: 1.5, aD: 1, aS: 0.9, aR: 2.5, lfoRate: 0.15, lfoCutoff: 0.6, gain: 0.26}, padBus);
  const strings = synth("Strings", {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 5, spread: 18, cutoff: 2400, resonance: 0.7, filterEnv: 0, keyTrack: 0.5, aA: 0.35, aD: 0.5, aS: 0.9, aR: 0.6, lfoRate: 5.5, lfoPitch: 4, gain: 0.28}, stringsBus);
  const ostinato = synth("Ostinato", {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 3, spread: 15, cutoff: 1600, resonance: 1, filterEnv: 2, keyTrack: 0.5, fD: 0.09, fS: 0.35, aA: 0.004, aD: 0.1, aS: 0.2, aR: 0.05, gain: 0.3}, stringsBus);
  const bass = synth("Bass", {wave1: "saw", wave2: "square", oscMix: 0.3, sub: 0.4, cutoff: 600, resonance: 2, filterEnv: 1.8, keyTrack: 0.3, fD: 0.14, fS: 0.3, aA: 0.004, aD: 0.2, aS: 0.8, aR: 0.06, mono: true, gain: 0.5}, bassBus);
  const sub = synth("Sub", {wave1: "sine", wave2: "sine", oscMix: 0, cutoff: 300, resonance: 0, aA: 0.01, aD: 0.3, aS: 1, aR: 0.08, mono: true, gain: 0.55}, subBus);
  const pluck = fm("Tine pluck", {algorithm: "pair", ratio1: 1, ratio2: 7, ratio3: 3, index2: 2, index3: 1.2, mA: 0.001, mD: 0.12, mS: 0, mR: 0.1, aA: 0.001, aD: 0.5, aS: 0, aR: 0.2, gain: 0.4}, pluckBus);
  const flute = surge("Low flute", "Winds/Dreamy Flute", leadBus, {gain: 1, octave: -1});
  const brassLead = synth("Brass lead", {wave1: "saw", wave2: "saw", osc2Detune: 6, unison: 3, spread: 15, cutoff: 1100, resonance: 1.5, filterEnv: 3, keyTrack: 0.6, fA: 0.06, fD: 0.3, fS: 0.65, fR: 0.2, aA: 0.07, aD: 0.2, aS: 0.85, aR: 0.25, lfoRate: 5, lfoPitch: 10, mono: true, glide: 0.02, gain: 0.4}, brassBus);
  const brassSwell = synth("Brass swell", {wave1: "saw", wave2: "saw", osc2Detune: 6, unison: 3, spread: 15, cutoff: 700, resonance: 1.5, filterEnv: 3, fA: 0.5, fD: 0.8, fS: 0.7, fR: 0.4, aA: 0.35, aD: 0.4, aS: 0.85, aR: 0.5, lfoRate: 5, lfoPitch: 5, gain: 0.3}, brassBus);
  const choir = surge("Choir", "Pads/Retro Choir", brassBus, {gain: 0.7});
  const keys = fm("Electric piano", {algorithm: "parallel", ratio1: 1, ratio2: 14, ratio3: 1, index2: 1.2, index3: 1.5, feedback: 0, mA: 0.001, mD: 0.25, mS: 0.1, mR: 0.2, aA: 0.002, aD: 1.4, aS: 0.15, aR: 0.35, gain: 0.45}, keysBus);
  const kick = drum("Kick", "kick-deep", kickBus), snare = drum("Snare", "snare-fat", snareBus), clap = drum("Clap", "clap", snareBus, {gain: 0.5});
  const tomLow = drum("Thunder tom", "tom-low", tomBus, {tune: -9}), tomMid = drum("Tom mid", "tom-mid", tomBus, {tune: -5});
  const boom = drum("Thunder", "impact", thunderBus, {tune: -8, cutoff: 600});
  const impact = drum("Impact", "impact", fxBus), crash = drum("Crash", "crash", fxBus), riser = drum("Riser", "riser", fxBus), reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const channels = [kick, snare, clap, tomLow, tomMid, boom, impact, crash, riser, reverseCrash, rain, wind, pad, strings, ostinato, bass, sub, pluck, flute, brassLead, brassSwell, choir, keys];

  let seed = 0;
  const loose = (notes, vel = 0.05) => humanize(notes, {seed: ++seed, vel, timing: DRIFT});
  const set = (name, prog, roots) => {
    const bars = roots.length;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const eighths = withSemis(hits("x.x.x.x.x.x.x.x.", {dur: STEP * 1.5}), [0, 0, 12, 0, 0, 0, 12, 0]);
    return {
      pad: part("Pad", COLOR.pad, pad, loose(holds(voiceLead(prog, PAD_CENTER), 0.7))),
      strings: part("Strings", COLOR.strings, strings, loose(holds(voiceLead(prog, STRINGS_CENTER), 0.7))),
      choir: part("Choir", COLOR.brass, choir, loose(holds(voiceLead(prog, CHOIR_CENTER), 0.7))),
      brass: part("Brass chords", COLOR.brass, brassSwell, loose(holds(voiceLead(prog, pitch("G4")), 0.8))),
      pulse: part("Pulse bass", COLOR.bass, bass, loose(slotNotes(roots, BAR, eighths))),
      sub: part("Sub", COLOR.bass, sub, slotNotes(roots, BAR, [{tick: 0, dur: BAR - STEP, vel: 0.85}])),
      arp: part("Arpeggio", COLOR.pluck, pluck, loose(arpeggio(voiceLead(prog, ARP_CENTER), BAR, {stepTicks: STEP, order: [0, 1, 2, 1, 2, 1, 0, 2], octaves: 2, vel: 0.55, gate: 0.7}))),
      ostinato: part("Ostinato", COLOR.strings, ostinato, loose(slotNotes(roots.map(root => root + 12), BAR, withSemis(hits("xooxooxooxooxoxo", {dur: 14}), [0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 7, 12, 7])))),
      keys: part("Keys", COLOR.keys, keys, loose(slotNotes(voiceLead(prog, KEYS_CENTER), BAR, hits("x.....x...x.....", {dur: 5 * STEP}).map(note => ({...note, vel: note.vel * 0.7}))))),
    };
  };
  const SA = set("A", PROG_A, ROOTS_A), SB = set("B", PROG_B, ROOTS_B), SP = set("peak", PROG_PEAK, ROOTS_PEAK), SL = set("lull", PROG_LULL, ROOTS_LULL);

  const tune = (name, channel, text, vel, semis = 0) => pattern(name, 8, COLOR.lead, [[channel, loose(transpose(melody(text, {gate: 0.97, vel}), semis))]]);
  const fluteTune = tune("Low flute tune", flute, TUNE, 0.75), brassTune = tune("Brass tune", brassLead, TUNE, 0.8, 12), fluteHigh = tune("Flute tune (octave)", flute, TUNE, 0.55, 12);
  const lullKeys = pattern("Lull piano", 4, COLOR.keys, [[keys, loose(melody(LULL_LINE, {gate: 1.05, vel: 0.55}))]]);

  // Rain, wind, and the sounds of thunder
  const longNote = (name, channel, bars, names, vel, color) => pattern(name, bars, color, [[channel, names.map(each => ({tick: 0, dur: bars * BAR, vel, pitch: pitch(each)}))]]);
  const rainBed = longNote("Rain", rain, 4, ["C5"], 0.8, COLOR.rain), windBed = longNote("Wind", wind, 8, ["E4", "B4"], 0.65, COLOR.wind);
  const thunder = pattern("Thunder (rolling)", 2, COLOR.thunder, [[tomLow, humanize(hits(THUNDER_STEPS), {seed: 90, vel: 0.15, timing: 6})], [boom, hits(".x.............. ................", {offset: 0})]]);
  const thunderFar = pattern("Thunder (far)", 2, COLOR.thunder, [[boom, hits(THUNDER_FAR)], [tomLow, scaleVel(hits("..x.g.o.g....... ................"), 0.6)]]);
  const flash = pattern("Flash", 1, COLOR.fx, [[crash, scaleVel(hits("X"), 0.8)], [impact, hits("X")], [boom, hits("X")]]);
  const kit = (name, parts) => pattern(name, 1, COLOR.thunder, parts.map(([channel, steps, amount = 0.06]) => [channel, humanize(hits(steps), {seed: steps.length + name.length, vel: amount, timing: 1})]));
  const beatB = kit("Beat B", [[kick, "x.....x...x....."], [snare, "........x......."], [tomMid, "..............g."]]);
  const beatPeak = kit("Beat peak", [[kick, "x...x..x..x.x..."], [snare, "....x.......x..."], [clap, "....x.......x..."], [tomLow, "X..x..x.....x..x"]]);
  const heart = kit("Heartbeat", [[tomLow, "X.....x........."]]);
  const roll = pattern("Snare roll", 2, COLOR.thunder, [[snare, snareRoll(2)]]);
  const rise = pattern("Riser", 2, COLOR.fx, [[riser, hits("x")], [reverseCrash, hits("x", {offset: Math.round(2 * BAR - 2 * BEAT * BPM / 60)})]]);

  const padCutoff = param(padBus, "cutoff", padFilter), rainVolume = param(rainBus, "volume"), windVolume = param(windBus, "volume");
  const auto = {
    rainIn: automation("Rain swells", COLOR.auto, rainVolume, [[0, LEVEL.rain * DIP], [INTRO * BAR, LEVEL.rain]]),
    rainOut: automation("Rain fades", COLOR.auto, rainVolume, [[0, LEVEL.rain], [RETURN * BAR, LEVEL.rain * DIP]]),
    rainPeak: automation("Rain heavy", COLOR.auto, rainVolume, [[0, LEVEL.rain], [PEAK * BAR / 2, LEVEL.rain * 1.4], [PEAK * BAR, LEVEL.rain]]),
    windIn: automation("Wind swells", COLOR.auto, windVolume, [[0, LEVEL.wind * DIP], [INTRO * BAR, LEVEL.wind]]),
    windOut: automation("Wind fades", COLOR.auto, windVolume, [[0, LEVEL.wind], [RETURN * BAR, LEVEL.wind * DIP]]),
    padOpen: automation("Pad filter opens", COLOR.auto, padCutoff, [[0, 400], [INTRO * BAR, 20000]]),
    padClose: automation("Pad filter closes", COLOR.auto, padCutoff, [[0, 20000], [RETURN * BAR, 400]]),
    hallLull: automation("Hall swells", COLOR.auto, param(reverb, "volume"), [[0, LEVEL.reverb], [LULL * BAR / 2, LEVEL.reverb * 1.5], [LULL * BAR, LEVEL.reverb]]),
  };
  const rows = [["Kit", "thunder"], ["Fills", "thunder"], ["Thunder", "thunder"], ["Rain", "rain"], ["Wind", "wind"], ["Pad", "pad"], ["Strings", "strings"], ["Ostinato", "strings"], ["Bass", "bass"], ["Sub", "bass"], ["Arpeggio", "pluck"],
    ["Tune", "lead"], ["Brass", "brass"], ["Choir", "brass"], ["Keys", "keys"], ["FX", "fx"], ["Rain volume", "auto"], ["Wind volume", "auto"], ["Pad filter", "auto"], ["Hall volume", "auto"]].map(([name, color]) => ({name, color: COLOR[color]}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {Rain: rainBed, Wind: windBed, Pad: SA.pad, Thunder: [rest(2), thunderFar, rest(4)], Kit: [heart], "Rain volume": auto.rainIn, "Wind volume": auto.windIn, "Pad filter": auto.padOpen}},
    {name: "A", bars: A, play: {Rain: rainBed, Wind: windBed, Pad: SA.pad, Sub: SA.sub, Bass: SA.pulse, Arpeggio: SA.arp, Thunder: [rest(4), thunder, rest(6)], Kit: [rest(8), place(heart, 4)], Ostinato: [rest(8), place(SA.ostinato, 4)], FX: [flash, rest(11)]}},
    {name: "B", bars: B, play: {Rain: rainBed, Wind: windBed, Pad: SB.pad, Sub: SB.sub, Bass: SB.pulse, Arpeggio: SB.arp, Strings: SB.strings, Ostinato: SB.ostinato, Kit: beatB, Tune: [fluteTune, place(fluteHigh, 4)], Thunder: [rest(8), thunder, rest(2)],
      Fills: [rest(10), roll], FX: [rest(10), rise]}},
    {name: "Peak", bars: PEAK, play: {Rain: rainBed, Wind: windBed, Pad: SP.pad, Sub: SP.sub, Bass: SP.pulse, Arpeggio: SP.arp, Strings: SP.strings, Ostinato: SP.ostinato, Kit: beatPeak, Tune: [fluteTune, place(fluteHigh, 4)], Brass: [brassTune], Choir: SP.choir,
      "Rain volume": auto.rainPeak, Thunder: [thunder, rest(2), thunder, rest(2), thunder], FX: [flash, rest(7), flash, rest(3)]}},
    {name: "Lull", bars: LULL, play: {Rain: rainBed, Wind: windBed, Pad: SL.pad, Strings: [rest(4), SL.strings], Keys: lullKeys, Sub: [rest(4), SL.sub], Thunder: [thunderFar, rest(6)], "Hall volume": auto.hallLull}},
    {name: "Return", bars: RETURN, play: {Rain: rainBed, Wind: windBed, Pad: SA.pad, Thunder: [rest(5), thunderFar, rest(1)], Kit: [rest(4), place(heart, 4)], "Rain volume": auto.rainOut, "Wind volume": auto.windOut, "Pad filter": auto.padClose}},
  ];
  return buildProject({name: NAME, bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
