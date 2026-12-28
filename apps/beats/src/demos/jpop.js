/**
 * "Snow Day Sprint": uptempo electronic pop in A major at 168 BPM, written like a bright idol-style single: a rolling
 * piano, a sixteenth plucked arpeggio, a bouncing sidechained bass, supersaw chords and a sung lead (the Penguin Voice
 * instrument, original English lyrics in lyricsText.js) over a
 * quiet verse, a fast rising pre-chorus, a big chorus, an instrumental riff, a breakdown bridge and a last chorus
 * that jumps up a whole step.
 *
 * Harmony (one bar per chord): verse A – E – F#m – D (I – V – vi – IV), pre-chorus D – E – D – E, chorus D – E – C#m – F#m, D – E – A – A
 * (IV – V – iii – vi, IV – V – I), last chorus the same two tones higher in B major.
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, withSemis, humanize, transpose, scaleVel, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";
import {sing, diatonicShift} from "./sing.js";
import {SNOW_DAY} from "./lyricsText.js";

export const BPM = 168;
/** The last chorus is this many semitones higher (a whole step). */
const KEY_CHANGE = 2;
/** Kick and bass velocity factor in the verse: the low end stays gentle until the chorus. */
const VERSE_DRIVE = 0.6;

/** Section lengths in bars. */
const INTRO = 8, VERSE_A = 16, PRE = 8, CHORUS = 16, INTERLUDE = 8, VERSE_B = 8, BRIDGE = 8, OUTRO = 8, END = 1;
/** Bars of the snare roll and of the riser before a chorus. */
const ROLL_BARS = 2, RISER_BARS = 2;

const COLOR = {kick: PALETTE[0], clap: PALETTE[1], hats: PALETTE[2], fx: PALETTE[9], bass: PALETTE[6], piano: PALETTE[5], chords: PALETTE[7], arp: PALETTE[4],
  strings: PALETTE[3], lead: PALETTE[8], sparkle: PALETTE[2], auto: PALETTE[1]};

const VERSE_CHORDS = [chord("A4", "maj"), chord("E4", "maj"), chord("F#4", "min"), chord("D4", "maj")];
const VERSE_ROOTS = ["A2", "E2", "F#2", "D2"].map(pitch);
const PRE_CHORDS = [chord("D4", "maj"), chord("E4", "maj"), chord("D4", "maj"), chord("E4", "maj")];
const BRIDGE_CHORDS = [chord("F#4", "min"), chord("D4", "maj"), chord("A4", "maj"), chord("E4", "maj")];
const PRE_ROOTS = ["D2", "E2", "D2", "E2"].map(pitch);
const CHORUS_CHORDS = [chord("D4", "maj"), chord("E4", "maj"), chord("C#4", "min"), chord("F#4", "min"), chord("D4", "maj"), chord("E4", "maj"), chord("A4", "maj"), chord("A4", "add9")];
const CHORUS_ROOTS = ["D2", "E2", "C#2", "F#2", "D2", "E2", "A2", "A2"].map(pitch);
/** Registers (MIDI) the chords, piano, strings and the arpeggio are voiced around. */
const CHORD_CENTER = pitch("C#6"), PIANO_CENTER = pitch("B4"), STRINGS_CENTER = pitch("A5"), ARP_CENTER = pitch("E5");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.8, clap: 0.6, hats: 0.5, fx: 0.5, bass: 0.6, piano: 0.5, chords: 0.6, arp: 0.4, strings: 0.45, lead: 0.6, vocal: 0.8, harmony: 0.5, sparkle: 0.35, reverb: 0.55, delay: 0.45, master: 0.8};

