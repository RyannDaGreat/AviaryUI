// Splitting words into sung syllables: phonemes by legal English onsets, spelling to match.
import Hypher from "hypher";
import english from "hyphenation.en-us";
import { isVowelPhoneme, pronounce } from "./pronounce.js";

const hypher = new Hypher(english);

const SINGLE_ONSETS = "B CH D DH F G HH JH K L M N P R S SH T TH V W Y Z ZH".split(" "); // every consonant except NG

/**
 * Pure function. Two-phoneme clusters: each of the space-separated first phonemes followed by the second.
 *
 * @param {string} firsts - e.g. "P B"
 * @param {string} second - e.g. "L"
 * @returns {string[]}
 *
 * @example clusters("P B", "L") // ["P L", "B L"]
 */
export function clusters(firsts, second) {
  return firsts.split(" ").map((first) => `${first} ${second}`);
}

const LIQUID_CLUSTERS = [...clusters("P B K G F", "L"), ...clusters("P B T D K G F TH SH", "R")];
const GLIDE_CLUSTERS = clusters("P B T D K G M N F V L S Z HH TH", "Y");
const OTHER_CLUSTERS = [...clusters("K G T D S TH", "W"), "S L", "S M", "S N"];
// S + stop clusters (S P, S T, S K, S P R ...) only open a syllable at the start of the word. In the
// middle of a word the S stays with the previous syllable: "B AE S | K AH T", as in basket.
const MEDIAL_ONSETS = new Set([...SINGLE_ONSETS, ...LIQUID_CLUSTERS, ...GLIDE_CLUSTERS, ...OTHER_CLUSTERS]);

const HYPHEN_VOTE = 2; // hyphenation patterns are more reliable than the vowel-group guess, so they count double
const GROUP_VOTE = 1;
const VOWEL_LETTERS = /[aeiou]/i;
const VOWEL_GROUP = /[aeiouy]+/gi;
const CONSONANT_UNIT = /ch|sh|th|ph|gh|ck|ng|wh|./gi; // digraphs count as one consonant
const EDGE_PUNCTUATION = /^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu;

/**
 * Pure function. True when the phonemes form a legal onset in the middle of a word (empty is legal).
 *
 * @param {string[]} cluster
 * @returns {boolean}
 *
 * @example isMedialOnset(["K", "R"]) // true
 * @example isMedialOnset(["S", "K"]) // false
 */
export function isMedialOnset(cluster) {
  return cluster.length === 0 || MEDIAL_ONSETS.has(cluster.join(" "));
}

/**
 * Pure function. Splits a phoneme list into syllables: one vowel nucleus each, consonants between
 * two nuclei go to the next syllable as far as they form a legal onset (maximal onset), the rest
 * stay with the previous one. Leading consonants join the first syllable, trailing ones the last.
 * A list with no vowel is one syllable. ER and AH count as vowels like every other vowel.
 *
 * @param {string[]} phonemes
 * @returns {string[][]}
 *
 * @example syllabify("HH AH L OW".split(" ")).map((s) => s.join(" ")) // ["HH AH", "L OW"]
 * @example syllabify("B AE S K AH T".split(" ")).map((s) => s.join(" ")) // ["B AE S", "K AH T"]
 * @example syllabify("S T AA R".split(" ")).map((s) => s.join(" ")) // ["S T AA R"]
 * @example syllabify("HH M".split(" ")).map((s) => s.join(" ")) // ["HH M"]
 */
export function syllabify(phonemes) {
  const nuclei = phonemes.flatMap((p, i) => (isVowelPhoneme(p) ? [i] : []));
  if (!nuclei.length) return [phonemes];
  const starts = [0];
  nuclei.slice(1).forEach((nucleus, k) => {
    const between = phonemes.slice(nuclei[k] + 1, nucleus);
    let coda = 0; // phonemes that stay with the previous syllable; an empty onset is always legal
    while (!isMedialOnset(between.slice(coda))) coda++;
    starts.push(nuclei[k] + 1 + coda);
  });
  return starts.map((start, i) => phonemes.slice(start, starts[i + 1] ?? phonemes.length));
}

/**
 * Pure function. Cuts a string at the given indexes. Indexes must not decrease.
 *
 * @param {string} text
 * @param {number[]} breaks - Cut positions
 * @returns {string[]}
 *
 * @example piecesFromBreaks("hello", [2]) // ["he", "llo"]
 */
