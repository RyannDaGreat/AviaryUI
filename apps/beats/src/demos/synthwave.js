/**
 * "Aurora Drive": synthwave in E minor at 104 BPM. A gated big snare (snare plus clap through a short bright reverb and
 * a fast compressor), a driving eighth-note saw bass with octave jumps (sixteenths in the chorus), a sixteenth arpeggio
 * through a dotted-eighth delay, a wide detuned pad with chorus, and a soaring gliding lead.
 *
 * Harmony: verse Em – C – G – D (i – VI – III – VII), pre-chorus Am – C – D – D, chorus C – D – Bm7 – Em | C – D – G – B
 * (the B major chord borrows the leading tone D# and resolves deceptively back to C).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, withSemis, arpeggio, humanize, crescendo, repeat, transpose,
  scaleVel, pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 104;

/** Section lengths in bars. */
const INTRO = 8, VERSE = 8, PRE = 4, CHORUS = 8, BREAK = 8, OUTRO = 8;
/** Bars of the snare roll and the riser that lead into a chorus. */
const ROLL_BARS = 2, RISER_BARS = 2;

const COLOR = {kick: PALETTE[0], snare: PALETTE[1], hats: PALETTE[2], toms: PALETTE[3], fx: PALETTE[9], bass: PALETTE[6],
  arp: PALETTE[4], pad: PALETTE[7], lead: PALETTE[8], auto: PALETTE[5]};

const VERSE_CHORDS = [chord("E4", "min"), chord("C5", "maj"), chord("G4", "maj"), chord("D5", "maj")];
const VERSE_ROOTS = ["E3", "C3", "G3", "D3"].map(pitch);
const PRE_CHORDS = [chord("A4", "min"), chord("C5", "maj"), chord("D5", "maj"), chord("D5", "maj")];
const PRE_ROOTS = ["A2", "C3", "D3", "D3"].map(pitch);
const CHORUS_CHORDS = [chord("C5", "maj"), chord("D5", "maj"), chord("B4", "min7"), chord("E4", "min"),
  chord("C5", "maj"), chord("D5", "maj"), chord("G4", "maj"), chord("B4", "maj")];
const CHORUS_ROOTS = ["C3", "D3", "B2", "E3", "C3", "D3", "G2", "B2"].map(pitch);
/** Registers (MIDI) the arpeggio and the pad are voiced around. */
const ARP_CENTER = pitch("B5"), PAD_CENTER = pitch("G5");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.85, snare: 0.6, hats: 0.4, toms: 0.5, fx: 0.5, bass: 0.65, arp: 0.38, pad: 0.45, lead: 0.5, reverb: 0.6, delay: 0.5, master: 0.8};

