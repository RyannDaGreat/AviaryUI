/**
 * "Ice Song": a short original song for Penguin Voice, in C major at 96 BPM. A soft electric piano, a round bass and a
 * light beat carry a sung verse and chorus about a penguin on the ice, and a second voice hums "ooh" under the chorus.
 * Every syllable has its phonemes written out, so the song sings the same before the pronunciation dictionary loads.
 *
 * Harmony: intro C – G, verse C – Am – F – G, chorus F – C – G – C, outro F – C.
 *
 * This file is also the model of a vocal demo: `sung()` shows how to give notes a lyric and phonemes.
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, humanize, pattern, insert, masterTrack, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 96;

/** Section lengths in bars. */
const INTRO = 2, VERSE = 4, CHORUS = 4, OUTRO = 2;
/** How far (ticks) humanized notes may drift off the grid. */
const DRIFT = 3;
/** Notes of at least this many steps get a stronger vibrato, the way a singer lets a long note bloom. */
const LONG_NOTE_STEPS = 10;
/** Vibrato depth multiplier on long notes (1 = the instrument's depth). */
const LONG_VIBRATO = 1.25;
/** Singing level of the verse and chorus (note velocity), and how much brighter the chorus is (note dynamics, -1..1). */
const VERSE_VEL = 0.68, CHORUS_VEL = 0.85, CHORUS_DYNAMICS = 0.35;
/** The hummed "ooh" notes sound this fraction of their bar. */
const OOH_GATE = 0.95;

const COLOR = {drums: PALETTE[1], bass: PALETTE[6], keys: PALETTE[4], voice: PALETTE[8], choir: PALETTE[5], bus: PALETTE[9]};
const LEVEL = {drums: 0.6, bass: 0.7, keys: 0.55, voice: 0.85, choir: 0.5, reverb: 0.45, master: 0.8};

const CHORDS = {C: chord("C4", "maj"), G: chord("G3", "maj"), Am: chord("A3", "min"), F: chord("F3", "maj")};
const ROOTS = {C: pitch("C3"), G: pitch("G2"), Am: pitch("A2"), F: pitch("F2")};
const PROGRESSION = {intro: ["C", "G"], verse: ["C", "Am", "F", "G"], chorus: ["F", "C", "G", "C"], outro: ["F", "C"]};
/** Register (MIDI) the piano chords are voiced around. */
const KEYS_CENTER = pitch("D5");

/**
 * A sung line as [text of the notes, [lyric, phonemes] for each sung note]. The melody text uses melody() steps (a sixteenth
 * each); "-" is a rest. Phonemes are ARPAbet symbols separated by spaces.
 */
const VERSE_LINES = [
  {notes: "G4:4 G4:2 A4:2 G4:4 E4:4 G4:2 E4:10 -:4", words: [["Snow", "S N OW"], ["is", "IH Z"], ["fall", "F AO L"], ["ing", "IH NG"], ["on", "AA N"], ["the", "DH AH"], ["ice", "AY S"]]},
  {notes: "A4:4 A4:2 C5:2 A4:4 F4:4 G4:2 D5:10 -:4", words: [["Pen", "P EH N"], ["guins", "G W IH N Z"], ["danc", "D AE N S"], ["ing", "IH NG"], ["in", "IH N"], ["the", "DH AH"], ["night", "N AY T"]]},
];
const CHORUS_LINES = [
  {notes: "C5:4 C5:2 A4:2 C5:4 D5:4 E5:2 C5:12 -:2", words: [["Sing", "S IH NG"], ["a", "AH"], ["long", "L AO NG"], ["with", "W IH TH"], ["me", "M IY"], ["to", "T UW"], ["night", "N AY T"]]},
  {notes: "B4:4 B4:2 D5:2 B4:4 G4:4 A4:2 C5:12 -:2", words: [["Dive", "D AY V"], ["with", "W IH TH"], ["me", "M IY"], ["be", "B IH"], ["neath", "N IY TH"], ["the", "DH AH"], ["sea", "S IY"]]},
];
/** The hummed part: one "ooh" per chorus bar, a third or fifth under the tune. */
const OOH_PITCHES = ["A4", "G4", "G4", "E4"].map(pitch);

