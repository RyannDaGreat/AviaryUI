/**
 * "Pixel Floe": an upbeat 8-bit video-game tune in C major at 150 BPM. Square-wave lead and an octave-layered pulse
 * echo, a triangle bass bouncing in octaves, 32nd-note chord arpeggios, and crushed drums. A fanfare jingle opens it,
 * two verses lead to a chorus, a bridge turns to A minor, a lift on A climbs into the chorus again a tone higher
 * (D major), and a short jingle ends on a held D major chord.
 *
 * Harmony: intro C – Am – F – G (I – vi – IV – V); verse A C – Am – Dm – G (I – vi – ii – V);
 * verse B F – G – Em – Am – Dm – Em – F – G (IV – V – iii – vi – ii – iii – IV – V);
 * chorus C – G – Am – F – Dm – G – C – G (I – V – vi – IV – ii – V – I – V);
 * bridge Am – F – G – Em – Am – Dm – E – E (i – VI – VII – v – i – iv – V – V in A minor);
 * lift F – G – Asus4 – A (bVI – bVII – I in A, which becomes V of D); ending in D: G – A – D (IV – V – I).
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, BEAT, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, withSemis, arpeggio, humanize, crescendo, repeat,
  shift, transpose, scaleVel, window_, pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 150;

/** Section lengths in bars. */
const INTRO = 4, VERSE_A = 8, VERSE_B = 8, CHORUS = 16, VERSE_A2 = 8, BRIDGE = 8, LIFT = 4, KEY_CHORUS = 16, ENDING = 4;
/** One pass of the chorus melody; each chorus plays it twice. */
const CHORUS_PASS = 8;
/** Semitones the last chorus moves up (C major to D major). */
const KEY_CHANGE = 2;
/** Sixteenth steps in one bar: every melody bar must add up to this. */
const STEPS_PER_BAR = BAR / STEP;
/** Ticks the echo line trails the lead by (an eighth note), and its velocity factor. */
const ECHO_DELAY = BEAT / 2, ECHO_VEL = 0.6;
/** Scale steps for parallel harmony lines: a third and a sixth below. */
const THIRD_BELOW = -2, SIXTH_BELOW = -5;

const COLOR = {drums: PALETTE[0], crash: PALETTE[1], bass: PALETTE[6], arp: PALETTE[4], lead: PALETTE[8], echo: PALETTE[7],
  fx: PALETTE[9], auto: PALETTE[2]};

/** Progressions as [root, quality] per bar. */
const INTRO_PROG = [["C5", "maj"], ["A4", "min"], ["F4", "maj"], ["G4", "maj"]];
const VERSE_A_PROG = [["C5", "maj"], ["A4", "min"], ["D5", "min"], ["G4", "maj"]];
const VERSE_B_PROG = [["F4", "maj"], ["G4", "maj"], ["E4", "min"], ["A4", "min"], ["D5", "min"], ["E4", "min"], ["F4", "maj"], ["G4", "maj"]];
const CHORUS_PROG = [["C5", "maj"], ["G4", "maj"], ["A4", "min"], ["F4", "maj"], ["D5", "min"], ["G4", "maj"], ["C5", "maj"], ["G4", "maj"]];
const BRIDGE_PROG = [["A4", "min"], ["F4", "maj"], ["G4", "maj"], ["E4", "min"], ["A4", "min"], ["D5", "min"], ["E4", "maj"], ["E4", "maj"]];
const LIFT_PROG = [["F4", "maj"], ["G4", "maj"], ["A4", "sus4"], ["A4", "maj"]];
const ENDING_PROG = [["G4", "maj"], ["A4", "maj"], ["D5", "maj"], ["D5", "maj"]];
/** Tonics (MIDI) the harmony lines are built on: C major, and D major after the key change. */
const TONIC_C = pitch("C5"), TONIC_D = pitch("D5");
/** Lowest bass root (E3, 82 Hz): roots sit in the octave above it, where a triangle wave still carries. */
const BASS_LOW = pitch("E3");
/** Register (MIDI) the arpeggiated chords are voiced around, below the lead. */
const ARP_CENTER = pitch("G5");

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {drums: 0.75, cymbals: 0.4, bass: 0.8, arp: 0.4, lead: 0.55, echo: 0.35, delay: 0.3, reverb: 0.35, master: 0.8};
/** Lead tone: its resting cutoff (Hz), where verse B opens up from, and its vibrato (cents) at rest and on long notes. */
const LEAD_CUTOFF = 9000, LEAD_CUTOFF_CLOSED = 1500, VIBRATO_REST = 6, VIBRATO_LONG = 20;
/** Arp bus filter (Hz): closed at the start of the intro, dark in the bridge, open otherwise. */
const ARP_OPEN = 20000, ARP_CLOSED = 300, ARP_DARK = 1200;