const CHORUS_MELODY = [
  "G6:6 E6:2 -:2 G6:2 A6:4", "F#6:6 D6:2 -:2 A6:2 F#6:4", "B6:8 A6:4 F#6:4", "G6:6 F#6:2 E6:8",
  "G6:6 E6:2 -:2 G6:2 C7:4", "B6:6 A6:2 -:2 F#6:2 D7:4", "D7:8 B6:4 G6:4", "F#6:8 D#6:4 B5:4",
].join(" ");
/** A call-and-answer line for the second verse, answering each bar on beats 3 and 4. */
const VERSE_ANSWER = "-:8 B5:2 D6:2 E6:4 -:8 E6:2 G6:2 E6:4 -:8 D6:2 B5:2 G5:4 -:8 F#5:2 A5:2 D6:4";

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 104
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 300, highCut: 10000}), createEffect("reverb", {decay: 3.5, predelay: 0.04, damping: 8000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.45, tone: 4500, mix: 1}), createEffect("eq", {lowCut: 350})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 60, midGain: -3, midFreq: 400})], {volume: LEVEL.kick});
  const snareBus = insert("Big snare", COLOR.snare, [
    createEffect("eq", {lowCut: 150, midGain: 2, midFreq: 220, highGain: 2}),
    createEffect("reverb", {decay: 1.2, predelay: 0, damping: 9000, width: 1, mix: 0.4}),
    createEffect("compressor", {threshold: -24, ratio: 8, attack: 0.001, release: 0.06, knee: 2, makeup: 4}),
  ], {volume: LEVEL.snare, sends: [[reverb, 0.15]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 600, highGain: 1.5})], {volume: LEVEL.hats, pan: -0.1});
  const tomBus = insert("Toms", COLOR.toms, [createEffect("eq", {lowCut: 70})], {volume: LEVEL.toms, sends: [[reverb, 0.25]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 60})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const pump = () => createEffect("compressor", {threshold: -26, ratio: 4, attack: 0.003, release: 0.2, knee: 4, sidechain: kickBus.id});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 35, midGain: -2, midFreq: 350}), pump()], {volume: LEVEL.bass});
  const arpBus = insert("Arp", COLOR.arp, [createEffect("eq", {lowCut: 300})], {volume: LEVEL.arp, pan: 0.15, sends: [[delay, 0.35], [reverb, 0.15]]});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 2});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 180}), padFilter, createEffect("chorus", {rate: 0.3, depth: 8, mix: 0.5}), pump()],
    {volume: LEVEL.pad, sends: [[reverb, 0.3]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 250, midGain: 1.5, midFreq: 2500}), createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.01, release: 0.15})],
    {volume: LEVEL.lead, sends: [[delay, 0.3], [reverb, 0.3]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25, highGain: 1, highFreq: 9000}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, snareBus, hatBus, tomBus, fxBus, bassBus, arpBus, padBus, leadBus, reverb, delay];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-punch", kickBus);
  const snare = drum("Snare", "snare-fat", snareBus);
  const clap = drum("Clap", "clap", snareBus);
  const hat = drum("Closed hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const tomHigh = drum("Tom high", "tom-high", tomBus), tomMid = drum("Tom mid", "tom-mid", tomBus), tomLow = drum("Tom low", "tom-low", tomBus);
  const crash = drum("Crash", "crash", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const bass = createChannel("Saw bass", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 5, oscMix: 0.5, sub: 0.35, cutoff: 700, resonance: 3, filterEnv: 2,
    keyTrack: 0.4, fA: 0.001, fD: 0.12, fS: 0.15, fR: 0.1, aA: 0.002, aD: 0.15, aS: 0.5, aR: 0.05, mono: true, gain: 0.5}, {color: COLOR.bass, mixer: bassBus.id});
  const arp = createChannel("Arp", "synth", {wave1: "square", wave2: "saw", osc2Detune: 6, oscMix: 0.4, cutoff: 2500, resonance: 4, filterEnv: 1.5,
    fD: 0.12, fS: 0.1, aA: 0.001, aD: 0.15, aS: 0.1, aR: 0.1, gain: 0.4}, {color: COLOR.arp, mixer: arpBus.id});
  const pad = createChannel("Wide pad", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 14, unison: 5, spread: 35, cutoff: 2200, resonance: 1, filterEnv: 0.8,
    fA: 1.5, fD: 2, fS: 0.6, aA: 1, aD: 1, aS: 0.9, aR: 1.8, lfoRate: 0.15, lfoCutoff: 0.5, gain: 0.32}, {color: COLOR.pad, mixer: padBus.id});
  const lead = createChannel("Lead", "synth", {wave1: "saw", wave2: "saw", osc2Semi: 12, osc2Detune: 4, oscMix: 0.35, unison: 3, spread: 12, cutoff: 3500,
    resonance: 2, filterEnv: 1, fD: 0.4, fS: 0.5, aA: 0.01, aD: 0.3, aS: 0.8, aR: 0.4, lfoRate: 5.5, lfoPitch: 15, mono: true, glide: 0.06, gain: 0.45},
    {color: COLOR.lead, mixer: leadBus.id});
  const channels = [kick, snare, clap, hat, openHat, tomHigh, tomMid, tomLow, crash, riser, impact, bass, arp, pad, lead];

  // Drums
  const tight = (notes, seed) => humanize(notes, {seed, vel: 0.05});
  const backbeat = repeat(hits("....X.......X..."), 2, BAR);
  const verseBeat = pattern("Verse beat", 2, COLOR.kick, [[kick, tight(hits("x.......x.x..... x.......x.....o."), 1)], [snare, tight(backbeat, 2)],
    [clap, tight(scaleVel(backbeat, 0.7), 3)], [hat, tight(repeat(hits("x.o.x.o.x.o.x.o."), 2, BAR), 4)]]);
  const chorusBeat = pattern("Chorus beat", 2, COLOR.kick, [[kick, tight(repeat(hits("x...x...x...x..."), 2, BAR), 5)], [snare, tight(backbeat, 6)],
    [clap, tight(scaleVel(backbeat, 0.7), 7)], [hat, tight(repeat(hits("xgogxgogxgogxgog"), 2, BAR), 8)], [openHat, tight(repeat(hits("..o...o...o...o."), 2, BAR), 9)]]);
  const tomFill = pattern("Tom fill", 1, COLOR.toms, [[kick, hits("x.......x.......")], [snare, hits("....X...........")],
    [tomHigh, tight(hits("........xx......"), 10)], [tomMid, tight(hits("..........xx...."), 11)], [tomLow, tight(hits("............xxXX"), 12)]]);
  const introKick = pattern("Intro kick", 1, COLOR.kick, [[kick, scaleVel(hits("x...x...x...x..."), 0.8)]]);
  const roll = pattern("Snare roll", ROLL_BARS, COLOR.snare, [[snare, crescendo([...hits("x.x.x.x.x.x.x.x."), ...hits("xxxxxxxxxxxxxxxx", {offset: BAR})], 0.3, 1)]]);
  const crashHit = pattern("Crash", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("o")]]);
  const riseUp = pattern("Riser", RISER_BARS, COLOR.fx, [[riser, hits("x")]]);

  // Bass: eighths with octave jumps in the verse, driving sixteenths in the chorus
  const eighths = withSemis(hits("x.x.x.x.x.x.x.x.", {dur: 40}), [0, 0, 12, 0, 0, 0, 12, 0]);
  const sixteenths = withSemis(hits("Xoxo Xoxo Xoxo Xoxo", {dur: 20}), [0, 0, 12, 0]);
  const bassVerse = pattern("Bass verse", 4, COLOR.bass, [[bass, tight(slotNotes(VERSE_ROOTS, BAR, eighths), 13)]]);
  const bassPre = pattern("Bass pre", 4, COLOR.bass, [[bass, tight(slotNotes(PRE_ROOTS, BAR, eighths), 14)]]);
  const bassChorus = pattern("Bass chorus", 8, COLOR.bass, [[bass, tight(slotNotes(CHORUS_ROOTS, BAR, sixteenths), 15)]]);
  const bassBreak = pattern("Bass break", 8, COLOR.bass, [[bass, slotNotes(CHORUS_ROOTS, BAR, [{tick: 0, dur: BAR - STEP, vel: 0.6}])]]);

  // Arp, pad, lead
  const arpOf = (chords, order, seed) => tight(arpeggio(voiceLead(chords, ARP_CENTER), BAR, {order, octaves: 2, gate: 0.7, vel: 0.7}), seed);
  const arpVerse = pattern("Arp verse", 4, COLOR.arp, [[arp, arpOf(VERSE_CHORDS, "up", 16)]]);
  const arpPre = pattern("Arp pre", 4, COLOR.arp, [[arp, arpOf(PRE_CHORDS, "up", 17)]]);
  const arpChorus = pattern("Arp chorus", 8, COLOR.arp, [[arp, arpOf(CHORUS_CHORDS, "updown", 18)]]);
  const held = [{tick: 0, dur: BAR - 6, vel: 0.65}];
  const padVerse = pattern("Pad verse", 4, COLOR.pad, [[pad, slotNotes(voiceLead(VERSE_CHORDS, PAD_CENTER), BAR, held)]]);
  const padPre = pattern("Pad pre", 4, COLOR.pad, [[pad, slotNotes(voiceLead(PRE_CHORDS, PAD_CENTER), BAR, held)]]);
  const padChorus = pattern("Pad chorus", 8, COLOR.pad, [[pad, slotNotes(voiceLead(CHORUS_CHORDS, PAD_CENTER), BAR, held)]]);
  const soaring = (seed, vel = 0.75) => humanize(melody(CHORUS_MELODY, {gate: 1.02, vel}), {seed, vel: 0.05});
  const leadChorus = pattern("Lead chorus", 8, COLOR.lead, [[lead, soaring(19)]]);
  const leadChorusOctave = pattern("Lead chorus (octaves)", 8, COLOR.lead, [[lead, soaring(20)], [lead, scaleVel(transpose(soaring(21), -12), 0.6)]]);
  const leadEcho = pattern("Lead echo", 8, COLOR.lead, [[lead, scaleVel(soaring(22), 0.6)]]);
  const leadAnswer = pattern("Lead answer", 4, COLOR.lead, [[lead, humanize(melody(VERSE_ANSWER, {gate: 0.95, vel: 0.6}), {seed: 23, vel: 0.05})]]);

  // Automation
  const arpOpen = automation("Arp cutoff intro", COLOR.auto, param(arp, "cutoff"), [[0, 300], [INTRO * BAR, 2500]]);
  const padSwell = automation("Pad swell", COLOR.auto, param(padBus, "volume"), [[0, 0], [INTRO * BAR / 2, LEVEL.pad]]);
  const padSweep = automation("Pad filter pre", COLOR.auto, param(padBus, "cutoff", padFilter), [[0, 600], [PRE * BAR, 20000]]);
  const breakFilter = automation("Pad filter break", COLOR.auto, param(padBus, "cutoff", padFilter), [[0, 20000], [BAR, 1200], [(BREAK - RISER_BARS) * BAR, 1800], [BREAK * BAR, 20000]]);
  const bassBreakOpen = automation("Bass cutoff break", COLOR.auto, param(bass, "cutoff"), [[0, 150], [BREAK * BAR, 700]]);
  const fadeOut = automation("Outro fade", COLOR.auto, param(master, "volume"), [[0, LEVEL.master], [OUTRO * BAR / 2, LEVEL.master], [OUTRO * BAR, 0]]);

  const rows = [["Drums", COLOR.kick], ["Fills", COLOR.toms], ["FX", COLOR.fx], ["Bass", COLOR.bass], ["Arp", COLOR.arp], ["Pad", COLOR.pad], ["Lead", COLOR.lead],
    ["Arp filter", COLOR.auto], ["Pad filter", COLOR.auto], ["Bass filter", COLOR.auto], ["Volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const verse = extra => ({bars: VERSE, play: {Drums: [place(verseBeat, VERSE - 1)], Fills: [rest(VERSE - 1), tomFill], FX: [crashHit], Bass: bassVerse, Arp: arpVerse,
    Pad: padVerse, ...extra}});
  const pre = {bars: PRE, play: {Drums: [place(verseBeat, PRE - ROLL_BARS)], Fills: [rest(PRE - ROLL_BARS), roll], FX: [rest(PRE - RISER_BARS), riseUp],
    Bass: bassPre, Arp: arpPre, Pad: padPre, "Pad filter": padSweep}};
  const chorus = leadPattern => ({bars: CHORUS, play: {Drums: [place(chorusBeat, CHORUS - 1)], Fills: [rest(CHORUS - 1), tomFill], FX: [crashHit], Bass: bassChorus,
    Arp: arpChorus, Pad: padChorus, Lead: leadPattern}});
  const sections = [
    {name: "Intro", bars: INTRO, play: {Drums: [rest(INTRO / 2), place(introKick, INTRO / 2)], Arp: [arpVerse, arpVerse], Pad: padVerse, "Arp filter": arpOpen, Volume: padSwell,
      FX: [rest(INTRO - RISER_BARS), riseUp]}},
    {name: "Verse 1", ...verse({})},
    {name: "Pre 1", ...pre},
    {name: "Chorus 1", ...chorus(leadChorus)},
    {name: "Verse 2", ...verse({Lead: [leadAnswer, leadAnswer]})},
    {name: "Pre 2", ...pre},
    {name: "Chorus 2", ...chorus(leadChorus)},
    {name: "Break", bars: BREAK, play: {Pad: padChorus, Lead: leadEcho, Arp: arpChorus, Bass: bassBreak, "Pad filter": breakFilter, "Bass filter": bassBreakOpen,
      Fills: [rest(BREAK - ROLL_BARS), roll], FX: [crashHit, rest(BREAK - 1 - RISER_BARS), riseUp]}},
    {name: "Chorus 3", ...chorus(leadChorusOctave)},
    {name: "Outro", bars: OUTRO, play: {Drums: [place(verseBeat, OUTRO / 2)], FX: [crashHit], Bass: [place(bassVerse, OUTRO / 2)], Arp: [arpVerse, arpVerse], Pad: [padVerse, padVerse],
      Volume: fadeOut}},
  ];
  return buildProject({name: "Aurora Drive", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
