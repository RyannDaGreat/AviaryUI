/**
 * Penguin Pinball audio. Every sound is synthesized with the Web Audio API: oscillators, noise buffers, filters and
 * envelopes. No audio files, no AudioWorklet (so it runs on plain http).
 *
 * Layout of this file:
 *   1. constants
 *   2. pure helpers (note math, scales, seeded RNG, pattern generation, step logic) - exported for unit tests
 *   3. synth primitives (tone, noise, fm) and instruments / drums built from them
 *   4. sound effect recipes and jingles
 *   5. music presets and the song scheduler
 *   6. createAudio(): the AudioContext graph and the public interface
 */

// ---------------------------------------------------------------------------------------------------------------
// 1. Constants
// ---------------------------------------------------------------------------------------------------------------

const A4_MIDI = 69;
const A4_HZ = 440;
const SEMITONES_PER_OCTAVE = 12;
const MIDI_OCTAVE_OFFSET = 1; // MIDI note 12 is C0, so the C of octave o is 12 * (o + 1)
const STEPS_PER_BEAT = 4; // the music grid is 16th notes

const SILENCE = 0.0001; // exponential ramps cannot reach 0, so envelopes end here (-80 dB)
const FAST_ATTACK_S = 0.002; // short enough to feel instant, long enough to avoid a click
const STOP_PAD_S = 0.03; // sources stop this long after their envelope ends
const NOISE_SECONDS = 2; // length of the looped noise buffers
const BROWN_LEAK = 1.02; // leaky integrator constant that turns white noise into brown noise
const BROWN_MAKEUP = 3.5; // brown noise is quiet after integration; this brings it back to about white-noise level
const BROWN_STEP = 0.02; // size of each white-noise sample added to the integrator

const SCHEDULER_INTERVAL_MS = 25;
const LOOKAHEAD_S = 0.15;
const LATE_RESET_S = 0.02; // a song this far behind the clock restarts its grid instead of firing a burst of stale notes
const SONG_START_DELAY_S = 0.05;
const SFX_START_DELAY_S = 0.003; // start voices slightly ahead so ramps never begin in the past
// Each sfx voice is a handful of AudioNodes that the audio thread renders in real time. Past about this many at
// once, phones glitch the whole output, so extra non-priority sfx are dropped instead of risking that.
const MAX_SFX_VOICES = 32;
const PRIORITY_CAP_FACTOR = 2; // jingles and alarms may exceed the voice cap up to this multiple (they are rare, but must not be lost)
const SFX_PITCH_JITTER = 0.04; // total width of the random pitch variation (+-2%) that stops repeats sounding robotic

const MUSIC_TRIM = 0.16; // raw synth layers sum much hotter than the sfx recipes; this puts music about 12 dB under them
const BELL_MAX_RING_S = 1.6; // a bell note rings at most this long, so long jingle notes do not smear for seconds
const FILTER_MAX_FRACTION = 0.45; // filter cutoffs are kept below this fraction of the sample rate (Nyquist is 0.5)
const DEFAULT_MASTER = 0.8;
const DEFAULT_MUSIC = 0.45; // music sits well under sfx
const DEFAULT_SFX = 1;
const VOLUME_SMOOTH_S = 0.02;
const SONG_FADE_IN_S = 0.3;
const CROSSFADE_S = 1.5;
const SONG_RELEASE_TAIL_S = 4; // longest pad release plus echo, before a retired song's nodes are disconnected
const INTENSITY_TAU_S = 1.2; // how fast the layers follow setIntensity
const FILTER_SMOOTH_S = 0.12;
const FULL_LAYER_LO = 0.3; // intensity at which the "full" drum / bass hits start to fade in
const FULL_LAYER_HI = 0.7;
const MIN_AUDIBLE_GAIN = 0.01; // layers quieter than this schedule nothing
const PAD_DIP = 0.15; // how much the pad steps back at full intensity, so arp and lead sit in front

const COMPRESSOR = { threshold: -14, knee: 12, ratio: 4, attack: 0.003, release: 0.2 };
const SOFT_CLIP_KNEE = 0.6; // |signal| below this passes unchanged; above it bends toward SOFT_CLIP_CEILING
const SOFT_CLIP_CEILING = 0.9; // the 2x oversampling filter can overshoot the curve a little, so this keeps the true peak under 1
const SOFT_CLIP_POINTS = 2049;

const DELAY_FEEDBACK = 0.38;
const DELAY_TONE_HZ = 3200;
const DELAY_MAX_S = 2;
const REVERB_SECONDS = 2.2;
const REVERB_POWER = 2.5; // decay shape of the synthetic reverb tail
const REVERB_RETURN = 0.8;
const DELAY_STEPS = 3; // echo is a dotted eighth: 3 sixteenths

const ROLL_MAX_GAIN = 0.3;
const ROLL_HOLD_S = 0.12; // roll() fades out by itself when not called for this long
const ROLL_POLL_MS = 40;
const ROLL_FADE_S = 0.04;
const ROLL_STOP_AFTER_S = 0.3;
const ROLL_MIN_HZ = 160;
const ROLL_HZ_RANGE = 800;

const JINGLE_DEFAULT_ROOT_MIDI = 60;
const DUCK_GAIN = 0.45;
const DUCK_SMOOTH_S = 0.03;
const DUCK_RELEASE_S = 0.35;

const PITCH_CLASSES = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

