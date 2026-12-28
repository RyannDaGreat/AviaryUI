/**
 * "Mayday Signal": an original melodic electro song at 140 BPM with a half-time feel (the snare lands once a bar, on beat 3),
 * in D minor. A lighthouse keeper keys a distress call into a dying storm. The hook is the call itself: the word MAYDAY in
 * Morse code (--  .-  -.--  -..  .-  -.--), played as a tune on a radio beep in the intro and outro and on a supersaw lead in the
 * drops. Sung by the Penguin Voice (a lead and, in the choruses, a harmony a third below). Original melody and original
 * words (mayday-signal_words.js). It is not a cover of any existing song.
 *
 * Form (bars): intro 8 (piano, radio static, the Morse beeps), verse 16, pre-chorus 8, chorus 16, drop 16, breakdown 8,
 * pre-chorus 8, chorus 16 (up a whole step, harmony the whole way), drop 16 (up a step, octave-doubled lead), outro 8 (home in D minor), end 1:
 * 121 bars, about 3:27.
 *
 * Harmony (one chord per bar): intro Dm Bb F C (twice); verse Dm Bb F C Dm Bb Gm A (twice); pre-chorus Gm Bb F C Gm Bb A A;
 * chorus Dm Bb F C Dm Bb C A (twice); drop Dm Bb F C (four times); breakdown Bb F Gm A Dm Bb F C; outro Dm Bb F C (back in D minor, so the end flows into the intro).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, withSemis, humanize, transpose, scaleVel, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";
import {sing, diatonicShift} from "./sing.js";
import {WORDS} from "./mayday-signal_words.js";
import {TOKENS} from "./mayday-signal_tokens.js";

export const BPM = 140;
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
/** Bars one sung phrase covers, and bars of the Morse hook. */
const PHRASE = 8, HOOK_BARS = 4;

const COLOR = {kick: PALETTE[0], clap: PALETTE[1], hats: PALETTE[2], fx: PALETTE[9], bass: PALETTE[6], chords: PALETTE[7], pad: PALETTE[5], piano: PALETTE[3],
  beep: PALETTE[4], static: PALETTE[2], lead: PALETTE[8], vocal: PALETTE[1], auto: PALETTE[1]};

/** Chords by name: pitch sets (root position) and bass roots. */
const CHORDS = {
  Dm: chord("D4", "min"), Bb: chord("Bb3", "maj"), F: chord("F4", "maj"), C: chord("C4", "maj"), Gm: chord("G4", "min"), A: chord("A4", "maj"),
};
const ROOTS = {Dm: pitch("D2"), Bb: pitch("Bb2"), F: pitch("F2"), C: pitch("C2"), Gm: pitch("G2"), A: pitch("A2")};
const PROGRESSIONS = {
  intro: ["Dm", "Bb", "F", "C", "Dm", "Bb", "F", "C"],
  verse: ["Dm", "Bb", "F", "C", "Dm", "Bb", "Gm", "A"],
  pre: ["Gm", "Bb", "F", "C", "Gm", "Bb", "A", "A"],
  chorus: ["Dm", "Bb", "F", "C", "Dm", "Bb", "C", "A"],
  drop: ["Dm", "Bb", "F", "C"],
  breakdown: ["Bb", "F", "Gm", "A", "Dm", "Bb", "F", "C"],
};
/** Registers (MIDI) the chords, the pad, the piano and its left hand are voiced around. */
const CHORD_CENTER = pitch("A5"), PAD_CENTER = pitch("E5"), PIANO_CENTER = pitch("A5");

/** A gentler master loudness stage than the default: the verse, intro and breakdown stay clearly under the chorus and the drops. */
const GENTLE_LOUDNESS = {threshold: -22, ratio: 2, makeup: 10};

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.8, clap: 0.6, hats: 0.45, fx: 0.5, bass: 0.45, chords: 0.9, pad: 0.45, piano: 0.7, beep: 0.5, static: 0.5, lead: 0.9, vocal: 0.85, harmony: 0.55,
  reverb: 0.55, delay: 0.45, master: 0.8};

