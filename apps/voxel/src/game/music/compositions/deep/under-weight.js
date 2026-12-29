/**
 * "Under Weight": an original night piece for the deep caves (deep night pool), about 3:00. C minor (aeolian; the raised seventh only in the G major
 * dominant), 46 BPM, 4/4, in the cave room. Character: pressure and darkness, low and slow, sparse. A cello sings a slow line in its middle
 * register; a bowed pad holds low triads (C3 to Eb4) under a nearly closed low-pass filter, so the harmony is felt more than heard; a contrabass holds
 * the roots down to F1 (the weight of the rock); a soft vibraphone lets single drips fall with a one-beat echo; a tubular bell rings four times, far
 * away, at the starts of the sections. Minor for the dark; slow two-bar chords for the pressure; the G major chord gives two authentic cadences, the
 * second section ends deceptively on A flat (the cave goes on), and the coda ends plagal (Fm to Cm), the softest close.
 *
 * The motif: G3 C4 up to Eb4, held, then a sigh down through D to C. It returns higher and shorter (A2, with long silences for the drips), turned
 * downwards from C5 (B), and stretched in the coda.
 *
 * Form (bars of 4 beats): intro 0-3 (bell, pad, bass), A 4-11 (Cm Ab Fm G), A2 12-19 (Cm Bb Ab G, half of it silence), B 20-27 (Ab Eb Fm G),
 * coda 28-33 (Cm Fm Cm). Clash rules kept by hand: pad voicings are triads from C3 up; held cello notes are chord tones or a whole step from every
 * pad tone (checked per chord); vibraphone drips are under a beat; only the contrabass sounds under C3.
 * Original: the motif and the chord order are written here, not taken from any piece.
 */
import {pitch, validateSong} from "../schema.js";
import {humanize, line, rng} from "../author.js";

const BAR = 4;
const at = (bar, beat = 0) => bar * BAR + beat;
const END_BAR = 34;
/** Held notes stop this many beats before the next chord, so a tail never rings into the next harmony. */
const TAIL_GAP = 0.25;
/** The last chord rings this many beats past its bars; the contrabass root rings BASS_RING beats more, so the tonic is the last sound. */
const RING = 6;
const BASS_RING = 1.5;

/** The chords as [first bar, bars, name]. */
const CHORDS = [
  [0, 4, "Cm"],
  [4, 2, "Cm"], [6, 2, "Ab"], [8, 2, "Fm"], [10, 2, "G"],
  [12, 2, "Cm"], [14, 2, "Bb"], [16, 2, "Ab"], [18, 2, "G"],
  [20, 2, "Ab"], [22, 2, "Eb"], [24, 2, "Fm"], [26, 2, "G"],
  [28, 2, "Cm"], [30, 2, "Fm"], [32, 2, "Cm"],
];
/** Contrabass root of each chord (the only voice under C3). */
const ROOT = {Cm: "C2", Ab: "Ab1", Fm: "F1", G: "G1", Bb: "Bb1", Eb: "Eb2"};
/** Bowed-pad triad of each chord, low and close (C3 to Eb4), voices moving by step. */
const TRIAD = {Cm: ["C3", "G3", "Eb4"], Ab: ["C3", "Ab3", "Eb4"], Fm: ["C3", "F3", "Ab3"], G: ["D3", "G3", "B3"], Bb: ["D3", "F3", "Bb3"], Eb: ["Eb3", "G3", "Bb3"]};
/** Drips: a chord tone in the octave from C5 up, under a beat long. */
const DRIP_LOWEST = pitch("C5");
const DRIP_LENGTHS = [0.25, 0.5, 0.75];
/** Chance that a bar has no drip, and that a drip bar has a second drip: sparse, uneven water. */
const DRIP_GAP = 0.45;
const DRIP_PAIR = 0.25;
/** The far bell: [bar, note, length in beats, velocity], one at the start of each section, always a tone of the chord under it. */
const BELLS = [[0, "C4", 8, 0.34], [12, "G4", 6, 0.28], [20, "Eb4", 6, 0.3], [28, "C4", 8, 0.3]];

/** Pure function. Notes of a line [name, beat offset, length, vel?] placed at a bar. @example phrase(4, [["G3", 0, 1]], 0.5)[0].beat // 16 */
const phrase = (bar, items, vel) => line(at(bar), items, vel);

/** Pure function. One held note per name of `voicing[chord]` for every chord, the chord's length minus TAIL_GAP; the last chord rings `ring` beats on. @example held({Cm: ["C3"]}, 0.3, 6).length > 0 // true */
const held = (voicing, vel, ring) => CHORDS.flatMap(([bar, bars, name], i) => voicing[name].map(n =>
  ({beat: at(bar), dur: i === CHORDS.length - 1 ? bars * BAR + ring : bars * BAR - TAIL_GAP, pitch: pitch(n), vel})));

/** Pure function. A pitch raised by octaves until it is at least `lowest`. @example atLeast(48, 72) // 72 */
const atLeast = (p, lowest) => (p >= lowest ? p : atLeast(p + 12, lowest));

/** Near-pure function (seeded). Drips from bar 2 to the coda's last chord (none there): chord tones from C5 up, under a beat, at uneven off-beats. @example drips(1).every(n => n.dur < 1) // true */
function drips(seed) {
  const r = rng(seed), notes = [];
  for (const [bar, bars, name] of CHORDS.slice(0, -1)) for (let b = Math.max(bar, 2); b < bar + bars; b++) {
    if (r() < DRIP_GAP) continue;
    const count = r() < DRIP_PAIR ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const tone = atLeast(pitch(TRIAD[name][Math.floor(r() * 3)]), DRIP_LOWEST);
      notes.push({beat: at(b) + 0.5 + k * 2 + Math.floor(r() * 3) / 2, dur: DRIP_LENGTHS[Math.floor(r() * 3)], pitch: tone, vel: 0.18 + r() * 0.14});
    }
  }
  return notes;
}

