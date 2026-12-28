/**
 * Transcript model for Penguin Transcribe: grouping, retiming after edits, find/replace and exports.
 *
 * Word: {text, start, end} (seconds; text keeps its leading separator, e.g. " And").
 * Segment: {id, words}. Transcript: {language, segments}.
 */

const PARAGRAPH_PAUSE = 1.2; // seconds of silence that reads as a paragraph break in speech
const SENTENCE_SPLIT_DURATION = 12; // seconds; at a sentence end, a segment this long holds ~1-3 sentences
const SENTENCE_SPLIT_WORDS = 40; // words; same as above, for fast speech
const MAX_SEGMENT_DURATION = 30; // seconds; longer paragraphs are hard to scan and edit
const ID_LENGTH = 8; // 36^8 ≈ 2.8e12 ids, so collisions are negligible in any transcript
const ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const SUBTITLE_MAX_LINE_CHARS = 42; // common broadcast subtitle line length
const SUBTITLE_MAX_LINES = 2; // broadcast subtitles show at most two lines
const SUBTITLE_MAX_DURATION = 7; // seconds; common maximum on-screen time for one cue
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const SECONDS_PER_HOUR = SECONDS_PER_MINUTE * MINUTES_PER_HOUR;
const JSON_FORMAT = "penguin-transcribe";
const JSON_VERSION = 1;
const JSON_INDENT = 2; // human-readable files
const CLOSERS = "[\"'”’)\\]}»」』）\\s]*"; // closing quotes/brackets that may follow end punctuation (French sets a space before »)
const SENTENCE_END = new RegExp(`[.?!…。？！]${CLOSERS}$`);
const CUE_BREAK_END = new RegExp(`[,.?!;:…，。？！；：、]${CLOSERS}$`);
const CJK = "\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}ー"; // scripts written without spaces (not Hangul)
// French typography spaces off « » ! ? : ; from their word; those marks stay with the word, never a word of their own.
const FRENCH_OPENER = "(?:«[ \\u00a0\\u202f]+)?";
const FRENCH_CLOSERS = "(?:[ \\u00a0\\u202f]+[!?:;»]+(?=\\s|$))*";
const TOKEN = new RegExp(`\\s*${FRENCH_OPENER}\\p{P}*(?:[${CJK}]|[^\\s${CJK}]+)\\p{P}*${FRENCH_CLOSERS}`, "gu");
const WORD_CHAR = "[\\p{L}\\p{N}_]"; // for whole-word search; Unicode-aware unlike \b

// ---------- time formatting ----------

/**
 * Pure function. Throws a RangeError unless seconds is a finite number >= 0.
 *
 * @param {number} seconds
 * @param {string} caller - Function name for the error message
 * @returns {void}
 *
 * @example assertSeconds(1.5, "f") // => undefined
 */
function assertSeconds(seconds, caller) {
    if (!(Number.isFinite(seconds) && seconds >= 0)) throw new RangeError(`${caller}: expected seconds >= 0, got ${seconds}`);
}

/**
 * Pure function. Zero-pads an integer to `width` digits.
 *
 * @param {number} n
 * @param {number} [width=2]
 * @returns {string}
 *
 * @example pad(7) // => "07"
 * @example pad(45, 3) // => "045"
 */
function pad(n, width = 2) {
    return String(n).padStart(width, "0");
}

/**
 * Pure function. Rounds seconds to whole milliseconds.
 *
 * @param {number} seconds
 * @returns {number}
 *
 * @example roundMs(1.23456) // => 1.235
 */
function roundMs(seconds) {
    return Math.round(seconds * MS_PER_SECOND) / MS_PER_SECOND;
}

/**
 * Pure function. Formats seconds as a subtitle timestamp "HH:MM:SS.mmm".
 * With hours=false the hours are folded into the minutes ("MM:SS.mmm").
 *
 * @param {number} seconds - Non-negative time
 * @param {{separator?: string, hours?: boolean}} [options] - separator before milliseconds ("," for SRT)
 * @returns {string}
 *
 * @example formatTimestamp(62.345) // => "00:01:02.345"
 * @example formatTimestamp(3725.5, {separator: ","}) // => "01:02:05,500"
 * @example formatTimestamp(62.345, {hours: false}) // => "01:02.345"
 */
export function formatTimestamp(seconds, { separator = ".", hours = true } = {}) {
    assertSeconds(seconds, "formatTimestamp");
    const ms = Math.round(seconds * MS_PER_SECOND);
    const whole = Math.floor(ms / MS_PER_SECOND);
    const minutes = Math.floor(whole / SECONDS_PER_MINUTE);
    const clock = hours
        ? `${pad(Math.floor(whole / SECONDS_PER_HOUR))}:${pad(minutes % MINUTES_PER_HOUR)}`
        : pad(minutes);
    return `${clock}:${pad(whole % SECONDS_PER_MINUTE)}${separator}${pad(ms % MS_PER_SECOND, 3)}`;
}

/**
 * Pure function. Short clock for UI gutters: "M:SS", or "H:MM:SS" from one hour on.
 *
 * @param {number} seconds - Non-negative time
 * @returns {string}
 *
 * @example formatClock(62.9) // => "1:02"
 * @example formatClock(3723) // => "1:02:03"
 */
