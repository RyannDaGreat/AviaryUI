/**
 * "Snowfall Tapes": lo-fi hip hop in F major at 82 BPM with a lazy swing. Dusty boom-bap drums through a crushed drum
 * bus, vinyl crackle, rootless 9th/13th chords on an FM electric piano (lowpassed, bit-crushed, chorus wobble), a round
 * walking bass on the roots, and a soft vibrato lead; the bells take the tune in the second half.
 *
 * Harmony: A = Gm9 – C13 – Fmaj9 – Dm9 (ii – V – I – vi), B = Bbmaj9 – Am7 – Gm9 – C9sus4 (IV – iii – ii – V).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, humanize, strum, repeat, transpose, scaleVel,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 82;
/** Off-beat sixteenths land late by this fraction of the maximum shuffle: the lazy lo-fi feel. */
const SWING = 0.55;

/** Section lengths in bars. */
const INTRO = 4, VERSE = 8, BREAK = 4, OUTRO = 8;
/** Ticks between the notes of a strummed chord, and how far (ticks) humanized notes may drift off the grid. */
const STRUM_TICKS = 4, DRIFT = 3;

const COLOR = {drums: PALETTE[1], vinyl: PALETTE[9], bass: PALETTE[6], keys: PALETTE[4], lead: PALETTE[8], bells: PALETTE[5], auto: PALETTE[3]};

/**
 * Pure function. A chord without its root (the bass plays it): the usual jazz piano voicing.
 *
 * Examples:
 *     >>> rootless(chord("G4", "min9"))  // [58, 62, 65, 69]  (Bb D F A)
 */
function rootless(pitches) {
  return pitches.slice(1);
}

const A_CHORDS = [rootless(chord("G4", "min9")), rootless(chord("C5", "dom13")), rootless(chord("F4", "maj9")), rootless(chord("D5", "min9"))];
const A_ROOTS = ["G2", "C3", "F2", "D3"].map(pitch);
/** C9sus4 written out: C F G Bb D (root dropped by rootless). */
const C9SUS4 = [pitch("C5"), pitch("F5"), pitch("G5"), pitch("Bb5"), pitch("D6")];
const B_CHORDS = [rootless(chord("Bb4", "maj9")), chord("A4", "min7"), rootless(chord("G4", "min9")), rootless(C9SUS4)];
const B_ROOTS = ["Bb2", "A2", "G2", "C3"].map(pitch);
/** Register (MIDI) the electric piano is voiced around. */
const KEYS_CENTER = pitch("F5");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {drums: 0.75, vinyl: 0.3, bass: 0.7, keys: 0.6, lead: 0.42, bells: 0.4, reverb: 0.5, delay: 0.45, master: 0.8};

const MELODY_A = [
  "-:2 D6:2 F6:3 A6:1 G6:4 F6:2 D6:2",
  "E6:6 -:2 D6:2 C6:2 A5:4",
  "-:4 C6:2 E6:2 G6:6 E6:2",
  "F6:3 E6:1 D6:4 -:4 A5:2 C6:2",
].join(" ");
const MELODY_B = [
  "D6:4 C6:2 A5:2 -:2 F6:4 D6:2",
  "E6:6 -:2 G6:2 E6:2 C6:4",
  "D6:2 F6:2 A6:4 G6:2 F6:2 D6:4",
  "F6:8 -:4 C6:2 D6:2",
].join(" ");

/** Bass note lengths in steps: the long root, the fifth on beat 3, the approach note. */
const ROOT_STEPS = 6, FIFTH_STEPS = 4, APPROACH_STEPS = 2;

/**
 * Pure function. A walking bass: per bar the root on beat 1, its fifth on beat 3, and a chromatic approach note a
 * semitone from the next bar's root on the last sixteenth.
 *
 * Args:
 *     roots (number[]): one root per bar; the line loops, so the last bar approaches the first root
 *
 * Examples:
 *     >>> walkingBass([31, 36]).map(n => n.pitch)  // [31, 38, 35, 36, 43, 32]
 */
