/**
 * "Emperor Drift": dark trap in C harmonic minor at 140 BPM, half-time feel. Clap and snare on beat 3 of every bar,
 * 8th-note hats with 16th-triplet, 8th-triplet, 32nd and 64th rolls (some rising in pitch), sparse kicks that land on
 * every fresh 808 hit, and a gliding 808 on the chord roots with octave jumps and slides. An FM bell carries the hook,
 * a choir-like pad and a triplet pluck arpeggio fill in the middle.
 *
 * Harmony (C harmonic minor, so the V chord is G major with B natural):
 *   hook, intro, build, outro  Cm(add9) – Abmaj7 – Fm7 – G7   (i – VI – iv – V)
 *   verse                      Cm(add9) – Fm7 – Abmaj7 – G7   (i – iv – VI – V)
 *   pre-hook                   Ab – Fm – Gsus4 – G             (VI – iv – Vsus4 – V)
 *
 * The 808 glides when two notes overlap (the bass808 instrument is mono): bassLine() makes a "~" note keep sounding
 * SLIDE_OVERLAP ticks under the next note; every other note ends before the next starts, so it retriggers.
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, BEAT, STEP, DRUM_PITCH, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, humanize, crescendo, repeat,
  transpose, scaleVel, pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 140;

/** Section lengths in bars. */
const INTRO = 8, BUILD = 4, HOOK = 16, VERSE = 16, PRE = 4, OUTRO = 8, END = 1;
/** Bars of a riser (with its reverse crash) before a section change. */
const RISER_BARS = 2;
/** Bars in one chord loop: the 808, kick, clap, hat, pad and pluck patterns are one loop long. */
const LOOP_BARS = 4;
/** Sixteenth steps in one bar: every bar of melody and 808 text must add up to this. */
const STEPS_PER_BAR = BAR / STEP;
/** Roll subdivisions in ticks. */
const TRIPLET_8 = BEAT / 3, TRIPLET_16 = BEAT / 6, THIRTY_SECOND = STEP / 2, SIXTY_FOURTH = STEP / 4;

const COLOR = {kick: PALETTE[0], clap: PALETTE[1], hats: PALETTE[2], fills: PALETTE[3], fx: PALETTE[9], bass: PALETTE[6],
  bell: PALETTE[4], pluck: PALETTE[8], pad: PALETTE[5], auto: PALETTE[7]};

const HOOK_CHORDS = [chord("C4", "madd9"), chord("Ab3", "maj7"), chord("F4", "min7"), chord("G3", "dom7")];
const HOOK_ROOTS = ["C3", "Ab2", "F2", "G2"].map(pitch);
const VERSE_CHORDS = [chord("C4", "madd9"), chord("F4", "min7"), chord("Ab3", "maj7"), chord("G3", "dom7")];
const VERSE_ROOTS = ["C3", "F2", "Ab2", "G2"].map(pitch);
const PRE_CHORDS = [chord("Ab3", "maj"), chord("F4", "min"), chord("G3", "sus4"), chord("G3", "maj")];
const PRE_ROOTS = ["Ab2", "F2", "G2", "G2"].map(pitch);
/** Registers (MIDI) the pad and the pluck are voiced around: under the bell, which sits around G5..Ab6. */
const PAD_CENTER = pitch("C5"), PLUCK_CENTER = pitch("G5");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.85, bass: 0.8, clap: 0.6, hats: 0.42, fills: 0.5, fx: 0.45, bell: 0.5, pluck: 0.32, pad: 0.38,
  reverb: 0.55, delay: 0.42, master: 0.8};
/** The 808's resting low-pass cutoff (Hz): the pre-hook sweep opens up to it. */
const BASS_CUTOFF = 900;
/** Bell filter range (Hz): closed in the intro and at the end of the outro, open (off) everywhere else. */
const BELL_CLOSED = 300, BELL_OPEN = 20000;

/** Ticks a sliding 808 note keeps sounding under the next one: the overlap is what makes the mono 808 glide. */
const SLIDE_OVERLAP = STEP / 2;
/** Sounding fraction of a non-sliding 808 note: it ends before the next note starts, so the next one retriggers. */
const BASS_GATE = 0.92;
/** Velocity of an unaccented 808 note. */
const BASS_VEL = 0.85;
/** Tom tuning per hit of the tom fill, in semitones: a falling 16th-triplet run. */
const TOM_STEPS = [7, 7, 3, 3, 0, 0];

