/**
 * Pure helpers for text bodies: list markers, run and paragraph styles (as CSS), and the editing operations on
 * paragraphs (insert, delete, split, restyle a range). Every function here is pure: it returns new paragraphs and
 * never mutates its input, so callers apply the result inside `edit()` or a gesture.
 *
 * A position in a body is {p, o}: paragraph index and character offset in that paragraph's text (the runs' texts
 * joined). A range is {start, end} with start <= end; a selection is {anchor, focus} in either order.
 * A "\n" inside a run is a line break within the paragraph (Shift+Enter).
 */
import {resolveColor, resolveFont} from "./themes.js";
import {fontStack} from "./fonts.js";
import {geomTextInset} from "./shapes.js";  // (agent-elements) every shape preset may name its text area

const BULLETS = ["•", "–", "▪", "◦", "›"];  // one glyph per indent level, as presentation programs cycle them
export const INDENT = 36;  // slide units per list level: about the width of two capital letters at body size
export const MAX_LEVEL = 8;  // list levels 0–8: PPTX's lvl attribute holds no more (README "Text body")
const HANG_BULLET = 1.1;  // marker column of a bulleted paragraph, in ems of its text: the glyph plus a gap
const HANG_NUMBER = 1.7;  // a numbered paragraph's marker column is wider: "10." or "iv." plus a gap
const SCRIPT_SCALE = 0.62;  // superscript/subscript size relative to the run, as typesetting does
export const DEFAULT_LINE_HEIGHT = 1.2;  // line height (multiple of the font size) when a paragraph sets none
const LIST_SPACE_AFTER = 8;  // slide units below a list paragraph when it sets none: separates points
export const COLUMN_GAP = 32;  // slide units between text columns: a third of an inch
export const STYLE_KEYS = ["b", "i", "u", "s", "color", "size", "font", "highlight", "baseline", "spacing", "caps", "link"];
/** Font sizes offered by the size menu and stepped through by grow/shrink, in slide units (1 unit = 0.75 pt). */
export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96, 120, 144, 180, 240];

/**
 * Pure function. Roman numeral, lower case.
 *
 * @example roman(4) // "iv"
 * @example roman(9) // "ix"
 */
export function roman(n) {
  const table = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
  let out = "";
  for (const [value, glyph] of table) while (n >= value) { out += glyph; n -= value; }
  return out;
}

/**
 * Pure function. The marker text for each paragraph: a bullet glyph by level, or a number that counts consecutive
 * numbered paragraphs of the same level (1. 2. at level 0, a. b. at level 1, i. ii. at level 2). A paragraph's
 * `bullet` key overrides the glyph; `start` restarts the count.
 *
 * @param {Array<{list: string|null, level: number, bullet?: string, start?: number}>} paragraphs
 * @returns {Array<string|null>}
 *
 * @example listMarkers([{list: "number", level: 0}, {list: "number", level: 1}, {list: "number", level: 0}]) // ["1.", "a.", "2."]
 * @example listMarkers([{list: "bullet", level: 1}, {list: null, level: 0}]) // ["–", null]
 */
export function listMarkers(paragraphs) {
  const counts = [];
  return paragraphs.map(p => {
    const level = p.level ?? 0;
    if (p.list !== "number") { if (!p.list) counts.length = 0; else counts.length = level; return p.list === "bullet" ? (p.bullet ?? BULLETS[level % BULLETS.length]) : null; }
    counts.length = level + 1;
    counts[level] = p.start ?? ((counts[level] ?? 0) + 1);
    const n = counts[level];
    const label = level % 3 === 0 ? String(n) : level % 3 === 1 ? String.fromCharCode(96 + ((n - 1) % 26) + 1) : roman(n);
    return `${label}.`;
  });
}

/**
 * Pure function. A run's style keys without its text, dropping unset (undefined or null) keys.
 *
 * @param {object} r - run or style
 * @returns {object}
 *
 * @example styleOf({text: "Hi", b: true, color: undefined}) // {b: true}
 */
export function styleOf(r) {
  const {text, ...style} = r ?? {};
  return Object.fromEntries(Object.entries(style).filter(([, v]) => v !== undefined && v !== null));
}

/**
 * Pure function. Whether two runs carry the same formatting (text ignored).
 *
 * @example sameStyle({text: "a", b: true}, {text: "b", b: true}) // true
 * @example sameStyle({b: true}, {b: false}) // false
 */
