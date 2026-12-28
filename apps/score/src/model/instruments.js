/**
 * Which synth instrument plays a part, guessed from its name or its General MIDI program. The ids match the synth's INSTRUMENTS.
 */

/** Part-name patterns, first match wins. Order matters: "contrabass" before "bass", "double bass" before "bass". */
const NAME_PATTERNS = [
  [/contrabass|double bass|kontrabass/i, 'contrabass'], [/violoncello|cello|violone/i, 'cello'], [/viola/i, 'viola'], [/violin|fiddle/i, 'violin'],
  [/harpsichord|cembalo|clavecin/i, 'harpsichord'], [/organ|orgel/i, 'organ'], [/guitar|lute|ukulele|banjo/i, 'guitar'], [/harp/i, 'harp'],
  [/piano|klavier|keyboard|pianoforte/i, 'piano'], [/trumpet|cornet|flugelhorn/i, 'trumpet'], [/horn|trombone|tuba|brass/i, 'horn'], [/oboe|bassoon|english horn/i, 'oboe'],
  [/clarinet/i, 'clarinet'], [/flute|piccolo|recorder|fife/i, 'flute'], [/marimba|xylophone|vibraphone|glockenspiel|celesta/i, 'marimba'], [/music box/i, 'music-box'],
  [/^(soprano|alto|tenor|bass|baritone|mezzo|voice|vocal|choir|chor|sop\.?|s\.?|a\.?|t\.?|b\.?)\b/i, 'choir'], [/strings|string ensemble/i, 'strings'], [/synth|lead/i, 'synth-lead'],
];
/** General MIDI program ranges (inclusive) -> instrument id, for files that carry a program number. */
const PROGRAM_RANGES = [
  [0, 5, 'piano'], [6, 7, 'harpsichord'], [8, 9, 'marimba'], [10, 10, 'music-box'], [11, 15, 'marimba'], [16, 20, 'organ'], [21, 23, 'organ'], [24, 31, 'guitar'], [32, 39, 'bass'],
  [40, 40, 'violin'], [41, 41, 'viola'], [42, 42, 'cello'], [43, 43, 'contrabass'], [44, 45, 'strings'], [46, 46, 'harp'], [47, 51, 'strings'], [52, 54, 'choir'], [56, 58, 'trumpet'],
  [60, 63, 'horn'], [64, 70, 'oboe'], [71, 71, 'clarinet'], [72, 79, 'flute'], [80, 87, 'synth-lead'],
];
const DEFAULT_INSTRUMENT = 'piano';

/**
 * Pure function. Instrument id for a part.
 * @param {string} name Part name from the file
 * @param {number} [program] General MIDI program, when the file has one
 * @returns {string}
 * @example guessInstrument('Violin I') // 'violin'
 * @example guessInstrument('Soprano') // 'choir'
 * @example guessInstrument('Part 3', 73) // 'flute'
 */
export function guessInstrument(name, program) {
  const byName = NAME_PATTERNS.find(([pattern]) => pattern.test(name.trim()));
  if (byName) return byName[1];
  const byProgram = PROGRAM_RANGES.find(([low, high]) => program !== undefined && program >= low && program <= high);
  return byProgram?.[2] ?? DEFAULT_INSTRUMENT;
}
