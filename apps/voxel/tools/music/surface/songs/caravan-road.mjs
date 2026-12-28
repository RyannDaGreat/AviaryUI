/**
 * "Caravan Road": desert, day. D phrygian dominant (D Eb F# G A Bb C) at 90 BPM. A drone on D, a plucked lute arpeggio and a shaker open the song;
 * hand drums (low tom, conga, wood block, rim) set a steady walk, a bass plays on beats 1 and 3, a reed flute sings the tune and a shanai
 * answers with a second version of it (the two voices play against each other, as they would on a road). The B part climbs to a higher tune
 * with strings, the breakdown leaves drone, lute and a flute solo, a drum roll brings the A tune back with both reeds, and the last eight bars
 * are the intro again, so the loop wraps without a seam: the pad filter closes to where the intro opens from, and the last chord (D) is the first.
 *
 * Harmony (one chord per bar, over the drone):
 *   intro / outro  D - D - D - D - Eb - Eb - D - D
 *   A              D - D - Eb - D - Gm - Gm - Eb - D   (twice)
 *   B              Gm - Cm - Eb - D - Gm - F#dim - Eb - D   (twice)
 *   breakdown      D - Eb - D - Eb - D - Eb - D - Eb
 * Original tune, original arrangement (Penguin Beats, WebSurge Factory presets).
 */
import {
  SongBuilder, STEP, DRUM_PITCH, pitch, hits, melody, slotNotes, arpeggio, humanize, transpose, shift, crescendo, joinBars,
  voicings, roots, holds, param, automation, window_, rest, place,
} from "../lib.mjs";

export const META = {id: "caravan-road", title: "Caravan Road", theme: "desert", pool: "day"};
export const BPM = 90;
const SWING = 0.05;
const INTRO = 8, A_PART = 16, B_PART = 16, BREAK = 8, RETURN = 8, OUTRO = 8, PASS = 8;
const DRIFT = 3;

const PROG_INTRO = [["D", "maj"], ["D", "maj"], ["D", "maj"], ["D", "maj"], ["Eb", "maj"], ["Eb", "maj"], ["D", "maj"], ["D", "maj"]];
const PROG_8A = [["D", "maj"], ["D", "maj"], ["Eb", "maj"], ["D", "maj"], ["G", "min"], ["G", "min"], ["Eb", "maj"], ["D", "maj"]];
const PROG_8B = [["G", "min"], ["C", "min"], ["Eb", "maj"], ["D", "maj"], ["G", "min"], ["F#", "dim"], ["Eb", "maj"], ["D", "maj"]];
const PROG_BREAK = [["D", "maj"], ["Eb", "maj"], ["D", "maj"], ["Eb", "maj"], ["D", "maj"], ["Eb", "maj"], ["D", "maj"], ["Eb", "maj"]];
const twice = prog => [...prog, ...prog];

/** The tunes, one text per bar in sixteenths. A is the reed flute's first tune; A2 the shanai's higher answer; B the climb; SOLO the breakdown. */
const TUNE_A = joinBars(["-:2 D5:2 F#5:2 G5:2 A5:6 G5:2", "F#5:4 Eb5:2 D5:2 Eb5:2 F#5:2 A5:2 -:2", "Bb5:6 A5:2 G5:4 Eb5:4", "F#5:4 G5:2 F#5:2 D5:8",
  "G5:2 A5:2 Bb5:4 D6:4 C6:4", "Bb5:6 A5:2 G5:4 A5:2 Bb5:2", "C6:4 Bb5:4 A5:4 G5:4", "A5:6 F#5:2 Eb5:2 D5:6"]);
const TUNE_A2 = joinBars(["-:2 D6:2 C6:2 Bb5:2 A5:6 Bb5:2", "A5:4 G5:2 F#5:2 G5:2 A5:2 Bb5:4", "C6:4 Bb5:2 A5:2 G5:4 Eb5:4", "F#5:2 G5:2 A5:4 F#5:8",
  "D6:4 C6:2 Bb5:2 A5:4 G5:4", "Bb5:4 C6:4 D6:8", "Eb6:6 D6:2 C6:4 Bb5:4", "A5:4 F#5:4 Eb5:2 D5:6"]);