/** Morse code of the letters of the hook word: dit ".", dah "-". */
const MORSE = {A: ".-", D: "-..", M: "--", Y: "-.--"};
/** Morse timing in sixteenth steps: a dah is three dits, a mark is followed by one dit of silence, a letter by two (the standard seven-dit letter space does not fit four bars). */
const DIT = 1, DAH = 3, MARK_GAP = 1, LETTER_GAP = 2;
/** The word keyed by the hook, and the pitch of each of its 17 marks (M 2, A 2, Y 4, D 3, A 2, Y 4), written to sit on Dm, Bb, F, C one bar each. */
const HOOK_WORD = "MAYDAY";
const HOOK_PITCHES = ["A5", "A5", "D6", "F6", "F6", "D6", "Bb5", "D6", "A5", "C6", "C6", "F6", "C6", "E6", "C6", "G5", "C6"];
/** The answer to the hook (four bars over Dm Bb F C) and its last bar when the hook comes round the last time. */
const ANSWER_BARS = ["F6:6 E6:2 D6:8", "Bb5:6 D6:2 F6:8", "A5:6 C6:2 F6:8", "E6:4 D6:4 C6:8"];
const ANSWER_END_BARS = [...ANSWER_BARS.slice(0, 3), "G5:4 C6:4 E6:8"];

/** The melodies, one text per bar in sixteenth steps ("-" is a rest). Verse (Dm Bb F C Dm Bb Gm A): sung low and syllabic, a pickup rest on each bar. */
const VERSE_BARS = [
  "-:2 D5:2 F5:2 A5:4 G5:6", "-:2 F5:2 F5:2 G5:2 Bb5:2 A5:6", "-:2 A5:2 A5:2 C6:4 A5:6", "-:2 G5:2 G5:2 E5:2 G5:2 C6:6",
  "-:2 D5:2 F5:4 A5:2 D6:6", "-:2 D6:2 D6:2 C6:2 Bb5:2 A5:6", "-:2 Bb5:2 Bb5:2 A5:2 G5:2 A5:2 Bb5:4", "-:2 A5:2 A5:2 C#6:2 E6:2 D6:6",
];
/** Pre-chorus (Gm Bb F C Gm Bb A A): it climbs, and the last bar calls the word. */
const PRE_BARS = [
  "-:2 G5:2 G5:2 Bb5:2 D6:8", "-:4 F5:4 Bb5:4 D6:4", "-:2 A5:2 A5:2 C6:2 E6:8", "-:2 G5:2 C6:2 E6:2 D6:8",
  "-:4 G5:4 Bb5:4 D6:4", "-:4 Bb5:4 D6:4 F6:4", "-:4 A5:4 C#6:4 E6:4", "-:6 E6:4 A5:6",
];
/** Breakdown (Bb F Gm A, then Dm Bb F C, the chords of the Morse hook): long, quiet lines. */
const BREAK_BARS = [
  "-:4 D6:4 C6:4 Bb5:4", "-:4 C6:4 A5:4 F5:4", "-:4 G5:4 Bb5:4 D6:4", "-:4 C#6:4 E6:4 A5:4",
  "-:4 D6:4 D6:4 F6:4", "-:4 D6:4 Bb5:4 D6:4", "-:4 A5:4 C6:4 C6:4", "-:4 E6:4 C6:8",
];
/** Chorus (Dm Bb F C Dm Bb C A, twice): the call, then the plea. */
const CHORUS_HALF = [
  "D6:3 A5:3 D6:3 F6:7", "-:2 D6:2 D6:2 C6:2 Bb5:8", "-:2 C6:2 C6:2 A5:2 C6:8", "-:2 E6:2 D6:2 C6:2 G5:8",
  "D6:3 A5:3 D6:3 F6:7", "-:2 D6:2 D6:2 F6:2 D6:8", "-:4 E6:4 D6:4 C6:4", "-:6 C#6:4 E6:6",
];
const CHORUS_BARS = [...CHORUS_HALF, ...CHORUS_HALF];
const CHORUS_TUNE = joinBars(CHORUS_HALF);