/** The bell hook over Cm – Ab – Fm – G, twice (call, then a higher answer), one text per bar in sixteenths. */
const HOOK_BELL = [
  "G5:3 Eb6:3 D6:2 C6:3 G5:3 Ab5:2", "C6:3 Eb6:3 C6:2 Ab5:6 G5:2", "F5:3 Ab5:3 C6:2 Eb6:3 D6:3 C6:2", "B5:3 D6:3 B5:2 G5:6 -:2",
  "G5:3 Eb6:3 F6:2 G6:6 F6:2", "Eb6:3 C6:3 Eb6:2 Ab6:6 G6:2", "F6:3 Eb6:3 C6:2 Ab5:6 C6:2", "B5:3 D6:3 F6:2 D6:3 B5:3 G5:2",
];
/** The sparse verse bell over Cm – Fm – Ab – G, twice (the second pass climbs). */
const VERSE_BELL = [
  "-:8 G5:2 Ab5:2 G5:4", "F5:6 -:2 Ab5:2 C6:2 Ab5:4", "Eb6:6 -:2 C6:4 Ab5:4", "B5:6 -:2 D6:4 B5:4",
  "-:8 C6:2 D6:2 Eb6:4", "F6:6 -:2 Eb6:2 C6:2 Ab5:4", "C6:6 -:2 Eb6:4 G6:4", "F6:4 D6:4 B5:4 G5:4",
];

/** 808 lines, one text per bar relative to the bar's root (see bassLine). */
const BASS_HOOK_A = ["0:3 0:3 0:6~ 12:4", "0:10 0:2 -:2 0:2", "0:3 0:3 0:6~ 7:4", "0:6 0:2 0:4~ 12:2~ 0:2"];
const BASS_HOOK_B = ["0:3 12:3 0:6~ -5:2 0:2", "0:6 0:2 12:4~ 0:4", "0:3 0:3 0:4 3:2~ 0:4", "0:3 0:3 0:4~ 12:2 -:2 0:2"];
const BASS_VERSE_A = ["0:12 0:4", "0:12~ 7:4", "0:16", "0:8 0:4~ 12:4"];
const BASS_VERSE_B = ["0:6 0:6~ 12:4", "0:10 0:2 -:2 0:2", "0:3 0:3 0:6~ 12:4", "0:6 0:2 0:4~ 12:4"];
const BASS_HOLD = ["0:16", "0:16", "0:16", "0:8~ 12:4 -:4"];
const BASS_PRE = ["0:16", "0:16", "0:12~ 12:4", "0:8~ 7:4 -:4"];

/**
 * Pure function. Sixteenth steps in one bar of melody or 808 text (the number after each ":" summed).
 *
 * Examples:
 *     >>> barSteps("G5:3 Eb6:3 -:2 C6:8")  // 16
 *     >>> barSteps("0:6~ 12:2")            // 8
 */
function barSteps(text) {
  return text.trim().split(/\s+/).reduce((sum, token) => sum + Number(token.split(":")[1].replace(/[~><]/g, "")), 0);
}

/**
 * Pure function. Melody texts for consecutive bars joined into one melody() text; throws if a bar is not exactly one
 * bar long, which would shift every later note off its chord.
 *
 * Examples:
 *     >>> joinBars(["C6:16", "G5:8 -:8"])  // "C6:16 G5:8 -:8"
 *     >>> joinBars(["C6:12"])              // throws: bar 1 is 12 steps
 */
function joinBars(bars) {
  bars.forEach((text, index) => {
    if (barSteps(text) !== STEPS_PER_BAR) throw new Error(`Bar ${index + 1} "${text}" is ${barSteps(text)} steps, not ${STEPS_PER_BAR}`);
  });
  return bars.join(" ");
}

/**
 * Pure function. 808 note specs from one text per bar, relative to that bar's root: tokens "semis:steps" in sixteenths
 * ("-:steps" is a rest); a trailing "~" slides the note into the next one (it keeps sounding SLIDE_OVERLAP ticks under
 * it, and the mono 808 glides between overlapping notes); a trailing ">" accents. Every bar must be one bar long.
 *
 * Args:
 *     roots (number[]): MIDI root per bar
 *     bars (string[]): one text per bar
 *     options.vel (number): velocity of unaccented notes
 *
 * Returns:
 *     {tick, pitch, dur, vel}[]
 *
 * Examples:
 *     >>> bassLine([36], ["0:12~ 12:4"]).map(n => [n.tick, n.pitch, n.dur])          // [[0, 36, 300], [288, 48, 88]]
 *     >>> bassLine([36, 29], ["0:16", "-:8 0:8>"]).map(n => [n.tick, n.pitch, n.vel])  // [[0, 36, 0.85], [576, 29, 1]]
 */
