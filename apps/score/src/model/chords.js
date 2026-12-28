/**
 * Chord symbols: text such as "F#m7/A" <-> {root, alter, kind, text, bass?} in the MusicXML vocabulary.
 * Everything here is pure.
 */

/** Typed suffix -> MusicXML chord kind. Longest suffixes first, so "maj7" is not read as "m" + "aj7". */
const KINDS = [
  ['maj13', 'major-13th'], ['maj9', 'major-ninth'], ['maj7', 'major-seventh'], ['M7', 'major-seventh'], ['m7b5', 'half-diminished'],
  ['min7', 'minor-seventh'], ['dim7', 'diminished-seventh'], ['m13', 'minor-13th'], ['m11', 'minor-11th'], ['m9', 'minor-ninth'], ['m7', 'minor-seventh'],
  ['m6', 'minor-sixth'], ['min', 'minor'], ['dim', 'diminished'], ['aug', 'augmented'], ['sus4', 'suspended-fourth'], ['sus2', 'suspended-second'],
  ['sus', 'suspended-fourth'], ['13', 'dominant-13th'], ['11', 'dominant-11th'], ['9', 'dominant-ninth'], ['7', 'dominant'], ['6', 'major-sixth'],
  ['5', 'power'], ['m', 'minor'], ['', 'major'],
];
const SHARP = '#', FLAT = 'b';

/**
 * Pure function. Parse chord text.
 * @param {string} text
 * @returns {{root: string, alter: number, kind: string, text: string, bass?: {step: string, alter: number}}|null} null when it is not a chord
 * @example parseChord('Am7') // {root: 'A', alter: 0, kind: 'minor-seventh', text: 'm7'}
 * @example parseChord('F#/A#') // {root: 'F', alter: 1, kind: 'major', text: '', bass: {step: 'A', alter: 1}}
 * @example parseChord('hello') // null
 */
export function parseChord(text) {
  const match = /^\s*([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?\s*$/.exec(text);
  if (!match) return null;
  const [, root, accidental, suffix, bassStep, bassAccidental] = match;
  const kind = KINDS.find(([typed]) => typed === suffix)?.[1] ?? (/^[0-9a-z#b()+-]*\d[0-9a-z#b()+-]*$/.test(suffix) ? 'other' : undefined);  // an extension such as 7b9 or add11 shows as typed
  if (kind === undefined) return null;
  const alter = accidental === SHARP ? 1 : accidental === FLAT ? -1 : 0;
  const chord = {root, alter, kind, text: suffix};
  if (bassStep) chord.bass = {step: bassStep, alter: bassAccidental === SHARP ? 1 : bassAccidental === FLAT ? -1 : 0};
  return chord;
}

/**
 * Pure function. Chord text as typed.
 * @param {{root: string, alter: number, text: string, bass?: {step: string, alter: number}}} chord
 * @returns {string}
 * @example formatChord({root: 'B', alter: -1, kind: 'major', text: '', bass: {step: 'D', alter: 0}}) // 'Bb/D'
 */
export function formatChord({root, alter, text, bass}) {
  const mark = a => (a > 0 ? SHARP : a < 0 ? FLAT : '');
  return `${root}${mark(alter)}${text}${bass ? `/${bass.step}${mark(bass.alter)}` : ''}`;
}