/** Semitone offsets of each scale from its root. */
export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  pentatonic: [0, 2, 4, 7, 9],
  wholeTone: [0, 2, 4, 6, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

// ---------------------------------------------------------------------------------------------------------------
// 2. Pure helpers
// ---------------------------------------------------------------------------------------------------------------

/**
 * Pure function. Equal-tempered frequency of a MIDI note number.
 *
 * @param {number} midi - MIDI note (69 = A4)
 * @returns {number} Hz
 *
 * @example midiToFreq(69) // 440
 * @example midiToFreq(60) // 261.6255653005986 (middle C)
 */
export function midiToFreq(midi) {
  return A4_HZ * 2 ** ((midi - A4_MIDI) / SEMITONES_PER_OCTAVE);
}

/**
 * Pure function. Playback rate that shifts pitch by the same amount as the given semitones, and back.
 *
 * @param {number} rate - frequency ratio
 * @returns {number} semitones
 *
 * @example rateToSemitones(2) // 12
 * @example rateToSemitones(1.0595) // 1.0000... (about one semitone)
 */
export function rateToSemitones(rate) {
  return SEMITONES_PER_OCTAVE * Math.log2(rate);
}

/**
 * Pure function. MIDI note of a named pitch class in an octave. Throws on an unknown name.
 *
 * @param {string} name - 'C', 'C#', 'Db', ... 'B'
 * @param {number} octave - scientific octave (C4 = middle C)
 * @returns {number} MIDI note
 *
 * @example rootMidi('A', 2) // 45
 * @example rootMidi('C', 4) // 60
 */
export function rootMidi(name, octave) {
  if (!(name in PITCH_CLASSES)) throw new Error(`Unknown root note "${name}". Use one of: ${Object.keys(PITCH_CLASSES).join(' ')}`);
  return PITCH_CLASSES[name] + SEMITONES_PER_OCTAVE * (octave + MIDI_OCTAVE_OFFSET);
}

/**
 * Pure function. MIDI note of a scale index, counting up from the root. Indexes may be negative or above one octave.
 *
 * @param {string} scaleName - key of SCALES
 * @param {number} root - MIDI note of index 0
 * @param {number} index - scale degree, 0 = root
 * @returns {number} MIDI note
 *
 * @example scaleNote('major', 60, 2) // 64
 * @example scaleNote('major', 60, 7) // 72
 * @example scaleNote('major', 60, -1) // 59
 * @example scaleNote('pentatonic', 60, 5) // 72 (a pentatonic scale has 5 notes per octave)
 */
export function scaleNote(scaleName, root, index) {
  const intervals = SCALES[scaleName];
  if (!intervals) throw new Error(`Unknown scale "${scaleName}". Use one of: ${Object.keys(SCALES).join(' ')}`);
  const size = intervals.length;
  const octave = Math.floor(index / size);
  return root + intervals[((index % size) + size) % size] + SEMITONES_PER_OCTAVE * octave;
}

/**
 * Pure function. Scale indexes of a chord built by stacking thirds (every second scale note) on a degree.
 *
 * @param {number} degree - scale index of the chord root
 * @param {number} size - number of chord tones
 * @returns {number[]}
 *
 * @example chordIndices(5) // [5, 7, 9]
 * @example chordIndices(0, 4) // [0, 2, 4, 6]
 */
export function chordIndices(degree, size = 3) {
  return Array.from({ length: size }, (_, i) => degree + 2 * i);
}

/**
 * Pure function. MIDI notes of a chord on a scale degree.
 *
 * @param {string} scaleName
 * @param {number} root - MIDI note of scale index 0
 * @param {number} degree - scale index of the chord root
 * @param {number} size - number of chord tones
 * @returns {number[]} MIDI notes, ascending
 *
 * @example chordMidis('major', 60, 4) // [67, 71, 74] (G major)
 * @example chordMidis('minor', 57, 0) // [57, 60, 64] (A minor)
 */
export function chordMidis(scaleName, root, degree, size = 3) {
  return chordIndices(degree, size).map((i) => scaleNote(scaleName, root, i));
}

/**
 * Pure function. The i-th tone of a chord when it is repeated upward octave after octave (for arpeggios).
 *
 * @param {number[]} chord - MIDI notes
 * @param {number} i - tone number, 0 = first chord note
 * @returns {number} MIDI note
 *
 * @example chordToneAt([60, 64, 67], 4) // 76 (E, one octave up)
 * @example chordToneAt([60, 64, 67], 2) // 67
 */
export function chordToneAt(chord, i) {
  return chord[i % chord.length] + SEMITONES_PER_OCTAVE * Math.floor(i / chord.length);
}

/**
 * Pure function. Moves a MIDI note to the nearest note whose pitch class is in the chord. Ties go down.
 *
 * @param {number} midi - note to adjust
 * @param {number[]} chord - MIDI notes of the chord (any octave)
 * @returns {number} MIDI note
 *
 * @example snapToChord(61, [60, 64, 67]) // 60 (C# falls to C)
 * @example snapToChord(66, [60, 64, 67]) // 67 (F# rises to G)
 * @example snapToChord(62, [60, 64, 67]) // 60 (D is equally far from C and E: the lower wins)
 */
export function snapToChord(midi, chord) {
  const classes = new Set(chord.map((m) => m % SEMITONES_PER_OCTAVE));
  for (let offset = 0; offset <= SEMITONES_PER_OCTAVE; offset++) {
    if (classes.has((((midi - offset) % SEMITONES_PER_OCTAVE) + SEMITONES_PER_OCTAVE) % SEMITONES_PER_OCTAVE)) return midi - offset;
    if (classes.has((midi + offset) % SEMITONES_PER_OCTAVE)) return midi + offset;
  }
  throw new Error('snapToChord: empty chord');
}

/**
 * Pure function. Seeded random number generator (mulberry32). Returns a function that gives numbers in [0, 1).
 *
 * @param {number} seed - integer
 * @returns {function(): number}
 *
 * @example mulberry32(1)() // 0.6270739405881613
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    // 0x6D2B79F5, 15, 7, 61, 14 are the published constants of the mulberry32 algorithm
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. Smoothstep between lo and hi: 0 below lo, 1 above hi, an S-curve between.
 *
 * @param {number} x
 * @param {number} lo
 * @param {number} hi
 * @returns {number} 0..1
 *
 * @example ramp01(0.5, 0.3, 0.7) // 0.5
 * @example ramp01(0.1, 0.3, 0.7) // 0
 */
export function ramp01(x, lo, hi) {
  const u = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return u * u * (3 - 2 * u); // smoothstep polynomial
}

/**
 * Pure function. One step of exponential smoothing toward a target.
 *
 * @param {number} current
 * @param {number} target
 * @param {number} dt - seconds since the last step
 * @param {number} tau - time constant in seconds
 * @returns {number}
 *
 * @example approach(0, 1, 1, 1) // 0.6321205588285577
 * @example approach(0.9, 0.9, 5, 1) // 0.9
 */
export function approach(current, target, dt, tau) {
  return target + (current - target) * Math.exp(-dt / tau);
}

/**
 * Pure function. Seconds per 16th-note step.
 *
 * @param {number} bpm - quarter notes per minute
 * @param {number} tempoMul - mood tempo multiplier
 * @returns {number}
 *
 * @example stepDuration(120, 1) // 0.125
 * @example stepDuration(120, 2) // 0.0625
 */
export function stepDuration(bpm, tempoMul = 1) {
  return 60 / (bpm * tempoMul) / STEPS_PER_BEAT;
}

/**
 * Pure function. Position of a song step inside the chord progression.
 *
 * @param {number} step - steps since the song started
 * @param {number} stepsPerBar
 * @param {number} bars - progression length
 * @returns {{bar: number, stepInBar: number}}
 *
 * @example songPosition(0, 16, 4) // {bar: 0, stepInBar: 0}
 * @example songPosition(37, 16, 4) // {bar: 2, stepInBar: 5}
 * @example songPosition(64, 16, 4) // {bar: 0, stepInBar: 0} (the progression loops)
 */
export function songPosition(step, stepsPerBar, bars) {
  return { bar: Math.floor(step / stepsPerBar) % bars, stepInBar: step % stepsPerBar };
}

/**
 * Pure function. Strength of a pattern character: '.' rest, 'o' ghost note, uppercase or 'X' accent, anything else normal.
 *
 * @param {string} ch
 * @returns {number} 0..1
 *
 * @example charVelocity('x') // 0.7
 * @example charVelocity('X') // 1
 * @example charVelocity('.') // 0
 */
export function charVelocity(ch) {
  if (ch === '.') return 0;
  if (ch === 'o') return 0.35;
  if (ch === ch.toUpperCase() && ch !== ch.toLowerCase()) return 1;
  return 0.7;
}

/**
 * Pure function. Picks which pattern character plays on a step. The calm pattern always plays; the full pattern's
 * extra hits fade in as intensity rises.
 *
 * @param {string} calmCh - character of the calm pattern on this step
 * @param {string} fullCh - character of the full pattern on this step
 * @param {number} level - smoothed intensity 0..1
 * @returns {{ch: string, vel: number}} vel is 0 when nothing plays
 *
 * @example pickStep('x', 'x', 0) // {ch: 'x', vel: 0.7}
 * @example pickStep('.', 'x', 0) // {ch: 'x', vel: 0} (extra hit still silent at intensity 0)
 * @example pickStep('.', 'X', 1) // {ch: 'X', vel: 1}
 */
export function pickStep(calmCh, fullCh, level) {
  if (charVelocity(calmCh) > 0) return { ch: calmCh, vel: charVelocity(calmCh) };
  return { ch: fullCh, vel: charVelocity(fullCh) * ramp01(level, FULL_LAYER_LO, FULL_LAYER_HI) };
}

/**
 * Pure function. MIDI note of a bass pattern character on a chord degree: r = root, u = octave up, 5 = fifth, 3 = third.
 *
 * @param {string} ch - pattern character (case ignored)
 * @param {string} scaleName
 * @param {number} root - MIDI note of scale index 0 in the bass octave
 * @param {number} degree - chord degree
 * @returns {number} MIDI note
 *
 * @example bassMidi('r', 'major', 36, 3) // 41 (F2)
 * @example bassMidi('u', 'major', 36, 3) // 53
 * @example bassMidi('5', 'major', 36, 0) // 43
 */
export function bassMidi(ch, scaleName, root, degree) {
  const kind = ch.toLowerCase();
  if (kind === 'r') return scaleNote(scaleName, root, degree);
  if (kind === 'u') return scaleNote(scaleName, root, degree) + SEMITONES_PER_OCTAVE;
  if (kind === '5') return scaleNote(scaleName, root, degree + 4);
  if (kind === '3') return scaleNote(scaleName, root, degree + 2);
  throw new Error(`Unknown bass pattern character "${ch}". Use . r u 5 3`);
}

/**
 * Pure function. Index into a chord's tones for the k-th played arpeggio note.
 *
 * @param {'up'|'updown'|'random'} shape
 * @param {number} k - how many notes were played before this one
 * @param {number} range - number of chord tones in the arpeggio
 * @param {function(): number} rand - random source in [0, 1)
 * @returns {number} 0..range-1
 *
 * @example [0, 1, 2, 3, 4, 5, 6, 7].map((k) => shapeIndex('up', k, 3, Math.random)) // [0, 1, 2, 0, 1, 2, 0, 1]
 * @example [0, 1, 2, 3, 4, 5, 6, 7].map((k) => shapeIndex('updown', k, 3, Math.random)) // [0, 1, 2, 1, 0, 1, 2, 1]
 */
export function shapeIndex(shape, k, range, rand) {
  if (shape === 'random') return Math.floor(rand() * range);
  if (shape === 'up') return k % range;
  if (shape === 'updown') {
    const period = Math.max(1, 2 * (range - 1));
    const p = k % period;
    return p < range ? p : period - p;
  }
  throw new Error(`Unknown arpeggio shape "${shape}". Use up, updown or random`);
}

/**
 * Pure function. Deterministic arpeggio pattern: one entry per slot, either null (rest) or a chord-tone index.
 *
 * @param {function(): number} rand - seeded random source
 * @param {{slots: number, density: number, shape: string, range: number}} options
 * @returns {(number|null)[]}
 *
 * @example generateArp(mulberry32(1), {slots: 8, density: 1, shape: 'updown', range: 3}) // [0, 1, 2, 1, 0, 1, 2, 1]
 * @example generateArp(mulberry32(1), {slots: 8, density: 0.5, shape: 'up', range: 4}) // [0, null, 1, null, null, null, 2, null]
 */
export function generateArp(rand, { slots, density, shape, range }) {
  const pattern = [];
  let played = 0;
  for (let slot = 0; slot < slots; slot++) {
    const plays = slot === 0 || rand() < density; // the first slot always plays so every bar starts on the chord
    pattern.push(plays ? shapeIndex(shape, played++, range, rand) : null);
  }
  return pattern;
}

/**
 * Pure function. Deterministic melody: one entry per step, null or {idx, len} (scale index and length in steps).
 * A random walk over the scale, denser on strong beats. Entry 0 always has a note.
 *
 * @param {function(): number} rand - seeded random source
 * @param {{steps: number, density: number, span: number}} options - span: highest scale index used
 * @returns {({idx: number, len: number}|null)[]}
 *
 * @example generateMotif(mulberry32(3), {steps: 16, density: 0.5, span: 7}).filter(Boolean).length // 6
 * @example generateMotif(mulberry32(3), {steps: 16, density: 0, span: 7})[0] !== null // true
 */
export function generateMotif(rand, { steps, density, span }) {
  const WALK = [-2, -1, -1, 0, 1, 1, 2]; // mostly stepwise motion, occasional leap
  const OFFBEAT_CHANCE = 0.15; // chance of a syncopated note on an odd step
  const STRONG_BOOST = 0.3; // extra chance on quarter-note beats
  const MAX_LEN = 4;
  const notes = [];
  let idx = Math.floor(span / 2);
  for (let step = 0; step < steps; step++) {
    const onGrid = step % 2 === 0;
    const chance = onGrid ? density + (step % STEPS_PER_BEAT === 0 ? STRONG_BOOST : 0) : OFFBEAT_CHANCE * density;
    if (step === 0 || rand() < chance) {
      idx = Math.min(span, Math.max(0, idx + WALK[Math.floor(rand() * WALK.length)]));
      notes.push({ step, idx });
    }
  }
  const motif = Array(steps).fill(null);
  notes.forEach((n, i) => {
    const next = i + 1 < notes.length ? notes[i + 1].step : steps;
    motif[n.step] = { idx: n.idx, len: Math.min(MAX_LEN, next - n.step) };
  });
  return motif;
}

/**
 * Pure function. Curve for a soft clipper: identity up to SOFT_CLIP_KNEE, then bends smoothly toward SOFT_CLIP_CEILING.
 * Input outside [-1, 1] is held at the end value by the WaveShaperNode, so the output stays near 0.86 (about 0.9 after oversampling).
 *
 * @param {number} points - number of curve samples (odd, so 0 maps to 0)
 * @returns {Float32Array} samples for inputs evenly spaced from -1 to 1
 *
 * @example softClipCurve(3) // Float32Array [-0.861, 0, 0.861]
 * @example softClipCurve(5)[3] // 0.5 (below the knee, unchanged)
 */
export function softClipCurve(points = SOFT_CLIP_POINTS) {
  const room = SOFT_CLIP_CEILING - SOFT_CLIP_KNEE;
  return Float32Array.from({ length: points }, (_, i) => {
    const x = (2 * i) / (points - 1) - 1;
    const a = Math.abs(x);
    const y = a <= SOFT_CLIP_KNEE ? a : SOFT_CLIP_KNEE + room * Math.tanh((a - SOFT_CLIP_KNEE) / room);
    return Math.sign(x) * y;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// 3. Synth primitives
// ---------------------------------------------------------------------------------------------------------------
// A "scope" groups every node of one sound: {ctx, out, live, nodes, end, stats}. When the last source of the scope
// ends, all its nodes are disconnected, so nothing accumulates however long the page runs.

/**
 * Command. Applies a frequency-like spec to an AudioParam: a number is a fixed value, an array of [seconds, value]
 * points glides exponentially through them.
 *
 * @param {AudioParam} param
 * @param {number} t - start time
 * @param {number|Array<[number, number]>} spec
 */
function automate(param, t, spec) {
  if (typeof spec === 'number') return void param.setValueAtTime(spec, t);
  param.setValueAtTime(spec[0][1], t + spec[0][0]);
  for (const [dt, value] of spec.slice(1)) param.exponentialRampToValueAtTime(value, t + dt);
}

/**
 * Command. Registers a node in the scope and returns it.
 *
 * @param {object} s - scope
 * @param {AudioNode} node
 * @returns {AudioNode}
 */
function own(s, node) {
  s.nodes.push(node);
  return node;
}

/**
 * Command. Starts a source in the scope and arranges the disconnect of all scope nodes after the last source ends.
 *
 * @param {object} s - scope
 * @param {AudioScheduledSourceNode} src
 * @param {number} t - start time
 * @param {number} end - stop time
 * @param {number} [offset] - buffer offset for buffer sources
 */
function run(s, src, t, end, offset) {
  own(s, src);
  s.live++;
  s.stats.liveSources++;
  src.onended = () => {
    s.stats.liveSources--;
    if (--s.live === 0) s.nodes.forEach((n) => n.disconnect());
  };
  if (offset === undefined) src.start(t);
  else src.start(t, offset);
  src.stop(end);
  s.end = Math.max(s.end, end);
}

/**
 * Command. Creates an envelope gain (instant attack ramp, exponential decay to silence) connected to the scope output.
 *
 * @param {object} s - scope
 * @param {number} t - start
 * @param {number} dur - seconds until silence
 * @param {number} peak - peak gain
 * @param {number} a - attack seconds
 * @returns {GainNode}
 */
function envelope(s, t, dur, peak, a) {
  const g = own(s, s.ctx.createGain());
  g.gain.setValueAtTime(SILENCE, t);
  g.gain.linearRampToValueAtTime(Math.max(peak, SILENCE), t + a);
  g.gain.exponentialRampToValueAtTime(SILENCE, t + Math.max(dur, a + FAST_ATTACK_S));
  g.connect(s.out);
  return g;
}

/**
 * Pure function. Caps a frequency spec (number or [seconds, Hz] points) at a maximum, so filter cutoffs stay legal.
 *
 * @param {number|Array<[number, number]>} spec
 * @param {number} maxHz
 * @returns {number|Array<[number, number]>}
 *
 * @example clampHz(30000, 20000) // 20000
 * @example clampHz([[0, 500], [0.1, 30000]], 20000) // [[0, 500], [0.1, 20000]]
 */
export function clampHz(spec, maxHz) {
  if (typeof spec === 'number') return Math.min(spec, maxHz);
  return spec.map(([dt, f]) => [dt, Math.min(f, maxHz)]);
}

/**
 * Command. Creates a biquad filter whose frequency follows a spec (see automate), feeding `next`.
 *
 * @param {object} s - scope
 * @param {number} t - start
 * @param {{type: string, f: number|Array, q?: number}} spec
 * @param {AudioNode} next
 * @returns {BiquadFilterNode}
 */
function filterTo(s, t, spec, next) {
  const f = own(s, s.ctx.createBiquadFilter());
  f.type = spec.type;
  f.Q.value = spec.q ?? 1;
  automate(f.frequency, t, clampHz(spec.f, FILTER_MAX_FRACTION * s.ctx.sampleRate));
  f.connect(next);
  return f;
}

/**
 * Command. One oscillator through an optional filter and an envelope.
 *
 * @param {object} s - scope
 * @param {object} o
 * @param {string} [o.type] - oscillator wave
 * @param {number|Array} o.f - frequency (Hz) or [seconds, Hz] glide points
 * @param {number} o.t - start time
 * @param {number} o.dur - seconds until silence
 * @param {number} [o.peak] - peak gain
 * @param {number} [o.a] - attack seconds
 * @param {object} [o.filter] - {type, f, q}
 * @param {number} [o.detune] - cents
 * @param {{rate: number, cents: number}} [o.vibrato]
 */
function tone(s, { type = 'sine', f, t, dur, peak = 1, a = FAST_ATTACK_S, filter = null, detune = 0, vibrato = null }) {
  const osc = s.ctx.createOscillator();
  osc.type = type;
  automate(osc.frequency, t, f);
  osc.detune.value = detune;
  const env = envelope(s, t, dur, peak, a);
  osc.connect(filter ? filterTo(s, t, filter, env) : env);
  const end = t + dur + STOP_PAD_S;
  if (vibrato) {
    const lfo = s.ctx.createOscillator();
    lfo.frequency.value = vibrato.rate;
    const depth = own(s, s.ctx.createGain());
    depth.gain.value = vibrato.cents;
    lfo.connect(depth);
    depth.connect(osc.detune);
    run(s, lfo, t, end);
  }
  run(s, osc, t, end);
}

/**
 * Command. Filtered noise burst with an envelope. A fresh random start offset in the looped buffer keeps repeats from
 * sounding identical.
 *
 * @param {object} s - scope
 * @param {object} o
 * @param {'white'|'brown'} [o.color]
 * @param {number} o.t - start time
 * @param {number} o.dur - seconds until silence
 * @param {number} [o.peak]
 * @param {number} [o.a] - attack seconds
 * @param {object} [o.filter] - {type, f, q}
 */
function noise(s, { color = 'white', t, dur, peak = 1, a = 0.001, filter = null }) {
  const src = s.ctx.createBufferSource();
  src.buffer = noiseBuffer(s.ctx, color);
  src.loop = true;
  const env = envelope(s, t, dur, peak, a);
  src.connect(filter ? filterTo(s, t, filter, env) : env);
  run(s, src, t, t + dur + STOP_PAD_S, Math.random() * NOISE_SECONDS);
}

/**
 * Command. Two-operator FM voice (sine carrier, sine modulator) for bells and metal. The modulation index decays, so
 * the attack is bright and the tail is pure.
 *
 * @param {object} s - scope
 * @param {object} o
 * @param {number} o.f - carrier Hz
 * @param {number} [o.ratio] - modulator frequency / carrier frequency (non-integer = inharmonic = metallic)
 * @param {number} [o.index] - starting modulation index
 * @param {number} o.t - start time
 * @param {number} o.dur - seconds until silence
 * @param {number} [o.peak]
 */
function fm(s, { f, ratio = 3.5, index = 2.5, t, dur, peak = 1 }) {
  const INDEX_END_FRACTION = 0.08; // how much of the starting index is left at the end of the note
  const carrier = s.ctx.createOscillator();
  carrier.frequency.value = f;
  const mod = s.ctx.createOscillator();
  mod.frequency.value = f * ratio;
  const depth = own(s, s.ctx.createGain());
  depth.gain.setValueAtTime(index * f * ratio, t);
  depth.gain.exponentialRampToValueAtTime(index * f * ratio * INDEX_END_FRACTION, t + dur);
  mod.connect(depth);
  depth.connect(carrier.frequency);
  carrier.connect(envelope(s, t, dur, peak, FAST_ATTACK_S));
  const end = t + dur + STOP_PAD_S;
  run(s, mod, t, end);
  run(s, carrier, t, end);
}

const noiseCache = new WeakMap();

/**
 * Query. Returns the cached noise buffer of a context, creating it on first use.
 *
 * @param {BaseAudioContext} ctx
 * @param {'white'|'brown'} color
 * @returns {AudioBuffer}
 */
function noiseBuffer(ctx, color) {
  if (!noiseCache.has(ctx)) noiseCache.set(ctx, {});
  const cache = noiseCache.get(ctx);
  if (!cache[color]) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + BROWN_STEP * white) / BROWN_LEAK;
      data[i] = color === 'brown' ? last * BROWN_MAKEUP : white;
    }
    cache[color] = buffer;
  }
  return cache[color];
}

// ---- instruments: (scope, {f, t, dur, peak, ...layer options}) ----

const INSTRUMENTS = {
  /** Command. Plucked string: a quick filter sweep over a triangle or saw. */
  pluck(s, { f, t, dur, peak, wave = 'triangle', bright = 6 }) {
    tone(s, { type: wave, f, t, dur, peak, a: 0.003, filter: { type: 'lowpass', f: [[0, f * bright], [dur * 0.8, f * 1.2]], q: 2 } });
  },
  /** Command. FM bell with a soft octave partial. */
  bell(s, { f, t, dur, peak }) {
    fm(s, { f, ratio: 3.5, index: 2.2, t, dur: Math.min(dur * 2, BELL_MAX_RING_S), peak });
    tone(s, { f: f * 2.01, t, dur: dur, peak: peak * 0.25 });
  },
  /** Command. Detuned saw pair through a lowpass that opens on the attack. */
  brass(s, { f, t, dur, peak }) {
    const filter = { type: 'lowpass', f: [[0, f * 2], [0.06, f * 6], [dur, f * 2.5]], q: 1 };
    tone(s, { type: 'sawtooth', f, t, dur, peak: peak * 0.6, a: 0.025, filter, detune: -9 });
    tone(s, { type: 'sawtooth', f, t, dur, peak: peak * 0.6, a: 0.025, filter, detune: 9 });
  },
  /** Command. Nasal reed with vibrato (fairground calliope). */
  calliope(s, { f, t, dur, peak }) {
    const filter = { type: 'bandpass', f: 1700, q: 0.7 };
    const vibrato = { rate: 5.5, cents: 18 };
    tone(s, { type: 'sawtooth', f, t, dur, peak: peak * 3, a: 0.01, filter, vibrato });
    tone(s, { type: 'square', f: f * 2, t, dur, peak: peak * 0.5, a: 0.01, filter, detune: 7 });
  },
  /** Command. Short upward chirp, like a bubble. */
  bubble(s, { f, t, dur, peak }) {
    tone(s, { f: [[0, f], [dur * 0.5, f * 1.9]], t, dur, peak, a: 0.004 });
  },
  /** Command. Bass: a filtered wave plus a sine on the same pitch. */
  bass(s, { f, t, dur, peak, wave = 'sawtooth', cutoff = 500 }) {
    tone(s, { type: wave, f, t, dur, peak: peak * 0.8, a: 0.006, filter: { type: 'lowpass', f: [[0, cutoff * 3], [dur, cutoff * 0.6]], q: 3 } });
    tone(s, { f, t, dur, peak: peak * 0.6, a: 0.006 });
  },
};

/**
 * Command. Sustained chord: two detuned oscillators per note through one lowpass, with slow attack and release.
 *
 * @param {object} s - scope
 * @param {object} o - {freqs, t, dur, peak, wave, detune, cutoff, attack, release, sub}
 */
function padChord(s, { freqs, t, dur, peak, wave, detune, cutoff, attack, release, sub }) {
  const env = own(s, s.ctx.createGain());
  env.gain.setValueAtTime(SILENCE, t);
  env.gain.linearRampToValueAtTime(peak, t + attack);
  env.gain.setValueAtTime(peak, t + dur);
  env.gain.exponentialRampToValueAtTime(SILENCE, t + dur + release);
  env.connect(s.out);
  const filter = filterTo(s, t, { type: 'lowpass', f: cutoff, q: 0.7 }, env);
  const end = t + dur + release + STOP_PAD_S;
  const voices = freqs.flatMap((f) => [[f, -detune], [f, detune]]);
  if (sub) voices.push([freqs[0] / 2, 0]);
  for (const [f, cents] of voices) {
    const osc = s.ctx.createOscillator();
    osc.type = sub && f === freqs[0] / 2 ? 'sine' : wave;
    osc.frequency.value = f;
    osc.detune.value = cents;
    osc.connect(filter);
    run(s, osc, t, end);
  }
}

const DRUM_VOICINGS = {
  electro: { kickF0: 160, kickF1: 48, kickDecay: 0.28, kickClick: 0.35, snareTone: 190, snareHz: 2200, snareDecay: 0.16, hatHz: 7500, hatDecay: 0.045, openDecay: 0.24, clapHz: 1500, percF0: 900, percF1: 700, percDecay: 0.07 },
  soft: { kickF0: 110, kickF1: 42, kickDecay: 0.35, kickClick: 0.08, snareTone: 170, snareHz: 1500, snareDecay: 0.14, hatHz: 6000, hatDecay: 0.04, openDecay: 0.18, clapHz: 1200, percF0: 1500, percF1: 900, percDecay: 0.09 },
  hard: { kickF0: 190, kickF1: 50, kickDecay: 0.22, kickClick: 0.6, snareTone: 220, snareHz: 2800, snareDecay: 0.2, hatHz: 8500, hatDecay: 0.035, openDecay: 0.16, clapHz: 1800, percF0: 1000, percF1: 800, percDecay: 0.06 },
  tom: { kickF0: 95, kickF1: 46, kickDecay: 0.6, kickClick: 0.02, snareTone: 150, snareHz: 900, snareDecay: 0.3, hatHz: 5000, hatDecay: 0.05, openDecay: 0.3, clapHz: 900, percF0: 700, percF1: 520, percDecay: 0.1 },
  wood: { kickF0: 120, kickF1: 60, kickDecay: 0.2, kickClick: 0.1, snareTone: 300, snareHz: 2500, snareDecay: 0.08, hatHz: 6500, hatDecay: 0.03, openDecay: 0.14, clapHz: 2000, percF0: 1250, percF1: 1000, percDecay: 0.05 },
  gated: { kickF0: 150, kickF1: 45, kickDecay: 0.3, kickClick: 0.4, snareTone: 200, snareHz: 1800, snareDecay: 0.3, hatHz: 8000, hatDecay: 0.04, openDecay: 0.2, clapHz: 1400, percF0: 800, percF1: 600, percDecay: 0.08 },
};

const DRUMS = {
  /** Command. Kick: pitch-dropping sine plus a click. */
  kick(s, { t, v, d }) {
    tone(s, { f: [[0, d.kickF0], [d.kickDecay * 0.35, d.kickF1]], t, dur: d.kickDecay, peak: v });
    if (d.kickClick > 0) noise(s, { t, dur: 0.012, peak: v * d.kickClick, filter: { type: 'bandpass', f: 3000, q: 1 } });
  },
  /** Command. Snare: band-passed noise plus a short tone. */
  snare(s, { t, v, d }) {
    noise(s, { t, dur: d.snareDecay, peak: v * 0.75, filter: { type: 'bandpass', f: d.snareHz, q: 0.8 } });
    tone(s, { type: 'triangle', f: [[0, d.snareTone * 1.3], [0.08, d.snareTone]], t, dur: 0.1, peak: v * 0.5 });
  },
  /** Command. Closed hat. */
  hat(s, { t, v, d }) {
    noise(s, { t, dur: d.hatDecay, peak: v * 0.3, filter: { type: 'highpass', f: d.hatHz, q: 0.7 } });
  },
  /** Command. Open hat. */
  open(s, { t, v, d }) {
    noise(s, { t, dur: d.openDecay, peak: v * 0.28, a: 0.003, filter: { type: 'highpass', f: d.hatHz * 0.8, q: 0.7 } });
  },
  /** Command. Clap: three quick noise bursts and a tail. */
  clap(s, { t, v, d }) {
    const CLAP_SPACING_S = 0.011;
    for (let i = 0; i < 3; i++) noise(s, { t: t + i * CLAP_SPACING_S, dur: 0.02, peak: v * 0.5, filter: { type: 'bandpass', f: d.clapHz, q: 1.2 } });
    noise(s, { t: t + 3 * CLAP_SPACING_S, dur: 0.12, peak: v * 0.35, filter: { type: 'bandpass', f: d.clapHz, q: 1.2 } });
  },
  /** Command. Wood / tom style percussion. */
  perc(s, { t, v, d }) {
    tone(s, { f: [[0, d.percF0], [d.percDecay * 0.6, d.percF1]], t, dur: d.percDecay, peak: v * 0.55 });
    noise(s, { t, dur: 0.008, peak: v * 0.2, filter: { type: 'highpass', f: 3000, q: 1 } });
  },
};

// ---------------------------------------------------------------------------------------------------------------
// 4. Sound effects and jingles
// ---------------------------------------------------------------------------------------------------------------

/**
 * Pure function. Band-pass filter spec for the synth primitives.
 *
 * @param {number|Array} f - centre Hz or [seconds, Hz] glide points
 * @param {number} q - resonance
 * @returns {{type: string, f: number|Array, q: number}}
 *
 * @example BP(1500, 2) // {type: 'bandpass', f: 1500, q: 2}
 */
const BP = (f, q = 1) => ({ type: 'bandpass', f, q });
/**
 * Pure function. Low-pass filter spec for the synth primitives.
 *
 * @param {number|Array} f - cutoff Hz or [seconds, Hz] glide points
 * @param {number} q - resonance
 * @returns {{type: string, f: number|Array, q: number}}
 *
 * @example LP(900) // {type: 'lowpass', f: 900, q: 1}
 */
const LP = (f, q = 1) => ({ type: 'lowpass', f, q });
/**
 * Pure function. High-pass filter spec for the synth primitives.
 *
 * @param {number|Array} f - cutoff Hz or [seconds, Hz] glide points
 * @param {number} q - resonance
 * @returns {{type: string, f: number|Array, q: number}}
 *
 * @example HP(3000) // {type: 'highpass', f: 3000, q: 1}
 */
const HP = (f, q = 1) => ({ type: 'highpass', f, q });

/** Jingle definitions: notes are [beat, scale index, beats long]; voices are [instrument, semitone shift, gain]. */
const JINGLES = {
  modeStart: { scale: 'major', bpm: 150, octave: 4, voices: [['brass', 0, 0.5], ['bell', 12, 0.3]], flourish: 'riser',
    notes: [[0, 0, 0.5], [0.5, 2, 0.5], [1, 4, 0.5], [1.5, 7, 1.5]] },
  modeEnd: { scale: 'major', bpm: 120, octave: 4, voices: [['bell', 0, 0.45]], flourish: null,
    notes: [[0, 4, 0.5], [0.5, 2, 0.5], [1, 0, 1.5]] },
  modeWin: { scale: 'major', bpm: 140, octave: 4, voices: [['brass', 0, 0.5], ['bell', 12, 0.3]], flourish: 'coins',
    notes: [[0, 0, 0.3], [0.33, 2, 0.3], [0.66, 4, 0.3], [1, 7, 0.4], [1.5, 4, 0.3], [1.8, 7, 1.4]] },
  missionComplete: { scale: 'major', bpm: 150, octave: 4, voices: [['pluck', 0, 0.55], ['bell', 12, 0.3]], flourish: null,
    notes: [[0, 0, 0.25], [0.25, 2, 0.25], [0.5, 4, 0.25], [0.75, 7, 0.5], [1.25, 9, 0.25], [1.5, 11, 1]] },
  jackpot: { scale: 'major', bpm: 150, octave: 4, voices: [['brass', 0, 0.55], ['bell', 12, 0.35]], flourish: 'coins',
    notes: [[0, 4, 0.2], [0.2, 7, 0.2], [0.4, 9, 0.2], [0.6, 11, 0.2], [0.8, 14, 1.6], [0.8, 9, 1.6], [0.8, 7, 1.6]] },
  extraBall: { scale: 'major', bpm: 170, octave: 4, voices: [['pluck', 0, 0.55], ['bell', 12, 0.3]], flourish: null,
    notes: [[0, 0, 0.3], [0.3, 2, 0.3], [0.6, 4, 0.3], [0.9, 7, 0.3], [1.2, 9, 0.3], [1.5, 11, 0.3], [1.8, 14, 1]] },
  multiball: { scale: 'harmonicMinor', bpm: 160, octave: 4, voices: [['brass', 0, 0.5], ['pluck', 12, 0.3]], flourish: 'siren',
    notes: [[0, 0, 0.25], [0.25, 2, 0.25], [0.5, 4, 0.25], [0.75, 7, 0.25], [1, 9, 0.25], [1.25, 11, 0.25], [1.5, 14, 1.5]] },
  gameOver: { scale: 'minor', bpm: 80, octave: 4, voices: [['bell', 0, 0.5], ['bass', -12, 0.5]], flourish: 'thud',
    notes: [[0, 7, 0.5], [0.5, 5, 0.5], [1, 4, 0.5], [1.5, 0, 2]] },
  highScore: { scale: 'major', bpm: 160, octave: 4, voices: [['brass', 0, 0.45], ['bell', 12, 0.4]], flourish: 'coins',
    notes: [[0, 0, 0.3], [0.3, 4, 0.3], [0.6, 7, 0.3], [0.9, 11, 0.3], [1.2, 9, 0.3], [1.5, 11, 0.3], [1.8, 14, 0.3], [2.1, 18, 1.4]] },
};

export const STINGER_NAMES = Object.keys(JINGLES);

/**
 * Pure function. Notes of a jingle in a key: start time and length in seconds, MIDI note.
 *
 * @param {string} name - key of JINGLES
 * @param {number} root - MIDI note of the jingle's scale root
 * @returns {{t: number, midi: number, dur: number}[]}
 *
 * @example jingleNotes('modeEnd', 60)[0] // {t: 0, midi: 67, dur: 0.25}
 * @example jingleNotes('modeEnd', 60).length // 3
 */
export function jingleNotes(name, root) {
  const j = JINGLES[name];
  if (!j) throw new Error(`Unknown jingle "${name}". Use one of: ${STINGER_NAMES.join(' ')}`);
  const beat = 60 / j.bpm;
  return j.notes.map(([b, idx, len]) => ({ t: b * beat, midi: scaleNote(j.scale, root, idx), dur: len * beat }));
}

const FLOURISHES = {
  /** Command. Random high coin-like blips. */
  coins(s, t) {
    const COIN_COUNT = 14;
    const COIN_SPAN_S = 1.3;
    for (let i = 0; i < COIN_COUNT; i++) {
      const f = 2400 + Math.random() * 2800;
      fm(s, { f, ratio: 2.76, index: 1.2, t: t + 0.15 + Math.random() * COIN_SPAN_S, dur: 0.18, peak: 0.07 });
    }
  },
  /** Command. Two rising alarm sweeps. */
  siren(s, t) {
    for (const start of [0, 0.5]) tone(s, { type: 'sawtooth', f: [[0, 300], [0.45, 900]], t: t + start, dur: 0.48, peak: 0.16, a: 0.02, filter: LP(2200) });
  },
  /** Command. Noise riser. */
  riser(s, t) {
    noise(s, { t, dur: 0.6, peak: 0.25, a: 0.3, filter: BP([[0, 400], [0.55, 4200]], 1.5) });
  },
  /** Command. Deep drop. */
  thud(s, t) {
    tone(s, { f: [[0, 70], [0.8, 38]], t, dur: 0.9, peak: 0.6 });
  },
};

/**
 * Command. Plays a jingle into a scope: every voice plays every note, then the flourish.
 *
 * @param {object} s - scope
 * @param {string} name - key of JINGLES
 * @param {number} t - start time
 * @param {number} root - MIDI note of the scale root
 */
function playJingle(s, name, t, root) {
  const j = JINGLES[name];
  const notes = jingleNotes(name, root + SEMITONES_PER_OCTAVE * (j.octave - 4));
  for (const [inst, shift, gain] of j.voices) {
    for (const n of notes) INSTRUMENTS[inst](s, { f: midiToFreq(n.midi + shift), t: t + n.t, dur: n.dur * 1.2 + 0.1, peak: gain });
  }
  if (j.flourish) FLOURISHES[j.flourish](s, t);
}

/** Sound effect recipes: (scope, startTime, rate). `r` multiplies every frequency. */
const SFX = {
  /** Command. Thump plus click of the flipper firing. */
  flipperUp(s, t, r) {
    tone(s, { f: [[0, 150 * r], [0.1, 55 * r]], t, dur: 0.16, peak: 0.9 });
    noise(s, { t, dur: 0.03, peak: 0.5, filter: BP(3200 * r, 1.2) });
    tone(s, { type: 'square', f: [[0, 1800 * r], [0.015, 900 * r]], t, dur: 0.02, peak: 0.15 });
  },
  /** Command. Softer thump of the flipper dropping. */
  flipperDown(s, t, r) {
    tone(s, { f: [[0, 110 * r], [0.08, 60 * r]], t, dur: 0.11, peak: 0.45 });
    noise(s, { t, dur: 0.02, peak: 0.22, filter: BP(2200 * r, 1.2) });
  },
  /** Command. Bright rubbery boing and pop; pitch follows rate. */
  bumper(s, t, r) {
    tone(s, { type: 'triangle', f: [[0, 230 * r], [0.04, 760 * r], [0.2, 330 * r]], t, dur: 0.22, peak: 0.75 });
    tone(s, { type: 'square', f: [[0, 460 * r], [0.04, 1500 * r], [0.12, 700 * r]], t, dur: 0.13, peak: 0.12, filter: LP(3000) });
    noise(s, { t, dur: 0.025, peak: 0.35, filter: HP(2500) });
  },
  /** Command. Sharp snap of the slingshot. */
  sling(s, t, r) {
    noise(s, { t, dur: 0.045, peak: 0.8, filter: HP(3800 * r) });
    tone(s, { type: 'square', f: [[0, 950 * r], [0.05, 300 * r]], t, dur: 0.06, peak: 0.3, filter: LP(3500) });
    tone(s, { f: [[0, 200 * r], [0.07, 100 * r]], t, dur: 0.09, peak: 0.55 });
  },
  /** Command. Wood and metal knock of a standup target. */
  target(s, t, r) {
    tone(s, { f: [[0, 520 * r], [0.07, 380 * r]], t, dur: 0.1, peak: 0.6 });
    fm(s, { f: 800 * r, ratio: 2.7, index: 1.4, t, dur: 0.07, peak: 0.2 });
    noise(s, { t, dur: 0.02, peak: 0.35, filter: BP(1800, 1) });
  },
  /** Command. Clack and slide of a drop target going down. */
  dropTarget(s, t, r) {
    noise(s, { t, dur: 0.025, peak: 0.6, filter: BP(2500 * r, 1) });
    tone(s, { f: [[0, 320 * r], [0.05, 200 * r]], t, dur: 0.07, peak: 0.5 });
    noise(s, { t: t + 0.03, dur: 0.17, peak: 0.2, a: 0.02, filter: BP([[0, 1400 * r], [0.15, 400 * r]], 2) });
  },
  /** Command. Rising mechanical sweep, ratchet ticks and a final clack. */
  dropReset(s, t, r) {
    tone(s, { type: 'sawtooth', f: [[0, 120 * r], [0.32, 480 * r]], t, dur: 0.36, peak: 0.28, a: 0.04, filter: LP(900) });
    for (let i = 0; i < 6; i++) noise(s, { t: t + i * 0.055, dur: 0.012, peak: 0.3, filter: BP(2400 + i * 200, 2) });
    noise(s, { t: t + 0.35, dur: 0.04, peak: 0.6, filter: BP(2000 * r, 1) });
    tone(s, { f: [[0, 260 * r], [0.06, 160 * r]], t: t + 0.35, dur: 0.08, peak: 0.5 });
  },
  /** Command. One ratchet tick of the spinner. */
  spinner(s, t, r) {
    noise(s, { t, dur: 0.012, peak: 0.45, filter: BP(4500 * r, 3) });
    tone(s, { type: 'square', f: [[0, 1400 * r], [0.02, 1000 * r]], t, dur: 0.025, peak: 0.1 });
  },
  /** Command. Small rising chirp. */
  rollover(s, t, r) {
    tone(s, { f: [[0, 1200 * r], [0.06, 1900 * r]], t, dur: 0.09, peak: 0.4 });
    tone(s, { type: 'triangle', f: [[0, 2400 * r], [0.06, 3800 * r]], t, dur: 0.07, peak: 0.1 });
  },
  /** Command. Hollow thunk of the ball dropping in a saucer. */
  saucerEnter(s, t, r) {
    tone(s, { f: [[0, 190 * r], [0.2, 70 * r]], t, dur: 0.26, peak: 0.8 });
    noise(s, { t, dur: 0.12, peak: 0.35, filter: LP(600) });
    noise(s, { t, dur: 0.25, peak: 0.15, filter: BP(320 * r, 8) });
  },
  /** Command. Punchy whoosh and thump of the saucer ejecting. */
  saucerKick(s, t, r) {
    noise(s, { t, dur: 0.28, peak: 0.45, a: 0.04, filter: BP([[0, 400], [0.25, 3000]], 1.2) });
    tone(s, { f: [[0, 130 * r], [0.15, 45 * r]], t: t + 0.05, dur: 0.22, peak: 0.95 });
    noise(s, { t: t + 0.05, dur: 0.02, peak: 0.5, filter: BP(2400, 1) });
  },
  /** Command. Soft spring creak while the plunger is pulled. */
  plungerPull(s, t, r) {
    const creak = [[0, 200], [0.05, 235], [0.1, 190], [0.15, 262], [0.2, 212], [0.3, 310]].map(([dt, f]) => [dt, f * r]);
    tone(s, { type: 'sawtooth', f: creak, t, dur: 0.35, peak: 0.22, a: 0.02, filter: BP(900, 6) });
    noise(s, { t, dur: 0.3, peak: 0.07, a: 0.05, filter: BP(2500, 3) });
  },
  /** Command. Strong thwack and whoosh of the plunger launch. */
  launch(s, t, r) {
    noise(s, { t, dur: 0.05, peak: 1, filter: BP(1500 * r, 0.9) });
    tone(s, { f: [[0, 220 * r], [0.15, 60 * r]], t, dur: 0.2, peak: 0.9 });
    noise(s, { t: t + 0.02, dur: 0.45, peak: 0.4, a: 0.05, filter: BP([[0, 300], [0.4, 2600]], 1) });
  },
  /** Command. Metal-wire click of the ball hitting a wall or guide. */
  wall(s, t, r) {
    noise(s, { t, dur: 0.02, peak: 0.5, filter: BP(5000 * r, 2) });
    fm(s, { f: 2200 * r, ratio: 3.5, index: 1.2, t, dur: 0.09, peak: 0.22 });
    tone(s, { type: 'triangle', f: 1400 * r, t, dur: 0.04, peak: 0.12 });
  },
  /** Command. Dull thud of a rubber post. */
  rubber(s, t, r) {
    tone(s, { f: [[0, 130 * r], [0.07, 70 * r]], t, dur: 0.1, peak: 0.7 });
    noise(s, { t, dur: 0.05, peak: 0.25, filter: LP(500) });
  },
  /** Command. Rising whoosh with a metal rattle. */
  rampEnter(s, t, r) {
    noise(s, { t, dur: 0.55, peak: 0.45, a: 0.12, filter: BP([[0, 300 * r], [0.5, 2400 * r]], 1) });
    tone(s, { f: [[0, 150 * r], [0.5, 420 * r]], t, dur: 0.55, peak: 0.25, a: 0.1 });
    for (let i = 0; i < 10; i++) noise(s, { t: t + 0.05 + i * (0.075 - i * 0.004), dur: 0.015, peak: 0.25, filter: HP(3000) });
  },
  /** Command. Landing clank at the end of a ramp. */
  rampExit(s, t, r) {
    fm(s, { f: 600 * r, ratio: 2.4, index: 1.8, t, dur: 0.28, peak: 0.4 });
    noise(s, { t, dur: 0.06, peak: 0.5, filter: BP(2000, 1) });
    tone(s, { f: [[0, 120 * r], [0.1, 50 * r]], t, dur: 0.14, peak: 0.7 });
  },
  /** Command. Hum burst of a magnet. */
  magnet(s, t, r) {
    for (const [f, cents] of [[110, -6], [110, 6], [165, 0]]) {
      tone(s, { type: 'sawtooth', f: f * r, t, dur: 0.55, peak: 0.16, a: 0.04, filter: LP(520, 2), detune: cents });
    }
    tone(s, { f: 55 * r, t, dur: 0.55, peak: 0.4, a: 0.04 });
  },
  /** Command. Light flap of a wire gate. */
  gate(s, t, r) {
    noise(s, { t, dur: 0.03, peak: 0.3, filter: BP(2800, 1.5) });
    tone(s, { type: 'triangle', f: [[0, 700 * r], [0.05, 500 * r]], t, dur: 0.06, peak: 0.16 });
  },
  /** Command. Descending sad tone and a drain gurgle. */
  ballLost(s, t, r) {
    tone(s, { type: 'triangle', f: [[0, 440 * r], [0.25, 370 * r], [0.5, 311 * r], [1, 220 * r]], t, dur: 1.1, peak: 0.45, a: 0.01, vibrato: { rate: 5, cents: 12 } });
    noise(s, { color: 'brown', t: t + 0.2, dur: 1.1, peak: 0.5, a: 0.1, filter: LP([[0, 700], [1, 150]], 2) });
    for (const [dt, f] of [[0.5, 300], [0.68, 240], [0.86, 360], [1.02, 190]]) tone(s, { f: [[0, f], [0.07, f * 1.6]], t: t + dt, dur: 0.1, peak: 0.2 });
  },
  /** Command. Bright rising double blip. */
  ballSave(s, t, r) {
    tone(s, { type: 'triangle', f: [[0, 880 * r], [0.08, 1320 * r]], t, dur: 0.1, peak: 0.5 });
    tone(s, { type: 'triangle', f: [[0, 1175 * r], [0.1, 1760 * r]], t: t + 0.12, dur: 0.14, peak: 0.5 });
    tone(s, { type: 'sine', f: 3520 * r, t: t + 0.12, dur: 0.14, peak: 0.1 });
  },
  /** Command. Cheerful arpeggio jingle. */
  extraBall: (s, t, r) => playJingle(s, 'extraBall', t, JINGLE_DEFAULT_ROOT_MIDI + rateToSemitones(r)),
  /** Command. Big fanfare jingle with coin shimmer. */
  jackpot: (s, t, r) => playJingle(s, 'jackpot', t, JINGLE_DEFAULT_ROOT_MIDI + rateToSemitones(r)),
  /** Command. Ascending alarm-like triumphant jingle. */
  multiball: (s, t, r) => playJingle(s, 'multiball', t, JINGLE_DEFAULT_ROOT_MIDI + rateToSemitones(r)),
  /** Command. Rising four-note jingle with a noise riser. */
  modeStart: (s, t, r) => playJingle(s, 'modeStart', t, JINGLE_DEFAULT_ROOT_MIDI + rateToSemitones(r)),
  /** Command. Falling three-note jingle. */
  modeEnd: (s, t, r) => playJingle(s, 'modeEnd', t, JINGLE_DEFAULT_ROOT_MIDI + rateToSemitones(r)),
  /** Command. Short victory jingle. */
  missionComplete: (s, t, r) => playJingle(s, 'missionComplete', t, JINGLE_DEFAULT_ROOT_MIDI + rateToSemitones(r)),
  /** Command. Slow falling minor jingle with a deep drop. */
  gameOver: (s, t, r) => playJingle(s, 'gameOver', t, JINGLE_DEFAULT_ROOT_MIDI + rateToSemitones(r)),
  /** Command. Ascending fanfare with coin shimmer. */
  highScore: (s, t, r) => playJingle(s, 'highScore', t, JINGLE_DEFAULT_ROOT_MIDI + rateToSemitones(r)),
  /** Command. Rising ping; the caller raises rate with the combo count. */
  combo(s, t, r) {
    fm(s, { f: 1320 * r, ratio: 2, index: 1, t, dur: 0.24, peak: 0.45 });
    tone(s, { f: 2640 * r, t, dur: 0.15, peak: 0.12 });
  },
  /** Command. Harsh three-pulse buzzer. */
  tilt(s, t, r) {
    for (let i = 0; i < 3; i++) {
      for (const f of [100, 106, 213]) tone(s, { type: 'sawtooth', f: f * r, t: t + i * 0.22, dur: 0.2, peak: 0.2, a: 0.005, filter: LP(1600) });
    }
  },
  /** Command. Two short low beeps. */
  warning(s, t, r) {
    for (const dt of [0, 0.16]) tone(s, { type: 'triangle', f: 196 * r, t: t + dt, dur: 0.11, peak: 0.55, a: 0.005 });
  },
  /** Command. Dull knock of the cabinet being nudged. */
  nudge(s, t, r) {
    tone(s, { f: [[0, 90 * r], [0.08, 60 * r]], t, dur: 0.11, peak: 0.6 });
    noise(s, { t, dur: 0.06, peak: 0.2, filter: LP(400) });
  },
  /** Command. Tiny tick of a lamp turning on. */
  lightOn(s, t, r) {
    tone(s, { f: 2400 * r, t, dur: 0.014, peak: 0.1 });
    noise(s, { t, dur: 0.01, peak: 0.06, filter: HP(5000) });
  },
  /** Command. Tick for the last seconds of a timer. */
  countdown(s, t, r) {
    tone(s, { type: 'triangle', f: 1000 * r, t, dur: 0.06, peak: 0.45, a: 0.002 });
    noise(s, { t, dur: 0.01, peak: 0.15, filter: HP(4000) });
  },
};

export const SFX_NAMES = Object.keys(SFX);
const NO_JITTER = new Set(['combo', 'countdown', 'extraBall', 'jackpot', 'multiball', 'modeStart', 'modeEnd', 'missionComplete', 'gameOver', 'highScore', 'warning']); // pitch carries meaning
const PRIORITY_SFX = new Set(['extraBall', 'jackpot', 'multiball', 'modeStart', 'modeEnd', 'missionComplete', 'gameOver', 'highScore', 'tilt', 'ballLost']); // never dropped by the voice cap
// Per-effect level trims, measured with agents/.scratchpad/pinball/audio/render.cjs: each brings the effect's peak to
// about 0.3-0.5 so hits are clearly audible over the music and no effect is lost. Missing = 1.
const SFX_TRIM = {
  flipperUp: 1.6, flipperDown: 2, bumper: 1.8, sling: 1.4, target: 2, dropTarget: 2.4, dropReset: 0.8, spinner: 4, rollover: 2.5,
  saucerEnter: 1.8, saucerKick: 0.9, plungerPull: 4.5, launch: 1.7, wall: 4, rubber: 2, rampEnter: 0.9, rampExit: 1.4, magnet: 0.8,
  gate: 4, ballLost: 1.3, combo: 2.5, warning: 0.9, nudge: 2.2, lightOn: 4, countdown: 3,
};
const DUCKING_SFX =new Set(['extraBall', 'jackpot', 'multiball', 'modeStart', 'modeEnd', 'missionComplete', 'gameOver', 'highScore', 'ballLost']);

// ---------------------------------------------------------------------------------------------------------------
// 5. Music presets and song scheduler
// ---------------------------------------------------------------------------------------------------------------

/**
 * Pure function. A layered pattern: what plays at intensity 0 (calm) and the extra hits that fade in (full).
 *
 * @param {string} calm - one character per step
 * @param {string} full - one character per step
 * @returns {{calm: string, full: string}}
 *
 * @example pat('x...', 'x.x.') // {calm: 'x...', full: 'x.x.'}
 */
export function pat(calm, full) {
  return { calm, full };
}

const NONE16 = '.'.repeat(16);

const RAW_PRESETS = {
  space: {
    label: 'Space', bpm: 96, root: 'A', scale: 'minor', seed: 11, swing: 0, stepsPerBar: 16,
    progression: [0, 5, 2, 6, 0, 5, 3, 6],
    bass: { wave: 'sawtooth', cutoff: 420, octave: 2, len: 2, gain: 0.7, ...pat('R...............', '.r.r.r.r.r.r.r.r') },
    pad: { wave: 'sawtooth', detune: 12, cutoff: 1300, attack: 1.5, release: 2, gain: 0.5, octave: 4, sub: false },
    drums: { voicing: 'electro', kick: pat('x...............', 'x...x...x...x...'), hat: pat('..x...x...x...x.', 'x.x.x.x.x.x.x.x.'), open: pat(NONE16, '..X...X...X...X.'), clap: pat(NONE16, '....x.......x...') },
    arp: { inst: 'pluck', wave: 'sawtooth', bright: 5, every: 2, density: 0.8, shape: 'updown', range: 6, octave: 5, len: 3, gain: 0.35, delay: 0.45, reverb: 0.3, lo: 0.3, hi: 0.7 },
    lead: { inst: 'bell', octave: 5, density: 0.25, span: 7, gain: 0.25, delay: 0.5, reverb: 0.5, lo: 0.65, hi: 0.95, motifBars: 4 },
    filter: { calm: 1500, full: 9000 },
  },
  haunted: {
    label: 'Haunted', trim: 0.9, bpm: 68, root: 'E', scale: 'phrygian', seed: 3, swing: 0, stepsPerBar: 16,
    progression: [0, 0, 1, 0, 0, 3, 1, 0],
    bass: { wave: 'triangle', cutoff: 300, octave: 2, len: 14, gain: 0.5, ...pat('R...............', 'R.......R.....u.') },
    pad: { wave: 'square', detune: 18, cutoff: 700, attack: 1, release: 1.8, gain: 0.3, octave: 3, sub: false },
    drums: { voicing: 'tom', kick: pat('x.....x.........', 'x..o..x.....o...'), perc: pat(NONE16, '....o.....o..x..') },
    arp: { inst: 'bell', every: 4, density: 0.5, shape: 'random', range: 6, octave: 5, len: 4, gain: 0.5, delay: 0.6, reverb: 0.6, lo: 0.2, hi: 0.5 },
    lead: { inst: 'bell', octave: 6, density: 0.18, span: 7, gain: 0.4, delay: 0.6, reverb: 0.6, lo: 0.55, hi: 0.9, motifBars: 4 },
    filter: { calm: 700, full: 4500 },
  },
  deepsea: {
    label: 'Deep sea', trim: 0.85, bpm: 78, root: 'F', scale: 'lydian', seed: 5, swing: 0, stepsPerBar: 16,
    progression: [0, 1, 0, 5, 0, 1, 4, 5],
    bass: { wave: 'sine', cutoff: 300, octave: 2, len: 2, gain: 0.75, ...pat('R...R...R...R...', 'R.r.R.r.R.r.R.r.') },
    pad: { wave: 'triangle', detune: 8, cutoff: 900, attack: 2.2, release: 2.5, gain: 0.5, octave: 3, sub: true },
    drums: { voicing: 'soft', kick: pat(NONE16, 'x.......x.....x.'), perc: pat(NONE16, '..x....x...x....') },
    arp: { inst: 'bubble', every: 1, density: 0.2, shape: 'random', range: 6, octave: 5, len: 1, gain: 0.3, delay: 0.4, reverb: 0.4, lo: 0.2, hi: 0.6 },
    lead: { inst: 'pluck', wave: 'sine', bright: 3, octave: 5, density: 0.2, span: 7, gain: 0.3, delay: 0.5, reverb: 0.5, lo: 0.5, hi: 0.9, motifBars: 4 },
    filter: { calm: 600, full: 3500 },
  },
  carnival: {
    label: 'Carnival', bpm: 138, root: 'G', scale: 'major', seed: 9, swing: 0, stepsPerBar: 12,
    progression: [0, 0, 3, 4, 0, 5, 4, 0],
    bass: { wave: 'triangle', cutoff: 600, octave: 2, len: 3, gain: 0.85, ...pat('R...........', 'R.......5...') },
    pad: { wave: 'square', detune: 8, cutoff: 1400, attack: 0.05, release: 0.25, gain: 0.2, octave: 3, sub: false },
    stab: { inst: 'calliope', octave: 4, len: 2, gain: 0.4, ...pat('....x...x...', '....x...x...') },
    drums: { voicing: 'wood', kick: pat('X...........', 'X.......x...'), snare: pat('............', '....x...x...'), hat: pat('............', 'x.x.x.x.x.x.'), perc: pat('....o...o...', '....o...o...') },
    arp: { inst: 'calliope', every: 2, density: 0.8, shape: 'up', range: 6, octave: 5, len: 2, gain: 0.3, delay: 0.2, reverb: 0.2, lo: 0.35, hi: 0.8 },
    lead: { inst: 'calliope', octave: 5, density: 0.65, span: 8, gain: 0.4, delay: 0.2, reverb: 0.2, lo: 0.6, hi: 0.95, motifBars: 4 },
    filter: { calm: 2500, full: 12000 },
  },
  beginner: {
    label: 'Beginner', bpm: 112, root: 'C', scale: 'pentatonic', chordScale: 'major', seed: 21, swing: 0.12, stepsPerBar: 16,
    progression: [0, 4, 5, 3],
    bass: { wave: 'triangle', cutoff: 500, octave: 2, len: 2, gain: 0.55, ...pat('R...u...R...u...', 'R.u.R.u.R.u.R.u.') },
    pad: { wave: 'triangle', detune: 6, cutoff: 1800, attack: 0.4, release: 0.6, gain: 0.3, octave: 4, sub: false },
    drums: { voicing: 'soft', kick: pat('x.......x.......', 'x.....x.x.......'), snare: pat(NONE16, '....x.......x...'), hat: pat('o.o.o.o.o.o.o.o.', 'x.x.x.x.x.x.x.x.') },
    arp: { inst: 'pluck', wave: 'triangle', bright: 7, every: 2, density: 0.9, shape: 'up', range: 6, octave: 5, len: 2, gain: 0.5, delay: 0.25, reverb: 0.2, lo: 0.25, hi: 0.6 },
    lead: { inst: 'pluck', wave: 'square', bright: 3, octave: 5, density: 0.55, span: 7, gain: 0.4, delay: 0.25, reverb: 0.25, lo: 0.55, hi: 0.9, motifBars: 4 },
    filter: { calm: 2500, full: 11000 },
  },
  expert: {
    label: 'Expert', trim: 1.25, bpm: 160, root: 'C#', scale: 'harmonicMinor', seed: 33, swing: 0, stepsPerBar: 16,
    progression: [0, 0, 5, 4, 0, 0, 3, 4],
    bass: { wave: 'sawtooth', cutoff: 700, octave: 2, len: 1, gain: 0.75, ...pat('R.r.R.r.R.r.R.u.', 'RrRrurRrRrRrurRr') },
    pad: { wave: 'sawtooth', detune: 20, cutoff: 900, attack: 0.2, release: 0.3, gain: 0.28, octave: 3, sub: false },
    drums: { voicing: 'hard', kick: pat('x.......x.......', 'x.x.......x.x...'), snare: pat('....x.......x...', '....X..o.o..X..x'), hat: pat('x.x.x.x.x.x.x.x.', 'XxxxXxxxXxxxXxxx') },
    arp: { inst: 'pluck', wave: 'sawtooth', bright: 8, every: 1, density: 0.85, shape: 'updown', range: 6, octave: 5, len: 1, gain: 0.28, delay: 0.3, reverb: 0.1, lo: 0.3, hi: 0.7 },
    lead: { inst: 'brass', octave: 5, density: 0.55, span: 8, gain: 0.3, delay: 0.3, reverb: 0.2, lo: 0.6, hi: 0.95, motifBars: 4 },
    filter: { calm: 1800, full: 10000 },
  },
  neon: {
    label: 'Neon', bpm: 112, root: 'E', scale: 'minor', seed: 85, swing: 0, stepsPerBar: 16,
    progression: [0, 5, 2, 6],
    bass: { wave: 'sawtooth', cutoff: 600, octave: 2, len: 2, gain: 0.7, ...pat('R.......R.......', 'R.u.R.u.R.u.R.u.') },
    pad: { wave: 'sawtooth', detune: 16, cutoff: 1800, attack: 0.6, release: 1, gain: 0.4, octave: 4, sub: false },
    drums: { voicing: 'gated', kick: pat('x...x...x...x...', 'x...x...x...x...'), snare: pat(NONE16, '....x.......x...'), clap: pat(NONE16, '....x.......x...'), hat: pat('x.x.x.x.x.x.x.x.', 'xxxxxxxxxxxxxxxx'), open: pat(NONE16, '..x...x...x...x.') },
    arp: { inst: 'pluck', wave: 'sawtooth', bright: 6, every: 1, density: 0.9, shape: 'up', range: 6, octave: 5, len: 1, gain: 0.3, delay: 0.5, reverb: 0.3, lo: 0.25, hi: 0.65 },
    lead: { inst: 'brass', octave: 5, density: 0.5, span: 7, gain: 0.32, delay: 0.4, reverb: 0.3, lo: 0.6, hi: 0.95, motifBars: 4 },
    filter: { calm: 1600, full: 9500 },
  },
};

/** Full preset definitions by name. Passing one of these (or only {preset: name, ...overrides}) to music.play works. */
export const MUSIC_PRESETS = Object.fromEntries(Object.entries(RAW_PRESETS).map(([name, p]) => [name, { preset: name, trim: 1, ...p, chordScale: p.chordScale ?? p.scale }]));

/** Every field a style object may set (the union of all preset fields, so a preset can also gain a layer it lacks, such as stab). */
const STYLE_FIELDS = new Set(Object.values(MUSIC_PRESETS).flatMap(Object.keys));

/** Moods: brief variations of the pattern. tempo multiplies the speed; floor raises the minimum intensity; cutoff scales the music filter. */
const MOODS = {
  normal: { tempo: 1, floor: 0, cutoff: 1, arpSpeed: 1, extras: [] },
  mode: { tempo: 1.04, floor: 0.55, cutoff: 1.25, arpSpeed: 1, extras: ['bellAccent'] },
  multiball: { tempo: 1.08, floor: 0.85, cutoff: 1.4, arpSpeed: 2, extras: ['doubleHats'] },
  danger: { tempo: 1.05, floor: 0.2, cutoff: 0.6, arpSpeed: 1, extras: ['heartbeat'] },
};
export const MOOD_NAMES = Object.keys(MOODS);

const PATTERN_LAYERS = ['bass', 'stab'];
const DRUM_TRACKS = ['kick', 'snare', 'hat', 'open', 'clap', 'perc'];

/**
 * Pure function. Checks that every pattern in a resolved style has one character per step and that arpeggio spacing
 * divides the bar. Throws a clear error otherwise.
 *
 * @param {object} style - resolved style
 * @returns {object} the same style
 *
 * @example validateStyle(MUSIC_PRESETS.space) === MUSIC_PRESETS.space // true
 */
export function validateStyle(style) {
  /** Query. Throws unless both patterns (calm, full) of a layer have exactly one character per step. */
  const check = (where, p) => {
    for (const k of ['calm', 'full']) {
      if (p[k].length !== style.stepsPerBar) throw new Error(`Style "${style.preset}": ${where}.${k} has ${p[k].length} characters, expected ${style.stepsPerBar}`);
    }
  };
  for (const layer of PATTERN_LAYERS) if (style[layer]) check(layer, style[layer]);
  for (const track of DRUM_TRACKS) if (style.drums?.[track]) check(`drums.${track}`, style.drums[track]);
  if (style.drums && !DRUM_VOICINGS[style.drums.voicing]) throw new Error(`Unknown drum voicing "${style.drums.voicing}"`);
  if (style.arp && style.stepsPerBar % style.arp.every !== 0) throw new Error(`Style "${style.preset}": arp.every ${style.arp.every} does not divide ${style.stepsPerBar}`);
  for (const [name, scale] of [['scale', style.scale], ['chordScale', style.chordScale]]) if (!SCALES[scale]) throw new Error(`Unknown ${name} "${scale}". Use one of: ${Object.keys(SCALES).join(' ')}`);
  rootMidi(style.root, 0);
  if (!Number.isFinite(style.bpm) || style.bpm <= 0) throw new Error(`bpm must be a positive number, got ${style.bpm}`);
  if (!Number.isInteger(style.seed)) throw new Error(`seed must be an integer, got ${style.seed}`);
  return style;
}

/**
 * Pure function. Merges a style object over its preset (every field overrides) and validates it. Overriding `scale`
 * also replaces the chord scale unless `chordScale` is given. Unknown fields or presets throw.
 *
 * @param {object} style - {preset, bpm?, root?, scale?, seed?, ...any preset field}
 * @returns {object} full resolved style
 *
 * @example resolveStyle({preset: 'space', bpm: 120}).bpm // 120
 * @example resolveStyle({preset: 'space'}).scale // 'minor'
 * @example resolveStyle({preset: 'beginner', scale: 'lydian'}).chordScale // 'lydian'
 */
export function resolveStyle(style) {
  if (!style || typeof style !== 'object') throw new Error('music.play needs a style object like {preset: "space"}');
  const base = MUSIC_PRESETS[style.preset];
  if (!base) throw new Error(`Unknown music preset "${style.preset}". Use one of: ${Object.keys(MUSIC_PRESETS).join(' ')}`);
  for (const key of Object.keys(style)) if (!STYLE_FIELDS.has(key)) throw new Error(`Unknown music style field "${key}"`);
  const defined = Object.fromEntries(Object.entries(style).filter(([, v]) => v !== undefined));
  const merged = { ...base, ...defined };
  merged.chordScale = defined.chordScale ?? defined.scale ?? base.chordScale ?? base.scale;
  return validateStyle(merged);
}

Object.values(MUSIC_PRESETS).forEach((p) => validateStyle(p)); // fail at import if a preset is malformed

// ---- song: one running arrangement ----

/**
 * Command. Opens a scope that plays into a node and releases itself when its sources end.
 *
 * @param {object} rt - runtime {ctx, stats}
 * @param {AudioNode} out - destination
 * @param {AudioNode[]} [extra] - extra nodes the scope should disconnect when done
 * @returns {object} scope
 */
function openScope(rt, out, extra = []) {
  return { ctx: rt.ctx, stats: rt.stats, out, live: 0, nodes: [...extra], end: 0 };
}

/**
 * Command. Builds the layer buses of a new song: one gain per layer, each with its own echo and reverb send.
 *
 * @param {object} rt - runtime {ctx, graph}
 * @param {object} style - resolved style
 * @param {number} t0 - start time
 * @returns {object} song state
 */
function createSong(rt, style, t0) {
  const { ctx, graph } = rt;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0, t0);
  out.gain.linearRampToValueAtTime(style.trim, t0 + (rt.current ? CROSSFADE_S : SONG_FADE_IN_S));
  out.connect(graph.musicPre);
  const nodes = [out];
  const layers = {};
  for (const name of ['bass', 'stab', 'drums', 'pad', 'arp', 'lead']) {
    const cfg = style[name] ?? {};
    const bus = ctx.createGain();
    bus.connect(out);
    nodes.push(bus);
    for (const [send, target] of [[cfg.delay, graph.delayIn], [cfg.reverb ?? (name === 'pad' ? 0.4 : 0), graph.reverbIn]]) {
      if (!send) continue;
      const g = ctx.createGain();
      g.gain.value = send;
      bus.connect(g);
      g.connect(target);
      nodes.push(g);
    }
    layers[name] = bus;
  }
  graph.delay.delayTime.setTargetAtTime(DELAY_STEPS * stepDuration(style.bpm), t0, FILTER_SMOOTH_S);
  const rand = mulberry32(style.seed);
  const motifSteps = style.stepsPerBar * (style.lead?.motifBars ?? 4);
  return {
    style, key: JSON.stringify(style), out, layers, nodes, step: 0, nextTime: t0, level: rt.state.intensity,
    motif: style.lead ? generateMotif(rand, { steps: motifSteps, density: style.lead.density, span: style.lead.span }) : null,
    arpPatterns: new Map(), seed: style.seed,
  };
}

