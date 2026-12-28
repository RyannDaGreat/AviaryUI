/**
 * "Window Rain": an original slow piece for the storm theme (day pool), about 2.5 minutes. D minor, 58 BPM. A low piano plays a four-note motif and its answer with long
 * silences between phrases; a dark warm pad enters in the middle of the first third; a celesta lets single high notes fall like drops on a window (a seeded scatter,
 * no pattern), and a glockenspiel adds a few in the last part. The motif comes back in six forms: plain, answered (falling), a fourth higher, fragmented, an octave up,
 * stretched to twice its length, and rising (inverted answer). One borrowed chord: the major G (Dorian IV) over the minor key. Original: the motif and the chord order
 * are written here, not taken from any piece.
 *
 * Form (bars of 4 beats, unequal on purpose): A 0-6 (piano alone, 7 bars), B 7-17 (pad and drops enter, 11 bars), C 18-26 (stretched motif, the borrowed G, 9 bars),
 * D 27-35 (the motif plain again, glockenspiel drops, the last chord rings, 9 bars).
 */
import {pitch, validateSong} from "../schema.js";
import {chord, humanize, line, rng, roll, voiceLead} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const up = (notes, semis) => notes.map(n => ({...n, pitch: n.pitch + semis}));
const stretch = (notes, factor) => notes.map(n => ({...n, beat: n.beat * factor, dur: n.dur * factor}));
const END_BAR = 36;

/** The chords: [bar, bass root, quality, bars it lasts]. Bars 21-22 hold the one borrowed chord (major G over D minor). */
const CHORDS = [
  [0, "D2", "min9", 3], [3, "Bb1", "maj7", 2], [5, "F2", "add9", 2],
  [7, "G2", "min7", 3], [10, "F2", "maj7", 2], [12, "C2", "sus2", 2], [14, "A1", "min7", 2], [16, "Bb1", "maj7#11", 2],
  [18, "D2", "min9", 3], [21, "G2", "maj7", 2], [23, "Bb1", "maj7", 2], [25, "A1", "sus4", 1], [26, "A1", "min7", 1],
  [27, "D2", "min9", 4], [31, "Bb1", "maj7", 2], [33, "D2", "sus2", 3],
];
/** The motif and its answers, as [name, offset beats, length beats]. */
const MOTIF = [["A3", 0, 1.5], ["D4", 1.5, 1], ["F4", 2.5, 1], ["E4", 3.5, 3]];
const ANSWER = [["F4", 0, 1], ["E4", 1, 1], ["D4", 2, 1.5], ["A3", 3.5, 4]];
const RISING = [["D4", 0, 1], ["E4", 1, 1], ["F4", 2, 1.5], ["A4", 3.5, 4]];

/** The lead: the low piano, phrases of 1.5 to 3.25 bars with rests of 1 to 3 bars between them. */
const melody = [
  ...line(at(0), MOTIF, 0.4), ...line(at(4), ANSWER, 0.36),
  ...up(line(at(8), MOTIF, 0.42), 5), ...line(at(11, 2), [["F4", 0, 1.5], ["A4", 1.5, 1], ["C5", 2.5, 4]], 0.38),
  ...up(line(at(14, 2), MOTIF, 0.4), 12),
  ...stretch(line(0, MOTIF, 0.4), 2).map(n => ({...n, beat: n.beat + at(18)})), ...line(at(23), RISING, 0.38),
  ...line(at(26, 2), [["A3", 0, 1.5], ["D4", 1.5, 1]], 0.3),
  ...line(at(27, 1), MOTIF, 0.34), ...line(at(30, 2), [["F4", 0, 1], ["E4", 1, 1], ["D4", 2, 3]], 0.3),
  ...line(at(32, 2), [["F4", 0, 2.5], ["D4", 3.5, 4]], 0.26),
];