function bassLine(roots, bars, {vel = BASS_VEL} = {}) {
  if (roots.length !== bars.length) throw new Error(`808 line: ${roots.length} roots for ${bars.length} bars`);
  return bars.flatMap((text, bar) => {
    if (barSteps(text) !== STEPS_PER_BAR) throw new Error(`808 bar "${text}" is ${barSteps(text)} steps, not ${STEPS_PER_BAR}`);
    const notes = [];
    let tick = 0;
    for (const token of text.trim().split(/\s+/)) {
      const match = /^(-|-?\d+):(\d+)(~?)(>?)$/.exec(token);
      if (!match) throw new Error(`Bad 808 token "${token}" in "${text}"`);
      const length = Number(match[2]) * STEP;
      if (match[1] !== "-") {
        notes.push({tick: bar * BAR + tick, pitch: roots[bar] + Number(match[1]),
          dur: match[3] ? length + SLIDE_OVERLAP : Math.round(length * BASS_GATE), vel: match[4] ? 1 : vel});
      }
      tick += length;
    }
    return notes;
  });
}

/**
 * Pure function. Kick hits under every attack of a bass line: the notes that start after every earlier note has ended
 * (a slide target is not an attack), so the kick always lands with a fresh 808 hit and never under a glide.
 *
 * Examples:
 *     >>> attacks(bassLine([36], ["0:12~ 12:4"])).map(n => n.tick)  // [0]
 *     >>> attacks(bassLine([36], ["0:8 0:8"])).map(n => n.tick)     // [0, 192]
 */
function attacks(notes) {
  const result = [];
  let soundingUntil = -Infinity;
  for (const note of [...notes].sort((a, b) => a.tick - b.tick)) {
    if (note.tick >= soundingUntil) result.push({tick: note.tick, pitch: DRUM_PITCH, dur: STEP, vel: note.vel});
    soundingUntil = Math.max(soundingUntil, note.tick + note.dur);
  }
  return result;
}

/**
 * Pure function. A roll: `count` hits `stepTicks` apart from `offset`, velocity ramped linearly from `from` to `to`,
 * pitch rising `rise` semitones per hit (rounded): trap hi-hat and snare rolls.
 *
 * Examples:
 *     >>> roll(0, 3, 16, {from: 0.4, to: 1, rise: 1}).map(n => [n.tick, n.pitch, n.vel])
 *     >>> // [[0, 60, 0.4], [16, 61, 0.7], [32, 62, 1]]
 *     >>> roll(1536, 8, 6).length  // 8 (a 64th-note burst over half a beat)
 */
function roll(offset, count, stepTicks, {from = 0.5, to = 1, rise = 0} = {}) {
  return crescendo(hits("X".repeat(count), {offset, stepTicks, dur: stepTicks}), from, to)
    .map((note, index) => ({...note, pitch: note.pitch + Math.round(index * rise)}));
}

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 140
 */
