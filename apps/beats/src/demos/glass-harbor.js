/**
 * "Glass Harbor": a sung dream-pop ballad that grows into an anthem, D major (mixolydian in the chorus: the C chord) at 96 BPM.
 * Words and melody are original (glass-harbor_words.js): a harbor of ice at dawn. A lead voice and a harmony voice a third
 * below sing over WebSurge (Surge XT) presets only: a Ghost Pad and a warm MKS-70 pad hold the chords, Juno-60 Strings swell
 * into the choruses, a Soft Suitcase electric piano comps, a Magic Music Box and a Late Fall pluck arpeggiate, a Fantasy Bell
 * plays the hook, a Sine Lead doubles the melody, Smoothie is the bass, and Filter Buildup, Sizzling Sweep and XG Stardust are the
 * risers, sweeps and shimmer. The beat is the built-in kit. Filter cutoffs of three presets open by automation before each chorus.
 *
 * Form (bars): intro 8, verse 8, pre-chorus 4, chorus 8, verse 8, pre-chorus 4, chorus 8, bridge 8 (4 sung, 4 build), final chorus 16, outro 4.
 * Harmony (one chord per bar):
 *   verse        D – A – Bm – G, D – A – G – A
 *   pre-chorus   Bm – G – D – A
 *   chorus       D – A – Bm – G, D – C – G – A     (C is the flat seventh of D: the mixolydian turn)
 *   bridge       Gmaj7 – A – Bm7 – D, then D – A – Bm – G into the last chorus
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, hits, melody, slotNotes, arpeggio, withSemis, humanize, transpose, scaleVel, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";
import {sing, diatonicShift} from "./sing.js";
import {WORDS} from "./glass-harbor_words.js";
import {TOKENS} from "./glass-harbor_tokens.js";

export const BPM = 96;

/** Section lengths in bars. */
const INTRO = 8, VERSE = 8, PRE = 4, CHORUS = 8, BRIDGE = 8, FINAL = 16, OUTRO = 4;
/** Bars in half a verse or half the bridge: the verse chords change in the middle, and the bridge is four bars sung and four bars of build. */
const HALF = 4;
/** Ticks a held pad note runs into the next bar: chords cross-fade instead of gapping. */
const PAD_OVERLAP = 2 * STEP;
/** How far humanized notes may drift off the grid (ticks). */
const DRIFT = 3;
/** The lowest note of the bass register (MIDI C2 in the app's naming "C3"): every chord root is moved into the octave above it. */
const BASS_LOW = pitch("C3");

const COLOR = {drums: PALETTE[0], bass: PALETTE[6], pad: PALETTE[5], strings: PALETTE[3], keys: PALETTE[4], pluck: PALETTE[2], bell: PALETTE[8], lead: PALETTE[7],
  fx: PALETTE[9], vocal: PALETTE[1], auto: PALETTE[3]};

/** Chords as [root name, quality]; the registers come from the voicing centers below. */
const VERSE_PROG = [["D", "maj"], ["A", "maj"], ["B", "min"], ["G", "maj"], ["D", "maj"], ["A", "maj"], ["G", "maj"], ["A", "maj"]];
const PRE_PROG = [["B", "min"], ["G", "maj"], ["D", "maj"], ["A", "maj"]];
const CHORUS_PROG = [["D", "add9"], ["A", "maj"], ["B", "min7"], ["G", "maj7"], ["D", "add9"], ["C", "maj"], ["G", "maj7"], ["A", "maj"]];
const BRIDGE_PROG = [["G", "maj7"], ["A", "maj"], ["B", "min7"], ["D", "maj"], ["D", "maj"], ["A", "maj"], ["B", "min"], ["G", "maj"]];
const INTRO_PROG = VERSE_PROG.slice(0, 4);
const OUTRO_PROG = [["D", "add9"], ["G", "maj7"], ["D", "add9"], ["D", "add9"]];
/** Registers (MIDI) the chords are voiced around: pads, warm pad, strings, electric piano, plucks, music box. */
const CENTER = {ghost: pitch("E5"), warm: pitch("C5"), strings: pitch("G5"), keys: pitch("C5"), pluck: pitch("A5"), box: pitch("D6")};