/**
 * Command. Disconnects a retired song's buses.
 *
 * @param {object} song
 */
function disposeSong(song) {
  song.nodes.forEach((n) => n.disconnect());
}

/**
 * Query. Arpeggio pattern for a bar variant and slot spacing, created once per song (deterministic from the seed).
 *
 * @param {object} song
 * @param {number} every - steps per arpeggio slot
 * @param {number} variant - 0 or 1 (even / odd bars)
 * @returns {(number|null)[]}
 */
function arpPattern(song, every, variant) {
  const id = `${every}:${variant}`;
  if (!song.arpPatterns.has(id)) {
    const { arp, stepsPerBar } = song.style;
    const rand = mulberry32(song.seed * 31 + every * 7 + variant);
    song.arpPatterns.set(id, generateArp(rand, { slots: stepsPerBar / every, density: arp.density, shape: arp.shape, range: arp.range }));
  }
  return song.arpPatterns.get(id);
}

/**
 * Command. Plays one instrument note on a song layer.
 *
 * @param {object} rt - runtime
 * @param {object} song
 * @param {string} layer - layer name
 * @param {function} voice - instrument function
 * @param {object} params - instrument parameters
 */
function playOn(rt, song, layer, voice, params) {
  voice(openScope(rt, song.layers[layer]), params);
}

