/**
 * "High Pass": mountain music. F major at 68 BPM. Wide and slow: a string pad that opens up as the song climbs, a harp rolling up through the
 * chords (two bars each), a cold wind bed, and a flute that sings a long, rising tune. Low toms stand in for timpani on the climbs, brass
 * chords join at the summit and a high bell glitters over it; the last section lets everything fall back to wind and harp. The first and
 * last four bars are the same wind and harp, so the loop closes.
 *
 * Harmony (two bars per chord): A Fmaj9 - Dm7 - Bbmaj9 - Cadd9; B Gm7 - Bbmaj7 - Fmaj9 - Csus4.
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, transpose, scaleVel, pattern, param, automation, place, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "high-pass", title: "High Pass", theme: "mountain", pool: "day", bpm: 68, swing: 0};

const EDGE = 4, BASE = 8, CLIMB = 8, PASS = 8, VISTA = 8, VALLEY = 8;
const CHORD_BARS = 2;
const COLOR = {strings: PALETTE[3], harp: PALETTE[2], flute: PALETTE[8], wind: PALETTE[1], brass: PALETTE[7], bell: PALETTE[4], bass: PALETTE[6], toms: PALETTE[0], auto: PALETTE[9]};
const LEVEL = {strings: 0.5, harp: 0.6, flute: 0.85, wind: 0.4, brass: 0.5, bell: 0.55, bass: 0.5, toms: 0.7, reverb: 0.8, echo: 0.3, master: 1};
const STRINGS_DIM = 1400, STRINGS_OPEN = 10000;
const PROG_A = [["F", "maj9"], ["D", "min7"], ["Bb", "maj9"], ["C", "add9"]];
const PROG_B = [["G", "min7"], ["Bb", "maj7"], ["F", "maj9"], ["C", "sus4"]];
const FLUTE_A = joinBars(["-:4 C6:6 F6:6", "A6:8 G6:4 E6:4", "-:2 D6:6 F6:4 A6:4", "G6:6 F6:2 D6:8", "-:4 D6:4 F6:4 Bb6:4", "A6:8 F6:4 D6:4", "G5:4 C6:4 E6:4 G6:4", "F6:6 E6:2 C6:8"]);
const FLUTE_B = joinBars(["-:4 D6:4 G6:4 A6:4", "Bb6:8 G6:4 D6:4", "F6:4 Bb6:4 D7:8", "C7:6 Bb6:2 F6:8", "-:4 A5:4 C6:4 F6:4", "G6:6 A6:2 C7:8", "-:4 F6:4 G6:4 C7:4", "Bb6:6 A6:2 G6:8"]);
const BELL_TONES = ["C7", "A6", "F7", "G6", "E7"].map(pitch);

export function build() {
  const space = spaces({decay: 7.5, time: "1/4d", feedback: 0.35, tone: 3500, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const stringsFilter = createEffect("filter", {filterType: "lowpass", cutoff: STRINGS_DIM, resonance: 1});
  const stringsBus = voiceBus("Strings", COLOR.strings, space, {volume: LEVEL.strings, pan: 0.1, lowCut: 130, effects: [stringsFilter, createEffect("chorus", {rate: 0.25, depth: 6, mix: 0.3}),
    createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.03, release: 0.3})], reverb: 0.5});
  const harpBus = voiceBus("Harp", COLOR.harp, space, {volume: LEVEL.harp, pan: -0.2, lowCut: 250, reverb: 0.5, echo: 0.2});
  const fluteBus = voiceBus("Flute", COLOR.flute, space, {volume: LEVEL.flute, pan: 0.1, lowCut: 250, effects: [createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.02, release: 0.2})], reverb: 0.5, echo: 0.25});
  const windFilter = createEffect("filter", {filterType: "bandpass", cutoff: 1400, resonance: 1.5, lfoSync: "2/1", lfoDepth: 1});
  const windBus = voiceBus("Wind", COLOR.wind, space, {volume: LEVEL.wind, lowCut: 250, highCut: 7000, effects: [windFilter], reverb: 0.4});
  const brassBus = voiceBus("Brass chords", COLOR.brass, space, {volume: LEVEL.brass, pan: -0.15, lowCut: 120, highCut: 6000, effects: [createEffect("distortion", {mode: "soft", drive: 0.2, mix: 0.25})], reverb: 0.4});
  const bellBus = voiceBus("Bell", COLOR.bell, space, {volume: LEVEL.bell, pan: 0.25, lowCut: 500, highCut: 10000, reverb: 0.6, echo: 0.5});
  const bassBus = voiceBus("Bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 28, highCut: 400, effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.03, release: 0.25})]});
  const tomBus = voiceBus("Timpani", COLOR.toms, space, {volume: LEVEL.toms, lowCut: 30, highCut: 3000, effects: [createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.015, release: 0.2})], reverb: 0.45});
  const mixer = [master(LEVEL.master), stringsBus, harpBus, fluteBus, windBus, brassBus, bellBus, bassBus, tomBus, space.reverb, space.echo];

  const strings = voice("Strings", "strings", stringsBus, {aA: 1.2, aR: 1.5});
  const harp = voice("Harp", "harp", harpBus);
  const flute = voice("Flute", "flute", fluteBus, {aA: 0.14, aR: 0.5, lfoPitch: 14});
  const wind = voice("Wind", "wind", windBus);
  const brass = voice("Brass chords", "brass", brassBus, {cutoff: 900});
  const bell = voice("Bell", "bell", bellBus, {aD: 3});
  const bass = voice("Bass", "sub", bassBus, {aD: 0.5, aS: 0.8, aR: 0.4});
  const timpani = drum("Timpani", "tom-low", tomBus, {tune: -7});
  const timpaniHigh = drum("Timpani high", "tom-mid", tomBus, {tune: -9});
  const channels = [strings, harp, flute, wind, brass, bell, bass, timpani, timpaniHigh];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const slot = CHORD_BARS * BAR;
  const chords = (name, prog) => {
    const bars = prog.length * CHORD_BARS;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const twice = list => list.flatMap(set => [set, set]);
    return {
      strings: part("Strings", COLOR.strings, strings, loose(slotNotes(voicings(prog, pitch("F5")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.7}]))),
      harp: part("Harp", COLOR.harp, harp, loose(arpeggio(twice(voicings(prog, pitch("D5"))), BAR, {stepTicks: 2 * STEP, order: "updown", octaves: 2, vel: 0.5, gate: 2.4}))),
      harpSlow: part("Harp (slow)", COLOR.harp, harp, loose(arpeggio(twice(voicings(prog, pitch("D5"))), BAR, {stepTicks: 4 * STEP, order: [0, 2, 4, 3], octaves: 2, vel: 0.45, gate: 3}))),
      brass: part("Brass chords", COLOR.brass, brass, loose(slotNotes(voicings(prog, pitch("G4")), slot, [{tick: 0, dur: slot + PAD_OVERLAP, vel: 0.65}]))),
      bass: part("Bass", COLOR.bass, bass, slotNotes(roots(prog, pitch("F2")), slot, [{tick: 0, dur: slot - STEP, vel: 0.7}])),
    };
  };
  const A = chords("A", PROG_A), B = chords("B", PROG_B), edge = chords("edge", PROG_A.slice(0, 2));
  const tune = (name, text, vel, seedBase) => pattern(name, 8, COLOR.flute, [[flute, humanize(melody(text, {gate: 0.97, vel}), {seed: seedBase, vel: 0.06, timing: DRIFT})]]);
  const fluteA = tune("Flute A", FLUTE_A, 0.7, 100), fluteB = tune("Flute B", FLUTE_B, 0.78, 101), fluteSoft = tune("Flute (soft)", FLUTE_A, 0.5, 102);
  const long = (name, bars, names, vel) => pattern(name, bars, COLOR.wind, [[wind, names.map(each => ({tick: 0, dur: bars * BAR, vel, pitch: pitch(each)}))]]);
  const windEdge = long("Wind (edge)", EDGE, ["F4", "C5"], 0.6), windAll = long("Wind", 8, ["F4", "C5"], 0.6);
  const bells = pattern("Bell", 8, COLOR.bell, [[bell, BELL_TONES.map((tone, index) => ({tick: (index * 3 + 1) * BAR / 2 + (index % 2) * 5 * STEP, pitch: tone, dur: 2 * STEP, vel: 0.45 + 0.04 * index}))]]);
  const timpaniSoft = pattern("Timpani (soft)", 2, COLOR.toms, [[timpani, scaleVel(hits("X............... ................"), 0.5)]]);
  const timpaniDrive = pattern("Timpani (drive)", 2, COLOR.toms, [[timpani, scaleVel(hits("X.......x.......X.......x.x....."), 0.7)], [timpaniHigh, scaleVel(hits("....x.......x........x.......x..."), 0.5)]]);

  const stringsCutoff = param(stringsBus, "cutoff", stringsFilter);
  const auto = {
    open: automation("Strings open", COLOR.auto, stringsCutoff, [[0, STRINGS_DIM], [CLIMB * BAR, STRINGS_OPEN]]),
    close: automation("Strings close", COLOR.auto, stringsCutoff, [[0, STRINGS_OPEN], [VALLEY * BAR, STRINGS_DIM]]),
  };
  const sections = [
    {name: "Edge in", bars: EDGE, play: {Wind: windEdge, Harp: edge.harpSlow}},
    {name: "Base", bars: BASE, play: {Wind: windAll, Strings: A.strings, Harp: A.harp, Bass: A.bass}},
    {name: "Climb", bars: CLIMB, play: {Wind: windAll, Strings: B.strings, "Strings filter": auto.open, Harp: B.harp, Bass: B.bass, Flute: fluteA, Timpani: [place(timpaniSoft, 8)]}},
    {name: "Pass", bars: PASS, play: {Wind: windAll, Strings: A.strings, Harp: A.harp, Bass: A.bass, Flute: fluteB, Timpani: [place(timpaniDrive, 8)]}},
    {name: "Vista", bars: VISTA, play: {Wind: windAll, Strings: B.strings, Harp: B.harp, Bass: B.bass, "Brass chords": B.brass, Flute: fluteA, Bell: bells, Timpani: [place(timpaniDrive, 8)]}},
    {name: "Valley", bars: VALLEY, play: {Wind: windAll, Strings: A.strings, "Strings filter": auto.close, Harp: A.harpSlow, Flute: fluteSoft}},
    {name: "Edge out", bars: EDGE, play: {Wind: windEdge, Harp: edge.harpSlow}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
