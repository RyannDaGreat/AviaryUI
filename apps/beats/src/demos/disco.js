/**
 * "Rink Boogie": funk and disco in C major (D dorian groove) at 112 BPM with a light swing. A four-on-the-floor kick,
 * offbeat open hats, a wah-filtered clav comping in sixteenths, a popping bass (syncopated in the verse, jumping octaves in
 * the chorus), electric piano, string runs, brass stabs and a bright lead on the hook. The chorus hook is sung (words in
 * lyricsText.js) by the Penguin Voice, with a third above it in the last chorus. A percussion break strips the song
 * to bass, congas, cowbell and a clav riff before the second chorus.
 *
 * Harmony (one bar per chord): verse and break Dm9 – G13 – Cmaj9 – Fmaj9 (ii – V – I – IV), chorus Fmaj9 – Em7 – Dm9 – G13 (IV – iii – ii – V).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, withSemis, humanize, repeat, shift, transpose, scaleVel, joinBars,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";
import {sing, diatonicShift} from "./sing.js";
import {RINK_BOOGIE} from "./lyricsText.js";

export const BPM = 112;
/** Light swing: the offbeat sixteenths of the clav, hats and bass sit a little late. */
const SWING = 0.2;

/** Section lengths in bars. */
const INTRO = 8, VERSE = 16, BUILD = 4, CHORUS = 16, BREAK = 8, VERSE_B = 8, OUTRO = 8, END = 1;

const COLOR = {kick: PALETTE[0], clap: PALETTE[1], hats: PALETTE[2], perc: PALETTE[3], fx: PALETTE[9], bass: PALETTE[6], clav: PALETTE[7],
  keys: PALETTE[5], strings: PALETTE[4], brass: PALETTE[2], lead: PALETTE[8], auto: PALETTE[3]};

const VERSE_CHORDS = [chord("D4", "min9"), chord("G3", "dom13"), chord("C4", "maj9"), chord("F4", "maj9")];
const VERSE_ROOTS = ["D3", "G2", "C3", "F2"].map(pitch);
const CHORUS_CHORDS = [chord("F4", "maj9"), chord("E4", "min7"), chord("D4", "min9"), chord("G3", "dom13")];
const CHORUS_ROOTS = ["F2", "E2", "D3", "G2"].map(pitch);
/** Registers (MIDI) the clav, the piano, the strings and the brass are voiced around. */
const CLAV_CENTER = pitch("A5"), KEYS_CENTER = pitch("C5"), STRINGS_CENTER = pitch("G5"), BRASS_CENTER = pitch("E5");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.85, clap: 0.6, hats: 0.5, perc: 0.5, fx: 0.5, bass: 0.75, clav: 0.5, keys: 0.5, strings: 0.45, brass: 0.45, lead: 0.4, vocal: 0.8, harmony: 0.5, reverb: 0.5, delay: 0.4, master: 0.8};

