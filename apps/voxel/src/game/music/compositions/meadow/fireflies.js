/**
 * "Fireflies": an original night piece for the meadow (about 2.5 minutes). D dorian, 56 BPM, no beat. A low piano carries a four-note motif (up a fourth, up a
 * step, up a half step, then it hangs); a celesta answers with short chord-tone flickers that blink at uneven places and repeat in a dotted-eighth echo, like
 * the lights in the grass; a warm pad holds the chords under a low-pass filter that opens over the intro and closes again over the coda (the night settles).
 * Dorian, not minor: the G major chord (IV, with its B natural) is the one bright colour in a dark key. The A major chord (V, its C# a leading tone) gives two
 * authentic cadences; the coda ends plagal (G to Dm). Original: the motif and the chord order are written here, not taken from any piece.
 *
 * Form (bars of 4 beats): intro 0-3 (pad and flickers), A 4-11 (the motif low), B 12-19 (inverted, higher, more motion, ends on A major),
 * A' 20-27 (the motif returns, answered), coda 28-35 (the motif stretched to twice its length, the last chord rings).
 *
 * Clash rules kept by hand: pad voicings are plain triads (no sevenths or ninths held under the melody); the melody's held notes are chord tones or a
 * whole step from every pad tone; celesta notes are shorter than a beat; nothing but the bass sounds under C3.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, rng} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 36;
/** Bass notes stop this many beats before the next chord so two low roots never ring together (that would be mud under C3). */
const BASS_GAP = 0.75;
/** The fifth of the left hand sits an octave and a fifth above the bass root. */
const LH_FIFTH = 19;

/** The chords: [bar, bass root, pad voicing (three note names), bars it lasts]. Triads voiced above C3 so the bass alone sits low. */
const CHORDS = [
  [0, "D2", ["D3", "A3", "F4"], 4],
  [4, "D2", ["D3", "A3", "F4"], 2], [6, "G2", ["D3", "G3", "B3"], 2], [8, "F2", ["C3", "F3", "A3"], 2], [10, "A2", ["E3", "A3", "C4"], 1], [11, "C3", ["E3", "G3", "C4"], 1],
  [12, "C3", ["E3", "G3", "C4"], 2], [14, "G2", ["D3", "G3", "B3"], 2], [16, "E2", ["G3", "B3", "E4"], 1], [17, "F2", ["A3", "C4", "F4"], 1],
  [18, "A2", ["E3", "A3", "D4"], 1], [19, "A2", ["E3", "A3", "C#4"], 1],
  [20, "D2", ["A3", "D4", "F4"], 2], [22, "G2", ["B3", "D4", "G4"], 2], [24, "F2", ["A3", "C4", "F4"], 1], [25, "C3", ["G3", "C4", "E4"], 1],
  [26, "A2", ["A3", "C4", "E4"], 1], [27, "A2", ["A3", "C#4", "E4"], 1],
  [28, "D2", ["A3", "D4", "F4"], 2], [30, "G2", ["B3", "D4", "G4"], 2], [32, "D2", ["A3", "D4", "F4"], 4],
];

/** The melody (piano right hand) as [name, beat from the song start, length]. The motif is A-D-E-F; B inverts its shape; the coda stretches it. */
const MELODY = [
  // A: the motif, its tail; the motif a step higher over G
  ...line(at(4), [["A4", 0, 1.5], ["D5", 1.5, 0.5], ["E5", 2, 1], ["F5", 3, 3], ["E5", 6, 0.5], ["D5", 6.5, 1.5]], 0.42),
  ...line(at(6), [["B4", 0, 1.5], ["E5", 1.5, 0.5], ["D5", 2, 2], ["B4", 4, 3]], 0.38),
  // A: the motif over F, falling home to C
  ...line(at(8), [["C5", 0, 1.5], ["F5", 1.5, 0.5], ["E5", 2, 1], ["C5", 3, 3], ["A4", 6, 1.5], ["C5", 7.5, 0.5]], 0.4),
  ...line(at(10), [["B4", 0, 2], ["A4", 2, 1], ["G4", 3, 1], ["G4", 4, 3]], 0.36),
  // B: the motif turned upside down and higher, more motion
  ...line(at(12), [["G5", 0, 1.5], ["D5", 1.5, 0.5], ["C5", 2, 1], ["E5", 3, 3], ["D5", 6, 0.5], ["C5", 6.5, 0.5], ["D5", 7, 1]], 0.46),
  ...line(at(14), [["B4", 0, 1.5], ["D5", 1.5, 0.5], ["G5", 2, 2], ["E5", 4, 1], ["D5", 5, 3]], 0.44),
  ...line(at(16), [["E5", 0, 1.5], ["G5", 1.5, 0.5], ["B4", 2, 2], ["A4", 4, 1.5], ["C5", 5.5, 0.5], ["E5", 6, 2]], 0.48),
  ...line(at(18), [["D5", 0, 2], ["E5", 2, 2], ["E5", 4, 1], ["C#5", 5, 3]], 0.46),
  // A': the leading tone resolves; the motif returns and climbs to G
  ...line(at(20), [["D5", 0, 1], ["A4", 1, 0.5], ["D5", 1.5, 0.5], ["E5", 2, 1], ["F5", 3, 3], ["E5", 6, 0.5], ["D5", 6.5, 1.5]], 0.42),
  ...line(at(22), [["B4", 0, 1.5], ["E5", 1.5, 0.5], ["D5", 2, 1], ["G5", 3, 3], ["E5", 6, 0.5], ["D5", 6.5, 1.5]], 0.44),
  ...line(at(24), [["C5", 0, 1.5], ["A4", 1.5, 0.5], ["C5", 2, 2], ["E5", 4, 1.5], ["D5", 5.5, 0.5], ["C5", 6, 2]], 0.4),
  ...line(at(26), [["C5", 0, 1], ["B4", 1, 1], ["A4", 2, 2], ["E5", 4, 1], ["C#5", 5, 1], ["A4", 6, 2]], 0.38),
  // coda: the motif at half speed, then the tonic rings
  ...line(at(28), [["A4", 0, 3], ["D5", 3, 1], ["E5", 4, 2], ["F5", 6, 6], ["E5", 12, 2], ["D5", 14, 2]], 0.36),
  ...line(at(32), [["A4", 0, 2], ["D5", 2, 10]], 0.3),
];

