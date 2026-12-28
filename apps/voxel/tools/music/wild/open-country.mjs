/**
 * "Open Country": a walk through wild country between the towns. C major pentatonic at 92 BPM in a relaxed travelling shuffle. A strummed
 * guitar-like pluck on open fifths, a wooden flute with a folk tune, an upright-style bass, brush shaker, a soft rim and kick, and a conga ghost.
 * The B tune is a new place seen over the hill: higher, with a lydian F# and a fiddle-like high string line. A quiet campfire passage keeps only
 * pluck and a warm pad; the first tune returns with a low whistle singing the harmony; the outro is the intro. The first and last four bars are
 * the same flute and pluck, so the loop closes.
 *
 * Harmony (one chord per bar, open fifths in the guitar): A C - G - Am - F - C - G - F - C; B C - D - Em - G - C - D - G - C;
 * campfire C - Am - F - G (twice); intro and outro C - G - Am - F.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, rootIn, pitch, melody, joinBars, slotNotes, arpeggio, hits,
  humanize, strum, pattern, param, automation, place, rest, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "open-country", title: "Open Country", theme: "wild", pool: "day", bpm: 92, swing: 0.3};

const EDGE = 4, TUNE = 8, HILL = 8, CAMP = 8;
/** Ticks between the strings of a strummed chord. */
const STRUM_TICKS = 3;
/** An open fifth stacks the root, the fifth above it and the octave above it. */
const FIFTH = 7, OCTAVE = 12;
const COLOR = {guitar: PALETTE[5], flute: PALETTE[8], whistle: PALETTE[7], fiddle: PALETTE[6], bass: PALETTE[4], drums: PALETTE[0], pad: PALETTE[3], auto: PALETTE[9]};
const LEVEL = {guitar: 0.7, flute: 0.95, whistle: 0.55, fiddle: 0.5, bass: 0.6, drums: 0.6, pad: 0.35, reverb: 0.5, echo: 0.2, master: 1};
const GUITAR_SOFT = 2500, GUITAR_MID = 5000, GUITAR_OPEN = 9000, GUITAR_CAMP = 3500, GUITAR_HARMONY = 6000;

const PROG_A = [["C", "maj"], ["G", "maj"], ["A", "min"], ["F", "maj"], ["C", "maj"], ["G", "maj"], ["F", "maj"], ["C", "maj"]];
const PROG_B = [["C", "maj"], ["D", "maj"], ["E", "min"], ["G", "maj"], ["C", "maj"], ["D", "maj"], ["G", "maj"], ["C", "maj"]];
const PROG_CAMP = [["C", "maj"], ["A", "min"], ["F", "maj"], ["G", "maj"], ["C", "maj"], ["A", "min"], ["F", "maj"], ["G", "maj"]];
const PROG_EDGE = [["C", "maj"], ["G", "maj"], ["A", "min"], ["F", "maj"]];

const TUNE_A = joinBars(["G5:4 E5:2 G5:2 A5:4 G5:4", "D5:4 E5:2 D5:2 G5:8", "C6:4 A5:4 E5:8", "A5:6 G5:2 A5:4 C6:4",
  "G5:4 E5:2 G5:2 A5:4 C6:4", "D6:6 C6:2 A5:4 G5:4", "A5:4 C6:4 A5:4 G5:4", "G5:4 E5:4 C5:8"]);
const TUNE_B = joinBars(["E5:4 G5:4 C6:8", "F#5:4 A5:4 D6:8", "E6:6 D6:2 B5:4 G5:4", "G5:4 B5:4 D6:8",
  "E6:4 G6:4 F#6:2 E6:2 D6:4", "A5:4 D6:4 F#6:4 A6:4", "G6:6 E6:2 D6:4 B5:4", "C6:8 G5:4 E5:4"]);
const HARMONY_A = joinBars(["C5:8 E5:8", "B4:8 D5:8", "A4:8 C5:8", "C5:8 F5:8", "E5:8 C5:8", "B4:8 G4:8", "C5:8 F5:8", "C5:8 G4:8"]);
const HARMONY_B = joinBars(["C5:8 E5:8", "A4:8 D5:8", "G4:8 B4:8", "D5:8 G4:8", "C5:8 G4:8", "F#5:8 D5:8", "B4:8 D5:8", "E5:8 C5:8"]);
const FIDDLE_B = joinBars(["G6:8 E6:8", "F#6:8 A6:8", "G6:8 B6:8", "D6:8 G6:8", "E6:8 C6:8", "A6:8 F#6:8", "D6:8 B5:8", "E6:8 C6:8"]);
const FLUTE_EDGE = joinBars(["E5:6 G5:2 A5:8", "D5:12 -:4", "C6:6 A5:2 G5:8", "A5:8 G5:4 E5:4"]);