export function piecesFromBreaks(text, breaks) {
  const bounds = [0, ...breaks, text.length];
  return bounds.slice(1).map((end, i) => text.slice(bounds[i], end));
}

/**
 * Pure function. Cut positions that spread a string evenly over n pieces (the last resort).
 *
 * @param {number} length - String length
 * @param {number} n - Number of pieces
 * @returns {number[]} n - 1 cut positions
 *
 * @example evenBreaks(10, 3) // [3, 6]
 */
export function evenBreaks(length, n) {
  return Array.from({ length: n - 1 }, (_, i) => Math.floor(((i + 1) * length) / n));
}

/**
 * Pure function. Cut positions of the hyphenation patterns (hypher, en-us). Null when the word has
 * characters other than letters, which the patterns do not cover.
 *
 * @param {string} text
 * @returns {number[]|null}
 *
 * @example hyphenBreaks("beautiful") // [4, 6]
 * @example hyphenBreaks("don't") // null
 */
export function hyphenBreaks(text) {
  if (!/^\p{L}+$/u.test(text)) return null;
  const pieces = hypher.hyphenate(text);
  if (pieces.join("") !== text) throw new Error(`Hyphenation changed the letters of "${text}"`);
  return pieces.slice(0, -1).map((_, i) => pieces.slice(0, i + 1).join("").length);
}

/**
 * Pure function. The runs of vowel letters (a e i o u y) of a spelling. A leading y before a vowel
 * is a consonant and is left out.
 *
 * @param {string} text
 * @returns {{start: number, end: number}[]} Letter index ranges, end exclusive
 *
 * @example vowelGroups("yellow") // [{"start": 1, "end": 2}, {"start": 4, "end": 5}]
 * @example vowelGroups("beautiful") // [{"start": 1, "end": 4}, {"start": 5, "end": 6}, {"start": 7, "end": 8}]
 */
