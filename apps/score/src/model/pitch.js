/**
 * Pitch maths. A pitch is {step: 'C'..'B', alter: -2..2 (semitones), octave} with C4 = middle C = MIDI 60.
 * Everything here is pure.
 */

export const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const STEP_SEMITONES = [0, 2, 4, 5, 7, 9, 11];  // semitones above C of each step
const SEMITONES_PER_OCTAVE = 12;
const STEPS_PER_OCTAVE = 7;
const MIDI_OCTAVE_OFFSET = 1;  // MIDI 0 is C-1
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];  // order sharps join a key signature; flats join in the reverse order
const SHARP_SPELLING = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
const FLAT_SPELLING = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];

const mod = (n, m) => ((n % m) + m) % m;

/**
 * Pure function. MIDI number of a pitch.
 * @param {{step: string, alter?: number, octave: number}} pitch
 * @returns {number}
 * @example pitchToMidi({step: 'C', octave: 4}) // 60
 * @example pitchToMidi({step: 'B', alter: -1, octave: 3}) // 58
 */
export function pitchToMidi({step, alter = 0, octave}) {
  return (octave + MIDI_OCTAVE_OFFSET) * SEMITONES_PER_OCTAVE + STEP_SEMITONES[STEPS.indexOf(step)] + alter;
}

/**
 * Pure function. Position of a pitch on the staff ladder, counting letter names only (C4 = 28).
 * @param {{step: string, octave: number}} pitch
 * @returns {number}
 * @example diatonicIndex({step: 'C', octave: 4}) // 28
 * @example diatonicIndex({step: 'G', alter: 1, octave: 4}) // 32
 */
export function diatonicIndex({step, octave}) {
  return octave * STEPS_PER_OCTAVE + STEPS.indexOf(step);
}

/**
 * Pure function. Pitch on the staff ladder position `index`, with the given accidental.
 * @param {number} index
 * @param {number} [alter]
 * @returns {{step: string, alter: number, octave: number}}
 * @example fromDiatonic(32) // {step: 'G', alter: 0, octave: 4}
 */
export function fromDiatonic(index, alter = 0) {
  return {step: STEPS[mod(index, STEPS_PER_OCTAVE)], alter, octave: Math.floor(index / STEPS_PER_OCTAVE)};
}

/**
 * Pure function. Alteration a key signature gives a letter (+1 sharp, -1 flat, 0 none).
 * @param {number} fifths Key signature: -7..7 (negative = flats)
 * @param {string} step
 * @returns {number}
 * @example keyAlter(2, 'F') // 1   (D major: F and C are sharp)
 * @example keyAlter(-1, 'B') // -1 (F major: B is flat)
 * @example keyAlter(0, 'F') // 0
 */
export function keyAlter(fifths, step) {
  const at = SHARP_ORDER.indexOf(step);
  if (fifths > 0) return at < fifths ? 1 : 0;
  if (fifths < 0) return at >= STEPS_PER_OCTAVE + fifths ? -1 : 0;
  return 0;
}

/**
 * Pure function. Spell a MIDI number: with sharps in a sharp key, with flats in a flat key.
 * @param {number} midi
 * @param {number} [fifths] Key signature; spelling prefers flats when negative
 * @returns {{step: string, alter: number, octave: number}}
 * @example spellMidi(61, 0) // {step: 'C', alter: 1, octave: 4}
 * @example spellMidi(61, -3) // {step: 'D', alter: -1, octave: 4}
 */
export function spellMidi(midi, fifths = 0) {
  const [step, alter] = (fifths < 0 ? FLAT_SPELLING : SHARP_SPELLING)[mod(midi, SEMITONES_PER_OCTAVE)];
  return {step, alter, octave: Math.floor(midi / SEMITONES_PER_OCTAVE) - MIDI_OCTAVE_OFFSET};
}

/**
 * Pure function. Move a pitch by semitones, spelled for the key.
 * @param {{step: string, alter?: number, octave: number}} pitch
 * @param {number} semitones
 * @param {number} [fifths]
 * @returns {{step: string, alter: number, octave: number}}
 * @example transposePitch({step: 'C', octave: 4}, 2, 0) // {step: 'D', alter: 0, octave: 4}
 * @example transposePitch({step: 'B', octave: 4}, 1, 0) // {step: 'C', alter: 0, octave: 5}
 */
export function transposePitch(pitch, semitones, fifths = 0) {
  return spellMidi(pitchToMidi(pitch) + semitones, fifths);
}

/**
 * Pure function. The pitch of letter `step` in the octave nearest to a reference pitch (the way keyboard note entry
 * picks an octave: never more than a fourth or fifth away from the last note), with the key's alteration.
 * @param {string} step
 * @param {{step: string, octave: number}|null} reference
 * @param {number} [fifths]
 * @returns {{step: string, alter: number, octave: number}}
 * @example nearestPitch('C', {step: 'B', octave: 4}) // {step: 'C', alter: 0, octave: 5}
 * @example nearestPitch('G', {step: 'C', octave: 4}) // {step: 'G', alter: 0, octave: 3}
 * @example nearestPitch('E', null) // {step: 'E', alter: 0, octave: 4}
 */
export function nearestPitch(step, reference, fifths = 0) {
  const alter = keyAlter(fifths, step);
  const here = reference ? diatonicIndex(reference) : diatonicIndex({step: 'C', octave: 4}) + 2;
  const base = STEPS.indexOf(step);
  const octave = Math.round((here - base) / STEPS_PER_OCTAVE);
  return {step, alter, octave};
}

/**
 * Pure function. Diatonic offset of a clef's bottom staff line (E4 for treble, G2 for bass ...).
 * @param {{sign: string, line: number, octaveChange?: number}} clef
 * @returns {number} Ladder position of the bottom line (diatonicIndex scale)
 * @example bottomLineIndex({sign: 'G', line: 2}) // 30   (E4)
 * @example bottomLineIndex({sign: 'F', line: 4}) // 18   (G2)
 * @example bottomLineIndex({sign: 'C', line: 3}) // 24   (F3)
 */
export function bottomLineIndex({sign, line, octaveChange = 0}) {
  const signIndex = {G: diatonicIndex({step: 'G', octave: 4}), F: diatonicIndex({step: 'F', octave: 3}), C: diatonicIndex({step: 'C', octave: 4})}[sign];
  if (signIndex === undefined) throw new Error(`Unknown clef sign ${sign}`);
  const bottomLine = 1, stepsPerLine = 2;
  return signIndex - (line - bottomLine) * stepsPerLine + octaveChange * STEPS_PER_OCTAVE;
}

/**
 * Pure function. Name of a pitch for labels.
 * @param {{step: string, alter?: number, octave: number}} pitch
 * @returns {string}
 * @example pitchName({step: 'F', alter: 1, octave: 3}) // 'F#3'
 */
export function pitchName({step, alter = 0, octave}) {
  const mark = alter > 0 ? '#'.repeat(alter) : 'b'.repeat(-alter);
  return `${step}${mark}${octave}`;
}

/**
 * Pure function. Name of a key signature.
 * @param {number} fifths
 * @param {boolean} [minor]
 * @returns {string}
 * @example keyName(2) // 'D major'
 * @example keyName(-3, true) // 'C minor'
 */
export function keyName(fifths, minor = false) {
  const majors = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
  const minors = ['Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'];
  const at = fifths + 7;
  return minor ? `${minors[at]} minor` : `${majors[at]} major`;
}
