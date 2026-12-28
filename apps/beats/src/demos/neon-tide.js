/**
 * "Neon Tide": sung dance-pop in A minor at 128 BPM about night swimming under the city lights. A plucked arpeggio and a
 * filtered pad open the song, a lead voice (the Penguin Voice instrument, words in neon-tide_words.js) sings the verses
 * over a sub bass, a pre-chorus builds with a supersaw chord sweep and a snare roll, and the chorus drops in with a rolling
 * bass, supersaw stabs, the plucked arpeggio and a harmony voice a third below the lead. An instrumental hook (a supersaw-style
 * lead), a breakdown on electric piano, choir pad and glass plucks, a riser build and a doubled last chorus follow.
 *
 * Sounds: every melodic and effect voice is a WebSurge (Surge XT) preset, named in its channel; the drums are the built-in kit.
 * Leads: Saw Octaves and Argitoth's Trance Lead 2. Chords: Super Jupiter and Uni Saw FB. Plucks: Nice Pluck 2, The 1980s and
 * Damon Armani's Glassier. Basses: Schnell and Sub 1. Pads: Legacy and Retro Choir. Keys: EP 1. Risers and hits: Filter Buildup,
 * Sizzling Sweep and Damage Dealer.
 *
 * Harmony (one bar per chord): verse Am – G – F – Em, Am – G – F – G; pre-chorus Dm – F – G – G; chorus F – C – G – Am, F – C – G – Em;
 * hook Am – F – C – G (twice); breakdown Dm – Am – F – G (twice).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, withSemis, humanize, transpose,
  scaleVel, joinBars, snareRoll, pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";
import {sing, diatonicShift} from "./sing.js";
import {WORDS} from "./neon-tide_words.js";
import {TOKENS} from "./neon-tide_tokens.js";

export const BPM = 128;

/** Section lengths in bars. */
const INTRO = 8, VERSE = 8, PRE = 4, CHORUS = 8, HOOK = 8, BRIDGE = 8, BUILD = 4, OUTRO = 8, END = 1;
/** Bars of the snare roll and of the riser before a chorus. */
const ROLL_BARS = 2, RISER_BARS = 2;

const COLOR = {kick: PALETTE[0], clap: PALETTE[1], hats: PALETTE[2], fx: PALETTE[9], bass: PALETTE[6], chords: PALETTE[7], pad: PALETTE[5],
  lead: PALETTE[8], pluck: PALETTE[4], keys: PALETTE[3], vocal: PALETTE[10], auto: PALETTE[1]};

/** Chord progressions, one chord per bar (A minor; every chord is diatonic, so the harmony part can follow the C major scale). */
const VERSE_CHORDS = [["A4", "min"], ["G4", "maj"], ["F4", "maj"], ["E4", "min"], ["A4", "min"], ["G4", "maj"], ["F4", "maj"], ["G4", "maj"]].map(([root, quality]) => chord(root, quality));
const VERSE_ROOTS = ["A2", "G2", "F2", "E2", "A2", "G2", "F2", "G2"].map(pitch);
const PRE_CHORDS = [["D4", "min"], ["F4", "maj"], ["G4", "maj"], ["G4", "maj"]].map(([root, quality]) => chord(root, quality));
const PRE_ROOTS = ["D2", "F2", "G2", "G2"].map(pitch);
const CHORUS_CHORDS = [["F4", "maj"], ["C4", "maj"], ["G4", "maj"], ["A4", "min"], ["F4", "maj"], ["C4", "maj"], ["G4", "maj"], ["E4", "min"]].map(([root, quality]) => chord(root, quality));
const CHORUS_ROOTS = ["F2", "C3", "G2", "A2", "F2", "C3", "G2", "E2"].map(pitch);
const HOOK_CHORDS = [["A4", "min"], ["F4", "maj"], ["C4", "maj"], ["G4", "maj"], ["A4", "min"], ["F4", "maj"], ["C4", "maj"], ["G4", "maj"]].map(([root, quality]) => chord(root, quality));
const HOOK_ROOTS = ["A2", "F2", "C3", "G2", "A2", "F2", "C3", "G2"].map(pitch);
const BRIDGE_CHORDS = [["D4", "min"], ["A4", "min"], ["F4", "maj"], ["G4", "maj"], ["D4", "min"], ["A4", "min"], ["F4", "maj"], ["G4", "maj"]].map(([root, quality]) => chord(root, quality));
/** Registers (MIDI) the chords, pad, keys and arpeggio are voiced around. */
const STAB_CENTER = pitch("D5"), PAD_CENTER = pitch("B4"), KEYS_CENTER = pitch("C5"), ARP_CENTER = pitch("E5"), GLASS_CENTER = pitch("C7");
/** Velocity of the verse arpeggio: lower than in the chorus, so the voice stays in front. */
const VERSE_ARP_VEL = 0.45;
/** The loudness compressor of the master: gentler than the default, so the quiet sections stay clearly quieter than the choruses. */
const GENTLE_LOUDNESS = {threshold: -22, ratio: 2, makeup: 12};
/** Octave shift of the bass jumps in the rolling bass line, in semitones. */
const OCTAVE = 12;