export function sameStyle(a, b) {
  const sa = styleOf(a), sb = styleOf(b);
  const keys = Object.keys(sa);
  return keys.length === Object.keys(sb).length && keys.every(key => sa[key] === sb[key]);
}

/**
 * Pure function. A run's effective style: its own keys over the body defaults.
 *
 * @param {object} r - run
 * @param {object} defaults - body defaults
 * @returns {object}
 *
 * @example effectiveRun({text: "a", b: true}, {size: 20, b: false}).b // true
 * @example effectiveRun({text: "a", size: null}, {size: 20}).size // 20
 */
export function effectiveRun(r, defaults) {
  return {...defaults, ...styleOf(r)};
}

/**
 * Pure function. CSS declarations for a run, after merging with the body defaults and resolving theme colours and
 * fonts. Sizes scale with the CSS variable --fit (shrink-to-fit sets it on the text; 1 when unset).
 *
 * @param {object} r - run
 * @param {object} defaults - body defaults
 * @param {object} theme
 * @returns {string}
 *
 * @example runCss({text: "a", b: true}, {size: 20, color: "#000", font: "Inter"}, {colors: {}, fonts: {body: "Inter"}}) // "font-family: Inter, sans-serif; font-size: calc(20px * var(--fit, 1)); color: #000; font-weight: 700"
 */
export function runCss(r, defaults, theme) {
  const s = effectiveRun(r, defaults);
  const size = s.baseline ? s.size * SCRIPT_SCALE : s.size;
  const css = [`font-family: ${fontStack(resolveFont(s.font, theme))}`, `font-size: calc(${size}px * var(--fit, 1))`, `color: ${resolveColor(s.color, theme)}`];
  if (s.b) css.push("font-weight: 700");
  if (s.i) css.push("font-style: italic");
  const lines = [s.u && "underline", s.s && "line-through"].filter(Boolean);
  if (lines.length) css.push(`text-decoration: ${lines.join(" ")}`);
  if (s.highlight) css.push(`background: ${resolveColor(s.highlight, theme)}`);
  if (s.baseline) css.push(`vertical-align: ${s.baseline === "sup" ? "super" : "sub"}`);
  if (s.spacing) css.push(`letter-spacing: calc(${s.spacing}px * var(--fit, 1))`);
  if (s.caps) css.push("text-transform: uppercase");
  return css.join("; ");
}

/**
 * Pure function. The width of a paragraph's marker column (hanging indent), in ems of its text.
 *
 * @param {string|null} marker
 * @returns {number}
 *
 * @example hangEms("•") // 1.1
 * @example hangEms("12.") // 1.7
 * @example hangEms(null) // 0
 */
export function hangEms(marker) {
  if (!marker) return 0;
  return /^[0-9a-z]+\.$/.test(marker) ? HANG_NUMBER : HANG_BULLET;
}

/**
 * Pure function. CSS for a paragraph: alignment, line height, spacing and the list indent. The paragraph's own font
 * size is its first run's, so its marker (in ems) and an empty line take that size. With a marker the paragraph
 * gets a hanging indent: the marker sits in the indent, wrapped lines align with the first line's text.
 *
 * @param {object} p - paragraph
 * @param {object} defaults - body defaults
 * @param {string|null} marker - its list marker (listMarkers)
 * @returns {string}
 *
 * @example paragraphCss({align: "center", level: 1, runs: [{text: "a"}]}, {size: 20}, null) // "font-size: calc(20px * var(--fit, 1)); text-align: center; text-align-last: auto; line-height: 1.2; margin-top: calc(0px * var(--fit, 1)); margin-bottom: calc(0px * var(--fit, 1)); padding-left: calc(36px + 0em)"
 */
export function paragraphCss(p, defaults, marker) {
  const size = effectiveRun(p.runs[0] ?? {}, defaults).size;
  const align = p.align ?? "left";
  const after = p.spaceAfter ?? (p.list ? LIST_SPACE_AFTER : 0);
  return [`font-size: calc(${size}px * var(--fit, 1))`, `text-align: ${align}`, `text-align-last: ${align === "justify" ? "left" : "auto"}`,
    `line-height: ${p.lineHeight ?? DEFAULT_LINE_HEIGHT}`, `margin-top: calc(${p.spaceBefore ?? 0}px * var(--fit, 1))`,
    `margin-bottom: calc(${after}px * var(--fit, 1))`, `padding-left: calc(${(p.level ?? 0) * INDENT}px + ${hangEms(marker)}em)`].join("; ");
}