export function formatClock(seconds) {
    assertSeconds(seconds, "formatClock");
    const whole = Math.floor(seconds);
    const h = Math.floor(whole / SECONDS_PER_HOUR);
    const m = Math.floor(whole / SECONDS_PER_MINUTE) % MINUTES_PER_HOUR;
    const s = pad(whole % SECONDS_PER_MINUTE);
    return h ? `${h}:${pad(m)}:${s}` : `${m}:${s}`;
}

// ---------- words and segments ----------

/**
 * Pure function. Display text of a run of words (joined, trimmed).
 *
 * @param {{text: string}[]} words
 * @returns {string}
 *
 * @example wordsText([{text: " Ask", start: 0, end: 1}, {text: " not.", start: 1, end: 2}]) // => "Ask not."
 */
export function wordsText(words) {
    return rawText(words).trim();
}

/**
 * Pure function. Untrimmed joined text of words; find/replace offsets refer to this.
 *
 * @param {{text: string}[]} words
 * @returns {string}
 *
 * @example rawText([{text: " Ask", start: 0, end: 1}, {text: " not.", start: 1, end: 2}]) // => " Ask not."
 */
function rawText(words) {
    return words.map((w) => w.text).join("");
}

/**
 * Pure function. Display text of a segment.
 *
 * @param {{words: {text: string}[]}} segment
 * @returns {string}
 *
 * @example segmentText({id: "a", words: [{text: " Hello", start: 0, end: 1}, {text: " world.", start: 1, end: 2}]}) // => "Hello world."
 */
export function segmentText(segment) {
    return wordsText(segment.words);
}

/**
 * Pure function. [start, end] of a segment; throws on an empty segment (segments always hold words).
 *
 * @param {{id: string, words: {start: number, end: number}[]}} segment
 * @returns {[number, number]}
 *
 * @example segmentBounds({id: "a", words: [{text: " Hi", start: 1, end: 1.5}, {text: " there", start: 1.5, end: 2}]}) // => [1, 2]
 */
function segmentBounds(segment) {
    if (!segment.words.length) throw new Error(`segment ${segment.id} has no words`);
    return [segment.words[0].start, segment.words.at(-1).end];
}

/**
 * Near-pure function (uses Math.random). Short random id for a segment.
 *
 * @returns {string} ID_LENGTH lowercase base-36 characters, e.g. "k3f9z0qa"
 */
export function newId() {
    return Array.from({ length: ID_LENGTH }, () => ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)]).join("");
}

/**
 * Pure function. True if a word ends a sentence (. ? ! … 。 ？ ！, optionally followed by closing quotes/brackets).
 *
 * @param {string} text
 * @returns {boolean}
 *
 * @example endsSentence(' country."') // => true
 * @example endsSentence(" Americans,") // => false
 */
function endsSentence(text) {
    return SENTENCE_END.test(text);
}

/**
 * Pure function. Duration of a run of words from first start to last end.
 *
 * @param {{start: number, end: number}[]} words
 * @returns {number}
 *
 * @example runDuration([{text: " a", start: 2, end: 3}, {text: " b", start: 3, end: 5.5}]) // => 3.5
 */
function runDuration(words) {
    return words.at(-1).end - words[0].start;
}

/**
 * Pure function. Should `next` start a new segment after the run `current`?
 *
 * @param {{text: string, start: number, end: number}[]} current - Non-empty current segment words
 * @param {{start: number}} next
 * @returns {boolean}
 *
 * @example startsNewSegment([{text: " Hi.", start: 0, end: 1}], {text: " Yo", start: 2.5, end: 3}) // => true
 * @example startsNewSegment([{text: " Hi.", start: 0, end: 1}], {text: " Yo", start: 1.1, end: 2}) // => false
 */
function startsNewSegment(current, next) {
    const last = current.at(-1);
    if (next.start - last.end >= PARAGRAPH_PAUSE) return true;
    const full = runDuration(current) >= SENTENCE_SPLIT_DURATION || current.length >= SENTENCE_SPLIT_WORDS;
    return full && endsSentence(last.text);
}

/**
 * Pure function. Index i (1..n-1) of the largest pause before words[i]; ties go to the boundary nearest the middle in time.
 *
 * @param {{start: number, end: number}[]} words - At least two words
 * @returns {number}
 *
 * @example largestPauseIndex([{text: " a", start: 0, end: 1}, {text: " b", start: 1.5, end: 2}, {text: " c", start: 2, end: 3}]) // => 1
 * @example largestPauseIndex([{text: " a", start: 0, end: 1}, {text: " b", start: 1, end: 2}, {text: " c", start: 2, end: 3}, {text: " d", start: 3, end: 4}]) // => 2
 */
function largestPauseIndex(words) {
    const middle = (words[0].start + words.at(-1).end) / 2;
    const score = (i) => [words[i].start - words[i - 1].end, -Math.abs(words[i].start - middle)];
    let best = 1;
    for (let i = 2; i < words.length; i++) {
        const [gap, near] = score(i), [bestGap, bestNear] = score(best);
        if (gap > bestGap || (gap === bestGap && near > bestNear)) best = i;
    }
    return best;
}

