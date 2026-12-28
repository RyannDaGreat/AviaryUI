/**
 * Sung parts for the demo songs: melody text plus lyric text become voice notes (`lyric` and `ph` on every note), one
 * syllable per note, checked bar by bar. The phonemes come from `lyricTokens.js`, which `agents/.scratchpad/beats2/bake_lyrics.mjs`
 * writes from `lyricsText.js`; a demo therefore sings the same before and after the pronunciation dictionary has loaded.
 */
import {BAR, melody} from "./compose.js";
import {TOKENS} from "./lyricTokens.js";

/** The hold lyric of the voice instrument (melisma): "_" keeps the vowel of the note before. */
const HOLD = "_";
/** Semitones from the key's root to each degree of a major scale. */
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];

/**
 * Pure function. Voice note specs for consecutive bars: bar `i` of melody text gets bar `i` of lyric text. Every sung
 * note of a bar takes one syllable, so a bar whose note count differs from its syllable count throws (naming the bar).
 *
 * Args:
 *     melodyBars (string[]): one melody() text per bar
 *     lyricBars (string[]): one lyric text per bar, as written in lyricsText.js
 *     options: melody() options (vel, gate, stepTicks); `offset` is added to every start tick; `tokens` is a baked lyric table
 *         shaped like lyricTokens.js (a song with its own word and token files passes its own)
 *
 * Returns:
 *     {tick, pitch, dur, vel, lyric, ph}[]
 *
 * Examples:
 *     >>> sing(["C5:2 D5:2 E5:2 F5:2 G5:4 A5:4"], ["Snow day, snow day, let's go"]).map(n => n.lyric)  // ["Snow", "day", "snow", "day", "let's", "go"]
 *     >>> sing(["C5:4 D5:4 E5:8"], ["Snow day, snow day, let's go"])  // throws: bar 1 has 6 syllables but its melody has 3 notes
 */
export function sing(melodyBars, lyricBars, {offset = 0, tokens: baked = TOKENS, ...options} = {}) {
  if (melodyBars.length !== lyricBars.length) throw new Error(`sing: ${melodyBars.length} bars of melody but ${lyricBars.length} bars of lyrics`);
  return melodyBars.flatMap((text, bar) => {
    const tokens = baked[lyricBars[bar]];
    if (!tokens) throw new Error(`sing: bar ${bar + 1} "${lyricBars[bar]}" is not in lyricTokens.js; run agents/.scratchpad/beats2/bake_lyrics.mjs`);
    const notes = melody(text, {...options, offset: offset + bar * BAR});
    if (notes.length !== tokens.length) throw new Error(`sing: bar ${bar + 1} "${lyricBars[bar]}" has ${tokens.length} syllables but its melody "${text}" has ${notes.length} notes`);
    return notes.map((note, index) => {
      const [lyric, phonemes] = tokens[index];
      return {...note, lyric, ph: lyric === HOLD ? [] : phonemes.split(" ")};
    });
  });
}

/**
 * Pure function. Notes moved `steps` scale degrees along a major scale (a harmony part): a note of the scale moves to the
 * degree that many steps away; a note outside it moves like the scale tone just below it. Steps may be negative.
 *
 * Args:
 *     notes ({pitch: number}[])
 *     keyRoot (number): MIDI pitch (or pitch class) of the key's root
 *     steps (number): scale degrees (-2 is a third below)
 *
 * Examples:
 *     >>> diatonicShift([{pitch: 74}], 69, -2).map(n => n.pitch)  // [71]  (D5 in A major, a third below: B4)
 *     >>> diatonicShift([{pitch: 73}], 69, -2).map(n => n.pitch)  // [69]  (C#5 a third below: A4)
 *     >>> diatonicShift([{pitch: 60}], 60, 7).map(n => n.pitch)   // [72]  (a seventh step is one octave)
 */
export function diatonicShift(notes, keyRoot, steps) {
  const degreeOf = pitch => {
    const octave = Math.floor((pitch - keyRoot) / 12);
    const within = pitch - keyRoot - 12 * octave;
    const below = MAJOR_SCALE.findLastIndex(tone => tone <= within);
    return octave * MAJOR_SCALE.length + below;
  };
  const pitchOf = degree => {
    const octave = Math.floor(degree / MAJOR_SCALE.length);
    return keyRoot + 12 * octave + MAJOR_SCALE[degree - octave * MAJOR_SCALE.length];
  };
  return notes.map(note => ({...note, pitch: pitchOf(degreeOf(note.pitch) + steps)}));
}
