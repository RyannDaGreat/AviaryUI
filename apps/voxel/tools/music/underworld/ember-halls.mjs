/**
 * "Ember Halls": underworld music in C minor at 76 BPM. A sub drone, a swelling choir and crackling embers open it; a heartbeat of kick and
 * tom, a distorted chugging bass and anvil hits (a cowbell tuned far down) make the verse; a staccato ostinato climbs behind a snare
 * and brass stabs; the theme is a low brass line over the choir with rolling toms; a break leaves drone, anvils and a high glass pad;
 * the last pass puts everything together; the outro returns to the drone and embers so the loop flows into its head.
 *
 * Harmony (one chord per bar): Cm - Db - Bb - G (i - bII - VII - V, the G major from harmonic minor), all song; break: Ab - Bb - Cm - G.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {createChannel, createEffect, PALETTE} from "../../../../beats/src/model/project.js";
import {
  BAR, BEAT, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, withSemis, humanize, crescendo, transpose, scaleVel, window_, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "../../../../beats/src/demos/compose.js";

export const BPM = 76;
export const NAME = "Ember Halls";
/** Section lengths in bars. */
const INTRO = 4, VERSE = 8, BUILD = 8, THEME = 8, BREAK = 8, FINAL = 8, OUTRO = 4;
const PAD_OVERLAP = STEP, DRIFT = 2, STACCATO = 14;
const COLOR = {drums: PALETTE[0], anvil: PALETTE[1], bass: PALETTE[6], ostinato: PALETTE[4], brass: PALETTE[8], choir: PALETTE[7], pad: PALETTE[5], glass: PALETTE[3], ember: PALETTE[2], fx: PALETTE[9], auto: PALETTE[2]};

const chords = list => list.map(([root, quality]) => chord(root, quality));
const PROG = chords([["C4", "min"], ["Db4", "maj"], ["Bb3", "maj"], ["G3", "maj"]]), ROOTS = ["C3", "Db3", "Bb2", "G2"].map(pitch);
const PROG_BREAK = chords([["Ab3", "maj"], ["Bb3", "maj"], ["C4", "min"], ["G3", "maj"]]), ROOTS_BREAK = ["Ab2", "Bb2", "C3", "G2"].map(pitch);
const CHOIR_CENTER = pitch("G4"), PAD_CENTER = pitch("D5"), BRASS_CENTER = pitch("Eb4"), GLASS_CENTER = pitch("G6");

/** The low brass theme over Cm - Db - Bb - G, twice; one text per bar in sixteenths. */
const THEME_LINE = joinBars([
  "G5:6 Ab5:2 G5:4 Eb5:4", "F5:6 Ab5:2 Db6:8", "D6:6 C6:2 Bb5:4 G5:4", "B5:8 D6:4 G5:4",
  "Eb6:4 D6:4 C6:4 G5:4", "Ab5:4 C6:4 Db6:8", "F6:6 Eb6:2 D6:4 Bb5:4", "G5:2 A5:2 B5:2 D6:2 G6:8",
]);
/** The glass motif of the break, over Ab - Bb - Cm - G. */
const GLASS_LINE = joinBars(["Eb6:8 C6:8", "D6:8 Bb5:8", "G5:8 Eb6:8", "D6:12 B5:4"]);

const LEVEL = {kick: 0.85, drums: 0.6, anvil: 0.55, snare: 0.6, bass: 0.7, sub: 0.6, ostinato: 0.6, brass: 0.65, choir: 0.6, pad: 0.45, glass: 0.4, ember: 0.35, fx: 0.55, reverb: 0.7, delay: 0.35, master: 0.8};
const DIP = 0.5, CLOSED = 350, OPEN = 20000;

const holds = (sets, vel, bars = 1) => slotNotes(sets, bars * BAR, [{tick: 0, dur: bars * BAR + PAD_OVERLAP, vel}]);