/**
 * Command. Schedules drum hits of one step (plus mood extras).
 *
 * @param {object} rt
 * @param {object} song
 * @param {number} stepInBar
 * @param {number} t
 * @param {object} mood
 */
function scheduleDrums(rt, song, stepInBar, t, mood) {
  const d = song.style.drums;
  if (!d) return;
  const voicing = DRUM_VOICINGS[d.voicing];
  const hit = (track, vel, at = t) => vel > MIN_AUDIBLE_GAIN && playOn(rt, song, 'drums', DRUMS[track], { t: at, v: vel, d: voicing });
  for (const track of DRUM_TRACKS) {
    if (!d[track]) continue;
    const { vel } = pickStep(d[track].calm[stepInBar], d[track].full[stepInBar], song.level);
    hit(track, vel);
  }
  if (mood.extras.includes('doubleHats') && !d.hat?.full[stepInBar]?.match(/[xXo]/)) hit('hat', 0.4);
  if (mood.extras.includes('heartbeat') && heartbeatStep(stepInBar, song.style.stepsPerBar)) hit('kick', 0.9, t);
}

/**
 * Pure function. True on the two thumps (a beat apart, the second closer) of the danger heartbeat.
 *
 * @param {number} stepInBar
 * @param {number} stepsPerBar
 * @returns {boolean}
 *
 * @example heartbeatStep(0, 16) // true
 * @example heartbeatStep(3, 16) // true
 * @example heartbeatStep(4, 16) // false
 */