/**
 * Pure function. CSS for a list marker: the first run's look (colour, face) unless the paragraph names a bullet
 * colour, never underlined or bold, in a column as wide as the hanging indent.
 *
 * @param {object} p - paragraph
 * @param {object} defaults - body defaults
 * @param {object} theme
 * @param {string} marker
 * @returns {string}
 *
 * @example markerCss({runs: [{text: "a"}]}, {size: 20, color: "#111", font: "Inter"}, {colors: {}, fonts: {body: "Inter"}}, "•") // "font-family: Inter, sans-serif; color: #111; width: 1.1em; margin-left: -1.1em"
 */
export function markerCss(p, defaults, theme, marker) {
  const s = effectiveRun(p.runs[0] ?? {}, defaults);
  const hang = hangEms(marker);
  return [`font-family: ${fontStack(resolveFont(s.font, theme))}`, `color: ${resolveColor(p.bulletColor ?? s.color, theme)}`, `width: ${hang}em`, `margin-left: -${hang}em`].join("; ");
}

/** Text area inside shapes that are not boxes, as fractions of the box [top, right, bottom, left], so text stays inside the outline. */
const GEOM_TEXT_INSETS = {
  ellipse: [0.1464, 0.1464, 0.1464, 0.1464],  // the inscribed rectangle of an ellipse: (1 - 1/√2) / 2 on each side
  diamond: [0.25, 0.25, 0.25, 0.25],  // the rectangle joining the midpoints of the diamond's sides
  triangle: [0.5, 0.25, 0, 0.25],  // the lower half, between the sloping sides at mid-height
  rightTriangle: [0.5, 0.5, 0, 0],  // the lower-left quarter, under the hypotenuse
};

/**
 * Pure function. The extra text inset of a shape's geometry, in slide units [top, right, bottom, left].
 *
 * @param {{geom?: string, w: number, h: number}} el
 * @returns {number[]}
 *
 * @example geomInsets({geom: "diamond", w: 200, h: 100}) // [25, 50, 25, 50]
 * @example geomInsets({geom: "rect", w: 200, h: 100}) // [0, 0, 0, 0]
 */
export function geomInsets(el) {
  const [t, r, b, l] = GEOM_TEXT_INSETS[el.geom] ?? geomTextInset(el) ?? [0, 0, 0, 0];  // (agent-elements) presets in shapes.js carry their own textInset
  return [t * el.h, r * el.w, b * el.h, l * el.w];
}

/**
 * Pure function. CSS for a text body's box: padding (plus a geometry inset) and vertical alignment.
 *
 * @param {object} body
 * @param {number[]} [inset] - extra [top, right, bottom, left], e.g. geomInsets(el)
 * @returns {string}
 *
 * @example boxCss({padding: [8, 12, 8, 12], vAlign: "middle"}) // "padding: 8px 12px 8px 12px; justify-content: center"
 * @example boxCss({padding: [8, 12, 8, 12]}, [25, 50, 25, 50]) // "padding: 33px 62px 33px 62px; justify-content: flex-start"
 */
export function boxCss(body, inset = [0, 0, 0, 0]) {
  const justify = {top: "flex-start", middle: "center", bottom: "flex-end"}[body.vAlign ?? "top"];
  return `padding: ${(body.padding ?? [0, 0, 0, 0]).map((v, i) => `${v + inset[i]}px`).join(" ")}; justify-content: ${justify}`;
}

/**
 * Pure function. CSS for a text body's flow: columns and word wrap.
 *
 * @param {object} body
 * @returns {string}
 *
 * @example contentCss({columns: 2}) // "column-count: 2; column-gap: 32px; white-space: pre-wrap"
 * @example contentCss({wrap: false}) // "white-space: pre"
 */
export function contentCss(body) {
  const css = body.columns > 1 ? [`column-count: ${body.columns}`, `column-gap: ${COLUMN_GAP}px`] : [];
  css.push(`white-space: ${body.wrap === false ? "pre" : "pre-wrap"}`);
  return css.join("; ");
}

/**
 * Pure function. Whether a text body has no text at all (it shows its placeholder prompt in the editor).
 *
 * @param {object|undefined} body
 * @returns {boolean}
 *
 * @example isEmptyBody({paragraphs: [{runs: [{text: ""}]}]}) // true
 */
export function isEmptyBody(body) {
  return !body || body.paragraphs.every(p => p.runs.every(r => !r.text));
}

