/**
 * References inside formula text: find them (for colouring and drawing), move them when a formula is copied or
 * filled, cycle $ anchors (F4), decide where a clicked cell inserts a reference (point mode), and rename sheets.
 * Works on any text with A1 references ("=SUM(A1:B2)", "Sales!A1:D13", "=$H$2:$H$9"); strings in double quotes are
 * skipped, and names, function names (LOG10() and booleans are not references.
 */
import {MAX_ROWS, MAX_COLS, colName, colIndex, quoteSheet} from "./addr.js";

const SHEET = /(?:'((?:[^']|'')+)'|([\p{L}\p{N}_.]+))!/uy;
const CELLS = /(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?::(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7}))?/y;
const COLS = /(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})/y;
const ROWS = /(\$?)(\d{1,7}):(\$?)(\d{1,7})/y;
const NAME_CHAR = /[\p{L}\p{N}_.$\\]/u;  // a character that belongs to a name, number or reference
const BEFORE_REF = /[\p{L}\p{N}_.$\\#!]/u;  // a reference cannot start right after one of these
const AFTER_REF = /[\p{L}\p{N}_.$\\(!\['"]/u;  // nor end right before one (e.g. "LOG10(" is a function call)
const LOOKS_LIKE_REF = /^([A-Za-z]{1,3}\d+|[Rr]\d*[Cc]\d*)$/;  // sheet names Excel must quote though they are plain words
const POINT_BEFORE = "=(,+-*/^&<>:;{";  // a reference may follow these (Excel's point mode)
const POINT_AFTER = ")+-*/^&=<>,;:}";  // and may precede these
const TOKEN_CACHE_LIMIT = 10000;  // memory bound: the token cache is dropped when it holds this many formulas

/**
 * @typedef {{c?: number, absC?: boolean, r?: number, absR?: boolean}} RefPart  0-based; cols have no r, rows no c
 * @typedef {{start: number, end: number, text: string, sheet: string, sheetText: string, kind: 'cell'|'cols'|'rows',
 *   parts: RefPart[], range: {r1: number, c1: number, r2: number, c2: number}}} Ref
 */

/**
 * Pure function. A part's A1 text.
 *
 * @example partText({c: 0, absC: true, r: 4, absR: false}) // "$A5"
 * @example partText({c: 2, absC: false}) // "C"
 */
const partText = p => (p.c === undefined ? "" : (p.absC ? "$" : "") + colName(p.c)) + (p.r === undefined ? "" : (p.absR ? "$" : "") + (p.r + 1));

/**
 * Pure function. The 0-based range a reference covers.
 *
 * @example refRange("cell", [{c: 1, r: 3}, {c: 0, r: 0}]) // {r1: 0, c1: 0, r2: 3, c2: 1}
 * @example refRange("cols", [{c: 2}, {c: 2}]) // {r1: 0, c1: 2, r2: 1048575, c2: 2}
 */
function refRange(kind, [a, b = a]) {
  const r1 = kind === "cols" ? 0 : Math.min(a.r, b.r), r2 = kind === "cols" ? MAX_ROWS - 1 : Math.max(a.r, b.r);
  const c1 = kind === "rows" ? 0 : Math.min(a.c, b.c), c2 = kind === "rows" ? MAX_COLS - 1 : Math.max(a.c, b.c);
  return {r1, c1, r2, c2};
}

/**
 * Pure function. Whether every part lies on the sheet.
 *
 * @example partsValid([{c: 0, r: 0}]) // true
 * @example partsValid([{c: 16384, r: 0}]) // false
 */
const partsValid = parts => parts.every(p => (p.c === undefined || (p.c >= 0 && p.c < MAX_COLS)) && (p.r === undefined || (p.r >= 0 && p.r < MAX_ROWS)));

/**
 * Pure function. Parse the reference body (after any sheet prefix) at position i: kind, parts and end, or null.
 *
 * @example matchBody("=A1+1", 1) // {kind: "cell", parts: [{absC: false, c: 0, absR: false, r: 0}], end: 3}
 */
function matchBody(text, i) {
  let m;
  CELLS.lastIndex = i;
  if ((m = CELLS.exec(text))) {
    const parts = [{absC: !!m[1], c: colIndex(m[2]), absR: !!m[3], r: Number(m[4]) - 1}];
    if (m[6]) parts.push({absC: !!m[5], c: colIndex(m[6]), absR: !!m[7], r: Number(m[8]) - 1});
    return {kind: "cell", parts, end: CELLS.lastIndex};
  }
  COLS.lastIndex = i;
  if ((m = COLS.exec(text))) return {kind: "cols", parts: [{absC: !!m[1], c: colIndex(m[2])}, {absC: !!m[3], c: colIndex(m[4])}], end: COLS.lastIndex};
  ROWS.lastIndex = i;
  if ((m = ROWS.exec(text))) return {kind: "rows", parts: [{absR: !!m[1], r: Number(m[2]) - 1}, {absR: !!m[3], r: Number(m[4]) - 1}], end: ROWS.lastIndex};
  return null;
}

/**
 * Pure function. The reference starting exactly at position i, or null.
 *
 * @example refAt("=Sheet1!B2*2", 1).text // "Sheet1!B2"
 */
function refAt(text, i) {
  if (i > 0 && BEFORE_REF.test(text[i - 1])) return null;
  SHEET.lastIndex = i;
  const s = SHEET.exec(text), bodyAt = s ? SHEET.lastIndex : i;
  const body = matchBody(text, bodyAt);
  if (!body || (body.end < text.length && AFTER_REF.test(text[body.end])) || !partsValid(body.parts)) return null;
  const sheet = s ? (s[1] !== undefined ? s[1].replace(/''/g, "'") : s[2]) : "";
  return {start: i, end: body.end, text: text.slice(i, body.end), sheet, sheetText: s ? s[0] : "", kind: body.kind,
    parts: body.parts, range: refRange(body.kind, body.parts)};
}

/**
 * Pure function. Every reference in formula text, in order, with its character span [start, end).
 *
 * @param {string} formula
 * @returns {Ref[]}
 *
 * @example formulaRefs("=SUM(A1:B2)*'My Sheet'!$C$3").map(r => r.text) // ["A1:B2", "'My Sheet'!$C$3"]
 * @example formulaRefs("=A1:B2")[0].range // {r1: 0, c1: 0, r2: 1, c2: 1}
 * @example formulaRefs('=LOG10(5)&"A1"&TRUE') // []
 */
export function formulaRefs(formula) {
  const refs = [];
  for (let i = 0; i < formula.length;) {
    const ch = formula[i];
    if (ch === '"') {  // string literal; "" inside is an escaped quote
      for (i++; i < formula.length; i++) if (formula[i] === '"' && formula[++i] !== '"') break;
      continue;
    }
    const ref = (ch === "'" || NAME_CHAR.test(ch)) && refAt(formula, i);
    if (ref) { refs.push(ref); i = ref.end; continue; }
    if (NAME_CHAR.test(ch)) while (i < formula.length && NAME_CHAR.test(formula[i])) i++;
    else i++;
  }
  return refs;
}

let tokenCache = new Map();  // formula -> formulaRefs(formula), for formulas shifted many times (fill, CF per cell)

/**
 * Near-pure function (memoises formulaRefs in a module-level Map). Cached references of a formula.
 *
 * @example cachedRefs("=A1").length // 1
 */
function cachedRefs(formula) {
  let refs = tokenCache.get(formula);
  if (!refs) {
    if (tokenCache.size >= TOKEN_CACHE_LIMIT) tokenCache = new Map();
    tokenCache.set(formula, refs = formulaRefs(formula));
  }
  return refs;
}

/**
 * Near-pure function (uses the token cache). Replace each reference's text by fn(ref) (a string, or null to keep it).
 *
 * @example mapRefs("=A1+B2", r => r.text.toLowerCase()) // "=a1+b2"
 */
function mapRefs(formula, fn) {
  let out = "", at = 0;
  for (const ref of cachedRefs(formula)) {
    const text = fn(ref);
    if (text === null) continue;
    out += formula.slice(at, ref.start) + text;
    at = ref.end;
  }
  return out + formula.slice(at);
}

/**
 * Near-pure function (uses the token cache). Move relative references by (dRow, dCol), as Excel does when a formula
 * is copied or filled. $-anchored parts stay. A reference moved off the sheet becomes #REF! (keeping its sheet prefix).
 *
 * @param {string} formula
 * @param {number} dRow
 * @param {number} dCol
 * @returns {string}
 *
 * @example shiftFormula("=A1+$B$2+C$3", 1, 1) // "=B2+$B$2+D$3"
 * @example shiftFormula("=SUM(A:A)+'My Sheet'!A1:B2", 2, 1) // "=SUM(B:B)+'My Sheet'!B3:C4"
 * @example shiftFormula("=A1*2", -1, 0) // "=#REF!*2"
 */
export function shiftFormula(formula, dRow, dCol) {
  if (!dRow && !dCol) return formula;
  return mapRefs(formula, ref => {
    const parts = ref.parts.map(p => ({...p, c: p.c === undefined || p.absC ? p.c : p.c + dCol, r: p.r === undefined || p.absR ? p.r : p.r + dRow}));
    if (parts.every((p, k) => p.c === ref.parts[k].c && p.r === ref.parts[k].r)) return null;
    return ref.sheetText + (partsValid(parts) ? parts.map(partText).join(":") : "#REF!");
  });
}

/**
 * Pure function. The reference at or just before the caret (the one containing it, else the last one ending before it).
 *
 * @example refNear(formulaRefs("=A1+B2"), 3).text // "A1"
 */
function refNear(refs, caret) {
  return refs.find(r => r.start <= caret && caret <= r.end) ?? refs.filter(r => r.end <= caret).pop() ?? null;
}

/**
 * Pure function. Excel's F4 on the reference at/before the caret: A1 -> $A$1 -> A$1 -> $A1 -> A1 (a range cycles both
 * ends to the first end's next state; whole columns/rows toggle their single anchor). The new reference is selected.
 *
 * @param {string} formula
 * @param {number} caret
 * @returns {{formula: string, caret: number, selStart: number, selEnd: number}}
 *
 * @example cycleAbsolute("=A1+B2", 3) // {formula: "=$A$1+B2", caret: 5, selStart: 1, selEnd: 5}
 * @example cycleAbsolute("=$A$1:B2", 8).formula // "=A$1:B$2"
 */
export function cycleAbsolute(formula, caret) {
  const ref = refNear(formulaRefs(formula), caret);
  if (!ref) return {formula, caret, selStart: caret, selEnd: caret};
  const [p] = ref.parts;
  const next = ref.kind === "cols" ? {absC: !p.absC} : ref.kind === "rows" ? {absR: !p.absR}
    : !p.absC && !p.absR ? {absC: true, absR: true} : p.absC && p.absR ? {absC: false, absR: true}
    : !p.absC ? {absC: true, absR: false} : {absC: false, absR: false};
  const text = ref.sheetText + ref.parts.map(q => partText({...q, ...next})).join(":");
  const selEnd = ref.start + text.length;
  return {formula: formula.slice(0, ref.start) + text + formula.slice(ref.end), caret: selEnd, selStart: ref.start, selEnd};
}

/**
 * Pure function. Whether clicking a cell while editing should insert a reference at the caret (Excel's point mode):
 * the text is a formula, the caret is outside a string, after "=", "(", ",", an operator or ":", and before the end,
 * a space, ")" or an operator.
 *
 * @param {string} formula
 * @param {number} caret
 * @returns {boolean}
 *
 * @example refInsertionPoint("=SUM(", 5) // true
 * @example refInsertionPoint("=A1+", 4) // true
 * @example refInsertionPoint("=A1", 3) // false
 * @example refInsertionPoint('="a(', 4) // false
 */
export function refInsertionPoint(formula, caret) {
  if (formula[0] !== "=" || caret < 1) return false;
  if ((formula.slice(0, caret).match(/"/g)?.length ?? 0) % 2) return false;
  const before = formula.slice(0, caret).trimEnd(), next = formula[caret];
  return POINT_BEFORE.includes(before[before.length - 1]) && (next === undefined || /\s/.test(next) || POINT_AFTER.includes(next));
}

/**
 * Pure function. A sheet name as a reference prefix ("Sheet2!", "'My Sheet'!"), quoting when Excel needs it.
 *
 * @example sheetPrefix("Data") // "Data!"
 * @example sheetPrefix("Q1") // "'Q1'!"
 * @example sheetPrefix("Bob's") // "'Bob''s'!"
 */
export const sheetPrefix = name => (LOOKS_LIKE_REF.test(name) ? `'${name.replace(/'/g, "''")}'` : quoteSheet(name)) + "!";

/**
 * Near-pure function (uses the token cache). Point references to sheet oldName (any case) at newName instead, for range strings the engine does
 * not own (conditional formats, validations, charts).
 *
 * @param {string} formula
 * @param {string} oldName
 * @param {string} newName
 * @returns {string}
 *
 * @example adjustForSheetRename("=Sales!A1+B2", "Sales", "Sales 2024") // "='Sales 2024'!A1+B2"
 * @example adjustForSheetRename("'Old Name'!A1:D13", "old name", "Data") // "Data!A1:D13"
 */
export function adjustForSheetRename(formula, oldName, newName) {
  const old = oldName.toLowerCase(), prefix = sheetPrefix(newName);
  return mapRefs(formula, ref => ref.sheetText && ref.sheet.toLowerCase() === old ? prefix + ref.text.slice(ref.sheetText.length) : null);
}