/** The sung lead: how much of each note sounds, its velocity, and the vocal's size and brightness. */
const SUNG_GATE = 0.95, SUNG_VEL = 0.8;
const VOICE_LOOK = {formantShift: 2.5, brightness: 0.6, breath: 0.15, vibDepth: 30, port: 0.06, gain: 0.8};
/** The harmony part sings this many scale steps below the lead (a third), in the key of the part. */
const HARMONY_STEPS = -2;
/** The key's root (MIDI) of the sung parts: F, the major scale that D minor shares its notes with. */
const KEY_ROOT = pitch("F5");

/**
 * Pure function. The melody text of a word keyed in Morse code, padded with a rest to `totalSteps` sixteenths.
 *
 * Args:
 *     word (string): letters of MORSE, e.g. "MAYDAY"
 *     pitches (string[]): one pitch name per mark (dit or dah), in order
 *     totalSteps (number): length of the text in sixteenths; throws if the word does not fit
 *
 * Returns:
 *     string: a melody() text
 *
 * Examples:
 *     >>> morseText("MA", ["A5", "A5", "D6", "F6"], 16)  // "A5:3 -:1 A5:3 -:2 D6:1 -:1 F6:3 -:2"  (M = dah dah, A = dit dah)
 *     >>> morseText("A", ["C6"], 8)                       // throws: 1 pitch for 2 marks
 */