export function heartbeatStep(stepInBar, stepsPerBar) {
  const half = stepsPerBar % 8 === 0 ? 8 : stepsPerBar; // two heartbeats per bar when the bar is 16 steps
  const HEARTBEAT_GAP_STEPS = 3;
  return stepInBar % half === 0 || stepInBar % half === HEARTBEAT_GAP_STEPS;
}

/**
 * Command. Schedules one step of everything: pad, bass, stabs, drums, arpeggio, lead and mood extras, then
 * advances the song clock.
 *
 * @param {object} rt - runtime {ctx, graph, state, stats}
 * @param {object} song
 */
function scheduleStep(rt, song) {
  const { style } = song;
  const mood = MOODS[rt.state.mood];
  const dt = stepDuration(style.bpm, mood.tempo);
  const t = song.nextTime;
  song.level = approach(song.level, Math.max(rt.state.intensity, mood.floor), dt, INTENSITY_TAU_S);
  const { bar, stepInBar } = songPosition(song.step, style.stepsPerBar, style.progression.length);
  const degree = style.progression[bar];
  const swungT = t + (stepInBar % 2 ? style.swing * dt : 0);
  const cutoff = style.filter.calm + (style.filter.full - style.filter.calm) * song.level;
  rt.graph.musicFilter.frequency.setTargetAtTime(cutoff * mood.cutoff, t, FILTER_SMOOTH_S);
  if (stepInBar === 0) schedulePad(rt, song, degree, t, dt, mood);
  scheduleBass(rt, song, stepInBar, degree, swungT, dt);
  scheduleStab(rt, song, stepInBar, degree, swungT, dt);
  scheduleDrums(rt, song, stepInBar, swungT, mood);
  scheduleArp(rt, song, stepInBar, bar, degree, swungT, dt, mood);
  scheduleLead(rt, song, stepInBar, degree, swungT, dt);
  if (stepInBar === 0 && mood.extras.includes('bellAccent')) {
    const f = midiToFreq(scaleNote(style.chordScale, rootMidi(style.root, 5), degree));
    playOn(rt, song, 'lead', INSTRUMENTS.bell, { f, t, dur: 0.6, peak: 0.25 });
  }
  song.step++;
  song.nextTime += dt;
}

