/**
 * Phoneme table of the singing voice: acoustic targets for the ARPAbet symbols (no stress digits), in the source-filter
 * style of Klatt's 1980 synthesizer. Vowels are formant frequencies of an adult male voice (Peterson and Barney
 * averages, rounded); the voice's `formantShift` moves them for other voice sizes. Consonants are small recipes: a
 * place (where the formants start from), noise colour and strength, and timing.
 *
 * Formant arrays are [F1, F2, F3] in Hz; F4 and F5 are voice constants in synth.js. Times are seconds, amplitudes 0..1
 * relative to a full vowel. Everything here is plain data and pure helpers, so it loads in a worker and in node.
 */

/** Default formant bandwidths in Hz for F1..F5 (narrow enough to ring like a sung vowel). */
export const BANDWIDTHS = [70, 90, 140, 200, 250];
/** Fixed higher formants F4 and F5 of a male-sized voice, in Hz. */
export const UPPER_FORMANTS = [3500, 4500];

/** Monophthong vowels. `gain` evens out loudness between vowels (measured with agents/.scratchpad/beats2/voice/calibrate.mjs). */
export const VOWELS = {
  IY: {f: [270, 2290, 3010], gain: 1.115},
  IH: {f: [390, 1990, 2550], gain: 1.34},
  EH: {f: [530, 1840, 2480], gain: 1.35},
  AE: {f: [660, 1720, 2410], gain: 0.825},
  AA: {f: [730, 1090, 2440], gain: 0.92},
  AO: {f: [570, 840, 2410], gain: 0.96},
  UH: {f: [440, 1020, 2240], gain: 0.72},
  UW: {f: [310, 900, 2200], gain: 1.3},
  AH: {f: [640, 1190, 2390], gain: 0.8},
  AX: {f: [500, 1500, 2500], gain: 0.9},
  ER: {f: [490, 1350, 1690], gain: 1.01},
};

/** Diphthongs: the sung vowel holds the first target and glides to the second near the end. Targets are formant triples. */
export const DIPHTHONGS = {  // gain: as for VOWELS
  EY: {from: [500, 1900, 2550], to: [340, 2150, 2800], gain: 1.2},
  AY: {from: [730, 1150, 2440], to: [400, 1950, 2550], gain: 0.9},
  OY: {from: [570, 860, 2410], to: [400, 1950, 2550], gain: 0.95},
  AW: {from: [730, 1100, 2440], to: [420, 950, 2250], gain: 0.9},
  OW: {from: [500, 930, 2400], to: [370, 880, 2250], gain: 1.0},
};

/** Consonant places: [F1, F2, F3] the formants start from (or move towards) next to a vowel. */
export const LOCI = {
  labial: [220, 1000, 2200],
  alveolar: [230, 1750, 2650],
  velar: [230, 1500, 2300],
  palatal: [240, 2000, 2700],
};

/**
 * Consonant recipes. kind: "stop" | "fric" | "affr" | "nasal" | "glide" | "asp".
 * stop:  voiced, place, closure (s), burst {fc, bw, amp, dur}, asp (s of aspiration before a vowel, voiceless only)
 * fric:  voiced, place, dur, noise {fc, bw, amp}
 * affr:  a stop closure followed by a fricative: voiced, place, closure, noise {fc, bw, amp}, dur (the fricative's)
 * nasal: place, dur, zero (anti-resonance in Hz), f (formants of the murmur), amp
 * glide: f (formant targets), dur, amp (liquids and semivowels, voiced and vowel-like)
 * asp:   dur (breath through the neighbouring vowel's formants)
 */
