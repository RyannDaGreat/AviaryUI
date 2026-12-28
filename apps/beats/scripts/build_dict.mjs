// Builds public/voice/cmudict.txt from the CMUdict source file.
//
//   node scripts/build_dict.mjs <path to cmudict.dict> [output path]
//
// Source: https://github.com/cmusphinx/cmudict (file cmudict.dict). Its licence text is in
// public/voice/cmudict-license.txt. The output is committed, so this only needs a re-run when the
// source dictionary changes. Format: see encodeDictionary in src/audio/voice/pronounce.js.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { encodeDictionary } from "../src/audio/voice/pronounce.js";

const DEFAULT_OUTPUT = fileURLToPath(new URL("../public/voice/cmudict.txt", import.meta.url));
const ALTERNATE_MARK = /\(\d+\)$/;
const COMMENT = /\s*#.*$/;
const STRESS_DIGIT = /[0-9]$/;

/**
 * Pure function. Phoneme symbol of a CMUdict symbol: stress digit removed (so AH0 is AH).
 *
 * @param {string} symbol
 * @returns {string}
 *
 * @example cmuSymbol("AH0") // "AH"
 * @example cmuSymbol("K") // "K"
 */
export function cmuSymbol(symbol) {
  return symbol.replace(STRESS_DIGIT, "");
}

/**
 * Pure function. Parses CMUdict source text into [word, phonemes] pairs sorted by code unit order.
 * Keeps the first pronunciation of each word, lowercases words, drops comments.
 *
 * @param {string} source - Contents of cmudict.dict
 * @returns {[string, string[]][]}
 *
 * @example parseCmudict("Hello HH AH0 L OW1 # hi\nhello(2) HH EH0 L OW1\na AH0").map(([w, p]) => w + ":" + p.join(" ")) // ["a:AH", "hello:HH AH L OW"]
 */
export function parseCmudict(source) {
  const entries = new Map();
  for (const line of source.split("\n")) {
    const [rawWord, ...symbols] = line.replace(COMMENT, "").trim().split(/\s+/);
    if (!rawWord || ALTERNATE_MARK.test(rawWord)) continue;
    const word = rawWord.toLowerCase();
    if (!entries.has(word)) entries.set(word, symbols.map(cmuSymbol));
  }
  return [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Command. Reads the source file and writes the encoded dictionary.
 *
 * @param {string} source - Path of cmudict.dict
 * @param {string} output - Path to write
 */
function build(source, output) {
  if (source === undefined) throw new Error("Usage: node scripts/build_dict.mjs <path to cmudict.dict> [output path]");
  const entries = parseCmudict(readFileSync(source, "utf8"));
  const text = encodeDictionary(entries);
  writeFileSync(output, text);
  console.log(`${entries.length} words, ${text.length} bytes -> ${output}`);
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) build(process.argv[2], process.argv[3] ?? DEFAULT_OUTPUT);
