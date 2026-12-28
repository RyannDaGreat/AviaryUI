/**
 * Find and replace. findMatches() lists the cells that match (reading order), nextMatch() steps through them from the
 * active cell, replaceMatches() rewrites them as one undo step. Matching is on the displayed text, or with `inFormulas`
 * on the raw content (formula text, the typed number). Excel's `*` and `?` wildcards (`~` escapes them) are on unless
 * `useRegex`; searching is case-insensitive unless `matchCase`.
 */
import {intersect} from "./addr.js";
import {parseInput} from "./input.js";

/**
 * @typedef {Object} FindOptions
 * @property {'sheet'|'workbook'|'selection'} [scope]  ['sheet']: the sheet `sheet` names (the active one by default)
 * @property {number} [sheet]            sheet index for scope 'sheet' and 'selection' [wb.active]
 * @property {Array<{r1: number, c1: number, r2: number, c2: number}>} [ranges]  scope 'selection': the ranges [the sheet's selection]
 * @property {boolean} [matchCase]
 * @property {boolean} [wholeCell]       the whole text must match, not part of it
 * @property {boolean} [inFormulas]      match the raw content instead of the displayed text
 * @property {boolean} [useRegex]        the query is a JavaScript regular expression
 */

const ANY_TEXT = "[\\s\\S]*?", ANY_CHAR = "[\\s\\S]";  // wildcards; "any text" is lazy so a replacement stops at the first end

/**
 * Pure function. Escape text for use inside a regular expression.
 *
 * @example escapeRegex("a.b*c") // "a\\.b\\*c"
 */
const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Pure function. Regular-expression source for an Excel wildcard pattern: `*` any text, `?` any one character, `~*`
 * `~?` `~~` the literal characters; everything else literal.
 *
 * @param {string} query
 * @returns {string}
 *
 * @example wildcardToRegex("a*b?") // "a[\\s\\S]*?b[\\s\\S]"
 * @example wildcardToRegex("what~?") // "what\\?"
 * @example wildcardToRegex("1+1=2") // "1\\+1=2"
 */
export function wildcardToRegex(query) {
  let out = "";
  for (let i = 0; i < query.length; i++) {
    const ch = query[i];
    if (ch === "~" && i + 1 < query.length && "*?~".includes(query[i + 1])) out += escapeRegex(query[++i]);
    else out += ch === "*" ? ANY_TEXT : ch === "?" ? ANY_CHAR : escapeRegex(ch);
  }
  return out;
}

/**
 * Pure function. The regular expression for a query. An invalid regular expression throws a SyntaxError whose message
 * says what is wrong (the caller shows it).
 *
 * @param {string} query
 * @param {FindOptions} [options]
 * @param {boolean} [global] - for replacing every occurrence in a text
 * @returns {RegExp}
 *
 * @example compilePattern("t*l", {wholeCell: true}).test("TOTAL") // true
 * @example compilePattern("a.c", {useRegex: true, matchCase: true}).test("abc") // true
 * @example compilePattern("(", {useRegex: true}) // throws SyntaxError: Invalid regular expression: /(/: Unterminated group
 */
export function compilePattern(query, {matchCase = false, wholeCell = false, useRegex = false} = {}, global = false) {
  const source = useRegex ? query : wildcardToRegex(query);
  return new RegExp(wholeCell ? `^(?:${source})$` : source, (matchCase ? "" : "i") + (global ? "g" : ""));
}

/**
 * Pure function. The text of a raw cell content: numbers as typed, booleans as TRUE / FALSE, text and formulas as they are.
 *
 * @example contentText(42) // "42"
 * @example contentText(true) // "TRUE"
 * @example contentText("=A1*2") // "=A1*2"
 */
const contentText = raw => typeof raw === "boolean" ? (raw ? "TRUE" : "FALSE") : String(raw);

/**
 * Pure function. A stored engine content back to the raw value (drops the apostrophe that marks stored text; the
 * same as fromEngine in workbook.svelte.js, which cannot be imported without the Svelte compiler).
 *
 * @example unquote("'00123") // "00123"
 * @example unquote(5) // 5
 */
const unquote = content => typeof content === "string" && content.startsWith("'") ? content.slice(1) : content;

/**
 * Query. Whether any format of the sheet (sheet, column, row or cell layer) changes how text is shown. When none does,
 * a text cell shows its own text and the per-cell display call can be skipped.
 *
 * @param {import('./workbook.svelte.js').Sheet} sheet
 * @returns {boolean}
 *
 * @example hasNumberFormats({sheetStyle: undefined, colStyles: new Map(), rowStyles: new Map(), styles: new Map([[0, {numFmt: "0.00"}]])}) // true
 */
function hasNumberFormats(sheet) {
  const formatted = style => Boolean(style?.numFmt) && style.numFmt !== "General";
  return formatted(sheet.sheetStyle) || [sheet.colStyles, sheet.rowStyles, sheet.styles].some(map => [...map.values()].some(formatted));
}

