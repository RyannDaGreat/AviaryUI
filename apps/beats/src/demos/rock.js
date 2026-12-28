/**
 * "Blizzard Highway": driving rock in E minor (dorian) at 138 BPM, played on synths through the distortion effect: two
 * double-tracked rhythm "guitars" (power chords, palm-muted chugs in the verse, open strums in the chorus) panned left and
 * right, a picked bass, a lead line with a dotted echo, a drawbar organ under the chorus and a straight rock kit with
 * tom fills. A sixteen-bar solo, then a half-time breakdown where the guitar drive winds up before the last chorus.
 *
 * Harmony (one bar per chord): intro, verse and solo Em – Em – G – A (i – i – III – IV), chorus C – G – D – A (VI – III – VII – IV).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, hits, melody, slotNotes, withSemis, humanize, transpose, scaleVel, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 138;

/** Section lengths in bars. */
const INTRO = 8, VERSE_A = 16, CHORUS = 16, INTERLUDE = 4, VERSE_B = 8, SOLO = 16, BREAK = 8, OUTRO = 8, END = 1;
/** Bars of a snare roll before the last chorus. */
const ROLL_BARS = 2;

const COLOR = {kick: PALETTE[0], snare: PALETTE[1], hats: PALETTE[2], toms: PALETTE[3], fx: PALETTE[9], bass: PALETTE[6], gtrL: PALETTE[7], gtrR: PALETTE[4], lead: PALETTE[8],
  organ: PALETTE[5], auto: PALETTE[2]};

/** Power chord roots (MIDI) per bar: the verse loop and the chorus loop. A guitar's low E string is E3 in this app's naming. */
const VERSE_ROOTS = ["E3", "E3", "G3", "A3"].map(pitch);
const CHORUS_ROOTS = ["C4", "G3", "D4", "A3"].map(pitch);
const BASS_OCTAVE = 12;

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.85, snare: 0.7, hats: 0.5, toms: 0.6, fx: 0.5, bass: 0.65, gtr: 0.5, lead: 0.55, organ: 0.4, reverb: 0.5, delay: 0.45, master: 0.8};
/** Velocity factor of the guitars and bass in the half-time breakdown: it drops under the verse so the last chorus lands harder. */
const BREAK_SOFT = 0.55;
/** Distortion drive of the guitars: the normal setting, and where the breakdown winds it up to. */
const DRIVE = 0.55, DRIVE_PEAK = 0.9;

/** The intro riff over Em – Em – G – A (one text per bar). */
const RIFF = joinBars([
  "E5:2 E5:1 G5:1 A5:2 G5:2 E5:2 -:2 B5:2 A5:2", "G5:2 G5:1 A5:1 B5:2 A5:2 G5:2 -:2 E5:4", "D6:3 B5:3 G5:2 B5:4 D6:4", "E6:3 C#6:3 A5:2 B5:4 C#6:4",
]);
/** The chorus hook over C – G – D – A, twice: a call then a higher answer. */
const HOOK = joinBars([
  "G5:2 C6:2 E6:4 D6:2 C6:2 G5:4", "B5:2 D6:2 G6:4 F#6:2 D6:2 B5:4", "A5:2 D6:2 F#6:4 E6:2 D6:2 A5:4", "C#6:2 E6:2 A6:4 B6:2 A6:2 E6:4",
  "G6:3 E6:3 C6:2 E6:4 G6:4", "B6:3 G6:3 D6:2 G6:4 B6:4", "A6:3 F#6:3 D6:2 F#6:4 A6:4", "E6:4 C#6:4 A5:4 -:4",
]);
/** The solo over Em – Em – G – A, four times: statement, higher answer, held bends, climb. */
const SOLO_LINE = joinBars([
  "B5:2 D6:2 E6:4 D6:2 B5:2 A5:4", "G5:2 A5:2 B5:4 D6:4 B5:4", "D6:4 B5:2 G5:2 B5:4 D6:4", "C#6:2 E6:2 A6:6 G6:2 E6:2 C#6:2",
  "E6:2 G6:2 B6:4 A6:2 G6:2 E6:4", "D6:2 E6:2 G6:4 B6:4 G6:4", "B5:2 D6:2 G6:4 F#6:2 D6:2 B5:4", "A5:2 C#6:2 E6:4 A6:4 B6:4",
  "B6:6 A6:2 G6:4 E6:4", "A6:4 G6:4 E6:4 B5:4", "D6:2 F#6:2 A6:4 F#6:2 D6:2 A5:4", "E6:2 C#6:2 A5:2 C#6:2 E6:8",
  "E7:4 D7:2 B6:2 G6:4 B6:4", "D7:4 B6:4 G6:4 E6:4", "F#6:4 A6:4 D7:8", "E7:12 -:4",
]);