/** Melodies: one string per bar, sixteenth steps (see phrase()). */
const INTRO_LEAD = [
  "G5:2 C6:2 E6:2 G6:2 C7:4> -:4",
  "A5:2 C6:2 E6:2 A6:2 C7:4> -:4",
  "A6:2 G6:2 F6:2 A6:2 C7:2 A6:2 F6:4",
  "G6:2 -:1 G6:1 G6:2 -:2 B6:2 C7:2 D7:4>",
];
const VERSE_A_LEAD = [
  "C6:2 -:2 G5:2 C6:2 E6:2 -:2 D6:2 C6:2",
  "E6:2 -:2 A5:2 C6:2 E6:4 D6:2 C6:2",
  "F6:2 -:2 D6:2 F6:2 A6:4 G6:2 F6:2",
  "G6:4 F6:2 E6:2 D6:4 B5:4",
  "C6:2 -:2 G5:2 C6:2 E6:2 -:2 G6:2 E6:2",
  "A6:2 -:2 E6:2 C6:2 A5:4 C6:2 E6:2",
  "D6:2 E6:2 F6:2 A6:2 G6:2 F6:2 E6:2 D6:2",
  "B5:4 D6:4 G6:6 -:2",
];
const VERSE_B_LEAD = [
  "A6:6 G6:2 F6:4 C6:4",
  "B6:6 A6:2 G6:4 D6:4",
  "G6:4 E6:4 B5:4 E6:4",
  "C7:8 B6:4 A6:4",
  "A6:6 G6:2 F6:4 D6:4",
  "G6:6 A6:2 G6:4 E6:4",
  "F6:4 A6:4 C7:4 A6:4",
  "B6:4 C7:2 B6:2 A6:2 G6:2 F6:2 D6:2",
];
/** The chorus: a question (bars 1-4, ending open on G over F) and an answer (bars 5-8, resolving to C, then a run back). */
const CHORUS_LEAD = [
  "E6:2 G6:2 C7:4 B6:2 C7:2 G6:4",
  "D6:2 G6:2 B6:4 A6:2 G6:2 D6:4",
  "E6:2 A6:2 C7:4 B6:2 A6:2 E6:4",
  "F6:4 A6:4 G6:6 -:2",
  "F6:3 E6:1 D6:2 F6:2 A6:4 G6:2 F6:2",
  "G6:2 A6:2 B6:4 C7:2 B6:2 D7:4",
  "C7:6> B6:2 C7:2 G6:2 E6:4",
  "G6:2 F6:2 E6:2 D6:2 B5:2 C6:2 D6:4",
];
const BRIDGE_LEAD = [
  "A6:6 B6:2 C7:4 B6:4",
  "A6:8 G6:4 F6:4",
  "G6:6 A6:2 B6:4 D7:4",
  "B6:8 G6:4 E6:4",
  "C7:6 B6:2 A6:4 E6:4",
  "F6:6 E6:2 D6:4 F6:4",
  "G#6:6 A6:2 B6:4 D7:4",
  "E7:8 D7:2 C7:2 B6:2 G#6:2",
];
const LIFT_LEAD = ["A6:4 C7:4 F6:4 A6:4", "B6:4 D7:4 G6:4 B6:4", "D7:16", "C#7:16"];
/** The ending jingle, already in D major. */
const ENDING_LEAD = [
  "B6:2 A6:2 G6:2 B6:2 D7:4 B6:4",
  "C#7:2 B6:2 A6:2 C#7:2 E7:4 C#7:4",
  "D7:2 -:2 A6:2 F#6:2 -:2 A6:2 D7:4>",
  "D7:12> -:4",
];

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 150
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 300, highCut: 8000}), createEffect("reverb", {decay: 1.2, predelay: 0.01, damping: 6000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8", feedback: 0.3, tone: 4500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay});
  const drumBus = insert("Drums", COLOR.drums, [createEffect("eq", {lowCut: 35, lowGain: 2, lowFreq: 80, midGain: -2, midFreq: 400}),
    createEffect("distortion", {mode: "crush", bits: 6, downsample: 4, tone: 9000, mix: 0.6})], {volume: LEVEL.drums, sends: [[reverb, 0.08]]});
  const cymbalBus = insert("Cymbals", COLOR.crash, [createEffect("eq", {lowCut: 500}),
    createEffect("distortion", {mode: "crush", bits: 5, downsample: 2, tone: 11000, mix: 0.5})], {volume: LEVEL.cymbals, pan: 0.15, sends: [[reverb, 0.1]]});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 40, highCut: 6000, lowGain: 1.5, lowFreq: 100})], {volume: LEVEL.bass});
  const arpFilter = createEffect("filter", {filterType: "lowpass", cutoff: ARP_OPEN, resonance: 4});
  const arpBus = insert("Arp", COLOR.arp, [createEffect("eq", {lowCut: 300, highCut: 10000}), arpFilter],
    {volume: LEVEL.arp, pan: 0.2, sends: [[delay, 0.12], [reverb, 0.12]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 250, midGain: 1.5, midFreq: 2000}),
    createEffect("distortion", {mode: "crush", bits: 8, downsample: 2, tone: 10000, mix: 0.3})], {volume: LEVEL.lead, sends: [[delay, 0.18], [reverb, 0.15]]});
  const echoBus = insert("Echo", COLOR.echo, [createEffect("eq", {lowCut: 300, highCut: 7000})], {volume: LEVEL.echo, pan: -0.3, sends: [[reverb, 0.2]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master);
  const mixer = [master, drumBus, cymbalBus, bassBus, arpBus, leadBus, echoBus, reverb, delay];

  /** Pure function (apart from the id). A sampler channel on a bus, e.g. drum("Kick", "kick-punch", drumBus).instrument.type // "sampler" */
  const drum = (name, sample, bus) => createChannel(name, "sampler", {sample}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-punch", drumBus);
  const snare = drum("Snare", "snare-tight", drumBus);
  const tomHigh = drum("Tom high", "tom-high", drumBus);
  const tomMid = drum("Tom mid", "tom-mid", drumBus);
  const tomLow = drum("Tom low", "tom-low", drumBus);
  const hat = drum("Closed hat", "hat-closed", cymbalBus);
  const openHat = drum("Open hat", "hat-open", cymbalBus);
  const crash = drum("Crash", "crash", cymbalBus);
  const pulse = {wave1: "square", wave2: "square", osc2Detune: 0, unison: 1, spread: 0, resonance: 0, filterEnv: 0, keyTrack: 0, glide: 0};
  const lead = createChannel("Square lead", "synth", {...pulse, oscMix: 0.5, cutoff: LEAD_CUTOFF, aA: 0.002, aD: 0.12, aS: 0.7, aR: 0.05,
    lfoRate: 6, lfoPitch: VIBRATO_REST, mono: true, gain: 0.35}, {color: COLOR.lead, mixer: leadBus.id});
  const echo = createChannel("Pulse echo", "synth", {...pulse, osc2Semi: 12, oscMix: 0.3, cutoff: 6000, aA: 0.002, aD: 0.1, aS: 0.6, aR: 0.05,
    lfoRate: 6, lfoPitch: VIBRATO_REST, mono: true, gain: 0.3}, {color: COLOR.echo, mixer: echoBus.id});
  const arp = createChannel("Arp", "synth", {...pulse, oscMix: 0.5, cutoff: 12000, aA: 0.001, aD: 0.08, aS: 0.4, aR: 0.03, gain: 0.25},
    {color: COLOR.arp, mixer: arpBus.id});
  const bass = createChannel("Triangle bass", "synth", {...pulse, wave1: "triangle", wave2: "triangle", oscMix: 0.5, cutoff: 5000,
    aA: 0.002, aD: 0.1, aS: 0.85, aR: 0.03, mono: true, gain: 0.7}, {color: COLOR.bass, mixer: bassBus.id});
  const channels = [kick, snare, tomHigh, tomMid, tomLow, hat, openHat, crash, bass, arp, lead, echo];

  // Drums: grooves one or two bars long, fills of one bar to end each section
  const verseHats = hits("x.x.x.x.x.x.x.x.");
  const beatIntro = pattern("Beat intro", 1, COLOR.drums, [[kick, hits("x.......x.......")], [hat, humanize(hits("o.o.o.o.o.o.o.o."), {seed: 1, vel: 0.05})]]);
  const beatVerse = pattern("Beat verse", 1, COLOR.drums, [[kick, hits("x.......x.x.....")], [snare, hits("....x.......x...")],
    [hat, humanize(verseHats, {seed: 2, vel: 0.06})]]);
  const beatVerseB = pattern("Beat verse B", 2, COLOR.drums, [[kick, hits("x.....x.x....... x.....x.x.....x.")],
    [snare, hits("....x.......x... ....x.......x..g")], [hat, humanize(repeat(hits("xgxgxgxgxgxgxgxg"), 2, BAR), {seed: 3, vel: 0.05})]]);
  const beatVerse2 = pattern("Beat verse 2", 2, COLOR.drums, [[kick, hits("x.......x.x..... x.......x.x...x.")],
    [snare, hits("....x.......x... ....x..g....x...")], [hat, humanize(repeat(hits("xgxgxgxgxgxgxgxg"), 2, BAR), {seed: 4, vel: 0.05})],
    [openHat, hits("..............o. ..............o.")]]);
  const chorusClosed = repeat(hits("xg.gxg.gxg.gxg.g"), 2, BAR);
  const beatChorus = pattern("Beat chorus", 2, COLOR.drums, [[kick, humanize(repeat(hits("x...x...x...x..."), 2, BAR), {seed: 5, vel: 0.03})],
    [snare, hits("....x.......x... ....x.......x.x.")], [hat, humanize(chorusClosed, {seed: 6, vel: 0.05})],
    [openHat, humanize(repeat(hits("..x...x...x...x."), 2, BAR), {seed: 7, vel: 0.05})]]);
  const beatBridge = pattern("Beat bridge", 2, COLOR.drums, [[kick, hits("x.........x..... x.........x..x..")],
    [snare, hits("........x....... ........x.......")], [hat, humanize(repeat(hits("o.o.o.o.o.o.o.o."), 2, BAR), {seed: 8, vel: 0.05})],
    [tomLow, hits("................ ..............o.")]]);
  const snareFill = pattern("Snare fill", 1, COLOR.drums, [[kick, hits("x.......x.......")], [hat, hits("x.x.x.x.")],
    [snare, crescendo(hits("....x.x.xxxxxxxx"), 0.5, 1)]]);
  const tomFill = pattern("Tom fill", 1, COLOR.drums, [[kick, hits("x.....x.........")], [snare, hits("....x...")], [hat, hits("x.x.x.x.")],
    ...[[tomHigh, "........xx......"], [tomMid, "..........xx...."], [tomLow, "............xxxX"]].map(([channel, text]) => [channel, crescendo(hits(text), 0.7, 1)])]);
  const liftRoll = pattern("Lift roll", LIFT, COLOR.drums, [[kick, repeat(hits("x...x...x...x..."), LIFT, BAR)], [snare, crescendo([
    ...hits("x...x...x...x..."), ...hits("x.x.x.x.x.x.x.x.", {offset: BAR}), ...hits("xxxxxxxxxxxxxxxx", {offset: 2 * BAR}),
    ...hits("xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", {offset: 3 * BAR, stepTicks: STEP / 2}),
  ], 0.3, 1)]]);
  const fanfareHits = pattern("Fanfare hits", 1, COLOR.drums, [[kick, hits("X...........X...")], [snare, hits("....x.x...x.....")],
    [tomLow, hits("..............xX")]]);
  const finalHit = pattern("Final hit", 1, COLOR.drums, [[kick, hits("X")]]);
  const crashHit = pattern("Crash", 1, COLOR.crash, [[crash, hits("X")]]);

  // Bass: roots in one octave, bounced to the octave (and fifth) above
  /** Pure function (apart from ids). Bass roots of `prog` played to a step rhythm with octave bounces `semis`, e.g. bassPattern("Bass", VERSE_A_PROG, "x.x.", [0, 12]).length // 1536 */
  const bassPattern = (name, prog, text, semis, semitones = 0) => pattern(name, prog.length, COLOR.bass,
    [[bass, humanize(transpose(slotNotes(bassRoots(prog), BAR, withSemis(hits(text, {dur: STEP - 4}), semis)), semitones), {seed: name.length, vel: 0.04})]]);
  const bassIntro = bassPattern("Bass intro", INTRO_PROG, "x...x...x...x...", [0, 12]);
  const bassVerse = bassPattern("Bass verse", VERSE_A_PROG, "x.x.x.x.x.x.x.x.", [0, 12]);
  const bassVerse2 = bassPattern("Bass verse gallop", VERSE_A_PROG, "x.xxx.xxx.xxx.xx", [0, 12, 12]);
  const bassVerseB = bassPattern("Bass verse B", VERSE_B_PROG, "x..x..x.x..x..x.", [0, 0, 12]);
  const bassChorus = bassPattern("Bass chorus", CHORUS_PROG, "x.x.x.x.x.x.x.x.", [0, 12, 7, 12]);
  const bassChorusKey = bassPattern("Bass chorus (D)", CHORUS_PROG, "x.x.x.x.x.x.x.x.", [0, 12, 7, 12], KEY_CHANGE);
  const bassBridge = bassPattern("Bass bridge", BRIDGE_PROG, "x.....x.x...x...", [0, 0, 12, 0]);
  const bassLift = pattern("Bass lift", LIFT, COLOR.bass, [[bass, crescendo(slotNotes(bassRoots(LIFT_PROG), BAR, withSemis(hits("x.x.x.x.x.x.x.x.", {dur: STEP - 4}), [0, 12])), 0.6, 1)]]);
  const bassEnd = pattern("Bass ending", ENDING, COLOR.bass, [[bass, [
    ...slotNotes(bassRoots(ENDING_PROG.slice(0, 2)), BAR, withSemis(hits("x.x.x.x.x.x.x.x.", {dur: STEP - 4}), [0, 12])),
    ...shift(hits("X...........X...", {pitch: bassRoots(ENDING_PROG)[2], dur: STEP}), 2 * BAR),
    ...hits("X", {pitch: bassRoots(ENDING_PROG)[3], dur: BAR - STEP, offset: 3 * BAR}),
  ]]]);

  // Arpeggiated chords
  /** Pure function (apart from ids). `prog` voice-led and arpeggiated one bar per chord, e.g. arpPattern("Arp", INTRO_PROG, fast).length // 1536 */
  const arpPattern = (name, prog, options, semitones = 0) => pattern(name, prog.length, COLOR.arp,
    [[arp, transpose(arpeggio(voiceLead(chordsOf(prog), ARP_CENTER), BAR, options), semitones)]]);
  const fast = {stepTicks: STEP / 2, vel: 0.6};
  const arpIntro = arpPattern("Arp intro", INTRO_PROG, {stepTicks: STEP, order: "updown", octaves: 2, vel: 0.65});
  const arpVerse = arpPattern("Arp verse", VERSE_A_PROG, {stepTicks: STEP, order: "updown", vel: 0.6});
  const arpVerseB = arpPattern("Arp verse B", VERSE_B_PROG, fast);
  const arpChorus = arpPattern("Arp chorus", CHORUS_PROG, fast);
  const arpChorusKey = arpPattern("Arp chorus (D)", CHORUS_PROG, fast, KEY_CHANGE);
  const arpBridge = arpPattern("Arp bridge", BRIDGE_PROG, {...fast, order: "down"});
  const arpLift = arpPattern("Arp lift", LIFT_PROG, {...fast, order: "updown", octaves: 2});
  const endVoicing = voiceLead(chordsOf(ENDING_PROG), ARP_CENTER);
  const arpEnd = pattern("Arp ending", ENDING, COLOR.arp, [[arp, [
    ...arpeggio(endVoicing.slice(0, 3), BAR, fast),
    ...slotNotes([[...endVoicing[3], endVoicing[3][0] + 12]], BAR, [{tick: 3 * BAR, dur: BAR - STEP, vel: 0.85}]),
  ]]]);

  // Lead and echo
  /** Pure function (apart from ids). A lead pattern from note specs, e.g. leadPattern("Lead", phrase(LIFT_LEAD), LIFT).length // 1536 */
  const leadPattern = (name, notes, bars) => pattern(name, bars, COLOR.lead, [[lead, notes]]);
  /** Pure function (apart from ids). An echo pattern from note specs, e.g. echoPattern("Echo", phrase(LIFT_LEAD), LIFT).length // 1536 */
  const echoPattern = (name, notes, bars) => pattern(name, bars, COLOR.echo, [[echo, notes]]);
  const chorusNotes = humanize(phrase(CHORUS_LEAD), {seed: 20, vel: 0.05});
  const verseANotes = humanize(phrase(VERSE_A_LEAD, {gate: 0.7}), {seed: 21, vel: 0.05});
  const bridgeNotes = humanize(phrase(BRIDGE_LEAD, {gate: 0.95, vel: 0.75}), {seed: 22, vel: 0.04});
  const endNotes = phrase(ENDING_LEAD);
  const leadIntro = leadPattern("Lead jingle", phrase(INTRO_LEAD, {gate: 0.8}), INTRO);
  const leadVerseA = leadPattern("Lead verse A", verseANotes, VERSE_A);
  const leadVerseB = leadPattern("Lead verse B", humanize(phrase(VERSE_B_LEAD, {gate: 0.92}), {seed: 23, vel: 0.05}), VERSE_B);
  const leadChorus = leadPattern("Lead chorus", chorusNotes, CHORUS_PASS);
  const leadChorusKey = leadPattern("Lead chorus (D)", transpose(chorusNotes, KEY_CHANGE), CHORUS_PASS);
  const leadBridge = leadPattern("Lead bridge", bridgeNotes, BRIDGE);
  const leadLift = leadPattern("Lead lift", phrase(LIFT_LEAD, {gate: 0.95}), LIFT);
  const leadEnd = leadPattern("Lead ending", endNotes, ENDING);
  /** Pure function. Notes an eighth later and softer, cut at `bars`, e.g. trailing(melody("C6:4"), 1)[0].tick // 48 */
  const trailing = (notes, bars) => window_(scaleVel(shift(notes, ECHO_DELAY), ECHO_VEL), 0, bars * BAR);
  const echoVerse = echoPattern("Echo verse (delayed)", trailing(verseANotes, VERSE_A2), VERSE_A2);
  const echoBridge = echoPattern("Echo bridge (delayed)", trailing(bridgeNotes, BRIDGE), BRIDGE);
  const harmonyChorus = echoPattern("Harmony chorus (3rd)", diatonic(chorusNotes, THIRD_BELOW, TONIC_C), CHORUS_PASS);
  const harmonyKey3 = echoPattern("Harmony chorus (D, 3rd)", transpose(diatonic(chorusNotes, THIRD_BELOW, TONIC_C), KEY_CHANGE), CHORUS_PASS);
  const harmonyKey6 = echoPattern("Harmony chorus (D, 6th)", transpose(diatonic(chorusNotes, SIXTH_BELOW, TONIC_C), KEY_CHANGE), CHORUS_PASS);
  const echoEnd = echoPattern("Harmony ending", [...diatonic(window_(endNotes, 0, 2 * BAR), THIRD_BELOW, TONIC_D),
    ...diatonic(window_(endNotes, 2 * BAR, ENDING * BAR), SIXTH_BELOW, TONIC_D)], ENDING);

  // Automation (curves end at the param's resting value, so nothing is left filtered after a clip)
  const arpCutoff = param(arpBus, "cutoff", arpFilter);
  const arpIntroOpen = automation("Arp filter intro", COLOR.auto, arpCutoff, [[0, ARP_CLOSED], [INTRO * BAR, ARP_OPEN]]);
  const arpBridgeDark = automation("Arp filter bridge", COLOR.auto, arpCutoff, [[0, ARP_OPEN], [2 * BAR, ARP_DARK]]);
  const arpLiftOpen = automation("Arp filter lift", COLOR.auto, arpCutoff, [[0, ARP_DARK], [LIFT * BAR, ARP_OPEN]]);
  const leadOpen = automation("Lead filter verse B", COLOR.auto, param(lead, "cutoff"), [[0, LEAD_CUTOFF_CLOSED], [VERSE_B * BAR, LEAD_CUTOFF]]);
  const vibrato = param(lead, "lfoPitch");
  const vibratoBridge = automation("Lead vibrato bridge", COLOR.auto, vibrato, [[0, VIBRATO_REST], [BAR, VIBRATO_LONG]]);
  const vibratoLift = automation("Lead vibrato lift", COLOR.auto, vibrato, [[0, VIBRATO_LONG], [LIFT * BAR - BEAT, VIBRATO_LONG], [LIFT * BAR, VIBRATO_REST]]);
  const echoFadeIn = automation("Echo fade in", COLOR.auto, param(echoBus, "volume"), [[0, 0], [VERSE_A2 * BAR / 2, LEVEL.echo]]);

  const rows = [["Drums", COLOR.drums], ["Crash", COLOR.crash], ["Bass", COLOR.bass], ["Arp", COLOR.arp], ["Lead", COLOR.lead], ["Echo", COLOR.echo],
    ["Arp filter", COLOR.auto], ["Lead filter", COLOR.auto], ["Lead vibrato", COLOR.auto], ["Echo volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const chorusDrums = [place(beatChorus, CHORUS_PASS - 1), tomFill, place(beatChorus, CHORUS_PASS - 1), snareFill];
  const chorusCrash = [crashHit, rest(CHORUS_PASS - 1), crashHit];
  const sections = [
    {name: "Intro jingle", bars: INTRO, play: {Drums: [place(beatIntro, INTRO - 1), snareFill], Bass: bassIntro, Arp: arpIntro, Lead: leadIntro,
      "Arp filter": arpIntroOpen}},
    {name: "Verse A", bars: VERSE_A, play: {Drums: [place(beatVerse, VERSE_A - 1), tomFill], Crash: [crashHit], Bass: bassVerse, Arp: arpVerse,
      Lead: leadVerseA}},
    {name: "Verse B", bars: VERSE_B, play: {Drums: [place(beatVerseB, VERSE_B - 1), snareFill], Crash: [crashHit], Bass: bassVerseB, Arp: arpVerseB,
      Lead: leadVerseB, "Lead filter": leadOpen}},
    {name: "Chorus", bars: CHORUS, play: {Drums: chorusDrums, Crash: chorusCrash, Bass: bassChorus, Arp: arpChorus, Lead: leadChorus,
      Echo: [rest(CHORUS_PASS), harmonyChorus]}},
    {name: "Verse A2", bars: VERSE_A2, play: {Drums: [place(beatVerse2, VERSE_A2 - 1), tomFill], Crash: [crashHit], Bass: bassVerse2, Arp: arpVerse,
      Lead: leadVerseA, Echo: echoVerse, "Echo volume": echoFadeIn}},
    {name: "Bridge", bars: BRIDGE, play: {Drums: [place(beatBridge, BRIDGE - 1), tomFill], Crash: [crashHit], Bass: bassBridge, Arp: arpBridge,
      Lead: leadBridge, Echo: echoBridge, "Arp filter": arpBridgeDark, "Lead vibrato": vibratoBridge}},
    {name: "Lift", bars: LIFT, play: {Drums: liftRoll, Bass: bassLift, Arp: arpLift, Lead: leadLift, "Arp filter": arpLiftOpen, "Lead vibrato": vibratoLift}},
    {name: "Chorus in D", bars: KEY_CHORUS, play: {Drums: chorusDrums, Crash: chorusCrash, Bass: bassChorusKey, Arp: arpChorusKey, Lead: leadChorusKey,
      Echo: [harmonyKey3, harmonyKey6]}},
    {name: "Ending jingle", bars: ENDING, play: {Drums: [place(beatChorus, ENDING - 2), fanfareHits, finalHit], Crash: [crashHit, rest(ENDING - 2), crashHit],
      Bass: bassEnd, Arp: arpEnd, Lead: leadEnd, Echo: echoEnd}},
  ];
  return buildProject({name: "Pixel Floe", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}

/**
 * Pure function. Note specs from melody text written one string per bar (sixteenth steps). Throws when a bar does not
 * add up to exactly one bar, so a miscounted bar cannot shift the rest of the tune.
 *
 * Args:
 *     bars (string[]): melody() text per bar
 *     options: melody() options (vel, gate); the offset is set per bar
 *
 * Examples:
 *     >>> phrase(["C6:8 E6:8", "G6:16"]).map(n => [n.tick, n.pitch])  // [[0, 72], [192, 76], [384, 79]]
 *     >>> phrase(["C6:8"])  // throws: bar 1 "C6:8" has 8 steps, not 16
 */
function phrase(bars, options = {}) {
  return bars.flatMap((text, index) => {
    const steps = text.trim().split(/\s+/).reduce((sum, token) => sum + Number(token.split(":")[1].replace(/[<>]$/, "")), 0);
    if (steps !== STEPS_PER_BAR) throw new Error(`phrase: bar ${index + 1} "${text}" has ${steps} steps, not ${STEPS_PER_BAR}`);
    return melody(text, {...options, offset: index * BAR});
  });
}

/** Semitones of the major scale's degrees above its tonic. */
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];

/**
 * Pure function. Note specs moved by `steps` degrees of the major scale on `tonic`: a parallel harmony line (-2 is a
 * diatonic third below, -5 a sixth below). Throws on a pitch outside the scale.
 *
 * Args:
 *     notes ({tick, pitch, dur, vel}[]), steps (number), tonic (number: MIDI pitch of any octave's tonic)
 *
 * Examples:
 *     >>> diatonic(melody("E6:4 C7:4 B6:4"), -2, 60).map(n => n.pitch)  // [72, 81, 79]  (C6 A6 G6 under E6 C7 B6)
 *     >>> diatonic(melody("D7:4"), -5, 62).map(n => n.pitch)           // [78]  (F#6 under D7, in D major)
 */
function diatonic(notes, steps, tonic) {
  return notes.map(note => {
    const offset = note.pitch - tonic;
    const octave = Math.floor(offset / 12);
    const degree = MAJOR_SCALE.indexOf(offset - 12 * octave);
    if (degree < 0) throw new Error(`diatonic: pitch ${note.pitch} is not in the major scale on ${tonic}`);
    const moved = degree + steps;
    return {...note, pitch: tonic + 12 * (octave + Math.floor(moved / 7)) + MAJOR_SCALE[((moved % 7) + 7) % 7]};
  });
}

/**
 * Pure function. Chord pitches of a progression given as [root, quality] per bar.
 *
 * Examples:
 *     >>> chordsOf([["C5", "maj"], ["A4", "min"]])  // [[60, 64, 67], [57, 60, 64]]
 */
function chordsOf(prog) {
  return prog.map(([root, quality]) => chord(root, quality));
}

/**
 * Pure function. Bass roots of a progression: each chord root moved by octaves into the octave from BASS_LOW (E3) up.
 *
 * Examples:
 *     >>> bassRoots([["C5", "maj"], ["E4", "min"], ["D5", "min"]])  // [48, 40, 50]  (C4, E3, D4)
 */
function bassRoots(prog) {
  return prog.map(([root]) => BASS_LOW + (((pitch(root) - BASS_LOW) % 12) + 12) % 12);
}
