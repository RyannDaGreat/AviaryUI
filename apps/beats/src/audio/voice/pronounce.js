// Word -> phoneme list. Dictionary (CMUdict, first pronunciation) first, letter-to-sound rules otherwise.
// Phonemes are ARPAbet without stress digits. Works in the browser (Vite) and in node: nothing here
// touches a browser global at import time.
import { letterToSound } from "./lts.js";

/** The phoneme alphabet: the 39 CMUdict symbols plus AX (AH0 in CMUdict is mapped to AH, never AX). */
export const PHONEMES = [
  "AA", "AE", "AH", "AO", "AW", "AX", "AY", "B", "CH", "D", "DH", "EH", "ER", "EY", "F", "G", "HH", "IH", "IY",
  "JH", "K", "L", "M", "N", "NG", "OW", "OY", "P", "R", "S", "SH", "T", "TH", "UH", "UW", "V", "W", "Y", "Z", "ZH",
];

const VOWELS = new Set(["AA", "AE", "AH", "AO", "AW", "AX", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"]);
const SIBILANTS = new Set(["S", "Z", "SH", "ZH", "CH", "JH"]);
const VOICELESS = new Set(["P", "T", "K", "F", "TH"]);
const SYMBOLS = new Set(PHONEMES);

const DEFAULT_DICTIONARY_PATH = "voice/cmudict.txt";
// One file character per phoneme, indexed like PHONEMES. None is a tab or newline, which the file format uses.
const CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmn";
const CODE_BY_SYMBOL = new Map(PHONEMES.map((p, i) => [p, CODE_CHARS[i]]));
const SYMBOL_BY_CODE = new Map(PHONEMES.map((p, i) => [CODE_CHARS[i], p]));
const PREFIX_RADIX = 36;
// The shared-prefix length is stored as one base-36 character, so it cannot exceed 35 (a file format limit).
const MAX_SHARED_PREFIX = PREFIX_RADIX - 1;
const WORD_PHONEME_SEPARATOR = "\t";
const DIGIT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const POSSESSIVE_SUFFIX = "'s";
const EDGE_APOSTROPHES = /^'+|'+$/g;

let dictionary = null; // Map<word, coded phonemes>, null until loaded
let loading = null; // Promise of the load in flight (or finished), shared so loadDictionary is idempotent

/**
 * Pure function. True for the vowel phonemes (the ones that carry a sung syllable).
 *
 * @param {string} p - Phoneme symbol
 * @returns {boolean}
 *
 * @example isVowelPhoneme("AH") // true
 * @example isVowelPhoneme("NG") // false
 */
export function isVowelPhoneme(p) {
  return VOWELS.has(p);
}

/**
 * Pure function. Parses typed phonemes: space or comma separated, any case, stress digits dropped.
 * Throws an Error that lists every symbol that is not in PHONEMES.
 *
 * @param {string} text - e.g. "hh ah, l ow1"
 * @returns {string[]}
 *
 * @example parsePhonemes("hh ah, l ow1").join(" ") // "HH AH L OW"
 * @example parsePhonemes("").length // 0
 */
export function parsePhonemes(text) {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  const symbols = parts.map((part) => part.toUpperCase().replace(/[0-9]+$/, ""));
  const bad = parts.filter((_, i) => !SYMBOLS.has(symbols[i]));
  if (bad.length) throw new Error(`Unknown phoneme ${bad.map((b) => `"${b}"`).join(", ")}. Valid phonemes: ${PHONEMES.join(" ")}`);
  return symbols;
}

/**
 * Pure function. Phoneme list to the one-character-per-phoneme code used in the dictionary file.
 *
 * @param {string[]} phonemes - Symbols from PHONEMES
 * @returns {string}
 *
 * @example encodePhonemes(["K", "AE", "T"]) // "UBf"
 */
export function encodePhonemes(phonemes) {
  return phonemes.map((p) => CODE_BY_SYMBOL.get(p) ?? fail(`Cannot encode phoneme "${p}"`)).join("");
}

/**
 * Pure function. Inverse of encodePhonemes.
 *
 * @param {string} code - e.g. "UBf"
 * @returns {string[]}
 *
 * @example decodePhonemes("UBf").join(" ") // "K AE T"
 */
export function decodePhonemes(code) {
  return [...code].map((c) => SYMBOL_BY_CODE.get(c) ?? fail(`Cannot decode phoneme code "${c}"`));
}

/**
 * Pure function. Length of the common prefix of two strings, capped at MAX_SHARED_PREFIX.
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 *
 * @example sharedPrefix("cat", "cats") // 3
 * @example sharedPrefix("cat", "dog") // 0
 */
export function sharedPrefix(a, b) {
  const limit = Math.min(a.length, b.length, MAX_SHARED_PREFIX);
  let n = 0;
  while (n < limit && a[n] === b[n]) n++;
  return n;
}

/**
 * Pure function. Builds the dictionary file text: a header line with the alphabet, then one line per
 * word in sorted order: one base-36 character (prefix shared with the previous word), the rest of the
 * word, a tab, the phoneme code. Words must be sorted by code unit order and must not contain a tab.
 *
 * @param {[string, string[]][]} entries - [word, phonemes] pairs
 * @returns {string}
 *
 * @example encodeDictionary([["cat", ["K", "AE", "T"]], ["cats", ["K", "AE", "T", "S"]]]).split("\n")[2] // "3s\tUBfd"
 */
export function encodeDictionary(entries) {
  let previous = "";
  const lines = entries.map(([word, phonemes]) => {
    const shared = sharedPrefix(previous, word);
    previous = word;
    return shared.toString(PREFIX_RADIX) + word.slice(shared) + WORD_PHONEME_SEPARATOR + encodePhonemes(phonemes);
  });
  return [PHONEMES.join(" "), ...lines].join("\n");
}

/**
 * Pure function. Decodes dictionary file text into a Map from word to coded phonemes (decode lazily
 * with decodePhonemes). Throws if the file was built with a different alphabet.
 *
 * @param {string} text - Output of encodeDictionary
 * @returns {Map<string, string>}
 *
 * @example decodePhonemes(decodeDictionary(encodeDictionary([["hi", ["HH", "AY"]]])).get("hi")).join(" ") // "HH AY"
 */
export function decodeDictionary(text) {
  const [header, ...lines] = text.split("\n");
  if (header !== PHONEMES.join(" ")) throw new Error("The dictionary file uses a different phoneme alphabet. Rebuild it with scripts/build_dict.mjs.");
  const map = new Map();
  let previous = "";
  for (const line of lines) {
    if (!line) continue;
    const tab = line.indexOf(WORD_PHONEME_SEPARATOR);
    if (tab < 0) throw new Error(`Bad dictionary line: "${line}"`);
    const word = previous.slice(0, parseInt(line[0], PREFIX_RADIX)) + line.slice(1, tab);
    map.set(word, line.slice(tab + 1));
    previous = word;
  }
  return map;
}

/**
 * Command. Installs dictionary file text as the dictionary used by lookup and pronounce.
 * Use this in node, or anywhere the text is already in hand.
 *
 * @param {string} text - Contents of public/voice/cmudict.txt
 */
export function loadDictionaryFromText(text) {
  dictionary = decodeDictionary(text);
  loading = Promise.resolve();
}

/**
 * Command. Fetches and installs the dictionary. Idempotent: later calls share the first load.
 * Throws a clear Error when the fetch fails (the next call tries again).
 *
 * @param {string} [url] - Defaults to voice/cmudict.txt next to the page; outside a browser the caller must pass it
 * @returns {Promise<void>}
 */
export async function loadDictionary(url) {
  if (!loading) loading = fetchDictionary(url).catch((error) => { loading = null; throw error; });
  return loading;
}

/**
 * Command. Does the fetch for loadDictionary and installs the result.
 *
 * @param {string} [url]
 * @returns {Promise<void>}
 */
export async function fetchDictionary(url) {
  if (!url) {
    if (typeof document === "undefined") throw new Error("loadDictionary: no document here, pass the dictionary url");
    url = new URL(DEFAULT_DICTIONARY_PATH, document.baseURI).href;
  }
  const response = await fetch(url).catch((error) => {
    throw new Error(`Could not load the pronunciation dictionary from ${url}: ${error.message}`);
  });
  if (!response.ok) throw new Error(`Could not load the pronunciation dictionary from ${url} (HTTP ${response.status})`);
  dictionary = decodeDictionary(await response.text());
}

/**
 * Query. True once the dictionary is installed.
 *
 * @returns {boolean}
 */
export function dictionaryReady() {
  return dictionary !== null;
}

/**
 * Pure function. Lowercases a word, folds accents and curly apostrophes, and strips surrounding
 * punctuation. Apostrophes and hyphens stay (the dictionary has words like 'em and don't).
 *
 * @param {string} word
 * @returns {string}
 *
 * @example cleanWord("\u201cDon\u2019t!\u201d") // "don't"
 * @example cleanWord("Caf\u00e9,") // "cafe"
 * @example cleanWord("...") // ""
 */
export function cleanWord(word) {
  return word
    .toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
}

/**
 * Pure function. Suffix phonemes of a regular "'s": IH Z after sibilants, S after voiceless, else Z.
 *
 * @param {string[]} base - Phonemes of the base word
 * @returns {string[]}
 *
 * @example possessiveSuffix(["B", "UH", "S"]).join(" ") // "IH Z"
 * @example possessiveSuffix(["K", "AE", "T"]).join(" ") // "S"
 * @example possessiveSuffix(["D", "AO", "G"]).join(" ") // "Z"
 */
export function possessiveSuffix(base) {
  const last = base[base.length - 1];
  if (SIBILANTS.has(last)) return ["IH", "Z"];
  return VOICELESS.has(last) ? ["S"] : ["Z"];
}

/**
 * Query. Phonemes of a word from the dictionary only (never letter-to-sound). Case-insensitive,
 * ignores surrounding punctuation, and builds "'s" forms from the base word when the dictionary
 * lacks them. Null when unknown or when the dictionary is not loaded.
 *
 * @param {string} word
 * @returns {string[]|null}
 *
 * @example lookup("Hello!").join(" ") // "HH AH L OW"
 * @example lookup("zorble") // null
 */
export function lookup(word) {
  if (!dictionary) return null;
  const w = cleanWord(word);
  const direct = dictionary.get(w) ?? dictionary.get(w.replace(EDGE_APOSTROPHES, ""));
  if (direct) return decodePhonemes(direct);
  const base = w.endsWith(POSSESSIVE_SUFFIX) ? dictionary.get(w.slice(0, -POSSESSIVE_SUFFIX.length)) : null;
  if (!base) return null;
  const phonemes = decodePhonemes(base);
  return [...phonemes, ...possessiveSuffix(phonemes)];
}

/**
 * Query. Phonemes of a word, never null: the dictionary when loaded and the word is known, otherwise
 * letter-to-sound. Digit strings are read digit by digit; unknown hyphenated words are read piece by
 * piece. Empty input gives an empty list.
 *
 * @param {string} word
 * @returns {string[]}
 *
 * @example pronounce("hello").join(" ") // "HH AH L OW"
 * @example pronounce("").length // 0
 * @example pronounce("zorble").join(" ") // "Z AO R B AH L"
 */
export function pronounce(word) {
  const w = cleanWord(word);
  if (!w) return [];
  const known = lookup(w);
  if (known) return known;
  if (/^[0-9]+$/.test(w)) return [...w].flatMap((digit) => pronounce(DIGIT_WORDS[Number(digit)]));
  if (w.includes("-")) return w.split("-").flatMap(pronounce);
  return letterToSound(w);
}

/**
 * Pure function (always throws). Throws an Error with the given message, so an expression can fail loudly.
 *
 * @param {string} message
 */
export function fail(message) {
  throw new Error(message);
}
