/**
 * "Flight Under Ice": an original high-energy electro song at 172 BPM with a half-time feel (the snare lands once a bar, on
 * beat 3, so it moves like an 86 BPM song). A penguin dives under the ice and "flies". Written in A minor; the last chorus
 * and drop jump up a whole step to B minor. Sung by the Penguin Voice (lead, and a harmony a third below), over supersaw
 * chords and a supersaw lead on the drops. Original melody and original lyrics (lyricsText.js).
 *
 * Form (bars): intro 8, verse 16, pre-chorus 8, chorus 16, drop 16, breakdown 8, pre-chorus 8, chorus 16 (up a step, harmony
 * the whole way), drop 16 (octave-doubled lead), outro 8, end 1: 121 bars, about 2:49.
 *
 * Harmony (one chord per bar): intro Am F C G, verse Am F C G / Am F G G, pre-chorus Dm F Am G, chorus F C G Am / F C G G,
 * drop F C G Am (four times), breakdown F C Am G.
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, withSemis, humanize, transpose, scaleVel, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";
import {sing, diatonicShift} from "./sing.js";
import {FLIGHT_UNDER_ICE as WORDS} from "./lyricsText.js";

export const BPM = 172;
/** The last chorus and drop are this many semitones higher (a whole step). */
const KEY_CHANGE = 2;
/** Bass velocity factor in the verse: the low end stays gentle until the chorus. */
const VERSE_DRIVE = 0.4;
/** Verse kick and hi-hat velocity factors: the half-time verse beat stays soft. */
const VERSE_KICK = 0.7, VERSE_HATS = 0.7;

/** Section lengths in bars. */
const INTRO = 8, VERSE = 16, PRE = 8, CHORUS = 16, DROP = 16, BREAK = 8, OUTRO = 8, END = 1;
/** Bars of the snare roll and of the riser before a drop or chorus. */
const ROLL_BARS = 2, RISER_BARS = 2;
/** Bars one chord pattern covers (chord lists below repeat to fill a section). */
const PHRASE = 8, HOOK_BARS = 4;

const COLOR = {kick: PALETTE[0], clap: PALETTE[1], hats: PALETTE[2], fx: PALETTE[9], bass: PALETTE[6], chords: PALETTE[7], pad: PALETTE[5], arp: PALETTE[4],
  lead: PALETTE[8], bell: PALETTE[3], auto: PALETTE[1]};

/** Chords by name: pitch sets (root position) and bass roots. */
const CHORDS = {
  Am: chord("A4", "min"), F: chord("F4", "maj"), C: chord("C4", "maj"), G: chord("G4", "maj"), Dm: chord("D4", "min"), Gadd9: chord("G4", "add9"),
};
const ROOTS = {Am: pitch("A2"), F: pitch("F2"), C: pitch("C2"), G: pitch("G2"), Dm: pitch("D2"), Gadd9: pitch("G2")};
const PROGRESSIONS = {
  intro: ["Am", "F", "C", "G", "Am", "F", "C", "G"],
  verse: ["Am", "F", "C", "G", "Am", "F", "G", "G"],
  pre: ["Dm", "F", "Am", "G", "Dm", "F", "Am", "G"],
  chorus: ["F", "C", "G", "Am", "F", "C", "G", "G"],
  drop: ["F", "C", "G", "Am"],
  breakdown: ["F", "C", "Am", "G", "F", "C", "Am", "G"],
};
/** Registers (MIDI) the chords, the pad and the arpeggio are voiced around. */
const CHORD_CENTER = pitch("A5"), PAD_CENTER = pitch("E5"), ARP_CENTER = pitch("E5");

/** A gentler master loudness stage than the default: the verse, intro and breakdown stay clearly under the chorus and the drops. */
const GENTLE_LOUDNESS = {threshold: -22, ratio: 2, makeup: 10};

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.8, clap: 0.6, hats: 0.45, fx: 0.5, bass: 0.45, chords: 0.95, pad: 0.45, arp: 0.38, lead: 0.9, vocal: 0.85, harmony: 0.55, bell: 0.35, reverb: 0.55, delay: 0.45, master: 0.8};