/**
 * Pure function. Splits a run longer than MAX_SEGMENT_DURATION at its largest pause, recursively.
 *
 * @param {{start: number, end: number}[]} words
 * @returns {{start: number, end: number}[][]}
 *
 * @example splitLongRun([{text: " a", start: 0, end: 20}, {text: " b", start: 21, end: 40}]).length // => 2
 */
function splitLongRun(words) {
    if (words.length < 2 || runDuration(words) <= MAX_SEGMENT_DURATION) return [words];
    const cut = largestPauseIndex(words);
    return [...splitLongRun(words.slice(0, cut)), ...splitLongRun(words.slice(cut))];
}

/**
 * Near-pure function (segment ids are random). Groups words into readable paragraphs of ~1-3 sentences:
 * a pause >= PARAGRAPH_PAUSE always splits; a sentence end splits once the segment lasts
 * >= SENTENCE_SPLIT_DURATION or holds >= SENTENCE_SPLIT_WORDS words; segments over
 * MAX_SEGMENT_DURATION are split at their largest pause.
 *
 * @param {{text: string, start: number, end: number}[]} words
 * @returns {{id: string, words: object[]}[]}
 *
 * @example groupSegments([{text: " Hi.", start: 0, end: 1}, {text: " Bye.", start: 3, end: 4}]).map(segmentText) // => ["Hi.", "Bye."]
 */
export function groupSegments(words) {
    const groups = [];
    for (const word of words) {
        const current = groups.at(-1);
        if (!current || startsNewSegment(current, word)) groups.push([word]);
        else current.push(word);
    }
    return groups.flatMap(splitLongRun).map((run) => ({ id: newId(), words: run }));
}

/**
 * Pure function. All words of all segments, in order.
 *
 * @param {{words: object[]}[]} segments
 * @returns {object[]}
 *
 * @example flattenWords([{id: "a", words: [{text: " a", start: 0, end: 1}]}, {id: "b", words: [{text: " b", start: 2, end: 3}]}]).length // => 2
 */
export function flattenWords(segments) {
    return segments.flatMap((s) => s.words);
}

/**
 * Pure function. Index of the word spoken at `time` (binary search on start times): in a gap it is the
 * previous word, before the first word it is -1.
 *
 * @param {{start: number, end: number}[]} words - Sorted by start
 * @param {number} time - Seconds
 * @returns {number}
 *
 * @example wordIndexAt([{text: " a", start: 0, end: 1}, {text: " b", start: 2, end: 3}], 1.5) // => 0
 * @example wordIndexAt([{text: " a", start: 0.5, end: 1}, {text: " b", start: 2, end: 3}], 0.2) // => -1
 */
export function wordIndexAt(words, time) {
    let lo = 0, hi = words.length - 1, found = -1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (words[mid].start <= time) [found, lo] = [mid, mid + 1];
        else hi = mid - 1;
    }
    return found;
}

// ---------- retiming edited text ----------

/**
 * Pure function. Splits text into tokens that keep their leading whitespace; each CJK character is its
 * own token. Punctuation sticks to the neighbouring token. Trailing whitespace is dropped.
 *
 * @param {string} text
 * @returns {string[]}
 *
 * @example tokenizeText(" And so, my fellow") // => [" And", " so,", " my", " fellow"]
 * @example tokenizeText("我们去北京。") // => ["我", "们", "去", "北", "京。"]
 * @example tokenizeText(" langage : « Hé !") // => [" langage :", " « Hé !"]
 */
export function tokenizeText(text) {
    return text.match(TOKEN) ?? [];
}

/**
 * Pure function. Comparison key for aligning words: lowercase, no punctuation or whitespace
 * (falls back to the trimmed text for punctuation-only tokens).
 *
 * @param {string} text
 * @returns {string}
 *
 * @example normalizeToken(" Country.") // => "country"
 * @example normalizeToken(" —") // => "—"
 */
function normalizeToken(text) {
    return text.toLowerCase().replace(/[\p{P}\s]/gu, "") || text.trim();
}

/**
 * Pure function. Longest common subsequence of two arrays (=== equality) as matched index pairs.
 * O(n·m) time and memory.
 *
 * @param {Array} a
 * @param {Array} b
 * @returns {[number, number][]} Pairs [i, k] with a[i] === b[k], increasing in both
 *
 * @example lcsPairs(["ask", "not", "what", "your"], ["ask", "what", "the", "your"]) // => [[0, 0], [2, 1], [3, 3]]
 */
export function lcsPairs(a, b) {
    const lengths = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--)
        for (let k = b.length - 1; k >= 0; k--)
            lengths[i][k] = a[i] === b[k] ? lengths[i + 1][k + 1] + 1 : Math.max(lengths[i + 1][k], lengths[i][k + 1]);
    const pairs = [];
    for (let i = 0, k = 0; i < a.length && k < b.length; ) {
        if (a[i] === b[k]) pairs.push([i++, k++]);
        else if (lengths[i + 1][k] >= lengths[i][k + 1]) i++;
        else k++;
    }
    return pairs;
}