/**
 * Pure function. A text body seen through the body it inherits from (a slide placeholder through its layout's
 * placeholder): unset body keys and text defaults come from `base`.
 *
 * @param {object} body
 * @param {object|undefined} base
 * @returns {object}
 *
 * @example inheritBody({paragraphs: []}, {vAlign: "bottom", padding: [1, 2, 3, 4], defaults: {size: 40}}).defaults.size // 40
 */
export function inheritBody(body, base) {
  if (!base) return body;
  return {...base, ...body, defaults: {...base.defaults, ...body.defaults}, padding: body.padding ?? base.padding};
}

// ---------------------------------------------------------------------------------------------------------------
// Positions and ranges

/**
 * Pure function. The text of a paragraph.
 *
 * @example paragraphText({runs: [{text: "Hel"}, {text: "lo"}]}) // "Hello"
 */
export function paragraphText(p) {
  return p.runs.map(r => r.text).join("");
}

/**
 * Pure function. Order two positions: negative when a is before b, 0 when equal.
 *
 * @example comparePos({p: 0, o: 5}, {p: 1, o: 0}) // -1
 * @example comparePos({p: 1, o: 2}, {p: 1, o: 2}) // 0
 */
export function comparePos(a, b) {
  return a.p !== b.p ? Math.sign(a.p - b.p) : Math.sign(a.o - b.o);
}

/**
 * Pure function. A selection {anchor, focus} as an ordered range {start, end}.
 *
 * @example orderRange({anchor: {p: 1, o: 0}, focus: {p: 0, o: 3}}) // {start: {p: 0, o: 3}, end: {p: 1, o: 0}}
 */
export function orderRange(selection) {
  const {anchor, focus} = selection;
  return comparePos(anchor, focus) <= 0 ? {start: anchor, end: focus} : {start: focus, end: anchor};
}

/**
 * Pure function. Whether a range or selection is a caret (no characters).
 *
 * @example isCollapsed({start: {p: 0, o: 2}, end: {p: 0, o: 2}}) // true
 */
export function isCollapsed(range) {
  const [a, b] = range.start ? [range.start, range.end] : [range.anchor, range.focus];
  return comparePos(a, b) === 0;
}

/**
 * Pure function. The range covering a whole body.
 *
 * @example wholeRange([{runs: [{text: "ab"}]}, {runs: [{text: "cde"}]}]) // {start: {p: 0, o: 0}, end: {p: 1, o: 3}}
 */
export function wholeRange(paragraphs) {
  const last = paragraphs.length - 1;
  return {start: {p: 0, o: 0}, end: {p: last, o: paragraphText(paragraphs[last]).length}};
}

/**
 * Pure function. The plain text in a range; paragraphs are joined by "\n".
 *
 * @example rangeText([{runs: [{text: "Hello"}]}, {runs: [{text: "World"}]}], {start: {p: 0, o: 3}, end: {p: 1, o: 2}}) // "lo\nWo"
 */
export function rangeText(paragraphs, range) {
  const {start, end} = range;
  const parts = [];
  for (let i = start.p; i <= end.p; i++) {
    const text = paragraphText(paragraphs[i]);
    parts.push(text.slice(i === start.p ? start.o : 0, i === end.p ? end.o : text.length));
  }
  return parts.join("\n");
}

/**
 * Pure function. The runs covering [from, to) of a run list, split at the ends.
 *
 * @example sliceRuns([{text: "Hel", b: true}, {text: "lo"}], 2, 4) // [{text: "l", b: true}, {text: "l"}]
 */
export function sliceRuns(runs, from, to = Infinity) {
  const out = [];
  let pos = 0;
  for (const r of runs) {
    const end = pos + r.text.length;
    const a = Math.max(from, pos), b = Math.min(to, end);
    if (a < b) out.push({...r, text: r.text.slice(a - pos, b - pos)});
    pos = end;
  }
  return out;
}

/**
 * Pure function. The style typing at an offset takes: the run holding the character before it (or the first run at
 * the start of the paragraph), as text editors continue the formatting on the left.
 *
 * @example styleAt([{text: "ab", b: true}, {text: "cd"}], 2) // {b: true}
 * @example styleAt([{text: "ab", b: true}, {text: "cd"}], 3) // {}
 * @example styleAt([{text: "", i: true}], 0) // {i: true}
 */
export function styleAt(runs, o) {
  let pos = 0;
  for (const r of runs) {
    pos += r.text.length;
    if (o <= pos && (o > pos - r.text.length || o === 0)) return styleOf(r);
  }
  return styleOf(runs[runs.length - 1]);
}