/** The melodies, one text per bar in sixteenth steps ("-" is a rest). Verse: sung low and syllabic, with a pickup rest on each bar. */
const VERSE_BARS = [
  "-:2 E5:2 E5:2 A5:2 A5:2 G5:4 -:2", "-:2 C5:2 C5:2 F5:2 A5:2 G5:2 F5:4", "-:2 G5:2 G5:2 E5:2 G5:2 C6:4 G5:2", "-:2 B5:2 B5:2 D6:2 B5:2 G5:6",
  "-:2 E5:2 E5:2 A5:2 A5:2 C6:2 B5:2 A5:2", "-:2 C5:2 C5:2 F5:2 A5:2 G5:2 F5:2 F5:2", "-:2 D5:2 G5:2 B5:2 B5:2 A5:2 G5:2 D5:2", "-:2 D5:4 D5:2 G5:4 -:4",
];
/** Pre-chorus (Dm F Am G, twice): rising quarter notes into faster steps. */
const PRE_GROUP = [
  "-:4 D5:4 F5:4 A5:4", "-:4 F5:4 A5:4 C6:4", "-:2 A5:2 A5:2 C6:2 C6:2 E6:2 C6:4", "-:2 D6:2 B5:2 G5:2 B5:2 D6:6",
];
const PRE_BARS = [...PRE_GROUP, ...PRE_GROUP];
/** Breakdown (F C Am G, twice): long, quiet lines. */
const BREAK_GROUP = [
  "-:4 A5:4 A5:4 C6:4", "-:4 G5:4 G5:4 C6:4", "-:2 A5:2 A5:4 C6:4 E6:4", "-:2 D6:4 B5:4 G5:6",
];
const BREAK_BARS = [...BREAK_GROUP, ...BREAK_GROUP];
/** Chorus (F C G Am, F C G G): the soaring tune, sung twice with different words. */
const CHORUS_HALF = [
  "A5:2 C6:2 C6:2 D6:4 C6:2 A5:4", "G5:2 C6:2 C6:2 E6:4 D6:2 C6:4", "D6:4 B5:2 B5:2 G5:4 A5:2 B5:2", "A5:2 C6:2 E6:2 D6:2 C6:2 E6:6",
  "A5:2 C6:2 D6:4 C6:2 A5:2 C6:4", "G5:2 C6:2 E6:4 D6:2 C6:2 G5:4", "B5:2 D6:4 B5:2 G5:2 B5:2 D6:4", "B5:2 D6:2 D6:2 D6:10",
];
const CHORUS_BARS = [...CHORUS_HALF, ...CHORUS_HALF];
const CHORUS_TUNE = joinBars(CHORUS_HALF);
/** The drop hook over F C G Am, and its ending the fourth time round. */
const HOOK_BARS_A = ["C6:2 C6:2 D6:2 C6:2 A5:4 C6:4", "E6:2 E6:2 D6:2 C6:2 G5:4 C6:4", "D6:2 D6:2 B5:2 D6:2 G5:4 B5:4", "C6:2 E6:2 C6:2 A5:2 E6:8"];
const HOOK_BARS_B = [...HOOK_BARS_A.slice(0, 3), "C6:2 E6:2 C6:2 A5:2 G5:4 A5:4"];

