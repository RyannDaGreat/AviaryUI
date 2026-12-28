// Pure helpers for TranscriptView and FindBar: match highlighting runs, word/segment indexing, caret offsets,
// follow-scroll targets and the find readout. No DOM, no state: tested in transcriptRuns.test.js.

const NO_MATCH = -1;  // a part outside every find match
const REGEX_ERROR_PREFIX = /^Invalid regular expression: \/.*\/[a-z]*: /s;  // V8's prefix repeats the query and flags already on screen

/**
 * Pure function. Splits one piece of a segment's raw text at find-match boundaries.
 *
 * @param {string} text - The piece (a word's leading whitespace or its body)
 * @param {number} offset - Where the piece starts in the segment's raw text
 * @param {{from: number, to: number, index: number}[]} ranges - Matches in this segment, sorted by `from`, raw offsets
 * @returns {{text: string, match: number}[]} Parts in order; `match` is the global match index or -1
 *
 * @example splitRanges(" not", 4, [{from: 5, to: 8, index: 2}]) // => [{text: " ", match: -1}, {text: "not", match: 2}]
 * @example splitRanges("dogs", 10, []) // => [{text: "dogs", match: -1}]
 */
export function splitRanges(text, offset, ranges) {
  const end = offset + text.length;
  const parts = [];
  let cursor = offset;
  for (const {from, to, index} of ranges) {
    if (to <= cursor || from >= end) continue;
    const start = Math.max(from, cursor), stop = Math.min(to, end);
    if (start > cursor) parts.push({text: text.slice(cursor - offset, start - offset), match: NO_MATCH});
    parts.push({text: text.slice(start - offset, stop - offset), match: index});
    cursor = stop;
  }
  if (cursor < end || !parts.length) parts.push({text: text.slice(cursor - offset), match: NO_MATCH});
  return parts;
}

/**
 * Pure function. Length of a word's leading whitespace (rendered outside its span, so highlights hug the word).
 *
 * @param {string} text - Word text, e.g. " And"
 * @returns {number}
 *
 * @example leadLength(" And") // => 1
 * @example leadLength("我") // => 0
 */
export function leadLength(text) {
  return text.length - text.trimStart().length;
}

/**
 * Pure function. Each word of a segment as its leading whitespace and its body, both split at match boundaries.
 *
 * @param {{text: string}[]} words - The segment's words (text includes the leading space)
 * @param {{from: number, to: number, index: number}[]} ranges - Matches in this segment, sorted by `from`
 * @returns {{lead: {text: string, match: number}[], body: {text: string, match: number}[]}[]} One entry per word
 *
 * @example wordRuns([{text: " Ask"}, {text: " not"}], [{from: 3, to: 6, index: 0}])
 * // => [{lead: [{text: " ", match: -1}], body: [{text: "As", match: -1}, {text: "k", match: 0}]},
 * //     {lead: [{text: " ", match: 0}], body: [{text: "n", match: 0}, {text: "ot", match: -1}]}]
 */
export function wordRuns(words, ranges) {
  let offset = 0;
  return words.map(({text}) => {
    const lead = leadLength(text);
    const run = {lead: lead ? splitRanges(text.slice(0, lead), offset, ranges) : [], body: splitRanges(text.slice(lead), offset + lead, ranges)};
    offset += text.length;
    return run;
  });
}

/**
 * Pure function. Groups find matches by segment id, keeping each match's global index.
 *
 * @param {{segmentId: string, from: number, to: number}[]} matches - In transcript order
 * @returns {Map<string, {from: number, to: number, index: number}[]>}
 *
 * @example groupMatches([{segmentId: "a", from: 1, to: 4}, {segmentId: "b", from: 0, to: 2}, {segmentId: "a", from: 9, to: 12}]).get("a")
 * // => [{from: 1, to: 4, index: 0}, {from: 9, to: 12, index: 2}]
 */
export function groupMatches(matches) {
  const groups = new Map();
  matches.forEach(({segmentId, from, to}, index) => {
    if (!groups.has(segmentId)) groups.set(segmentId, []);
    groups.get(segmentId).push({from, to, index});
  });
  return groups;
}

/**
 * Pure function. The flat index of each segment's first word.
 *
 * @param {{words: object[]}[]} segments
 * @returns {number[]} Same length as segments
 *
 * @example segmentOffsets([{words: [1, 2, 3]}, {words: [4]}, {words: [5, 6]}]) // => [0, 3, 4]
 */
export function segmentOffsets(segments) {
  let total = 0;
  return segments.map(({words}) => { const start = total; total += words.length; return start; });
}

/**
 * Pure function. The segment holding a flat word index (binary search over segmentOffsets).
 *
 * @param {number[]} offsets - From segmentOffsets
 * @param {number} index - Flat word index; negative means none
 * @returns {number} Segment index, or -1
 *
 * @example segmentAt([0, 3, 4], 3) // => 1
 * @example segmentAt([0, 3, 4], 5) // => 2
 * @example segmentAt([0, 3, 4], -1) // => -1
 */