/**
 * Query. The text of every non-empty cell of a sheet region that satisfies `test`, in reading order. Reads the whole
 * sheet through one engine call (values or serialized contents) instead of one call per cell.
 *
 * @param {import('./workbook.svelte.js').Workbook} wb
 * @param {number} index - sheet index
 * @param {{r1: number, c1: number, r2: number, c2: number}} region
 * @param {(text: string) => boolean} test
 * @param {boolean} inFormulas
 * @returns {Array<{sheet: number, r: number, c: number}>}
 */
function scanRegion(wb, index, region, test, inFormulas) {
  const sheet = wb.sheets[index], id = wb.hfId(sheet), found = [];
  const grid = inFormulas ? wb.hf.getSheetSerialized(id) : wb.hf.getSheetValues(id);
  const stringsAreText = !inFormulas && !wb.showFormulas && !hasNumberFormats(sheet);
  for (let r = region.r1; r <= region.r2; r++) {
    const row = grid[r];
    if (!row) continue;
    for (let c = region.c1; c <= Math.min(region.c2, row.length - 1); c++) {
      const value = row[c];
      if (value === null || value === undefined || value === "") continue;
      let text;
      if (inFormulas) text = contentText(unquote(value));
      else text = typeof value === "string" && stringsAreText ? value : wb.display(sheet, r, c).text;
      if (text !== "" && test(text)) found.push({sheet: index, r, c});
    }
  }
  return found;
}

/**
 * Pure function. Order two matches (sheet, then row, then column).
 *
 * @example compareCells({sheet: 0, r: 5, c: 1}, {sheet: 0, r: 5, c: 3}) // -2
 */
export const compareCells = (a, b) => a.sheet - b.sheet || a.r - b.r || a.c - b.c;

/**
 * Query. Every cell that matches, in reading order (rows top to bottom, then columns left to right, within each
 * sheet; sheets in tab order). Only the used part of each sheet is looked at. An empty query matches nothing. Throws
 * for an invalid regular expression (the message says what is wrong).
 *
 * @param {import('./workbook.svelte.js').Workbook} wb
 * @param {string} query
 * @param {FindOptions} [options]
 * @returns {Array<{sheet: number, r: number, c: number}>}
 *
 * @example findMatches(wb, "tot*", {scope: "workbook"}) // [{sheet: 0, r: 9, c: 0}, {sheet: 1, r: 3, c: 2}]
 * @example findMatches(wb, "=SUM", {inFormulas: true}) // [{sheet: 0, r: 9, c: 1}]
 * @example findMatches(wb, "^[0-9]+$", {useRegex: true, scope: "selection"}) // matches only inside the selected ranges
 */
export function findMatches(wb, query, options = {}) {
  const {scope = "sheet", sheet = wb.active, inFormulas = false} = options;
  if (query === "") return [];
  const pattern = compilePattern(query, options), test = text => pattern.test(text);
  const indices = scope === "workbook" ? wb.sheets.map((_, i) => i) : [sheet];
  const matches = [];
  for (const index of indices) {
    const target = wb.sheets[index], {rows, cols} = wb.contentExtent(target);
    const used = {r1: 0, c1: 0, r2: rows - 1, c2: cols - 1};
    const regions = scope === "selection" ? (options.ranges ?? target.selection.ranges).map(range => intersect(range, used)).filter(Boolean) : [used];
    const found = regions.flatMap(region => scanRegion(wb, index, region, test, inFormulas));
    if (regions.length > 1) {  // overlapping selections: reading order, each cell once
      found.sort(compareCells);
      matches.push(...found.filter((m, i) => i === 0 || compareCells(found[i - 1], m) !== 0));
    } else matches.push(...found);
  }
  return matches;
}

/**
 * Pure function. The next (direction 1) or previous (-1) match after a cell, wrapping around the ends. The matches
 * must be in reading order, as findMatches() returns them.
 *
 * @param {Array<{sheet: number, r: number, c: number}>} matches
 * @param {{sheet: number, r: number, c: number}} from - the active cell
 * @param {1|-1} [direction]
 * @returns {{index: number, match: {sheet: number, r: number, c: number}} | null} null when there are no matches
 *
 * @example nextMatch([{sheet: 0, r: 1, c: 0}, {sheet: 0, r: 4, c: 2}], {sheet: 0, r: 1, c: 0}) // {index: 1, match: {sheet: 0, r: 4, c: 2}}
 * @example nextMatch([{sheet: 0, r: 1, c: 0}, {sheet: 0, r: 4, c: 2}], {sheet: 0, r: 4, c: 2}) // {index: 0, match: {sheet: 0, r: 1, c: 0}} (wrapped)
 * @example nextMatch([{sheet: 0, r: 1, c: 0}, {sheet: 0, r: 4, c: 2}], {sheet: 0, r: 1, c: 0}, -1) // {index: 1, match: {sheet: 0, r: 4, c: 2}} (wrapped back)
 */