export default function build() {
  const reverb = insert("Hall", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 8500}), createEffect("reverb", {decay: 6, predelay: 0.04, damping: 4500, mix: 1})], {volume: LEVEL.reverb});
  const echo = insert("Echo", COLOR.fx, [createEffect("delay", {time: "1/4d", feedback: 0.45, pingpong: true, tone: 3000, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay, sends: [[reverb, 0.3]]});
  const kickBus = insert("Kick", COLOR.drums, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 60, midGain: -3, midFreq: 350})], {volume: LEVEL.kick});
  const pump = (threshold = -30) => createEffect("compressor", {threshold, ratio: 5, attack: 0.004, release: 0.2, knee: 4, sidechain: kickBus.id});
  const drumBus = insert("Drums", COLOR.drums, [createEffect("eq", {lowCut: 35, lowGain: 2, lowFreq: 80}), createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.015, release: 0.2, knee: 6})], {volume: LEVEL.drums, sends: [[reverb, 0.3]]});
  const anvilBus = insert("Anvil", COLOR.anvil, [createEffect("eq", {lowCut: 120, highCut: 7000}), createEffect("distortion", {mode: "hard", drive: 0.4, tone: 5000, mix: 0.5})], {volume: LEVEL.anvil, pan: -0.15, sends: [[reverb, 0.5], [echo, 0.25]]});
  const snareBus = insert("Snare", COLOR.drums, [createEffect("eq", {lowCut: 150}), createEffect("compressor", {threshold: -16, ratio: 4, attack: 0.004, release: 0.12})], {volume: LEVEL.snare, sends: [[reverb, 0.35]]});
  const bassFilter = createEffect("filter", {filterType: "lowpass", cutoff: 1500, resonance: 3, lfoSync: "1/8", lfoDepth: 0.3, mix: 1});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30}), bassFilter, createEffect("distortion", {mode: "hard", drive: 0.45, tone: 5000, mix: 0.5}), pump(-26)], {volume: LEVEL.bass});
  const subBus = insert("Sub", COLOR.bass, [createEffect("eq", {lowCut: 26, highCut: 160}), pump(-28)], {volume: LEVEL.sub});
  const ostinatoFilter = createEffect("filter", {filterType: "lowpass", cutoff: OPEN, resonance: 2});
  const ostinatoBus = insert("Ostinato", COLOR.ostinato, [createEffect("eq", {lowCut: 120}), ostinatoFilter, createEffect("compressor", {threshold: -26, ratio: 3, attack: 0.005, release: 0.1})], {volume: LEVEL.ostinato, sends: [[echo, 0.15], [reverb, 0.2]]});
  const brassBus = insert("Brass", COLOR.brass, [createEffect("eq", {lowCut: 120}), createEffect("distortion", {mode: "soft", drive: 0.3, mix: 0.35}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.25})], {volume: LEVEL.brass, sends: [[reverb, 0.35], [echo, 0.1]]});
  const choirBus = insert("Choir", COLOR.choir, [createEffect("eq", {lowCut: 160}), createEffect("chorus", {rate: 0.2, depth: 6, mix: 0.3}), pump(-36)], {volume: LEVEL.choir, sends: [[reverb, 0.5]]});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: OPEN, resonance: 1.2, lfoSync: "2/1", lfoDepth: 0.4});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 100}), padFilter, createEffect("chorus", {rate: 0.15, depth: 7, mix: 0.4}), pump(-34)], {volume: LEVEL.pad, sends: [[reverb, 0.4]]});
  const glassBus = insert("Glass", COLOR.glass, [createEffect("eq", {lowCut: 400, highCut: 9000})], {volume: LEVEL.glass, pan: 0.2, sends: [[echo, 0.5], [reverb, 0.55]]});
  const emberBus = insert("Embers", COLOR.ember, [createEffect("eq", {lowCut: 1500, highCut: 12000}), createEffect("distortion", {mode: "crush", bits: 8, downsample: 2, mix: 0.3})], {volume: LEVEL.ember, pan: 0.1, sends: [[reverb, 0.3]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 40})], {volume: LEVEL.fx, sends: [[reverb, 0.35]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, drumBus, anvilBus, snareBus, bassBus, subBus, ostinatoBus, brassBus, choirBus, padBus, glassBus, emberBus, fxBus, reverb, echo];

  const synth = (name, params, bus) => createChannel(name, "synth", params, {color: bus.color, mixer: bus.id});
  const fm = (name, params, bus) => createChannel(name, "fm", params, {color: bus.color, mixer: bus.id});
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const surge = (name, preset, bus, params = {}) => createChannel(name, "websurge", {patch: `Factory/${preset}`, octave: 0, gain: 0.8, ...params}, {color: bus.color, mixer: bus.id});
  const choir = surge("Choir", "Pads/Retro Choir", choirBus, {gain: 0.85});
  const choirHigh = surge("Choir (high)", "Pads/Synth Choir MW O-Ah", choirBus, {gain: 0.6, octave: 1});
  const pad = synth("Dark pad", {wave1: "saw", wave2: "saw", osc2Detune: 12, unison: 5, spread: 28, cutoff: 1100, resonance: 1.5, filterEnv: 1, fA: 2, fD: 2, fS: 0.5, aA: 1.5, aD: 1, aS: 0.9, aR: 2.5, lfoRate: 0.12, lfoCutoff: 0.6, gain: 0.26}, padBus);
  const bass = synth("Chug bass", {wave1: "saw", wave2: "square", oscMix: 0.3, sub: 0.4, cutoff: 600, resonance: 2.5, filterEnv: 2, keyTrack: 0.3, fD: 0.1, fS: 0.2, aA: 0.003, aD: 0.18, aS: 0.7, aR: 0.05, mono: true, gain: 0.5}, bassBus);
  const sub = synth("Sub", {wave1: "sine", wave2: "sine", oscMix: 0, cutoff: 300, resonance: 0, aA: 0.01, aD: 0.3, aS: 1, aR: 0.08, mono: true, gain: 0.55}, subBus);
  const ostinato = synth("Ostinato", {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 3, spread: 15, cutoff: 1800, resonance: 1.5, filterEnv: 2, keyTrack: 0.5, fD: 0.09, fS: 0.35, aA: 0.004, aD: 0.1, aS: 0.2, aR: 0.05, gain: 0.32}, ostinatoBus);
  const brass = synth("Low brass", {wave1: "saw", wave2: "saw", osc2Detune: 6, unison: 3, spread: 15, cutoff: 900, resonance: 1.8, filterEnv: 3, keyTrack: 0.6, fA: 0.06, fD: 0.3, fS: 0.65, fR: 0.2, aA: 0.07, aD: 0.2, aS: 0.85, aR: 0.25, lfoRate: 5, lfoPitch: 8, mono: true, glide: 0.02, gain: 0.42}, brassBus);
  const stabs = synth("Brass stabs", {wave1: "saw", wave2: "saw", osc2Detune: 6, unison: 3, spread: 15, cutoff: 900, resonance: 2, filterEnv: 2.6, keyTrack: 0.5, fA: 0.04, fD: 0.2, fS: 0.5, fR: 0.12, aA: 0.03, aD: 0.2, aS: 0.5, aR: 0.2, gain: 0.35}, brassBus);
  const glass = fm("Glass bell", {algorithm: "parallel", ratio1: 1, ratio2: 3.5, ratio3: 5.2, index2: 3, index3: 1.5, mA: 0.001, mD: 1.2, mS: 0, mR: 1, aA: 0.001, aD: 2.5, aS: 0, aR: 1.5, gain: 0.4}, glassBus);
  const kick = drum("Kick", "kick-deep", kickBus), heart = drum("Heart tom", "tom-low", drumBus, {tune: -8}), tomMid = drum("Tom mid", "tom-mid", drumBus, {tune: -5});
  const snare = drum("Snare", "snare-fat", snareBus), anvil = drum("Anvil", "cowbell", anvilBus, {tune: -14}), wood = drum("Hollow", "perc-wood", anvilBus, {tune: -10, gain: 0.6});
  const embers = drum("Embers", "vinyl", emberBus), impact = drum("Impact", "impact", fxBus), crash = drum("Crash", "crash", fxBus), riser = drum("Riser", "riser", fxBus), reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const channels = [kick, heart, tomMid, snare, anvil, wood, embers, impact, crash, riser, reverseCrash, bass, sub, ostinato, brass, stabs, choir, choirHigh, pad, glass];

  let seed = 0;
  const loose = (notes, vel = 0.05) => humanize(notes, {seed: ++seed, vel, timing: DRIFT});
  const set = (name, prog, roots) => {
    const bars = roots.length;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    return {
      choir: part("Choir", COLOR.choir, choir, loose(holds(voiceLead(prog, CHOIR_CENTER), 0.7))),
      choirHigh: part("Choir high", COLOR.choir, choirHigh, loose(holds(voiceLead(prog, CHOIR_CENTER + 12), 0.6))),
      pad: part("Pad", COLOR.pad, pad, loose(holds(voiceLead(prog, PAD_CENTER), 0.65))),
      bass: part("Chug", COLOR.bass, bass, loose(slotNotes(roots, BAR, withSemis(hits("x.xx.x.xx.x.x.xx", {dur: STEP * 1.5}), [0, 0, 0, 0, 0, 0, 12, 0, 0, 0])))),
      bassHalf: part("Bass (half)", COLOR.bass, bass, loose(slotNotes(roots, BAR, [{tick: 0, dur: 6 * STEP, vel: 0.9}, {tick: 8 * STEP, dur: 5 * STEP, vel: 0.8}, {tick: 14 * STEP, dur: STEP, vel: 0.6, semis: 12}]))),
      sub: part("Sub", COLOR.bass, sub, slotNotes(roots, BAR, [{tick: 0, dur: BAR - STEP, vel: 0.85}])),
      ostinato: part("Ostinato", COLOR.ostinato, ostinato, loose(slotNotes(roots.map(root => root + 12), BAR, withSemis(hits("xooxooxooxooxoxo", {dur: STACCATO}), [0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 7, 12, 7])))),
      stabs: part("Brass stabs", COLOR.brass, stabs, loose(slotNotes(voiceLead(prog, BRASS_CENTER), BAR, [{tick: 0, dur: 36, vel: 0.9}, {tick: 6 * STEP, dur: 36, vel: 0.7}]))),
    };
  };
  const SM = set("main", PROG, ROOTS), SB = set("break", PROG_BREAK, ROOTS_BREAK);
  const theme = pattern("Low brass theme", 8, COLOR.brass, [[brass, loose(melody(THEME_LINE, {gate: 0.96, vel: 0.85}))]]);
  const themeHigh = pattern("Low brass theme (octave)", 8, COLOR.brass, [[brass, loose(transpose(melody(THEME_LINE, {gate: 0.96, vel: 0.6}), 12))]]);
  const glassMotif = pattern("Glass motif", 4, COLOR.glass, [[glass, loose(melody(GLASS_LINE, {gate: 0.97, vel: 0.6}))]]);
  const glassSparkle = pattern("Glass (high)", 4, COLOR.glass, [[glass, loose(voiceLead(PROG_BREAK, GLASS_CENTER).flatMap((tones, bar) => tones.slice(-2).map((tone, index) => ({tick: bar * BAR + index * 8 * STEP, dur: 8 * STEP, pitch: tone, vel: 0.35}))), 0.04)]]);

  const droneNotes = (name, channel, bars, names, vel, color) => pattern(name, bars, color, [[channel, names.map(each => ({tick: 0, dur: bars * BAR, vel, pitch: pitch(each)}))]]);
  const droneSub = droneNotes("Drone (sub)", sub, INTRO, ["C3"], 0.85, COLOR.bass), droneChoir = droneNotes("Drone choir", choir, INTRO, ["C4", "G4", "Eb5"], 0.6, COLOR.choir);
  const dronePad = droneNotes("Drone pad", pad, INTRO, ["C4", "G4"], 0.6, COLOR.pad);
  const kit = (name, bars, parts) => pattern(name, bars, COLOR.drums, parts.map(([channel, steps, amount = 0.06]) => [channel, humanize(hits(steps), {seed: steps.length + name.length, vel: amount, timing: 1})]));
  const heartbeat = kit("Heartbeat", 1, [[kick, "x.....x........."], [heart, "..........x....."]]);
  const verseBeat = kit("Beat (verse)", 2, [[kick, "x.....x...x..... x..x..x.........", 0.04], [heart, "........x....... ............x...", 0.05], [snare, "........x....... ........x......."], [wood, "..............g. ......g......g.."]]);
  const themeBeat = kit("Beat (theme)", 2, [[kick, "x..x..x.x..x..x. x..x..x.x...x...", 0.04], [snare, "........x....... ........x.....x.", 0.05], [heart, "X.......x....... X.....x.x.......", 0.05], [tomMid, "..............g. ..............x."]]);
  const anvilHits = kit("Anvil hits", 2, [[anvil, "........x....... ........x...x..."]]);
  const anvilSparse = kit("Anvil (sparse)", 4, [[anvil, "x...............................................................", 0.02]]);
  const hit = pattern("Hit", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("X")]]);
  const hitSoft = pattern("Impact", 1, COLOR.fx, [[impact, scaleVel(hits("X"), 0.7)]]);
  const rise = (name, bars) => ({
    snare: pattern(`${name}: snare roll`, bars, COLOR.drums, [[snare, snareRoll(Math.min(bars, 4))]]),
    fx: pattern(`${name}: riser`, bars, COLOR.fx, [[riser, hits("x", {offset: Math.round(bars * BAR - 4 * BEAT * BPM / 60)})], [reverseCrash, hits("x", {offset: Math.round(bars * BAR - 2 * BEAT * BPM / 60)})]]),
    ostinato: pattern(`${name}: ostinato`, bars, COLOR.ostinato, [[ostinato, loose(window_(crescendo(slotNotes(ROOTS.map(root => root + 12), BAR, withSemis(hits("xooxooxooxooxoxo", {dur: STACCATO}), [0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 7, 12, 7])), 0.6, 1.1), 0, bars * BAR - BEAT))]]),
  });
  const buildRise = rise("Build", 4), breakRise = rise("Break", 4);
  const crackle = pattern("Embers", 1, COLOR.ember, [[embers, hits("x")]]);

  const ostinatoCutoff = param(ostinatoBus, "cutoff", ostinatoFilter), padCutoff = param(padBus, "cutoff", padFilter), choirVolume = param(choirBus, "volume"), emberVolume = param(emberBus, "volume");
  const auto = {
    choirIn: automation("Choir swells", COLOR.auto, choirVolume, [[0, LEVEL.choir * DIP], [INTRO * BAR, LEVEL.choir]]),
    choirOut: automation("Choir fades", COLOR.auto, choirVolume, [[0, LEVEL.choir], [OUTRO * BAR, LEVEL.choir * DIP]]),
    emberIn: automation("Embers rise", COLOR.auto, emberVolume, [[0, LEVEL.ember * DIP], [INTRO * BAR, LEVEL.ember]]),
    emberOut: automation("Embers fade", COLOR.auto, emberVolume, [[0, LEVEL.ember], [OUTRO * BAR, LEVEL.ember * DIP]]),
    ostinatoOpen: automation("Ostinato filter opens", COLOR.auto, ostinatoCutoff, [[0, CLOSED], [BUILD * BAR, OPEN]]),
    padOpen: automation("Pad filter opens", COLOR.auto, padCutoff, [[0, CLOSED], [INTRO * BAR, OPEN]]),
    padClose: automation("Pad filter closes", COLOR.auto, padCutoff, [[0, OPEN], [OUTRO * BAR, CLOSED]]),
    hallBreak: automation("Hall swells", COLOR.auto, param(reverb, "volume"), [[0, LEVEL.reverb], [BREAK * BAR / 2, LEVEL.reverb * 1.5], [BREAK * BAR, LEVEL.reverb]]),
  };
  const rows = [["Drums", "drums"], ["Anvil", "anvil"], ["Fills", "drums"], ["Embers", "ember"], ["Bass", "bass"], ["Sub", "bass"], ["Ostinato", "ostinato"], ["Brass theme", "brass"], ["Brass stabs", "brass"], ["Choir", "choir"], ["Choir high", "choir"],
    ["Pad", "pad"], ["Glass", "glass"], ["FX", "fx"], ["Choir volume", "auto"], ["Ember volume", "auto"], ["Ostinato filter", "auto"], ["Pad filter", "auto"], ["Hall volume", "auto"]].map(([name, color]) => ({name, color: COLOR[color]}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {Sub: droneSub, Choir: droneChoir, Pad: dronePad, Embers: crackle, Drums: heartbeat, Anvil: [anvilSparse], "Choir volume": auto.choirIn, "Ember volume": auto.emberIn, "Pad filter": auto.padOpen}},
    {name: "Verse", bars: VERSE, play: {Drums: verseBeat, Bass: SM.bassHalf, Sub: SM.sub, Choir: SM.choir, Pad: SM.pad, Anvil: anvilHits, Embers: crackle, FX: [hit]}},
    {name: "Build", bars: BUILD, play: {Drums: verseBeat, Bass: SM.bass, Sub: SM.sub, Choir: SM.choir, Pad: SM.pad, Anvil: anvilHits, Ostinato: [place(SM.ostinato, 4), buildRise.ostinato], "Ostinato filter": auto.ostinatoOpen,
      "Brass stabs": [rest(4), place(SM.stabs, 4)], Fills: [rest(4), buildRise.snare], FX: [rest(4), buildRise.fx]}},
    {name: "Theme", bars: THEME, play: {Drums: themeBeat, Bass: SM.bass, Sub: SM.sub, Choir: SM.choir, "Choir high": SM.choirHigh, Pad: SM.pad, Ostinato: SM.ostinato, "Brass theme": theme, "Brass stabs": SM.stabs, Anvil: anvilHits, FX: [hit, rest(3), hitSoft, rest(3)]}},
    {name: "Break", bars: BREAK, play: {Sub: SB.sub, Choir: SB.choir, "Choir high": SB.choirHigh, Pad: SB.pad, Glass: [glassMotif, glassSparkle], Anvil: anvilSparse, Drums: [rest(4), place(heartbeat, 4)], Fills: [rest(4), breakRise.snare], FX: [rest(4), breakRise.fx], "Hall volume": auto.hallBreak,
      Embers: crackle}},
    {name: "Final", bars: FINAL, play: {Drums: themeBeat, Bass: SM.bass, Sub: SM.sub, Choir: SM.choir, "Choir high": SM.choirHigh, Pad: SM.pad, Ostinato: SM.ostinato, "Brass theme": [theme], "Brass stabs": SM.stabs, Anvil: anvilHits, Glass: [glassSparkle, glassSparkle],
      FX: [hit, rest(3), hit, rest(3)]}},
    {name: "Outro", bars: OUTRO, play: {Sub: droneSub, Choir: droneChoir, Pad: dronePad, Embers: crackle, Drums: heartbeat, "Choir volume": auto.choirOut, "Ember volume": auto.emberOut, "Pad filter": auto.padClose}},
  ];
  return buildProject({name: NAME, bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
