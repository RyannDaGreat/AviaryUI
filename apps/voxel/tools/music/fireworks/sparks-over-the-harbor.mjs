/**
 * "Sparks Over the Harbor": festival music for fireworks in G major at 112 BPM. A plucked arpeggio and sparkles open it; a light verse
 * with bass and bells, a snare roll and riser launch the chorus: four on the floor, claps, pumping supersaw chords, a supersaw lead and a
 * deep boom (an impact and a low tom) on the downbeat. The second verse adds bells, the break leaves pad, glass and glitter before a
 * rising build, and the last choruses double the lead an octave up. The outro lands on the opening arpeggio so the loop flows into its head.
 *
 * Harmony (one chord per bar): verse G - D - Em - C; pre-chorus Am - C - D - D; chorus C - G - D - Em, twice; break Em - C - G - D.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {createChannel, createEffect, PALETTE} from "../../../../beats/src/model/project.js";
import {
  BAR, BEAT, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, withSemis, humanize, crescendo, transpose, scaleVel, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "../../../../beats/src/demos/compose.js";

export const BPM = 112;
export const NAME = "Sparks Over the Harbor";
/** Section lengths in bars. */
const INTRO = 4, VERSE = 8, PRE = 4, CHORUS = 8, BREAK = 8, BUILD = 4, OUTRO = 4;
/** Seconds of the riser and the reverse crash: started to end on the next downbeat. */
const RISER_SECONDS = 4, REVERSE_CRASH_SECONDS = 2;
const TICKS_PER_SECOND = BEAT * BPM / 60;
const PAD_OVERLAP = STEP, DRIFT = 3;
const COLOR = {kick: PALETTE[0], clap: PALETTE[1], hats: PALETTE[2], fx: PALETTE[9], bass: PALETTE[6], chords: PALETTE[7], pad: PALETTE[5], lead: PALETTE[8], pluck: PALETTE[4], bell: PALETTE[3], auto: PALETTE[1]};

const chords = list => list.map(([root, quality]) => chord(root, quality));
const VERSE_CHORDS = chords([["G4", "maj"], ["D4", "maj"], ["E4", "min"], ["C4", "maj"]]), VERSE_ROOTS = ["G2", "D3", "E3", "C3"].map(pitch);
const PRE_CHORDS = chords([["A3", "min"], ["C4", "maj"], ["D4", "maj"], ["D4", "maj"]]), PRE_ROOTS = ["A2", "C3", "D3", "D3"].map(pitch);
const CHORUS_CHORDS = chords([["C4", "maj"], ["G3", "maj"], ["D4", "maj"], ["E4", "min"]]), CHORUS_ROOTS = ["C3", "G2", "D3", "E3"].map(pitch);
const BREAK_CHORDS = chords([["E4", "min"], ["C4", "maj"], ["G3", "maj"], ["D4", "maj"]]), BREAK_ROOTS = ["E3", "C3", "G2", "D3"].map(pitch);
const STAB_CENTER = pitch("D5"), PAD_CENTER = pitch("B4"), ARP_CENTER = pitch("D6");

/** The verse tune over G - D - Em - C, and its second ending. */
const VERSE_LINE = ["B5:4 D6:4 G6:4 F#6:4", "A5:4 D6:4 F#6:8", "G5:4 B5:4 E6:8"];
const VERSE_END_A = "E6:6 D6:2 C6:8", VERSE_END_B = "E6:4 D6:4 G6:8";
const PRE_LINE = joinBars(["C6:4 E6:4 A6:8", "E6:4 G6:4 C7:8", "D6:4 F#6:4 A6:4 D7:4", "A6:12 -:4"]);
/** The chorus tune over C - G - D - Em, twice. */
const CHORUS_LINE = joinBars([
  "E6:4 G6:4 C7:8", "D6:4 G6:4 B6:8", "A6:6 F#6:2 D6:8", "G6:4 E6:4 B5:8",
  "E6:4 G6:4 C7:4 D7:4", "B6:6 G6:2 D7:8", "A6:4 D7:4 F#7:8", "E7:8 B6:4 G6:4",
]);
/** The break's bell line over Em - C - G - D, twice (the second time higher). */
const BREAK_LINE = joinBars(["E6:8 B5:8", "C6:8 G5:8", "D6:8 B5:8", "A5:8 F#5:8", "G6:8 E6:8", "E6:8 C6:8", "B5:8 D6:8", "F#6:12 -:4"]);