export const CONSONANTS = {
  P:  {kind: "stop", voiced: false, place: "labial", closure: 0.050, burst: {fc: 1400, bw: 2600, amp: 1.0, dur: 0.012}, asp: 0.030},
  T:  {kind: "stop", voiced: false, place: "alveolar", closure: 0.045, burst: {fc: 4800, bw: 3200, amp: 1.0, dur: 0.012}, asp: 0.030},
  K:  {kind: "stop", voiced: false, place: "velar", closure: 0.050, burst: {fc: 2100, bw: 1400, amp: 1.5, dur: 0.016}, asp: 0.035},
  B:  {kind: "stop", voiced: true, place: "labial", closure: 0.040, burst: {fc: 1000, bw: 2400, amp: 0.3, dur: 0.008}, asp: 0},
  D:  {kind: "stop", voiced: true, place: "alveolar", closure: 0.035, burst: {fc: 4200, bw: 3000, amp: 0.45, dur: 0.008}, asp: 0},
  G:  {kind: "stop", voiced: true, place: "velar", closure: 0.040, burst: {fc: 2000, bw: 1400, amp: 0.4, dur: 0.010}, asp: 0},
  F:  {kind: "fric", voiced: false, place: "labial", dur: 0.100, noise: {fc: 5200, bw: 6000, amp: 0.28}},
  V:  {kind: "fric", voiced: true, place: "labial", dur: 0.080, noise: {fc: 5200, bw: 6000, amp: 0.3}},
  TH: {kind: "fric", voiced: false, place: "alveolar", dur: 0.095, noise: {fc: 5600, bw: 6000, amp: 0.2}},
  DH: {kind: "fric", voiced: true, place: "alveolar", dur: 0.060, noise: {fc: 5600, bw: 6000, amp: 0.16}},
  S:  {kind: "fric", voiced: false, place: "alveolar", dur: 0.115, noise: {fc: 6600, bw: 2600, amp: 0.72}},
  Z:  {kind: "fric", voiced: true, place: "alveolar", dur: 0.090, noise: {fc: 6400, bw: 2600, amp: 0.55}},
  SH: {kind: "fric", voiced: false, place: "palatal", dur: 0.120, noise: {fc: 3000, bw: 1800, amp: 1.5}},
  ZH: {kind: "fric", voiced: true, place: "palatal", dur: 0.090, noise: {fc: 2900, bw: 1800, amp: 0.9}},
  CH: {kind: "affr", voiced: false, place: "palatal", closure: 0.040, dur: 0.080, noise: {fc: 3000, bw: 1800, amp: 1.5}},
  JH: {kind: "affr", voiced: true, place: "palatal", closure: 0.035, dur: 0.065, noise: {fc: 2900, bw: 1800, amp: 0.9}},
  M:  {kind: "nasal", place: "labial", dur: 0.080, zero: 1000, f: [250, 1100, 2200], amp: 0.55},
  N:  {kind: "nasal", place: "alveolar", dur: 0.075, zero: 1700, f: [250, 1500, 2500], amp: 0.55},
  NG: {kind: "nasal", place: "velar", dur: 0.085, zero: 2300, f: [250, 1700, 2400], amp: 0.5},
  L:  {kind: "glide", f: [380, 1150, 2850], dur: 0.070, amp: 0.8},
  R:  {kind: "glide", f: [330, 1060, 1450], dur: 0.075, amp: 0.8},
  W:  {kind: "glide", f: [300, 650, 2150], dur: 0.065, amp: 0.8},
  Y:  {kind: "glide", f: [270, 2070, 3020], dur: 0.060, amp: 0.8},
  HH: {kind: "asp", dur: 0.070},
};

/** Consonants that can be held as the whole sound of a note (humming "M", a long "S"). */
export const SUSTAINABLE = new Set(["M", "N", "NG", "L", "R", "W", "Y", "Z", "ZH", "V", "DH", "S", "SH", "F", "TH", "HH"]);

/**
 * Pure function. Whether a symbol is a vowel (a monophthong or a diphthong).
 *
 * @param {string} symbol - ARPAbet
 * @returns {boolean}
 * @example isVowel("AA")  // true
 * @example isVowel("OW")  // true
 * @example isVowel("T")   // false
 */
export function isVowel(symbol) {
  return symbol in VOWELS || symbol in DIPHTHONGS;
}

/**
 * Pure function. Split a phoneme list into the consonants before the first vowel (onset), the sung vowel, and
 * everything after it (coda). A list with no vowel sings its first sustainable consonant (a hum or a long "S") with the
 * other consonants as onset and coda around it; a list with nothing sustainable is all onset (a stop or a click) and
 * gets no sung sound.
 *
 * @param {string[]} phonemes
 * @returns {{onset: string[], nucleus: string|null, coda: string[]}}
 * @example splitSyllable(["S", "T", "AA", "R", "T"])  // {onset: ["S", "T"], nucleus: "AA", coda: ["R", "T"]}
 * @example splitSyllable(["M"])                       // {onset: [], nucleus: "M", coda: []}
 * @example splitSyllable([])                          // {onset: [], nucleus: null, coda: []}
 */
export function splitSyllable(phonemes) {
  let at = phonemes.findIndex(isVowel);
  if (at < 0) at = phonemes.findIndex(symbol => SUSTAINABLE.has(symbol));
  if (at < 0) return {onset: [...phonemes], nucleus: null, coda: []};
  return {onset: phonemes.slice(0, at), nucleus: phonemes[at], coda: phonemes.slice(at + 1)};
}

/**
 * Pure function. Throws when a phoneme list has more than one vowel: one note sings one syllable. A diphthong (OW, AY)
 * is one vowel.
 *
 * @param {string[]} phonemes
 * @returns {string[]} the same list
 * @example checkOneSyllable(["HH", "AH"])        // ["HH", "AH"]
 * @example (() => { try { checkOneSyllable(["HH", "EH", "L", "OW"]); } catch (error) { return error.message.includes("2 vowels (EH, OW)"); } })()  // true
 */
export function checkOneSyllable(phonemes) {
  const vowels = phonemes.filter(isVowel);
  if (vowels.length > 1) throw new Error(`"${phonemes.join(" ")}" has ${vowels.length} vowels (${vowels.join(", ")}): one note sings one syllable. Give each syllable its own note.`);
  return phonemes;
}