export function build() {
  // Mixer
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 300, highCut: 8000}),
    createEffect("reverb", {decay: 3.8, predelay: 0.04, damping: 5000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.42, pingpong: true, tone: 3500, mix: 1}),
    createEffect("eq", {lowCut: 350})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 60, midGain: -3, midFreq: 400, midQ: 1.2})], {volume: LEVEL.kick});
  const bassBus = insert("808", COLOR.bass, [
    createEffect("eq", {lowCut: 25, midGain: -2, midFreq: 350, highCut: 7000}),
    createEffect("distortion", {mode: "soft", drive: 0.3, tone: 5000, mix: 0.35}),
    createEffect("compressor", {threshold: -24, ratio: 4, attack: 0.002, release: 0.12, knee: 6, sidechain: kickBus.id}),
  ], {volume: LEVEL.bass});
  const clapBus = insert("Clap", COLOR.clap, [createEffect("eq", {lowCut: 180, midGain: 2, midFreq: 2000}),
    createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.005, release: 0.1, knee: 6})], {volume: LEVEL.clap, sends: [[reverb, 0.22]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 450, highGain: 1.5})], {volume: LEVEL.hats, pan: 0.12, sends: [[reverb, 0.05]]});
  const fillBus = insert("Fills", COLOR.fills, [createEffect("eq", {lowCut: 120})], {volume: LEVEL.fills, pan: -0.1, sends: [[reverb, 0.2], [delay, 0.1]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 60})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const bellFilter = createEffect("filter", {filterType: "lowpass", cutoff: BELL_OPEN, resonance: 3});
  const bellBus = insert("Bell", COLOR.bell, [createEffect("eq", {lowCut: 200, highGain: 1}), bellFilter], {volume: LEVEL.bell, sends: [[reverb, 0.3], [delay, 0.28]]});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 220, highCut: 7000}), createEffect("chorus", {mix: 0.35})], {volume: LEVEL.pad, sends: [[reverb, 0.4]]});
  const pluckBus = insert("Pluck", COLOR.pluck, [createEffect("eq", {lowCut: 250})], {volume: LEVEL.pluck, pan: -0.2, sends: [[delay, 0.3], [reverb, 0.15]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, kickBus, bassBus, clapBus, hatBus, fillBus, fxBus, bellBus, padBus, pluckBus, reverb, delay];

  // Channels
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-punch", kickBus);
  const clap = drum("Clap", "clap", clapBus);
  const snare = drum("Snare", "snare-fat", clapBus);
  const snap = drum("Snap", "snap", clapBus);
  const hat = drum("Closed hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const rollSnare = drum("Roll snare", "snare-tight", fillBus);
  const tom = drum("Tom", "tom-mid", fillBus);
  const crash = drum("Crash", "crash", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const bass = createChannel("808", "bass808", {decay: 1.6, pitchDrop: 7, dropTime: 0.05, click: 0.25, drive: 0.35, cutoff: BASS_CUTOFF,
    glide: 0.09, gain: 0.7}, {color: COLOR.bass, mixer: bassBus.id});
  const bell = createChannel("Bell", "fm", {algorithm: "stack", ratio1: 1, ratio2: 3.5, index2: 4.5, index3: 0, mA: 0.001, mD: 0.18, mS: 0, mR: 0.2,
    aA: 0.002, aD: 1.4, aS: 0, aR: 0.8, cutoff: 7000, gain: 0.45}, {color: COLOR.bell, mixer: bellBus.id});
  const pad = createChannel("Choir pad", "synth", {wave1: "saw", wave2: "triangle", oscMix: 0.4, unison: 5, spread: 22, cutoff: 1100, resonance: 4,
    filterEnv: 0.5, fA: 0.8, fD: 1.5, fS: 0.6, aA: 0.9, aD: 1, aS: 0.85, aR: 1.8, lfoRate: 5, lfoPitch: 6, gain: 0.35}, {color: COLOR.pad, mixer: padBus.id});
  const pluck = createChannel("Pluck", "synth", {wave1: "square", wave2: "saw", osc2Semi: 12, oscMix: 0.3, cutoff: 900, resonance: 3, filterEnv: 3,
    fA: 0.001, fD: 0.15, fS: 0, aA: 0.002, aD: 0.3, aS: 0, aR: 0.15, gain: 0.4}, {color: COLOR.pluck, mixer: pluckBus.id});
  const channels = [kick, clap, snare, snap, hat, openHat, rollSnare, tom, crash, impact, riser, reverseCrash, bass, bell, pad, pluck];

  // 808 and the kicks locked to it
  const line = {
    hookA: bassLine(HOOK_ROOTS, BASS_HOOK_A), hookB: bassLine(HOOK_ROOTS, BASS_HOOK_B),
    verseA: bassLine(VERSE_ROOTS, BASS_VERSE_A), verseB: bassLine(VERSE_ROOTS, BASS_VERSE_B),
    hold: bassLine(HOOK_ROOTS, BASS_HOLD), pre: bassLine(PRE_ROOTS, BASS_PRE), end: bassLine([HOOK_ROOTS[0]], ["0:16>"]),
  };
  const bassPattern = (name, notes, seed, bars = LOOP_BARS) => pattern(name, bars, COLOR.bass, [[bass, humanize(notes, {seed, vel: 0.05})]]);
  const kickPattern = (name, notes, seed, bars = LOOP_BARS) => pattern(name, bars, COLOR.kick, [[kick, humanize(attacks(notes), {seed, vel: 0.04})]]);
  const bassA = bassPattern("808 A", line.hookA, 1), bassB = bassPattern("808 B", line.hookB, 2);
  const bassVerseA = bassPattern("808 verse A", line.verseA, 3), bassVerseB = bassPattern("808 verse B", line.verseB, 4);
  const bassHold = bassPattern("808 hold", line.hold, 5), bassPre = bassPattern("808 pre-hook", line.pre, 6), bassEnd = bassPattern("808 end", line.end, 7, END);
  const kickA = kickPattern("Kick A", line.hookA, 8), kickB = kickPattern("Kick B", line.hookB, 9);
  const kickVerseA = kickPattern("Kick verse A", line.verseA, 10), kickVerseB = kickPattern("Kick verse B", line.verseB, 11);
  const kickHold = kickPattern("Kick hold", line.hold, 12), kickEnd = kickPattern("Kick end", line.end, 13, END);

  // Clap and snare on beat 3 (half time)
  const onThree = repeat(hits("........x......."), 4, BAR);
  const clapHook = pattern("Clap", 4, COLOR.clap, [[clap, humanize(scaleVel(onThree, 1.2), {seed: 14, vel: 0.04})],
    [snare, humanize([...onThree, ...hits("...........g....", {offset: BAR}), ...hits("..............go", {offset: 3 * BAR})], {seed: 15, vel: 0.05})]]);
  const clapVerse = pattern("Clap verse", 4, COLOR.clap, [[clap, humanize(scaleVel(onThree, 0.7), {seed: 16, vel: 0.05})],
    [snap, humanize([...onThree, ...hits(".............g..", {offset: 2 * BAR})], {seed: 17, vel: 0.06})]]);

  // Hats: 8ths with rolls, a different roll in every bar of the busier loops
  const hatsA = pattern("Hats A", 4, COLOR.hats, [
    [hat, humanize([...hits("x.o.x.o.x.o.x.o. x.o.x.o.x.o.x.oo x.o.x.o.x.o.x... x.o.x.o.x.o....."),
      ...roll(3 * BAR + 12 * STEP, 6, TRIPLET_16, {from: 0.45, to: 0.95, rise: 1})], {seed: 18, vel: 0.06})],
    [openHat, hits("..............x.", {offset: 2 * BAR})]]);
  const hatsB = pattern("Hats B", 4, COLOR.hats, [
    [hat, humanize([...hits("x.o.x.o.x.o.x.ox x.o.x.o.x.o..... x.o.....x.o.x... x.o.x.o.x.o....."),
      ...roll(BAR + 12 * STEP, 8, THIRTY_SECOND, {from: 0.4, to: 0.9}),
      ...roll(2 * BAR + 4 * STEP, 3, TRIPLET_8, {from: 0.8, to: 0.65}),
      ...roll(3 * BAR + 12 * STEP, 3, TRIPLET_16, {from: 0.5, to: 0.7}),
      ...roll(3 * BAR + 14 * STEP, 8, SIXTY_FOURTH, {from: 0.4, to: 1, rise: 1})], {seed: 19, vel: 0.06})],
    [openHat, hits("..............x.", {offset: 2 * BAR})]]);
  const hatsVerseA = pattern("Hats verse A", 4, COLOR.hats, [[hat, humanize([...hits("x...x...x...x... x...x...x...x.x. x...x...x...x... x...x...x......."),
    ...roll(3 * BAR + 12 * STEP, 6, TRIPLET_16, {from: 0.35, to: 0.75})], {seed: 20, vel: 0.06})]]);
  const hatsVerseB = pattern("Hats verse B", 4, COLOR.hats, [
    [hat, humanize([...hits("x.o.x...x.o.x... x.......x...x.o. x.o.x...x.o.x... x.o.x.o........."),
      ...roll(BAR + 4 * STEP, 8, THIRTY_SECOND, {from: 0.35, to: 0.8}),
      ...roll(3 * BAR + 8 * STEP, 12, TRIPLET_16, {from: 0.4, to: 0.9, rise: 1})], {seed: 21, vel: 0.06})],
    [openHat, hits("..............x.", {offset: 2 * BAR})]]);
  const hatsRise = pattern("Hats rise", 4, COLOR.hats, [[hat, humanize([
    ...crescendo(hits("x...x...x...x... x.x.x.x.x.x.x.x. xoxoxoxoxoxoxoxo"), 0.5, 0.9),
    ...roll(3 * BAR, 32, THIRTY_SECOND, {from: 0.35, to: 1, rise: 0.25})], {seed: 22, vel: 0.04})]]);

  // Fills (one bar each, before section changes)
  const fillSnare = pattern("Snare fill", 1, COLOR.fills, [[rollSnare, [...hits(".........g.go...", {}), ...roll(12 * STEP, 8, THIRTY_SECOND, {from: 0.3, to: 1})]]]);
  const fillToms = pattern("Tom fill", 1, COLOR.fills, [[tom, humanize(hits("xxxxxx", {offset: 12 * STEP, stepTicks: TRIPLET_16})
    .map((note, index) => ({...note, pitch: DRUM_PITCH + TOM_STEPS[index]})), {seed: 23, vel: 0.06})]]);
  const buildRoll = pattern("Build roll", 1, COLOR.fills, [[rollSnare, [...roll(0, 12, TRIPLET_16, {from: 0.25, to: 0.6}),
    ...roll(2 * BEAT, 16, THIRTY_SECOND, {from: 0.6, to: 1, rise: 0.5})]]]);
  const preRoll = pattern("Pre-hook roll", 2, COLOR.fills, [[rollSnare, [...roll(0, 8, 2 * STEP, {from: 0.2, to: 0.45}),
    ...roll(BAR, 8, STEP, {from: 0.45, to: 0.7}), ...roll(BAR + 8 * STEP, 16, THIRTY_SECOND, {from: 0.7, to: 1, rise: 0.5})]]]);
  const dropHit = pattern("Crash + impact", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("x")]]);
  const riseUp = pattern("Riser", RISER_BARS, COLOR.fx, [[riser, hits("x")], [reverseCrash, hits("x", {offset: (RISER_BARS - 1) * BAR})]]);

  // Bell, pad, pluck
  const hookBell = melody(joinBars(HOOK_BELL), {gate: 0.9, vel: 0.75});
  const bellHook = pattern("Bell hook", 8, COLOR.bell, [[bell, humanize(hookBell, {seed: 24, vel: 0.07})]]);
  const bellDouble = pattern("Bell hook (octaves)", 8, COLOR.bell, [[bell, humanize(hookBell, {seed: 25, vel: 0.07})],
    [bell, scaleVel(transpose(hookBell, -12), 0.6)]]);
  const bellVerse = pattern("Bell verse", 8, COLOR.bell, [[bell, humanize(melody(joinBars(VERSE_BELL), {gate: 0.9, vel: 0.65}), {seed: 26, vel: 0.07})]]);
  const sustained = [{tick: 0, dur: BAR - 6, vel: 0.6}];
  const padHook = pattern("Pad", 4, COLOR.pad, [[pad, humanize(slotNotes(voiceLead(HOOK_CHORDS, PAD_CENTER), BAR, sustained), {seed: 27, vel: 0.04})]]);
  const padVerse = pattern("Pad verse", 4, COLOR.pad, [[pad, humanize(slotNotes(voiceLead(VERSE_CHORDS, PAD_CENTER), BAR, sustained), {seed: 28, vel: 0.04})]]);
  const padPre = pattern("Pad pre-hook", 4, COLOR.pad, [[pad, slotNotes(voiceLead(PRE_CHORDS, PAD_CENTER), BAR, [{tick: 0, dur: BAR - 6, vel: 0.7}])]]);
  const arp = {stepTicks: TRIPLET_8, order: "updown", gate: 0.6, vel: 0.55};
  const pluckVerse = pattern("Pluck verse", 4, COLOR.pluck, [[pluck, humanize(arpeggio(voiceLead(VERSE_CHORDS, PLUCK_CENTER), BAR, arp), {seed: 29, vel: 0.06})]]);
  const pluckHook = pattern("Pluck hook", 4, COLOR.pluck, [[pluck, humanize(arpeggio(voiceLead(HOOK_CHORDS, PLUCK_CENTER), BAR, arp), {seed: 30, vel: 0.06})]]);

  // Automation (curves end at the param's resting value, except the outro fade)
  const bellOpen = automation("Bell filter intro", COLOR.auto, param(bellBus, "cutoff", bellFilter), [[0, BELL_CLOSED], [INTRO * BAR, BELL_OPEN]]);
  const bellClose = automation("Bell filter outro", COLOR.auto, param(bellBus, "cutoff", bellFilter), [[0, BELL_OPEN], [OUTRO * BAR, BELL_CLOSED]]);
  const padSwell = automation("Pad swell", COLOR.auto, param(padBus, "volume"), [[0, 0], [BUILD * BAR, LEVEL.pad]]);
  const padFade = automation("Pad fade", COLOR.auto, param(padBus, "volume"), [[0, LEVEL.pad], [OUTRO * BAR, 0]]);
  const bassSweep = automation("808 filter pre-hook", COLOR.auto, param(bass, "cutoff"), [[0, 150], [PRE * BAR, BASS_CUTOFF]]);

  const rowColors = {Kick: COLOR.kick, Clap: COLOR.clap, Hats: COLOR.hats, Fills: COLOR.fills, FX: COLOR.fx, "808": COLOR.bass, Bell: COLOR.bell,
    Pluck: COLOR.pluck, Pad: COLOR.pad, "Bell filter": COLOR.auto, "Pad volume": COLOR.auto, "808 filter": COLOR.auto};
  const rows = Object.entries(rowColors).map(([name, color]) => ({name, color}));
  const half = HOOK / 2;
  const sections = [
    {name: "Intro", bars: INTRO, play: {Bell: bellHook, "Bell filter": bellOpen, FX: [rest(INTRO - RISER_BARS), riseUp]}},
    {name: "Build", bars: BUILD, play: {Bell: [place(bellHook, BUILD)], Pad: padHook, "Pad volume": padSwell, "808": bassHold, Hats: hatsRise,
      Clap: [place(clapHook, BUILD - 1)], Fills: [rest(BUILD - 1), buildRoll], FX: [dropHit, rest(BUILD - 1 - RISER_BARS), riseUp]}},
    {name: "Hook", bars: HOOK, play: {Kick: [place(kickA, half), place(kickB, half)], "808": [place(bassA, half), place(bassB, half)], Clap: clapHook,
      Hats: [place(hatsA, half), place(hatsB, half)], Bell: bellHook, Pad: [rest(half), place(padHook, half)],
      Fills: [rest(half - 1), fillToms, rest(half - 1), fillSnare], FX: [dropHit, rest(half - 1), dropHit]}},
    {name: "Verse", bars: VERSE, play: {Kick: [place(kickVerseA, VERSE / 2), place(kickVerseB, VERSE / 2)],
      "808": [place(bassVerseA, VERSE / 2), place(bassVerseB, VERSE / 2)], Clap: clapVerse, Hats: [place(hatsVerseA, VERSE / 2), place(hatsVerseB, VERSE / 2)],
      Bell: bellVerse, Pad: padVerse, Pluck: [rest(VERSE / 2), place(pluckVerse, VERSE / 2)], Fills: [rest(VERSE / 2 - 1), fillSnare, rest(VERSE / 2 - 1), fillToms]}},
    {name: "Pre-hook", bars: PRE, play: {"808": bassPre, "808 filter": bassSweep, Pad: padPre, Hats: hatsRise, Fills: [rest(PRE - 2), preRoll],
      FX: [rest(PRE - RISER_BARS), riseUp]}},
    {name: "Hook 2", bars: HOOK, play: {Kick: [place(kickB, half), place(kickA, half)], "808": [place(bassB, half), place(bassA, half)], Clap: clapHook,
      Hats: hatsB, Bell: bellDouble, Pad: padHook, Pluck: [rest(half), place(pluckHook, half)],
      Fills: [rest(half - 1), fillSnare, rest(half - 1), fillToms], FX: [dropHit, rest(half - 1), dropHit]}},
    {name: "Outro", bars: OUTRO, play: {Kick: [place(kickHold, OUTRO / 2)], "808": [place(bassHold, OUTRO / 2)], Clap: [place(clapVerse, OUTRO / 2)],
      Hats: [place(hatsVerseA, OUTRO / 2)], Bell: bellHook, "Bell filter": bellClose, Pad: padHook, "Pad volume": padFade, FX: [dropHit]}},
    {name: "End", bars: END, play: {Kick: kickEnd, "808": bassEnd, FX: [dropHit]}},
  ];
  return buildProject({name: "Emperor Drift", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