/** The key as a major scale (C, the relative major of A minor): the harmony part counts scale steps from it. */
const KEY_ROOT = pitch("C5");
/** The harmony part sings this many scale steps below the lead (a third). */
const HARMONY_STEPS = -2;
/** The sung lead: how much of each note sounds, its velocity, and the vocal's size and brightness. */
const SUNG_GATE = 0.95, SUNG_VEL = 0.8;
const VOICE_LOOK = {formantShift: 2.5, brightness: 0.6, breath: 0.15, vibDepth: 30, port: 0.06, gain: 0.8};

/** Verse melody over Am – G – F – Em, Am – G – F – G, one text per bar in sixteenths. */
const VERSE_BARS = [
  "-:2 E5:2 E5:2 E5:2 G5:2 A5:2 G5:2 E5:2", "D5:2 D5:2 G5:2 G5:2 G5:2 B5:2 A5:2 G5:2", "-:4 C5:2 F5:2 F5:2 A5:2 G5:2 F5:2", "-:2 E5:2 E5:2 G5:2 B5:2 G5:2 E5:4",
  "A5:2 C6:2 C6:2 B5:2 A5:2 C6:6", "B5:2 B5:2 D6:2 B5:2 G5:2 A5:6", "C6:2 C6:2 A5:2 F5:2 C6:2 C6:2 A5:2 F5:2", "-:2 G5:2 B5:2 D6:2 B5:8",
];
/** Pre-chorus melody over Dm – F – G – G (it climbs). */
const PRE_BARS = ["-:4 A5:2 A5:2 A5:2 C6:2 D6:4", "-:4 B5:2 B5:2 B5:2 C6:2 D6:4", "-:4 B5:2 B5:2 D6:2 D6:2 E6:4", "B5:4 D6:4 E6:4 -:4"];
/** Chorus melody over F – C – G – Am, F – C – G – Em: the hook "Ne-on tide" sits on the first and fifth bars. */
const CHORUS_BARS = [
  "A5:2 C6:2 E6:4 A5:2 C6:2 D6:4", "G5:2 C6:2 E6:4 D6:4 C6:4", "B5:2 D6:2 D6:2 D6:2 B5:2 G5:6", "A5:4 C6:2 E6:2 D6:4 C6:4",
  "A5:2 C6:2 E6:4 A5:2 C6:2 D6:4", "G5:2 C6:2 E6:4 D6:4 C6:4", "B5:2 D6:2 D6:4 B5:4 G5:4", "G5:2 B5:2 E6:4 D6:4 B5:4",
];
const CHORUS_TUNE = joinBars(CHORUS_BARS);
/** Breakdown melody over Dm – Am – F – G, twice. */
const BRIDGE_BARS = [
  "A5:2 A5:2 C6:4 D6:4 C6:4", "C6:2 C6:2 E6:4 D6:4 C6:4", "A5:2 C6:2 C6:4 A5:4 F5:4", "G5:2 B5:2 D6:2 D6:2 B5:2 G5:6",
  "A5:2 C6:2 D6:4 C6:4 A5:4", "C6:2 E6:2 E6:4 D6:4 C6:4", "A5:4 C6:4 D6:4 C6:2 A5:2", "-:4 D6:12",
];
/** The instrumental hook over Am – F – C – G, twice: a 3 + 3 + 2 call, then a higher answer. */
const HOOK_TUNE = joinBars([
  "E6:3 E6:3 C6:2 E6:3 G6:3 E6:2", "F6:3 F6:3 C6:2 F6:3 A6:3 F6:2", "E6:3 E6:3 C6:2 E6:3 G6:3 E6:2", "D6:3 D6:3 B5:2 D6:3 B5:3 G5:2",
  "A5:2 C6:2 E6:4 A6:4 G6:2 E6:2", "A5:2 C6:2 F6:4 A6:4 G6:2 F6:2", "G5:2 C6:2 E6:4 G6:4 E6:2 C6:2", "D6:2 G6:2 B6:4 A6:2 G6:2 D6:4",
]);

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {
  kick: 0.9, clap: 0.6, hats: 0.5, fx: 0.5, bass: 0.7, sub: 0.75, chords: 0.45, chordsFat: 0.35, pad: 0.5, choir: 0.45, keys: 0.5, arp: 0.35, pluck: 0.32, glass: 0.4,
  lead: 0.5, lead2: 0.4, riser: 0.5, sizzle: 0.45, hit: 0.5, vocal: 1, harmony: 0.6, reverb: 0.6, delay: 0.5, master: 0.6,
};

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 128
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 9000}), createEffect("reverb", {decay: 3, predelay: 0.03, damping: 7000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.38, tone: 4500, mix: 1}), createEffect("eq", {lowCut: 350})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 70, midGain: -3, midFreq: 350, midQ: 1.2})], {volume: LEVEL.kick});
  const clapBus = insert("Clap", COLOR.clap, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.clap, sends: [[reverb, 0.22]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 600, highGain: 2})], {volume: LEVEL.hats, pan: 0.1, sends: [[reverb, 0.07]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 60})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const pump = (threshold = -30) => createEffect("compressor", {threshold, ratio: 8, attack: 0.002, release: 0.17, knee: 3, sidechain: kickBus.id});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 35}), createEffect("distortion", {mode: "soft", drive: 0.2, mix: 0.3}), pump(-24)], {volume: LEVEL.bass});
  const subBus = insert("Sub", COLOR.bass, [createEffect("eq", {lowCut: 28, highCut: 400}), pump(-24)], {volume: LEVEL.sub});
  const chordFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 2});
  const chordBus = insert("Chords", COLOR.chords, [createEffect("eq", {lowCut: 200}), chordFilter, createEffect("chorus", {mix: 0.3}), pump(-34)],
    {volume: LEVEL.chords, sends: [[reverb, 0.2], [delay, 0.1]]});
  const fatBus = insert("Chords 2", COLOR.chords, [createEffect("eq", {lowCut: 200}), pump(-34)], {volume: LEVEL.chordsFat, pan: -0.2, sends: [[reverb, 0.25]]});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 160}), createEffect("chorus", {rate: 0.3, depth: 6, mix: 0.4}), pump(-34)], {volume: LEVEL.pad, sends: [[reverb, 0.4]]});
  const choirBus = insert("Choir", COLOR.pad, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.choir, sends: [[reverb, 0.5]]});
  const keysBus = insert("Keys", COLOR.keys, [createEffect("eq", {lowCut: 180})], {volume: LEVEL.keys, pan: -0.1, sends: [[reverb, 0.3]]});
  const arpBus = insert("Arp", COLOR.pluck, [createEffect("eq", {lowCut: 300}), pump(-34)], {volume: LEVEL.arp, pan: -0.15, sends: [[delay, 0.35], [reverb, 0.2]]});
  const pluckBus = insert("Pluck", COLOR.pluck, [createEffect("eq", {lowCut: 300}), pump(-34)], {volume: LEVEL.pluck, pan: 0.2, sends: [[delay, 0.4], [reverb, 0.2]]});
  const glassBus = insert("Glass", COLOR.pluck, [createEffect("eq", {lowCut: 400, highCut: 10000})], {volume: LEVEL.glass, pan: 0.25, sends: [[delay, 0.3], [reverb, 0.4]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 260, highGain: 1.5}), pump(-26)], {volume: LEVEL.lead, sends: [[delay, 0.25], [reverb, 0.18]]});
  const lead2Bus = insert("Lead 2", COLOR.lead, [createEffect("eq", {lowCut: 300}), pump(-26)], {volume: LEVEL.lead2, pan: 0.15, sends: [[delay, 0.2], [reverb, 0.2]]});
  const riserBus = insert("Riser", COLOR.fx, [createEffect("eq", {lowCut: 100})], {volume: LEVEL.riser, sends: [[reverb, 0.3]]});
  const sizzleBus = insert("Sizzle", COLOR.fx, [createEffect("eq", {lowCut: 800})], {volume: 0, sends: [[reverb, 0.3]]});
  const hitBus = insert("Hit", COLOR.fx, [createEffect("eq", {lowCut: 60})], {volume: LEVEL.hit, sends: [[reverb, 0.4]]});
  const vocalBus = insert("Vocal", COLOR.vocal, [createEffect("eq", {lowCut: 160, highGain: 1.5}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.12, makeup: 3})],
    {volume: LEVEL.vocal, sends: [[delay, 0.15], [reverb, 0.28]]});
  const harmonyBus = insert("Harmony", COLOR.vocal, [createEffect("eq", {lowCut: 200, highGain: 1})], {volume: LEVEL.harmony, pan: 0.25, sends: [[reverb, 0.35]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master, GENTLE_LOUDNESS);
  const mixer = [master, kickBus, clapBus, hatBus, fxBus, bassBus, subBus, chordBus, fatBus, padBus, choirBus, keysBus, arpBus, pluckBus, glassBus, leadBus, lead2Bus,
    riserBus, sizzleBus, hitBus, vocalBus, harmonyBus, reverb, delay];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-punch", kickBus);
  const clap = drum("Clap", "clap", clapBus);
  const snare = drum("Snare", "snare-tight", clapBus);
  const hat = drum("Closed hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const shaker = drum("Shaker", "shaker", hatBus);
  const tom = drum("Tom", "tom-low", clapBus);
  const crash = drum("Crash", "crash", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const surge = (name, patch, bus, extra = {}) => createChannel(name, "websurge", {patch, gain: 0.8, ...extra}, {color: bus.color, mixer: bus.id});
  const bass = surge("Bass: Schnell", "Factory/Basses/Schnell", bassBus);
  const sub = surge("Sub: Sub 1", "Factory/Basses/Sub 1", subBus);
  const chords = surge("Chords: Super Jupiter", "Factory/Polysynths/Super Jupiter", chordBus);
  const chords2 = surge("Chords: Uni Saw FB", "Factory/Polysynths/Uni Saw FB", fatBus);
  const pad = surge("Pad: Legacy", "Factory/Pads/Legacy", padBus);
  const choir = surge("Choir: Retro Choir", "Factory/Pads/Retro Choir", choirBus);
  const keys = surge("Keys: EP 1", "Factory/Keys/EP 1", keysBus);
  const arp = surge("Arp: Nice Pluck 2", "Factory/Plucks/Nice Pluck 2", arpBus);
  const pluck = surge("Pluck: The 1980s", "Factory/Plucks/The 1980s", pluckBus);
  const glass = surge("Glass: Glassier", "Damon Armani/Plucks/Glassier", glassBus);
  const lead = surge("Lead: Saw Octaves", "Factory/Leads/Saw Octaves", leadBus);
  const lead2 = surge("Lead 2: Trance Lead 2", "Argitoth/Leads/Trance Lead 2", lead2Bus);
  const riser = surge("FX: Filter Buildup", "Factory/Sequences/Filter Buildup", riserBus);
  const sizzle = surge("FX: Sizzling Sweep", "Factory/Polysynths/Sizzling Sweep", sizzleBus);
  const hit = surge("FX: Damage Dealer", "Factory/FX/Damage Dealer", hitBus);
  const vocal = createChannel("Lead voice", "voice", VOICE_LOOK, {color: COLOR.vocal, mixer: vocalBus.id});
  const harmony = createChannel("Harmony voice", "voice", {...VOICE_LOOK, formantShift: VOICE_LOOK.formantShift - 1, gain: 0.7}, {color: COLOR.vocal, mixer: harmonyBus.id});
  const channels = [kick, clap, snare, hat, openHat, shaker, tom, crash, impact, reverseCrash, bass, sub, chords, chords2, pad, choir, keys, arp, pluck, glass, lead, lead2,
    riser, sizzle, hit, vocal, harmony];

  // Drums
  const four = hits("x...x...x...x...");
  const kickBeat = pattern("Kick", 1, COLOR.kick, [[kick, humanize(four, {seed: 1, vel: 0.03})]]);
  const hatsOpen = pattern("Hats (open)", 1, COLOR.hats, [[openHat, humanize(hits("..x...x...x...x."), {seed: 2, vel: 0.05})]]);
  const beatVerse = pattern("Beat (verse)", 1, COLOR.kick, [[kick, humanize(four, {seed: 3, vel: 0.03})], [clap, hits("....o.......o...")],
    [hat, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 4, vel: 0.06})], [openHat, humanize(hits("..x...x...x...x."), {seed: 5, vel: 0.05})]]);
  const beatChorus = pattern("Beat (chorus)", 1, COLOR.kick, [[kick, humanize(four, {seed: 6, vel: 0.03})], [clap, hits("....x.......x...")], [snare, hits("....o.......o...")],
    [hat, humanize(hits("xoxoxoxoxoxoxoxo"), {seed: 7, vel: 0.06})], [openHat, humanize(hits("..x...x...x...x."), {seed: 8, vel: 0.05})], [shaker, humanize(hits("gogogogogogogogo"), {seed: 9})]]);
  const beatBridge = pattern("Beat (breakdown)", 1, COLOR.hats, [[shaker, humanize(hits("g.o.g.o.g.o.g.o."), {seed: 10})], [hat, humanize(hits("..x...x...x...x."), {seed: 11, vel: 0.05})]]);
  const beatOutro = pattern("Beat (outro)", 1, COLOR.kick, [[kick, humanize(four, {seed: 12, vel: 0.03})], [hat, humanize(hits("..x...x...x...x."), {seed: 13, vel: 0.05})]]);
  const fill = pattern("Tom fill", 1, COLOR.clap, [[tom, hits("x.x.x.x.x.x.xxxx")], [clap, hits("....x...........")]]);
  const roll = pattern("Snare roll", ROLL_BARS, COLOR.clap, [[snare, snareRoll(ROLL_BARS)]]);
  const bigRoll = pattern("Snare roll (build)", BUILD, COLOR.clap, [[snare, snareRoll(BUILD)]]);
  const crashHit = pattern("Crash + impact", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("x")]]);
  const reverseHit = pattern("Reverse crash", RISER_BARS, COLOR.fx, [[reverseCrash, hits("x", {offset: (RISER_BARS - 1) * BAR})]]);
  const kickEnd = pattern("Kick end", 1, COLOR.kick, [[kick, hits("X")], [crash, hits("X")]]);

  // Bass: rolling sixteenths in the gaps between kicks, octave jumps; a sub holds the root
  const rolling = withSemis(hits(".xxx.xxx.xxx.xxx", {dur: 20}), [0, 0, OCTAVE, 0]);
  const subHold = [{tick: 0, dur: BAR - STEP, vel: 0.8}];
  const bassPart = (name, roots, seed) => pattern(name, roots.length, COLOR.bass, [[bass, humanize(slotNotes(roots, BAR, rolling), {seed, vel: 0.05})]]);
  const subPart = (name, roots) => pattern(name, roots.length, COLOR.bass, [[sub, slotNotes(roots, BAR, subHold)]]);
  const subVerse = pattern("Sub (verse)", VERSE, COLOR.bass, [[sub, scaleVel(slotNotes(VERSE_ROOTS, BAR, hits("x.....x.x.....x.", {dur: 40})), 0.8)]]);
  const bassVerse2 = pattern("Bass (verse 2)", VERSE, COLOR.bass, [[bass, humanize(slotNotes(VERSE_ROOTS, BAR, hits("..x...x...x...x.", {dur: 36})), {seed: 14, vel: 0.05})]]);
  const bassChorus = bassPart("Bass (chorus)", CHORUS_ROOTS, 15), bassHook = bassPart("Bass (hook)", HOOK_ROOTS, 16), bassPre = bassPart("Bass (pre-chorus)", PRE_ROOTS, 17);
  const subChorus = subPart("Sub (chorus)", CHORUS_ROOTS), subHook = subPart("Sub (hook)", HOOK_ROOTS), subPre = subPart("Sub (pre-chorus)", PRE_ROOTS);

  // Chords, pad, keys and plucks
  const stabRhythm = hits("x..x..x...x.x...", {dur: 40});
  const held = [{tick: 0, dur: BAR - 6, vel: 0.7}];
  const stabPart = (name, set) => pattern(name, set.length, COLOR.chords, [[chords, humanize(slotNotes(voiceLead(set, STAB_CENTER), BAR, stabRhythm), {seed: 18, vel: 0.05})]]);
  const heldPart = (name, set, vel = 0.8) => pattern(name, set.length, COLOR.chords, [[chords, scaleVel(slotNotes(voiceLead(set, STAB_CENTER), BAR, held), vel)]]);
  const stabsChorus = stabPart("Stabs (chorus)", CHORUS_CHORDS), stabsHook = stabPart("Stabs (hook)", HOOK_CHORDS);
  const heldPre = heldPart("Chords (pre-chorus)", PRE_CHORDS), heldBuild = heldPart("Chords (build)", PRE_CHORDS);
  const fatPart = (name, set) => pattern(name, set.length, COLOR.chords, [[chords2, scaleVel(slotNotes(voiceLead(set, STAB_CENTER), BAR, held), 0.8)]]);
  const fatChorus = fatPart("Chords 2 (chorus)", CHORUS_CHORDS), fatHook = fatPart("Chords 2 (hook)", HOOK_CHORDS);
  const padPart = (name, set, vel = 0.7) => pattern(name, set.length, COLOR.pad, [[pad, scaleVel(slotNotes(voiceLead(set, PAD_CENTER), BAR, held), vel)]]);
  const padVerse = padPart("Pad (verse)", VERSE_CHORDS, 0.6), padPre = padPart("Pad (pre-chorus)", PRE_CHORDS), padChorus = padPart("Pad (chorus)", CHORUS_CHORDS, 0.6);
  const padHook = padPart("Pad (hook)", HOOK_CHORDS, 0.6), padBridge = padPart("Pad (breakdown)", BRIDGE_CHORDS);
  const padEnd = pattern("Pad end", 1, COLOR.pad, [[pad, slotNotes([chord("A4", "add9")], BAR, [{tick: 0, dur: BAR, vel: 0.7}])]]);
  const choirBridge = pattern("Choir (breakdown)", BRIDGE, COLOR.pad, [[choir, scaleVel(slotNotes(voiceLead(BRIDGE_CHORDS, PAD_CENTER), BAR, held), 0.8)]]);
  const keysVerse = pattern("Keys (verse)", VERSE, COLOR.keys, [[keys, humanize(slotNotes(voiceLead(VERSE_CHORDS, KEYS_CENTER), BAR, hits("x.....x.x.....x.", {dur: 60})), {seed: 19, vel: 0.06})]]);
  const keysBridge = pattern("Keys (breakdown)", BRIDGE, COLOR.keys, [[keys, humanize(slotNotes(voiceLead(BRIDGE_CHORDS, KEYS_CENTER), BAR, hits("x.......x.x.....", {dur: 100})), {seed: 20, vel: 0.05})]]);
  const arpOrder = [0, 1, 2, 3, 4, 3, 2, 1];
  const arpPart = (name, set, vel = 0.75, seed = 21) => pattern(name, set.length, COLOR.pluck, [[arp, humanize(arpeggio(voiceLead(set, ARP_CENTER), BAR, {stepTicks: STEP, order: arpOrder, octaves: 2, vel}), {seed, vel: 0.05})]]);
  const arpIntro = arpPart("Arp (intro)", VERSE_CHORDS), arpChorus = arpPart("Arp (chorus)", CHORUS_CHORDS, 0.8, 22), arpHook = arpPart("Arp (hook)", HOOK_CHORDS, 0.75, 23);
  const arpVerse = arpPart("Arp (verse)", VERSE_CHORDS, VERSE_ARP_VEL, 34);
  const arpPre = arpPart("Arp (pre-chorus)", PRE_CHORDS, 0.8, 24);
  const pluckPart = (name, set, seed) => pattern(name, set.length, COLOR.pluck, [[pluck, humanize(slotNotes(voiceLead(set, ARP_CENTER + OCTAVE), BAR, hits("..x...x...x...x.", {dur: 30})), {seed, vel: 0.05})]]);
  const pluckVerse = pluckPart("Pluck (verse 2)", VERSE_CHORDS, 25), pluckHook = pluckPart("Pluck (hook)", HOOK_CHORDS, 26), pluckChorus = pluckPart("Pluck (chorus)", CHORUS_CHORDS, 27);
  const glassBridge = pattern("Glass (breakdown)", BRIDGE, COLOR.pluck, [[glass, humanize(arpeggio(voiceLead(BRIDGE_CHORDS, GLASS_CENTER), BAR, {stepTicks: STEP * 2, order: "updown", vel: 0.6, gate: 0.9}), {seed: 28, vel: 0.05})]]);
  const glassOutro = pattern("Glass (outro)", VERSE, COLOR.pluck, [[glass, humanize(arpeggio(voiceLead(VERSE_CHORDS, GLASS_CENTER), BAR, {stepTicks: STEP * 2, order: "updown", vel: 0.55, gate: 0.9}), {seed: 29, vel: 0.05})]]);

  // Leads: the hook, an octave-up double, and a quiet double of the sung chorus tune
  const hookLead = pattern("Hook", HOOK, COLOR.lead, [[lead, humanize(melody(HOOK_TUNE, {gate: 0.85}), {seed: 30, vel: 0.06})]]);
  const hookBig = pattern("Hook (octaves)", HOOK, COLOR.lead, [[lead, humanize(melody(HOOK_TUNE, {gate: 0.85}), {seed: 31, vel: 0.06})], [lead, scaleVel(transpose(melody(HOOK_TUNE, {gate: 0.85}), -OCTAVE), 0.7)]]);
  const hookDouble = pattern("Hook (second lead)", HOOK, COLOR.lead, [[lead2, humanize(transpose(melody(HOOK_TUNE, {gate: 0.85, vel: 0.7}), OCTAVE), {seed: 32, vel: 0.05})]]);
  const chorusDouble = pattern("Chorus lead double", CHORUS, COLOR.lead, [[lead2, humanize(melody(CHORUS_TUNE, {gate: 0.9, vel: 0.55}), {seed: 33, vel: 0.05})]]);

  // Effects: risers, hits
  const riserLong = (name, bars, note) => pattern(name, bars, COLOR.fx, [[riser, [{tick: 0, dur: bars * BAR - STEP, vel: 0.8, pitch: note}]]]);
  const preRiser = riserLong("Riser (pre-chorus)", PRE, pitch("A4")), buildRiser = riserLong("Riser (build)", BUILD, pitch("A4"));
  const sizzleBuild = pattern("Sizzle (build)", BUILD, COLOR.fx, [[sizzle, [{tick: 0, dur: BUILD * BAR - STEP, vel: 0.8, pitch: pitch("A5")}]]]);
  const sizzlePre = pattern("Sizzle (pre-chorus)", PRE, COLOR.fx, [[sizzle, [{tick: 0, dur: PRE * BAR - STEP, vel: 0.8, pitch: pitch("A5")}]]]);
  const boom = pattern("Hit", 1, COLOR.fx, [[hit, [{tick: 0, dur: BAR - STEP, vel: 0.9, pitch: pitch("A3")}]]]);
  const hitEnd = pattern("Hit (end)", 1, COLOR.fx, [[hit, [{tick: 0, dur: BAR, vel: 0.9, pitch: pitch("A3")}]], [impact, hits("x")]]);

  // Voices
  const sung = (name, bars, words) => pattern(name, bars.length, COLOR.vocal, [[vocal, sing(bars, words, {tokens: TOKENS, gate: SUNG_GATE, vel: SUNG_VEL})]]);
  const harmonyOf = (name, bars, words, level = 0.9) => pattern(name, bars.length, COLOR.vocal, [[harmony,
    scaleVel(diatonicShift(sing(bars, words, {tokens: TOKENS, gate: SUNG_GATE, vel: SUNG_VEL}), KEY_ROOT, HARMONY_STEPS), level)]]);
  const verseOne = sung("Verse vocal 1", VERSE_BARS, WORDS.verseOne), verseTwo = sung("Verse vocal 2", VERSE_BARS, WORDS.verseTwo);
  const verseOneHarmony = harmonyOf("Verse harmony 1", VERSE_BARS, WORDS.verseOne, 0.6), verseTwoHarmony = harmonyOf("Verse harmony 2", VERSE_BARS, WORDS.verseTwo, 0.7);
  const preVocal = sung("Pre-chorus vocal", PRE_BARS, WORDS.pre), preHarmony = harmonyOf("Pre-chorus harmony", PRE_BARS, WORDS.pre, 0.7);
  const chorusVocal = sung("Chorus vocal", CHORUS_BARS, WORDS.chorus), chorusHarmony = harmonyOf("Chorus harmony", CHORUS_BARS, WORDS.chorus);
  const bridgeVocal = sung("Breakdown vocal", BRIDGE_BARS, WORDS.bridge), bridgeHarmony = harmonyOf("Breakdown harmony", BRIDGE_BARS, WORDS.bridge, 0.7);

  // Automation (WebSurge cutoff and resonance are 0..1 knobs; 0.5 means "the preset's own value")
  const arpOpen = automation("Arp cutoff (intro)", COLOR.auto, param(arp, "cutoff"), [[0, 0.05], [INTRO * BAR, 0.6]]);
  const arpRise = automation("Arp cutoff (pre-chorus)", COLOR.auto, param(arp, "cutoff"), [[0, 0.1], [PRE * BAR, 0.7]]);
  const arpBright = automation("Arp cutoff (bright)", COLOR.auto, param(arp, "cutoff"), [[0, 0.8], [CHORUS * BAR, 0.8]]);
  const arpResonance = automation("Arp resonance (pre-chorus)", COLOR.auto, param(arp, "resonance"), [[0, 0.1], [PRE * BAR, 0.8]]);
  const padOpen = automation("Pad cutoff (intro)", COLOR.auto, param(pad, "cutoff"), [[0, 0.05], [INTRO * BAR, 0.9]]);
  const padClose = automation("Pad cutoff (breakdown)", COLOR.auto, param(pad, "cutoff"), [[0, 0.9], [BRIDGE * BAR, 0.1]]);
  const leadOpen = automation("Lead cutoff (hook)", COLOR.auto, param(lead, "cutoff"), [[0, 0.3], [HOOK * BAR, 0.9]]);
  const pluckOpen = automation("Pluck cutoff (hook)", COLOR.auto, param(pluck, "cutoff"), [[0, 0.2], [HOOK * BAR, 0.8]]);
  const bassResonance = automation("Bass resonance (build)", COLOR.auto, param(bass, "resonance"), [[0, 0.1], [PRE * BAR, 0.9]]);
  const chordSweep = automation("Chord filter (pre-chorus)", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 250], [PRE * BAR, 20000]]);
  const chordSweepBuild = automation("Chord filter (build)", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 250], [BUILD * BAR, 20000]]);
  const chordClose = automation("Chord filter (outro)", COLOR.auto, param(chordBus, "cutoff", chordFilter), [[0, 20000], [OUTRO * BAR, 400]]);
  const sizzleSwell = automation("Sizzle volume (pre-chorus)", COLOR.auto, param(sizzleBus, "volume"), [[0, 0], [PRE * BAR, LEVEL.sizzle]]);
  const sizzleSwellBuild = automation("Sizzle volume (build)", COLOR.auto, param(sizzleBus, "volume"), [[0, 0], [BUILD * BAR, LEVEL.sizzle]]);
  const padSwell = automation("Pad volume (breakdown)", COLOR.auto, param(padBus, "volume"), [[0, 0.1], [BRIDGE * BAR / 2, LEVEL.pad]]);
  const arpFade = automation("Arp volume (outro)", COLOR.auto, param(arpBus, "volume"), [[0, LEVEL.arp], [OUTRO * BAR, 0]]);

  const rows = [["Kick", COLOR.kick], ["Beat", COLOR.hats], ["Fills", COLOR.clap], ["FX", COLOR.fx], ["Hit", COLOR.fx], ["Riser", COLOR.fx], ["Sizzle", COLOR.fx], ["Bass", COLOR.bass], ["Sub", COLOR.bass],
    ["Chords", COLOR.chords], ["Chords 2", COLOR.chords], ["Pad", COLOR.pad], ["Choir", COLOR.pad], ["Keys", COLOR.keys], ["Arp", COLOR.pluck], ["Pluck", COLOR.pluck], ["Glass", COLOR.pluck],
    ["Lead", COLOR.lead], ["Lead 2", COLOR.lead], ["Vocal", COLOR.vocal], ["Harmony", COLOR.vocal],
    ["Arp cutoff", COLOR.auto], ["Arp resonance", COLOR.auto], ["Pad cutoff", COLOR.auto], ["Lead cutoff", COLOR.auto], ["Pluck cutoff", COLOR.auto], ["Bass resonance", COLOR.auto],
    ["Chord filter", COLOR.auto], ["Sizzle volume", COLOR.auto], ["Pad volume", COLOR.auto], ["Arp volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const endOfSection = (section, item) => [rest(section - 1), item];
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: padPart("Pad (intro)", VERSE_CHORDS, 0.7), "Pad cutoff": padOpen, Arp: arpIntro, "Arp cutoff": arpOpen, Kick: [rest(INTRO / 2), place(kickBeat, INTRO / 2)],
      Beat: [rest(INTRO / 2), place(hatsOpen, INTRO / 2)], Sub: [rest(INTRO / 2), place(subVerse, INTRO / 2)], Glass: [rest(INTRO / 2), place(glassOutro, INTRO / 2)],
      FX: [crashHit, rest(INTRO - 1 - RISER_BARS), reverseHit]}},
    {name: "Verse 1", bars: VERSE, play: {Kick: beatVerse, Fills: endOfSection(VERSE, fill), Sub: subVerse, Keys: keysVerse, Pad: padVerse, Arp: arpVerse, Vocal: verseOne, Harmony: verseOneHarmony}},
    {name: "Pre-chorus 1", bars: PRE, play: {Kick: beatVerse, Fills: [rest(PRE - ROLL_BARS), roll], Bass: bassPre, Sub: subPre, Chords: heldPre, "Chord filter": chordSweep, Pad: padPre,
      Arp: arpPre, "Arp cutoff": arpRise, "Arp resonance": arpResonance, "Bass resonance": bassResonance, Riser: preRiser, Sizzle: sizzlePre, "Sizzle volume": sizzleSwell, Vocal: preVocal, Harmony: preHarmony}},
    {name: "Chorus 1", bars: CHORUS, play: {Kick: beatChorus, Fills: endOfSection(CHORUS, fill), FX: [crashHit, rest(CHORUS / 2 - 1), crashHit], Hit: [boom], Bass: bassChorus, Sub: subChorus, Chords: stabsChorus,
      Pad: padChorus, Arp: arpChorus, "Arp cutoff": arpBright, Pluck: pluckChorus, Vocal: chorusVocal, Harmony: chorusHarmony}},
    {name: "Hook 1", bars: HOOK, play: {Kick: beatChorus, Fills: endOfSection(HOOK, fill), FX: [crashHit], Bass: bassHook, Sub: subHook, Chords: stabsHook, Pad: padHook, Arp: arpHook, Lead: hookLead,
      "Lead cutoff": leadOpen, Pluck: pluckHook, "Pluck cutoff": pluckOpen}},
    {name: "Verse 2", bars: VERSE, play: {Kick: beatVerse, Fills: endOfSection(VERSE, fill), Bass: bassVerse2, Sub: subVerse, Keys: keysVerse, Pad: padVerse, Arp: arpVerse, Pluck: pluckVerse,
      Vocal: verseTwo, Harmony: verseTwoHarmony}},
    {name: "Pre-chorus 2", bars: PRE, play: {Kick: beatVerse, Fills: [rest(PRE - ROLL_BARS), roll], Bass: bassPre, Sub: subPre, Chords: heldPre, "Chord filter": chordSweep, Pad: padPre,
      Arp: arpPre, "Arp cutoff": arpRise, "Arp resonance": arpResonance, "Bass resonance": bassResonance, Riser: preRiser, Sizzle: sizzlePre, "Sizzle volume": sizzleSwell, Vocal: preVocal, Harmony: preHarmony}},
    {name: "Chorus 2", bars: CHORUS, play: {Kick: beatChorus, Fills: endOfSection(CHORUS, fill), FX: [crashHit, rest(CHORUS / 2 - 1), crashHit], Hit: [boom], Bass: bassChorus, Sub: subChorus, Chords: stabsChorus,
      Pad: padChorus, Arp: arpChorus, "Arp cutoff": arpBright, Pluck: pluckChorus, Vocal: chorusVocal, Harmony: chorusHarmony}},
    {name: "Breakdown", bars: BRIDGE, play: {Beat: beatBridge, Pad: padBridge, "Pad cutoff": padClose, "Pad volume": padSwell, Choir: choirBridge, Keys: keysBridge, Glass: glassBridge, Vocal: bridgeVocal,
      Harmony: [rest(BRIDGE / 2), place(bridgeHarmony, BRIDGE / 2)], FX: [crashHit]}},
    {name: "Build", bars: BUILD, play: {Fills: bigRoll, Chords: heldBuild, "Chord filter": chordSweepBuild, Riser: buildRiser, Sizzle: sizzleBuild, "Sizzle volume": sizzleSwellBuild,
      Beat: [place(hatsOpen, BUILD)], FX: [rest(BUILD - RISER_BARS), reverseHit]}},
    {name: "Final chorus 1", bars: CHORUS, play: {Kick: beatChorus, Fills: endOfSection(CHORUS, fill), FX: [crashHit, rest(CHORUS / 2 - 1), crashHit], Hit: [boom], Bass: bassChorus, Sub: subChorus,
      Chords: stabsChorus, "Chords 2": fatChorus, Pad: padChorus, Arp: arpChorus, "Arp cutoff": arpBright, Pluck: pluckChorus, Vocal: chorusVocal, Harmony: chorusHarmony}},
    {name: "Final chorus 2", bars: CHORUS, play: {Kick: beatChorus, Fills: endOfSection(CHORUS, fill), FX: [crashHit, rest(CHORUS / 2 - 1), crashHit], Hit: [boom], Bass: bassChorus, Sub: subChorus,
      Chords: stabsChorus, "Chords 2": fatChorus, Pad: padChorus, Arp: arpChorus, "Arp cutoff": arpBright, Pluck: pluckChorus, "Lead 2": chorusDouble, Vocal: chorusVocal, Harmony: chorusHarmony}},
    {name: "Hook 2", bars: HOOK, play: {Kick: beatChorus, Fills: endOfSection(HOOK, fill), FX: [crashHit], Bass: bassHook, Sub: subHook, Chords: stabsHook, "Chords 2": fatHook, Pad: padHook, Arp: arpHook,
      Lead: hookBig, "Lead cutoff": leadOpen, "Lead 2": hookDouble, Pluck: pluckHook, "Pluck cutoff": pluckOpen}},
    {name: "Outro", bars: OUTRO, play: {Kick: beatOutro, Sub: subVerse, Chords: stabsHook, "Chord filter": chordClose, Pad: padVerse, Arp: arpIntro, "Arp volume": arpFade, Glass: glassOutro}},
    {name: "End", bars: END, play: {Kick: kickEnd, Pad: padEnd, Hit: hitEnd}},
  ];
  return buildProject({name: "Neon Tide", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});

}