const LEVEL = {kick: 0.85, clap: 0.55, hats: 0.4, perc: 0.35, bass: 0.65, chords: 0.5, pad: 0.4, lead: 0.5, pluck: 0.45, bell: 0.55, boom: 0.8, fx: 0.55, sparkle: 0.5, reverb: 0.6, delay: 0.45, master: 0.8};
const DIP = 0.4, CLOSED = 400, OPEN = 20000;

/** Pure function. The tick where a sample of `seconds` length must start to end exactly `bars` bars after a pattern's start. */
const endingAt = (bars, seconds) => Math.round(bars * BAR - seconds * TICKS_PER_SECOND);
const holds = (sets, vel) => slotNotes(sets, BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel}]);

export default function build() {
  const reverb = insert("Hall", COLOR.fx, [createEffect("eq", {lowCut: 300, highCut: 9000}), createEffect("reverb", {decay: 3.5, predelay: 0.03, damping: 6500, mix: 1})], {volume: LEVEL.reverb});
  const echo = insert("Echo", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.45, pingpong: true, tone: 4500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay, sends: [[reverb, 0.2]]});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 1.5, lowFreq: 60, midGain: -3, midFreq: 400})], {volume: LEVEL.kick});
  const clapBus = insert("Clap", COLOR.clap, [createEffect("eq", {lowCut: 250})], {volume: LEVEL.clap, sends: [[reverb, 0.3]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 700, highGain: 1})], {volume: LEVEL.hats, pan: 0.15, sends: [[reverb, 0.06]]});
  const percBus = insert("Percussion", COLOR.hats, [createEffect("eq", {lowCut: 250})], {volume: LEVEL.perc, pan: -0.2, sends: [[echo, 0.2], [reverb, 0.2]]});
  const boomBus = insert("Boom", COLOR.fx, [createEffect("eq", {lowCut: 30, highCut: 3500})], {volume: LEVEL.boom, sends: [[reverb, 0.45]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 80})], {volume: LEVEL.fx, sends: [[reverb, 0.35]]});
  const pump = (threshold = -30) => createEffect("compressor", {threshold, ratio: 6, attack: 0.002, release: 0.15, knee: 3, sidechain: kickBus.id});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.2}), pump(-26)], {volume: LEVEL.bass});
  const chordBus = insert("Chords", COLOR.chords, [createEffect("eq", {lowCut: 220, highCut: 10000}), pump(-32)], {volume: LEVEL.chords, pan: 0.1, sends: [[echo, 0.2], [reverb, 0.25]]});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: OPEN, resonance: 1});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 150}), padFilter, createEffect("chorus", {rate: 0.2, depth: 6, mix: 0.35}), pump(-34)], {volume: LEVEL.pad, sends: [[reverb, 0.4]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 250}), pump(-34)], {volume: LEVEL.lead, sends: [[echo, 0.3], [reverb, 0.3]]});
  const pluckBus = insert("Plucks", COLOR.pluck, [createEffect("eq", {lowCut: 300}), pump(-36)], {volume: LEVEL.pluck, pan: -0.2, sends: [[echo, 0.4], [reverb, 0.25]]});
  const bellBus = insert("Bells", COLOR.bell, [createEffect("eq", {lowCut: 400})], {volume: LEVEL.bell, pan: 0.2, sends: [[echo, 0.4], [reverb, 0.45]]});
  const sparkleBus = insert("Sparkle", COLOR.fx, [createEffect("eq", {lowCut: 500})], {volume: LEVEL.sparkle, pan: 0.1, sends: [[reverb, 0.5]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, clapBus, hatBus, percBus, boomBus, fxBus, bassBus, chordBus, padBus, leadBus, pluckBus, bellBus, sparkleBus, reverb, echo];

  const synth = (name, params, bus) => createChannel(name, "synth", params, {color: bus.color, mixer: bus.id});
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const surge = (name, preset, bus, params = {}) => createChannel(name, "websurge", {patch: `Factory/${preset}`, octave: 0, gain: 0.8, ...params}, {color: bus.color, mixer: bus.id});
  const stabs = surge("Chords", "Polysynths/Super Jupiter", chordBus), pad = surge("Pad", "Pads/MKS-70 Warm Pad", padBus), pluck = surge("Pluck", "Plucks/Nice Pluck 2", pluckBus);
  const bell = surge("Bell", "Plucks/Fantasy Bell", bellBus), box = surge("Music box", "Plucks/Magic Music Box", bellBus), smooth = surge("Verse bass", "Basses/Smoothie", bassBus);
  const glitter = surge("Fireworks", "FX/Fireworks", sparkleBus, {gain: 0.55}), stardust = surge("Stardust", "FX/XG Stardust", sparkleBus, {gain: 0.6});
  const rise = surge("Riser", "Sequences/Filter Buildup", fxBus, {gain: 0.5}), sweep = surge("Sweep", "Polysynths/Sizzling Sweep", fxBus, {gain: 0.8});
  const lead = synth("Supersaw lead", {wave1: "saw", wave2: "saw", osc2Detune: 12, unison: 7, spread: 40, cutoff: 5000, resonance: 1.5, filterEnv: 1.5, keyTrack: 0.6, fD: 0.3, fS: 0.5, aA: 0.005, aD: 0.2, aS: 0.8, aR: 0.25, lfoRate: 5.5, lfoPitch: 6, gain: 0.3}, leadBus);
  const bass = synth("Pump bass", {wave1: "saw", wave2: "square", oscMix: 0.3, sub: 0.5, cutoff: 900, resonance: 2, filterEnv: 1.5, keyTrack: 0.2, fD: 0.1, fS: 0.3, aA: 0.002, aD: 0.15, aS: 0.7, aR: 0.04, mono: true, gain: 0.55}, bassBus);
  const kick = drum("Kick", "kick-909", kickBus), clap = drum("Clap", "clap", clapBus), snare = drum("Snare", "snare-tight", clapBus), hat = drum("Closed hat", "hat-closed", hatBus), openHat = drum("Open hat", "hat-open", hatBus);
  const shaker = drum("Shaker", "shaker", hatBus), conga = drum("Conga", "conga", percBus), tomBoom = drum("Boom tom", "tom-low", boomBus, {tune: -10}), impact = drum("Boom", "impact", boomBus);
  const crash = drum("Crash", "crash", fxBus), riser = drum("Riser sample", "riser", fxBus), reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const channels = [kick, clap, snare, hat, openHat, shaker, conga, tomBoom, impact, crash, riser, reverseCrash, bass, smooth, stabs, pad, pluck, bell, box, lead, glitter, stardust, rise, sweep];

  let seed = 0;
  const loose = (notes, vel = 0.05) => humanize(notes, {seed: ++seed, vel, timing: DRIFT});
  const set = (name, prog, roots) => {
    const bars = roots.length;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    return {
      stabs: part("Chords", COLOR.chords, stabs, loose(slotNotes(voiceLead(prog, STAB_CENTER), BAR, hits("x..x..x...x.x...", {dur: STEP * 1.5})))),
      stabsSoft: part("Chords (soft)", COLOR.chords, stabs, loose(scaleVel(slotNotes(voiceLead(prog, STAB_CENTER), BAR, hits("x.....x.........", {dur: STEP * 3})), 0.7))),
      pad: part("Pad", COLOR.pad, pad, loose(holds(voiceLead(prog, PAD_CENTER), 0.7))),
      arp: part("Arpeggio", COLOR.pluck, pluck, loose(arpeggio(voiceLead(prog, ARP_CENTER), BAR, {stepTicks: STEP, order: [0, 1, 2, 1, 2, 1, 0, 2], octaves: 2, vel: 0.55, gate: 0.7}))),
      bass: part("Bass", COLOR.bass, bass, loose(slotNotes(roots, BAR, withSemis(hits(".x.x.x.x.x.x.x.x", {dur: STEP * 1.6}), [0, 12, 0, 12, 0, 12, 0, 12])))),
      verseBass: part("Verse bass", COLOR.bass, smooth, loose(slotNotes(roots, BAR, [{tick: 0, dur: 6 * STEP, vel: 0.85}, {tick: 6 * STEP, dur: 2 * STEP, vel: 0.55}, {tick: 8 * STEP, dur: 7 * STEP, vel: 0.75}]))),
    };
  };
  const SV = set("verse", VERSE_CHORDS, VERSE_ROOTS), SP = set("pre", PRE_CHORDS, PRE_ROOTS), SC = set("chorus", CHORUS_CHORDS, CHORUS_ROOTS), SB = set("break", BREAK_CHORDS, BREAK_ROOTS);

  const tune = (name, channel, bars, text, vel, semis = 0) => pattern(name, bars, COLOR.lead, [[channel, loose(transpose(melody(text, {gate: 0.95, vel}), semis))]]);
  const verseText = joinBars([...VERSE_LINE, VERSE_END_A, ...VERSE_LINE, VERSE_END_B]);
  const verseBell = tune("Verse bells", bell, 8, verseText, 0.65), verseBox = tune("Verse box", box, 8, verseText, 0.5, 12);
  const preLead = tune("Pre-chorus lead", lead, 4, PRE_LINE, 0.65);
  const chorusLead = tune("Chorus lead", lead, 8, CHORUS_LINE, 0.85), chorusOctave = tune("Chorus lead (octave)", lead, 8, CHORUS_LINE, 0.5, 12), chorusBell = tune("Chorus bells", bell, 8, CHORUS_LINE, 0.55, 12);
  const breakBell = tune("Break bells", bell, 8, BREAK_LINE, 0.65), breakBox = tune("Break music box", box, 8, BREAK_LINE, 0.5, 12);

  const kit = (name, bars, parts) => pattern(name, bars, COLOR.kick, parts.map(([channel, steps, amount = 0.06]) => [channel, humanize(hits(steps), {seed: steps.length + name.length, vel: amount, timing: 1})]));
  const beatVerse = kit("Beat (verse)", 1, [[kick, "x...x...x...x..."], [hat, "..x...x...x...x."], [shaker, "x.x.x.x.x.x.x.x."]]);
  const beatChorus = kit("Beat (chorus)", 1, [[kick, "x...x...x...x..."], [clap, "....x.......x..."], [openHat, "..x...x...x...x."], [hat, "xoxoxoxoxoxoxoxo"], [shaker, "..o...o...o...o."]]);
  const beatPre = kit("Beat (pre)", 1, [[kick, "x...x...x...x..."], [hat, "xoxoxoxoxoxoxoxo"]]);
  const beatBuild = kit("Beat (build)", 1, [[hat, "xoxoxoxoxoxoxoxo"], [conga, "..g...g...g...g."]]);
  const fill = pattern("Fill", 1, COLOR.kick, [[snare, snareRoll(1)]]);
  const boom = pattern("Boom", 1, COLOR.fx, [[impact, hits("X")], [tomBoom, hits("X")], [crash, hits("X")]]);
  const boomSoft = pattern("Boom (soft)", 1, COLOR.fx, [[tomBoom, scaleVel(hits("X"), 0.8)], [crash, scaleVel(hits("x"), 0.6)]]);
  const rises = (name, bars) => pattern(name, bars, COLOR.fx, [[riser, hits("x", {offset: endingAt(bars, RISER_SECONDS)})], [reverseCrash, hits("x", {offset: endingAt(bars, REVERSE_CRASH_SECONDS)})]]);
  const preRise = rises("Pre-chorus riser", PRE), buildRise = rises("Build riser", BUILD);
  const preRoll = pattern("Pre-chorus roll", PRE, COLOR.kick, [[snare, snareRoll(Math.min(PRE, 4))]]), buildRoll = pattern("Build roll", BUILD, COLOR.kick, [[snare, snareRoll(BUILD)]]);
  const longNote = (name, channel, bars, noteName, vel) => pattern(name, bars, COLOR.fx, [[channel, [{tick: 0, dur: bars * BAR - STEP, pitch: pitch(noteName), vel}]]]);
  const sparkleIntro = longNote("Fireworks (intro)", glitter, INTRO, "C6", 0.6), sparkleBreak = longNote("Fireworks (break)", glitter, BREAK, "G6", 0.6), dust = longNote("Stardust", stardust, 8, "D6", 0.55);
  const sweepBuild = longNote("Sweep", sweep, BUILD, "G4", 0.7), riseBuild = longNote("Filter rise", rise, BUILD, "G4", 0.7);

  const padCutoff = param(padBus, "cutoff", padFilter);
  const auto = {
    padOpen: automation("Pad filter opens", COLOR.auto, padCutoff, [[0, CLOSED], [BREAK * BAR, OPEN]]),
    padClose: automation("Pad filter closes", COLOR.auto, padCutoff, [[0, OPEN], [OUTRO * BAR, CLOSED]]),
    padReset: automation("Pad filter opens (intro)", COLOR.auto, padCutoff, [[0, CLOSED], [INTRO * BAR, OPEN]]),
    hall: automation("Hall swells", COLOR.auto, param(reverb, "volume"), [[0, LEVEL.reverb], [BREAK * BAR / 2, LEVEL.reverb * 1.5], [BREAK * BAR, LEVEL.reverb]]),
    sparkleIn: automation("Sparkle swells", COLOR.auto, param(sparkleBus, "volume"), [[0, LEVEL.sparkle * DIP], [INTRO * BAR, LEVEL.sparkle]]),
    sparkleOut: automation("Sparkle fades", COLOR.auto, param(sparkleBus, "volume"), [[0, LEVEL.sparkle], [OUTRO * BAR, LEVEL.sparkle * DIP]]),
  };
  const rows = [["Kit", "kick"], ["Fills", "clap"], ["Boom", "fx"], ["Bass", "bass"], ["Chords", "chords"], ["Pad", "pad"], ["Arpeggio", "pluck"], ["Lead", "lead"], ["Lead octave", "lead"], ["Bells", "bell"], ["Box", "bell"],
    ["Sparkle", "fx"], ["FX", "fx"], ["Pad filter", "auto"], ["Hall volume", "auto"], ["Sparkle volume", "auto"]].map(([name, color]) => ({name, color: COLOR[color]}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {Arpeggio: SV.arp, Pad: SV.pad, Sparkle: sparkleIntro, "Pad filter": auto.padReset, "Sparkle volume": auto.sparkleIn, FX: [rest(INTRO - 2), place(rises("Intro riser", 2), 2)]}},
    {name: "Verse", bars: VERSE, play: {Kit: beatVerse, Bass: SV.verseBass, Pad: SV.pad, Arpeggio: SV.arp, Chords: SV.stabsSoft, Bells: verseBell, Box: verseBox, Boom: [boomSoft], Sparkle: [rest(4), place(dust, 4)]}},
    {name: "Pre-chorus", bars: PRE, play: {Kit: beatPre, Bass: SP.verseBass, Pad: SP.pad, Arpeggio: SP.arp, Chords: SP.stabsSoft, Lead: preLead, Fills: preRoll, FX: preRise}},
    {name: "Chorus", bars: CHORUS, play: {Kit: beatChorus, Bass: SC.bass, Chords: SC.stabs, Pad: SC.pad, Arpeggio: SC.arp, Lead: chorusLead, Bells: chorusBell, Boom: [boom], Fills: [rest(CHORUS - 1), fill], Sparkle: [rest(1), place(dust, 7)]}},
    {name: "Verse 2", bars: VERSE, play: {Kit: beatChorus, Bass: SV.bass, Pad: SV.pad, Arpeggio: SV.arp, Chords: SV.stabs, Bells: verseBell, Box: verseBox, Boom: [boomSoft], Fills: [rest(VERSE - 1), fill]}},
    {name: "Break", bars: BREAK, play: {Pad: SB.pad, Arpeggio: [rest(4), place(SB.arp, 4)], Bells: breakBell, Box: breakBox, Sparkle: sparkleBreak, "Pad filter": auto.padOpen, "Hall volume": auto.hall,
      Kit: [rest(4), place(beatBuild, 4)]}},
    {name: "Build", bars: BUILD, play: {Kit: beatPre, Bass: SB.verseBass, Pad: SB.pad, Chords: SB.stabsSoft, Fills: buildRoll, FX: [place(sweepBuild, BUILD)], Sparkle: [place(riseBuild, BUILD)]}},
    {name: "Chorus 2", bars: CHORUS, play: {Kit: beatChorus, Bass: SC.bass, Chords: SC.stabs, Pad: SC.pad, Arpeggio: SC.arp, Lead: chorusLead, "Lead octave": chorusOctave, Bells: chorusBell, Boom: [boom], Fills: [rest(CHORUS - 1), fill], Sparkle: [rest(1), place(dust, 7)]}},
    {name: "Chorus 3", bars: CHORUS, play: {Kit: beatChorus, Bass: SC.bass, Chords: SC.stabs, Pad: SC.pad, Arpeggio: SC.arp, Lead: chorusLead, "Lead octave": chorusOctave, Bells: chorusBell, Boom: [boom, rest(3), boomSoft], Fills: [rest(CHORUS - 1), fill], Sparkle: [place(dust, 8)]}},
    {name: "Outro", bars: OUTRO, play: {Arpeggio: SV.arp, Pad: SV.pad, Sparkle: sparkleIntro, "Pad filter": auto.padClose, "Sparkle volume": auto.sparkleOut}},
  ];
  return buildProject({name: NAME, bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