export function segmentAt(offsets, index) {
  if (index < 0 || !offsets.length) return -1;
  let lo = 0, hi = offsets.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (offsets[mid] <= index) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/**
 * Pure function. Where a word's body starts in the segment's display text (raw text with the first lead trimmed),
 * so the edit caret lands on the word the user double-clicked.
 *
 * @param {{text: string}[]} words - The segment's words
 * @param {number} wordIndex - Word index within the segment
 * @returns {number} Character offset
 *
 * @example caretOffset([{text: " Ask"}, {text: " not"}, {text: " what"}], 2) // => 8
 * @example caretOffset([{text: " Ask"}, {text: " not"}], 0) // => 0
 */
export function caretOffset(words, wordIndex) {
  const before = words.slice(0, wordIndex).reduce((sum, {text}) => sum + text.length, 0);
  const firstLead = words.length ? leadLength(words[0].text) : 0;
  return Math.max(0, before + leadLength(words[wordIndex]?.text ?? "") - firstLead);
}

/**
 * Pure function. A new scrollTop that centres an item, or null when the item already lies inside the middle band of
 * the view (so following the spoken word does not jitter on every word).
 *
 * @param {number} top - Item top, in scroll content coordinates
 * @param {number} bottom - Item bottom, in scroll content coordinates
 * @param {number} scrollTop - Current scrollTop
 * @param {number} height - Visible height of the scroller
 * @param {number} margin - Fraction of the height at the top and at the bottom that counts as outside the band
 * @returns {number|null}
 *
 * @example bandScrollTarget(500, 520, 0, 400, 0.25) // => 310
 * @example bandScrollTarget(200, 220, 0, 400, 0.25) // => null
 */
export function bandScrollTarget(top, bottom, scrollTop, height, margin) {
  const bandTop = scrollTop + height * margin, bandBottom = scrollTop + height * (1 - margin);
  if (top >= bandTop && bottom <= bandBottom) return null;
  return Math.max(0, (top + bottom) / 2 - height / 2);
}

/**
 * Pure function. Steps through n items, wrapping at both ends.
 *
 * @param {number} index - Current index
 * @param {number} delta - Step, e.g. 1 or -1
 * @param {number} count - Item count, at least 1
 * @returns {number}
 *
 * @example wrapIndex(11, 1, 12) // => 0
 * @example wrapIndex(0, -1, 12) // => 11
 */
export function wrapIndex(index, delta, count) {
  return (((index + delta) % count) + count) % count;
}

/**
 * Pure function. A regex error message without V8's prefix (the query and flags are already in the field).
 *
 * @param {string} message - Error message
 * @returns {string}
 *
 * @example shortRegexError("Invalid regular expression: /(/giu: Unterminated group") // => "Unterminated group"
 * @example shortRegexError("Bad pattern") // => "Bad pattern"
 */
export function shortRegexError(message) {
  return message.replace(REGEX_ERROR_PREFIX, "");
}

/**
 * Pure function. The find bar's count readout.
 *
 * @param {{matches: object[], error: string}} result - app.findResult
 * @param {number} active - app.activeMatch
 * @param {string} query - app.findQuery
 * @returns {{text: string, error: boolean}}
 *
 * @example findReadout({matches: [1, 2, 3], error: ""}, 1, "you") // => {text: "2 of 3", error: false}
 * @example findReadout({matches: [], error: ""}, 0, "zebra") // => {text: "No matches", error: false}
 * @example findReadout({matches: [], error: "Invalid regular expression: /(/giu: Unterminated group"}, 0, "(") // => {text: "Unterminated group", error: true}
 */
export function findReadout(result, active, query) {
  if (result.error) return {text: shortRegexError(result.error), error: true};
  if (!query) return {text: "", error: false};
  if (!result.matches.length) return {text: "No matches", error: false};
  return {text: `${Math.min(active, result.matches.length - 1) + 1} of ${result.matches.length}`, error: false};
}

/**
 * Pure function. The live tail to show after the last segment: the provisional words of the recording's unfinished
 * tail, or the partial text of the pass decoding that same tail once it has grown longer. Both cover the same audio
 * (the partial is the newer decode), so showing both would repeat the words; taking the longer one keeps the text from
 * shrinking while a pass restarts.
 *
 * @param {{text: string}[]} provisional - job.provisional (may be empty)
 * @param {string} partial - job.partial (may be empty)
 * @returns {string} Raw text (may start with a space)
 *
 * @example liveTailText([{text: " so we"}, {text: " went"}], " so we went to") // => " so we went to"
 * @example liveTailText([{text: " so we"}, {text: " went"}], " so") // => " so we went"
 * @example liveTailText([], "") // => ""
 */
export function liveTailText(provisional, partial) {
  const fixed = provisional.map(({text}) => text).join("");
  return partial.length > fixed.length ? partial : fixed;
}