/** Left hand: the bass root on each chord, the fifth above on beat 3 of every chord longer than a bar; the last chord rings to the end. */
const LEFT_HAND = CHORDS.flatMap(([bar, root, , bars], i) => {
  const last = i === CHORDS.length - 1, dur = last ? bars * BAR + 6 : bars * BAR - BASS_GAP;
  const notes = [{beat: at(bar), dur, pitch: pitch(root), vel: 0.34}];
  if (bars > 1) notes.push({beat: at(bar, 2), dur: dur - (last ? 4 : 2), pitch: pitch(root) + LH_FIFTH, vel: 0.22}); // the last fifth lets go first: the root is the final sound
  return notes;
});

/** Pad: each chord's triad held (a small overlap into the next chord, under a beat, so no clash is held across the change); fades a little in the coda. */
const PAD_OVERLAP = 0.25;
const PAD = CHORDS.flatMap(([bar, , voicing, bars]) =>
  voicing.map(name => ({beat: at(bar), dur: bars * BAR + PAD_OVERLAP, pitch: pitch(name), vel: bar >= 28 ? 0.26 : 0.32})));

/** Celesta flickers: from bar 2 to the coda, a few blinks per chord at seeded off-beat places, each a tone of the chord two octaves above the pad, under a beat long. */
const FLICKER_LENGTHS = [0.25, 0.5, 0.75];
const FLICKERS_PER_BAR = 2;
const FLICKER_END_BAR = 31;
/** Flickers stay above the melody's register (it reaches G5): a tone two octaves up that would land below A5 goes one octave higher. */
const FLICKER_LOWEST = pitch("A5");
const FLICKERS = (() => {
  const r = rng(56), notes = [];
  for (const [bar, , voicing, bars] of CHORDS) {
    for (let b = bar; b < bar + bars; b++) {
      if (b < 2 || b >= FLICKER_END_BAR) continue;
      for (let k = 0; k < FLICKERS_PER_BAR; k++) {
        const offBeat = Math.floor(r() * (2 * BAR - 1)) / 2 + (r() < 0.5 ? 0.25 : 0.5), twoUp = pitch(voicing[Math.floor(r() * voicing.length)]) + 24;
        const tone = twoUp < FLICKER_LOWEST ? twoUp + 12 : twoUp;
        notes.push({beat: at(b) + offBeat, dur: FLICKER_LENGTHS[Math.floor(r() * FLICKER_LENGTHS.length)], pitch: tone, vel: 0.2 + r() * 0.18});
      }
    }
  }
  return notes;
})();

const piano = humanize([...MELODY, ...LEFT_HAND], {seed: 57, timing: 0.04, vel: 0.12, length: 0.04, rubato: 0.06});

export const SONG = validateSong({
  id: "meadow/fireflies", title: "Fireflies", theme: "meadow", pool: "night", moods: ["night"], room: "hall",
  bpm: 56, beatsPerBar: BAR, key: {tonic: "D", mode: "dorian"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "B", beat: at(12), bars: 8}, {name: "A'", beat: at(20), bars: 8}, {name: "coda", beat: at(28), bars: END_BAR - 28}],
  tracks: [
    {name: "Piano", instrument: "piano", pan: -0.1, level: 0, reverb: 0.45, notes: piano},
    // the blinks repeat a dotted eighth later, darker each time, alternating sides: one light seen, then its after-image
    {name: "Celesta", instrument: "celesta", pan: 0.3, level: -2, reverb: 0.55, delay: {send: 0.4, beats: 0.75, feedback: 0.45}, notes: humanize(FLICKERS, {seed: 58, timing: 0.03, vel: 0.15, length: 0.05, rubato: 0})},
    // the night pad opens from a muffled 350 Hz over the intro and closes again over the coda, so the piece fades into the dark rather than stopping
    {name: "Night pad", instrument: "warm-pad", pan: 0, level: -7, reverb: 0.6, filter: [[0, 350], [at(4), 1800], [at(28), 1800], [at(END_BAR), 400]],
      notes: humanize(PAD, {seed: 59, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
  ],
});
