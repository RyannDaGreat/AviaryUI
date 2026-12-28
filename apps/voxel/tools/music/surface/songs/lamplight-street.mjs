/**
 * "Lamplight Street": town, night. E-flat major at 66 BPM, swung and slow. An electric piano plays jazzy chords, a low bass walks root and
 * fifth, brushes (a soft hat and shaker) and a light kick keep time; a plucked guitar plays a sparse tune with a music box answering
 * in the B part, over a warm pad and a little stardust. The last eight bars are the intro again (pad filter closing to where the intro
 * opens from), so the loop has no seam.
 *
 * Harmony (one chord per bar): A = Ebmaj7 - Cm7 - Fm7 - Bb7 - Ebmaj7 - Gm7 - Abmaj7 - Bb7sus4; B = Abmaj7 - Gm7 - Cm7 - Fm7 - Bb7 - Ebmaj7 - Fm7 - Bb7.
 */
import {
  SongBuilder, STEP, pitch, hits, melody, slotNotes, humanize, strum, transpose, joinBars,
  voicings, roots, holds, param, automation, rest, place,
} from "../lib.mjs";

export const META = {id: "lamplight-street", title: "Lamplight Street", theme: "town", pool: "night"};
export const BPM = 66;
const INTRO = 8, A_PART = 16, B_PART = 16, A_LAST = 8, OUTRO = 8, LOOP = 8;
const DRIFT = 4, STRUM = 5;
/** Chords in half a progression: a layer that enters at bar 5 plays the second half of the progression. */
const HALF_PROG = 4;
/** A fifth above the root, in semitones: the bass answer on beat three. */
const FIFTH = 7;

const PROG_A = [["Eb", "maj7"], ["C", "min7"], ["F", "min7"], ["Bb", "dom7"], ["Eb", "maj7"], ["G", "min7"], ["Ab", "maj7"], ["Bb", "7sus4"]];
const PROG_B = [["Ab", "maj7"], ["G", "min7"], ["C", "min7"], ["F", "min7"], ["Bb", "dom7"], ["Eb", "maj7"], ["F", "min7"], ["Bb", "dom7"]];
const TUNE_A = joinBars(["G5:4 Bb5:4 Eb6:8", "D6:6 C6:2 G5:8", "Ab5:4 C6:4 F6:8", "D6:4 Bb5:4 F5:8",
  "G5:4 Bb5:4 D6:4 Eb6:4", "D6:6 Bb5:2 G5:8", "C6:4 Eb6:4 Ab6:8", "F6:6 D6:2 -:8"]);
const TUNE_B = joinBars(["Eb6:8 C6:4 Ab5:4", "Bb5:4 D6:4 G6:8", "G6:6 F6:2 Eb6:8", "C6:4 Ab5:4 F5:4 Ab5:4",
  "D6:4 F6:4 Ab6:8", "G6:6 Eb6:2 Bb5:8", "Ab5:4 C6:4 F6:4 Eb6:4", "F6:6 D6:2 Ab5:8"]);

const LEVEL = {kick: 0.35, drums: 0.5, bass: 0.32, pad: 0.4, keys: 0.8, guitar: 0.85, box: 0.5, dust: 0.35, reverb: 0.6, delay: 0.35};
const PAD_CLOSED = 1500, PAD_OPEN = 18000;