/**
 * Pure function (apart from ids). A pattern of sung notes: the notes of the melody texts, each given its lyric and
 * phonemes. Long notes get extra vibrato. Throws when the words and the notes do not match in number.
 *
 * Args:
 *     name (string), color (string), voice (channel): the Penguin Voice channel
 *     lines ({notes: string, words: [string, string][]}[]): consecutive bars of melody text and their syllables
 *     options.vel, options.dyn: note velocity and dynamics
 *
 * Examples:
 *     >>> sung("Verse", COLOR.voice, voice, VERSE_LINES, {vel: 0.7}).notes[voice.id].map(n => n.lyric).slice(0, 3)  // ["Snow", "is", "fall"]
 */
function sung(name, color, voice, lines, {vel, dyn = 0}) {
  const notes = lines.flatMap((line, index) => melody(line.notes, {vel, gate: 0.96, offset: index * 2 * BAR}));
  const words = lines.flatMap(line => line.words);
  if (notes.length !== words.length) throw new Error(`${name}: ${notes.length} notes but ${words.length} syllables`);
  const made = pattern(name, lines.length * 2, color, [[voice, notes]]);
  made.notes[voice.id].forEach((note, index) => {
    note.lyric = words[index][0];
    note.ph = words[index][1].split(" ");
    if (note.dur >= LONG_NOTE_STEPS * STEP) note.vib = LONG_VIBRATO;
    if (dyn) note.dyn = dyn;
  });
  return made;
}

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().name  // "Ice Song"
 */