/**
 * Pure function. Merge neighbouring runs with the same style and drop empty ones. A paragraph keeps one empty run
 * (with `emptyStyle`, or its first run's) when it has no text, so what is typed there keeps its formatting.
 *
 * @example normalizeRuns([{text: "a", b: true}, {text: ""}, {text: "b", b: true}]) // [{b: true, text: "ab"}]
 * @example normalizeRuns([{text: "", i: true}]) // [{i: true, text: ""}]
 */
export function normalizeRuns(runs, emptyStyle) {
  const out = [];
  for (const r of runs) {
    if (!r.text) continue;
    const last = out[out.length - 1];
    if (last && sameStyle(last, r)) last.text += r.text;
    else out.push({...styleOf(r), text: r.text});
  }
  return out.length ? out : [{...(emptyStyle ?? styleOf(runs[0])), text: ""}];
}

// ---------------------------------------------------------------------------------------------------------------
// Editing operations: each takes paragraphs and returns {paragraphs, caret}.

/**
 * Pure function. Delete a range; the paragraphs it spans merge into the first (which keeps its paragraph style).
 *
 * @param {object[]} paragraphs
 * @param {{start: object, end: object}} range
 * @returns {{paragraphs: object[], caret: {p: number, o: number}}}
 *
 * @example deleteRange([{runs: [{text: "Hello"}]}, {runs: [{text: "World"}]}], {start: {p: 0, o: 3}, end: {p: 1, o: 2}}).paragraphs[0].runs // [{text: "Helrld"}]
 */
export function deleteRange(paragraphs, range) {
  const {start, end} = range;
  if (comparePos(start, end) === 0) return {paragraphs, caret: start};
  const first = paragraphs[start.p], last = paragraphs[end.p];
  const runs = normalizeRuns([...sliceRuns(first.runs, 0, start.o), ...sliceRuns(last.runs, end.o)], styleAt(first.runs, start.o));
  return {paragraphs: [...paragraphs.slice(0, start.p), {...first, runs}, ...paragraphs.slice(end.p + 1)], caret: start};
}

/**
 * Pure function. Insert text at a caret, replacing the range first. The text goes in as it is ("\n" is a line
 * break inside the paragraph) with the given style.
 *
 * @param {object[]} paragraphs
 * @param {{start: object, end: object}} range
 * @param {string} text
 * @param {object} style - run style of the new text
 * @returns {{paragraphs: object[], caret: {p: number, o: number}}}
 *
 * @example insertText([{runs: [{text: "Hlo"}]}], {start: {p: 0, o: 1}, end: {p: 0, o: 1}}, "el", {}).paragraphs[0].runs // [{text: "Hello"}]
 * @example insertText([{runs: [{text: "ab"}]}], {start: {p: 0, o: 1}, end: {p: 0, o: 1}}, "X", {b: true}).paragraphs[0].runs // [{text: "a"}, {b: true, text: "X"}, {text: "b"}]
 */
export function insertText(paragraphs, range, text, style) {
  const cut = deleteRange(paragraphs, range);
  const {p, o} = cut.caret;
  const para = cut.paragraphs[p];
  const runs = normalizeRuns([...sliceRuns(para.runs, 0, o), {...style, text}, ...sliceRuns(para.runs, o)], style);
  const out = cut.paragraphs.slice();
  out[p] = {...para, runs};
  return {paragraphs: out, caret: {p, o: o + text.length}};
}

/**
 * Pure function. Split the paragraph at a caret (Enter), replacing the range first. The new paragraph copies the
 * paragraph style (alignment, list, level, spacing) but not a numbering restart.
 *
 * @example splitParagraph([{list: "bullet", runs: [{text: "Hello"}]}], {start: {p: 0, o: 2}, end: {p: 0, o: 2}}).paragraphs.map(p => p.runs[0].text) // ["He", "llo"]
 */
export function splitParagraph(paragraphs, range) {
  const cut = deleteRange(paragraphs, range);
  const {p, o} = cut.caret;
  const para = cut.paragraphs[p];
  const style = styleAt(para.runs, o);
  const {start, ...rest} = para;
  const left = {...para, runs: normalizeRuns(sliceRuns(para.runs, 0, o), style)};
  const right = {...rest, runs: normalizeRuns(sliceRuns(para.runs, o), style)};
  return {paragraphs: [...cut.paragraphs.slice(0, p), left, right, ...cut.paragraphs.slice(p + 1)], caret: {p: p + 1, o: 0}};
}