/** The verse melody over D – A – Bm – G, D – A – G – A, one text per bar (sixteenth steps; the first note of a bar is a pickup). */
const VERSE_BARS = [
  "-:2 F#5:2 A5:4 B5:4 A5:4", "-:2 E5:2 E5:2 A5:4 C#6:2 B5:4", "B5:2 B5:2 A5:2 F#5:2 G5:4 F#5:4", "-:2 D5:2 E5:2 G5:4 B5:2 A5:4",
  "-:2 F#5:2 A5:4 A5:2 D6:6", "-:2 C#6:2 B5:4 A5:2 C#6:2 B5:4", "-:2 B5:2 B5:2 B5:2 A5:2 G5:2 B5:4", "-:2 F#5:2 A5:2 C#6:4 B5:2 A5:4",
];
/** The pre-chorus melody over Bm – G – D – A: it climbs. */
const PRE_BARS = ["-:4 B5:4 D6:4 C#6:4", "-:2 B5:2 D6:4 E6:4 D6:4", "-:2 A5:2 D6:2 D6:2 F#6:2 E6:2 D6:4", "-:4 C#6:2 B5:2 A5:2 B5:2 C#6:4"];
/** The chorus melody over D – A – Bm – G, D – C – G – A. */
const CHORUS_BARS = [
  "A5:2 D6:4 D6:2 C#6:2 B5:2 A5:4", "-:2 E6:2 E6:2 C#6:2 E6:2 D6:2 C#6:4", "B5:2 D6:4 D6:2 E6:2 D6:2 B5:4", "-:2 G5:2 B5:2 D6:4 B5:2 G5:4",
  "-:2 F#5:2 A5:2 D6:4 C#6:2 D6:4", "-:2 E6:2 D6:2 C6:2 D6:2 C6:2 G5:4", "-:2 D6:2 B5:2 G5:4 B5:2 D6:4", "-:4 A5:4 C#6:4 B5:4",
];
/** The bridge melody over Gmaj7 – A – Bm7 – D. */
const BRIDGE_BARS = ["-:2 B5:2 D6:2 D6:2 E6:4 D6:4", "-:2 C#6:2 C#6:4 E6:4 D6:4", "-:2 B5:2 D6:2 F#6:4 E6:2 D6:4", "-:2 C#6:2 C#6:4 B5:4 A5:4"];
const CHORUS_TUNE = joinBars(CHORUS_BARS);
const CHORUS_TEASE = joinBars(CHORUS_BARS.slice(0, 4));
/** Sung notes: how much of each length sounds, velocity, and the look of the two voices. */
const SUNG_GATE = 0.95, SUNG_VEL = 0.78;
const VOICE_LOOK = {formantShift: 1.5, brightness: 0.55, breath: 0.2, vibDepth: 30, port: 0.07, gain: 1};
/** The harmony voice: a scale third below the lead (scale steps), in D major. */
const HARMONY_STEPS = -2, KEY_ROOT = pitch("D5"), HARMONY_GAIN = 0.95, HARMONY_SIZE = -0.5, HARMONY_VEL = 0.9;

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.45, snare: 0.4, hats: 0.3, perc: 0.3, bass: 0.45, pad: 0.4, warm: 0.55, strings: 1, keys: 0.6, pluck: 0.5, bell: 0.8, lead: 0.3, fx: 0.7,
  vocal: 1.2, harmony: 1, reverb: 0.6, delay: 0.4, master: 0.8};
/** The master loudness stage, gentler than the default so that the quiet intro and bridge stay clearly under the choruses. */
const GENTLE_LOUDNESS = {threshold: -24, ratio: 1.5, makeup: 6.5};
/** Volume automation: a swell starts at this fraction of its resting level; the sweep rises to SWEEP_TOP; the hall swells by REVERB_SWELL in the bridge; the master ends at FADE_END of its level. */
const SWELL_START = 0.2, SWEEP_TOP = 0.8, REVERB_SWELL = 1.5, FADE_END = 0.6;
/** Cutoff knob positions (0..1) of the presets whose cutoff moves: closed, open, and where each ends up. */
const CUTOFF = {padClosed: 0.36, padOpen: 0.54, stringsClosed: 0.25, stringsOpen: 0.65, bellClosed: 0.3, bellOpen: 0.7};