export function build() {
  const reverb = insert("Reverb", COLOR.bus, [createEffect("eq", {lowCut: 300, highCut: 8000}), createEffect("reverb", {decay: 2.4, predelay: 0.03, damping: 5000, mix: 1})], {volume: LEVEL.reverb});
  const drumBus = insert("Drums", COLOR.drums, [createEffect("eq", {lowCut: 35, highCut: 9000}), createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.01, release: 0.12, knee: 6})], {volume: LEVEL.drums, sends: [[reverb, 0.05]]});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 30, highCut: 2500})], {volume: LEVEL.bass});
  const keysBus = insert("Keys", COLOR.keys, [createEffect("eq", {lowCut: 120, highCut: 7000}), createEffect("chorus", {rate: 0.4, depth: 6, mix: 0.3})], {volume: LEVEL.keys, sends: [[reverb, 0.25]]});
  const voiceBus = insert("Voice", COLOR.voice, [createEffect("eq", {lowCut: 150, highCut: 10000}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.01, release: 0.15, knee: 6})], {volume: LEVEL.voice, sends: [[reverb, 0.3]]});
  const choirBus = insert("Choir", COLOR.choir, [createEffect("eq", {lowCut: 150, highCut: 7000})], {volume: LEVEL.choir, sends: [[reverb, 0.45]]});
  const master = masterTrack([createEffect("eq", {lowCut: 25, highCut: 14000}), createEffect("compressor", {threshold: -12, ratio: 2, attack: 0.02, release: 0.3, knee: 6})], LEVEL.master);
  const mixer = [master, drumBus, bassBus, keysBus, voiceBus, choirBus, reverb];

  const drum = (name, sample) => createChannel(name, "sampler", {sample}, {color: drumBus.color, mixer: drumBus.id});
  const kick = drum("Kick", "kick-lofi"), rim = drum("Rim", "rim"), hat = drum("Hat", "hat-closed");
  const bass = createChannel("Bass", "synth", {wave1: "triangle", wave2: "sine", oscMix: 0.5, sub: 0.3, cutoff: 700, resonance: 0.5, filterEnv: 0.7,
    fD: 0.3, fS: 0.3, aA: 0.01, aD: 0.4, aS: 0.7, aR: 0.12, mono: true, glide: 0.03, gain: 0.6}, {color: COLOR.bass, mixer: bassBus.id});
  const keys = createChannel("E-piano", "fm", {algorithm: "parallel", ratio1: 1, ratio2: 1, ratio3: 14, index2: 1.5, index3: 0.4,
    mA: 0.001, mD: 0.5, mS: 0.1, mR: 0.4, aA: 0.002, aD: 2.5, aS: 0.25, aR: 0.6, cutoff: 3500, gain: 0.5}, {color: COLOR.keys, mixer: keysBus.id});
  const voice = createChannel("Floe", "voice", {formantShift: 0.5, brightness: 0.45, breath: 0.15, ring: 0.35, vibDepth: 38, vibRate: 5.4, vibDelay: 0.3, gain: 0.8}, {color: COLOR.voice, mixer: voiceBus.id});
  const choir = createChannel("Choir ooh", "voice", {formantShift: -1, brightness: 0.4, breath: 0.1, ring: 0.45, vibDepth: 22, vibRate: 5.3, vibDelay: 0.5, port: 0.12, consSpeed: 0.7, scoop: 0.1, gain: 0.8}, {color: COLOR.choir, mixer: choirBus.id});
  const channels = [kick, rim, hat, bass, keys, voice, choir];

  const loose = (notes, seed) => humanize(notes, {seed, vel: 0.08, timing: DRIFT});
  const beat = pattern("Beat", 2, COLOR.drums, [[kick, loose(hits("x.......x.x..... x.......x......."), 1)], [rim, loose(hits("........x....... ........x......."), 2)], [hat, loose(hits("o.o.o.o.o.o.o.o. o.o.o.o.o.o.o.o."), 3)]]);
  const hatsOnly = pattern("Hats", 2, COLOR.drums, [[hat, loose(hits("o.o.o.o.o.o.o.o. o.o.o.o.o.o.o.o."), 4)]]);

  const comp = [{tick: 0, dur: 6 * STEP, vel: 0.6}, {tick: 6 * STEP, dur: 4 * STEP, vel: 0.45}, {tick: 10 * STEP, dur: 6 * STEP, vel: 0.5}];
  const bassRhythm = [{tick: 0, dur: 7 * STEP, vel: 0.78}, {tick: 8 * STEP, dur: 6 * STEP, vel: 0.6}];
  const progression = names => ({
    keys: slotNotes(voiceLead(names.map(each => CHORDS[each]), KEYS_CENTER), BAR, comp),
    bass: slotNotes(names.map(each => ROOTS[each]), BAR, bassRhythm),
  });
  const accompaniment = (name, names, seed) => {
    const parts = progression(names);
    return pattern(name, names.length, COLOR.keys, [[keys, humanize(parts.keys, {seed, vel: 0.06, timing: DRIFT})], [bass, humanize(parts.bass, {seed: seed + 1, vel: 0.05, timing: DRIFT})]]);
  };
  const intro = accompaniment("Intro", PROGRESSION.intro, 10);
  const verse = accompaniment("Verse", PROGRESSION.verse, 12);
  const chorus = accompaniment("Chorus", PROGRESSION.chorus, 14);
  const outro = accompaniment("Outro", PROGRESSION.outro, 16);

  const verseSung = sung("Verse sung", COLOR.voice, voice, VERSE_LINES, {vel: VERSE_VEL});
  const chorusSung = sung("Chorus sung", COLOR.voice, voice, CHORUS_LINES, {vel: CHORUS_VEL, dyn: CHORUS_DYNAMICS});
  const ooh = pattern("Ooh", CHORUS, COLOR.choir, [[choir, OOH_PITCHES.map((note, bar) => ({tick: bar * BAR, pitch: note, dur: Math.round(BAR * OOH_GATE), vel: 0.6}))]]);
  ooh.notes[choir.id].forEach(note => { note.lyric = "ooh"; note.ph = ["UW"]; });

  const rows = [["Drums", COLOR.drums], ["Keys", COLOR.keys], ["Voice", COLOR.voice], ["Choir", COLOR.choir]].map(([name, color]) => ({name, color}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {Keys: intro}},
    {name: "Verse", bars: VERSE, play: {Drums: [place(beat, VERSE)], Keys: verse, Voice: verseSung}},
    {name: "Chorus", bars: CHORUS, play: {Drums: [place(beat, CHORUS)], Keys: chorus, Voice: chorusSung, Choir: ooh}},
    {name: "Outro", bars: OUTRO, play: {Drums: hatsOnly, Keys: outro}},
  ];
  return buildProject({name: "Ice Song", bpm: BPM, channels, mixer, arrangement: arrange(sections, rows)});
}