export function morseText(word, pitches, totalSteps) {
  const tokens = [];
  let used = 0, next = 0;
  [...word].forEach((letter, index) => {
    if (!MORSE[letter]) throw new Error(`morseText: no Morse code for "${letter}"`);
    if (index) { tokens.push(`-:${LETTER_GAP}`); used += LETTER_GAP; }
    [...MORSE[letter]].forEach((mark, markIndex) => {
      if (markIndex) { tokens.push(`-:${MARK_GAP}`); used += MARK_GAP; }
      const steps = mark === "." ? DIT : DAH;
      tokens.push(`${pitches[next++]}:${steps}`);
      used += steps;
    });
  });
  const marks = [...word].reduce((sum, letter) => sum + MORSE[letter].length, 0);
  if (marks !== pitches.length) throw new Error(`morseText: ${pitches.length} pitches for ${marks} marks`);
  if (used > totalSteps) throw new Error(`morseText: "${word}" takes ${used} steps, more than ${totalSteps}`);
  if (used < totalSteps) tokens.push(`-:${totalSteps - used}`);
  return tokens.join(" ");
}

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 140
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 10000}), createEffect("reverb", {decay: 3, predelay: 0.02, damping: 7500, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.4, pingpong: true, tone: 5500, mix: 1}), createEffect("eq", {lowCut: 350})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 70, midGain: -3, midFreq: 350})], {volume: LEVEL.kick});
  const clapBus = insert("Clap", COLOR.clap, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.clap, sends: [[reverb, 0.25]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 600, highGain: 2})], {volume: LEVEL.hats, pan: 0.12, sends: [[reverb, 0.07]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 70})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const pump = (threshold = -30, release = 0.16) => createEffect("compressor", {threshold, ratio: 6, attack: 0.002, release, knee: 3, sidechain: kickBus.id});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30, midGain: 2, midFreq: 700}), createEffect("distortion", {mode: "soft", drive: 0.25, mix: 0.3}), pump(-24)], {volume: LEVEL.bass});
  const chordFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 2});
  const chordBus = insert("Supersaw chords", COLOR.chords, [createEffect("eq", {lowCut: 200}), chordFilter, createEffect("chorus", {mix: 0.3}), pump()], {volume: LEVEL.chords, sends: [[reverb, 0.2], [delay, 0.1]]});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 220}), createEffect("chorus", {rate: 0.35, depth: 8, mix: 0.4}), pump(-34)], {volume: LEVEL.pad, sends: [[reverb, 0.4]]});
  const pianoBus = insert("Piano", COLOR.piano, [createEffect("eq", {lowCut: 90, highCut: 9000})], {volume: LEVEL.piano, pan: -0.1, sends: [[reverb, 0.35], [delay, 0.12]]});
  const beepBus = insert("Beep", COLOR.beep, [createEffect("eq", {lowCut: 500, highCut: 6000})], {volume: LEVEL.beep, pan: 0.2, sends: [[delay, 0.45], [reverb, 0.35]]});
  const staticBus = insert("Static", COLOR.static, [createEffect("eq", {lowCut: 1200})], {volume: LEVEL.static, pan: -0.15});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 280, highGain: 2}), createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.01, release: 0.12}), pump(-32)],
    {volume: LEVEL.lead, sends: [[delay, 0.2], [reverb, 0.25]]});
  const vocalBus = insert("Vocal", COLOR.vocal, [createEffect("eq", {lowCut: 160, highGain: 1.5}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.12, makeup: 3})],
    {volume: LEVEL.vocal, sends: [[delay, 0.15], [reverb, 0.3]]});
  const harmonyBus = insert("Harmony", COLOR.vocal, [createEffect("eq", {lowCut: 200, highGain: 1})], {volume: LEVEL.harmony, pan: 0.25, sends: [[reverb, 0.35]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master, GENTLE_LOUDNESS);
  const mixer = [master, kickBus, clapBus, hatBus, fxBus, bassBus, chordBus, padBus, pianoBus, beepBus, staticBus, leadBus, vocalBus, harmonyBus, reverb, delay];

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
  const pad = createChannel("Strings pad", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 10, unison: 4, spread: 22, cutoff: 2200, resonance: 1, keyTrack: 0.5,
    aA: 0.6, aD: 1, aS: 0.85, aR: 1.2, lfoRate: 5.2, lfoPitch: 5, gain: 0.25}, {color: COLOR.pad, mixer: padBus.id});
  const piano = createChannel("Piano", "synth", {wave1: "triangle", wave2: "sine", oscMix: 0.25, osc2Semi: 12, unison: 2, spread: 8, cutoff: 3500, resonance: 0.8, filterEnv: 0.5, keyTrack: 0.5,
    fD: 0.4, fS: 0.3, aA: 0.004, aD: 1.3, aS: 0.15, aR: 0.5, gain: 0.4}, {color: COLOR.piano, mixer: pianoBus.id});
  const beep = createChannel("Radio beep", "synth", {wave1: "square", wave2: "sine", oscMix: 0.35, cutoff: 3800, resonance: 1.5, keyTrack: 0.4, aA: 0.002, aD: 0.05, aS: 0.9, aR: 0.03,
    mono: true, gain: 0.35}, {color: COLOR.beep, mixer: beepBus.id});
  const staticNoise = createChannel("Radio static", "synth", {wave1: "sine", wave2: "sine", noise: 1, filterType: "highpass", cutoff: 2500, resonance: 1.2, keyTrack: 0,
    aA: 0.4, aD: 0.5, aS: 1, aR: 1.5, lfoRate: 0.3, lfoCutoff: 1, gain: 0.12}, {color: COLOR.static, mixer: staticBus.id});
  const lead = createChannel("Supersaw lead", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 14, unison: 7, spread: 45, cutoff: 6500, resonance: 1.2, filterEnv: 1.2,
    fD: 0.25, fS: 0.55, aA: 0.003, aD: 0.2, aS: 0.75, aR: 0.14, lfoRate: 5.5, lfoPitch: 5, gain: 0.5}, {color: COLOR.lead, mixer: leadBus.id});
  const vocal = createChannel("Lead vocal", "voice", VOICE_LOOK, {color: COLOR.vocal, mixer: vocalBus.id});
  const harmony = createChannel("Harmony vocal", "voice", {...VOICE_LOOK, formantShift: VOICE_LOOK.formantShift - 1, gain: 0.7}, {color: COLOR.vocal, mixer: harmonyBus.id});
  const channels = [kick, clap, snare, hat, openHat, shaker, tomHigh, tomLow, crash, impact, riser, reverseCrash, bass, chords, pad, piano, beep, staticNoise, lead, vocal, harmony];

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
  const pianoOrder = [0, 1, 2, 3, 2, 1, 2, 1];

  /** The chord parts of a section over a progression, in a key `semis` above D minor: bass, stabs, pad and piano patterns. */
  const parts = (label, names, semis, {bassRhythm = rolling, chordRhythm = stab, pianoVel = 0.7, seed = 20} = {}) => {
    const bars = names.length;
    return {
      bass: pattern(`Bass (${label})`, bars, COLOR.bass, [[bass, humanize(slotNotes(roots(names, semis), BAR, bassRhythm), {seed, vel: 0.05})]]),
      chords: pattern(`Chords (${label})`, bars, COLOR.chords, [[chords, humanize(slotNotes(voiced(names, CHORD_CENTER, semis), BAR, chordRhythm), {seed: seed + 1, vel: 0.05})]]),
      pad: pattern(`Pad (${label})`, bars, COLOR.pad, [[pad, slotNotes(voiced(names, PAD_CENTER, semis), BAR, sustain)]]),
      piano: pattern(`Piano (${label})`, bars, COLOR.piano, [[piano, humanize(arpeggio(voiced(names, PIANO_CENTER, semis), BAR,
        {stepTicks: STEP * 2, order: pianoOrder, octaves: 2, vel: pianoVel, gate: 1.6}), {seed: seed + 2, vel: 0.05, timing: 2})]]),
    };
  };
  const intro = parts("intro", PROGRESSIONS.intro, 0, {bassRhythm: longBass, pianoVel: 0.6, seed: 20});
  const verse = parts("verse", PROGRESSIONS.verse, 0, {bassRhythm: longBass, pianoVel: 0.4, seed: 30});
  verse.bass.notes[bass.id].forEach(note => { note.vel *= VERSE_DRIVE; });
  const pre = parts("pre-chorus", PROGRESSIONS.pre, 0, {pianoVel: 0.65, seed: 40});
  const breakdown = parts("breakdown", PROGRESSIONS.breakdown, 0, {bassRhythm: longBass, pianoVel: 0.55, seed: 50});
  const chorusIn = key => parts(key ? "chorus up" : "chorus", PROGRESSIONS.chorus, key, {seed: 60 + key});
  const dropIn = key => parts(key ? "drop up" : "drop", PROGRESSIONS.drop, key, {chordRhythm: sustain, seed: 80 + key});
  const chorusOne = chorusIn(0), chorusTwo = chorusIn(KEY_CHANGE), dropOne = dropIn(0), dropTwo = dropIn(KEY_CHANGE);
  const outro = parts("outro", PROGRESSIONS.intro.slice(0, 4), 0, {bassRhythm: longBass, pianoVel: 0.6, seed: 100});

  // Sung parts
  const sungOptions = {tokens: TOKENS, gate: SUNG_GATE, vel: SUNG_VEL};
  const sungPattern = (name, bars, melodyBars, lyricBars, semis = 0) => pattern(name, bars, COLOR.vocal, [[vocal, transpose(sing(melodyBars, lyricBars, sungOptions), semis)]]);
  const harmonyPattern = (name, bars, melodyBars, lyricBars, semis = 0) => pattern(name, bars, COLOR.vocal,
    [[harmony, scaleVel(diatonicShift(transpose(sing(melodyBars, lyricBars, sungOptions), semis), KEY_ROOT + semis, HARMONY_STEPS), 0.9)]]);
  const verseOne = sungPattern("Verse vocal 1", PHRASE, VERSE_BARS, WORDS.verseOne), verseTwo = sungPattern("Verse vocal 2", PHRASE, VERSE_BARS, WORDS.verseTwo);
  const preVocal = sungPattern("Pre-chorus vocal", PHRASE, PRE_BARS, WORDS.pre);
  const breakVocal = sungPattern("Breakdown vocal", PHRASE, BREAK_BARS, WORDS.breakdown);
  const chorusVocal = sungPattern("Chorus vocal", CHORUS, CHORUS_BARS, WORDS.chorus), chorusVocalUp = sungPattern("Chorus vocal up", CHORUS, CHORUS_BARS, WORDS.chorus, KEY_CHANGE);
  const harmonyHalf = harmonyPattern("Chorus harmony", PHRASE, CHORUS_BARS.slice(PHRASE), WORDS.chorus.slice(PHRASE));
  const harmonyFull = harmonyPattern("Chorus harmony up", CHORUS, CHORUS_BARS, WORDS.chorus, KEY_CHANGE);

  // The Morse hook (on the beep in the intro and outro, on the lead in the drops) and its answer
  const morse = melody(morseText(HOOK_WORD, HOOK_PITCHES, HOOK_BARS * BAR / STEP), {gate: 0.85});
  const beepHook = (name, vel) => pattern(name, HOOK_BARS, COLOR.beep, [[beep, scaleVel(morse, vel)]]);
  const beepLoud = beepHook("Beeps", 1), beepQuiet = beepHook("Beeps (quiet)", 0.6);
  const leadPart = (name, notes, semis, octave = 0) => pattern(name, HOOK_BARS, COLOR.lead, [[lead, humanize(transpose(notes, semis + octave), {seed: 120, vel: 0.04})]]);
  const answerA = melody(joinBars(ANSWER_BARS), {gate: 0.9}), answerB = melody(joinBars(ANSWER_END_BARS), {gate: 0.9});
  const hookMorse = (semis, octave = 0) => leadPart(`Hook (morse${semis ? " up" : ""}${octave ? " octave" : ""})`, morse, semis, octave);
  const hookAnswer = (semis, octave = 0) => leadPart(`Hook (answer${semis ? " up" : ""}${octave ? " octave" : ""})`, answerA, semis, octave);
  const hookAnswerEnd = (semis, octave = 0) => leadPart(`Hook (answer end${semis ? " up" : ""}${octave ? " octave" : ""})`, answerB, semis, octave);
  const staticBed = pattern("Static", HOOK_BARS, COLOR.static, [[staticNoise, [{tick: 0, dur: HOOK_BARS * BAR - 1, vel: 0.6, pitch: pitch("A4")}]]]);

  // The last bar: a long chord
  const endChord = pattern("Chord (end)", 1, COLOR.chords, [[chords, slotNotes([CHORDS.Dm.concat(CHORDS.Dm[0] + 14)], BAR, [{tick: 0, dur: BAR, vel: 0.7}])]]);

  // Automation
  const chordSweep = automation("Chord filter build", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 400], [PRE * BAR, 20000]]);
  const padFade = automation("Pad fade", COLOR.auto, param(padBus, "volume"), [[0, LEVEL.pad], [OUTRO * BAR, 0]]);
  const pianoFade = automation("Piano fade", COLOR.auto, param(pianoBus, "volume"), [[0, LEVEL.piano], [OUTRO * BAR, LEVEL.piano * 0.5]]);

  const rows = [["Kick", COLOR.kick], ["Fills", COLOR.clap], ["FX", COLOR.fx], ["Bass", COLOR.bass], ["Chords", COLOR.chords], ["Pad", COLOR.pad], ["Piano", COLOR.piano],
    ["Beep", COLOR.beep], ["Static", COLOR.static], ["Vocal", COLOR.vocal], ["Harmony", COLOR.vocal], ["Lead", COLOR.lead], ["Lead octave", COLOR.lead],
    ["Chord filter", COLOR.auto], ["Pad volume", COLOR.auto], ["Piano volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const crashes = [crashHit, rest(PHRASE - 1), crashHit];
  const drop = (beat, part, hookList, extra = {}) => ({
    Kick: beat, Fills: [rest(DROP - 1), fill], Bass: part.bass, Chords: part.chords, Pad: part.pad, Piano: part.piano, Lead: hookList, FX: crashes, ...extra,
  });
  const hookList = (semis, octave = 0) => [hookMorse(semis, octave), hookAnswer(semis, octave), hookMorse(semis, octave), hookAnswerEnd(semis, octave)];
  const sections = [
    {name: "Intro", bars: INTRO, play: {Static: [staticBed, staticBed], Piano: intro.piano, Pad: [rest(4), place(intro.pad, 4)], Beep: [rest(4), beepLoud], Kick: [rest(4), place(beatIntro, 4)],
      FX: [rest(INTRO - RISER_BARS), riseUp]}},
    {name: "Verse", bars: VERSE, play: {Kick: beatVerse, Fills: [rest(VERSE - 1), fill], Bass: verse.bass, Pad: verse.pad, Piano: verse.piano, Vocal: [verseOne, verseTwo]}},
    {name: "Pre-chorus", bars: PRE, play: {Kick: beatPre, Bass: pre.bass, Chords: pre.chords, "Chord filter": chordSweep, Pad: pre.pad, Piano: pre.piano, Vocal: preVocal,
      Fills: [rest(PRE - ROLL_BARS), roll], FX: [rest(PRE - RISER_BARS), riseUp]}},
    {name: "Chorus", bars: CHORUS, play: {Kick: beatChorus, Fills: [rest(CHORUS - 1), fill], Bass: chorusOne.bass, Chords: chorusOne.chords, Pad: chorusOne.pad, Piano: chorusOne.piano,
      Vocal: chorusVocal, Harmony: [rest(PHRASE), harmonyHalf], FX: crashes}},
    {name: "Drop", bars: DROP, play: drop(beatDrop, dropOne, hookList(0))},
    {name: "Breakdown", bars: BREAK, play: {Pad: breakdown.pad, Piano: breakdown.piano, Vocal: breakVocal, Bass: [rest(BREAK / 2), place(breakdown.bass, BREAK / 2)],
      Static: [rest(BREAK - HOOK_BARS), staticBed], Beep: [rest(BREAK - HOOK_BARS), beepQuiet], Fills: [rest(BREAK - ROLL_BARS), roll], FX: [rest(BREAK - RISER_BARS), riseUp]}},
    {name: "Pre-chorus B", bars: PRE, play: {Kick: beatPre, Bass: pre.bass, Chords: pre.chords, "Chord filter": chordSweep, Pad: pre.pad, Piano: pre.piano, Vocal: preVocal,
      Fills: [rest(PRE - ROLL_BARS), roll], FX: [rest(PRE - RISER_BARS), riseUp]}},
    {name: "Chorus B", bars: CHORUS, play: {Kick: beatChorus, Fills: [rest(CHORUS - 1), fill], Bass: chorusTwo.bass, Chords: chorusTwo.chords, Pad: chorusTwo.pad, Piano: chorusTwo.piano,
      Vocal: chorusVocalUp, Harmony: harmonyFull, FX: crashes}},
    {name: "Drop B", bars: DROP, play: drop(beatDrop, dropTwo, hookList(KEY_CHANGE), {"Lead octave": hookList(KEY_CHANGE, 12)})},
    {name: "Outro", bars: OUTRO, play: {Kick: beatVerse, Bass: outro.bass, Pad: outro.pad, Piano: outro.piano, Beep: [rest(HOOK_BARS), beepQuiet], Static: [rest(HOOK_BARS), staticBed],
      "Pad volume": padFade, "Piano volume": pianoFade}},
    {name: "End", bars: END, play: {Kick: kickEnd, Chords: endChord}},
  ];
  return buildProject({name: "Mayday Signal", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