/**
 * Command. Plays the chord of a bar on the pad layer (and a low drone when the preset asks for one).
 */
function schedulePad(rt, song, degree, t, dt, mood) {
  const pad = song.style.pad;
  if (!pad) return;
  const chord = chordMidis(song.style.chordScale, rootMidi(song.style.root, pad.octave), degree);
  const dur = song.style.stepsPerBar * dt;
  const peak = pad.gain * (1 - PAD_DIP * ramp01(song.level, 0.4, 1)); // the pad steps back as the arrangement fills
  playOn(rt, song, 'pad', padChord, { freqs: chord.map(midiToFreq), t, dur, peak, ...pad });
}

/** Command. Plays the bass note of this step, if the pattern has one. */
function scheduleBass(rt, song, stepInBar, degree, t, dt) {
  const b = song.style.bass;
  if (!b) return;
  const { ch, vel } = pickStep(b.calm[stepInBar], b.full[stepInBar], song.level);
  if (vel * b.gain < MIN_AUDIBLE_GAIN) return;
  const midi = bassMidi(ch, song.style.chordScale, rootMidi(song.style.root, b.octave), degree);
  playOn(rt, song, 'bass', INSTRUMENTS.bass, { f: midiToFreq(midi), t, dur: b.len * dt * 0.95, peak: vel * b.gain, wave: b.wave, cutoff: b.cutoff });
}