/**
 * Pure function. MIDI pitch of a chord root in the bass register.
 *
 * Examples:
 *     >>> bassPitch("D")  // 38  (D2)
 *     >>> bassPitch("B")  // 47
 */
const bassPitch = name => BASS_LOW + pitch(`${name}0`);

/**
 * Pure function. An open voicing of a chord with no semitone between its voices: root, fifth, seventh and ninth in place, the third
 * an octave up (so a major seventh never sits next to the root, and a ninth never next to the third). The ninth of a minor chord is
 * dropped for the same reason. The whole voicing moves by octaves to sit nearest `center`.
 *
 * Args:
 *     name (string): root name, e.g. "G"
 *     quality (string): a chord quality of compose.js
 *     center (number): MIDI pitch of the register to sit around
 *
 * Returns:
 *     number[]: MIDI pitches, lowest first
 *
 * Examples:
 *     >>> openVoicing("G", "maj7", pitch("E5"))  // [55, 62, 66, 71]  (G D F# B)
 *     >>> openVoicing("D", "maj", pitch("E5"))   // [62, 69, 78]      (D A F#)
 */
const openVoicing = (name, quality, center) => {
  const [base, third, ...others] = chord(`${name}0`, quality);
  const upper = quality.startsWith("min") ? others.filter(tone => tone - base < 12) : others;
  const tones = [base, ...upper, third + 12].sort((a, b) => a - b);
  const mean = tones.reduce((sum, tone) => sum + tone, 0) / tones.length;
  const shift = 12 * Math.round((center - mean) / 12);
  return tones.map(tone => tone + shift);
};

/**
 * Pure function. The chords of a progression as open voicings around a center register.
 *
 * Examples:
 *     >>> voicings([["D", "maj"], ["A", "maj"]], pitch("E5"))  // [[62, 69, 78], [57, 64, 73]]
 */
const voicings = (prog, center) => prog.map(([name, quality]) => openVoicing(name, quality, center));

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 96
 */