/** The chorus hook over Fmaj9 – Em7 – Dm9 – G13, twice: a call (4 bars) and a higher answer (4 bars), one text per bar. */
const HOOK_BARS = [
  "A5:2 C6:2 C6:2 -:2 A5:2 F5:2 A5:4", "G5:2 B5:2 B5:2 -:2 G5:2 E5:2 G5:4", "A5:2 C6:2 D6:2 -:2 C6:2 A5:2 F5:4", "G5:2 B5:2 D6:4 -:2 B5:2 E6:4",
  "C6:2 F6:2 F6:2 -:2 E6:2 C6:2 A5:4", "B5:2 E6:2 E6:2 -:2 D6:2 B5:2 G5:4", "A5:2 D6:2 F6:2 -:2 E6:2 D6:2 C6:4", "B5:4 D6:4 G6:4 F6:2 D6:2",
];
const HOOK = joinBars(HOOK_BARS);
/** The voice sings the hook an octave below the lead (a natural range), in C major; the harmony is a third above it. */
const SUNG_SHIFT = -12, SUNG_GATE = 0.92, SUNG_VEL = 0.8, HARMONY_STEPS = 2, KEY_ROOT = pitch("C5");
const VOICE_LOOK = {formantShift: 0, brightness: 0.55, breath: 0.12, vibDepth: 25, vibDelay: 0.25, port: 0.05, gain: 0.8};
/** The clav riff of the break, one bar over Dm9 (and again a fourth up over G13). */
const CLAV_RIFF = joinBars(["D6:1 -:1 F6:1 A6:1 -:1 G6:1 F6:1 -:1 D6:2 C6:2 -:1 D6:1 -:2"]);
/** The rising string run into every chorus: a C major scale in sixteenths, then a held note. */
const STRING_RUN = joinBars(["-:8 D5:1 E5:1 F5:1 G5:1 A5:1 B5:1 C6:1 D6:1"]);

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().swing  // 0.2
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 9000}), createEffect("reverb", {decay: 1.8, predelay: 0.02, damping: 7000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.32, tone: 5000, mix: 1}), createEffect("eq", {lowCut: 350})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 35, lowGain: 1.5, lowFreq: 80, midGain: -2, midFreq: 350})], {volume: LEVEL.kick});
  const clapBus = insert("Clap", COLOR.clap, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.clap, sends: [[reverb, 0.3]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 500, highGain: 1.5})], {volume: LEVEL.hats, pan: 0.15, sends: [[reverb, 0.08]]});
  const percBus = insert("Percussion", COLOR.perc, [createEffect("eq", {lowCut: 180})], {volume: LEVEL.perc, pan: -0.25, sends: [[delay, 0.2], [reverb, 0.15]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 70})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30, midGain: 2, midFreq: 800}), createEffect("distortion", {mode: "soft", drive: 0.25, mix: 0.3}),
    createEffect("compressor", {threshold: -20, ratio: 4, attack: 0.01, release: 0.12, knee: 6})], {volume: LEVEL.bass});
  const wah = createEffect("filter", {filterType: "bandpass", cutoff: 1800, resonance: 2.5, lfoSync: "1/4", lfoDepth: 0.9, mix: 0.55});
  const clavBus = insert("Clav", COLOR.clav, [createEffect("eq", {lowCut: 250}), wah], {volume: LEVEL.clav, pan: 0.2, sends: [[reverb, 0.12], [delay, 0.1]]});
  const keysBus = insert("Piano", COLOR.keys, [createEffect("eq", {lowCut: 180}), createEffect("chorus", {rate: 0.7, depth: 6, mix: 0.45})], {volume: LEVEL.keys, pan: -0.2, sends: [[reverb, 0.2]]});
  const stringsBus = insert("Strings", COLOR.strings, [createEffect("eq", {lowCut: 220}), createEffect("chorus", {rate: 0.35, depth: 8, mix: 0.4})], {volume: LEVEL.strings, sends: [[reverb, 0.35]]});
  const brassBus = insert("Brass", COLOR.brass, [createEffect("eq", {lowCut: 250}), createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.008, release: 0.12})],
    {volume: LEVEL.brass, pan: 0.1, sends: [[reverb, 0.22]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 300, highGain: 1.5})], {volume: LEVEL.lead, sends: [[delay, 0.3], [reverb, 0.25]]});
  const vocalBus = insert("Vocal", COLOR.lead, [createEffect("eq", {lowCut: 140, highGain: 1.5}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.12, makeup: 3})],
    {volume: LEVEL.vocal, sends: [[delay, 0.18], [reverb, 0.22]]});
  const harmonyBus = insert("Harmony", COLOR.lead, [createEffect("eq", {lowCut: 180, highGain: 1})], {volume: LEVEL.harmony, pan: -0.25, sends: [[reverb, 0.3]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, clapBus, hatBus, percBus, fxBus, bassBus, clavBus, keysBus, stringsBus, brassBus, leadBus, vocalBus, harmonyBus, reverb, delay];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-909", kickBus);
  const clap = drum("Clap", "clap", clapBus);
  const snare = drum("Snare", "snare-tight", clapBus);
  const hat = drum("Closed hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const shaker = drum("Tambourine", "shaker", hatBus);
  const conga = drum("Conga", "conga", percBus);
  const cowbell = drum("Cowbell", "cowbell", percBus);
  const tomHigh = drum("Tom high", "tom-high", percBus);
  const tomMid = drum("Tom mid", "tom-mid", percBus);
  const tomLow = drum("Tom low", "tom-low", percBus);
  const crash = drum("Crash", "crash", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const bass = createChannel("Bass", "synth", {wave1: "saw", wave2: "square", oscMix: 0.35, sub: 0.3, cutoff: 600, resonance: 4, filterEnv: 3, keyTrack: 0.4,
    fD: 0.1, fS: 0.2, aA: 0.002, aD: 0.18, aS: 0.5, aR: 0.05, mono: true, gain: 0.55}, {color: COLOR.bass, mixer: bassBus.id});
  const clav = createChannel("Clav", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 3, ratio3: 1, index2: 3, index3: 1, mD: 0.1, mS: 0, aD: 0.16, aS: 0, aR: 0.06, gain: 0.5},
    {color: COLOR.clav, mixer: clavBus.id});
  const clavSolo = createChannel("Clav lead", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 3, ratio3: 1, index2: 3, index3: 1, mD: 0.12, mS: 0.1, aD: 0.22, aS: 0.1, aR: 0.08, gain: 0.5},
    {color: COLOR.clav, mixer: clavBus.id});
  const keys = createChannel("Electric piano", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 14, ratio3: 1, index2: 1.2, index3: 1.5, mD: 0.25, mS: 0.1, aD: 1.4, aS: 0.15, aR: 0.35, gain: 0.5},
    {color: COLOR.keys, mixer: keysBus.id});
  const strings = createChannel("Strings", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 5, spread: 18, cutoff: 2800, resonance: 0.7, keyTrack: 0.5,
    aA: 0.25, aD: 0.5, aS: 0.9, aR: 0.5, lfoRate: 5.5, lfoPitch: 4, gain: 0.25}, {color: COLOR.strings, mixer: stringsBus.id});
  const brass = createChannel("Brass", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 6, unison: 3, spread: 15, cutoff: 1000, resonance: 2, filterEnv: 2.6, keyTrack: 0.5,
    fA: 0.04, fD: 0.2, fS: 0.55, fR: 0.12, aA: 0.03, aD: 0.2, aS: 0.75, aR: 0.12, gain: 0.3}, {color: COLOR.brass, mixer: brassBus.id});
  const lead = createChannel("Lead", "synth", {wave1: "square", wave2: "saw", oscMix: 0.35, osc2Detune: 7, unison: 2, spread: 10, cutoff: 4500, resonance: 1.5, filterEnv: 1.5,
    fD: 0.3, fS: 0.5, aA: 0.01, aD: 0.2, aS: 0.7, aR: 0.2, lfoRate: 5.5, lfoPitch: 8, mono: true, glide: 0.03, gain: 0.4}, {color: COLOR.lead, mixer: leadBus.id});
  const vocal = createChannel("Lead vocal", "voice", VOICE_LOOK, {color: COLOR.lead, mixer: vocalBus.id});
  const harmony = createChannel("Harmony vocal", "voice", {...VOICE_LOOK, formantShift: 1, gain: 0.7}, {color: COLOR.lead, mixer: harmonyBus.id});
  const channels = [kick, clap, snare, hat, openHat, shaker, conga, cowbell, tomHigh, tomMid, tomLow, crash, riser, bass, clav, clavSolo, keys, strings, brass, vocal, harmony, lead];

  // Drums (one bar each, repeated)
  const four = hits("x...x...x...x...");
  const hatsMain = humanize(hits("xoxoxoxoxoxoxoxo"), {seed: 2, vel: 0.07});
  const open = hits("..x...x...x...x.");
  const beatIntro = pattern("Beat (intro)", 1, COLOR.kick, [[kick, humanize(four, {seed: 1, vel: 0.03})], [hat, hatsMain]]);
  const beat = pattern("Beat", 1, COLOR.kick, [[kick, humanize(four, {seed: 3, vel: 0.03})], [clap, hits("....x.......x...")], [hat, hatsMain], [openHat, open]]);
  const beatBig = pattern("Beat (chorus)", 1, COLOR.kick, [[kick, humanize(four, {seed: 4, vel: 0.03})], [clap, hits("....x.......x...")], [snare, hits("....g.......g..o")],
    [hat, humanize(hits("xoxoxoxoxoxoxoxo"), {seed: 5, vel: 0.07})], [openHat, open], [shaker, humanize(hits("ogogogogogogogog"), {seed: 6})], [cowbell, hits("x.x.x.x.x.x.x.x.", {dur: STEP}).map(note => ({...note, vel: note.vel * 0.4}))]]);
  const beatBreak = pattern("Beat (break)", 1, COLOR.kick, [[hat, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 7, vel: 0.06})], [shaker, humanize(hits("ogogogogogogogog"), {seed: 8})]]);
  const perc = pattern("Percussion", 2, COLOR.perc, [[conga, humanize(hits("..x.x.g..x.x.g.x ..x.x.g..x.xg.xo"), {seed: 9, vel: 0.07})],
    [cowbell, hits("x.......x....... x.......x.......", {dur: STEP}).map(note => ({...note, vel: note.vel * 0.45}))]]);
  const percBreak = pattern("Percussion (break)", 2, COLOR.perc, [[conga, humanize(hits("x.xgx.xgx.xgx.xg x.xgx.xgx.xgxxxx"), {seed: 10, vel: 0.07})],
    [cowbell, hits("x.x.x..xx.x.x..x x.x.x..xx.x.x.xx", {dur: STEP}).map(note => ({...note, vel: note.vel * 0.5}))]]);
  const fillTom = pattern("Tom fill", 1, COLOR.perc, [[tomHigh, hits("x.x.....")], [tomMid, hits("........x.x.....")], [tomLow, hits("............xxxx")]]);
  const fillSnare = pattern("Snare fill", 1, COLOR.clap, [[snare, hits("............xxxX")], [clap, hits("....x.......x...")]]);
  const crashHit = pattern("Crash", 1, COLOR.fx, [[crash, hits("X")]]);
  const riseUp = pattern("Riser", BUILD, COLOR.fx, [[riser, hits("x")]]);

  // Bass: syncopated funk in the verse, octave pulse in the chorus
  const funkRhythm = withSemis(hits("X..x..g.x.gx..xg", {dur: 28}), [0, 0, 12, 0, 12, 0, 0, 12]);
  const pulseRhythm = withSemis(hits("x.x.x.x.x.x.x.xg", {dur: 36}), [0, 12]);
  const bassVerse = pattern("Bass (verse)", 4, COLOR.bass, [[bass, humanize(slotNotes(VERSE_ROOTS, BAR, funkRhythm), {seed: 11, vel: 0.05})]]);
  const bassChorus = pattern("Bass (chorus)", 4, COLOR.bass, [[bass, humanize(slotNotes(CHORUS_ROOTS, BAR, pulseRhythm), {seed: 12, vel: 0.05})]]);
  const bassPedal = pattern("Bass (pedal)", 4, COLOR.bass, [[bass, humanize(slotNotes([VERSE_ROOTS[0], VERSE_ROOTS[0], VERSE_ROOTS[1], VERSE_ROOTS[1]], BAR, funkRhythm), {seed: 13, vel: 0.05})]]);

  // Chords: clav in sixteenths, piano, strings, brass
  const clavRhythm = hits("X.gx.gx.X.gx.gx.", {dur: 24});
  const clavVerse = pattern("Clav (verse)", 4, COLOR.clav, [[clav, humanize(slotNotes(voiceLead(VERSE_CHORDS, CLAV_CENTER), BAR, clavRhythm), {seed: 14, vel: 0.07})]]);
  const clavChorus = pattern("Clav (chorus)", 4, COLOR.clav, [[clav, humanize(slotNotes(voiceLead(CHORUS_CHORDS, CLAV_CENTER), BAR, clavRhythm), {seed: 15, vel: 0.07})]]);
  const riff = melody(CLAV_RIFF, {gate: 0.8});
  const clavRiff = pattern("Clav riff", 8, COLOR.clav, [[clavSolo, humanize([...repeat(riff, 4, BAR), ...shift(repeat(transpose(riff, 5), 4, BAR), 4 * BAR)], {seed: 16, vel: 0.06})]]);
  const keysComp = hits("x..x..x...x..x..", {dur: 30});
  const keysVerse = pattern("Piano (verse)", 4, COLOR.keys, [[keys, humanize(slotNotes(voiceLead(VERSE_CHORDS, KEYS_CENTER), BAR, keysComp), {seed: 17, vel: 0.06})]]);
  const held = [{tick: 0, dur: BAR - 6, vel: 0.7}];
  const keysChorus = pattern("Piano (chorus)", 4, COLOR.keys, [[keys, humanize(slotNotes(voiceLead(CHORUS_CHORDS, KEYS_CENTER), BAR, [{tick: 0, dur: 36, vel: 0.65}, {tick: 3 * STEP, dur: 3 * STEP, vel: 0.45}, {tick: 8 * STEP, dur: 36, vel: 0.55}]), {seed: 18, vel: 0.06})]]);
  const stringsVerse = pattern("Strings (verse)", 4, COLOR.strings, [[strings, scaleVel(slotNotes(voiceLead(VERSE_CHORDS, STRINGS_CENTER), BAR, held), 0.7)]]);
  const stringsChorus = pattern("Strings (chorus)", 4, COLOR.strings, [[strings, slotNotes(voiceLead(CHORUS_CHORDS, STRINGS_CENTER), BAR, held)]]);
  const stringRun = pattern("String run", 1, COLOR.strings, [[strings, humanize(melody(STRING_RUN, {gate: 0.95, vel: 0.75}), {seed: 19, vel: 0.04})]]);
  const brassStabs = pattern("Brass stabs", 4, COLOR.brass, [[brass, humanize(slotNotes(voiceLead(CHORUS_CHORDS, BRASS_CENTER), BAR, hits("x..x......x.....", {dur: 30})), {seed: 20, vel: 0.05})]]);
  const brassVerse = pattern("Brass answer", 4, COLOR.brass, [[brass, humanize(slotNotes([null, null, null, voiceLead(VERSE_CHORDS, BRASS_CENTER)[3]], BAR, hits("..x.x...x.......", {dur: 28})), {seed: 21, vel: 0.05})]]);

  // Lead
  const hook = pattern("Hook", 8, COLOR.lead, [[lead, humanize(melody(HOOK, {gate: 0.85}), {seed: 22, vel: 0.06})]]);
  const sungHook = sing(HOOK_BARS, RINK_BOOGIE.chorus, {gate: SUNG_GATE, vel: SUNG_VEL});
  const sungLow = transpose(sungHook, SUNG_SHIFT);
  const vocalHook = pattern("Chorus vocal", 8, COLOR.lead, [[vocal, sungLow]]);
  const harmonyHook = pattern("Chorus harmony", 8, COLOR.lead, [[harmony, scaleVel(diatonicShift(sungLow, KEY_ROOT, HARMONY_STEPS), 0.9)]]);
  const hookSoft = pattern("Hook (under the voice)", 8, COLOR.lead, [[lead, scaleVel(humanize(melody(HOOK, {gate: 0.85}), {seed: 24, vel: 0.06}), 0.55)]]);
  const hookBig = pattern("Hook (octaves)", 8, COLOR.lead, [[lead, humanize(melody(HOOK, {gate: 0.85}), {seed: 23, vel: 0.06})], [lead, scaleVel(transpose(melody(HOOK, {gate: 0.85}), 12), 0.5)]]);

  // Automation
  const wahOpen = automation("Wah depth", COLOR.auto, param(clavBus, "lfoDepth", wah), [[0, 0.3], [INTRO * BAR, 1.3]]);
  const wahRest = automation("Wah depth (outro)", COLOR.auto, param(clavBus, "lfoDepth", wah), [[0, 0.9], [OUTRO * BAR, 0.2]]);
  const stringsSwell = automation("Strings swell", COLOR.auto, param(stringsBus, "volume"), [[0, 0.1], [BUILD * BAR, LEVEL.strings]]);

  const rows = [["Kick", COLOR.kick], ["Percussion", COLOR.perc], ["Fills", COLOR.clap], ["FX", COLOR.fx], ["Bass", COLOR.bass], ["Clav", COLOR.clav], ["Piano", COLOR.keys], ["Strings", COLOR.strings],
    ["Brass", COLOR.brass], ["Lead", COLOR.lead], ["Vocal", COLOR.lead], ["Harmony", COLOR.lead], ["Wah", COLOR.auto], ["Strings volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const crashFirst = [crashHit];
  const sections = [
    {name: "Intro", bars: INTRO, play: {Kick: [place(beatIntro, 4), place(beat, 4)], Percussion: [rest(4), place(perc, 4)], Clav: clavVerse, Wah: wahOpen, Piano: [rest(4), keysVerse]}},
    {name: "Verse", bars: VERSE, play: {Kick: beat, Percussion: perc, Fills: [rest(VERSE - 1), fillTom], Bass: bassVerse, Clav: clavVerse, Piano: keysVerse, Strings: stringsVerse,
      Brass: [rest(VERSE / 2), place(brassVerse, VERSE / 2)], FX: crashFirst}},
    {name: "Build", bars: BUILD, play: {Kick: [place(beat, BUILD - 1), place(beatIntro, 1)], Percussion: perc, Fills: [rest(BUILD - 1), fillSnare], Bass: bassPedal, Clav: clavVerse, Piano: keysVerse,
      Strings: [rest(BUILD - 1), stringRun], "Strings volume": stringsSwell, FX: riseUp}},
    {name: "Chorus", bars: CHORUS, play: {Kick: beatBig, Percussion: perc, Fills: [rest(CHORUS - 1), fillTom], Bass: bassChorus, Clav: clavChorus, Piano: keysChorus, Strings: stringsChorus,
      Brass: brassStabs, Lead: hookSoft, Vocal: vocalHook, FX: crashFirst}},
    {name: "Break", bars: BREAK, play: {Kick: beatBreak, Percussion: percBreak, Bass: bassPedal, Clav: clavRiff, Fills: [rest(BREAK - 1), fillTom], FX: crashFirst}},
    {name: "Verse B", bars: VERSE_B, play: {Kick: beat, Percussion: perc, Bass: bassVerse, Clav: clavVerse, Piano: keysVerse, Strings: stringsVerse, Brass: brassVerse, Lead: [rest(VERSE_B / 2), place(hook, VERSE_B / 2)],
      Fills: [rest(VERSE_B - 1), fillSnare]}},
    {name: "Build B", bars: BUILD, play: {Kick: [place(beat, BUILD - 1), place(beatIntro, 1)], Percussion: perc, Fills: [rest(BUILD - 1), fillSnare], Bass: bassPedal, Clav: clavVerse, Piano: keysVerse,
      Strings: [rest(BUILD - 1), stringRun], "Strings volume": stringsSwell, FX: riseUp}},
    {name: "Chorus B", bars: CHORUS, play: {Kick: beatBig, Percussion: perc, Fills: [rest(CHORUS - 1), fillTom], Bass: bassChorus, Clav: clavChorus, Piano: keysChorus, Strings: stringsChorus,
      Brass: brassStabs, Lead: hookBig, Vocal: vocalHook, Harmony: harmonyHook, FX: crashFirst}},
    {name: "Outro", bars: OUTRO, play: {Kick: beat, Percussion: perc, Bass: [place(bassVerse, OUTRO / 2)], Clav: clavVerse, Piano: keysVerse, Wah: wahRest}},
    {name: "End", bars: END, play: {Kick: [place(beatIntro, END)], FX: crashFirst}},
  ];
  return buildProject({name: "Rink Boogie", bpm: BPM, swing: SWING, channels, mixer, arrangement: arrange(sections, rows)});
}
