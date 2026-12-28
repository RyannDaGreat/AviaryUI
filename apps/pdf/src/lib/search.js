/**
 * Full-text search over pdf.js text content: the page text, the matches in it, and where each match sits on the page
 * (quads in PDF user space, so a search hit is drawn the way a highlight annotation is).
 */

const LINE_BREAK = " ";  // a line end reads as a space, so a phrase can match across lines
export const GLYPH_BELOW = 0.2;  // a text box reaches this far below the baseline, in font heights (descenders)
export const GLYPH_ABOVE = 0.86;  // and this far above it (ascenders and capitals)
const SNIPPET_RADIUS = 36;  // characters of context shown either side of a hit in the result list

/**
 * Pure function. The text of a page: its items joined in reading order, and where each item starts in it.
 *
 * @param {{str: string, hasEOL?: boolean}[]} items - pdf.js text items
 * @returns {{text: string, starts: number[]}}
 *
 * @example pageText([{str: "Hello", hasEOL: false}, {str: " world", hasEOL: true}, {str: "Next"}]) // {text: "Hello world Next", starts: [0, 5, 12]}
 */
export function pageText(items) {
  let text = "";
  const starts = items.map(item => {
    const start = text.length;
    text += item.str + (item.hasEOL ? LINE_BREAK : "");
    return start;
  });
  return {text, starts};
}

/**
 * Pure function. Every match of a phrase in a text, left to right, not overlapping. Spaces in the phrase match any run of
 * whitespace.
 *
 * @param {string} text - Page text
 * @param {string} query - What to find
 * @param {{matchCase?: boolean, wholeWord?: boolean}} [options] - Case-sensitive; only whole words
 * @returns {{start: number, end: number}[]}
 *
 * @example findAll("The cat sat. Cat!", "cat") // [{start: 4, end: 7}, {start: 13, end: 16}]
 * @example findAll("The cat sat. Cat!", "cat", {matchCase: true}) // [{start: 4, end: 7}]
 * @example findAll("concatenate cat", "cat", {wholeWord: true}) // [{start: 12, end: 15}]
 * @example findAll("a   b", "a b") // [{start: 0, end: 5}]
 */
export function findAll(text, query, {matchCase = false, wholeWord = false} = {}) {
  const phrase = query.trim();
  if (!phrase) return [];
  const body = phrase.split(/\s+/).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  const edge = wholeWord ? ["(?<![\\p{L}\\p{N}_])", "(?![\\p{L}\\p{N}_])"] : ["", ""];
  const pattern = new RegExp(edge[0] + body + edge[1], matchCase ? "gu" : "giu");
  return [...text.matchAll(pattern)].map(m => ({start: m.index, end: m.index + m[0].length}));
}

/**
 * Pure function. A few words around a match, for the result list.
 *
 * @param {string} text - Page text
 * @param {{start: number, end: number}} match - A findAll result
 * @returns {{before: string, hit: string, after: string}}
 *
 * @example snippetOf("one two three four", {start: 8, end: 13}) // {before: "one two ", hit: "three", after: " four"}
 */
export function snippetOf(text, {start, end}) {
  return {
    before: (start > SNIPPET_RADIUS ? "…" : "") + text.slice(Math.max(0, start - SNIPPET_RADIUS), start),
    hit: text.slice(start, end),
    after: text.slice(end, end + SNIPPET_RADIUS) + (end + SNIPPET_RADIUS < text.length ? "…" : ""),
  };
}

/**
 * Pure function. The quads of the part of one text item between two character offsets. The item's drawn width is shared
 * out by the measured width of its text (`measure`), so a proportional font puts the edge where the letter really is.
 *
 * @param {{str: string, transform: number[], width: number, height: number, fontName: string}} item - pdf.js text item
 * @param {number} from - First character (0-based, in the item)
 * @param {number} to - End character (exclusive)
 * @param {(text: string, fontName: string) => number} measure - Width of text in any consistent unit
 * @returns {number[]} One quad [x1,y1, x2,y2, x3,y3, x4,y4] (upper-left, upper-right, lower-left, lower-right) in PDF space
 *
 * @example itemQuad({str: "abcd", transform: [10, 0, 0, 10, 100, 200], width: 40, height: 10, fontName: "f"}, 1, 3, t => t.length)
 * // [110, 208.6, 130, 208.6, 110, 198, 130, 198]
 */
export function itemQuad(item, from, to, measure) {
  const [a, b, c, d, e, f] = item.transform;
  const along = Math.hypot(a, b) || 1, up = Math.hypot(c, d) || 1;
  const u = [a / along, b / along], v = [c / up, d / up];
  const total = measure(item.str, item.fontName) || 1;
  const s0 = item.width * measure(item.str.slice(0, from), item.fontName) / total;
  const s1 = item.width * measure(item.str.slice(0, to), item.fontName) / total;
  const corner = (s, k) => [e + u[0] * s + v[0] * k * up, f + u[1] * s + v[1] * k * up];
  const [ul, ur, ll, lr] = [corner(s0, GLYPH_ABOVE), corner(s1, GLYPH_ABOVE), corner(s0, -GLYPH_BELOW), corner(s1, -GLYPH_BELOW)];
  return [...ul, ...ur, ...ll, ...lr].map(n => Math.round(n * 1000) / 1000);
}

/**
 * Pure function. The quads of a match: one per text item the match touches.
 *
 * @param {object[]} items - pdf.js text items
 * @param {number[]} starts - pageText().starts
 * @param {{start: number, end: number}} match - A findAll result
 * @param {(text: string, fontName: string) => number} measure - See itemQuad
 * @returns {number[][]}
 *
 * @example
 * const items = [{str: "ab", transform: [10, 0, 0, 10, 0, 0], width: 20, height: 10, fontName: "f"}, {str: "cd", transform: [10, 0, 0, 10, 20, 0], width: 20, height: 10, fontName: "f"}];
 * matchQuads(items, [0, 2], {start: 1, end: 3}, t => t.length).length // 2
 */
export function matchQuads(items, starts, {start, end}, measure) {
  const quads = [];
  items.forEach((item, i) => {
    const from = Math.max(start, starts[i]) - starts[i], to = Math.min(end, starts[i] + item.str.length) - starts[i];
    if (to > from) quads.push(itemQuad(item, from, to, measure));
  });
  return quads;
}

/**
 * Query (reads the DOM: a canvas for font measuring). A text-width function for itemQuad, from the fonts pdf.js reports.
 *
 * @param {{[fontName: string]: {fontFamily: string}}} styles - pdf.js text content styles
 * @returns {(text: string, fontName: string) => number}
 */
export function canvasMeasure(styles) {
  const context = document.createElement("canvas").getContext("2d");
  const measureSize = 100;  // px: large enough that rounding in the font engine does not show in the ratios
  return (text, fontName) => {
    context.font = `${measureSize}px ${styles[fontName]?.fontFamily ?? "sans-serif"}`;
    return context.measureText(text).width;
  };
}
