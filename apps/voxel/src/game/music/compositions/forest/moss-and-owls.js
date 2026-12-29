/**
 * "Moss and Owls": an original night piece for the forest (about 2 minutes 45). B minor (aeolian, with the raised A# only inside the F# major chord), 52 BPM,
 * no beat. A shakuhachi plays a slow, breathy tune with a dotted-quarter echo that comes back from the trees; a harp rolls low chords; a bowed pad sits
 * under a closed filter (moss, dark air) that opens a little in the middle and closes at the end; two owls (blown bottles, one near on the left, one far on
 * the right, quieter and wetter) call to each other in falling thirds in the gaps of the tune. The middle turns to D major and A major (the relative
 * major, a little warmth), and F# major (V) leads home twice; the coda ends plagal (Em to Bm). Original: the tune and the chord order are written here.
 *
 * Form (bars of 4 beats): intro 0-3, A 4-11 (the tune), B 12-19 (owls, then the tune climbs), A' 20-27 (the tune again, turned over), coda 28-35.
 *
 * Clash rules kept by hand: the harp and the pad play only chord tones and stay at or under E4; the tune stays at or over A#4 and never holds a note a
 * half step above a chord tone an octave down; owl calls are shorter than a beat; only the harp's bass note sounds under C3.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, roll} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 36;
/** Semitones above the root of the third, per quality, and of the fifth. */
const THIRD = {maj: 4, min: 3, sus4: 5}, FIFTH = 7;
/** Pad voicing: every chord tone in the octave from D3 up (close triads above the harp's bass). */
const PAD_LOW = pitch("D3");
/** Harp and pad notes stop this much before the next chord, so nothing is held across a change. */
const GAP = 0.25;

/** The chords: [bar, harp bass root, quality, bars it lasts]. */
const CHORDS = [
  [0, "B1", "min", 2], [2, "G2", "maj", 2],
  [4, "B1", "min", 2], [6, "E2", "min", 2], [8, "G2", "maj", 2], [10, "A2", "maj", 2],
  [12, "D2", "maj", 2], [14, "A2", "maj", 2], [16, "G2", "maj", 2], [18, "E2", "min", 1], [19, "F#2", "maj", 1],
  [20, "B1", "min", 2], [22, "G2", "maj", 2], [24, "E2", "min", 2], [26, "F#2", "sus4", 1], [27, "F#2", "maj", 1],
  [28, "B1", "min", 2], [30, "E2", "min", 2], [32, "B1", "min", 4],
];
const LAST = CHORDS.length - 1;
/** The final chord rings this many beats past the written end of its bars (the room carries it out). */
const RING = 4;

/**
 * Pure function. Root, third and fifth of a chord entry (MIDI).
 * @example triad([0, "B1", "min", 2]) // [35, 38, 42]
 */
const triad = ([, root, quality]) => [pitch(root), pitch(root) + THIRD[quality], pitch(root) + FIFTH];

/**
 * Pure function. A chord's tones folded into the octave from `low` up, sorted.
 * @example closeVoicing([35, 38, 42], 50) // [50, 54, 59]
 */
const closeVoicing = (tones, low) => tones.map(p => low + ((p - low) % 12 + 12) % 12).sort((a, b) => a - b);

/** The length a chord's notes are held: to just before the next chord, or with a ring on the last. */
const held = (i, bars) => i === LAST ? bars * BAR + RING : bars * BAR - GAP;

/**
 * Pure function. Harp notes of one chord: a slow roll of the bass, the fifth an octave up and the tenth; in B a rising arpeggio of quarter notes fills
 * the second bar of each chord. Everything stops before the next chord.
 * @example harpChord(CHORDS[0], 0, false).map(n => n.pitch) // [35, 50, 54]
 */
function harpChord(entry, i, arpeggio) {
  const [bar, , , bars] = entry, [r, third, fifth] = triad(entry), dur = held(i, bars);
  const notes = roll(at(bar), [r, third + 12, fifth + 12], dur, 0.3, 0.34);
  if (i === LAST) notes.push(...roll(at(bar + 2), [r, third + 12, fifth + 12, r + 24], dur - 2 * BAR, 0.4, 0.26)); // the last chord is struck again: a harp dies away before the room does
  if (arpeggio && bars > 1) notes.push(...[fifth + 12, r + 24, third + 24, r + 24].map((p, k) => ({beat: at(bar + 1, k), dur: BAR - k - GAP, pitch: p, vel: 0.22})));
  return notes;
}
const HARP = CHORDS.flatMap((c, i) => harpChord(c, i, c[0] >= 12 && c[0] < 20));

/** Pad: the close triad of each chord, from bar 0. */
const PAD = CHORDS.flatMap((c, i) => closeVoicing(triad(c), PAD_LOW).map(p => ({beat: at(c[0]), dur: held(i, c[3]), pitch: p, vel: c[0] >= 12 && c[0] < 20 ? 0.34 : 0.28})));