export function vowelGroups(text) {
  const groups = [...text.matchAll(VOWEL_GROUP)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  if (groups[0]?.start === 0 && /^y[aeiou]/i.test(text)) groups[0].start = 1;
  return groups;
}

/**
 * Pure function. One cut between each pair of neighbouring vowel groups: before a single consonant
 * (digraphs such as "th" count as one), after the first consonant of a cluster.
 *
 * @param {string} text
 * @param {{start: number, end: number}[]} groups - From vowelGroups
 * @returns {number[]} groups.length - 1 cut positions
 *
 * @example groupCuts("basket", vowelGroups("basket")) // [3]
 * @example groupCuts("mother", vowelGroups("mother")) // [2]
 */
export function groupCuts(text, groups) {
  return groups.slice(1).map((group, i) => {
    const units = text.slice(groups[i].end, group.start).match(CONSONANT_UNIT) ?? [];
    return groups[i].end + (units.length > 1 ? units[0].length : 0);
  });
}

/**
 * Pure function. Cut positions from the vowel groups of the spelling when their number fits n
 * syllables. A final lone "e" is skipped when there is one group too many (silent e, as in make).
 *
 * @param {string} text
 * @param {number} n - Wanted number of syllables
 * @returns {number[]|null} The cuts, or null when the group count cannot give n syllables
 *
 * @example vowelGroupBreaks("fire", 2) // [2]
 * @example vowelGroupBreaks("make", 1) // []
 * @example vowelGroupBreaks("strength", 2) // null
 */
export function vowelGroupBreaks(text, n) {
  let groups = vowelGroups(text);
  const last = groups[n];
  if (groups.length === n + 1 && last.end === text.length && /^e$/i.test(text.slice(last.start, last.end))) groups = groups.slice(0, n);
  return groups.length === n ? groupCuts(text, groups) : null;
}

/**
 * Pure function. Picks k cuts from scored candidates: highest score first, ties go to the cut
 * closest to an even spacing. Null when there are fewer than k candidates.
 *
 * @param {number} length - String length
 * @param {Map<number, number>} scores - Cut position -> score
 * @param {number} k - Number of cuts wanted
 * @returns {number[]|null} Sorted cut positions
 *
 * @example chooseBreaks(11, new Map([[2, 3], [4, 1], [5, 2], [7, 1], [8, 2]]), 2) // [2, 8]
 * @example chooseBreaks(5, new Map([[2, 1]]), 2) // null
 */
export function chooseBreaks(length, scores, k) {
  if (scores.size < k) return null;
  const ideal = evenBreaks(length, k + 1);
  const gap = (pos) => Math.min(...ideal.map((i) => Math.abs(i - pos)));
  const ranked = [...scores].sort(([a, scoreA], [b, scoreB]) => scoreB - scoreA || gap(a) - gap(b));
  return ranked.slice(0, k).map(([pos]) => pos).sort((a, b) => a - b);
}

/**
 * Pure function. Cuts for a word whose hyphenation and vowel groups each give the wrong count:
 * both sources vote for their cuts (hyphenation counts double) and chooseBreaks picks k.
 *
 * @param {string} text
 * @param {number} k - Number of cuts wanted
 * @returns {number[]|null}
 *
 * @example mixedBreaks("everything", 2) // [3, 5]
 */
export function mixedBreaks(text, k) {
  const scores = new Map();
  const vote = (pos, weight) => scores.set(pos, (scores.get(pos) ?? 0) + weight);
  (hyphenBreaks(text) ?? []).forEach((pos) => vote(pos, HYPHEN_VOTE));
  groupCuts(text, vowelGroups(text)).forEach((pos) => vote(pos, GROUP_VOTE));
  return chooseBreaks(text.length, scores, k);
}

/**
 * Pure function. Moves a cut one letter left when it sits inside a doubled consonant and the
 * syllable before it is open (ends in a vowel sound): "hel|lo" becomes "he|llo".
 *
 * @param {string} text
 * @param {number[]} breaks
 * @param {string[][]} syllables - Phonemes per syllable, same count as the pieces
 * @returns {number[]}
 *
 * @example shiftDoubledBreaks("hello", [3], [["HH", "AH"], ["L", "OW"]]) // [2]
 * @example shiftDoubledBreaks("bookkeeper", [4], [["B", "UH", "K"], ["K", "IY"]]) // [4]
 */
export function shiftDoubledBreaks(text, breaks, syllables) {
  return breaks.map((b, i) => {
    const doubled = text[b - 1]?.toLowerCase() === text[b]?.toLowerCase() && !VOWEL_LETTERS.test(text[b]);
    const openBefore = isVowelPhoneme(syllables[i].at(-1));
    const roomLeft = b - 1 > (breaks[i - 1] ?? 0);
    return doubled && openBefore && roomLeft ? b - 1 : b;
  });
}

/**
 * Pure function. Splits a word's spelling into one piece per syllable, pieces joined give back the
 * exact text. Tries hyphenation patterns, then vowel groups, then a vote of both, then an even split; the piece count
 * always equals the syllable count (a word with 0 or 1 syllables stays whole). With more syllables
 * than letters some pieces are empty.
 *
 * @param {string} text - Spelling, e.g. "hello"
 * @param {string[][]} syllables - Phonemes per syllable
 * @returns {string[]}
 *
 * @example spellingPieces("hello", [["HH", "AH"], ["L", "OW"]]) // ["he", "llo"]
 * @example spellingPieces("fire", [["F", "AY"], ["ER"]]) // ["fi", "re"]
 * @example spellingPieces("xyz", [["EH", "K"], ["S"], ["Z"]]) // ["x", "y", "z"]
 */
export function spellingPieces(text, syllables) {
  const n = syllables.length;
  if (n <= 1) return [text];
  const found = [hyphenBreaks(text), vowelGroupBreaks(text, n)].find((b) => b?.length === n - 1) ?? mixedBreaks(text, n - 1);
  return piecesFromBreaks(text, found ? shiftDoubledBreaks(text, found, syllables) : evenBreaks(text.length, n));
}

/**
 * Query. One entry per sung syllable of a word: the phonemes of pronounce(word) syllabified, and
 * the spelling cut into the same number of pieces. Surrounding punctuation is dropped; the pieces
 * joined are the word as typed. A word without a vowel sound is a single entry.
 *
 * @param {string} word
 * @returns {{text: string, ph: string[]}[]}
 *
 * @example splitWord("hello").map((s) => s.text + "/" + s.ph.join(" ")) // ["he/HH AH", "llo/L OW"]
 * @example splitWord("beautiful").map((s) => s.text) // ["beau", "ti", "ful"]
 * @example splitWord("hmm").length // 1
 * @example splitWord("").length // 0
 */
export function splitWord(word) {
  const text = word.replace(EDGE_PUNCTUATION, "");
  if (!text) return [];
  const syllables = syllabify(pronounce(text));
  return spellingPieces(text, syllables).map((piece, i) => ({ text: piece, ph: syllables[i] }));
}