/**
 * Pure function. A power chord: the root, the fifth above and the octave.
 *
 * Examples:
 *     >>> power(40)  // [40, 47, 52]
 */
function power(root) {
  return [root, root + 7, root + 12];
}

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 138
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 8000}), createEffect("reverb", {decay: 1.6, predelay: 0.015, damping: 6000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.35, tone: 4500, mix: 1}), createEffect("eq", {lowCut: 350})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 35, lowGain: 2, lowFreq: 70, midGain: -3, midFreq: 400})], {volume: LEVEL.kick});
  const snareBus = insert("Snare", COLOR.snare, [createEffect("eq", {lowCut: 150, midGain: 2, midFreq: 220}), createEffect("compressor", {threshold: -16, ratio: 4, attack: 0.005, release: 0.1})],
    {volume: LEVEL.snare, sends: [[reverb, 0.25]]});
  const hatBus = insert("Cymbals", COLOR.hats, [createEffect("eq", {lowCut: 500, highGain: 1})], {volume: LEVEL.hats, pan: 0.15, sends: [[reverb, 0.1]]});
  const tomBus = insert("Toms", COLOR.toms, [createEffect("eq", {lowCut: 80})], {volume: LEVEL.toms, sends: [[reverb, 0.2]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 70})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 35, midGain: 2, midFreq: 900}), createEffect("distortion", {mode: "soft", drive: 0.35, mix: 0.5}),
    createEffect("compressor", {threshold: -20, ratio: 4, attack: 0.01, release: 0.12})], {volume: LEVEL.bass});
  const amp = () => [createEffect("eq", {lowCut: 90, highCut: 7500, midGain: 3, midFreq: 1400, midQ: 0.8}), createEffect("distortion", {mode: "hard", drive: DRIVE, tone: 6000, mix: 1}),
    createEffect("eq", {lowCut: 100, highCut: 6500})];
  const ampL = amp(), ampR = amp();
  const gtrBusL = insert("Guitar L", COLOR.gtrL, ampL, {volume: LEVEL.gtr, pan: -0.6, sends: [[reverb, 0.1]]});
  const gtrBusR = insert("Guitar R", COLOR.gtrR, ampR, {volume: LEVEL.gtr, pan: 0.6, sends: [[reverb, 0.1]]});
  const leadBus = insert("Lead guitar", COLOR.lead, [createEffect("eq", {lowCut: 250, midGain: 2, midFreq: 2500}), createEffect("distortion", {mode: "soft", drive: 0.6, tone: 6500, mix: 0.9}),
    createEffect("eq", {highCut: 7000})], {volume: LEVEL.lead, sends: [[delay, 0.3], [reverb, 0.2]]});
  const organBus = insert("Organ", COLOR.organ, [createEffect("eq", {lowCut: 180}), createEffect("chorus", {rate: 0.8, depth: 5, mix: 0.4})], {volume: LEVEL.organ, pan: 0.1, sends: [[reverb, 0.3]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, snareBus, hatBus, tomBus, fxBus, bassBus, gtrBusL, gtrBusR, leadBus, organBus, reverb, delay];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-punch", kickBus);
  const snare = drum("Snare", "snare-fat", snareBus);
  const hat = drum("Closed hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const ride = drum("Ride", "ride", hatBus);
  const crash = drum("Crash", "crash", hatBus);
  const tomHigh = drum("Tom high", "tom-high", tomBus);
  const tomMid = drum("Tom mid", "tom-mid", tomBus);
  const tomLow = drum("Tom low", "tom-low", tomBus);
  const tambourine = drum("Tambourine", "shaker", hatBus);
  const bass = createChannel("Bass", "synth", {wave1: "saw", wave2: "square", oscMix: 0.3, sub: 0.3, cutoff: 900, resonance: 1.5, filterEnv: 1.5, keyTrack: 0.3,
    fD: 0.12, fS: 0.3, aA: 0.002, aD: 0.2, aS: 0.7, aR: 0.05, mono: true, gain: 0.55}, {color: COLOR.bass, mixer: bassBus.id});
  const guitar = (name, bus, detune) => createChannel(name, "synth", {wave1: "saw", wave2: "square", oscMix: 0.35, osc2Detune: detune, unison: 2, spread: 10, cutoff: 4000, resonance: 0.8, filterEnv: 0.6,
    keyTrack: 0.5, fD: 0.2, fS: 0.8, aA: 0.003, aD: 0.3, aS: 0.85, aR: 0.07, gain: 0.25}, {color: bus.color, mixer: bus.id});
  const gtrL = guitar("Rhythm guitar L", gtrBusL, 6), gtrR = guitar("Rhythm guitar R", gtrBusR, -6);
  const lead = createChannel("Lead guitar", "synth", {wave1: "saw", wave2: "square", oscMix: 0.25, osc2Detune: 5, unison: 2, spread: 8, cutoff: 5000, resonance: 1.2, filterEnv: 0.8,
    fD: 0.3, fS: 0.7, aA: 0.01, aD: 0.2, aS: 0.85, aR: 0.15, lfoRate: 5.5, lfoPitch: 12, mono: true, glide: 0.04, gain: 0.3}, {color: COLOR.lead, mixer: leadBus.id});
  const organ = createChannel("Organ", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 2, ratio3: 4, index2: 0.6, index3: 0.4, mA: 0.01, mD: 0.1, mS: 1, mR: 0.08,
    aA: 0.01, aD: 0.1, aS: 1, aR: 0.12, gain: 0.3}, {color: COLOR.organ, mixer: organBus.id});
  const channels = [kick, snare, hat, openHat, ride, crash, tomHigh, tomMid, tomLow, tambourine, bass, gtrL, gtrR, lead, organ];

  // Drums
  const kickRock = hits("x.....x.x.x...x.");
  const beatVerse = pattern("Beat (verse)", 1, COLOR.kick, [[kick, humanize(kickRock, {seed: 1, vel: 0.04})], [snare, humanize(hits("....x.......x..."), {seed: 2, vel: 0.03})],
    [hat, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 3, vel: 0.06})]]);
  const beatIntro = pattern("Beat (intro)", 1, COLOR.kick, [[kick, hits("x.......x.......")], [hat, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 4, vel: 0.06})]]);
  const beatChorus = pattern("Beat (chorus)", 1, COLOR.kick, [[kick, humanize(hits("x..xx...x..xx..."), {seed: 5, vel: 0.04})], [snare, humanize(hits("....x.......x..."), {seed: 6, vel: 0.03})],
    [openHat, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 7, vel: 0.06})], [tambourine, humanize(hits("..x...x...x...x."), {seed: 8})]]);
  const beatSolo = pattern("Beat (solo)", 1, COLOR.kick, [[kick, humanize(kickRock, {seed: 9, vel: 0.04})], [snare, humanize(hits("....x.......x..g"), {seed: 10, vel: 0.03})],
    [ride, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 11, vel: 0.06})]]);
  const beatBreak = pattern("Beat (half-time)", 1, COLOR.kick, [[kick, hits("x.....x.........")], [snare, hits("........x.......")], [hat, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 12, vel: 0.06})]]);
  const fillToms = pattern("Tom fill", 1, COLOR.toms, [[snare, hits("....x.......x...")], [tomHigh, hits("........x.x.....")], [tomMid, hits("............x.x.")], [tomLow, hits("..............xx")]]);
  const roll = pattern("Snare roll", ROLL_BARS, COLOR.snare, [[snare, snareRoll(ROLL_BARS)]]);
  const crashHit = pattern("Crash", 1, COLOR.fx, [[crash, hits("X")], [kick, hits("X")]]);

  // Bass: eighth-note picking on the roots
  const eighths = hits("x.x.x.x.x.x.x.x.", {dur: 34});
  const bassVerse = pattern("Bass (verse)", 4, COLOR.bass, [[bass, humanize(slotNotes(VERSE_ROOTS.map(each => each - BASS_OCTAVE), BAR, eighths), {seed: 13, vel: 0.05})]]);
  const bassChorus = pattern("Bass (chorus)", 4, COLOR.bass, [[bass, humanize(slotNotes(CHORUS_ROOTS.map(each => each - BASS_OCTAVE), BAR, withSemis(hits("x.x.x.x.x.x.x.xx", {dur: 30}), [0, 0, 0, 0, 0, 0, 0, 12, 0])), {seed: 14, vel: 0.05})]]);
  const bassBreak = pattern("Bass (half-time)", 4, COLOR.bass, [[bass, slotNotes(VERSE_ROOTS.map(each => each - BASS_OCTAVE), BAR, [{tick: 0, dur: BAR - STEP, vel: 0.8 * BREAK_SOFT}])]]);

  // Rhythm guitars: the left and right takes differ in tiny timing and velocity offsets (double tracking)
  const chugs = hits("x.xx.xx.x.xx.xx.", {dur: 18});
  const strums = hits("x.....x.x.....xx", {dur: 36});
  const halfTime = scaleVel(hits("x.......x.......", {dur: 80}), BREAK_SOFT);
  const guitarPart = (channel, roots, rhythm, seed) => [channel, humanize(slotNotes(roots.map(power), BAR, rhythm), {seed, vel: 0.07, timing: 2})];
  const chugVerse = pattern("Chugs", 4, COLOR.gtrL, [guitarPart(gtrL, VERSE_ROOTS, chugs, 15), guitarPart(gtrR, VERSE_ROOTS, chugs, 16)]);
  const strumChorus = pattern("Strums", 4, COLOR.gtrL, [guitarPart(gtrL, CHORUS_ROOTS, strums, 17), guitarPart(gtrR, CHORUS_ROOTS, strums, 18)]);
  const chugHalf = pattern("Chugs (half-time)", 4, COLOR.gtrL, [guitarPart(gtrL, VERSE_ROOTS.map(each => each - 12), halfTime, 19), guitarPart(gtrR, VERSE_ROOTS.map(each => each - 12), halfTime, 20)]);
  const chugIntro = pattern("Chugs (intro)", 4, COLOR.gtrL, [guitarPart(gtrL, VERSE_ROOTS, hits("x.x.x.x.x.x.x.x.", {dur: 18}), 21), guitarPart(gtrR, VERSE_ROOTS, hits("x.x.x.x.x.x.x.x.", {dur: 18}), 22)]);
  const endChord = pattern("Chord (end)", 1, COLOR.gtrL, [[gtrL, power(VERSE_ROOTS[0]).map(tone => ({tick: 0, pitch: tone, dur: BAR, vel: 0.9}))], [gtrR, power(VERSE_ROOTS[0]).map(tone => ({tick: 0, pitch: tone, dur: BAR, vel: 0.9}))]]);

  // Lead and organ
  const loose = (text, seed, vel = 0.75) => humanize(melody(text, {gate: 0.9, vel}), {seed, vel: 0.06, timing: 2});
  const riff = pattern("Riff", 4, COLOR.lead, [[lead, loose(RIFF, 23)]]);
  const hook = pattern("Hook", 8, COLOR.lead, [[lead, loose(HOOK, 24)]]);
  const hookBig = pattern("Hook (octaves)", 8, COLOR.lead, [[lead, loose(HOOK, 25)], [lead, scaleVel(transpose(loose(HOOK, 26), -12), 0.7)]]);
  const solo = pattern("Solo", 16, COLOR.lead, [[lead, humanize(melody(SOLO_LINE, {gate: 1.02, vel: 0.8}), {seed: 27, vel: 0.07, timing: 2})]]);
  const organChorus = pattern("Organ", 4, COLOR.organ, [[organ, slotNotes(CHORUS_ROOTS.map(root => [root, root + 7, root + 12, root + 16]), BAR, [{tick: 0, dur: BAR - 6, vel: 0.6}])]]);
  const organBreak = pattern("Organ (break)", 4, COLOR.organ, [[organ, slotNotes(VERSE_ROOTS.map(power), BAR, [{tick: 0, dur: BAR - 6, vel: 0.6}])]]);

  // Automation: the guitar drive winds up through the breakdown (it ends at the normal drive)
  const driveL = automation("Guitar L drive", COLOR.auto, param(gtrBusL, "drive", ampL[1]), [[0, DRIVE], [BREAK * BAR - ROLL_BARS * BAR, DRIVE_PEAK], [BREAK * BAR, DRIVE]]);
  const driveR = automation("Guitar R drive", COLOR.auto, param(gtrBusR, "drive", ampR[1]), [[0, DRIVE], [BREAK * BAR - ROLL_BARS * BAR, DRIVE_PEAK], [BREAK * BAR, DRIVE]]);
  const organSwell = automation("Organ swell", COLOR.auto, param(organBus, "volume"), [[0, 0.05], [BREAK * BAR, LEVEL.organ]]);

  const rows = [["Drums", COLOR.kick], ["Fills", COLOR.toms], ["FX", COLOR.fx], ["Bass", COLOR.bass], ["Rhythm guitars", COLOR.gtrL], ["Lead guitar", COLOR.lead], ["Organ", COLOR.organ],
    ["Guitar L drive", COLOR.auto], ["Guitar R drive", COLOR.auto], ["Organ volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {Drums: [rest(4), place(beatIntro, 4)], "Lead guitar": [riff, riff], "Rhythm guitars": [rest(4), chugIntro], FX: [crashHit]}},
    {name: "Verse A", bars: VERSE_A, play: {Drums: beatVerse, Fills: [rest(VERSE_A - 1), fillToms], Bass: bassVerse, "Rhythm guitars": chugVerse, "Lead guitar": [rest(VERSE_A - 4), riff]}},
    {name: "Chorus", bars: CHORUS, play: {Drums: beatChorus, Fills: [rest(CHORUS - 1), fillToms], FX: [crashHit, rest(CHORUS / 2 - 1), crashHit], Bass: bassChorus, "Rhythm guitars": strumChorus,
      "Lead guitar": hook, Organ: organChorus}},
    {name: "Interlude", bars: INTERLUDE, play: {Drums: beatVerse, Bass: bassVerse, "Rhythm guitars": chugVerse, "Lead guitar": riff, FX: [crashHit]}},
    {name: "Verse B", bars: VERSE_B, play: {Drums: beatVerse, Fills: [rest(VERSE_B - 1), fillToms], Bass: bassVerse, "Rhythm guitars": chugVerse, Organ: [rest(VERSE_B - 4), organBreak]}},
    {name: "Chorus B", bars: CHORUS, play: {Drums: beatChorus, Fills: [rest(CHORUS - 1), fillToms], FX: [crashHit, rest(CHORUS / 2 - 1), crashHit], Bass: bassChorus, "Rhythm guitars": strumChorus,
      "Lead guitar": hookBig, Organ: organChorus}},
    {name: "Solo", bars: SOLO, play: {Drums: beatSolo, Fills: [rest(SOLO - 1), fillToms], FX: [crashHit], Bass: bassVerse, "Rhythm guitars": chugVerse, "Lead guitar": solo}},
    {name: "Breakdown", bars: BREAK, play: {Drums: [place(beatBreak, BREAK - ROLL_BARS)], Fills: [rest(BREAK - ROLL_BARS), roll], Bass: bassBreak, "Rhythm guitars": chugHalf, Organ: organBreak,
      "Organ volume": organSwell, "Guitar L drive": driveL, "Guitar R drive": driveR}},
    {name: "Last chorus", bars: CHORUS, play: {Drums: beatChorus, Fills: [rest(CHORUS - 1), fillToms], FX: [crashHit, rest(CHORUS / 2 - 1), crashHit], Bass: bassChorus, "Rhythm guitars": strumChorus,
      "Lead guitar": hookBig, Organ: organChorus}},
    {name: "Outro", bars: OUTRO, play: {Drums: [place(beatVerse, OUTRO / 2)], Bass: [place(bassVerse, OUTRO / 2)], "Rhythm guitars": chugVerse, "Lead guitar": [riff, riff], FX: [crashHit]}},
    {name: "End", bars: END, play: {Drums: [place(beatIntro, END)], "Rhythm guitars": endChord, FX: crashHit}},
  ];
  return buildProject({name: "Blizzard Highway", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