/**
 * Pure function. Insert plain text (a paste): each line after the first starts a new paragraph.
 *
 * @example insertPlain([{runs: [{text: "ad"}]}], {start: {p: 0, o: 1}, end: {p: 0, o: 1}}, "b\nc", {}).paragraphs.map(paragraphText) // ["ab", "cd"]
 */
export function insertPlain(paragraphs, range, text, style) {
  let state = deleteRange(paragraphs, range);
  text.split(/\r\n|\r|\n/).forEach((line, i) => {
    if (i) state = splitParagraph(state.paragraphs, {start: state.caret, end: state.caret});
    state = insertText(state.paragraphs, {start: state.caret, end: state.caret}, line, style);
  });
  return state;
}

/**
 * Pure function. The offset one grapheme (user-perceived character) before or after `o`.
 *
 * @example graphemeStep("a👍🏽b", 4, -1) // 1
 * @example graphemeStep("abc", 1, 1) // 2
 */
export function graphemeStep(text, o, dir) {
  const bounds = [...new Intl.Segmenter(undefined, {granularity: "grapheme"}).segment(text)].map(s => s.index).concat(text.length);
  return dir < 0 ? Math.max(0, ...bounds.filter(b => b < o)) : Math.min(text.length, ...bounds.filter(b => b > o));
}

/**
 * Pure function. The offset of the previous (dir -1) or next (dir 1) word boundary, skipping spaces, as Ctrl+Backspace
 * and Ctrl+Delete do.
 *
 * @example wordStep("hello big world", 9, -1) // 6
 * @example wordStep("hello big world", 5, 1) // 9
 */
export function wordStep(text, o, dir) {
  const words = [...new Intl.Segmenter(undefined, {granularity: "word"}).segment(text)].filter(s => s.isWordLike);
  if (dir < 0) return words.map(s => s.index).filter(i => i < o).pop() ?? 0;
  return words.map(s => s.index + s.segment.length).find(e => e > o) ?? text.length;
}

/**
 * Pure function. Backspace (dir -1) or Delete (dir 1) at a selection. A range is deleted. At the start of a list
 * paragraph Backspace first removes its marker; at a paragraph edge the paragraphs merge. `word` deletes to the word
 * boundary.
 *
 * @param {object[]} paragraphs
 * @param {{start: object, end: object}} range
 * @param {number} dir - -1 backward, 1 forward
 * @param {boolean} [word]
 * @returns {{paragraphs: object[], caret: {p: number, o: number}}}
 *
 * @example deleteAt([{runs: [{text: "ab"}]}, {runs: [{text: "cd"}]}], {start: {p: 1, o: 0}, end: {p: 1, o: 0}}, -1).paragraphs.map(paragraphText) // ["abcd"]
 * @example deleteAt([{list: "bullet", runs: [{text: "ab"}]}], {start: {p: 0, o: 0}, end: {p: 0, o: 0}}, -1).paragraphs[0].list // null
 */
export function deleteAt(paragraphs, range, dir, word = false) {
  if (!isCollapsed(range)) return deleteRange(paragraphs, range);
  const {p, o} = range.start;
  const text = paragraphText(paragraphs[p]);
  if (dir < 0 && o === 0) {
    if (paragraphs[p].list) return {paragraphs: paragraphs.map((q, i) => i === p ? {...q, list: null} : q), caret: range.start};
    if (p === 0) return {paragraphs, caret: range.start};
    return deleteRange(paragraphs, {start: {p: p - 1, o: paragraphText(paragraphs[p - 1]).length}, end: {p, o: 0}});
  }
  if (dir > 0 && o === text.length) {
    if (p === paragraphs.length - 1) return {paragraphs, caret: range.start};
    return deleteRange(paragraphs, {start: range.start, end: {p: p + 1, o: 0}});
  }
  const other = word ? wordStep(text, o, dir) : graphemeStep(text, o, dir);
  return deleteRange(paragraphs, {start: {p, o: Math.min(o, other)}, end: {p, o: Math.max(o, other)}});
}

// ---------------------------------------------------------------------------------------------------------------
// Formatting a range