/** The tune (shakuhachi): the motif F#-A-F#-E-B, its sequence, an answer; the B climb; A' turns it over; the coda stretches it. */
const TUNE = [
  ...line(at(4), [["F#5", 0, 2], ["A5", 2, 0.5], ["F#5", 2.5, 0.5], ["E5", 3, 1], ["B4", 4, 2]], 0.5),
  ...line(at(6), [["G5", 0, 2], ["B5", 2, 0.5], ["G5", 2.5, 0.5], ["F#5", 3, 1], ["E5", 4, 2]], 0.5),
  ...line(at(8), [["D5", 0, 1.5], ["E5", 1.5, 0.5], ["F#5", 2, 1], ["D5", 3, 3]], 0.46),
  ...line(at(10), [["E5", 0, 2], ["C#5", 2, 1], ["A4", 3, 3]], 0.44),
  ...line(at(14), [["E5", 0, 1], ["A5", 1, 2], ["B5", 3, 1], ["C#6", 4, 2], ["B5", 6, 0.5], ["A5", 6.5, 1]], 0.56),
  ...line(at(16), [["B5", 0, 3], ["A5", 3, 0.5], ["G5", 3.5, 0.5], ["F#5", 4, 1], ["D5", 5, 2.5]], 0.54),
  ...line(at(18), [["G5", 0, 1.5], ["F#5", 1.5, 0.5], ["E5", 2, 2], ["C#5", 4, 1.5], ["E5", 5.5, 0.5], ["A#4", 6, 2]], 0.5),
  ...line(at(20), [["B4", 0, 1], ["F#5", 1, 2], ["A5", 3, 0.5], ["F#5", 3.5, 0.5], ["E5", 4, 1], ["D5", 5, 2.5]], 0.48),
  ...line(at(22), [["D5", 0, 2], ["B4", 2, 0.5], ["D5", 2.5, 0.5], ["E5", 3, 1], ["G5", 4, 3]], 0.48),
  ...line(at(24), [["B5", 0, 2], ["A5", 2, 0.5], ["G5", 2.5, 0.5], ["F#5", 3, 1], ["E5", 4, 2]], 0.46),
  ...line(at(26), [["C#5", 0, 2], ["B4", 2, 2], ["A#4", 4, 2], ["C#5", 6, 2]], 0.44),
  ...line(at(28), [["F#5", 0, 4], ["A5", 4, 1], ["F#5", 5, 1], ["E5", 6, 1.5]], 0.4),
  ...line(at(30), [["G5", 0, 3], ["F#5", 3, 1], ["E5", 4, 3]], 0.36),
  ...line(at(32), [["B4", 0, 14]], 0.32),
];

/** Owl calls: [bar, beat, high note, low note]; each call is two short hoots a third apart, both tones of the chord under them. */
const HOOT = 0.75;
const NEAR_CALLS = [[3, 1, "A4", "F#4"], [7, 3.25, "G4", "E4"], [12, 1, "A4", "F#4"], [17, 3.25, "B4", "G4"], [29, 3.25, "A4", "F#4"]];
const FAR_CALLS = [[3, 3, "F#4", "D4"], [12, 3, "F#4", "D4"], [13, 2, "A4", "F#4"], [25, 3.25, "G4", "E4"], [33, 1, "F#4", "D4"]];
/**
 * Pure function. The hoots of a list of calls.
 * @example hoots([[3, 1, "A4", "F#4"]], 0.4).map(n => [n.beat, n.pitch]) // [[13, 69], [14, 66]]
 */
const hoots = (calls, vel) => calls.flatMap(([bar, beat, hi, lo]) => line(at(bar, beat), [[hi, 0, HOOT], [lo, 1, HOOT]], vel));

export const SONG = validateSong({
  id: "forest/moss-and-owls", title: "Moss and Owls", theme: "forest", pool: "night", moods: ["night"], room: "hall",
  bpm: 52, beatsPerBar: BAR, key: {tonic: "B", mode: "minor"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "B", beat: at(12), bars: 8}, {name: "A'", beat: at(20), bars: 8}, {name: "coda", beat: at(28), bars: END_BAR - 28}],
  tracks: [
    // a dotted-quarter echo, darker each time: the tune comes back from the trees
    {name: "Shakuhachi", instrument: "shakuhachi", pan: 0.05, level: -3, reverb: 0.5, delay: {send: 0.35, beats: 1.5, feedback: 0.4},
      notes: humanize(TUNE, {seed: 71, timing: 0.05, vel: 0.1, length: 0.04, rubato: 0.07})},
    {name: "Harp", instrument: "harp", pan: -0.2, level: 0, reverb: 0.5, notes: humanize(HARP, {seed: 72, timing: 0.03, vel: 0.12, length: 0, rubato: 0.03})},
    // moss: the pad is muffled, opens a little for the warmer middle, and closes into the coda
    {name: "Moss pad", instrument: "bowed-pad", pan: 0, level: -6, reverb: 0.6, filter: [[0, 500], [at(12), 1400], [at(20), 900], [at(END_BAR), 700]],
      notes: humanize(PAD, {seed: 73, timing: 0.02, vel: 0.06, length: 0, rubato: 0})},
    {name: "Near owl", instrument: "blown-bottle", pan: -0.5, level: -7, reverb: 0.45, notes: humanize(hoots(NEAR_CALLS, 0.42), {seed: 74, timing: 0.03, vel: 0.08, length: 0, rubato: 0})},
    {name: "Far owl", instrument: "blown-bottle", pan: 0.6, level: -12, reverb: 0.75, notes: humanize(hoots(FAR_CALLS, 0.34), {seed: 75, timing: 0.03, vel: 0.08, length: 0, rubato: 0})},
  ],
});
