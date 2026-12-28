/**
 * Sample texts for specimens. Original or generic text only (pangrams, numerals); non-Latin families get a line in their own script.
 */

export const PRESETS = [
  {value: "sentence", label: "Sentence"}, {value: "name", label: "Family name"}, {value: "alphabet", label: "Alphabet"},
  {value: "numbers", label: "Numbers"}, {value: "paragraph", label: "Paragraph"},
];
export const SENTENCE = "Sphinx of black quartz, judge my vow";
export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz";
export const NUMBERS = "0123456789 £€$¥ 1/2 3/4 %&@#* (1999) [2026]";
export const PARAGRAPH = "The quick brown fox jumps over the lazy dog while a quiet penguin waddles across the ice, sliding on its belly toward open water. Good type is invisible until it is wrong, and then nobody can read anything else.";
export const HEADLINE = "Penguins Prefer Pretty Type";
export const GLYPH_LINES = ["Hamburgefonstiv 0123456789", "Quizzical jukebox waltz vexed my crypt", "ÀÉÎÕÜ àéîõü ÆØÅ ß ñ ç — – “quotes” ‘single’ …"];

/** Script lines for families whose bundled file is not Latin. */
const SCRIPT_SAMPLES = {
  khmer: "ភាសាខ្មែរ ជាភាសាផ្លូវការ", myanmar: "မြန်မာဘာသာစကား", tamil: "தமிழ் எழுத்துக்கள்", telugu: "తెలుగు అక్షరాలు",
  arabic: "نص عربي للمعاينة", hebrew: "טקסט לדוגמה בעברית", thai: "ตัวอักษรไทยสำหรับทดสอบ", devanagari: "देवनागरी लिपि का नमूना",
  bengali: "বাংলা লেখার নমুনা", gujarati: "ગુજરાતી લિપિનો નમૂનો", gurmukhi: "ਗੁਰਮੁਖੀ ਲਿਪੀ ਦਾ ਨਮੂਨਾ", kannada: "ಕನ್ನಡ ಲಿಪಿಯ ಮಾದರಿ",
  malayalam: "മലയാളം ലിപി മാതൃക", sinhala: "සිංහල අකුරු", lao: "ຕົວອັກສອນລາວ", armenian: "Հայերեն տառեր", georgian: "ქართული ასოები",
  ethiopic: "የኢትዮጵያ ፊደላት", cyrillic: "Съешь же ещё этих мягких булок", greek: "Ξεσκεπάζω την ψυχοφθόρα βδελυγμία",
};

/**
 * Pure function. The text a specimen of one family shows for a preset, unless the user typed their own.
 * @param {{name: string, subset: string}} entry - Catalogue entry (its bundled script decides the language)
 * @param {string} preset - One of PRESETS values
 * @param {string} custom - The user's own text; wins when not empty
 * @returns {string}
 * @example specimenText({name: "Lobster", subset: "latin"}, "name", "") // "Lobster"
 * @example specimenText({name: "Lobster", subset: "latin"}, "sentence", "Hi") // "Hi"
 * @example specimenText({name: "Khmer", subset: "khmer"}, "sentence", "") // "ភាសាខ្មែរ ជាភាសាផ្លូវការ"
 */
export function specimenText(entry, preset, custom) {
  if (custom.trim()) return custom;
  if (SCRIPT_SAMPLES[entry.subset] && entry.subset !== "latin") return SCRIPT_SAMPLES[entry.subset];
  return {sentence: SENTENCE, name: entry.name, alphabet: ALPHABET, numbers: NUMBERS, paragraph: PARAGRAPH}[preset] ?? SENTENCE;
}