/** The chorus melody over D – E – C#m – F#m, D – E – A – A, one text per bar (sixteenth steps). */
const CHORUS_BARS = [
  "F#5:2 A5:2 A5:2 B5:2 A5:4 F#5:4", "G#5:2 B5:2 B5:2 C#6:2 B5:4 G#5:4", "E5:2 G#5:2 G#5:2 B5:2 G#5:4 E5:4", "F#5:2 A5:2 C#6:4 B5:2 A5:2 F#5:4",
  "F#5:2 A5:2 A5:2 B5:2 D6:4 C#6:4", "B5:2 C#6:2 C#6:2 E6:2 D6:4 B5:4", "C#6:2 E6:2 E6:4 C#6:4 A5:4", "A5:8 -:8",
];
const CHORUS_TUNE = joinBars(CHORUS_BARS);
/** The verse melody over A – E – F#m – D, twice, sung low and syllabic. */
const VERSE_BARS = [
  "-:2 C#5:2 E5:2 E5:2 F#5:4 E5:4", "-:2 B4:2 E5:2 E5:2 G#5:4 E5:4", "-:2 C#5:2 F#5:2 F#5:2 A5:4 F#5:4", "-:2 A4:2 D5:2 D5:2 F#5:6 -:2",
  "-:2 C#5:2 E5:2 E5:2 A5:4 G#5:4", "-:2 B4:2 E5:2 E5:2 B5:4 G#5:4", "A5:2 F#5:2 C#5:2 F#5:2 A5:4 C#6:4", "B5:4 A5:4 F#5:4 -:4",
];
const VERSE_TUNE = joinBars(VERSE_BARS);
/** The pre-chorus melody over D – E – D – E, twice (the second time it stops short to breathe). */
const PRE_BARS = [
  "F#5:4 A5:4 F#5:4 D5:4", "G#5:4 B5:4 G#5:4 E5:4", "A5:4 D6:4 C#6:4 A5:4", "B5:4 C#6:4 E6:8",
  "F#5:4 A5:4 F#5:4 D5:4", "G#5:4 B5:4 G#5:4 E5:4", "A5:4 D6:4 C#6:4 A5:4", "B5:4 E6:4 -:8",
];
const PRE_TUNE = joinBars(PRE_BARS);
/** The bridge melody over F#m – D – A – E, twice (the second time it climbs). */
const BRIDGE_BARS = [
  "C#6:6 B5:2 A5:8", "A5:6 B5:2 D6:8", "C#6:6 B5:2 A5:8", "G#5:6 A5:2 B5:8",
  "C#6:4 E6:4 D6:4 C#6:4", "D6:4 F#6:4 E6:4 D6:4", "E6:4 C#6:4 A5:8", "B5:6 -:10",
];
/** The sung lead: how much of each note sounds, its velocity, and the vocal's size and brightness. */
const SUNG_GATE = 0.95, SUNG_VEL = 0.8;
const VOICE_LOOK = {formantShift: 2.5, brightness: 0.6, breath: 0.15, vibDepth: 30, port: 0.06, gain: 0.8};
/** The harmony part sings this many scale steps below the lead (a third), in the key of the part. */
const HARMONY_STEPS = -2;
/** The key's root (MIDI) of the verses and choruses: A. */
const KEY_ROOT = pitch("A4");
/** The instrumental riff of the interlude, one bar per chord of D – E – C#m – F#m, played twice. */
const RIFF = joinBars([
  "A5:1 B5:1 C#6:2 -:2 A5:2 D6:4 C#6:2 B5:2", "B5:1 C#6:1 E6:2 -:2 B5:2 E6:4 D6:2 C#6:2", "G#5:1 A5:1 B5:2 -:2 G#5:2 C#6:4 B5:2 A5:2", "A5:1 B5:1 C#6:2 -:2 A5:2 F#6:4 E6:2 C#6:2",
]);

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 168
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 10000}), createEffect("reverb", {decay: 2.4, predelay: 0.02, damping: 8000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.35, tone: 5500, mix: 1}), createEffect("eq", {lowCut: 350})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 70, midGain: -3, midFreq: 350})], {volume: LEVEL.kick});
  const clapBus = insert("Clap", COLOR.clap, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.clap, sends: [[reverb, 0.25]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 600, highGain: 2})], {volume: LEVEL.hats, pan: 0.12, sends: [[reverb, 0.07]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 70})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const pump = (threshold = -30) => createEffect("compressor", {threshold, ratio: 6, attack: 0.002, release: 0.12, knee: 3, sidechain: kickBus.id});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30, midGain: 2, midFreq: 700}), createEffect("distortion", {mode: "soft", drive: 0.25, mix: 0.3}), pump(-24)], {volume: LEVEL.bass});
  const pianoBus = insert("Piano", COLOR.piano, [createEffect("eq", {lowCut: 150})], {volume: LEVEL.piano, pan: -0.15, sends: [[reverb, 0.25]]});
  const chordFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 2});
  const chordBus = insert("Chords", COLOR.chords, [createEffect("eq", {lowCut: 200}), chordFilter, createEffect("chorus", {mix: 0.3}), pump()], {volume: LEVEL.chords, sends: [[reverb, 0.2], [delay, 0.1]]});
  const arpBus = insert("Arp", COLOR.arp, [createEffect("eq", {lowCut: 300}), pump(-34)], {volume: LEVEL.arp, pan: 0.2, sends: [[delay, 0.4], [reverb, 0.2]]});
  const stringsBus = insert("Strings", COLOR.strings, [createEffect("eq", {lowCut: 220}), createEffect("chorus", {rate: 0.35, depth: 8, mix: 0.4}), pump(-34)], {volume: LEVEL.strings, sends: [[reverb, 0.35]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 280, highGain: 2}), createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.01, release: 0.12})],
    {volume: LEVEL.lead, sends: [[delay, 0.2], [reverb, 0.25]]});
  const vocalBus = insert("Vocal", COLOR.lead, [createEffect("eq", {lowCut: 160, highGain: 1.5}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.12, makeup: 3})],
    {volume: LEVEL.vocal, sends: [[delay, 0.15], [reverb, 0.28]]});
  const harmonyBus = insert("Harmony", COLOR.lead, [createEffect("eq", {lowCut: 200, highGain: 1})], {volume: LEVEL.harmony, pan: 0.25, sends: [[reverb, 0.35]]});
  const sparkleBus = insert("Sparkle", COLOR.sparkle, [createEffect("eq", {lowCut: 500})], {volume: LEVEL.sparkle, pan: 0.25, sends: [[delay, 0.3], [reverb, 0.4]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, clapBus, hatBus, fxBus, bassBus, pianoBus, chordBus, arpBus, stringsBus, leadBus, vocalBus, harmonyBus, sparkleBus, reverb, delay];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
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
  const piano = createChannel("Piano", "synth", {wave1: "triangle", wave2: "sine", oscMix: 0.25, osc2Semi: 12, cutoff: 4200, resonance: 0.8, filterEnv: 0.8,
    fD: 0.4, fS: 0.3, aA: 0.003, aD: 0.8, aS: 0.2, aR: 0.3, gain: 0.3}, {color: COLOR.piano, mixer: pianoBus.id});
  const chords = createChannel("Saw chords", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 16, unison: 3, spread: 40, cutoff: 4500, resonance: 1.2, filterEnv: 1,
    fD: 0.3, fS: 0.6, aA: 0.005, aD: 0.3, aS: 0.8, aR: 0.2, gain: 0.25}, {color: COLOR.chords, mixer: chordBus.id});
  const arp = createChannel("Pluck arp", "synth", {wave1: "square", wave2: "saw", oscMix: 0.3, osc2Semi: 12, cutoff: 2800, resonance: 2, filterEnv: 2.5, keyTrack: 0.5,
    fD: 0.12, fS: 0.1, aD: 0.18, aS: 0.1, aR: 0.1, gain: 0.4}, {color: COLOR.arp, mixer: arpBus.id});
  const strings = createChannel("Strings", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 3, spread: 18, cutoff: 2800, resonance: 0.7, keyTrack: 0.5,
    aA: 0.3, aD: 0.5, aS: 0.9, aR: 0.5, lfoRate: 5.5, lfoPitch: 4, gain: 0.25}, {color: COLOR.strings, mixer: stringsBus.id});
  const vocal = createChannel("Lead vocal", "voice", VOICE_LOOK, {color: COLOR.lead, mixer: vocalBus.id});
  const harmony = createChannel("Harmony vocal", "voice", {...VOICE_LOOK, formantShift: VOICE_LOOK.formantShift - 1, gain: 0.7}, {color: COLOR.lead, mixer: harmonyBus.id});
  const riffLead = createChannel("Saw riff", "synth", {wave1: "saw", wave2: "saw", osc2Detune: 14, unison: 3, spread: 30, cutoff: 6000, resonance: 1.2, filterEnv: 1,
    fD: 0.2, fS: 0.5, aA: 0.003, aD: 0.2, aS: 0.7, aR: 0.12, gain: 0.3}, {color: COLOR.lead, mixer: leadBus.id});
  const sparkle = createChannel("Glass bell", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 3.5, ratio3: 5.2, index2: 3, index3: 1.5, mD: 1.2, mS: 0, aD: 2.5, aS: 0, aR: 1.5, gain: 0.4},
    {color: COLOR.sparkle, mixer: sparkleBus.id});
  const channels = [kick, clap, snare, hat, openHat, shaker, tomHigh, tomLow, crash, impact, riser, reverseCrash, bass, piano, chords, arp, strings, vocal, harmony, riffLead, sparkle];

  // Drums
  const four = hits("x...x...x...x...");
  const kickBeat = pattern("Kick", 1, COLOR.kick, [[kick, humanize(four, {seed: 1, vel: 0.03})]]);
  const beatVerse = pattern("Beat (verse)", 1, COLOR.kick, [[kick, scaleVel(humanize(four, {seed: 2, vel: 0.03}), VERSE_DRIVE)], [clap, hits("....o.......o...")], [hat, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 3, vel: 0.06})]]);
  const beatChorus = pattern("Beat (chorus)", 1, COLOR.kick, [[kick, humanize(four, {seed: 4, vel: 0.03})], [clap, hits("....x.......x...")], [snare, hits("....o.......o...")],
    [hat, humanize(hits("xoxoxoxoxoxoxoxo"), {seed: 5, vel: 0.06})], [openHat, humanize(hits("..x...x...x...x."), {seed: 6, vel: 0.05})], [shaker, humanize(hits("gogogogogogogogo"), {seed: 7})]]);
  const beatPre = pattern("Beat (pre-chorus)", 1, COLOR.kick, [[kick, humanize(four, {seed: 8, vel: 0.03})], [clap, hits("....x.......x...")], [snare, hits("..g...g...g...g.")],
    [hat, humanize(hits("xoxoxoxoxoxoxoxo"), {seed: 9, vel: 0.06})]]);
  const beatBridge = pattern("Beat (bridge)", 1, COLOR.kick, [[kick, hits("x.......x.......")], [snare, hits("........x.......")], [hat, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 10, vel: 0.06})]]);
  const fill = pattern("Tom fill", 1, COLOR.clap, [[tomHigh, hits("x.x.x.x.........")], [tomLow, hits("........x.x.xxxx")], [clap, hits("....x...........")]]);
  const roll = pattern("Snare roll", ROLL_BARS, COLOR.clap, [[snare, snareRoll(ROLL_BARS)]]);
  const crashHit = pattern("Crash + impact", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("x")]]);
  const riseUp = pattern("Riser", RISER_BARS, COLOR.fx, [[riser, hits("x")], [reverseCrash, hits("x", {offset: (RISER_BARS - 1) * BAR})]]);
  const kickEnd = pattern("Kick end", 1, COLOR.kick, [[kick, hits("X")], [crash, hits("X")]]);

  // A song part in a given key: chords, bass, piano, arpeggio, strings and sung line all move together
  const chorusPart = (semis) => {
    const chordSets = CHORUS_CHORDS.map(each => each.map(tone => tone + semis));
    const roots = CHORUS_ROOTS.map(each => each + semis);
    const bassRhythm = withSemis(hits("x.xxx.xxx.xxx.xx", {dur: 20}), [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12]);
    const pianoRhythm = hits("x.xxx.xxx.xxx.xx", {dur: 30});
    const voicedChords = voiceLead(chordSets, CHORD_CENTER);
    return {
      bass: pattern("Bass", 8, COLOR.bass, [[bass, humanize(slotNotes(roots, BAR, bassRhythm), {seed: 11, vel: 0.05})]]),
      chords: pattern("Chords", 8, COLOR.chords, [[chords, humanize(slotNotes(voicedChords, BAR, hits("x..x..x...x.x...", {dur: 40})), {seed: 12, vel: 0.05})]]),
      piano: pattern("Piano", 8, COLOR.piano, [[piano, humanize(slotNotes(voiceLead(chordSets, PIANO_CENTER), BAR, pianoRhythm), {seed: 13, vel: 0.07})]]),
      arp: pattern("Arp", 8, COLOR.arp, [[arp, humanize(arpeggio(voiceLead(chordSets, ARP_CENTER), BAR, {stepTicks: STEP, order: [0, 1, 2, 1, 2, 1, 0, 1], octaves: 2, vel: 0.75}), {seed: 14, vel: 0.05})]]),
      strings: pattern("Strings", 8, COLOR.strings, [[strings, slotNotes(voiceLead(chordSets, STRINGS_CENTER), BAR, [{tick: 0, dur: BAR - 6, vel: 0.7}])]]),
      tune: pattern("Chorus vocal", 8, COLOR.lead, [[vocal, transpose(sing(CHORUS_BARS, SNOW_DAY.chorus, {gate: SUNG_GATE, vel: SUNG_VEL}), semis)]]),
      harmony: pattern("Chorus harmony", 8, COLOR.lead, [[harmony, scaleVel(diatonicShift(transpose(sing(CHORUS_BARS, SNOW_DAY.chorus, {gate: SUNG_GATE, vel: SUNG_VEL}), semis), KEY_ROOT + semis, HARMONY_STEPS), 0.9)]]),
      sparkle: pattern("Sparkle", 8, COLOR.sparkle, [[sparkle, humanize(transpose(melody(CHORUS_TUNE, {gate: 0.9, vel: 0.5}), semis + 12), {seed: 16, vel: 0.05})]]),
    };
  };
  const chorus = chorusPart(0), chorusUp = chorusPart(KEY_CHANGE);

  // Verse and pre-chorus
  const verseVoiced = voiceLead(VERSE_CHORDS, PIANO_CENTER), preVoiced = voiceLead(PRE_CHORDS, PIANO_CENTER);
  const sparse = hits("x.....x.x.....x.", {dur: 36});
  const rolling = hits("x.xxx.xxx.xxx.xx", {dur: 30});
  const pianoVerse = pattern("Piano (verse)", 4, COLOR.piano, [[piano, humanize(slotNotes(verseVoiced, BAR, sparse), {seed: 17, vel: 0.06})]]);
  const pianoPre = pattern("Piano (pre-chorus)", 4, COLOR.piano, [[piano, humanize(slotNotes(preVoiced, BAR, rolling), {seed: 18, vel: 0.06})]]);
  const bassVerse = pattern("Bass (verse)", 4, COLOR.bass, [[bass, scaleVel(humanize(slotNotes(VERSE_ROOTS, BAR, hits("x.....x.x.....x.", {dur: 40})), {seed: 19, vel: 0.05}), VERSE_DRIVE)]]);
  const bassPre = pattern("Bass (pre-chorus)", 4, COLOR.bass, [[bass, humanize(slotNotes(PRE_ROOTS, BAR, withSemis(hits("x.xxx.xxx.xxx.xx", {dur: 20}), [0, 12])), {seed: 20, vel: 0.05})]]);
  const arpVerse = pattern("Arp (verse)", 4, COLOR.arp, [[arp, scaleVel(humanize(arpeggio(voiceLead(VERSE_CHORDS, ARP_CENTER), BAR, {stepTicks: STEP, order: [0, 1, 2, 1], octaves: 2}), {seed: 21, vel: 0.05}), 0.6)]]);
  const stringsPre = pattern("Strings (pre-chorus)", 4, COLOR.strings, [[strings, slotNotes(voiceLead(PRE_CHORDS, STRINGS_CENTER), BAR, [{tick: 0, dur: BAR - 6, vel: 0.65}])]]);
  const sung = (name, melodyBars, lyricBars) => pattern(name, 8, COLOR.lead, [[vocal, sing(melodyBars, lyricBars, {gate: SUNG_GATE, vel: SUNG_VEL})]]);
  const verseOne = sung("Verse vocal 1", VERSE_BARS, SNOW_DAY.verseOne), verseTwo = sung("Verse vocal 2", VERSE_BARS, SNOW_DAY.verseTwo), verseThree = sung("Verse vocal 3", VERSE_BARS, SNOW_DAY.verseThree);
  const preVocal = sung("Pre-chorus vocal", PRE_BARS, SNOW_DAY.pre), bridgeVocal = sung("Bridge vocal", BRIDGE_BARS, SNOW_DAY.bridge);
  const riff = pattern("Riff", 4, COLOR.lead, [[riffLead, humanize(melody(RIFF, {gate: 0.8}), {seed: 24, vel: 0.05})]]);
  const bridgePiano = pattern("Piano (bridge)", 4, COLOR.piano, [[piano, humanize(slotNotes(voiceLead(BRIDGE_CHORDS, PIANO_CENTER), BAR,
    hits("x.......x.......", {dur: 90})), {seed: 25, vel: 0.05})]]);
  const bridgeStrings = pattern("Strings (bridge)", 4, COLOR.strings, [[strings, slotNotes(voiceLead(BRIDGE_CHORDS, STRINGS_CENTER), BAR, [{tick: 0, dur: BAR - 6, vel: 0.7}])]]);
  const introPiano = pattern("Piano (intro)", 4, COLOR.piano, [[piano, humanize(arpeggio(voiceLead(VERSE_CHORDS, PIANO_CENTER), BAR, {stepTicks: STEP * 2, order: "updown", octaves: 2, vel: 0.65}), {seed: 26, vel: 0.05})]]);
  const stab = hits("x..x..x...x.x...", {dur: 40});
  const chordsPre = pattern("Chords (pre-chorus)", 4, COLOR.chords, [[chords, humanize(slotNotes(voiceLead(PRE_CHORDS, CHORD_CENTER), BAR, stab), {seed: 27, vel: 0.05})]]);
  const chordsBridge = pattern("Chords (bridge)", 4, COLOR.chords, [[chords, scaleVel(slotNotes(voiceLead(BRIDGE_CHORDS, CHORD_CENTER), BAR, [{tick: 0, dur: BAR - 6, vel: 0.7}]), 0.8)]]);
  const endChord = pattern("Chord (end)", 1, COLOR.chords, [[chords, slotNotes([chord("A4", "add9")], BAR, [{tick: 0, dur: BAR, vel: 0.7}])]]);

  // Automation
  const chordSweep = automation("Chord filter build", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 400], [PRE * BAR, 20000]]);
  const chordClose = automation("Chord filter bridge", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 20000], [BRIDGE * BAR, 1200]]);
  const stringsSwell = automation("Strings swell", COLOR.auto, param(stringsBus, "volume"), [[0, 0.1], [BRIDGE * BAR, LEVEL.strings]]);
  const arpFade = automation("Arp fade", COLOR.auto, param(arpBus, "volume"), [[0, LEVEL.arp], [OUTRO * BAR, 0]]);

  const rows = [["Kick", COLOR.kick], ["Fills", COLOR.clap], ["FX", COLOR.fx], ["Bass", COLOR.bass], ["Piano", COLOR.piano], ["Chords", COLOR.chords], ["Arp", COLOR.arp], ["Strings", COLOR.strings],
    ["Vocal", COLOR.lead], ["Harmony", COLOR.lead], ["Riff", COLOR.lead], ["Sparkle", COLOR.sparkle], ["Chord filter", COLOR.auto], ["Strings volume", COLOR.auto], ["Arp volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {Kick: [rest(4), place(kickBeat, 4)], Piano: introPiano, Arp: [rest(4), arpVerse], Sparkle: [rest(4), place(chorus.sparkle, 4)]}},
    {name: "Verse A", bars: VERSE_A, play: {Kick: beatVerse, Fills: [rest(VERSE_A - 1), fill], Bass: bassVerse, Piano: pianoVerse, Arp: arpVerse, Vocal: [verseOne, verseTwo]}},
    {name: "Pre-chorus", bars: PRE, play: {Kick: beatPre, Bass: bassPre, Piano: pianoPre, Chords: chordsPre, "Chord filter": chordSweep, Strings: stringsPre, Vocal: preVocal,
      Fills: [rest(PRE - ROLL_BARS), roll], FX: [rest(PRE - RISER_BARS), riseUp]}},
    {name: "Chorus", bars: CHORUS, play: {Kick: beatChorus, Fills: [rest(CHORUS - 1), fill], Bass: chorus.bass, Piano: chorus.piano, Chords: chorus.chords, Arp: chorus.arp, Strings: chorus.strings,
      Vocal: chorus.tune, Sparkle: [rest(CHORUS / 2), place(chorus.sparkle, CHORUS / 2)], FX: [crashHit, rest(CHORUS / 2 - 1), crashHit]}},
    {name: "Interlude", bars: INTERLUDE, play: {Kick: beatChorus, Bass: chorus.bass, Piano: chorus.piano, Chords: chorus.chords, Arp: chorus.arp, Riff: [riff, riff], FX: [crashHit]}},
    {name: "Verse B", bars: VERSE_B, play: {Kick: beatVerse, Bass: bassVerse, Piano: pianoVerse, Arp: arpVerse, Vocal: verseThree, Fills: [rest(VERSE_B - 1), fill]}},
    {name: "Pre-chorus B", bars: PRE, play: {Kick: beatPre, Bass: bassPre, Piano: pianoPre, Chords: chordsPre, "Chord filter": chordSweep, Strings: stringsPre, Vocal: preVocal,
      Fills: [rest(PRE - ROLL_BARS), roll], FX: [rest(PRE - RISER_BARS), riseUp]}},
    {name: "Chorus B", bars: CHORUS, play: {Kick: beatChorus, Fills: [rest(CHORUS - 1), fill], Bass: chorus.bass, Piano: chorus.piano, Chords: chorus.chords, Arp: chorus.arp, Strings: chorus.strings,
      Vocal: chorus.tune, Harmony: [rest(CHORUS / 2), place(chorus.harmony, CHORUS / 2)], Sparkle: chorus.sparkle, FX: [crashHit, rest(CHORUS / 2 - 1), crashHit]}},
    {name: "Bridge", bars: BRIDGE, play: {Kick: beatBridge, Piano: [bridgePiano, bridgePiano], Strings: [bridgeStrings, bridgeStrings], "Strings volume": stringsSwell, Chords: chordsBridge, "Chord filter": chordClose, Vocal: bridgeVocal,
      Fills: [rest(BRIDGE - ROLL_BARS), roll], FX: [rest(BRIDGE - RISER_BARS), riseUp]}},
    {name: "Last chorus", bars: CHORUS, play: {Kick: beatChorus, Fills: [rest(CHORUS - 1), fill], Bass: chorusUp.bass, Piano: chorusUp.piano, Chords: chorusUp.chords, Arp: chorusUp.arp, Strings: chorusUp.strings,
      Vocal: chorusUp.tune, Harmony: chorusUp.harmony, Sparkle: chorusUp.sparkle, FX: [crashHit, rest(CHORUS / 2 - 1), crashHit]}},
    {name: "Outro", bars: OUTRO, play: {Kick: beatVerse, Bass: [place(chorusUp.bass, OUTRO)], Piano: [place(chorusUp.piano, OUTRO)], Arp: [place(chorusUp.arp, OUTRO)], "Arp volume": arpFade}},
    {name: "End", bars: END, play: {Kick: kickEnd, Chords: endChord}},
  ];
  return buildProject({name: "Snow Day Sprint", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