const TUNE_B = joinBars(["G5:4 Bb5:4 D6:8", "C6:6 Bb5:2 G5:8", "Eb6:4 D6:4 C6:4 Bb5:4", "A5:6 F#5:2 A5:8",
  "D6:4 Eb6:4 F#6:8", "G6:6 F#6:2 Eb6:4 D6:4", "C6:4 Bb5:4 G5:4 Bb5:4", "A5:8 -:8"]);
const SOLO = joinBars(["D6:8 C6:4 Bb5:4", "A5:6 Bb5:2 A5:4 F#5:4", "-:4 D6:2 Eb6:2 D6:2 C6:2 Bb5:4", "A5:12 -:4",
  "F#5:4 A5:4 D6:4 F#6:4", "Eb6:8 D6:4 C6:4", "Bb5:4 A5:4 G5:4 F#5:4", "Eb5:6 F#5:2 D5:8"]);

/** Mixer volumes: the gain staging of the song in one place. */
const LEVEL = {kick: 0.4, bass: 0.42, drone: 0.3, pad: 0.45, strings: 0.6, lute: 0.8, drums: 0.6, ethno: 0.5, shanai: 0.6, reverb: 0.5, delay: 0.35};
const PAD_CLOSED = 1800, PAD_OPEN = 20000;
const PRESET = {drone: "Pads/Still", pad: "Pads/MKS-70 Warm Pad", strings: "Polysynths/Juno-60 Strings", lute: "Plucks/Magical Guitar", ethno: "Winds/Fake Ethno",
  shanai: "Leads/Shanai", bass: "Basses/Smoothie"};
/** Lute rhythm: which of the eight eighth-notes of a bar sound (x) and which rest (.). */
/** The low tom is tuned two semitones down: its 82 Hz boom becomes the root D (73 Hz), so it does not add a foreign pitch class. */
const TOM_PITCH = DRUM_PITCH - 2;
const LUTE_MASK = "x.xxx.xx";

/**
 * Pure function. Keep only the arpeggio notes whose eighth-note slot in the bar is "x" in `mask`.
 *
 * Examples:
 *     >>> keepSlots([{tick: 0}, {tick: 48}, {tick: 96}], "x.x.", 384, 48).map(n => n.tick)  // [0, 96]
 */
