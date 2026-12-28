// Lyric text -> one token per sung note: {text, ph, hold}.
import { lookup, parsePhonemes, pronounce } from "./pronounce.js";
import { splitWord, syllabify } from "./syllables.js";

const TOKEN_PATTERN = /\[[^\]]*\]|\S+/g; // a [bracketed phoneme token] (may hold spaces) or any run of non-space
const HOLD_MARKS = new Set(["_", "~", "-"]);
const PHRASE_MARKS = new Set(["/", "|"]);
const WORD_SEPARATOR = /[^\p{L}\p{N}'\-]+/u; // punctuation inside a token that splits it into words
const EDGE_MARKS = /^['-]+|['-]+$/g;
const CURLY_APOSTROPHES = /[\u2018\u2019]/g;

/**
 * Pure function. A note token.
 *
 * @param {string} text - Display text
 * @param {string[]} ph - Phonemes
 * @param {boolean} [hold] - True for a melisma hold
 * @returns {{text: string, ph: string[], hold: boolean}}
 *
 * @example makeToken("la", ["L", "AA"]).hold // false
 */
export function makeToken(text, ph, hold = false) {
  return { text, ph, hold };
}

/**
 * Query. Tokens of a word written with explicit hyphens ("pen-guin"): one token per piece. When the
 * pieces joined are a dictionary word with the same number of syllables, the pieces take the
 * syllables of that word; otherwise each piece is pronounced on its own.
 *
 * @param {string[]} pieces - Two or more hyphen-separated pieces
 * @returns {{text: string, ph: string[], hold: boolean}[]}
 *
 * @example hyphenatedTokens(["pen", "guin"]).map((t) => t.ph.join(" ")) // ["P EH NG", "G W AH N"]
 */
export function hyphenatedTokens(pieces) {
  const joined = pieces.join("");
  const whole = lookup(joined) ? syllabify(pronounce(joined)) : null;
  const fits = whole?.length === pieces.length;
  return pieces.map((text, i) => makeToken(text, fits ? whole[i] : pronounce(text)));
}

/**
 * Query. Tokens of one whitespace-free chunk of text that is not a mark or a bracket token.
 * Punctuation is dropped (apostrophes inside words stay) and punctuation in the middle splits words.
 *
 * @param {string} chunk
 * @returns {{text: string, ph: string[], hold: boolean}[]}
 *
 * @example wordTokens("\u201cHello,\u201d").map((t) => t.text) // ["He", "llo"]
 * @example wordTokens("don't").map((t) => t.text) // ["don't"]
 */
export function wordTokens(chunk) {
  const words = chunk.replace(CURLY_APOSTROPHES, "'").split(WORD_SEPARATOR).map((w) => w.replace(EDGE_MARKS, "")).filter(Boolean);
  return words.flatMap((word) => {
    const pieces = word.split("-").filter(Boolean);
    return pieces.length > 1 ? hyphenatedTokens(pieces) : splitWord(word).map(({ text, ph }) => makeToken(text, ph));
  });
}

/**
 * Query. Turns one whitespace-free chunk of lyric text into tokens:
 * a hold mark gives a hold token, phrase marks give nothing, [phonemes] give a manual token.
 *
 * @param {string} raw - A bracket token or a run of non-space characters
 * @returns {{text: string, ph: string[], hold: boolean}[]}
 *
 * @example chunkTokens("[HH AH]")[0].ph // ["HH", "AH"]
 * @example chunkTokens("~") // [{"text": "", "ph": [], "hold": true}]
 * @example chunkTokens("|").length // 0
 */
export function chunkTokens(raw) {
  if (HOLD_MARKS.has(raw)) return [makeToken("", [], true)];
  if (PHRASE_MARKS.has(raw)) return [];
  if (raw.startsWith("[") && raw.endsWith("]")) {
    const inner = raw.slice(1, -1).trim();
    const ph = parsePhonemes(inner);
    if (!ph.length) throw new Error("Empty phoneme token: [] has no phonemes");
    return [makeToken(inner, ph)];
  }
  if (/[[\]]/.test(raw)) throw new Error(`Unbalanced bracket in "${raw}". Write phoneme tokens like [AH] or [HH AH].`);
  return wordTokens(raw);
}

/**
 * Query. All tokens of a lyric text, in order, one per note. Words become syllables (see
 * splitWord), explicit hyphens ("pen-guin") are syllable breaks, "_" "~" or "-" alone hold the
 * previous vowel, "/" and "|" alone are phrase marks (no note), [AH] or [HH AH] set phonemes by
 * hand. Throws on an unknown phoneme or an unbalanced bracket.
 *
 * @param {string} text
 * @returns {{text: string, ph: string[], hold: boolean}[]}
 *
 * @example tokenizeLyrics("Hello, world").map((t) => t.text) // ["He", "llo", "world"]
 * @example tokenizeLyrics("pen-guin _").map((t) => t.ph.join(" ") + (t.hold ? "(hold)" : "")) // ["P EH NG", "G W AH N", "(hold)"]
 * @example tokenizeLyrics("don't [HH AH] / baby").map((t) => t.text) // ["don't", "HH AH", "ba", "by"]
 * @example tokenizeLyrics("  \n ").length // 0
 */
export function tokenizeLyrics(text) {
  return [...text.matchAll(TOKEN_PATTERN)].flatMap(([raw]) => chunkTokens(raw));
}

/**
 * Query. Number of notes a lyric text needs.
 *
 * @param {string} text
 * @returns {number}
 *
 * @example syllableCount("Hello world _") // 4
 */
export function syllableCount(text) {
  return tokenizeLyrics(text).length;
}