/** Cello: the motif (A), higher with silences (A2), turned downwards (B), stretched (coda). */
const cello = [
  // A: Cm Ab | Fm G
  ...phrase(4, [["G3", 0, 1], ["C4", 1, 1], ["Eb4", 2, 3], ["D4", 5, 0.5], ["C4", 5.5, 2.5],
    ["Eb4", 8, 1], ["F4", 9, 1], ["Ab4", 10, 2], ["G4", 12, 0.5], ["F4", 12.5, 0.5], ["Eb4", 13, 2]], 0.5),
  ...phrase(8, [["C4", 0, 1.5], ["Eb4", 1.5, 0.5], ["F4", 2, 2], ["Ab4", 4, 1], ["G4", 5, 0.5], ["F4", 5.5, 0.5], ["Eb4", 6, 1], ["D4", 7, 1],
    ["D4", 8, 1.5], ["F4", 9.5, 0.5], ["D4", 10, 1], ["B3", 11, 1], ["G3", 12, 3]], 0.48),
  // A2: shorter phrases, the drips fill the silence over Bb
  ...phrase(12, [["C4", 0, 1], ["G4", 1, 2], ["F4", 3, 1], ["Eb4", 4, 3]], 0.46),
  ...phrase(16, [["Eb4", 0, 1], ["Ab4", 1, 2], ["Bb4", 3, 1], ["C5", 4, 2], ["Bb4", 6, 1], ["Ab4", 7, 1],
    ["G4", 8, 2], ["F4", 10, 1], ["D4", 11, 1], ["B3", 12, 3]], 0.5),
  // B: from C5 downwards, a little more motion, the deceptive Ab after G is behind us
  ...phrase(20, [["C5", 0, 1.5], ["Bb4", 1.5, 0.5], ["Ab4", 2, 1], ["Eb4", 3, 1], ["F4", 4, 1], ["Ab4", 5, 1], ["C5", 6, 2],
    ["Bb4", 8, 2], ["G4", 10, 1], ["F4", 11, 1], ["Eb4", 12, 2], ["F4", 14, 1]], 0.54),
  ...phrase(24, [["Ab4", 0, 1.5], ["G4", 1.5, 0.5], ["F4", 2, 1], ["C4", 3, 1], ["D4", 4, 1], ["F4", 5, 1], ["Ab4", 6, 2],
    ["G4", 8, 1], ["F4", 9, 1], ["D4", 10, 2], ["B3", 12, 2], ["D4", 14, 1]], 0.52),
  // coda: the motif at half speed, then the tonic held
  ...phrase(28, [["G3", 0, 2], ["C4", 2, 2], ["Eb4", 4, 3.5], ["F4", 8, 2], ["Eb4", 10, 1], ["C4", 11, 3]], 0.44),
  ...phrase(32, [["G3", 0, 1], ["C4", 1, 12]], 0.38),
];

const bell = BELLS.map(([bar, name, dur, vel]) => ({beat: at(bar), dur, pitch: pitch(name), vel}));

export const SONG = validateSong({
  id: "deep/under-weight", title: "Under Weight", theme: "deep", pool: "night", moods: [], room: "cave",
  bpm: 46, beatsPerBar: BAR, key: {tonic: "C", mode: "minor"},
  form: [{name: "intro", beat: at(0), bars: 4}, {name: "A", beat: at(4), bars: 8}, {name: "A2", beat: at(12), bars: 8}, {name: "B", beat: at(20), bars: 8},
    {name: "coda", beat: at(28), bars: END_BAR - 28}],
  tracks: [
    {name: "Cello", instrument: "cello", pan: -0.1, level: 0, reverb: 0.45, notes: humanize(cello, {seed: 5301, timing: 0.03, vel: 0.1, length: 0.03, rubato: 0.06})},
    // drips: a one-beat echo that darkens and alternates sides, so each drop is heard again from another wall of the cave
    {name: "Vibraphone drips", instrument: "vibraphone", pan: 0.35, level: -9, reverb: 0.6, delay: {send: 0.45, beats: 1, feedback: 0.5},
      notes: humanize(drips(5302), {seed: 5303, timing: 0.03, vel: 0.12, length: 0.05, rubato: 0})},
    // the far bell: a 2.2 kHz low-pass and a deep reverb send put it a long way down the tunnels
    {name: "Far bell", instrument: "tubular-bells", pan: -0.4, level: -10, reverb: 0.8, filter: 2200, notes: humanize(bell, {seed: 5304, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    // the pressure: the pad stays under a low-pass that never opens past 1 kHz, darkest in the intro and the coda
    {name: "Bowed pad", instrument: "bowed-pad", pan: 0, level: -6, reverb: 0.5, filter: [[at(0), 320], [at(4), 650], [at(20), 1000], [at(28), 600], [at(END_BAR), 300]],
      notes: humanize(held(TRIAD, 0.34, RING), {seed: 5305, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
    {name: "Contrabass", instrument: "contrabass", pan: 0.05, level: -4, reverb: 0.35,
      notes: humanize(held(Object.fromEntries(Object.entries(ROOT).map(([k, v]) => [k, [v]])), 0.42, RING + BASS_RING), {seed: 5306, timing: 0.02, vel: 0.05, length: 0, rubato: 0})},
  ],
});