/**
 * Pure function. Restyle the runs in a range: `patch(style)` returns each run's new style. A paragraph the range
 * covers end to end is restyled whole, its empty run too, so an empty line keeps the formatting for what is typed.
 *
 * @param {object[]} paragraphs
 * @param {{start: object, end: object}} range
 * @param {(style: object) => object} patch
 * @returns {object[]}
 *
 * @example applyRunPatch([{runs: [{text: "Hello"}]}], {start: {p: 0, o: 1}, end: {p: 0, o: 3}}, s => ({...s, b: true}))[0].runs // [{text: "H"}, {b: true, text: "el"}, {text: "lo"}]
 */
export function applyRunPatch(paragraphs, range, patch) {
  const {start, end} = range;
  return paragraphs.map((para, i) => {
    if (i < start.p || i > end.p) return para;
    const length = paragraphText(para).length;
    const from = i === start.p ? start.o : 0, to = i === end.p ? end.o : length;
    if (from === 0 && to === length) return {...para, runs: normalizeRuns(para.runs.map(r => ({...patch(styleOf(r)), text: r.text})))};
    if (from === to) return para;
    const restyled = sliceRuns(para.runs, from, to).map(r => ({...patch(styleOf(r)), text: r.text}));
    return {...para, runs: normalizeRuns([...sliceRuns(para.runs, 0, from), ...restyled, ...sliceRuns(para.runs, to)])};
  });
}

/**
 * Pure function. A style patch that sets one key, or removes it when value is undefined (so it inherits again).
 *
 * @example setStyle("b", true)({i: true}) // {i: true, b: true}
 * @example setStyle("size", undefined)({size: 20, b: true}) // {b: true}
 */
export function setStyle(key, value) {
  return style => {
    const {[key]: dropped, ...rest} = style;
    return value === undefined ? rest : {...rest, [key]: value};
  };
}

/**
 * Pure function. Restyle the paragraphs a range touches: `patch(paragraph)` returns the new paragraph.
 *
 * @example applyParagraphPatch([{align: "left", runs: []}, {align: "left", runs: []}], {start: {p: 1, o: 0}, end: {p: 1, o: 0}}, q => ({...q, align: "center"})).map(q => q.align) // ["left", "center"]
 */
export function applyParagraphPatch(paragraphs, range, patch) {
  return paragraphs.map((para, i) => i >= range.start.p && i <= range.end.p ? patch(para) : para);
}

/**
 * Pure function. The runs a range covers (split at its ends). A caret, or a range over empty lines only, gives the
 * style typing there would take, as one empty run.
 *
 * @example rangeRuns([{runs: [{text: "ab", b: true}, {text: "cd"}]}], {start: {p: 0, o: 1}, end: {p: 0, o: 3}}) // [{text: "b", b: true}, {text: "c"}]
 * @example rangeRuns([{runs: [{text: "ab", b: true}]}], {start: {p: 0, o: 1}, end: {p: 0, o: 1}}) // [{b: true, text: ""}]
 */
export function rangeRuns(paragraphs, range) {
  const {start, end} = range;
  const runs = [];
  for (let i = start.p; i <= end.p; i++) {
    const length = paragraphText(paragraphs[i]).length;
    runs.push(...sliceRuns(paragraphs[i].runs, i === start.p ? start.o : 0, i === end.p ? end.o : length));
  }
  return runs.length ? runs : [{...styleAt(paragraphs[start.p].runs, start.o), text: ""}];
}

/**
 * Pure function. The formatting shared by runs: each style key maps to its effective value when every run agrees,
 * or to undefined when they differ (a toolbar then shows it blank). Booleans are true/false.
 *
 * @param {object[]} runs
 * @param {object} defaults - body defaults
 * @returns {object}
 *
 * @example commonStyle([{text: "a", b: true, size: 20}, {text: "b", size: 20}], {size: 24}) // {b: undefined, i: false, u: false, s: false, color: undefined, size: 20, font: undefined, highlight: undefined, baseline: undefined, spacing: undefined, caps: false, link: undefined}
 */
export function commonStyle(runs, defaults) {
  const BOOLEAN = new Set(["b", "i", "u", "s", "caps"]);
  const styles = runs.map(r => effectiveRun(r, defaults));
  return Object.fromEntries(STYLE_KEYS.map(key => {
    const values = new Set(styles.map(s => BOOLEAN.has(key) ? Boolean(s[key]) : s[key]));
    return [key, values.size === 1 ? [...values][0] : undefined];
  }));
}