/**
 * Pure function. Spreads tokens over [start, end] in proportion to their trimmed character length.
 *
 * @param {string[]} tokens - Non-empty tokens
 * @param {number} start
 * @param {number} end
 * @returns {{text: string, start: number, end: number}[]}
 *
 * @example spreadTokens([" a", " bcd"], 1, 2) // => [{text: " a", start: 1, end: 1.25}, {text: " bcd", start: 1.25, end: 2}]
 */
function spreadTokens(tokens, start, end) {
    const lengths = tokens.map((t) => t.trim().length);
    const total = lengths.reduce((sum, n) => sum + n, 0);
    const at = (chars) => roundMs(start + ((end - start) * chars) / total);
    let chars = 0;
    return tokens.map((text, j) => ({ text, start: at(chars), end: at((chars += lengths[j])) }));
}

/**
 * Pure function. Time span for text inserted before oldWords[i] (no old words replaced): the gap between
 * the neighbouring words, or zero length at the previous word's end (next word's start if first).
 *
 * @param {{start: number, end: number}[]} oldWords - Non-empty
 * @param {number} i - Index of the next kept word (oldWords.length when inserting at the end)
 * @returns {[number, number]}
 *
 * @example insertionSpan([{text: " a", start: 0, end: 1}, {text: " b", start: 2, end: 3}], 1) // => [1, 2]
 * @example insertionSpan([{text: " a", start: 0, end: 1}, {text: " b", start: 2, end: 3}], 2) // => [3, 3]
 */
function insertionSpan(oldWords, i) {
    const prev = oldWords[i - 1], next = oldWords[i];
    if (!prev) return [next.start, next.start];
    return [prev.end, next && next.start > prev.end ? next.start : prev.end];
}

/**
 * Pure function. Clamps word times so starts never decrease and every end >= its start.
 *
 * @param {{text: string, start: number, end: number}[]} words
 * @returns {{text: string, start: number, end: number}[]}
 *
 * @example monotonic([{text: " a", start: 2, end: 3}, {text: " b", start: 1, end: 1.5}]) // => [{text: " a", start: 2, end: 3}, {text: " b", start: 2, end: 2}]
 */
function monotonic(words) {
    let floor = -Infinity;
    return words.map((w) => {
        floor = Math.max(floor, w.start);
        return { ...w, start: floor, end: Math.max(w.end, floor) };
    });
}

/**
 * Pure function. Retimes edited text: unchanged words (compared case- and punctuation-insensitively) keep
 * their timing and take the new text; replaced runs share the time of the words they replace; pure
 * insertions take the gap between their neighbours; deleted words vanish.
 *
 * @param {{text: string, start: number, end: number}[]} oldWords
 * @param {string} newText
 * @returns {{text: string, start: number, end: number}[]}
 *
 * @example retimeWords([{text: " ask", start: 3, end: 3.5}, {text: " knot", start: 3.5, end: 4}], " Ask not!") // => [{text: " Ask", start: 3, end: 3.5}, {text: " not!", start: 3.5, end: 4}]
 */
export function retimeWords(oldWords, newText) {
    if (typeof newText !== "string") throw new TypeError(`retimeWords: newText must be a string, got ${typeof newText}`);
    const tokens = tokenizeText(newText);
    if (!tokens.length) return [];
    if (!oldWords.length) throw new Error("retimeWords: no old words to take timing from");
    const pairs = lcsPairs(oldWords.map((w) => normalizeToken(w.text)), tokens.map(normalizeToken));
    const out = [];
    let i0 = 0, k0 = 0;
    for (const [i, k] of [...pairs, [oldWords.length, tokens.length]]) {
        if (k > k0) {
            const span = i > i0 ? [oldWords[i0].start, oldWords[i - 1].end] : insertionSpan(oldWords, i0);
            out.push(...spreadTokens(tokens.slice(k0, k), ...span));
        }
        if (k < tokens.length) out.push({ text: tokens[k], start: oldWords[i].start, end: oldWords[i].end });
        [i0, k0] = [i + 1, k + 1];
    }
    return monotonic(out);
}

/**
 * Pure function. Index of the segment with this id; throws if missing.
 *
 * @param {{segments: {id: string}[]}} transcript
 * @param {string} segmentId
 * @returns {number}
 *
 * @example segmentIndexOf({language: "en", segments: [{id: "a", words: []}, {id: "b", words: []}]}, "b") // => 1
 */
function segmentIndexOf(transcript, segmentId) {
    const index = transcript.segments.findIndex((s) => s.id === segmentId);
    if (index < 0) throw new Error(`no segment with id "${segmentId}"`);
    return index;
}

/**
 * Pure function. New transcript with one segment's text replaced and retimed (see retimeWords). The
 * segment's leading separator (Whisper's " " before the first word) is kept. A segment left without
 * words is removed.
 *
 * @param {{language: string|null, segments: {id: string, words: object[]}[]}} transcript
 * @param {string} segmentId
 * @param {string} newText
 * @returns {{language: string|null, segments: object[]}}
 *
 * @example segmentText(editSegmentText({language: "en", segments: [{id: "a", words: [{text: " Hi", start: 0, end: 1}]}]}, "a", "Hello").segments[0]) // => "Hello"
 */