const keepSlots = (notes, mask, barTicks, slotTicks) => notes.filter(note => mask[Math.floor((note.tick % barTicks) / slotTicks)] === "x");

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, swing: SWING, reverb: {decay: 2.8, volume: LEVEL.reverb}, delay: {time: "1/8d", feedback: 0.3, volume: LEVEL.delay}});
  const kickBus = s.bus("Low drum", {volume: LEVEL.kick, lowCut: 40, highCut: 3000, reverb: 0.15});
  const drumBus = s.bus("Hand drums", {volume: LEVEL.drums, lowCut: 120, highCut: 6000, reverb: 0.2, crush: {}, comp: {threshold: -22, ratio: 2.5}});
  const bassBus = s.bus("Bass", {volume: LEVEL.bass, lowCut: 30, highCut: 1500, comp: {threshold: -22}});
  const droneBus = s.bus("Drone", {volume: LEVEL.drone, lowCut: 60, chorus: {rate: 0.12, depth: 8, mix: 0.3}, pump: kickBus, reverb: 0.3});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, pan: -0.2, lowCut: 120, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.2, depth: 6, mix: 0.3}, pump: kickBus, reverb: 0.35});
  const stringsBus = s.bus("Strings", {volume: LEVEL.strings, pan: 0.2, lowCut: 200, reverb: 0.4});
  const luteBus = s.bus("Lute", {volume: LEVEL.lute, pan: 0.15, lowCut: 250, pump: kickBus, delay: 0.3, reverb: 0.25});
  const ethnoBus = s.bus("Reed flute", {volume: LEVEL.ethno, pan: -0.1, lowCut: 250, comp: {threshold: -24}, delay: 0.2, reverb: 0.3});
  const shanaiBus = s.bus("Shanai", {volume: LEVEL.shanai, pan: 0.25, lowCut: 300, highCut: 6000, comp: {threshold: -24}, delay: 0.25, reverb: 0.3});

  const drone = s.surge("Drone", PRESET.drone, droneBus);
  const pad = s.surge("Pad", PRESET.pad, padBus);
  const strings = s.surge("Strings", PRESET.strings, stringsBus);
  const lute = s.surge("Lute", PRESET.lute, luteBus);
  const ethno = s.surge("Reed flute", PRESET.ethno, ethnoBus, {gain: 1});
  const shanai = s.surge("Shanai", PRESET.shanai, shanaiBus, {gain: 1});
  const bass = s.surge("Bass", PRESET.bass, bassBus);
  const doum = s.drum("Low tom", "tom-low", kickBus, {gain: 0.8});
  const conga = s.drum("Conga", "conga", drumBus, {gain: 0.8});
  const wood = s.drum("Wood block", "perc-wood", drumBus, {gain: 0.7});
  const rim = s.drum("Rim", "rim", drumBus, {gain: 0.5});
  const shaker = s.drum("Shaker", "shaker", drumBus, {cutoff: 5000});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  /** Pure function (apart from ids). A pattern of `bars` bars playing `notes` only from bar `from` to bar `to` (the rest of the pattern is silent). */
  const play = (name, bars, instrument, notes, from = 0, to = bars) => s.pattern(name, bars, [[instrument, window_(notes, from * s.bar, to * s.bar)]]);
  const chords = prog => {
    const bar = s.bar, at = center => voicings(prog, center);
    const arp = vel => keepSlots(arpeggio(at(pitch("A5")), bar, {stepTicks: 2 * STEP, order: [0, 1, 2, 1, 3, 2, 1, 2], octaves: 2, vel, gate: 0.9}), LUTE_MASK, bar, 2 * STEP);
    return {
      pad: loose(holds(at(pitch("D5")), bar, 0.65)), strings: holds(at(pitch("G5")), bar, 0.6), lute: loose(arp(0.7)), luteSoft: loose(arp(0.5)),
      bass: loose(slotNotes(roots(prog, pitch("C3")), bar, [{tick: 0, dur: 6 * STEP, vel: 0.8}, {tick: 8 * STEP, dur: 5 * STEP, vel: 0.6}])),
    };
  };
  const I = chords(PROG_INTRO), A = chords(twice(PROG_8A)), B = chords(twice(PROG_8B)), K = chords(PROG_BREAK), R = chords(PROG_8A);
  /** The drone: D and the fifth A held for the whole section. */
  const droneNotes = bars => ["D3", "A3"].map(name => ({tick: 0, dur: bars * s.bar, vel: 0.6, pitch: pitch(name)}));
  const tune = (text, vel, offset = 0) => loose(transpose(melody(text, {gate: 0.97, vel}), offset));
  const again = (text, vel, offset = 0) => [...tune(text, vel, offset), ...shift(tune(text, vel, offset), PASS * s.bar)];

  // Hand drums, two bars: low tom on the walk, a conga answer, a wood block and a brushed shaker. The "light" version is for the intro.
  const groove = (name, tomText, congaText, woodText, rimText, shakerText) => s.pattern(name, 2, [
    [doum, humanize(hits(tomText, {pitch: TOM_PITCH}), {seed: 90, vel: 0.05})], [conga, humanize(hits(congaText), {seed: 91, vel: 0.1})],
    [wood, humanize(hits(woodText), {seed: 92, vel: 0.1})], [rim, humanize(hits(rimText), {seed: 93, vel: 0.1})], [shaker, humanize(hits(shakerText), {seed: 94, vel: 0.1})]]);
  const SHAKE = "X.o.x.o.X.o.x.o. X.o.x.o.X.o.x.ox";
  const light = groove("Groove light", "x.......o....... x.......o.......", "................ ......o.....o.g.", "................ ................", "................ ................", SHAKE);
  const full = groove("Groove", "x.....x...x..... x.....x...x...o.", "..o...o..o.o.... ..o...o..o.o..g.", "....g...g.g..... ....g...g.g..g.g", "........x....... ........x......x", SHAKE);
  const lift = groove("Groove lift", "x.....x...x.x... x.....x...x...o.", "..o.o.o..o.o.o.. ..o...o.oo.o..g.", "g...g...g.g.g... ....g.g.g.g..g.g", "........x....... ....x...x......x", SHAKE);
  /** The last bar of the breakdown: a drum roll that builds into the return. */
  const roll = s.pattern("Roll", 1, [[conga, crescendo(hits("xxxxxxxxxxxxxxxx"), 0.3, 1)], [doum, hits("x.......x.......", {pitch: TOM_PITCH})]]);
  const dry = s.pattern("Break drums", 2, [[conga, humanize(hits("..o...o..o.o.... ..o...o..o.o..g."), {seed: 95, vel: 0.1})], [shaker, humanize(hits(SHAKE), {seed: 96, vel: 0.1})]]);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#d9a066", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#d9a066", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Drone: play("Drone", INTRO, drone, droneNotes(INTRO)), "Pad filter": auto.open, Pad: play("Pad", INTRO, pad, I.pad, 4), Lute: play("Lute", INTRO, lute, I.luteSoft),
      Beat: [rest(4), place(light, 4)]}},
    {name: "A", bars: A_PART, play: {Drone: play("Drone", A_PART, drone, droneNotes(A_PART)), Pad: play("Pad", A_PART, pad, A.pad), Lute: play("Lute", A_PART, lute, A.lute),
      Bass: play("Bass", A_PART, bass, A.bass), Beat: full, "Reed flute": play("Tune A", A_PART, ethno, tune(TUNE_A, 0.75), 0, PASS),
      Shanai: play("Tune A2", A_PART, shanai, shift(tune(TUNE_A2, 0.7), PASS * s.bar), PASS)}},
    {name: "B", bars: B_PART, play: {Drone: play("Drone", B_PART, drone, droneNotes(B_PART)), Pad: play("Pad", B_PART, pad, B.pad), Strings: play("Strings", B_PART, strings, B.strings),
      Lute: play("Lute", B_PART, lute, B.lute), Bass: play("Bass", B_PART, bass, B.bass), Beat: lift, Shanai: play("Tune B", B_PART, shanai, again(TUNE_B, 0.75)),
      "Reed flute": play("Tune B low", B_PART, ethno, shift(tune(TUNE_B, 0.55, -12), PASS * s.bar), PASS)}},
    {name: "Breakdown", bars: BREAK, play: {Drone: play("Drone", BREAK, drone, droneNotes(BREAK)), Pad: play("Pad", BREAK, pad, K.pad), Lute: play("Lute", BREAK, lute, K.luteSoft),
      Beat: [place(dry, 7), place(roll, 1)], "Reed flute": play("Solo", BREAK, ethno, tune(SOLO, 0.8))}},
    {name: "Return", bars: RETURN, play: {Drone: play("Drone", RETURN, drone, droneNotes(RETURN)), Pad: play("Pad", RETURN, pad, R.pad), Strings: play("Strings", RETURN, strings, R.strings),
      Lute: play("Lute", RETURN, lute, R.lute), Bass: play("Bass", RETURN, bass, R.bass), Beat: lift, "Reed flute": play("Tune A", RETURN, ethno, tune(TUNE_A, 0.75)),
      Shanai: play("Tune A2", RETURN, shanai, tune(TUNE_A2, 0.6))}},
    {name: "Outro", bars: OUTRO, play: {Drone: play("Drone", OUTRO, drone, droneNotes(OUTRO)), "Pad filter": auto.close, Pad: play("Pad", OUTRO, pad, I.pad, 0, 4), Lute: play("Lute", OUTRO, lute, I.luteSoft),
      Beat: [place(light, 4), rest(4)]}},
  ];
  return s.finish(sections);
}