export function nextMatch(matches, from, direction = 1) {
  if (!matches.length) return null;
  let lo = 0, hi = matches.length;  // first index whose match is not before `from`
  while (lo < hi) { const mid = (lo + hi) >> 1; if (compareCells(matches[mid], from) < 0) lo = mid + 1; else hi = mid; }
  const onFrom = lo < matches.length && compareCells(matches[lo], from) === 0;
  const index = direction > 0 ? (onFrom ? lo + 1 : lo) % matches.length : (lo - 1 + matches.length) % matches.length;
  return {index, match: matches[index]};
}

/**
 * Query. The new raw content of a matched cell, or undefined when it stays as it is: formulas are not edited through
 * their shown value; text is replaced in the text; a number matched as shown (or as typed, with `inFormulas`) has the
 * replacement made in that text and the result read as typed (so "12" -> "13" stays a number).
 *
 * @param {import('./workbook.svelte.js').Workbook} wb
 * @param {import('./workbook.svelte.js').Sheet} sheet
 * @param {{r: number, c: number}} cell
 * @param {RegExp} pattern - global
 * @param {string | ((...match: string[]) => string)} substitute
 * @param {boolean} inFormulas
 * @returns {number|string|boolean|undefined}
 *
 * @example replacedContent(wb, sheet, {r: 0, c: 0}, /cat/gi, () => "dog", false) // "dog food" for a cell holding "cat food"
 */
function replacedContent(wb, sheet, {r, c}, pattern, substitute, inFormulas) {
  const raw = wb.raw(sheet, r, c);
  if (raw === null || (!inFormulas && typeof raw === "string" && raw.startsWith("="))) return undefined;
  const text = typeof raw === "string" ? raw : inFormulas ? contentText(raw) : wb.display(sheet, r, c).text;
  const next = text.replace(pattern, substitute);
  if (next === text) return undefined;
  return typeof raw === "string" ? next : parseInput(next).raw;
}

/**
 * Pure function. Group edits into runs of horizontally adjacent cells (one engine write per run). Edits must be in
 * reading order.
 *
 * @param {Array<{sheet: number, r: number, c: number, raw: *}>} edits
 * @returns {Array<{sheet: number, r: number, c: number, row: Array<*>}>}
 *
 * @example runsOf([{sheet: 0, r: 1, c: 0, raw: "a"}, {sheet: 0, r: 1, c: 1, raw: "b"}, {sheet: 0, r: 1, c: 5, raw: "c"}])
 *   // [{sheet: 0, r: 1, c: 0, row: ["a", "b"]}, {sheet: 0, r: 1, c: 5, row: ["c"]}]
 */
export function runsOf(edits) {
  const runs = [];
  for (const edit of edits) {
    const last = runs.at(-1);
    if (last && last.sheet === edit.sheet && last.r === edit.r && last.c + last.row.length === edit.c) last.row.push(edit.raw);
    else runs.push({sheet: edit.sheet, r: edit.r, c: edit.c, row: [edit.raw]});
  }
  return runs;
}

/**
 * Command. Replace the query with `replacement` in the matched cells, as one undo step ("Replace"). The matches should
 * come from findMatches() with the same query and options; a cell whose content no longer matches is left alone, and
 * so is a formula found by its shown value (replace those with `inFormulas`). A replacement in a formula changes the
 * formula text; in text, the text; a number's replacement is read as typed (parseInput), its number format unchanged.
 * Without `useRegex` the replacement is literal text; with it, `$1`, `$&` and so on work.
 *
 * @param {import('./workbook.svelte.js').Workbook} wb
 * @param {Array<{sheet: number, r: number, c: number}>} matches
 * @param {string} query
 * @param {string} replacement
 * @param {FindOptions} [options]
 * @returns {number} how many cells changed
 *
 * @example replaceMatches(wb, findMatches(wb, "cat"), "cat", "dog") // 3 (cells now say "dog ...")
 * @example replaceMatches(wb, findMatches(wb, "A1", {inFormulas: true}), "A1", "B1", {inFormulas: true}) // 1 ("=A1*2" -> "=B1*2")
 */
export function replaceMatches(wb, matches, query, replacement, options = {}) {
  const pattern = compilePattern(query, options, true);
  const substitute = options.useRegex ? replacement : () => replacement;  // literal unless regex capture references are wanted
  const edits = [];
  for (const m of matches) {
    const raw = replacedContent(wb, wb.sheets[m.sheet], m, pattern, substitute, Boolean(options.inFormulas));
    if (raw !== undefined) edits.push({...m, raw});
  }
  wb.transact("Replace", () => {
    for (const run of runsOf(edits)) wb.setContents(wb.sheets[run.sheet], run.r, run.c, [run.row]);
  });
  return edits.length;
}