/** Left hand (second piano track): the bass root once per chord, the fifth an octave up a little later on some chords; the 4th and 12th chords are left without it (air). */
const leftHand = CHORDS.flatMap(([bar, root, quality, bars], i) => {
  if (i === 3 || i === 11) return [];
  const notes = [{beat: at(bar), dur: Math.min(bars * BAR, 10), pitch: pitch(root), vel: 0.34}];
  if (i % 4 === 0) notes.push({beat: at(bar, 2), dur: Math.min(bars * BAR - 2, 8), pitch: chord(root, quality)[2] + 12, vel: 0.22});
  return notes;
});

/** Pad: three chord tones per chord (the lower tones left out), voice-led, rolled in slowly; starts at bar 7 and swells towards bar 27. */
const pad = (() => {
  const notes = [];
  let previous = chord("D4", "min7").slice(1);
  for (const [bar, root, quality, bars] of CHORDS) {
    const tones = chord(root, quality).map(p => p + 24);
    const thin = voiceLead(previous, tones.length > 4 ? tones.slice(2, 5) : tones.length > 3 ? tones.slice(1, 4) : tones);
    previous = thin;
    if (bar < 7) continue;
    const swell = 0.22 + 0.2 * Math.min(1, (bar - 7) / 20);
    notes.push(...roll(at(bar), thin, bars * BAR + 1, 0.4, swell));
  }
  return notes;
})();

/** Drops: single high notes (chord tones folded into MIDI 79-93) at seeded random beats, 0.6 a bar, now and then a second one close behind the first. */
const drops = (fromBar, toBar, seed, vel) => {
  const r = rng(seed), notes = [];
  for (const [bar, root, quality, bars] of CHORDS) {
    if (bar < fromBar || bar >= toBar) continue;
    const tones = chord(root, quality).map(p => p % 12);
    for (let k = 0; k < Math.round(bars * 0.6); k++) {
      const pc = tones[Math.floor(r() * tones.length)], high = 79 + ((pc - 79) % 12 + 12) % 12;
      const beat = at(bar) + r() * bars * BAR * 0.85 + 0.5;
      notes.push({beat, dur: 2, pitch: high, vel: vel * (0.7 + 0.6 * r())});
      if (r() < 0.25) notes.push({beat: beat + 0.6 + r(), dur: 2, pitch: high + (r() < 0.5 ? 2 : -3), vel: vel * 0.7});
    }
  }
  return notes;
};

export const SONG = validateSong({
  id: "storm/window-rain", title: "Window Rain", theme: "storm", pool: "day", moods: ["rain"], room: "chamber",
  bpm: 58, beatsPerBar: BAR, key: {tonic: "D", mode: "minor"},
  form: [{name: "A", beat: at(0), bars: 7}, {name: "B", beat: at(7), bars: 11}, {name: "C", beat: at(18), bars: 9}, {name: "D", beat: at(27), bars: END_BAR - 27}],
  tracks: [
    {name: "Piano", instrument: "piano", pan: -0.1, level: 0, reverb: 0.45, notes: humanize(melody, {seed: 21, timing: 0.05, vel: 0.12, length: 0.06, rubato: 0.06})},
    {name: "Piano low", instrument: "piano", pan: -0.2, level: -5, reverb: 0.4, notes: humanize(leftHand, {seed: 22, timing: 0.05, vel: 0.1, length: 0.05, rubato: 0.06})},
    {name: "Pad", instrument: "warm-pad", pan: 0, level: -9, reverb: 0.55, notes: humanize(pad, {seed: 23, timing: 0.04, vel: 0.1, length: 0.02, rubato: 0})},
    {name: "Celesta drops", instrument: "celesta", pan: 0.3, level: -7, reverb: 0.55, notes: humanize(drops(7, 27, 24, 0.3), {seed: 25, timing: 0.02, vel: 0.1, length: 0.1, rubato: 0})},
    {name: "Glockenspiel drops", instrument: "glockenspiel", pan: -0.3, level: -9, reverb: 0.55, notes: humanize(drops(27, 33, 26, 0.22), {seed: 27, timing: 0.02, vel: 0.1, length: 0.1, rubato: 0})},
  ],
});