export function build() {
  // Mixer
  const reverb = insert("Hall", COLOR.fx, [createEffect("eq", {lowCut: 200, highCut: 9000}), createEffect("reverb", {decay: 4, predelay: 0.03, damping: 6000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Echo", COLOR.fx, [createEffect("delay", {time: "1/4d", feedback: 0.4, tone: 4500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay, sends: [[reverb, 0.3]]});
  const kickBus = insert("Kick", COLOR.drums, [createEffect("eq", {lowCut: 35})], {volume: LEVEL.kick});
  const snareBus = insert("Snare", COLOR.drums, [createEffect("eq", {lowCut: 150})], {volume: LEVEL.snare, sends: [[reverb, 0.3]]});
  const hatBus = insert("Hats", COLOR.drums, [createEffect("eq", {lowCut: 500})], {volume: LEVEL.hats, pan: 0.15, sends: [[reverb, 0.1]]});
  const percBus = insert("Percussion", COLOR.drums, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.perc, sends: [[reverb, 0.25]]});
  const pump = (threshold = -34) => createEffect("compressor", {threshold, ratio: 3, attack: 0.005, release: 0.2, knee: 6, sidechain: kickBus.id});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.2})], {volume: LEVEL.bass});
  const padBus = insert("Pads", COLOR.pad, [createEffect("eq", {lowCut: 100}), createEffect("chorus", {rate: 0.2, depth: 6, mix: 0.3}), pump()], {volume: LEVEL.pad, sends: [[reverb, 0.3]]});
  const warmBus = insert("Warm pad", COLOR.pad, [createEffect("eq", {lowCut: 120}), pump()], {volume: LEVEL.warm, pan: -0.2, sends: [[reverb, 0.3]]});
  const stringsBus = insert("Strings", COLOR.strings, [createEffect("eq", {lowCut: 200}), pump()], {volume: LEVEL.strings, pan: 0.2, sends: [[reverb, 0.4]]});
  const keysBus = insert("Keys", COLOR.keys, [createEffect("eq", {lowCut: 150}), createEffect("chorus", {rate: 0.5, depth: 5, mix: 0.3})], {volume: LEVEL.keys, pan: -0.15, sends: [[reverb, 0.3], [delay, 0.1]]});
  const pluckBus = insert("Plucks", COLOR.pluck, [createEffect("eq", {lowCut: 300}), pump(-36)], {volume: LEVEL.pluck, pan: 0.2, sends: [[delay, 0.35], [reverb, 0.3]]});
  const bellBus = insert("Bells", COLOR.bell, [createEffect("eq", {lowCut: 400})], {volume: LEVEL.bell, pan: -0.1, sends: [[delay, 0.4], [reverb, 0.45]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 300})], {volume: LEVEL.lead, sends: [[delay, 0.25], [reverb, 0.35]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 120})], {volume: LEVEL.fx, sends: [[reverb, 0.4]]});
  const vocalBus = insert("Vocal", COLOR.vocal, [createEffect("eq", {lowCut: 160, highGain: 1.5}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.15, makeup: 3})],
    {volume: LEVEL.vocal, sends: [[delay, 0.18], [reverb, 0.4]]});
  const harmonyBus = insert("Harmony", COLOR.vocal, [createEffect("eq", {lowCut: 200, highGain: 1})], {volume: LEVEL.harmony, pan: 0.2, sends: [[reverb, 0.45], [delay, 0.1]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master, GENTLE_LOUDNESS);
  const mixer = [master, kickBus, snareBus, hatBus, percBus, bassBus, padBus, warmBus, stringsBus, keysBus, pluckBus, bellBus, leadBus, fxBus, vocalBus, harmonyBus, reverb, delay];

  // Instruments: WebSurge presets (channel name: "Role: Preset"), the built-in kit and the Penguin Voice
  const surge = (role, preset, bus, params = {}) => createChannel(`${role}: ${preset.split("/").at(-1)}`, "websurge", {patch: `Factory/${preset}`, octave: 0, gain: 0.8, ...params}, {color: bus.color, mixer: bus.id});
  const ghost = surge("Pad", "Pads/Ghost Pad", padBus);
  const warm = surge("Pad", "Pads/MKS-70 Warm Pad", warmBus);
  const strings = surge("Strings", "Polysynths/Juno-60 Strings", stringsBus);
  const keys = surge("Keys", "Keys/Soft Suitcase", keysBus);
  const pluck = surge("Pluck", "Plucks/Late Fall", pluckBus);
  const box = surge("Bell", "Plucks/Magic Music Box", bellBus);
  const bell = surge("Hook", "Plucks/Fantasy Bell", bellBus);
  const lead = surge("Lead", "Leads/Sine Lead", leadBus);
  const bass = surge("Bass", "Basses/Smoothie", bassBus);
  const rise = surge("Riser", "Sequences/Filter Buildup", fxBus, {gain: 0.5});
  const sweep = surge("Sweep", "Polysynths/Sizzling Sweep", fxBus, {gain: 1});
  const glitter = surge("FX", "FX/XG Stardust", fxBus);
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-deep", kickBus);
  const snare = drum("Snare", "snare-fat", snareBus);
  const rim = drum("Rim", "rim", snareBus);
  const clap = drum("Clap", "clap", snareBus);
  const hat = drum("Closed hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const shaker = drum("Shaker", "shaker", percBus);
  const ride = drum("Ride", "ride", percBus);
  const tomMid = drum("Tom mid", "tom-mid", snareBus);
  const tomLow = drum("Tom low", "tom-low", snareBus);
  const crash = drum("Crash", "crash", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const vocal = createChannel("Lead voice", "voice", VOICE_LOOK, {color: COLOR.vocal, mixer: vocalBus.id});
  const harmony = createChannel("Harmony voice", "voice", {...VOICE_LOOK, formantShift: VOICE_LOOK.formantShift + HARMONY_SIZE, gain: HARMONY_GAIN}, {color: COLOR.vocal, mixer: harmonyBus.id});
  const channels = [kick, snare, rim, clap, hat, openHat, shaker, ride, tomMid, tomLow, crash, reverseCrash, impact, bass, ghost, warm, strings, keys, pluck, box, bell, lead, rise, sweep, glitter, vocal, harmony];

  // Chord parts for one progression
  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const holdRhythm = vel => [{tick: 0, dur: BAR + PAD_OVERLAP, vel}];
  const set = (name, prog) => {
    const bars = prog.length, roots = prog.map(([root]) => bassPitch(root));
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const arpOf = (center, order, vel, gate) => loose(arpeggio(voicings(prog, center), BAR, {stepTicks: 2 * STEP, order, octaves: 2, vel, gate}));
    return {
      ghost: part("Pad", COLOR.pad, ghost, loose(slotNotes(voicings(prog, CENTER.ghost), BAR, holdRhythm(0.7)))),
      warm: part("Warm pad", COLOR.pad, warm, loose(slotNotes(voicings(prog, CENTER.warm), BAR, holdRhythm(0.65)))),
      strings: part("Strings", COLOR.strings, strings, slotNotes(voicings(prog, CENTER.strings), BAR, holdRhythm(0.7))),
      keysSoft: part("Keys (soft)", COLOR.keys, keys, loose(scaleVel(slotNotes(voicings(prog, CENTER.keys), BAR, hits("x.....x...x.....", {dur: 5 * STEP})), 0.75))),
      keysFull: part("Keys (full)", COLOR.keys, keys, loose(slotNotes(voicings(prog, CENTER.keys), BAR, hits("x..x..x...x.x...", {dur: 4 * STEP})))),
      box: part("Music box", COLOR.bell, box, arpOf(CENTER.box, [0, 1, 2, 3, 4, 3, 2, 1], 0.6, 1.4)),
      pluck: part("Pluck", COLOR.pluck, pluck, arpOf(CENTER.pluck, [0, 2, 1, 3, 2, 4, 3, 1], 0.65, 0.8)),
      bassSoft: part("Bass (soft)", COLOR.bass, bass, loose(slotNotes(roots, BAR, [{tick: 0, dur: 10 * STEP, vel: 0.75}, {tick: 10 * STEP, dur: 5 * STEP, vel: 0.5}]))),
      bassDrive: part("Bass (drive)", COLOR.bass, bass, loose(slotNotes(roots, BAR, withSemis(hits("x.x.x.x.x.x.x.x.", {dur: 3 * STEP}), [0, 0, 0, 0, 0, 0, 0, 12])))),
      glitter: part("Stardust", COLOR.fx, glitter, slotNotes(voicings(prog, CENTER.box).map(tones => tones.slice(-2)), BAR, [{tick: 0, dur: BAR, vel: 0.6}])),
    };
  };
  const intro = set("(intro)", INTRO_PROG), verse = set("(verse)", VERSE_PROG), verseLate = set("(verse, second half)", VERSE_PROG.slice(HALF));
  const pre = set("(pre-chorus)", PRE_PROG), chorus = set("(chorus)", CHORUS_PROG);
  const bridgeSung = set("(bridge, sung)", BRIDGE_PROG.slice(0, HALF)), bridgeBuild = set("(bridge, build)", BRIDGE_PROG.slice(HALF));
  const outro = set("(outro)", OUTRO_PROG);

  // Melodies: the hook on the bell, the teaser on the lead and the bell, and the sung parts
  const hook = pattern("Bell hook", CHORUS, COLOR.bell, [[bell, loose(transpose(melody(CHORUS_TUNE, {gate: 0.95, vel: 0.55}), 12))]]);
  const hookTease = pattern("Bell tease", HALF, COLOR.bell, [[bell, loose(transpose(melody(CHORUS_TEASE, {gate: 0.95, vel: 0.55}), 12))]]);
  const tease = pattern("Lead tease", HALF, COLOR.lead, [[lead, loose(melody(CHORUS_TEASE, {gate: 0.98, vel: 0.6}))]]);
  const leadDouble = pattern("Lead double", CHORUS, COLOR.lead, [[lead, loose(transpose(melody(CHORUS_TUNE, {gate: 0.98, vel: 0.5}), 12))]]);
  const songNotes = (melodyBars, lyricBars) => sing(melodyBars, lyricBars, {tokens: TOKENS, gate: SUNG_GATE, vel: SUNG_VEL});
  const third = notes => scaleVel(diatonicShift(notes, KEY_ROOT, HARMONY_STEPS), HARMONY_VEL);
  const sung = (name, melodyBars, lyricBars) => pattern(name, melodyBars.length, COLOR.vocal, [[vocal, songNotes(melodyBars, lyricBars)]]);
  const harmonized = (name, melodyBars, lyricBars) => pattern(name, melodyBars.length, COLOR.vocal, [[harmony, third(songNotes(melodyBars, lyricBars))]]);
  const verseOne = sung("Verse 1", VERSE_BARS, WORDS.verseOne), verseTwo = sung("Verse 2", VERSE_BARS, WORDS.verseTwo);
  const preVocal = sung("Pre-chorus vocal", PRE_BARS, WORDS.pre), chorusVocal = sung("Chorus vocal", CHORUS_BARS, WORDS.chorus), bridgeVocal = sung("Bridge vocal", BRIDGE_BARS, WORDS.bridge);
  const chorusHarmony = harmonized("Chorus harmony", CHORUS_BARS, WORDS.chorus), bridgeHarmony = harmonized("Bridge harmony", BRIDGE_BARS, WORDS.bridge);

  // Drums
  const loosen = (notes, amount = 0.08) => humanize(notes, {seed: ++seed, vel: amount, timing: 2});
  const kit = (name, parts) => pattern(name, 1, COLOR.drums, parts.map(([channel, steps, amount]) => [channel, loosen(hits(steps), amount)]));
  const beatIntro = kit("Beat (intro)", [[shaker, "o.g.o.g.o.g.o.g."]]);
  const beatVerse = kit("Beat (verse)", [[kick, "x.....x...x.....", 0.04], [rim, "....o.......o..."], [shaker, "o.g.o.g.o.g.o.g."], [hat, "..g...g...g...g."]]);
  const beatPre = kit("Beat (pre-chorus)", [[kick, "x.......x.....x.", 0.04], [snare, "....o.......o..."], [hat, "x.x.x.x.x.x.x.x."], [shaker, "gogogogogogogogo"]]);
  const beatChorus = kit("Beat (chorus)", [[kick, "x.......x.x.....", 0.04], [snare, "....x.......x..."], [clap, "....o.......o..."], [hat, "xoxoxoxoxoxoxoxo"],
    [openHat, "......x.......x."], [shaker, "gogogogogogogogo"]]);
  const beatFinal = kit("Beat (final chorus)", [[kick, "x.....x.x.x...x.", 0.04], [snare, "....x.......x..g"], [clap, "....o.......o..."], [ride, "x.x.x.x.x.x.x.x."],
    [openHat, "......x.......x."], [shaker, "gogogogogogogogo"]]);
  const beatBridge = kit("Beat (bridge)", [[kick, "x.......", 0.04], [shaker, "g.g.g.g.g.g.g.g."]]);
  const beatBuild = kit("Beat (build)", [[kick, "x.......x.....x.", 0.04], [hat, "x.x.x.x.x.x.x.x."], [shaker, "gogogogogogogogo"]]);
  const fill = kit("Tom fill", [[tomMid, "x.x.x.x........."], [tomLow, "........x.x.x.xx"], [snare, "..............xx"]]);
  const roll = pattern("Snare roll", HALF, COLOR.drums, [[snare, snareRoll(HALF)]]);
  const crashHit = pattern("Crash", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("x")]]);
  const backCrash = pattern("Reverse crash", 1, COLOR.fx, [[reverseCrash, hits("x")]]);

  // Risers: one long note each; the preset's own motion and volume automation make them rise
  const longNote = (name, channel, bars, pitchName, vel) => pattern(name, bars, COLOR.fx, [[channel, [{tick: 0, dur: bars * BAR - STEP, pitch: pitch(pitchName), vel}]]]);
  const riseShort = longNote("Riser (pre-chorus)", rise, PRE, "D5", 0.7), riseLong = longNote("Riser (bridge)", rise, HALF, "D5", 0.75);
  const sweepShort = longNote("Sweep (pre-chorus)", sweep, PRE, "A5", 0.6), sweepLong = longNote("Sweep (bridge)", sweep, HALF, "D5", 0.65);

  // Automation: every clip ends on the value the next part expects, because a parameter keeps its last value
  const line = (name, ref, bars, from, to) => automation(name, COLOR.auto, ref, [[0, from], [bars * BAR, to]]);
  const ghostCutoff = param(ghost, "cutoff"), stringsCutoff = param(strings, "cutoff"), stringsVolume = param(stringsBus, "volume"), sweepVolume = param(sweep, "volume");
  const auto = {
    padOpenIntro: line("Pad filter opens", ghostCutoff, INTRO, CUTOFF.padClosed, CUTOFF.padOpen),
    padClose: line("Pad filter closes", ghostCutoff, HALF, CUTOFF.padOpen, CUTOFF.padClosed),
    padOpenBridge: line("Pad filter opens (bridge)", ghostCutoff, HALF, CUTOFF.padClosed, CUTOFF.padOpen),
    padOutro: line("Pad filter closes (outro)", ghostCutoff, OUTRO, CUTOFF.padOpen, CUTOFF.padClosed),
    stringsOpenPre: line("Strings filter opens", stringsCutoff, PRE, CUTOFF.stringsClosed, CUTOFF.stringsOpen),
    stringsOpenBridge: line("Strings filter opens (bridge)", stringsCutoff, HALF, CUTOFF.stringsClosed, CUTOFF.stringsOpen),
    stringsSwellPre: line("Strings swell", stringsVolume, PRE, LEVEL.strings * SWELL_START, LEVEL.strings),
    stringsSwellBridge: line("Strings swell (bridge)", stringsVolume, HALF, LEVEL.strings * SWELL_START, LEVEL.strings),
    bellOpen: line("Bell filter opens", param(bell, "cutoff"), HALF, CUTOFF.bellClosed, CUTOFF.bellOpen),
    reverbSwell: automation("Hall swells", COLOR.auto, param(reverb, "volume"), [[0, LEVEL.reverb], [HALF * BAR / 2, LEVEL.reverb * REVERB_SWELL], [HALF * BAR, LEVEL.reverb]]),
    sweepRise: line("Sweep volume", sweepVolume, PRE, SWELL_START, SWEEP_TOP),
    sweepRiseBridge: line("Sweep volume (bridge)", sweepVolume, HALF, SWELL_START, SWEEP_TOP),
    masterFade: automation("Master fade", COLOR.auto, param(master, "volume"), [[0, LEVEL.master], [BAR, LEVEL.master], [OUTRO * BAR, LEVEL.master * FADE_END]]),
  };

  const rows = [["Drums", "drums"], ["Fills", "drums"], ["Bass", "bass"], ["Pad", "pad"], ["Warm pad", "pad"], ["Strings", "strings"], ["Keys", "keys"], ["Music box", "bell"], ["Pluck", "pluck"],
    ["Hook", "bell"], ["Lead", "lead"], ["Riser", "fx"], ["Sweep", "fx"], ["Glitter", "fx"], ["Vocal", "vocal"], ["Harmony", "vocal"], ["Pad cutoff", "auto"], ["Strings cutoff", "auto"],
    ["Strings volume", "auto"], ["Hook cutoff", "auto"], ["Hall volume", "auto"], ["Sweep volume", "auto"], ["Master volume", "auto"]].map(([name, color]) => ({name, color: COLOR[color]}));
  /** Plays a part (pattern or automation) in the second half of a section, after four silent bars. */
  const late = ref => [rest(HALF), place(ref, HALF)];
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: [intro.ghost, intro.ghost], "Pad cutoff": auto.padOpenIntro, "Music box": [intro.box, intro.box], Glitter: late(intro.glitter),
      Drums: late(beatIntro), Bass: late(intro.bassSoft), Fills: [rest(INTRO - 1), backCrash]}},
    {name: "Verse A", bars: VERSE, play: {Drums: beatVerse, Bass: verse.bassSoft, Pad: verse.ghost, "Warm pad": verse.warm, Keys: verse.keysSoft, "Music box": late(verseLate.box),
      Vocal: verseOne, Fills: [rest(VERSE - 1), fill]}},
    {name: "Pre-chorus A", bars: PRE, play: {Drums: beatPre, Bass: pre.bassDrive, Pad: pre.ghost, "Warm pad": pre.warm, Strings: pre.strings, "Strings cutoff": auto.stringsOpenPre, "Strings volume": auto.stringsSwellPre,
      Pluck: pre.pluck, Keys: pre.keysFull, Riser: riseShort, Sweep: sweepShort, "Sweep volume": auto.sweepRise, Vocal: preVocal, Fills: [rest(PRE - 1), fill]}},
    {name: "Chorus A", bars: CHORUS, play: {Drums: beatChorus, Bass: chorus.bassDrive, Pad: chorus.ghost, "Warm pad": chorus.warm, Strings: chorus.strings, Keys: chorus.keysFull, Pluck: chorus.pluck,
      Vocal: chorusVocal, Harmony: chorusHarmony, Glitter: chorus.glitter, Fills: [crashHit, rest(CHORUS - 2), fill]}},
    {name: "Verse B", bars: VERSE, play: {Drums: beatVerse, Bass: verse.bassSoft, Pad: verse.ghost, "Warm pad": verse.warm, Keys: verse.keysSoft, "Music box": verse.box, Pluck: late(verseLate.pluck),
      Vocal: verseTwo, Fills: [rest(VERSE - 1), fill]}},
    {name: "Pre-chorus B", bars: PRE, play: {Drums: beatPre, Bass: pre.bassDrive, Pad: pre.ghost, "Warm pad": pre.warm, Strings: pre.strings, "Strings cutoff": auto.stringsOpenPre, "Strings volume": auto.stringsSwellPre,
      Pluck: pre.pluck, Keys: pre.keysFull, Riser: riseShort, Sweep: sweepShort, "Sweep volume": auto.sweepRise, Vocal: preVocal, Fills: [rest(PRE - 1), fill]}},
    {name: "Chorus B", bars: CHORUS, play: {Drums: beatChorus, Bass: chorus.bassDrive, Pad: chorus.ghost, "Warm pad": chorus.warm, Strings: chorus.strings, Keys: chorus.keysFull, Pluck: chorus.pluck,
      Hook: hook, Vocal: chorusVocal, Harmony: chorusHarmony, Glitter: chorus.glitter, Fills: [crashHit, rest(CHORUS - 2), fill]}},
    {name: "Bridge", bars: BRIDGE, play: {Drums: [place(beatBridge, HALF), place(beatBuild, HALF)], Fills: [rest(HALF), roll], Pad: [bridgeSung.ghost, bridgeBuild.ghost],
      "Pad cutoff": [place(auto.padClose, HALF), place(auto.padOpenBridge, HALF)], "Warm pad": late(bridgeBuild.warm), Strings: late(bridgeBuild.strings),
      "Strings cutoff": late(auto.stringsOpenBridge), "Strings volume": late(auto.stringsSwellBridge), "Music box": [bridgeSung.box], Glitter: [bridgeSung.glitter],
      Bass: late(bridgeBuild.bassDrive), Lead: late(tease), Hook: late(hookTease), "Hook cutoff": late(auto.bellOpen), Riser: late(riseLong), Sweep: late(sweepLong),
      "Sweep volume": late(auto.sweepRiseBridge), "Hall volume": [place(auto.reverbSwell, HALF)], Vocal: [bridgeVocal], Harmony: [bridgeHarmony]}},
    {name: "Final chorus", bars: FINAL, play: {Drums: beatFinal, Bass: [chorus.bassDrive, chorus.bassDrive], Pad: [chorus.ghost, chorus.ghost], "Warm pad": [chorus.warm, chorus.warm],
      Strings: [chorus.strings, chorus.strings], Keys: [chorus.keysFull, chorus.keysFull], Pluck: [chorus.pluck, chorus.pluck], Hook: [hook, hook], Lead: [rest(CHORUS), leadDouble],
      Vocal: [chorusVocal, chorusVocal], Harmony: [chorusHarmony, chorusHarmony], Glitter: [chorus.glitter, chorus.glitter],
      Fills: [crashHit, rest(CHORUS - 2), fill, crashHit, rest(CHORUS - 1)]}},
    {name: "Outro", bars: OUTRO, play: {Pad: outro.ghost, "Pad cutoff": auto.padOutro, "Warm pad": outro.warm, Keys: outro.keysSoft, "Music box": outro.box, Glitter: outro.glitter, Bass: outro.bassSoft,
      "Master volume": auto.masterFade}},
  ];
  return buildProject({name: "Glass Harbor", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