/** Command. Plays chord stabs (the "pah" of an oompah bass) on steps the pattern marks. */
function scheduleStab(rt, song, stepInBar, degree, t, dt) {
  const st = song.style.stab;
  if (!st) return;
  const { vel } = pickStep(st.calm[stepInBar], st.full[stepInBar], song.level);
  if (vel * st.gain < MIN_AUDIBLE_GAIN) return;
  const chord = chordMidis(song.style.chordScale, rootMidi(song.style.root, st.octave), degree);
  for (const m of chord) playOn(rt, song, 'stab', INSTRUMENTS[st.inst], { f: midiToFreq(m), t, dur: st.len * dt, peak: vel * st.gain * 0.5 });
}

/** Command. Plays the arpeggio note of this step. It fades in with intensity. */
function scheduleArp(rt, song, stepInBar, bar, degree, t, dt, mood) {
  const a = song.style.arp;
  if (!a) return;
  const gain = a.gain * ramp01(song.level, a.lo, a.hi);
  const every = Math.max(1, Math.round(a.every / mood.arpSpeed));
  if (gain < MIN_AUDIBLE_GAIN || stepInBar % every !== 0) return;
  const slot = arpPattern(song, every, bar % 2)[stepInBar / every];
  if (slot === null) return;
  const chord = chordMidis(song.style.chordScale, rootMidi(song.style.root, a.octave), degree);
  const velocity = stepInBar === 0 ? 1 : 0.75;
  playOn(rt, song, 'arp', INSTRUMENTS[a.inst], { f: midiToFreq(chordToneAt(chord, slot)), t, dur: a.len * dt, peak: gain * velocity, wave: a.wave, bright: a.bright });
}

/** Command. Plays the lead melody note of this step. It fades in at high intensity and snaps to chord tones on strong beats. */
function scheduleLead(rt, song, stepInBar, degree, t, dt) {
  const l = song.style.lead;
  if (!l) return;
  const gain = l.gain * ramp01(song.level, l.lo, l.hi);
  const note = song.motif[song.step % song.motif.length];
  if (!note || gain < MIN_AUDIBLE_GAIN) return;
  const { style } = song;
  let midi = scaleNote(style.scale, rootMidi(style.root, l.octave), note.idx);
  if (stepInBar % STEPS_PER_BEAT === 0) midi = snapToChord(midi, chordMidis(style.chordScale, rootMidi(style.root, l.octave), degree));
  playOn(rt, song, 'lead', INSTRUMENTS[l.inst], { f: midiToFreq(midi), t, dur: note.len * dt * 0.95, peak: gain, wave: l.wave, bright: l.bright });
}

// ---------------------------------------------------------------------------------------------------------------
// 6. createAudio
// ---------------------------------------------------------------------------------------------------------------

/**
 * Command. Builds the shared graph: sfx bus and music chain (echo, reverb, filter, duck) into compressor, soft clipper,
 * master gain, analyser, destination.
 *
 * @param {BaseAudioContext} ctx
 * @returns {object} named nodes
 */
function buildGraph(ctx) {
  /** Command. Creates an audio node with the context factory named by `type` and sets the given properties. */
  const node = (type, props = {}) => Object.assign(ctx[type](), props);
  const g = {
    sfxBus: node('createGain'),
    musicPre: node('createGain'),
    musicFilter: node('createBiquadFilter', { type: 'lowpass' }),
    musicDuck: node('createGain'),
    musicGain: node('createGain'),
    mix: node('createGain'),
    compressor: node('createDynamicsCompressor'),
    clipper: node('createWaveShaper', { curve: softClipCurve(), oversample: '2x' }),
    master: node('createGain'),
    analyser: node('createAnalyser'),
    delayIn: node('createGain'),
    delay: ctx.createDelay(DELAY_MAX_S),
    delayFeedback: node('createGain'),
    delayTone: node('createBiquadFilter', { type: 'lowpass' }),
    reverbIn: node('createGain'),
    reverb: node('createConvolver', { buffer: buildImpulse(ctx) }),
    reverbReturn: node('createGain'),
  };
  g.musicPre.gain.value = MUSIC_TRIM;
  g.musicFilter.Q.value = 0.7;
  g.delayFeedback.gain.value = DELAY_FEEDBACK;
  g.delayTone.frequency.value = DELAY_TONE_HZ;
  g.reverbReturn.gain.value = REVERB_RETURN;
  for (const [k, v] of Object.entries(COMPRESSOR)) g.compressor[k].value = v;
  const chain = [
    [g.delayIn, g.delay], [g.delay, g.delayTone], [g.delayTone, g.delayFeedback], [g.delayFeedback, g.delay], [g.delayTone, g.musicPre],
    [g.reverbIn, g.reverb], [g.reverb, g.reverbReturn], [g.reverbReturn, g.musicPre],
    [g.musicPre, g.musicFilter], [g.musicFilter, g.musicDuck], [g.musicDuck, g.musicGain], [g.musicGain, g.mix],
    [g.sfxBus, g.mix], [g.mix, g.compressor], [g.compressor, g.clipper], [g.clipper, g.master], [g.master, g.analyser], [g.master, ctx.destination],
  ];
  chain.forEach(([from, to]) => from.connect(to));
  return g;
}

/**
 * Command. Synthesizes a stereo reverb impulse response: decaying noise, different in each channel.
 *
 * @param {BaseAudioContext} ctx
 * @returns {AudioBuffer}
 */
function buildImpulse(ctx) {
  const length = Math.floor(ctx.sampleRate * REVERB_SECONDS);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** REVERB_POWER;
  }
  return buffer;
}

/**
 * Query. Throws a RangeError unless value is a finite number >= 0 (negative gain would invert the signal; NaN would
 * break AudioParams).
 *
 * @param {string} name
 * @param {number} value
 * @returns {number} value
 */