function walkingBass(roots) {
  return roots.flatMap((root, index) => {
    const next = roots[(index + 1) % roots.length];
    const approach = next > root ? next - 1 : next + 1;
    return [
      {tick: index * BAR, pitch: root, dur: ROOT_STEPS * STEP, vel: 0.8},
      {tick: index * BAR + 8 * STEP, pitch: root + 7, dur: FIFTH_STEPS * STEP, vel: 0.62},
      {tick: index * BAR + 14 * STEP, pitch: approach, dur: APPROACH_STEPS * STEP, vel: 0.5},
    ];
  });
}

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().swing  // 0.55
 */
export function build() {
  const reverb = insert("Reverb", COLOR.vinyl, [createEffect("eq", {lowCut: 300, highCut: 7000}), createEffect("reverb", {decay: 2.8, predelay: 0.04, damping: 4500, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.vinyl, [createEffect("delay", {time: "1/4d", feedback: 0.42, tone: 2500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay});
  const drumBus = insert("Drums", COLOR.drums, [
    createEffect("eq", {lowCut: 35, highCut: 9000, lowGain: 2, lowFreq: 90}),
    createEffect("distortion", {mode: "crush", bits: 12, downsample: 2, mix: 0.35}),
    createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.01, release: 0.12, knee: 6}),
  ], {volume: LEVEL.drums, sends: [[reverb, 0.06]]});
  const vinylBus = insert("Vinyl", COLOR.vinyl, [createEffect("eq", {lowCut: 400, highCut: 8000})], {volume: LEVEL.vinyl});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30, highCut: 2500}), createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.02, release: 0.2})], {volume: LEVEL.bass});
  const keysFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 1.5});
  const keysBus = insert("Keys", COLOR.keys, [
    createEffect("eq", {lowCut: 120, highCut: 7000, midGain: -2, midFreq: 450}),
    keysFilter,
    createEffect("distortion", {mode: "crush", bits: 10, downsample: 2, mix: 0.3}),
    createEffect("chorus", {rate: 0.4, depth: 6, mix: 0.35}),
  ], {volume: LEVEL.keys, sends: [[reverb, 0.3]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 250, highCut: 6000})], {volume: LEVEL.lead, sends: [[delay, 0.3], [reverb, 0.3]]});
  const bellsBus = insert("Bells", COLOR.bells, [createEffect("eq", {lowCut: 300, highCut: 7000})], {volume: LEVEL.bells, pan: 0.2, sends: [[delay, 0.35], [reverb, 0.35]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25, highCut: 12000, lowGain: 1, lowFreq: 100}),
    createEffect("distortion", {mode: "soft", drive: 0.1, mix: 0.5}),
    createEffect("compressor", {threshold: -12, ratio: 2, attack: 0.02, release: 0.3, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, drumBus, vinylBus, bassBus, keysBus, leadBus, bellsBus, reverb, delay];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-lofi", drumBus);
  const snare = drum("Snare", "snare-lofi", drumBus);
  const rim = drum("Rim", "rim", drumBus);
  const hat = drum("Hat", "hat-closed", drumBus, {cutoff: 9000});
  const openHat = drum("Open hat", "hat-open", drumBus, {cutoff: 8000});
  const shaker = drum("Shaker", "shaker", drumBus);
  const vinyl = drum("Vinyl", "vinyl", vinylBus);
  const bass = createChannel("Bass", "synth", {wave1: "triangle", wave2: "sine", oscMix: 0.5, sub: 0.3, cutoff: 600, resonance: 0.5, filterEnv: 0.8,
    fD: 0.3, fS: 0.3, aA: 0.01, aD: 0.4, aS: 0.7, aR: 0.12, mono: true, glide: 0.03, gain: 0.6}, {color: COLOR.bass, mixer: bassBus.id});
  const keys = createChannel("E-piano", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 1, ratio3: 14, index2: 1.5, index3: 0.4,
    mA: 0.001, mD: 0.5, mS: 0.1, mR: 0.4, aA: 0.002, aD: 2.5, aS: 0.25, aR: 0.6, cutoff: 3500, gain: 0.5}, {color: COLOR.keys, mixer: keysBus.id});
  const lead = createChannel("Soft lead", "synth", {wave1: "triangle", wave2: "sine", osc2Semi: 12, oscMix: 0.25, cutoff: 2500, resonance: 0.5,
    aA: 0.03, aD: 0.5, aS: 0.6, aR: 0.35, lfoRate: 5, lfoPitch: 12, mono: true, glide: 0.04, gain: 0.5}, {color: COLOR.lead, mixer: leadBus.id});
  const bells = createChannel("Bells", "fm", {algorithm: "stack", ratio1: 1, ratio2: 3.5, ratio3: 1, index2: 2, index3: 0,
    mA: 0.001, mD: 0.3, mS: 0, mR: 0.3, aA: 0.002, aD: 1.2, aS: 0, aR: 0.8, cutoff: 6000, gain: 0.45}, {color: COLOR.bells, mixer: bellsBus.id});
  const channels = [kick, snare, rim, hat, openHat, shaker, vinyl, bass, keys, lead, bells];

  // Drums: two-bar phrases, every hit humanized in velocity and a little in time
  const loose = (notes, seed) => humanize(notes, {seed, vel: 0.1, timing: DRIFT});
  const kicks = hits("x.........x..... x......o..x...o.");
  const snares = hits("....x.......x... ....x..g....x..g");
  const hats = repeat(hits("x.o.x.ox x.o.x.o."), 2, BAR);
  const beat = pattern("Beat", 2, COLOR.drums, [[kick, loose(kicks, 1)], [snare, loose(snares, 2)], [hat, loose(hats, 3)]]);
  const beatB = pattern("Beat B", 2, COLOR.drums, [[kick, loose(kicks, 4)], [snare, loose(snares, 5)], [hat, loose(hats, 6)],
    [openHat, loose(hits("..............o. ..............o."), 7)], [shaker, loose(repeat(hits("g.o.g.o.g.o.g.o."), 2, BAR), 8)]]);
  const beatFill = pattern("Beat fill", 2, COLOR.drums, [[kick, loose(hits("x.........x..... x......o..x....."), 9)],
    [snare, loose(hits("....x.......x... ....x..g....x.gx"), 10)], [rim, loose(hits("................ ...........o..o."), 11)], [hat, loose(hats, 12)]]);
  const hatsOnly = pattern("Hats + rim", 2, COLOR.drums, [[hat, loose(scaleVel(hats, 0.7), 13)], [rim, loose(hits("....o.......o... ....o.......o..."), 14)]]);
  const crackle = pattern("Vinyl", 1, COLOR.vinyl, [[vinyl, hits("x")]]);

  // Harmony
  const comp = [{tick: 0, dur: 9 * STEP, vel: 0.62}, {tick: 10 * STEP, dur: 5 * STEP, vel: 0.45}];
  const held = [{tick: 0, dur: BAR - STEP, vel: 0.55}];
  const keysNotes = (chords, rhythm, seed) => humanize(strum(slotNotes(voiceLead(chords, KEYS_CENTER), BAR, rhythm), STRUM_TICKS), {seed, vel: 0.06, timing: DRIFT});
  const keysA = pattern("Keys A", 4, COLOR.keys, [[keys, keysNotes(A_CHORDS, comp, 20)]]);
  const keysB = pattern("Keys B", 4, COLOR.keys, [[keys, keysNotes(B_CHORDS, comp, 21)]]);
  const keysHeldA = pattern("Keys A (held)", 4, COLOR.keys, [[keys, keysNotes(A_CHORDS, held, 22)]]);
  const keysHeldB = pattern("Keys B (held)", 4, COLOR.keys, [[keys, keysNotes(B_CHORDS, held, 23)]]);
  const bassA = pattern("Bass A", 4, COLOR.bass, [[bass, humanize(walkingBass(A_ROOTS), {seed: 24, vel: 0.05, timing: DRIFT})]]);
  const bassB = pattern("Bass B", 4, COLOR.bass, [[bass, humanize(walkingBass(B_ROOTS), {seed: 25, vel: 0.05, timing: DRIFT})]]);

  // Melodies
  const lazy = (text, seed, vel = 0.7) => humanize(melody(text, {gate: 1.02, vel}), {seed, vel: 0.07, timing: DRIFT});
  const leadA = pattern("Melody A", 4, COLOR.lead, [[lead, lazy(MELODY_A, 30)]]);
  const leadB = pattern("Melody B", 4, COLOR.lead, [[lead, lazy(MELODY_B, 31)]]);
  const bellsA = pattern("Bells A", 4, COLOR.bells, [[bells, transpose(lazy(MELODY_A, 32, 0.6), -12)]]);
  const bellsB = pattern("Bells B", 4, COLOR.bells, [[bells, lazy(MELODY_B, 33, 0.5)]]);

  // Automation
  const keysOpen = automation("Keys filter intro", COLOR.auto, param(keysBus, "cutoff", keysFilter), [[0, 500], [INTRO * BAR, 20000]]);
  const keysDip = automation("Keys filter break", COLOR.auto, param(keysBus, "cutoff", keysFilter), [[0, 20000], [BAR, 900], [(BREAK - 1) * BAR, 1400], [BREAK * BAR, 20000]]);
  const keysClose = automation("Keys filter outro", COLOR.auto, param(keysBus, "cutoff", keysFilter), [[0, 20000], [OUTRO * BAR / 2, 6000], [OUTRO * BAR, 350]]);
  const vinylIn = automation("Vinyl swell", COLOR.auto, param(vinylBus, "volume"), [[0, 0.6], [INTRO * BAR, LEVEL.vinyl]]);
  const keysFade = automation("Keys fade", COLOR.auto, param(keysBus, "volume"), [[0, LEVEL.keys], [OUTRO * BAR / 2, LEVEL.keys], [OUTRO * BAR, 0]]);

  const rows = [["Drums", COLOR.drums], ["Vinyl", COLOR.vinyl], ["Bass", COLOR.bass], ["Keys", COLOR.keys], ["Lead", COLOR.lead], ["Bells", COLOR.bells],
    ["Keys filter", COLOR.auto], ["Volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const phrase = [place(beat, 6), beatFill];
  const sections = [
    {name: "Intro", bars: INTRO, play: {Vinyl: crackle, Keys: keysHeldA, "Keys filter": keysOpen, Volume: vinylIn}},
    {name: "Verse 1", bars: VERSE, play: {Drums: phrase, Vinyl: crackle, Bass: bassA, Keys: keysA}},
    {name: "Theme 1", bars: VERSE, play: {Drums: [place(beatB, 6), beatFill], Vinyl: crackle, Bass: [bassA, bassB], Keys: [keysA, keysB], Lead: [leadA, leadB]}},
    {name: "Break", bars: BREAK, play: {Drums: hatsOnly, Vinyl: crackle, Keys: keysHeldB, Lead: leadB, "Keys filter": keysDip}},
    {name: "Verse 2", bars: VERSE, play: {Drums: [place(beatB, 6), beatFill], Vinyl: crackle, Bass: bassA, Keys: keysA, Bells: bellsA}},
    {name: "Theme 2", bars: VERSE, play: {Drums: [place(beatB, 6), beatFill], Vinyl: crackle, Bass: bassB, Keys: keysB, Lead: leadB, Bells: [rest(4), bellsB]}},
    {name: "Outro", bars: OUTRO, play: {Drums: [place(hatsOnly, OUTRO / 2)], Vinyl: crackle, Bass: [place(bassA, OUTRO / 2)], Keys: keysHeldA, Bells: [rest(4), bellsA],
      "Keys filter": keysClose, Volume: keysFade}},
  ];
  return buildProject({name: "Snowfall Tapes", bpm: BPM, swing: SWING, channels, mixer, arrangement: arrange(sections, rows)});
}