export function build() {
  const space = spaces({decay: 3, time: "1/4d", feedback: 0.3, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const guitarFilter = createEffect("filter", {filterType: "lowpass", cutoff: GUITAR_SOFT, resonance: 0.8, lfoSync: "2/1", lfoDepth: 0});
  const guitarBus = voiceBus("Guitar", COLOR.guitar, space, {volume: LEVEL.guitar, pan: -0.15, lowCut: 120, effects: [guitarFilter, createEffect("chorus", {rate: 0.3, depth: 4, mix: 0.2})], reverb: 0.25});
  const fluteBus = voiceBus("Flute", COLOR.flute, space, {volume: LEVEL.flute, pan: 0.1, lowCut: 250, reverb: 0.35, echo: 0.15,
    effects: [createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.02, release: 0.2})]});
  const whistleBus = voiceBus("Low whistle", COLOR.whistle, space, {volume: LEVEL.whistle, pan: -0.25, lowCut: 200, reverb: 0.4});
  const fiddleBus = voiceBus("Fiddle", COLOR.fiddle, space, {volume: LEVEL.fiddle, pan: 0.3, lowCut: 400, reverb: 0.35, echo: 0.1});
  const bassBus = voiceBus("Upright bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 35, highCut: 900,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.02, release: 0.2})]});
  const padBus = voiceBus("Campfire pad", COLOR.pad, space, {volume: LEVEL.pad, pan: 0.1, lowCut: 200, effects: [createEffect("chorus", {rate: 0.2, depth: 6, mix: 0.4})], reverb: 0.4});
  const drumBus = voiceBus("Percussion", COLOR.drums, space, {volume: LEVEL.drums, lowCut: 60, highCut: 9000, reverb: 0.2,
    effects: [createEffect("compressor", {threshold: -22, ratio: 2.5, attack: 0.02, release: 0.2})]});
  const mixer = [master(LEVEL.master), guitarBus, fluteBus, whistleBus, fiddleBus, bassBus, padBus, drumBus, space.reverb, space.echo];

  const guitar = voice("Guitar", "pluck", guitarBus, {cutoff: 3500, filterEnv: 2.5, fD: 0.25, aD: 0.55, aR: 0.3, gain: 0.45});
  const flute = voice("Wooden flute", "flute", fluteBus, {cutoff: 3200, noise: 0.05, aA: 0.06, lfoPitch: 8, gain: 0.45});
  const whistle = voice("Low whistle", "flute", whistleBus, {wave1: "sine", oscMix: 0.15, noise: 0.03, cutoff: 2000, aA: 0.12, lfoPitch: 6, gain: 0.4});
  const fiddle = voice("Fiddle", "strings", fiddleBus, {unison: 3, spread: 10, cutoff: 3600, aA: 0.1, aR: 0.35, lfoRate: 5.5, lfoPitch: 14, mono: true, glide: 0.04, gain: 0.3});
  const bass = voice("Upright bass", "sub", bassBus, {aD: 0.3, aS: 0.3, aR: 0.15, oscMix: 0.35, cutoff: 700, gain: 0.6});
  const pad = voice("Campfire pad", "padSaw", padBus, {cutoff: 900, aA: 2, gain: 0.2});
  const kick = drum("Soft kick", "kick-lofi", drumBus, {gain: 0.6});
  const rim = drum("Rim", "rim", drumBus, {gain: 0.5});
  const shaker = drum("Brush shaker", "shaker", drumBus, {gain: 0.5});
  const conga = drum("Conga", "conga", drumBus, {gain: 0.45});
  const channels = [guitar, flute, whistle, fiddle, bass, pad, kick, rim, shaker, conga];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  /** Pure function. Open fifths (root, fifth, octave) of a progression, the roots moved into the octave from C4. */
  const fifths = prog => prog.map(([name]) => [rootIn(name, pitch("C4")), rootIn(name, pitch("C4")) + FIFTH, rootIn(name, pitch("C4")) + OCTAVE]);
  const parts = (label, prog) => ({
    strum: pattern(`Strum ${label}`, prog.length, COLOR.guitar, [[guitar, loose(strum(slotNotes(fifths(prog), BAR, hits("x.....o.x.o...o.", {dur: 5 * STEP})), STRUM_TICKS))]]),
    pick: pattern(`Pick ${label}`, prog.length, COLOR.guitar, [[guitar, loose(arpeggio(fifths(prog), BAR, {stepTicks: 2 * STEP, order: [0, 1, 2, 1, 0, 1, 2, 1], gate: 1.6, vel: 0.6}))]]),
    bass: pattern(`Bass ${label}`, prog.length, COLOR.bass, [[bass, loose(slotNotes(roots(prog, pitch("C3")), BAR,
      [{tick: 0, dur: 5 * STEP, vel: 0.8}, {tick: 8 * STEP, dur: 4 * STEP, vel: 0.6, semis: FIFTH}, {tick: 14 * STEP, dur: 2 * STEP, vel: 0.4, semis: OCTAVE}]))]]),
    pad: pattern(`Pad ${label}`, prog.length, COLOR.pad, [[pad, loose(slotNotes(voicings(prog, pitch("E5")), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel: 0.6}]))]]),
  });
  const A = parts("A", PROG_A), B = parts("B", PROG_B), C = parts("campfire", PROG_CAMP), E = parts("edge", PROG_EDGE);

  const line = (name, text, channel, color, vel) => pattern(name, 8, color, [[channel, loose(melody(text, {gate: 0.95, vel}))]]);
  const tuneA = line("Tune A", TUNE_A, flute, COLOR.flute, 0.75), tuneB = line("Tune B", TUNE_B, flute, COLOR.flute, 0.8);
  const harmonyA = line("Harmony A", HARMONY_A, whistle, COLOR.whistle, 0.6), harmonyB = line("Harmony B", HARMONY_B, whistle, COLOR.whistle, 0.6), fiddleB = line("Fiddle B", FIDDLE_B, fiddle, COLOR.fiddle, 0.65);
  const fluteEdge = pattern("Flute (edge)", EDGE, COLOR.flute, [[flute, loose(melody(FLUTE_EDGE, {gate: 0.95, vel: 0.6}))]]);

  const kit = (name, partsList) => pattern(name, 1, COLOR.drums, partsList.map(([channel, steps]) => [channel, humanize(hits(steps), {seed: ++seed, vel: 0.07, timing: 2})]));
  const brush = kit("Brush", [[shaker, "o.g.o.g.o.g.o.g."]]);
  const walk = kit("Walk", [[shaker, "o.g.o.g.o.g.o.g."], [kick, "x.....g.x......."], [rim, "....x.....g.x..."], [conga, "g..g..g.g..g...."]]);

  const guitarCutoff = param(guitarBus, "cutoff", guitarFilter);
  const sweep = (name, from, to, bars) => automation(name, COLOR.auto, guitarCutoff, [[0, from], [bars * BAR, to]]);
  const auto = {
    brighten: sweep("Guitar brightens", GUITAR_SOFT, GUITAR_MID, TUNE), hill: sweep("Guitar opens", GUITAR_MID, GUITAR_OPEN, HILL), camp: sweep("Guitar softens", GUITAR_OPEN, GUITAR_CAMP, CAMP),
    harmony: sweep("Guitar warms", GUITAR_CAMP, GUITAR_HARMONY, TUNE), again: sweep("Guitar opens again", GUITAR_HARMONY, GUITAR_OPEN, HILL), close: sweep("Guitar closes", GUITAR_OPEN, GUITAR_SOFT, EDGE),
  };
  const padVolume = param(padBus, "volume");
  const padSwell = automation("Pad swells", COLOR.auto, padVolume, [[0, LEVEL.pad * 0.4], [CAMP * BAR, LEVEL.pad]]);

  const edge = {Guitar: E.pick, Flute: fluteEdge};
  const sections = [
    {name: "Morning", bars: EDGE, play: edge},
    {name: "Tune", bars: TUNE, play: {Guitar: A.strum, "Guitar filter": auto.brighten, Flute: tuneA, Bass: A.bass, Percussion: brush}},
    {name: "Tune again", bars: TUNE, play: {Guitar: A.strum, Flute: tuneA, Bass: A.bass, Percussion: walk}},
    {name: "Over the hill", bars: HILL, play: {Guitar: B.strum, "Guitar filter": auto.hill, Flute: tuneB, Fiddle: fiddleB, Bass: B.bass, Percussion: walk}},
    {name: "Campfire", bars: CAMP, play: {Guitar: C.pick, "Guitar filter": auto.camp, Pad: C.pad, "Pad volume": padSwell, Percussion: [rest(4), place(brush, 4)]}},
    {name: "Tune with harmony", bars: TUNE, play: {Guitar: A.strum, "Guitar filter": auto.harmony, Flute: tuneA, Whistle: harmonyA, Bass: A.bass, Percussion: walk}},
    {name: "Over the hill again", bars: HILL, play: {Guitar: B.strum, "Guitar filter": auto.again, Flute: tuneB, Fiddle: fiddleB, Whistle: harmonyB, Bass: B.bass, Percussion: walk}},
    {name: "Evening", bars: EDGE, play: {...edge, "Guitar filter": auto.close}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