function checkVolume(name, value) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be a finite number >= 0, got ${value}`);
  return value;
}

/**
 * Command. Creates the audio engine. The AudioContext is created on the first unlock() (or the given context is used).
 * With `context` set to an OfflineAudioContext the same code path renders offline: call scheduleUntil(seconds) to
 * schedule music, then startRendering().
 *
 * @param {{context?: BaseAudioContext}} [options]
 * @returns {object} the public audio interface
 */
export function createAudio({ context = null } = {}) {
  let ctx = context;
  let graph = null;
  const stats = { liveSources: 0 };
  const state = { master: DEFAULT_MASTER, music: DEFAULT_MUSIC, sfx: DEFAULT_SFX, muted: false, intensity: 0, mood: 'normal' };
  const rt = { get ctx() { return ctx; }, stats, state, get graph() { return graph; }, current: null };
  const retired = [];
  let pendingStyle = null;
  let timer = null;
  let sfxEnds = [];
  const rollState = { src: null, gain: null, filter: null, pan: null, last: -Infinity, timer: null, stopAt: Infinity };
  const meterBuffer = { data: null };

  /** Query. True when the context is an OfflineAudioContext (rendering, not real time). */
  const isOffline = () => typeof ctx?.startRendering === 'function';
  /** Query. True when sound can play now: an offline context, or a real one that is running (not locked or suspended). */
  const canPlay = () => Boolean(ctx) && (isOffline() || ctx.state === 'running');

  /** Command. Creates the context and graph on first use. */
  function ensureGraph() {
    if (ctx) return;
    const Ctor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Ctor) throw new Error('This browser has no Web Audio API, so the game has no sound.');
    ctx = new Ctor({ latencyHint: 'interactive' });
  }

  /** Command. Builds the graph once the context exists. */
  function ensureNodes() {
    ensureGraph();
    if (!graph) {
      graph = buildGraph(ctx);
      for (const color of ['white', 'brown']) noiseBuffer(ctx, color); // built now so the first sfx does not stall
      graph.master.gain.value = state.muted ? 0 : state.master; // set directly: the first values must not glide up from 1
      graph.musicGain.gain.value = state.music;
      graph.sfxBus.gain.value = state.sfx;
    }
  }

  /** Command. Pushes volumes and mute state to the gain nodes. */
  function applyVolumes() {
    if (!graph) return;
    const now = ctx.currentTime;
    graph.master.gain.setTargetAtTime(state.muted ? 0 : state.master, now, VOLUME_SMOOTH_S);
    graph.musicGain.gain.setTargetAtTime(state.music, now, VOLUME_SMOOTH_S);
    graph.sfxBus.gain.setTargetAtTime(state.sfx, now, VOLUME_SMOOTH_S);
  }

  /** Command. Dips the music briefly under a big sound. */
  function duck(seconds) {
    const p = graph.musicDuck.gain;
    const now = ctx.currentTime;
    p.cancelScheduledValues(now);
    p.setTargetAtTime(DUCK_GAIN, now, DUCK_SMOOTH_S);
    p.setTargetAtTime(1, now + seconds, DUCK_RELEASE_S);
  }

  /** Command. Schedules every song step that starts before the horizon, and drops retired songs that have faded out. */
  function pump(horizon) {
    const song = rt.current;
    if (song) {
      if (song.nextTime < ctx.currentTime - LATE_RESET_S) song.nextTime = ctx.currentTime + LATE_RESET_S;
      while (song.nextTime < horizon) scheduleStep(rt, song);
    }
    for (let i = retired.length - 1; i >= 0; i--) {
      if (ctx.currentTime > retired[i].disposeAt) disposeSong(retired.splice(i, 1)[0].song);
    }
    if (!rt.current && retired.length === 0) stopTimer();
  }

  /** Command. Stops the scheduler interval (nothing left to schedule or dispose). */
  function stopTimer() {
    clearInterval(timer);
    timer = null;
  }

  /** Command. Starts the look-ahead scheduler interval if it is not running (never in offline mode). */
  function startTimer() {
    if (timer === null && !isOffline()) timer = setInterval(() => pump(ctx.currentTime + LOOKAHEAD_S), SCHEDULER_INTERVAL_MS);
  }

  /** Command. Fades a song out and queues it for disposal. */
  function retire(song, fade) {
    const now = ctx.currentTime;
    song.out.gain.cancelScheduledValues(now);
    song.out.gain.setValueAtTime(song.out.gain.value, now);
    song.out.gain.linearRampToValueAtTime(0, now + fade);
    retired.push({ song, disposeAt: now + fade + SONG_RELEASE_TAIL_S });
  }

  /** Command. Starts a song, crossfading from the current one. Does nothing when the same style already plays. */
  function beginSong(style) {
    ensureNodes();
    if (rt.current?.key === JSON.stringify(style)) return;
    const fade = rt.current ? CROSSFADE_S : SONG_FADE_IN_S;
    if (rt.current) retire(rt.current, fade);
    rt.current = createSong(rt, style, ctx.currentTime + SONG_START_DELAY_S);
    startTimer();
  }

  /** Command. Updates the rolling-ball rumble; called every frame by the game. */
  function roll(speed01, pan = 0) {
    if (!Number.isFinite(speed01) || !Number.isFinite(pan)) throw new RangeError(`roll needs finite numbers, got ${speed01}, ${pan}`);
    if (!canPlay()) return;
    ensureNodes();
    const now = ctx.currentTime;
    if (!rollState.src) {
      rollState.src = ctx.createBufferSource();
      rollState.src.buffer = noiseBuffer(ctx, 'brown');
      rollState.src.loop = true;
      rollState.filter = Object.assign(ctx.createBiquadFilter(), { type: 'bandpass' });
      rollState.filter.Q.value = 0.9;
      rollState.gain = ctx.createGain();
      rollState.gain.gain.value = 0;
      rollState.pan = ctx.createStereoPanner();
      rollState.src.connect(rollState.filter);
      rollState.filter.connect(rollState.gain);
      rollState.gain.connect(rollState.pan);
      rollState.pan.connect(graph.sfxBus);
      rollState.src.start(now);
      stats.liveSources++;
      rollState.timer = setInterval(rollWatch, ROLL_POLL_MS);
    }
    rollState.last = now;
    rollState.stopAt = Infinity;
    const speed = Math.max(0, speed01);
    rollState.gain.gain.setTargetAtTime(ROLL_MAX_GAIN * speed ** 1.5, now, ROLL_FADE_S);
    rollState.filter.frequency.setTargetAtTime(ROLL_MIN_HZ + ROLL_HZ_RANGE * speed, now, ROLL_FADE_S);
    rollState.pan.pan.setTargetAtTime(pan, now, ROLL_FADE_S);
  }

  /** Command. Fades the rumble out when roll() stops being called, then frees its nodes. */
  function rollWatch() {
    const now = ctx.currentTime;
    if (now - rollState.last > ROLL_HOLD_S && rollState.stopAt === Infinity) {
      rollState.gain.gain.setTargetAtTime(0, now, ROLL_FADE_S);
      rollState.stopAt = now + ROLL_STOP_AFTER_S;
    }
    if (now > rollState.stopAt) {
      rollState.src.stop();
      [rollState.src, rollState.filter, rollState.gain, rollState.pan].forEach((n) => n.disconnect());
      stats.liveSources--;
      clearInterval(rollState.timer);
      Object.assign(rollState, { src: null, timer: null, stopAt: Infinity });
    }
  }

  /** Command. Plays a recipe through a fresh volume + pan channel on the sfx bus. */
  function playRecipe(name, recipe, { pan = 0, volume = 1, rate = 1, when = 0 }) {
    const t = Math.max(when, ctx.currentTime) + SFX_START_DELAY_S;
    sfxEnds = sfxEnds.filter((end) => end > t);
    const cap = PRIORITY_SFX.has(name) ? MAX_SFX_VOICES * PRIORITY_CAP_FACTOR : MAX_SFX_VOICES;
    if (sfxEnds.length >= cap) return;
    const gain = ctx.createGain();
    gain.gain.value = volume * (SFX_TRIM[name] ?? 1);
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    gain.connect(panner);
    panner.connect(graph.sfxBus);
    const s = openScope(rt, gain, [gain, panner]);
    const jitter = NO_JITTER.has(name) ? 1 : 1 + (Math.random() - 0.5) * SFX_PITCH_JITTER;
    recipe(s, t, rate * jitter);
    sfxEnds.push(s.end);
    if (DUCKING_SFX.has(name)) duck(s.end - t);
  }

  const music = {
    /** Command. Starts a song (crossfading); before unlock it starts as soon as audio is unlocked. */
    play(style) {
      const resolved = resolveStyle(style);
      if (canPlay()) beginSong(resolved);
      else pendingStyle = resolved;
    },
    /** Command. Fades the music out. */
    stop(fadeSeconds = 0.5) {
      pendingStyle = null;
      if (!rt.current) return;
      retire(rt.current, fadeSeconds);
      rt.current = null;
    },
    /** Command. 0 = calm (bass, pad, light drums), 1 = full (arp, lead, driving drums). Follows smoothly. */
    setIntensity(x) {
      if (!Number.isFinite(x)) throw new RangeError(`intensity must be a number, got ${x}`);
      state.intensity = x;
    },
    /** Command. 'normal' | 'mode' | 'multiball' | 'danger'. */
    setMood(name) {
      if (!MOODS[name]) throw new Error(`Unknown mood "${name}". Use one of: ${MOOD_NAMES.join(' ')}`);
      state.mood = name;
    },
    /** Command. One-shot jingle in the key of the current song. */
    stinger(name) {
      if (!JINGLES[name]) throw new Error(`Unknown stinger "${name}". Use one of: ${STINGER_NAMES.join(' ')}`);
      if (!canPlay()) return;
      ensureNodes();
      const root = rt.current ? rootMidi(rt.current.style.root, 4) : JINGLE_DEFAULT_ROOT_MIDI;
      playRecipe(name, (s, t) => playJingle(s, name, t, root), {});
    },
  };

  const audio = {
    /** Command. Call from a user gesture. Creates the context if needed and resumes it. Safe to call many times. */
    unlock() {
      ensureNodes();
      const ready = isOffline() || ctx.state === 'running' ? Promise.resolve() : ctx.resume();
      return ready.then(() => {
        if (pendingStyle && canPlay()) {
          beginSong(pendingStyle);
          pendingStyle = null;
        }
      });
    },
    /** Query. 'locked' until the context runs. */
    get state() {
      return canPlay() ? 'running' : 'locked';
    },
    /** Command. Fire-and-forget one-shot. Throws on an unknown name. Ignored while locked. */
    sfx(name, { pan = 0, volume = 1, rate = 1, when = 0 } = {}) {
      const recipe = SFX[name];
      if (!recipe) throw new Error(`Unknown sfx "${name}". Use one of: ${SFX_NAMES.join(' ')}`);
      if (![pan, volume, rate, when].every(Number.isFinite) || rate <= 0) throw new RangeError(`sfx "${name}" needs finite pan, volume, when and rate > 0`);
      if (!canPlay()) return;
      ensureNodes();
      playRecipe(name, recipe, { pan, volume, rate, when });
    },
    roll,
    music,
    /** Command. Offline rendering only: schedules music up to the given context time. */
    scheduleUntil(seconds) {
      ensureNodes();
      if (pendingStyle) {
        beginSong(pendingStyle);
        pendingStyle = null;
      }
      pump(seconds);
    },
    /** Query. Number of oscillator / buffer sources currently alive (for leak tests). */
    get activeSourceCount() {
      return stats.liveSources;
    },
    /** Query. Peak and RMS of the last block at the output. */
    levels() {
      if (!graph) return { peak: 0, rms: 0 };
      meterBuffer.data ??= new Float32Array(graph.analyser.fftSize);
      graph.analyser.getFloatTimeDomainData(meterBuffer.data);
      const peak = meterBuffer.data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      const rms = Math.sqrt(meterBuffer.data.reduce((a, v) => a + v * v, 0) / meterBuffer.data.length);
      return { peak, rms };
    },
    /** Command. Stops the timers and closes a context this module created. */
    dispose() {
      clearInterval(timer);
      clearInterval(rollState.timer);
      timer = null;
      if (ctx && !context) ctx.close();
    },
  };

  /** Command. Builds a getter/setter pair for one volume; the setter validates, stores and applies it. */
  const volumeProperty = (key) => ({
    get: () => state[key],
    set: (v) => {
      state[key] = checkVolume(key, v);
      applyVolumes();
    },
    enumerable: true,
  });
  Object.defineProperties(audio, {
    masterVolume: volumeProperty('master'),
    musicVolume: volumeProperty('music'),
    sfxVolume: volumeProperty('sfx'),
    muted: { get: () => state.muted, set: (v) => { state.muted = Boolean(v); applyVolumes(); }, enumerable: true },
  });
  return audio;
}