/**
 * Pure function. The value of a paragraph key shared by the paragraphs a range touches, or undefined when mixed.
 *
 * @example commonParagraph([{align: "center"}, {align: "center"}], {start: {p: 0, o: 0}, end: {p: 1, o: 0}}, "align", "left") // "center"
 * @example commonParagraph([{align: "center"}, {}], {start: {p: 0, o: 0}, end: {p: 1, o: 0}}, "align", "left") // undefined
 */
export function commonParagraph(paragraphs, range, key, fallback = null) {
  const values = new Set(paragraphs.slice(range.start.p, range.end.p + 1).map(p => p[key] ?? fallback));
  return values.size === 1 ? [...values][0] : undefined;
}

/**
 * Pure function. The word around a caret, or null when the caret is not inside a word (then formatting applies to
 * what is typed next). A caret at a word's end counts as inside it, as presentation programs do.
 *
 * @example wordRange([{runs: [{text: "hello world"}]}], {p: 0, o: 8}) // {start: {p: 0, o: 6}, end: {p: 0, o: 11}}
 * @example wordRange([{runs: [{text: "hello world"}]}], {p: 0, o: 0}) // null
 */
export function wordRange(paragraphs, pos) {
  const text = paragraphText(paragraphs[pos.p]);
  for (const s of new Intl.Segmenter(undefined, {granularity: "word"}).segment(text)) {
    if (s.isWordLike && s.index < pos.o && pos.o <= s.index + s.segment.length) return {start: {p: pos.p, o: s.index}, end: {p: pos.p, o: s.index + s.segment.length}};
  }
  return null;
}

/**
 * Pure function. The next font size up (dir 1) or down (dir -1) in FONT_SIZES from any size.
 *
 * @example stepSize(24, 1) // 28
 * @example stepSize(25, -1) // 24
 * @example stepSize(300, 1) // 300
 */
export function stepSize(size, dir) {
  if (dir > 0) return FONT_SIZES.find(s => s > size) ?? size;
  return [...FONT_SIZES].reverse().find(s => s < size) ?? size;
}

/**
 * Pure function. Change the case of `text`, a slice of a longer paragraph: `before` is the paragraph text before
 * it, for sentence and word starts.
 *
 * @param {string} text
 * @param {"sentence"|"lower"|"upper"|"title"|"toggle"} mode
 * @param {string} [before]
 * @returns {string}
 *
 * @example changeCase("hello WORLD. bye", "sentence") // "Hello world. Bye"
 * @example changeCase("hello big world", "title") // "Hello Big World"
 * @example changeCase("Hello", "toggle") // "hELLO"
 * @example changeCase("lo there", "title", "hel") // "lo There"
 */
export function changeCase(text, mode, before = "") {
  if (mode === "upper") return text.toUpperCase();
  if (mode === "lower") return text.toLowerCase();
  if (mode === "toggle") return [...text].map(c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join("");
  let prev = before, out = "";
  for (const c of text) {
    const start = mode === "title" ? !/[\p{L}\p{N}'’]$/u.test(prev) : /(^|[.!?])\s*$/.test(prev);
    out += start ? c.toUpperCase() : c.toLowerCase();
    prev += c;
  }
  return out;
}

/**
 * Pure function. Replace the text of a range character for character with `fn(slice, before)` (used for change
 * case), keeping each run's formatting. If the new text has another length (ß → SS), the slice takes the first
 * run's style.
 *
 * @example mapRangeText([{runs: [{text: "ab", b: true}, {text: "cd"}]}], {start: {p: 0, o: 1}, end: {p: 0, o: 3}}, s => s.toUpperCase())[0].runs // [{b: true, text: "aB"}, {text: "Cd"}]
 */
export function mapRangeText(paragraphs, range, fn) {
  const {start, end} = range;
  return paragraphs.map((para, i) => {
    if (i < start.p || i > end.p) return para;
    const text = paragraphText(para);
    const from = i === start.p ? start.o : 0, to = i === end.p ? end.o : text.length;
    if (from === to) return para;
    const mapped = fn(text.slice(from, to), text.slice(0, from));
    const middle = sliceRuns(para.runs, from, to);
    let restyled;
    if (mapped.length === to - from) {
      let pos = 0;
      restyled = middle.map(r => { const part = {...r, text: mapped.slice(pos, pos + r.text.length)}; pos += r.text.length; return part; });
    } else restyled = [{...styleOf(middle[0]), text: mapped}];
    return {...para, runs: normalizeRuns([...sliceRuns(para.runs, 0, from), ...restyled, ...sliceRuns(para.runs, to)])};
  });
}