export function build() {
  const s = new SongBuilder({name: META.title, bpm: BPM, swing: 0.25, reverb: {decay: 4, damping: 5000, volume: LEVEL.reverb}, delay: {time: "1/8d", feedback: 0.4, tone: 3500, volume: LEVEL.delay}});
  const kickBus = s.bus("Kick", {volume: LEVEL.kick, lowCut: 35});
  const drumBus = s.bus("Brushes", {volume: LEVEL.drums, highCut: 8500, reverb: 0.2});
  const bassBus = s.bus("Bass", {volume: LEVEL.bass, lowCut: 30, highCut: 1200, comp: {threshold: -22}});
  const padBus = s.bus("Pad", {volume: LEVEL.pad, lowCut: 110, filter: {cutoff: PAD_OPEN}, chorus: {rate: 0.14, depth: 8, mix: 0.35}, reverb: 0.4});
  const keysBus = s.bus("Keys", {volume: LEVEL.keys, pan: -0.15, lowCut: 150, chorus: {rate: 0.35, depth: 6, mix: 0.3}, reverb: 0.35, delay: 0.15});
  const guitarBus = s.bus("Guitar", {volume: LEVEL.guitar, pan: 0.2, lowCut: 200, delay: 0.3, reverb: 0.4});
  const boxBus = s.bus("Music box", {volume: LEVEL.box, pan: -0.25, lowCut: 400, delay: 0.4, reverb: 0.45});
  const dustBus = s.bus("Stardust", {volume: LEVEL.dust, lowCut: 300, reverb: 0.55});

  const pad = s.surge("Pad", "Pads/MKS-70 Warm Pad", padBus);
  const keys = s.surge("Keys", "Keys/Soft Suitcase", keysBus);
  const guitar = s.surge("Tune", "Plucks/Guitar", guitarBus);
  const box = s.surge("Box", "Plucks/Magic Music Box", boxBus);
  const bass = s.surge("Bass", "Basses/Smoothie", bassBus);
  const dust = s.surge("Dust", "FX/XG Stardust", dustBus);
  const kick = s.drum("Soft kick", "kick-lofi", kickBus, {gain: 0.5});
  const shaker = s.drum("Shaker", "shaker", drumBus, {cutoff: 6500});
  const hat = s.drum("Ghost hat", "hat-closed", drumBus, {gain: 0.35});

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const parts = prog => {
    const bar = s.bar, bars = prog.length, at = center => voicings(prog, center);
    const low = roots(prog, pitch("C3"));
    return {
      pad: s.pattern("Pad", bars, [[pad, loose(holds(at(pitch("E5")), bar, 0.55))]]),
      keys: s.pattern("Keys", bars, [[keys, loose(strum(slotNotes(at(pitch("C5")), bar, hits("x......x..x.....", {dur: 5 * STEP})), STRUM))]]),
      bass: s.pattern("Bass", bars, [[bass, loose([
        ...slotNotes(low, bar, [{tick: 0, dur: 6 * STEP, vel: 0.8}, {tick: 12 * STEP, dur: 3 * STEP, vel: 0.55}]),
        ...slotNotes(low.map(root => root + FIFTH), bar, [{tick: 8 * STEP, dur: 3 * STEP, vel: 0.6}])])]]),
      dust: s.pattern("Dust", bars, [[dust, slotNotes(at(pitch("D6")).map(tones => tones.slice(-1)), bar, [{tick: 0, dur: bar, vel: 0.5}])]]),
    };
  };
  const A = parts(PROG_A), B = parts(PROG_B), A_LATE = parts(PROG_A.slice(HALF_PROG));
  const tune = (name, instrument, text, vel, offset = 0) => s.pattern(name, LOOP, [[instrument, loose(transpose(melody(text, {gate: 0.9, vel}), offset))]]);
  const guitarA = tune("Tune A", guitar, TUNE_A, 0.7), guitarB = tune("Tune B", guitar, TUNE_B, 0.75);
  const boxA = tune("Box A", box, TUNE_A, 0.45, 12), boxB = tune("Box B", box, TUNE_B, 0.5, 12);
  const brushes = s.pattern("Brushes", 2, [[hat, humanize(hits("g..og..og..og..o g..og..og..og..o"), {seed: 90, vel: 0.1})], [shaker, humanize(hits("..g...g...g...g. ..g...g...g...g."), {seed: 91, vel: 0.1})],
    [kick, humanize(hits("x.........x..... x.......x......."), {seed: 92, vel: 0.05})]]);
  const brushesLight = s.pattern("Brushes light", 2, [[hat, humanize(hits("g...g...g...g... g...g...g...g..."), {seed: 93, vel: 0.1})]]);

  const padCutoff = param(padBus, "cutoff", padBus.effects.find(effect => effect.type === "filter"));
  const auto = {
    open: automation("Pad filter opens", "#4fb39a", padCutoff, [[0, PAD_CLOSED], [INTRO * s.bar, PAD_OPEN]]),
    close: automation("Pad filter closes", "#4fb39a", padCutoff, [[0, PAD_OPEN], [OUTRO * s.bar, PAD_CLOSED]]),
  };
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: A.pad, Dust: A.dust, "Pad filter": auto.open, Keys: [rest(4), A_LATE.keys], Bass: [rest(4), A_LATE.bass], Brushes: [rest(4), place(brushesLight, 4)]}},
    {name: "A", bars: A_PART, play: {Pad: A.pad, Keys: A.keys, Bass: A.bass, Brushes: brushes, Tune: [guitarA, guitarA], Dust: A.dust}},
    {name: "B", bars: B_PART, play: {Pad: B.pad, Keys: B.keys, Bass: B.bass, Brushes: brushes, Tune: [guitarB, guitarB], Box: [boxB, boxB], Dust: B.dust}},
    {name: "A again", bars: A_LAST, play: {Pad: A.pad, Keys: A.keys, Bass: A.bass, Brushes: brushes, Tune: guitarA, Box: boxA}},
    {name: "Outro", bars: OUTRO, play: {Pad: A.pad, Dust: A.dust, "Pad filter": auto.close, Keys: [place(A.keys, 4), rest(4)], Bass: [place(A.bass, 4), rest(4)], Brushes: [place(brushesLight, 4), rest(4)]}},
  ];
  return s.finish(sections);
}