export function editSegmentText(transcript, segmentId, newText) {
    if (typeof newText !== "string") throw new TypeError(`editSegmentText: newText must be a string, got ${typeof newText}`);
    const index = segmentIndexOf(transcript, segmentId);
    const old = transcript.segments[index];
    const lead = rawText(old.words).match(/^\s*/)[0];
    const words = retimeWords(old.words, lead + newText.trimStart());
    const segments = transcript.segments.toSpliced(index, 1, ...(words.length ? [{ ...old, words }] : []));
    return { ...transcript, segments };
}

// ---------- find / replace ----------

/**
 * Pure function. Escapes regex syntax characters so text matches literally (valid with the "u" flag).
 *
 * @param {string} text
 * @returns {string}
 *
 * @example escapeRegex("1.5 (approx)") // => "1\\.5 \\(approx\\)"
 */
function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Pure function. Global Unicode search regex for a query; throws SyntaxError ("Invalid regular
 * expression: ...") if regex=true and the query is invalid.
 *
 * @param {string} query
 * @param {{caseSensitive?: boolean, wholeWord?: boolean, regex?: boolean}} [options]
 * @returns {RegExp}
 *
 * @example searchRegex("you", {wholeWord: true}).flags // => "giu"
 * @example " you, your".match(searchRegex("you", {wholeWord: true})) // => ["you"]
 */
function searchRegex(query, { caseSensitive = false, wholeWord = false, regex = false } = {}) {
    const source = regex ? query : escapeRegex(query);
    const bounded = wholeWord ? `(?<!${WORD_CHAR})(?:${source})(?!${WORD_CHAR})` : source;
    return new RegExp(bounded, caseSensitive ? "gu" : "giu");
}

/**
 * Pure function. Inclusive range of words whose characters overlap [from, to) of their raw joined text.
 *
 * @param {{text: string}[]} words
 * @param {number} from
 * @param {number} to - Greater than from
 * @returns {[number, number]}
 *
 * @example overlappedWords([{text: " ask", start: 0, end: 1}, {text: " not", start: 1, end: 2}, {text: " what", start: 2, end: 3}], 2, 6) // => [0, 1]
 */
function overlappedWords(words, from, to) {
    let offset = 0, first = -1, last = -1;
    words.forEach((w, j) => {
        const end = offset + w.text.length;
        if (offset < to && end > from) [first, last] = [first < 0 ? j : first, j];
        offset = end;
    });
    return [first, last];
}

/**
 * Pure function. Finds query matches in every segment's raw text (untrimmed join of word texts).
 * Empty matches (e.g. /^/) are skipped: they overlap no word, so nothing can be shown or replaced.
 *
 * @param {{segments: {id: string, words: object[]}[]}} transcript
 * @param {string} query - Empty query finds nothing
 * @param {{caseSensitive?: boolean, wholeWord?: boolean, regex?: boolean}} [options]
 * @returns {{segmentId: string, segmentIndex: number, from: number, to: number, wordFrom: number, wordTo: number, pattern: {source: string, flags: string}}[]}
 *   pattern is the search regex as plain data, so replaceMatches can expand $1-style references.
 *
 * @example findMatches({language: "en", segments: [{id: "a", words: [{text: " Ask", start: 0, end: 1}, {text: " not", start: 1, end: 2}]}]}, "not") // => [{segmentId: "a", segmentIndex: 0, from: 5, to: 8, wordFrom: 1, wordTo: 1, pattern: {source: "not", flags: "giu"}}]
 */
export function findMatches(transcript, query, options = {}) {
    if (!query) return [];
    const re = searchRegex(query, options);
    const pattern = { source: re.source, flags: re.flags };
    return transcript.segments.flatMap((segment, segmentIndex) =>
        [...rawText(segment.words).matchAll(re)]
            .filter((m) => m[0].length)
            .map((m) => {
                const [from, to] = [m.index, m.index + m[0].length];
                const [wordFrom, wordTo] = overlappedWords(segment.words, from, to);
                return { segmentId: segment.id, segmentIndex, from, to, wordFrom, wordTo, pattern };
            }),
    );
}

/**
 * Pure function. Replaces non-overlapping [from, to) ranges of text (all offsets refer to the original text).
 *
 * @param {string} text
 * @param {{from: number, to: number, text: string}[]} edits - Any order
 * @returns {string}
 *
 * @example spliceRanges("ask not what", [{from: 0, to: 3, text: "Ask"}, {from: 8, to: 12, text: "why"}]) // => "Ask not why"
 */
export function spliceRanges(text, edits) {
    const sorted = edits.toSorted((a, b) => b.from - a.from);
    sorted.forEach((e, j) => {
        if (!(0 <= e.from && e.from <= e.to && e.to <= text.length)) throw new RangeError(`range [${e.from}, ${e.to}) is outside the text`);
        if (j && e.to > sorted[j - 1].from) throw new RangeError(`ranges [${e.from}, ${e.to}) and [${sorted[j - 1].from}, ${sorted[j - 1].to}) overlap`);
    });
    return sorted.reduce((out, e) => out.slice(0, e.from) + e.text + out.slice(e.to), text);
}

/**
 * Pure function. Replacement text for one regex match at [from, to) of raw, with String.prototype.replace
 * semantics ($1, $<name>, $&, ...) using the match's own pattern. Throws if the pattern no longer matches
 * there (stale match).
 *
 * @param {string} raw
 * @param {{from: number, to: number, pattern: {source: string, flags: string}}} match
 * @param {string} replacement
 * @returns {string}
 *
 * @example expandReplacement(" 3 dogs", {from: 1, to: 7, pattern: {source: "(\\d+) (\\w+)", flags: "g"}}, "$2 x$1") // => "dogs x3"
 */
function expandReplacement(raw, match, replacement) {
    if (!match.pattern) throw new Error("replaceMatches: regex replacement needs matches from findMatches (missing pattern)");
    const sticky = new RegExp(match.pattern.source, match.pattern.flags.replace("g", "") + "y");
    sticky.lastIndex = match.from;
    const found = sticky.exec(raw);
    if (!found || found[0].length !== match.to - match.from) throw new Error(`stale match at [${match.from}, ${match.to}): the text changed since findMatches`);
    sticky.lastIndex = match.from; // a non-global sticky regex replaces only the match at lastIndex
    const replaced = raw.replace(sticky, replacement);
    return replaced.slice(match.from, replaced.length - (raw.length - match.to));
}

/**
 * Pure function. Applies matches from findMatches (any subset) and retimes each affected segment.
 * Literal replacement unless regex=true; then $1-style references resolve against each match's pattern.
 *
 * @param {{language: string|null, segments: object[]}} transcript
 * @param {object[]} matches - From findMatches on this transcript
 * @param {string} replacement
 * @param {{regex?: boolean}} [options]
 * @returns {{language: string|null, segments: object[]}}
 *
 * @example (t => segmentText(replaceMatches(t, findMatches(t, "knot"), "not").segments[0]))({language: "en", segments: [{id: "a", words: [{text: " Ask", start: 0, end: 1}, {text: " knot", start: 1, end: 2}]}]}) // => "Ask not"
 */
export function replaceMatches(transcript, matches, replacement, { regex = false } = {}) {
    const bySegment = Map.groupBy(matches, (m) => m.segmentId);
    return [...bySegment].reduce((t, [segmentId, segmentMatches]) => {
        const raw = rawText(t.segments[segmentIndexOf(t, segmentId)].words);
        const edits = segmentMatches.map((m) => ({ ...m, text: regex ? expandReplacement(raw, m, replacement) : replacement }));
        return editSegmentText(t, segmentId, spliceRanges(raw, edits));
    }, transcript);
}

// ---------- subtitles ----------

/**
 * Pure function. Joins text pieces (each with its leading separator) into at most maxLines lines of
 * balanced length, breaking only between pieces, at the boundary nearest each line's share of the text.
 *
 * @param {string[]} pieces - e.g. word texts or tokenizeText output
 * @param {{maxLineChars: number, maxLines: number}} options
 * @returns {string}
 *
 * @example wrapLines([" ask", " what", " you", " can", " do"], {maxLineChars: 10, maxLines: 2}) // => "ask what\nyou can do"
 */
export function wrapLines(pieces, { maxLineChars, maxLines }) {
    const text = pieces.join("").trim();
    const lineCount = Math.min(maxLines, Math.ceil(text.length / maxLineChars));
    if (lineCount <= 1 || pieces.length < 2) return text;
    const target = text.length / lineCount;
    const headLength = (b) => pieces.slice(0, b).join("").trim().length;
    let best = 1;
    for (let b = 2; b < pieces.length; b++)
        if (Math.abs(headLength(b) - target) < Math.abs(headLength(best) - target)) best = b;
    const head = pieces.slice(0, best).join("").trim();
    return `${head}\n${wrapLines(pieces.slice(best), { maxLineChars, maxLines: maxLines - 1 })}`;
}

/**
 * Pure function. Where to end a cue that cannot take another word: after the last punctuation word that
 * leaves the cue at least minChars long, else after all words.
 *
 * @param {{text: string}[]} words - Current cue words
 * @param {number} minChars
 * @returns {number} Number of words to keep in the cue (1..words.length)
 *
 * @example cueCut([{text: " Ask", start: 0, end: 1}, {text: " not,", start: 1, end: 2}, {text: " ask", start: 2, end: 3}], 5) // => 2
 */
function cueCut(words, minChars) {
    for (let c = words.length; c >= 1; c--)
        if (CUE_BREAK_END.test(words[c - 1].text) && wordsText(words.slice(0, c)).length >= minChars) return c;
    return words.length;
}

/**
 * Pure function. Splits one segment's words into cue-sized runs (at most maxChars characters and
 * maxDuration seconds, unless a single word is longer), preferring breaks after punctuation.
 *
 * @param {{text: string, start: number, end: number}[]} words
 * @param {{maxChars: number, maxDuration: number}} options
 * @returns {object[][]}
 *
 * @example cueRuns([{text: " Ask", start: 0, end: 1}, {text: " not,", start: 1, end: 2}, {text: " ask", start: 2, end: 3}, {text: " what", start: 3, end: 4}], {maxChars: 14, maxDuration: 7}).map(wordsText) // => ["Ask not,", "ask what"]
 */
function cueRuns(words, { maxChars, maxDuration }) {
    const overflows = (run) => wordsText(run).length > maxChars || runDuration(run) > maxDuration;
    const runs = [];
    let current = [];
    for (const word of words) {
        while (current.length && overflows([...current, word])) {
            const cut = cueCut(current, maxChars / 2);
            runs.push(current.slice(0, cut));
            current = current.slice(cut);
        }
        current.push(word);
    }
    return current.length ? [...runs, current] : runs;
}

/**
 * Pure function. Ends each cue no later than minGap before the next cue starts (never before its own start).
 *
 * @param {{start: number, end: number}[]} cues
 * @param {number} minGap - Seconds
 * @returns {object[]}
 *
 * @example separateCues([{start: 0, end: 2.1}, {start: 2, end: 3}], 0).map(c => c.end) // => [2, 3]
 */
function separateCues(cues, minGap) {
    return cues.map((cue, i) => {
        const next = cues[i + 1];
        return next ? { ...cue, end: Math.max(cue.start, Math.min(cue.end, next.start - minGap)) } : cue;
    });
}

/**
 * Pure function. Subtitle cues from a transcript; cues never span two segments.
 *
 * @param {{segments: {words: object[]}[]}} transcript
 * @param {{maxLineChars?: number, maxLines?: number, maxDuration?: number, minGap?: number}} [options]
 * @returns {{start: number, end: number, text: string, words: object[]}[]}
 *
 * @example buildCues({language: "en", segments: [{id: "a", words: [{text: " Ask", start: 0, end: 1}, {text: " not.", start: 1, end: 2}]}]}).map(c => c.text) // => ["Ask not."]
 */
export function buildCues(transcript, { maxLineChars = SUBTITLE_MAX_LINE_CHARS, maxLines = SUBTITLE_MAX_LINES, maxDuration = SUBTITLE_MAX_DURATION, minGap = 0 } = {}) {
    const cues = transcript.segments
        .flatMap((s) => cueRuns(s.words, { maxChars: maxLineChars * maxLines, maxDuration }))
        .map((words) => ({
            start: words[0].start,
            end: words.at(-1).end,
            text: wrapLines(words.map((w) => w.text), { maxLineChars, maxLines }),
            words,
        }));
    return separateCues(cues, minGap);
}

// ---------- exports ----------

/**
 * Pure function. SubRip (.srt) text for cues.
 *
 * @param {{start: number, end: number, text: string}[]} cues
 * @returns {string}
 *
 * @example toSRT([{start: 0, end: 1.5, text: "Ask not.", words: []}]) // => "1\n00:00:00,000 --> 00:00:01,500\nAsk not.\n"
 */
export function toSRT(cues) {
    const ts = (s) => formatTimestamp(s, { separator: "," });
    return cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join("\n");
}

/**
 * Pure function. Escapes the characters WebVTT cue text reserves.
 *
 * @param {string} text
 * @returns {string}
 *
 * @example escapeVtt("R&D <3") // => "R&amp;D &lt;3"
 */
function escapeVtt(text) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Pure function. Escaped cue text with a WebVTT timestamp tag before every word after the first.
 *
 * @param {{text: string, words: {text: string, start: number}[]}} cue
 * @returns {string}
 *
 * @example karaokeText({text: "Ask not", words: [{text: " Ask", start: 0, end: 1}, {text: " not", start: 1.24, end: 2}]}) // => "Ask <00:00:01.240>not"
 */
function karaokeText(cue) {
    const text = escapeVtt(cue.text);
    let out = "", cursor = 0;
    cue.words.forEach((w, i) => {
        const needle = escapeVtt(w.text.trim());
        const at = text.indexOf(needle, cursor);
        if (at < 0) throw new Error(`toVTT: word "${w.text}" is not in cue text "${cue.text}"`);
        out += text.slice(cursor, at) + (i ? `<${formatTimestamp(w.start)}>` : "") + needle;
        cursor = at + needle.length;
    });
    return out + text.slice(cursor);
}

/**
 * Pure function. WebVTT (.vtt) text for cues; karaoke adds per-word timestamp tags.
 *
 * @param {{start: number, end: number, text: string, words: object[]}[]} cues
 * @param {{karaoke?: boolean}} [options]
 * @returns {string}
 *
 * @example toVTT([{start: 0, end: 1.5, text: "Ask not.", words: []}]) // => "WEBVTT\n\n00:00:00.000 --> 00:00:01.500\nAsk not.\n"
 */
export function toVTT(cues, { karaoke = false } = {}) {
    const body = (c) => (karaoke ? karaokeText(c) : escapeVtt(c.text));
    return ["WEBVTT\n", ...cues.map((c) => `${formatTimestamp(c.start)} --> ${formatTimestamp(c.end)}\n${body(c)}\n`)].join("\n");
}

/**
 * Pure function. Plain text: one paragraph per segment, separated by blank lines, optionally prefixed "[M:SS] ".
 *
 * @param {{segments: {id: string, words: object[]}[]}} transcript
 * @param {{timestamps?: boolean}} [options]
 * @returns {string}
 *
 * @example toTXT({language: "en", segments: [{id: "a", words: [{text: " Hi.", start: 12, end: 13}]}, {id: "b", words: [{text: " Bye.", start: 75, end: 76}]}]}, {timestamps: true}) // => "[0:12] Hi.\n\n[1:15] Bye."
 */
export function toTXT(transcript, { timestamps = false } = {}) {
    const stamp = (s) => (timestamps ? `[${formatClock(segmentBounds(s)[0])}] ` : "");
    return transcript.segments.map((s) => stamp(s) + segmentText(s)).join("\n\n");
}

/**
 * Pure function. Pretty JSON file content for a transcript (times rounded to milliseconds).
 *
 * @param {{language: string|null, segments: {id: string, words: object[]}[]}} transcript
 * @param {object} [meta] - Extra top-level fields, e.g. {model: "whisper-base", source: "talk.mp3"}
 * @returns {string}
 *
 * @example JSON.parse(toJSON({language: "en", segments: [{id: "a", words: [{text: " Hi", start: 0.12345, end: 1}]}]})).segments[0] // => {start: 0.123, end: 1, text: "Hi", words: [{text: " Hi", start: 0.123, end: 1}]}
 */
export function toJSON(transcript, meta = {}) {
    const segments = transcript.segments.map((s) => {
        const [start, end] = segmentBounds(s).map(roundMs);
        const words = s.words.map((w) => ({ text: w.text, start: roundMs(w.start), end: roundMs(w.end) }));
        return { start, end, text: segmentText(s), words };
    });
    return JSON.stringify({ format: JSON_FORMAT, version: JSON_VERSION, ...meta, language: transcript.language, segments }, null, JSON_INDENT);
}

/**
 * Pure function. Validates one word from a JSON file and keeps only {text, start, end}.
 *
 * @param {*} word
 * @param {string} path - Location for the error message, e.g. "segments[2].words[5]"
 * @returns {{text: string, start: number, end: number}}
 *
 * @example parseWord({text: " Hi", start: 0, end: 1, confidence: 0.9}, "w") // => {text: " Hi", start: 0, end: 1}
 */
function parseWord(word, path) {
    const ok = word && typeof word.text === "string" && Number.isFinite(word.start) && Number.isFinite(word.end);
    if (!ok) throw new Error(`fromJSON: ${path} must be {text: string, start: number, end: number}`);
    return { text: word.text, start: word.start, end: word.end };
}

/**
 * Near-pure function (segment ids are random). Parses toJSON output back into a Transcript; throws a
 * clear error on anything malformed.
 *
 * @param {string} json
 * @returns {{language: string|null, segments: {id: string, words: object[]}[]}}
 *
 * @example fromJSON(toJSON({language: "en", segments: [{id: "a", words: [{text: " Hi", start: 0, end: 1}]}]})).segments[0].words // => [{text: " Hi", start: 0, end: 1}]
 */
export function fromJSON(json) {
    const data = JSON.parse(json);
    if (data?.format !== JSON_FORMAT) throw new Error(`fromJSON: not a ${JSON_FORMAT} file (format is ${JSON.stringify(data?.format)})`);
    if (data.version !== JSON_VERSION) throw new Error(`fromJSON: unsupported version ${data.version} (expected ${JSON_VERSION})`);
    const language = data.language ?? null;
    if (language !== null && typeof language !== "string") throw new Error("fromJSON: language must be a string or null");
    if (!Array.isArray(data.segments)) throw new Error("fromJSON: segments must be an array");
    const segments = data.segments.map((s, i) => {
        if (!Array.isArray(s?.words) || !s.words.length) throw new Error(`fromJSON: segments[${i}].words must be a non-empty array`);
        return { id: newId(), words: s.words.map((w, j) => parseWord(w, `segments[${i}].words[${j}]`)) };
    });
    return { language, segments };
}

/**
 * Pure function. Word/segment counts, duration (last end - first start) and speaking rate.
 *
 * @param {{segments: {words: object[]}[]}} transcript
 * @returns {{words: number, segments: number, duration: number, wordsPerMinute: number}}
 *
 * @example transcriptStats({language: "en", segments: [{id: "a", words: [{text: " a", start: 1, end: 2}, {text: " b", start: 2, end: 4}]}]}) // => {words: 2, segments: 1, duration: 3, wordsPerMinute: 40}
 */
export function transcriptStats(transcript) {
    const words = flattenWords(transcript.segments);
    const duration = words.length ? words.at(-1).end - words[0].start : 0;
    const wordsPerMinute = duration > 0 ? words.length / (duration / SECONDS_PER_MINUTE) : 0;
    return { words: words.length, segments: transcript.segments.length, duration, wordsPerMinute };
}