/** The sung lead: how much of each note sounds, its velocity, and the vocal's size and brightness. */
const SUNG_GATE = 0.95, SUNG_VEL = 0.8;
const VOICE_LOOK = {formantShift: 2.5, brightness: 0.6, breath: 0.15, vibDepth: 30, port: 0.06, gain: 0.8};
/** The harmony part sings this many scale steps below the lead (a third), in the key of the part. */
const HARMONY_STEPS = -2;
/** The key's root (MIDI) of the sung parts: C, the major scale that A minor shares its notes with. */
const KEY_ROOT = pitch("C5");

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 172
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 10000}), createEffect("reverb", {decay: 2.6, predelay: 0.02, damping: 8000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.35, tone: 5500, mix: 1}), createEffect("eq", {lowCut: 350})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 70, midGain: -3, midFreq: 350})], {volume: LEVEL.kick});
  const clapBus = insert("Clap", COLOR.clap, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.clap, sends: [[reverb, 0.25]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 600, highGain: 2})], {volume: LEVEL.hats, pan: 0.12, sends: [[reverb, 0.07]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 70})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const pump = (threshold = -30) => createEffect("compressor", {threshold, ratio: 6, attack: 0.002, release: 0.14, knee: 3, sidechain: kickBus.id});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30, midGain: 2, midFreq: 700}), createEffect("distortion", {mode: "soft", drive: 0.25, mix: 0.3}), pump(-24)], {volume: LEVEL.bass});
  const chordFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 2});
  const chordBus = insert("Supersaw chords", COLOR.chords, [createEffect("eq", {lowCut: 200}), chordFilter, createEffect("chorus", {mix: 0.3}), pump()], {volume: LEVEL.chords, sends: [[reverb, 0.2], [delay, 0.1]]});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 220}), createEffect("chorus", {rate: 0.35, depth: 8, mix: 0.4}), pump(-34)], {volume: LEVEL.pad, sends: [[reverb, 0.35]]});
  const arpBus = insert("Arp", COLOR.arp, [createEffect("eq", {lowCut: 300}), pump(-34)], {volume: LEVEL.arp, pan: 0.2, sends: [[delay, 0.4], [reverb, 0.2]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 280, highGain: 2}), createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.01, release: 0.12}), pump(-32)],
    {volume: LEVEL.lead, sends: [[delay, 0.2], [reverb, 0.25]]});
  const vocalBus = insert("Vocal", COLOR.lead, [createEffect("eq", {lowCut: 160, highGain: 1.5}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.12, makeup: 3})],
    {volume: LEVEL.vocal, sends: [[delay, 0.15], [reverb, 0.3]]});
  const harmonyBus = insert("Harmony", COLOR.lead, [createEffect("eq", {lowCut: 200, highGain: 1})], {volume: LEVEL.harmony, pan: 0.25, sends: [[reverb, 0.35]]});
  const bellBus = insert("Bell", COLOR.bell, [createEffect("eq", {lowCut: 500})], {volume: LEVEL.bell, pan: -0.25, sends: [[delay, 0.3], [reverb, 0.4]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master, GENTLE_LOUDNESS);
  const mixer = [master, kickBus, clapBus, hatBus, fxBus, bassBus, chordBus, padBus, arpBus, leadBus, vocalBus, harmonyBus, bellBus, reverb, delay];

  const drum = (name, sample, bus) => createChannel(name, "sampler", {sample}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-909", kickBus);
  const clap = drum("Clap", "clap", clapBus);
  const snare = drum("Snare", "snare-tight", clapBus);
  const hat = drum("Closed hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const shaker = drum("Shaker", "shaker", hatBus);
  const tomHigh = drum("Tom high", "tom-high", clapBus);
  const tomLow = drum("Tom low", "tom-low", clapBus);
  const crash = drum("Crash", "crash", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const bass = createChannel("Bass", "synth", {wave1: "saw", wave2: "square", oscMix: 0.3, sub: 0.4, cutoff: 800, resonance: 3, filterEnv: 2, keyTrack: 0.3,
    fD: 0.1, fS: 0.3, aA: 0.002, aD: 0.15, aS: 0.7, aR: 0.04, mono: true, gain: 0.55}, {color: COLOR.bass, mixer: bassBus.id});
  const chords = createChannel("Supersaw chords", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 18, unison: 5, spread: 55, cutoff: 5500, resonance: 1.2, filterEnv: 1,
    fD: 0.3, fS: 0.6, aA: 0.005, aD: 0.3, aS: 0.8, aR: 0.2, gain: 0.4}, {color: COLOR.chords, mixer: chordBus.id});
  const pad = createChannel("Warm pad", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 10, unison: 4, spread: 22, cutoff: 1800, resonance: 1, keyTrack: 0.5,
    aA: 0.5, aD: 1, aS: 0.85, aR: 1.2, lfoRate: 0.2, lfoCutoff: 0.3, gain: 0.25}, {color: COLOR.pad, mixer: padBus.id});
  const arp = createChannel("Pluck arp", "synth", {wave1: "square", wave2: "saw", oscMix: 0.3, osc2Semi: 12, cutoff: 2800, resonance: 2, filterEnv: 2.5, keyTrack: 0.5,
    fD: 0.12, fS: 0.1, aD: 0.18, aS: 0.1, aR: 0.1, gain: 0.4}, {color: COLOR.arp, mixer: arpBus.id});
  const lead = createChannel("Supersaw lead", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 14, unison: 7, spread: 45, cutoff: 6500, resonance: 1.2, filterEnv: 1.2,
    fD: 0.25, fS: 0.55, aA: 0.003, aD: 0.2, aS: 0.75, aR: 0.14, lfoRate: 5.5, lfoPitch: 5, gain: 0.5}, {color: COLOR.lead, mixer: leadBus.id});
  const vocal = createChannel("Lead vocal", "voice", VOICE_LOOK, {color: COLOR.lead, mixer: vocalBus.id});
  const harmony = createChannel("Harmony vocal", "voice", {...VOICE_LOOK, formantShift: VOICE_LOOK.formantShift - 1, gain: 0.7}, {color: COLOR.lead, mixer: harmonyBus.id});
  const bell = createChannel("Glass bell", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 3.5, ratio3: 5.2, index2: 3, index3: 1.5, mD: 1.2, mS: 0, aD: 2.5, aS: 0, aR: 1.5, gain: 0.4},
    {color: COLOR.bell, mixer: bellBus.id});
  const channels = [kick, clap, snare, hat, openHat, shaker, tomHigh, tomLow, crash, impact, riser, reverseCrash, bass, chords, pad, arp, lead, vocal, harmony, bell];

  // Drums: half-time, snare once a bar on beat 3. The verse is sparse, the chorus busier, the drop busiest; the pre-chorus goes to four on the floor.
  const four = hits("x...x...x...x...");
  const beatVerse = pattern("Beat (verse)", 1, COLOR.kick, [[kick, scaleVel(humanize(hits("x.........x....."), {seed: 1, vel: 0.03}), VERSE_KICK)], [clap, hits("........o.......")],
    [snare, hits("........o.......")], [hat, scaleVel(humanize(hits("o.o.o.o.o.o.o.o."), {seed: 2, vel: 0.06}), VERSE_HATS)]]);
  const beatChorus = pattern("Beat (chorus)", 1, COLOR.kick, [[kick, humanize(hits("x.....x...x....."), {seed: 3, vel: 0.03})], [clap, hits("........x.......")], [snare, hits("........x.......")],
    [hat, humanize(hits("xoxoxoxoxoxoxoxo"), {seed: 4, vel: 0.06})], [openHat, humanize(hits("..x...x...x...x."), {seed: 5, vel: 0.05})], [shaker, humanize(hits("gogogogogogogogo"), {seed: 6})]]);
  const beatDrop = pattern("Beat (drop)", 1, COLOR.kick, [[kick, humanize(hits("x.....x...x.x..."), {seed: 7, vel: 0.03})], [clap, hits("........X.......")], [snare, hits("........x.......")],
    [hat, humanize(hits("xoxoxoxoxoxoxoxo"), {seed: 8, vel: 0.06})], [openHat, humanize(hits("..x...x...x...x."), {seed: 9, vel: 0.05})], [shaker, humanize(hits("ogogogogogogogog"), {seed: 10})]]);
  const beatPre = pattern("Beat (pre-chorus)", 1, COLOR.kick, [[kick, humanize(four, {seed: 11, vel: 0.03})], [clap, hits("........x.......")], [snare, hits("..g...g...g...g.")],
    [hat, humanize(hits("xoxoxoxoxoxoxoxo"), {seed: 12, vel: 0.06})]]);
  const beatIntro = pattern("Beat (intro)", 1, COLOR.kick, [[hat, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 13, vel: 0.06})], [shaker, hits("..g...g...g...g.")]]);
  const fill = pattern("Tom fill", 1, COLOR.clap, [[tomHigh, hits("x.x.x.x.........")], [tomLow, hits("........x.x.xxxx")], [clap, hits("....x...........")]]);
  const roll = pattern("Snare roll", ROLL_BARS, COLOR.clap, [[snare, snareRoll(ROLL_BARS)]]);
  const crashHit = pattern("Crash + impact", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("x")]]);
  const riseUp = pattern("Riser", RISER_BARS, COLOR.fx, [[riser, hits("x")], [reverseCrash, hits("x", {offset: (RISER_BARS - 1) * BAR})]]);
  const kickEnd = pattern("Kick end", 1, COLOR.kick, [[kick, hits("X")], [crash, hits("X")]]);

  /** Chord pitch sets for a progression of chord names, moved up `semis` semitones, voiced smoothly around `center`. */
  const voiced = (names, center, semis = 0) => voiceLead(names.map(name => CHORDS[name].map(tone => tone + semis)), center);
  const roots = (names, semis = 0) => names.map(name => ROOTS[name] + semis);
  const rolling = withSemis(hits("x.xxx.xxx.xxx.xx", {dur: 20}), [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12]);
  const longBass = hits("x.......x.......", {dur: 7 * STEP});
  const stab = hits("x..x..x...x.x...", {dur: 40});
  const sustain = [{tick: 0, dur: BAR - 6, vel: 0.65}];
  const arpOptions = {stepTicks: STEP, order: [0, 1, 2, 1, 2, 1, 0, 1], octaves: 2};

  /** The chord parts of a section over a progression, in a key `semis` above A minor: bass, stabs, pad and arpeggio patterns. */
  const parts = (label, names, semis, {bassRhythm = rolling, chordRhythm = stab, arpVel = 0.75, seed = 20} = {}) => {
    const bars = names.length;
    const chordSets = voiced(names, CHORD_CENTER, semis);
    return {
      bass: pattern(`Bass (${label})`, bars, COLOR.bass, [[bass, humanize(slotNotes(roots(names, semis), BAR, bassRhythm), {seed, vel: 0.05})]]),
      chords: pattern(`Chords (${label})`, bars, COLOR.chords, [[chords, humanize(slotNotes(chordSets, BAR, chordRhythm), {seed: seed + 1, vel: 0.05})]]),
      pad: pattern(`Pad (${label})`, bars, COLOR.pad, [[pad, slotNotes(voiced(names, PAD_CENTER, semis), BAR, sustain)]]),
      arp: pattern(`Arp (${label})`, bars, COLOR.arp, [[arp, humanize(arpeggio(voiced(names, ARP_CENTER, semis), BAR, {...arpOptions, vel: arpVel}), {seed: seed + 2, vel: 0.05})]]),
    };
  };
  const intro = parts("intro", PROGRESSIONS.intro, 0, {bassRhythm: longBass, arpVel: 0.55, seed: 20});
  const verse = parts("verse", PROGRESSIONS.verse, 0, {bassRhythm: longBass, arpVel: 0.35, seed: 30});
  verse.bass.notes[bass.id].forEach(note => { note.vel *= VERSE_DRIVE; });
  const pre = parts("pre-chorus", PROGRESSIONS.pre, 0, {arpVel: 0.7, seed: 40});
  const breakdown = parts("breakdown", PROGRESSIONS.breakdown, 0, {bassRhythm: longBass, arpVel: 0.5, seed: 50});
  const chorusIn = key => parts(key ? "chorus up" : "chorus", PROGRESSIONS.chorus, key, {seed: 60 + key});
  const dropIn = key => parts(key ? "drop up" : "drop", PROGRESSIONS.drop, key, {chordRhythm: sustain, seed: 80 + key});
  const chorusOne = chorusIn(0), chorusTwo = chorusIn(KEY_CHANGE), dropOne = dropIn(0), dropTwo = dropIn(KEY_CHANGE);
  const outro = parts("outro", PROGRESSIONS.verse.slice(0, 4), KEY_CHANGE, {bassRhythm: longBass, arpVel: 0.6, seed: 100});

  // Sung parts and the tune on the bell
  const sungOptions = {gate: SUNG_GATE, vel: SUNG_VEL};
  const sungPattern = (name, bars, melodyBars, lyricBars, semis = 0) => pattern(name, bars, COLOR.lead, [[vocal, transpose(sing(melodyBars, lyricBars, sungOptions), semis)]]);
  const harmonyPattern = (name, bars, melodyBars, lyricBars, semis = 0) => pattern(name, bars, COLOR.lead,
    [[harmony, scaleVel(diatonicShift(transpose(sing(melodyBars, lyricBars, sungOptions), semis), KEY_ROOT + semis, HARMONY_STEPS), 0.9)]]);
  const verseOne = sungPattern("Verse vocal 1", PHRASE, VERSE_BARS, WORDS.verseOne), verseTwo = sungPattern("Verse vocal 2", PHRASE, VERSE_BARS, WORDS.verseTwo);
  const preVocal = sungPattern("Pre-chorus vocal", PHRASE, PRE_BARS, WORDS.pre);
  const breakVocal = sungPattern("Breakdown vocal", PHRASE, BREAK_BARS, WORDS.breakdown);
  const chorusVocal = sungPattern("Chorus vocal", CHORUS, CHORUS_BARS, WORDS.chorus), chorusVocalUp = sungPattern("Chorus vocal up", CHORUS, CHORUS_BARS, WORDS.chorus, KEY_CHANGE);
  const secondHalf = {melody: CHORUS_BARS.slice(PHRASE), words: WORDS.chorus.slice(PHRASE)};
  const harmonyHalf = harmonyPattern("Chorus harmony", PHRASE, secondHalf.melody, secondHalf.words);
  const harmonyFull = harmonyPattern("Chorus harmony up", CHORUS, CHORUS_BARS, WORDS.chorus, KEY_CHANGE);
  const bellTune = (name, bars, text, semis, vel) => pattern(name, bars, COLOR.bell, [[bell, humanize(transpose(melody(text, {gate: 0.9, vel}), semis + 12), {seed: 110, vel: 0.05})]]);
  const bellChorus = bellTune("Bell (chorus tune)", PHRASE, CHORUS_TUNE, 0, 0.45), bellChorusUp = bellTune("Bell (chorus tune up)", PHRASE, CHORUS_TUNE, KEY_CHANGE, 0.45);
  const hook = (name, bars, semis, octave = 0) => pattern(name, HOOK_BARS, COLOR.lead, [[lead, humanize(transpose(melody(joinBars(bars), {gate: 0.85}), semis + octave), {seed: 120, vel: 0.04})]]);
  const hookA = hook("Hook", HOOK_BARS_A, 0), hookB = hook("Hook (end)", HOOK_BARS_B, 0);
  const hookUpA = hook("Hook up", HOOK_BARS_A, KEY_CHANGE), hookUpB = hook("Hook up (end)", HOOK_BARS_B, KEY_CHANGE);
  const hookHighA = hook("Hook octave", HOOK_BARS_A, KEY_CHANGE, 12), hookHighB = hook("Hook octave (end)", HOOK_BARS_B, KEY_CHANGE, 12);
  const bellHook = bellTune("Bell (hook)", HOOK_BARS, joinBars(HOOK_BARS_A), 0, 0.5);

  // The last bar: a long chord
  const endChord = pattern("Chord (end)", 1, COLOR.chords, [[chords, slotNotes([CHORDS.Am.map(tone => tone + KEY_CHANGE).concat(CHORDS.Am[0] + KEY_CHANGE + 14)], BAR, [{tick: 0, dur: BAR, vel: 0.7}])]]);

  // Automation
  const chordSweep = automation("Chord filter build", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 400], [PRE * BAR, 20000]]);
  const padFade = automation("Pad fade", COLOR.auto, param(padBus, "volume"), [[0, LEVEL.pad], [OUTRO * BAR, 0]]);
  const arpFade = automation("Arp fade", COLOR.auto, param(arpBus, "volume"), [[0, LEVEL.arp], [OUTRO * BAR, 0]]);

  const rows = [["Kick", COLOR.kick], ["Fills", COLOR.clap], ["FX", COLOR.fx], ["Bass", COLOR.bass], ["Chords", COLOR.chords], ["Pad", COLOR.pad], ["Arp", COLOR.arp], ["Vocal", COLOR.lead],
    ["Harmony", COLOR.lead], ["Lead", COLOR.lead], ["Lead octave", COLOR.lead], ["Bell", COLOR.bell], ["Chord filter", COLOR.auto], ["Pad volume", COLOR.auto], ["Arp volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const crashes = [crashHit, rest(PHRASE - 1), crashHit];
  const drop = (beat, bassPart, chordPart, padPart, arpPart, leadHooks, extra = {}) => ({
    Kick: beat, Fills: [rest(DROP - 1), fill], Bass: bassPart, Chords: chordPart, Pad: padPart, Arp: arpPart, Lead: leadHooks, FX: crashes, ...extra,
  });
  const sections = [
    {name: "Intro", bars: INTRO, play: {Kick: [rest(4), place(beatIntro, 4)], Pad: intro.pad, Arp: [rest(4), place(intro.arp, 4)], Bell: [rest(4), place(bellHook, 4)], FX: [rest(INTRO - RISER_BARS), riseUp]}},
    {name: "Verse", bars: VERSE, play: {Kick: beatVerse, Fills: [rest(VERSE - 1), fill], Bass: verse.bass, Pad: verse.pad, Arp: verse.arp, Vocal: [verseOne, verseTwo]}},
    {name: "Pre-chorus", bars: PRE, play: {Kick: beatPre, Bass: pre.bass, Chords: pre.chords, "Chord filter": chordSweep, Pad: pre.pad, Arp: pre.arp, Vocal: preVocal,
      Fills: [rest(PRE - ROLL_BARS), roll], FX: [rest(PRE - RISER_BARS), riseUp]}},
    {name: "Chorus", bars: CHORUS, play: {Kick: beatChorus, Fills: [rest(CHORUS - 1), fill], Bass: chorusOne.bass, Chords: chorusOne.chords, Pad: chorusOne.pad, Arp: chorusOne.arp,
      Vocal: chorusVocal, Harmony: [rest(PHRASE), harmonyHalf], Bell: [bellChorus, bellChorus], FX: crashes}},
    {name: "Drop", bars: DROP, play: drop(beatDrop, dropOne.bass, dropOne.chords, dropOne.pad, dropOne.arp, [hookA, hookA, hookA, hookB])},
    {name: "Breakdown", bars: BREAK, play: {Pad: breakdown.pad, Bell: [bellChorus], Vocal: breakVocal, Bass: [rest(BREAK / 2), place(breakdown.bass, BREAK / 2)],
      Fills: [rest(BREAK - ROLL_BARS), roll], FX: [rest(BREAK - RISER_BARS), riseUp]}},
    {name: "Pre-chorus B", bars: PRE, play: {Kick: beatPre, Bass: pre.bass, Chords: pre.chords, "Chord filter": chordSweep, Pad: pre.pad, Arp: pre.arp, Vocal: preVocal,
      Fills: [rest(PRE - ROLL_BARS), roll], FX: [rest(PRE - RISER_BARS), riseUp]}},
    {name: "Chorus B", bars: CHORUS, play: {Kick: beatChorus, Fills: [rest(CHORUS - 1), fill], Bass: chorusTwo.bass, Chords: chorusTwo.chords, Pad: chorusTwo.pad, Arp: chorusTwo.arp,
      Vocal: chorusVocalUp, Harmony: harmonyFull, Bell: [bellChorusUp, bellChorusUp], FX: crashes}},
    {name: "Drop B", bars: DROP, play: drop(beatDrop, dropTwo.bass, dropTwo.chords, dropTwo.pad, dropTwo.arp, [hookUpA, hookUpA, hookUpA, hookUpB], {"Lead octave": [hookHighA, hookHighA, hookHighA, hookHighB]})},
    {name: "Outro", bars: OUTRO, play: {Kick: beatVerse, Bass: outro.bass, Pad: outro.pad, Arp: outro.arp, "Pad volume": padFade, "Arp volume": arpFade}},
    {name: "End", bars: END, play: {Kick: kickEnd, Chords: endChord}},
  ];
  return buildProject({name: "Flight Under Ice", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
