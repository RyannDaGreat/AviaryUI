/**
 * Extra spreadsheet functions for HyperFormula 3.5.0: common Excel functions the engine lacks, plus a TEXT that
 * formats with the `ssf` package (the built-in TEXT turns "#,##0.00" into "1235,##0.00").
 *
 * Call registerExtraFunctions() once before building any HyperFormula instance.
 *
 * Spilled arrays: HyperFormula fixes an array formula's size when it parses the formula, before any value is known.
 * So array functions predict their size from the shapes of their arguments and from literal numbers in the formula.
 * A count that comes from a cell (TAKE(A1:B9, C1)) gives an upper bound, and the unused cells stay empty. A size that
 * has no bound (WRAPROWS, EXPAND, MUNIT, RANDARRAY with a non-literal count) does not spill, like the built-in SEQUENCE.
 *
 * Not added, because the engine cannot support them: INDIRECT (references found at run time; the engine fixes
 * dependencies at parse time), TEXTSPLIT and REGEXEXTRACT modes 1 and 2 (array size depends on the text), LAMBDA and
 * its helpers (MAP, REDUCE, BYROW, ...), CELL, INFO.
 */
import {HyperFormula, FunctionPlugin, FunctionArgumentType as Arg, ArraySize, SimpleRangeValue, CellError, ErrorType, EmptyValue} from "hyperformula";
import SSF from "ssf";

// HyperFormula's AST node type names (the engine does not export its AstNodeType enum).
const AST = {NUMBER: "NUMBER", STRING: "STRING", EMPTY: "EMPTY", MINUS: "MINUS_UNARY_OP", PLUS: "PLUS_UNARY_OP",
  PARENS: "PARENTHESES", CALL: "FUNCTION_CALL", NAME: "NAMED_EXPRESSION", ERROR: "ERROR"};
const SIGNIFICANT_DIGITS = 15;  // Excel keeps 15 significant digits; used to remove binary noise before truncating
const TYPE_CODE = {number: 1, text: 2, logical: 4, error: 16, array: 64};  // TYPE() results, fixed by Excel
const ERROR_TYPE_CODE = {DIV_BY_ZERO: 2, VALUE: 3, REF: 4, NAME: 5, NUM: 6, NA: 7, SPILL: 9};  // ERROR.TYPE() results, fixed by Excel
const ERROR_TEXT = {DIV_BY_ZERO: "#DIV/0!", NAME: "#NAME?", VALUE: "#VALUE!", NUM: "#NUM!", NA: "#N/A", CYCLE: "#CYCLE!",
  REF: "#REF!", SPILL: "#SPILL!", LIC: "#LIC!", ERROR: "#ERROR!"};
const PROBABILITY_SUM_TOLERANCE = 1e-9;  // PROB: decimal probabilities do not add to exactly 1 in binary floating point
const STATS_ROWS = 5;  // LINEST / LOGEST with stats=TRUE return 5 rows (Excel's layout)
const SIZE_UNPREDICTABLE = "The array is larger than the size predicted when the formula was parsed (a named range as the array argument?).";

/**
 * Pure function. The plain number in a HyperFormula cell value (numbers with a date or currency format are objects),
 * or undefined when the value is not a number.
 *
 * @param {*} value
 * @returns {number | undefined}
 *
 * @example cellNumber(42) // 42
 * @example cellNumber({val: 45306, format: "yyyy-mm-dd"}) // 45306
 * @example cellNumber("42") // undefined
 */
export function cellNumber(value) {
  if (typeof value === "number") return value;
  return value instanceof Object && typeof value.val === "number" ? value.val : undefined;
}

/**
 * Pure function. The numbers in a list of cell values, skipping text, logicals and blanks (Excel's rule for ranges),
 * or the first error found.
 *
 * @param {Array<*>} cells
 * @returns {number[] | CellError}
 *
 * @example numbersIn([1, "a", true, 2.5]) // [1, 2.5]
 * @example numbersIn([1, new CellError("NA")]) // CellError NA
 */
export function numbersIn(cells) {
  const numbers = [];
  for (const cell of cells) {
    if (cell instanceof CellError) return cell;
    const n = cellNumber(cell);
    if (n !== undefined) numbers.push(n);
  }
  return numbers;
}

/**
 * Pure function. All cells of some ranges, row by row.
 *
 * @param {SimpleRangeValue[]} ranges
 * @returns {Array<*>}
 *
 * @example cellsOf([SimpleRangeValue.onlyValues([[1, 2], [3, 4]])]) // [1, 2, 3, 4]
 */
export const cellsOf = (ranges) => ranges.flatMap((range) => range.data.flat());

/**
 * Pure function. Text of a cell value the way HyperFormula's & operator writes it.
 *
 * @param {*} value
 * @returns {string}
 *
 * @example cellText(1.5) // "1.5"
 * @example cellText(true) // "TRUE"
 * @example cellText(new CellError("NA")) // "#N/A"
 */
export function cellText(value) {
  if (value instanceof CellError) return ERROR_TEXT[value.type];
  if (value === EmptyValue || value === undefined) return "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  return String(cellNumber(value) ?? value);
}

/**
 * Pure function. Arithmetic mean.
 *
 * @param {number[]} xs
 * @returns {number}
 *
 * @example mean([1, 2, 6]) // 3
 */
export const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Pure function. Sum of squared deviations from the mean.
 *
 * @param {number[]} xs
 * @returns {number}
 *
 * @example sumSquaredDeviations([1, 2, 3]) // 2
 */
export function sumSquaredDeviations(xs) {
  const m = mean(xs);
  return xs.reduce((s, x) => s + (x - m) ** 2, 0);
}

/**
 * Pure function. Sample excess kurtosis (Excel's KURT), or null when it is undefined (fewer than 4 values or no spread).
 *
 * @param {number[]} xs
 * @returns {number | null}
 *
 * @example kurtosis([3, 4, 5, 2, 3, 4, 5, 6, 4, 7]) // -0.1517996372...
 * @example kurtosis([1, 2, 3]) // null
 */
export function kurtosis(xs) {
  const n = xs.length;
  const s = Math.sqrt(sumSquaredDeviations(xs) / (n - 1));
  if (n < 4 || s === 0) return null;
  const m = mean(xs);
  const fourth = xs.reduce((acc, x) => acc + ((x - m) / s) ** 4, 0);
  return (n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3)) * fourth - (3 * (n - 1) ** 2) / ((n - 2) * (n - 3));
}

/**
 * Pure function. Mean after dropping a fraction of the values, half from each end, rounded down to an even count.
 *
 * @param {number[]} xs
 * @param {number} fraction - Share of values to drop, 0 <= fraction < 1
 * @returns {number}
 *
 * @example trimMean([4, 5, 6, 7, 2, 3, 4, 5, 1, 2, 3], 0.2) // 3.7777777777777777
 */
export function trimMean(xs, fraction) {
  const k = Math.floor((xs.length * fraction) / 2);
  return mean([...xs].sort((a, b) => a - b).slice(k, xs.length - k));
}

/**
 * Pure function. The most frequent values (only those that occur more than once), in order of first appearance.
 *
 * @param {number[]} xs
 * @returns {number[]}
 *
 * @example modes([5.6, 4, 4, 3, 2, 4]) // [4]
 * @example modes([1, 2, 3, 4, 3, 2, 1, 2, 3]) // [2, 3]
 * @example modes([1, 2, 3]) // []
 */
export function modes(xs) {
  const counts = new Map();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  const top = Math.max(0, ...counts.values());
  return top < 2 ? [] : [...counts].filter(([, c]) => c === top).map(([x]) => x);
}

/**
 * Pure function. Rank of x in xs (1 = largest when descending), or null when x is not in xs.
 * With average=true, tied values share the mean of their ranks (RANK.AVG), else the best rank (RANK.EQ).
 *
 * @param {number} x
 * @param {number[]} xs
 * @param {boolean} ascending
 * @param {boolean} average
 * @returns {number | null}
 *
 * @example rankOf(3.5, [7, 3.5, 3.5, 1, 2], false, false) // 2
 * @example rankOf(3.5, [7, 3.5, 3.5, 1, 2], false, true) // 2.5
 * @example rankOf(7, [7, 3.5, 3.5, 1, 2], true, false) // 5
 */
export function rankOf(x, xs, ascending, average) {
  const ties = xs.filter((v) => v === x).length;
  if (ties === 0) return null;
  const before = xs.filter((v) => (ascending ? v < x : v > x)).length;
  return before + 1 + (average ? (ties - 1) / 2 : 0);
}

/**
 * Pure function. Truncate (not round) a number to some decimal digits, ignoring binary noise beyond 15 digits.
 *
 * @param {number} x
 * @param {number} digits
 * @returns {number}
 *
 * @example truncateDigits(0.58333, 3) // 0.583
 * @example truncateDigits(0.29, 2) // 0.29
 */
export function truncateDigits(x, digits) {
  const scale = 10 ** digits;
  return Math.trunc(Number((x * scale).toPrecision(SIGNIFICANT_DIGITS))) / scale;
}

/**
 * Pure function. Percent rank of x within xs, interpolating between neighbours, truncated to `digits` decimals,
 * or null when x is outside the data. Inclusive: rank / (n - 1); exclusive: (rank + 1) / (n + 1).
 *
 * @param {number[]} xs
 * @param {number} x
 * @param {number} digits
 * @param {boolean} exclusive
 * @returns {number | null}
 *
 * @example percentRank([13, 12, 11, 8, 4, 3, 2, 1, 1, 1], 5, 3, false) // 0.583
 * @example percentRank([1, 2, 3, 6, 6, 6, 7, 8, 9], 5.43, 3, true) // 0.381
 */
export function percentRank(xs, x, digits, exclusive) {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0 || x < s[0] || x > s[n - 1]) return null;
  const scale = (position) => (exclusive ? (position + 1) / (n + 1) : n === 1 ? 1 : position / (n - 1));
  const at = s.indexOf(x);
  if (at >= 0) return truncateDigits(scale(at), digits);
  const i = s.findLastIndex((v) => v < x);
  return truncateDigits(scale(i + (x - s[i]) / (s[i + 1] - s[i])), digits);
}

/**
 * Pure function. The (x, y) pairs where both cells are numbers, or an error: #N/A when the lists differ in length,
 * or the first error cell.
 *
 * @param {Array<*>} xCells
 * @param {Array<*>} yCells
 * @returns {{xs: number[], ys: number[]} | CellError}
 *
 * @example numberPairs([1, 2, "a"], [10, 20, 30]) // {xs: [1, 2], ys: [10, 20]}
 */
export function numberPairs(xCells, yCells) {
  if (xCells.length !== yCells.length) return new CellError(ErrorType.NA, "The two ranges must have the same number of cells.");
  const xs = [];
  const ys = [];
  for (let i = 0; i < xCells.length; i++) {
    if (xCells[i] instanceof CellError) return xCells[i];
    if (yCells[i] instanceof CellError) return yCells[i];
    const [x, y] = [cellNumber(xCells[i]), cellNumber(yCells[i])];
    if (x !== undefined && y !== undefined) xs.push(x), ys.push(y);
  }
  return {xs, ys};
}

/**
 * Pure function. Least-squares line y = slope * x + intercept, or null when all x are equal.
 *
 * @param {number[]} xs
 * @param {number[]} ys
 * @returns {{slope: number, intercept: number} | null}
 *
 * @example linearFit([20, 28, 31, 38, 40], [6, 7, 9, 15, 21]) // {slope: 0.6812..., intercept: -9.8298...}
 */
export function linearFit(xs, ys) {
  const [mx, my] = [mean(xs), mean(ys)];
  const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (sxx === 0 || xs.length === 0) return null;
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / sxx;
  return {slope, intercept: my - slope * mx};
}

/**
 * Pure function. Inverse of a square matrix by Gauss-Jordan elimination, or null when it is singular.
 *
 * @param {number[][]} m
 * @returns {number[][] | null}
 *
 * @example invertMatrix([[4, -1], [2, 0]]) // [[0, 0.5], [-1, 2]]
 * @example invertMatrix([[1, 2], [2, 4]]) // null
 */
export function invertMatrix(m) {
  const n = m.length;
  const a = m.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (a[p][c] === 0) return null;
    [a[c], a[p]] = [a[p], a[c]];
    const pivot = a[c][c];
    a[c] = a[c].map((v) => v / pivot);
    for (let r = 0; r < n; r++) {
      const f = a[r][c];
      if (r !== c && f !== 0) a[r] = a[r].map((v, j) => v - f * a[c][j]);
    }
  }
  return a.map((row) => row.slice(n));
}

/**
 * Pure function. Determinant of a square matrix by Gaussian elimination with partial pivoting.
 *
 * @param {number[][]} m
 * @returns {number}
 *
 * @example determinant([[1, 3, 8, 5], [1, 3, 6, 1], [1, 1, 1, 0], [7, 3, 10, 2]]) // 88 (to rounding)
 */
export function determinant(m) {
  const a = m.map((row) => [...row]);
  let det = 1;
  for (let c = 0; c < a.length; c++) {
    let p = c;
    for (let r = c + 1; r < a.length; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (a[p][c] === 0) return 0;
    if (p !== c) [a[c], a[p]] = [a[p], a[c]], det = -det;
    det *= a[c][c];
    for (let r = c + 1; r < a.length; r++) {
      const f = a[r][c] / a[c][c];
      a[r] = a[r].map((v, j) => v - f * a[c][j]);
    }
  }
  return det;
}

/**
 * Pure function. Multiple linear regression y = m_1 x_1 + ... + m_k x_k + b by least squares, with Excel's LINEST
 * statistics, or null when the x columns are collinear. b is fixed at 0 when withConst is false.
 *
 * @param {number[][]} xCols - k columns, each with n values
 * @param {number[]} ys - n values
 * @param {boolean} withConst
 * @returns {{m: number[], b: number, seM: number[], seB: number, r2: number, sey: number, F: number, df: number, ssreg: number, ssresid: number} | null}
 *
 * @example leastSquares([[0, 4, 2, 3]], [1, 9, 5, 7], true) // {m: [2], b: 1, ..., r2: 1, ...}
 */
export function leastSquares(xCols, ys, withConst) {
  const rows = ys.map((_, i) => [...xCols.map((col) => col[i]), ...(withConst ? [1] : [])]);
  const p = rows[0].length;
  const inv = invertMatrix(Array.from({length: p}, (_, a) => Array.from({length: p}, (_, b) => rows.reduce((s, r) => s + r[a] * r[b], 0))));
  if (inv === null) return null;
  const xty = Array.from({length: p}, (_, a) => rows.reduce((s, r, i) => s + r[a] * ys[i], 0));
  const beta = inv.map((row) => row.reduce((s, v, j) => s + v * xty[j], 0));
  const ssresid = rows.reduce((s, r, i) => s + (ys[i] - r.reduce((t, v, j) => t + v * beta[j], 0)) ** 2, 0);
  const sstot = withConst ? sumSquaredDeviations(ys) : ys.reduce((s, y) => s + y * y, 0);
  const df = ys.length - p;
  const variance = ssresid / df;
  const se = inv.map((row, j) => Math.sqrt(row[j] * variance));
  const k = xCols.length;
  return {m: beta.slice(0, k), b: withConst ? beta[k] : 0, seM: se.slice(0, k), seB: withConst ? se[k] : NaN,
    r2: (sstot - ssresid) / sstot, sey: Math.sqrt(variance), F: (sstot - ssresid) / k / variance, df, ssreg: sstot - ssresid, ssresid};
}

/**
 * Pure function. Number of ordered arrangements of k items from n (n! / (n - k)!), or null when not 0 <= k <= n.
 *
 * @param {number} n
 * @param {number} k
 * @returns {number | null}
 *
 * @example permutations(100, 3) // 970200
 * @example permutations(3, 4) // null
 */
export function permutations(n, k) {
  [n, k] = [Math.trunc(n), Math.trunc(k)];
  if (n < 0 || k < 0 || k > n) return null;
  let result = 1;
  for (let i = n - k + 1; i <= n; i++) result *= i;
  return result;
}

/**
 * Pure function. Probability that a binomial(n, p) count lies in [lo, hi].
 *
 * @param {number} n - Trials
 * @param {number} p - Success probability
 * @param {number} lo
 * @param {number} hi
 * @returns {number}
 *
 * @example binomialRangeProbability(60, 0.75, 45, 50) // 0.5236...
 */
export function binomialRangeProbability(n, p, lo, hi) {
  const logPart = (count, prob) => (count === 0 ? 0 : count * Math.log(prob));
  let total = 0;
  for (let k = lo; k <= hi; k++) {
    let logChoose = 0;
    for (let i = 1; i <= k; i++) logChoose += Math.log((n - k + i) / i);
    total += Math.exp(logChoose + logPart(k, p) + logPart(n - k, 1 - p));
  }
  return total;
}

/**
 * Pure function. Order of two cell values of the same kind (-1, 0, 1), or null when their kinds differ or they are
 * errors or blanks. Text compares without case, like Excel's lookups.
 *
 * @param {*} a
 * @param {*} b
 * @returns {number | null}
 *
 * @example compareSameKind(2, 10) // -1
 * @example compareSameKind("Apple", "apple") // 0
 * @example compareSameKind(1, "1") // null
 */
export function compareSameKind(a, b) {
  const kind = cellKind(a);
  if (kind !== cellKind(b) || kind === "error" || kind === "empty") return null;
  const [x, y] = kind === "number" ? [cellNumber(a), cellNumber(b)] : kind === "text" ? [a.toLowerCase(), b.toLowerCase()] : [a, b];
  return x < y ? -1 : x > y ? 1 : 0;
}

/**
 * Pure function. Kind of a cell value: "number", "text", "logical", "error" or "empty".
 *
 * @param {*} value
 * @returns {string}
 *
 * @example cellKind(3) // "number"
 * @example cellKind(EmptyValue) // "empty"
 */
export function cellKind(value) {
  if (cellNumber(value) !== undefined) return "number";
  if (typeof value === "string") return "text";
  if (typeof value === "boolean") return "logical";
  return value instanceof CellError ? "error" : "empty";
}

const SORT_KIND_ORDER = {number: 0, text: 1, logical: 2, error: 3, empty: 4};  // Excel's sort order of value kinds

/**
 * Pure function. Excel's sort comparison: numbers, then text, logicals, errors; blanks always last.
 *
 * @param {*} a
 * @param {*} b
 * @param {boolean} descending
 * @returns {number}
 *
 * @example sortCompare(2, "a", false) // -1
 * @example sortCompare(2, 5, true) // 1
 * @example sortCompare(EmptyValue, 5, true) // 1
 */
export function sortCompare(a, b, descending) {
  const [ka, kb] = [cellKind(a), cellKind(b)];
  if (ka === "empty" || kb === "empty") return SORT_KIND_ORDER[ka] - SORT_KIND_ORDER[kb];
  const order = ka === kb ? compareSameKind(a, b) ?? 0 : SORT_KIND_ORDER[ka] - SORT_KIND_ORDER[kb];
  return descending ? -order : order;
}

/**
 * Pure function. Regular expression for an Excel wildcard pattern (* any run, ? one character, ~ escapes), whole text,
 * case-insensitive.
 *
 * @param {string} pattern
 * @returns {RegExp}
 *
 * @example wildcardRegExp("a*c").test("ABBC") // true
 * @example wildcardRegExp("~*").test("*") // true
 */
export function wildcardRegExp(pattern) {
  const body = pattern.replace(/~([*?~])|([*?])|([.+^${}()|[\]\\])/g, (_, escaped, wild, special) =>
    escaped ? "\\" + escaped : wild ? (wild === "*" ? ".*" : ".") : "\\" + special);
  return new RegExp("^" + body + "$", "is");
}

/**
 * Pure function. 0-based position for XMATCH, or -1 when not found.
 *
 * @param {*} value
 * @param {Array<*>} cells
 * @param {number} matchMode - 0 exact, -1 exact or next smaller, 1 exact or next larger, 2 wildcard
 * @param {number} searchMode - 1 / 2 first to last, -1 / -2 last to first
 * @returns {number}
 *
 * @example xmatchIndex(25, [10, 20, 30], 1, 1) // 2
 * @example xmatchIndex("b*", ["apple", "banana"], 2, 1) // 1
 * @example xmatchIndex(5, [10, 20], 0, 1) // -1
 */
export function xmatchIndex(value, cells, matchMode, searchMode) {
  const order = cells.map((_, i) => i);
  if (searchMode < 0) order.reverse();
  if (matchMode === 2 && typeof value === "string") {
    const re = wildcardRegExp(value);
    return order.find((i) => typeof cells[i] === "string" && re.test(cells[i])) ?? -1;
  }
  let best = -1;
  for (const i of order) {
    const c = compareSameKind(cells[i], value);
    if (c === 0) return i;
    const closer = best < 0 || compareSameKind(cells[i], cells[best]) === (matchMode === -1 ? 1 : -1);
    if (c !== null && c === matchMode * -1 && matchMode !== 0 && closer) best = i;
  }
  return best;
}

/**
 * Pure function. LOOKUP's approximate match: position of the last value of the same kind that is <= value
 * (the result of Excel's binary search on sorted data, and of the LOOKUP(2, 1/(test), result) idiom), or -1.
 *
 * @param {*} value
 * @param {Array<*>} cells
 * @returns {number}
 *
 * @example lookupIndex(4.5, [1, 2, 3, 4, 5]) // 3
 * @example lookupIndex(2, [1, new CellError("DIV_BY_ZERO"), 1]) // 2
 * @example lookupIndex(0, [1, 2]) // -1
 */
export function lookupIndex(value, cells) {
  return cells.findLastIndex((cell) => (compareSameKind(cell, value) ?? 1) <= 0);
}

/**
 * Pure function. The span [start, end) of the chosen delimiter occurrence for TEXTBEFORE / TEXTAFTER, or null.
 *
 * @param {string} text
 * @param {string[]} delimiters
 * @param {number} instance - nth occurrence; negative counts from the end
 * @param {boolean} ignoreCase
 * @param {boolean} matchEnd - Treat the end (or, for negative instance, the start) of the text as a delimiter
 * @returns {[number, number] | null}
 *
 * @example delimiterSpan("a-b-c", ["-"], 2, false, false) // [3, 4]
 * @example delimiterSpan("a-b-c", ["-"], -1, false, false) // [3, 4]
 * @example delimiterSpan("a-b", ["-"], 2, false, true) // [3, 3]
 */
export function delimiterSpan(text, delimiters, instance, ignoreCase, matchEnd) {
  const hay = ignoreCase ? text.toLowerCase() : text;
  const needles = ignoreCase ? delimiters.map((d) => d.toLowerCase()) : delimiters;
  const found = [];
  for (let pos = 0; pos <= hay.length;) {
    let best = null;
    for (const d of needles) {
      const at = hay.indexOf(d, pos);
      if (at >= 0 && (best === null || at < best[0] || (at === best[0] && at + d.length > best[1]))) best = [at, at + d.length];
    }
    if (best === null) break;
    found.push(best);
    pos = best[1] > best[0] ? best[1] : best[1] + 1;
  }
  if (matchEnd) instance > 0 ? found.push([text.length, text.length]) : found.unshift([0, 0]);
  return (instance > 0 ? found[instance - 1] : found[found.length + instance]) ?? null;
}

/**
 * Pure function. Parse locale-formatted number text (NUMBERVALUE), or null when it is not a number.
 * Spaces are ignored, group separators may appear only before the decimal separator, each trailing % divides by 100.
 *
 * @param {string} text
 * @param {string} decimalSeparator
 * @param {string} groupSeparator
 * @returns {number | null}
 *
 * @example parseNumberText("2.500,27", ",", ".") // 2500.27
 * @example parseNumberText("3.5%", ".", ",") // 0.035
 * @example parseNumberText("1,2.5,0", ".", ",") // null
 */
export function parseNumberText(text, decimalSeparator, groupSeparator) {
  let s = text.replace(/\s/g, "");
  if (s === "") return 0;
  const percents = s.length - s.replace(/%+$/, "").length;
  s = s.slice(0, s.length - percents);
  const [whole, fraction, extra] = s.split(decimalSeparator);
  if (extra !== undefined || (fraction ?? "").includes(groupSeparator)) return null;
  const plain = whole.split(groupSeparator).join("") + (fraction === undefined ? "" : "." + fraction);
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(plain) ? Number(plain) / 100 ** percents : null;
}

/**
 * Pure function. Format a value with an Excel number format code via SSF, or null when SSF cannot use the code.
 *
 * @param {string} code
 * @param {number | string | boolean} value
 * @returns {string | null}
 *
 * @example formatWithCode("#,##0.00", 1234.5) // "1,234.50"
 * @example formatWithCode("yyyy-mm-dd", 45306) // "2024-01-15"
 * @example formatWithCode('"abc', 5) // null
 */
export function formatWithCode(code, value) {
  try {
    return SSF.format(code, value);
  } catch (error) {
    // Expected condition: SSF throws on a malformed or unsupported format code; the caller turns null into #VALUE!.
    if (!(error instanceof Error) && error !== undefined) throw error;
    return null;
  }
}

/**
 * Pure function. Round half away from zero to some decimals (negative rounds to tens, hundreds, ...).
 *
 * @param {number} x
 * @param {number} decimals
 * @returns {number}
 *
 * @example roundHalfAway(1.005, 2) // 1.01
 * @example roundHalfAway(-1234.567, -1) // -1230
 */
export function roundHalfAway(x, decimals) {
  const scale = 10 ** decimals;
  return Math.sign(x) * Math.round(Number((Math.abs(x) * scale).toPrecision(SIGNIFICANT_DIGITS))) / scale;
}

/**
 * Pure function. Excel number format code with grouping and some decimals.
 *
 * @param {number} decimals
 * @param {boolean} grouping
 * @returns {string}
 *
 * @example numberCode(2, true) // "#,##0.00"
 * @example numberCode(0, false) // "0"
 */
export const numberCode = (decimals, grouping) => (grouping ? "#,##0" : "0") + (decimals > 0 ? "." + "0".repeat(decimals) : "");

// CONVERT units: name -> [quantity, factor to the quantity's base unit, power that a metric prefix applies with (0 = no prefix)].
// Base units: g, m, s, Pa, N, J, W, T, K, m3, m2, bit, m/s. Factors are exact definitions where one exists.
const INCH = 0.0254;
const LIGHT_YEAR = 9460730472580800;
const PICA_POINT = INCH / 72;
const UNITS = {
  g: ["mass", 1, 1], sg: ["mass", 14593.9029372064, 0], lbm: ["mass", 453.59237, 0], u: ["mass", 1.660538782e-24, 1],
  ozm: ["mass", 28.349523125, 0], grain: ["mass", 0.06479891, 0], cwt: ["mass", 45359.237, 0], shweight: ["mass", 45359.237, 0],
  uk_cwt: ["mass", 50802.34544, 0], lcwt: ["mass", 50802.34544, 0], hweight: ["mass", 50802.34544, 0], stone: ["mass", 6350.29318, 0],
  ton: ["mass", 907184.74, 0], uk_ton: ["mass", 1016046.9088, 0], LTON: ["mass", 1016046.9088, 0], brton: ["mass", 1016046.9088, 0],
  m: ["length", 1, 1], mi: ["length", 1609.344, 0], Nmi: ["length", 1852, 0], in: ["length", INCH, 0], ft: ["length", 0.3048, 0],
  yd: ["length", 0.9144, 0], ang: ["length", 1e-10, 1], ell: ["length", 1.143, 0], ly: ["length", LIGHT_YEAR, 1],
  parsec: ["length", 3.08567758128155e16, 0], pc: ["length", 3.08567758128155e16, 0], Picapt: ["length", PICA_POINT, 0],
  Pica: ["length", PICA_POINT, 0], pica: ["length", INCH / 6, 0], survey_mi: ["length", 5280 * 1200 / 3937, 0],
  yr: ["time", 31557600, 0], day: ["time", 86400, 0], d: ["time", 86400, 0], hr: ["time", 3600, 0], mn: ["time", 60, 0],
  min: ["time", 60, 0], sec: ["time", 1, 1], s: ["time", 1, 1],
  Pa: ["pressure", 1, 1], p: ["pressure", 1, 1], atm: ["pressure", 101325, 1], at: ["pressure", 101325, 1],
  mmHg: ["pressure", 133.322368421053, 1], psi: ["pressure", 6894.75729316836, 0], Torr: ["pressure", 133.322368421053, 0],
  N: ["force", 1, 1], dyn: ["force", 1e-5, 1], dy: ["force", 1e-5, 1], lbf: ["force", 4.4482216152605, 0], pond: ["force", 0.00980665, 1],
  J: ["energy", 1, 1], e: ["energy", 1e-7, 1], c: ["energy", 4.184, 1], cal: ["energy", 4.1868, 1], eV: ["energy", 1.602176487e-19, 1],
  ev: ["energy", 1.602176487e-19, 1], HPh: ["energy", 2684519.53769617, 0], hh: ["energy", 2684519.53769617, 0],
  Wh: ["energy", 3600, 1], wh: ["energy", 3600, 1], flb: ["energy", 1.3558179483314, 0], BTU: ["energy", 1055.05585262, 0],
  btu: ["energy", 1055.05585262, 0],
  HP: ["power", 745.69987158227, 0], h: ["power", 745.69987158227, 0], PS: ["power", 735.49875, 0], W: ["power", 1, 1], w: ["power", 1, 1],
  T: ["magnetism", 1, 1], ga: ["magnetism", 1e-4, 1],
  K: ["temperature", 1, 1], kel: ["temperature", 1, 1], C: ["temperature", 1, 0], cel: ["temperature", 1, 0],
  F: ["temperature", 1, 0], fah: ["temperature", 1, 0], Rank: ["temperature", 1, 0], Reau: ["temperature", 1, 0],
  tsp: ["volume", 4.92892159375e-6, 0], tspm: ["volume", 5e-6, 0], tbs: ["volume", 1.478676478125e-5, 0], oz: ["volume", 2.95735295625e-5, 0],
  cup: ["volume", 2.365882365e-4, 0], pt: ["volume", 4.73176473e-4, 0], us_pt: ["volume", 4.73176473e-4, 0], uk_pt: ["volume", 5.6826125e-4, 0],
  qt: ["volume", 9.46352946e-4, 0], uk_qt: ["volume", 1.1365225e-3, 0], gal: ["volume", 3.785411784e-3, 0], uk_gal: ["volume", 4.54609e-3, 0],
  l: ["volume", 1e-3, 1], L: ["volume", 1e-3, 1], lt: ["volume", 1e-3, 1], ang3: ["volume", 1e-30, 3], barrel: ["volume", 0.158987294928, 0],
  bushel: ["volume", 0.03523907016688, 0], ft3: ["volume", 0.028316846592, 0], in3: ["volume", INCH ** 3, 0], ly3: ["volume", LIGHT_YEAR ** 3, 3],
  m3: ["volume", 1, 3], mi3: ["volume", 1609.344 ** 3, 0], yd3: ["volume", 0.9144 ** 3, 0], Nmi3: ["volume", 1852 ** 3, 0],
  Pica3: ["volume", PICA_POINT ** 3, 0], Picapt3: ["volume", PICA_POINT ** 3, 0], GRT: ["volume", 2.8316846592, 0],
  regton: ["volume", 2.8316846592, 0], MTON: ["volume", 1.13267386368, 0],
  uk_acre: ["area", 4046.8564224, 0], us_acre: ["area", 4046.87260987425, 0], ang2: ["area", 1e-20, 2], ar: ["area", 100, 1],
  ft2: ["area", 0.09290304, 0], ha: ["area", 10000, 0], in2: ["area", INCH ** 2, 0], ly2: ["area", LIGHT_YEAR ** 2, 2], m2: ["area", 1, 2],
  Morgen: ["area", 2500, 0], mi2: ["area", 1609.344 ** 2, 0], Nmi2: ["area", 1852 ** 2, 0], Pica2: ["area", PICA_POINT ** 2, 0],
  Picapt2: ["area", PICA_POINT ** 2, 0], yd2: ["area", 0.9144 ** 2, 0],
  bit: ["information", 1, 1], byte: ["information", 8, 1],
  admkn: ["speed", 1853.184 / 3600, 0], kn: ["speed", 1852 / 3600, 0], "m/h": ["speed", 1 / 3600, 1], "m/hr": ["speed", 1 / 3600, 1],
  "m/s": ["speed", 1, 1], "m/sec": ["speed", 1, 1], mph: ["speed", 1609.344 / 3600, 0],
};
const METRIC_PREFIXES = {Y: 1e24, Z: 1e21, E: 1e18, P: 1e15, T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, da: 1e1, e: 1e1,
  d: 1e-1, c: 1e-2, m: 1e-3, u: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15, a: 1e-18, z: 1e-21, y: 1e-24};
const BINARY_PREFIXES = {ki: 2 ** 10, Mi: 2 ** 20, Gi: 2 ** 30, Ti: 2 ** 40, Pi: 2 ** 50, Ei: 2 ** 60, Zi: 2 ** 70, Yi: 2 ** 80};  // bit and byte only
// Temperature to and from kelvin, as [scale, offset]: kelvin = (x + offset) * scale.
const TEMPERATURE = {K: [1, 0], kel: [1, 0], C: [1, 273.15], cel: [1, 273.15], F: [5 / 9, 459.67], fah: [5 / 9, 459.67],
  Rank: [5 / 9, 0], Reau: [1.25, 218.52]};

/**
 * Pure function. A CONVERT unit name resolved to [quantity, factor to base, temperature unit or null], or null.
 *
 * @param {string} name
 * @returns {[string, number, string | null] | null}
 *
 * @example resolveUnit("km") // ["length", 1000, null]
 * @example resolveUnit("kibyte") // ["information", 8192, null]
 * @example resolveUnit("C") // ["temperature", 1, "C"]
 */
export function resolveUnit(name) {
  if (Object.hasOwn(UNITS, name)) return [UNITS[name][0], UNITS[name][1], UNITS[name][0] === "temperature" ? name : null];
  for (const [prefixes, binary] of [[BINARY_PREFIXES, true], [METRIC_PREFIXES, false]]) {
    for (const [prefix, scale] of Object.entries(prefixes)) {
      const base = name.slice(prefix.length);
      if (!name.startsWith(prefix) || !Object.hasOwn(UNITS, base)) continue;
      const [quantity, factor, power] = UNITS[base];
      if (power > 0 && (!binary || quantity === "information")) return [quantity, factor * scale ** power, quantity === "temperature" ? base : null];
    }
  }
  return null;
}

/**
 * Pure function. Convert a measurement between units of the same quantity (CONVERT), or null when not possible.
 *
 * @param {number} x
 * @param {string} from
 * @param {string} to
 * @returns {number | null}
 *
 * @example convertUnits(68, "F", "C") // 20
 * @example convertUnits(1, "lbm", "kg") // 0.45359237
 * @example convertUnits(2.5, "ft", "sec") // null
 */
export function convertUnits(x, from, to) {
  const [a, b] = [resolveUnit(from), resolveUnit(to)];
  if (a === null || b === null || a[0] !== b[0]) return null;
  if (a[0] !== "temperature") return (x * a[1]) / b[1];
  const [[scaleA, offsetA], [scaleB, offsetB]] = [TEMPERATURE[a[2]], TEMPERATURE[b[2]]];
  return ((x * a[1] + offsetA) * scaleA) / scaleB / b[1] - offsetB / b[1];
}

/**
 * Pure function. Declining-balance depreciation of one period (Excel's DDB rule, as VDB uses it).
 *
 * @param {number} cost
 * @param {number} salvage
 * @param {number} life
 * @param {number} period - 1-based
 * @param {number} factor
 * @returns {number}
 *
 * @example decliningBalance(2400, 300, 10, 1, 2) // 480
 */
export function decliningBalance(cost, salvage, life, period, factor) {
  const rate = Math.min(factor / life, 1);
  const before = rate === 1 ? (period === 1 ? cost : 0) : cost * (1 - rate) ** (period - 1);
  const after = cost * (1 - rate) ** period;
  return Math.max(after < salvage ? before - salvage : before - after, 0);
}

/**
 * Pure function. Depreciation over the first `periods` periods, switching to straight-line when that is larger
 * (the inner loop of Excel's VDB).
 *
 * @param {number} cost
 * @param {number} salvage
 * @param {number} life
 * @param {number} remainingLife
 * @param {number} periods - May be fractional
 * @param {number} factor
 * @returns {number}
 *
 * @example switchingDepreciation(2400, 300, 10, 10, 1, 2) // 480
 */
export function switchingDepreciation(cost, salvage, life, remainingLife, periods, factor) {
  const end = Math.ceil(periods);
  let [total, left, straight, switched] = [0, cost - salvage, 0, false];
  for (let i = 1; i <= end; i++) {
    let term;
    if (switched) term = straight;
    else {
      const ddb = decliningBalance(cost, salvage, life, i, factor);
      straight = left / (remainingLife - (i - 1));
      switched = straight > ddb;
      term = switched ? straight : ddb;
      if (!switched) left -= ddb;
    }
    total += i === end ? term * (periods + 1 - end) : term;
  }
  return total;
}

/**
 * Pure function. Excel's VDB: depreciation between two (possibly fractional) periods.
 *
 * @param {number} cost
 * @param {number} salvage
 * @param {number} life
 * @param {number} start
 * @param {number} end
 * @param {number} factor
 * @param {boolean} noSwitch - Never switch to straight-line
 * @returns {number}
 *
 * @example variableDecliningBalance(2400, 300, 120, 6, 18, 2, false) // 396.306...
 */
export function variableDecliningBalance(cost, salvage, life, start, end, factor, noSwitch) {
  const [startInt, endInt] = [Math.floor(start), Math.ceil(end)];
  if (noSwitch) {
    let total = 0;
    for (let i = startInt + 1; i <= endInt; i++) {
      const ddb = decliningBalance(cost, salvage, life, i, factor);
      total += ddb * (i === startInt + 1 ? Math.min(end, startInt + 1) - start : i === endInt ? end + 1 - endInt : 1);
    }
    return total;
  }
  const partial = (from) => {
    const value = cost - switchingDepreciation(cost, salvage, life, life, from, factor);
    return switchingDepreciation(value, salvage, life, life - from, 1, factor);
  };
  const cut = (start > startInt ? (start - startInt) * partial(startInt) : 0) + (end < endInt ? (endInt - end) * partial(endInt - 1) : 0);
  const costLeft = cost - switchingDepreciation(cost, salvage, life, life, startInt, factor);
  return switchingDepreciation(costLeft, salvage, life, life - startInt, endInt - startInt, factor) - cut;
}

/**
 * Pure function. AGGREGATE's statistic number `fn` (1-19) over numbers; `k` is the second argument of 14-19.
 * Returns a number, or an ErrorType name when the statistic is undefined for the data.
 *
 * @param {number} fn
 * @param {number[]} xs
 * @param {number} k
 * @returns {number | string}
 *
 * @example aggregateStatistic(14, [3, 9, 4], 1) // 9
 * @example aggregateStatistic(1, [], 0) // "DIV_BY_ZERO"
 */
export function aggregateStatistic(fn, xs, k) {
  const n = xs.length;
  const s = [...xs].sort((a, b) => a - b);
  const percentile = (q, exclusive) => {
    const rank = exclusive ? q * (n + 1) - 1 : q * (n - 1);
    if (n === 0 || rank < 0 || rank > n - 1 || q < 0 || q > 1) return "NUM";
    const lo = Math.floor(rank);
    return lo === n - 1 ? s[lo] : s[lo] + (rank - lo) * (s[lo + 1] - s[lo]);
  };
  const needs = (min, value) => (n < min ? "DIV_BY_ZERO" : value());
  switch (fn) {
    case 1: return needs(1, () => mean(xs));
    case 2: case 3: return n;
    case 4: return n ? s[n - 1] : 0;
    case 5: return n ? s[0] : 0;
    case 6: return xs.reduce((a, b) => a * b, n ? 1 : 0);
    case 7: return needs(2, () => Math.sqrt(sumSquaredDeviations(xs) / (n - 1)));
    case 8: return needs(1, () => Math.sqrt(sumSquaredDeviations(xs) / n));
    case 9: return xs.reduce((a, b) => a + b, 0);
    case 10: return needs(2, () => sumSquaredDeviations(xs) / (n - 1));
    case 11: return needs(1, () => sumSquaredDeviations(xs) / n);
    case 12: return n ? percentile(0.5, false) : "NUM";
    case 13: return modes(xs)[0] ?? "NA";
    case 14: return k >= 1 && k <= n ? s[n - Math.ceil(k)] : "NUM";
    case 15: return k >= 1 && k <= n ? s[Math.ceil(k) - 1] : "NUM";
    case 16: return percentile(k, false);
    case 17: return Number.isInteger(Math.trunc(k)) && k >= 0 && k <= 4 ? percentile(Math.trunc(k) / 4, false) : "NUM";
    case 18: return percentile(k, true);
    case 19: return Math.trunc(k) >= 1 && Math.trunc(k) <= 3 ? percentile(Math.trunc(k) / 4, true) : "NUM";
    default: return "VALUE";
  }
}

/**
 * Pure function. A matrix of numbers from range data, or null when a cell is not a number.
 *
 * @param {Array<Array<*>>} data
 * @returns {number[][] | null}
 *
 * @example numberMatrix([[1, 2], [3, 4]]) // [[1, 2], [3, 4]]
 * @example numberMatrix([[1, "a"]]) // null
 */
export function numberMatrix(data) {
  const m = data.map((row) => row.map(cellNumber));
  return m.flat().includes(undefined) ? null : m;
}

/**
 * Pure function. Regression inputs from LINEST-style arguments: the y values, the x variables (one array per variable)
 * and whether observations run down a column. Known x defaults to 1..n.
 *
 * @param {SimpleRangeValue} known_y
 * @param {SimpleRangeValue | undefined} known_x
 * @returns {{ys: number[], xCols: number[][], byColumn: boolean} | CellError}
 *
 * @example regressionInputs(SimpleRangeValue.onlyValues([[1], [9], [5]]), undefined) // {ys: [1, 9, 5], xCols: [[1, 2, 3]], byColumn: true}
 */
export function regressionInputs(known_y, known_x) {
  const ys = numberMatrix(known_y.data)?.flat();
  if (!ys) return new CellError(ErrorType.VALUE, "known_y's must all be numbers.");
  const byColumn = known_y.width() === 1;
  if (known_x === undefined) return {ys, xCols: [ys.map((_, i) => i + 1)], byColumn};
  const xs = numberMatrix(known_x.data);
  if (!xs) return new CellError(ErrorType.VALUE, "known_x's must all be numbers.");
  if (known_x.width() === known_y.width() && known_x.height() === known_y.height()) return {ys, xCols: [xs.flat()], byColumn};
  const variables = byColumn ? transpose(xs) : xs;
  if (variables.some((v) => v.length !== ys.length)) return new CellError(ErrorType.REF, "known_x's do not match the size of known_y's.");
  return {ys, xCols: variables, byColumn};
}

/**
 * Pure function. Transpose a 2-D array.
 *
 * @param {Array<Array<*>>} rows
 * @returns {Array<Array<*>>}
 *
 * @example transpose([[1, 2, 3], [4, 5, 6]]) // [[1, 4], [2, 5], [3, 6]]
 */
export const transpose = (rows) => (rows.length ? rows[0].map((_, c) => rows.map((row) => row[c])) : []);

/**
 * Pure function. A single-row or single-column range as a flat list, or null when it is 2-D.
 *
 * @param {SimpleRangeValue} range
 * @returns {Array<*> | null}
 *
 * @example vectorOf(SimpleRangeValue.onlyValues([[1], [2]])) // [1, 2]
 */
export const vectorOf = (range) => (range.width() === 1 || range.height() === 1 ? range.data.flat() : null);

/**
 * Pure function. Wrap a flat list into rows of `width`, padding the last row.
 *
 * @param {Array<*>} items
 * @param {number} width
 * @param {*} pad
 * @returns {Array<Array<*>>}
 *
 * @example wrapRows([1, 2, 3, 4, 5], 2, 0) // [[1, 2], [3, 4], [5, 0]]
 */
export function wrapRows(items, width, pad) {
  const rows = [];
  for (let i = 0; i < items.length; i += width) rows.push(Array.from({length: width}, (_, j) => (i + j < items.length ? items[i + j] : pad)));
  return rows;
}

/**
 * Pure function. 0-based indexes picked by 1-based (negative = from the end) positions, or null when one is out of range.
 *
 * @param {number[]} positions
 * @param {number} count
 * @returns {number[] | null}
 *
 * @example pickIndexes([1, -1], 4) // [0, 3]
 * @example pickIndexes([5], 4) // null
 */
export function pickIndexes(positions, count) {
  const indexes = positions.map((p) => (p > 0 ? p - 1 : count + p));
  return indexes.every((i, j) => positions[j] !== 0 && i >= 0 && i < count) ? indexes : null;
}

/**
 * Pure function. The rows (or columns) kept by TAKE (keep > 0 from the start, < 0 from the end) as [from, to).
 *
 * @param {number} count
 * @param {number} keep
 * @returns {[number, number]}
 *
 * @example takeSpan(5, 2) // [0, 2]
 * @example takeSpan(5, -2) // [3, 5]
 */
export const takeSpan = (count, keep) => (keep >= 0 ? [0, Math.min(keep, count)] : [Math.max(count + keep, 0), count]);

/**
 * Pure function. The rows (or columns) kept by DROP (drop > 0 from the start, < 0 from the end) as [from, to).
 *
 * @param {number} count
 * @param {number} drop
 * @returns {[number, number]}
 *
 * @example dropSpan(5, 2) // [2, 5]
 * @example dropSpan(5, -2) // [0, 3]
 */
export const dropSpan = (count, drop) => (drop >= 0 ? [Math.min(drop, count), count] : [0, Math.max(count + drop, 0)]);

/**
 * Pure function. Compile a regular expression for the REGEX functions, or null when the pattern is invalid.
 *
 * @param {string} pattern
 * @param {number} caseInsensitive - 1 ignores case
 * @param {boolean} global
 * @returns {RegExp | null}
 *
 * @example compileRegex("[0-9]+", 0, false).exec("ab12")[0] // "12"
 * @example compileRegex("(", 0, false) // null
 */
export function compileRegex(pattern, caseInsensitive, global) {
  try {
    return new RegExp(pattern, (caseInsensitive ? "i" : "") + (global ? "g" : "") + "u");
  } catch (error) {
    // Expected condition: an invalid pattern throws SyntaxError; the caller turns null into #VALUE!.
    if (!(error instanceof SyntaxError)) throw error;
    return null;
  }
}

/**
 * Pure function. REGEXREPLACE: replace every match (occurrence 0) or only the nth (negative = from the end).
 *
 * @param {string} text
 * @param {RegExp} globalRegex - Has the g flag
 * @param {string} replacement - May use $1, $&, ...
 * @param {number} occurrence
 * @returns {string}
 *
 * @example regexReplace("a1b22c333", /[0-9]+/gu, "#", 0) // "a#b#c#"
 * @example regexReplace("a1b22c333", /[0-9]+/gu, "#", -1) // "a1b22c#"
 */
export function regexReplace(text, globalRegex, replacement, occurrence) {
  if (occurrence === 0) return text.replace(globalRegex, replacement);
  const matches = [...text.matchAll(globalRegex)];
  const m = matches[occurrence > 0 ? occurrence - 1 : matches.length + occurrence];
  if (!m) return text;
  const single = new RegExp(globalRegex.source, globalRegex.flags.replace("g", "") + "y");
  single.lastIndex = m.index;
  return text.slice(0, m.index) + text.slice(m.index).replace(single, replacement);
}

/**
 * Pure function. A literal number, logical or text in a formula AST (looking through signs and parentheses),
 * or undefined when the node is computed.
 *
 * @param {object | undefined} node
 * @returns {number | boolean | string | undefined}
 *
 * @example literalOf({type: "NUMBER", value: 3}) // 3
 * @example literalOf({type: "MINUS_UNARY_OP", value: {type: "NUMBER", value: 2}}) // -2
 * @example literalOf({type: "CELL_REFERENCE"}) // undefined
 */
export function literalOf(node) {
  if (node === undefined) return undefined;
  if (node.type === AST.NUMBER || node.type === AST.STRING) return node.value;
  if (node.type === AST.PARENS) return literalOf(node.expression);
  if (node.type === AST.PLUS || node.type === AST.MINUS) {
    const inner = literalOf(node.value);
    return typeof inner === "number" ? (node.type === AST.MINUS ? -inner : inner) : undefined;
  }
  if (node.type === AST.CALL && node.args.length === 0 && ["TRUE", "FALSE"].includes(node.procedureName)) return node.procedureName === "TRUE";
  return undefined;
}

/**
 * Pure function. Whether an optional argument is left out (missing or written as an empty argument).
 *
 * @param {object | undefined} node
 * @returns {boolean}
 *
 * @example isOmitted(undefined) // true
 * @example isOmitted({type: "EMPTY"}) // true
 */
export const isOmitted = (node) => node === undefined || node.type === AST.EMPTY;

/**
 * Pure function. Replace LET names in a formula AST by their bound ASTs. A nested LET that rebinds a name hides it
 * from that point on.
 *
 * @param {object} node
 * @param {Map<string, object>} bindings - Upper-case name -> AST
 * @returns {object}
 *
 * @example substituteNames({type: "NAMED_EXPRESSION", expressionName: "x"}, new Map([["X", {type: "NUMBER", value: 1}]])) // {type: "NUMBER", value: 1}
 */
export function substituteNames(node, bindings) {
  if (node === null || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map((child) => substituteNames(child, bindings));
  if (node.type === AST.NAME) return bindings.get(node.expressionName.toUpperCase()) ?? node;
  if (node.type === AST.CALL && node.procedureName === "LET") {
    const scope = new Map(bindings);
    const args = node.args.map((arg, i) => {
      const isName = i % 2 === 0 && i < node.args.length - 1;
      if (isName) return arg;
      const replaced = substituteNames(arg, scope);
      if (i % 2 === 1 && node.args[i - 1].type === AST.NAME) scope.delete(node.args[i - 1].expressionName.toUpperCase());
      return replaced;
    });
    return {...node, args};
  }
  const copy = {...node};
  for (const key of ["args", "left", "right", "value", "expression"]) if (typeof copy[key] === "object") copy[key] = substituteNames(copy[key], bindings);
  return copy;
}

/**
 * Pure function. A function-call AST node with literal number arguments.
 *
 * @param {string} name
 * @param {number[]} numbers
 * @returns {object}
 *
 * @example callNode("ERF", [1]) // {type: "FUNCTION_CALL", procedureName: "ERF", args: [{type: "NUMBER", value: 1}]}
 */
export const callNode = (name, numbers) => ({type: AST.CALL, procedureName: name, args: numbers.map((value) => ({type: AST.NUMBER, value}))});

/**
 * Pure function. An AST node that evaluates to a scalar value, or undefined for ranges.
 *
 * @param {*} value
 * @returns {object | undefined}
 *
 * @example literalNode(3) // {type: "NUMBER", value: 3}
 * @example literalNode(true) // {type: "FUNCTION_CALL", procedureName: "TRUE", args: []}
 */
export function literalNode(value) {
  if (value instanceof CellError) return {type: AST.ERROR, error: value};
  if (typeof value === "boolean") return {type: AST.CALL, procedureName: value ? "TRUE" : "FALSE", args: []};
  if (typeof value === "string" || typeof value === "number") return {type: value === "" || typeof value === "string" ? AST.STRING : AST.NUMBER, value};
  return undefined;
}

const fail = (type, message) => new CellError(type, message);
const asCell = (x) => (Number.isFinite(x) ? x : fail(ErrorType.NUM, "The statistic is undefined for this data."));
const rangeOf = (rows) => SimpleRangeValue.onlyValues(rows);
const NA_CELL = () => fail(ErrorType.NA, "No value.");

// Argument metadata shorthands. opt(): empty argument counts as 0 / FALSE / "" (Excel's classic rule);
// omit(): empty argument counts as left out (Excel's rule for its dynamic-array functions).
const NUM = {argumentType: Arg.NUMBER};
const INT = {argumentType: Arg.INTEGER};
const STR = {argumentType: Arg.STRING};
const BOOL = {argumentType: Arg.BOOLEAN};
const RANGE = {argumentType: Arg.RANGE};
const SCALAR = {argumentType: Arg.SCALAR};
const NOERROR = {argumentType: Arg.NOERROR};
const ANY = {argumentType: Arg.ANY};
const opt = (base, defaultValue) => ({...base, defaultValue});
const omit = (base, defaultValue) => ({...base, defaultValue, emptyAsDefault: true});
const maybe = (base) => ({...base, optionalArg: true});
const BASIS = {argumentType: Arg.INTEGER, defaultValue: 0, minValue: 0, maxValue: 4};  // day-count bases 0-4 exist in Excel

/**
 * Near-pure function (builds HyperFormula state objects). Array sizes of a call's arguments, evaluated in array mode.
 *
 * @param {FunctionPlugin} plugin
 * @param {object} ast
 * @param {object} state
 * @returns {ArraySize[]}
 *
 * @example argSizes(plugin, ast_of("=TAKE(A1:B4, 2)"), state) // [ArraySize(2, 4), ArraySize(1, 1)]
 */
function argSizes(plugin, ast, state) {
  const arrayState = new state.constructor(state.formulaAddress, true);
  return ast.args.map((arg) => (isOmitted(arg) ? undefined : plugin.arraySizeForAst(arg, arrayState)));
}

/**
 * Pure function. Year fraction between two dates via the engine's own YEARFRAC, so day-count bases match it.
 *
 * @param {FunctionPlugin} plugin
 * @param {object} state
 * @param {number} start
 * @param {number} end
 * @param {number} basis
 * @returns {number | CellError}
 *
 * @example yearFraction(plugin, state, 39107, 39248, 1) // 0.38630...
 */
const yearFraction = (plugin, state, start, end, basis) => plugin.evaluateAst(callNode("YEARFRAC", [start, end, basis]), state);

/**
 * Pure function. Shared shape of the discount-security functions: validate dates, then apply `formula` to the year
 * fraction between settlement and maturity.
 *
 * @param {FunctionPlugin} plugin
 * @param {object} state
 * @param {number} settlement
 * @param {number} maturity
 * @param {number} basis
 * @param {function(number): number} formula
 * @returns {number | CellError}
 *
 * @example discountSecurity(plugin, state, 39107, 39248, 1, (t) => (1 - 0.97975) / t) // 0.05242...
 */
function discountSecurity(plugin, state, settlement, maturity, basis, formula) {
  [settlement, maturity] = [Math.trunc(settlement), Math.trunc(maturity)];
  if (settlement >= maturity) return fail(ErrorType.NUM, "Settlement must be before maturity.");
  const t = yearFraction(plugin, state, settlement, maturity, basis);
  return t instanceof CellError ? t : asCell(formula(t));
}

/**
 * Pure function. LINEST / LOGEST result array: first row coefficients (m_k ... m_1, b), then 4 rows of statistics.
 *
 * @param {object} fit - leastSquares() result
 * @param {boolean} stats
 * @param {function(number): number} transform - exp for LOGEST, identity for LINEST
 * @returns {Array<Array<*>>}
 *
 * @example linestRows(leastSquares([[0, 4, 2, 3]], [1, 9, 5, 7], true), false, (v) => v) // [[2, 1]]
 */
function linestRows(fit, stats, transform) {
  const first = [...fit.m].reverse().map(transform).concat(transform(fit.b));
  if (!stats) return [first];
  const width = first.length;
  const row = (...cells) => Array.from({length: width}, (_, i) => (i < cells.length ? asCell(cells[i]) : NA_CELL()));
  const se = [...fit.seM].reverse().map(asCell).concat(Number.isNaN(fit.seB) ? NA_CELL() : asCell(fit.seB));
  return [first, se, row(fit.r2, fit.sey), row(fit.F, fit.df), row(fit.ssreg, fit.ssresid)];
}

/**
 * Pure function. TREND / GROWTH predictions for new x values, in the shape Excel returns.
 *
 * @param {SimpleRangeValue} known_y
 * @param {SimpleRangeValue | undefined} known_x
 * @param {SimpleRangeValue | undefined} new_x
 * @param {boolean} withConst
 * @param {boolean} exponential - GROWTH
 * @returns {SimpleRangeValue | CellError}
 *
 * @example trendValues(range([[1], [2], [3]]), undefined, range([[4]]), true, false) // [[4]]
 */
function trendValues(known_y, known_x, new_x, withConst, exponential) {
  const input = regressionInputs(known_y, known_x);
  if (input instanceof CellError) return input;
  if (exponential && input.ys.some((y) => y <= 0)) return fail(ErrorType.NUM, "GROWTH needs positive known_y's.");
  const fit = leastSquares(input.xCols, exponential ? input.ys.map(Math.log) : input.ys, withConst);
  if (fit === null) return fail(ErrorType.NUM, "The x values are collinear.");
  const predict = (xs) => (exponential ? Math.exp : (v) => v)(fit.b + xs.reduce((s, x, j) => s + x * fit.m[j], 0));
  const newX = new_x ?? known_x;
  if (newX === undefined) return rangeOf(known_y.data.map((row, r) => row.map((_, c) => predict([input.xCols[0][r * row.length + c]]))));
  const xs = numberMatrix(newX.data);
  if (!xs) return fail(ErrorType.VALUE, "new_x's must all be numbers.");
  const k = input.xCols.length;
  if (k === 1) return rangeOf(xs.map((row) => row.map((x) => predict([x]))));
  const observations = input.byColumn ? xs : transpose(xs);
  if (observations.some((o) => o.length !== k)) return fail(ErrorType.REF, "new_x's need one value per x variable.");
  const values = observations.map(predict);
  return rangeOf(input.byColumn ? values.map((v) => [v]) : [values]);
}

/**
 * Pure function. Excel ERROR.TYPE / TYPE of a value from its evaluation.
 *
 * @param {*} value
 * @returns {number}
 *
 * @example typeCode("a") // 2
 * @example typeCode(SimpleRangeValue.onlyValues([[1, 2]])) // 64
 */
export function typeCode(value) {
  if (value instanceof SimpleRangeValue) return TYPE_CODE.array;
  return TYPE_CODE[{empty: "number"}[cellKind(value)] ?? cellKind(value)];
}

// The functions. Each entry: parameters (HyperFormula argument metadata), impl (gets the coerced arguments; `this` is
// the plugin), optional repeatLastArgs, size (array functions: predicts the spill size from the AST), needsState
// (impl gets the interpreter state first), raw (a full method that does its own argument handling), and flags.
const FUNCTIONS = {
  // ---- Statistical ----
  /** Pure function. @example =RANK.EQ(3.5, {7,3.5,3.5,1,2}) // 2 */
  "RANK.EQ": {parameters: [NUM, RANGE, opt(NUM, 0)], impl: (x, ref, order) => rank(x, ref, order, false)},
  /** Pure function. @example =RANK.AVG(3.5, {7,3.5,3.5,1,2}) // 2.5 */
  "RANK.AVG": {parameters: [NUM, RANGE, opt(NUM, 0)], impl: (x, ref, order) => rank(x, ref, order, true)},
  /** Pure function. @example =MODE.SNGL(5.6, 4, 4, 3, 2, 4) // 4 */
  "MODE.SNGL": {parameters: [RANGE], repeatLastArgs: 1, impl: (...ranges) => withNumbers(ranges, (xs) => modes(xs)[0] ?? fail(ErrorType.NA, "No value repeats."))},
  /** Pure function. @example =MODE.MULT({1,2,3,4,3,2,1,2,3}) // {2;3} */
  "MODE.MULT": {parameters: [RANGE], repeatLastArgs: 1,
    impl: (...ranges) => withNumbers(ranges, (xs) => (modes(xs).length ? rangeOf(modes(xs).map((x) => [x])) : fail(ErrorType.NA, "No value repeats."))),
    size(ast, state) { return new ArraySize(1, argSizes(this, ast, state).reduce((n, s) => n + s.width * s.height, 0)); }},
  /** Pure function. @example =KURT(3,4,5,2,3,4,5,6,4,7) // -0.1518 */
  KURT: {parameters: [RANGE], repeatLastArgs: 1, impl: (...ranges) => withNumbers(ranges, (xs) => kurtosis(xs) ?? fail(ErrorType.DIV_BY_ZERO, "KURT needs 4 values with some spread."))},
  /** Pure function. @example =TRIMMEAN({4,5,6,7,2,3,4,5,1,2,3}, 0.2) // 3.7778 */
  TRIMMEAN: {parameters: [RANGE, NUM], impl: (range, fraction) => withNumbers([range], (xs) =>
    fraction < 0 || fraction >= 1 ? fail(ErrorType.NUM, "Percent must be at least 0 and below 1.") : xs.length ? trimMean(xs, fraction) : fail(ErrorType.NUM, "No numbers."))},
  /** Pure function. @example =PERCENTRANK.INC({13,12,11,8,4,3,2,1,1,1}, 5) // 0.583 */
  "PERCENTRANK.INC": {parameters: [RANGE, NUM, opt({...INT, minValue: 1}, 3)], impl: (range, x, digits) => percentRankCell(range, x, digits, false)},
  /** Pure function. @example =PERCENTRANK.EXC({1,2,3,6,6,6,7,8,9}, 7) // 0.7 */
  "PERCENTRANK.EXC": {parameters: [RANGE, NUM, opt({...INT, minValue: 1}, 3)], impl: (range, x, digits) => percentRankCell(range, x, digits, true)},
  /** Pure function. @example =FORECAST.LINEAR(30, {6,7,9,15,21}, {20,28,31,38,40}) // 10.6073 */
  "FORECAST.LINEAR": {parameters: [NUM, RANGE, RANGE], impl: (x, ys, xs) => withFit(ys, xs, (fit) => fit.intercept + fit.slope * x)},
  /** Pure function. @example =INTERCEPT({2,3,9,1,8}, {6,5,11,7,5}) // 0.0484 */
  INTERCEPT: {parameters: [RANGE, RANGE], impl: (ys, xs) => withFit(ys, xs, (fit) => fit.intercept)},
  /** Pure function. @example =PERMUT(100, 3) // 970200 */
  PERMUT: {parameters: [NUM, NUM], impl: (n, k) => permutations(n, k) ?? fail(ErrorType.NUM, "Needs 0 <= number_chosen <= number.")},
  /** Pure function. @example =PERMUTATIONA(3, 2) // 9 */
  PERMUTATIONA: {parameters: [NUM, NUM], impl: (n, k) => (n < 0 || k < 0 ? fail(ErrorType.NUM, "Arguments must not be negative.") : Math.trunc(n) ** Math.trunc(k))},
  /** Pure function. @example =PROB({0,1,2,3}, {0.2,0.3,0.1,0.4}, 1, 3) // 0.8 */
  PROB: {parameters: [RANGE, RANGE, NUM, maybe(NUM)], impl: probability},
  /** Pure function. @example =BINOM.DIST.RANGE(60, 0.75, 45, 50) // 0.5236 */
  "BINOM.DIST.RANGE": {parameters: [NUM, NUM, NUM, maybe(NUM)], impl: (n, p, lo, hi) => {
    [n, lo, hi] = [Math.trunc(n), Math.trunc(lo), Math.trunc(hi ?? lo)];
    const ok = n >= 0 && p >= 0 && p <= 1 && lo >= 0 && lo <= hi && hi <= n;
    return ok ? binomialRangeProbability(n, p, lo, hi) : fail(ErrorType.NUM, "Needs 0 <= p <= 1 and 0 <= s <= s2 <= trials.");
  }},
  /** Pure function. @example =FREQUENCY({79,85,78,85,50,81,95,88,97}, {70,79,89}) // {1;2;4;2} */
  FREQUENCY: {parameters: [RANGE, RANGE], impl: frequency,
    size(ast, state) { const [, bins] = argSizes(this, ast, state); return new ArraySize(1, bins.width * bins.height + 1); }},
  /** Pure function. @example =LINEST({1,9,5,7}, {0,4,2,3}) // {2,1} */
  LINEST: {parameters: [RANGE, maybe(RANGE), opt(BOOL, true), opt(BOOL, false)], impl: (y, x, c, s) => linest(y, x, c, s, false), size: linestSize},
  /** Pure function. @example =LOGEST({33100,47300,69000,102000,150000,220000}, {11,12,13,14,15,16}) // {1.4633,495.3048} */
  LOGEST: {parameters: [RANGE, maybe(RANGE), opt(BOOL, true), opt(BOOL, false)], impl: (y, x, c, s) => linest(y, x, c, s, true), size: linestSize},
  /** Pure function. @example =TREND({1,2,3}, {1,2,3}, {4,5}) // {4,5} */
  TREND: {parameters: [RANGE, maybe(RANGE), maybe(RANGE), opt(BOOL, true)], impl: (y, x, nx, c) => trendValues(y, emptyToUndefined(x), emptyToUndefined(nx), c, false), size: trendSize},
  /** Pure function. @example =GROWTH({33100,47300,69000,102000,150000,220000}, {11,12,13,14,15,16}, {17,18}) // {320196.72,468536.05} */
  GROWTH: {parameters: [RANGE, maybe(RANGE), maybe(RANGE), opt(BOOL, true)], impl: (y, x, nx, c) => trendValues(y, emptyToUndefined(x), emptyToUndefined(nx), c, true), size: trendSize},

  // ---- Math ----
  /** Pure function. @example =AGGREGATE(14, 6, {1,#DIV/0!,9,4}, 2) // 4 */
  AGGREGATE: {parameters: [INT, INT, RANGE], repeatLastArgs: 1, impl: aggregate},
  /** Pure function. @example =MDETERM({3,6;1,1}) // -3 */
  MDETERM: {parameters: [RANGE], impl: (range) => withSquare(range, determinant)},
  /** Pure function. @example =MINVERSE({4,-1;2,0}) // {0,0.5;-1,2} */
  MINVERSE: {parameters: [RANGE], impl: (range) => withSquare(range, (m) => {
    const inv = invertMatrix(m);
    return inv ? rangeOf(inv) : fail(ErrorType.NUM, "The matrix is singular.");
  }), size(ast, state) { return argSizes(this, ast, state)[0]; }},
  /** Pure function. @example =MUNIT(2) // {1,0;0,1} */
  MUNIT: {parameters: [{...INT, minValue: 1}], impl: (n) => rangeOf(Array.from({length: n}, (_, r) => Array.from({length: n}, (_, c) => (r === c ? 1 : 0)))),
    size(ast) { const n = literalOf(ast.args[0]); return Number.isInteger(n) && n >= 1 ? new ArraySize(n, n) : ArraySize.error(); }},
  /** Near-pure function (reads Math.random). @example =RANDARRAY(2, 3, 1, 6, TRUE) // 2x3 whole numbers from 1 to 6 */
  RANDARRAY: {parameters: [omit({...INT, minValue: 1}, 1), omit({...INT, minValue: 1}, 1), omit(NUM, 0), omit(NUM, 1), omit(BOOL, false)], isVolatile: true,
    impl: (rows, cols, min, max, whole) => {
      if (min > max) return fail(ErrorType.VALUE, "min must not exceed max.");
      const draw = () => (whole ? Math.ceil(min) + Math.floor(Math.random() * (Math.floor(max) - Math.ceil(min) + 1)) : min + Math.random() * (max - min));
      return rangeOf(Array.from({length: rows}, () => Array.from({length: cols}, draw)));
    },
    size(ast) {
      const [rows, cols] = [0, 1].map((i) => (isOmitted(ast.args[i]) ? 1 : literalOf(ast.args[i])));
      return Number.isInteger(rows) && Number.isInteger(cols) && rows >= 1 && cols >= 1 ? new ArraySize(cols, rows) : ArraySize.error();
    }},

  // ---- Text ----
  /** Pure function. @example =CONCAT("a", {1,2}, TRUE) // "a12TRUE" */
  CONCAT: {parameters: [RANGE], repeatLastArgs: 1, impl: (...ranges) => {
    const cells = cellsOf(ranges);
    return cells.find((c) => c instanceof CellError) ?? cells.map(cellText).join("");
  }},
  /** Pure function. @example =TEXTBEFORE("Little Red Riding Hood", " ", 2) // "Little Red" */
  TEXTBEFORE: {parameters: [STR, ANY, omit(INT, 1), omit(INT, 0), omit(INT, 0), maybe(SCALAR)], impl: (...args) => textAround(true, ...args)},
  /** Pure function. @example =TEXTAFTER("Little Red Riding Hood", " ", -1) // "Hood" */
  TEXTAFTER: {parameters: [STR, ANY, omit(INT, 1), omit(INT, 0), omit(INT, 0), maybe(SCALAR)], impl: (...args) => textAround(false, ...args)},
  /** Pure function. @example =VALUETOTEXT("abc", 1) // "\"abc\"" */
  VALUETOTEXT: {parameters: [SCALAR, omit({...INT, minValue: 0, maxValue: 1}, 0)], impl: (value, strict) => valueText(value, strict === 1)},
  /** Pure function. @example =ARRAYTOTEXT({1,"a";TRUE,2}, 1) // "{1,\"a\";TRUE,2}" */
  ARRAYTOTEXT: {parameters: [RANGE, omit({...INT, minValue: 0, maxValue: 1}, 0)], impl: (range, strict) => (strict === 1
    ? "{" + range.data.map((row) => row.map((v) => valueText(v, true)).join(",")).join(";") + "}"
    : range.data.flat().map((v) => valueText(v, false)).join(", "))},
  /** Pure function. @example =NUMBERVALUE("2.500,27", ",", ".") // 2500.27 */
  NUMBERVALUE: {parameters: [STR, maybe(STR), maybe(STR)], impl: (text, decimal, group) => {
    const [dec, grp] = [(decimal || ".")[0], (group || ",")[0]];
    if (dec === grp) return fail(ErrorType.VALUE, "The decimal and group separators must differ.");
    return parseNumberText(text, dec, grp) ?? fail(ErrorType.VALUE, "The text is not a number.");
  }},
  /** Pure function. @example =TEXT(1234.5, "#,##0.00") // "1,234.50" */
  TEXT: {parameters: [NOERROR, STR], impl(value, code) {
    const coerced = typeof value === "string" ? this.coerceScalarToNumberOrError(value) : value;
    const v = value === EmptyValue ? 0 : cellNumber(coerced) ?? value;
    return formatWithCode(code, v) ?? fail(ErrorType.VALUE, "Bad number format code: " + code);
  }},
  /** Pure function. @example =FIXED(1234.567, 1) // "1,234.6" */
  FIXED: {parameters: [NUM, opt(NUM, 2), opt(BOOL, false)], impl: (x, decimals, noCommas) =>
    formatWithCode(numberCode(Math.trunc(decimals), !noCommas), roundHalfAway(x, Math.trunc(decimals)))},
  /** Pure function. @example =DOLLAR(-1234.567, 2) // "($1,234.57)" */
  DOLLAR: {parameters: [NUM, opt(NUM, 2)], impl: (x, decimals) => {
    const code = "$" + numberCode(Math.trunc(decimals), true);
    return formatWithCode(code + ";(" + code + ")", roundHalfAway(x, Math.trunc(decimals)));
  }},
  /** Pure function. @example =REGEXTEST("abc123", "[0-9]+") // TRUE */
  REGEXTEST: {parameters: [STR, STR, opt({...INT, minValue: 0, maxValue: 1}, 0)], impl: (text, pattern, ci) => withRegex(pattern, ci, false, (re) => re.test(text))},
  /** Pure function. @example =REGEXEXTRACT("Call 555-1234 now", "[0-9]{3}-[0-9]{4}") // "555-1234" */
  REGEXEXTRACT: {parameters: [STR, STR, opt(INT, 0), opt({...INT, minValue: 0, maxValue: 1}, 0)], impl: (text, pattern, mode, ci) => mode !== 0
    ? fail(ErrorType.VALUE, "Only return_mode 0 is supported: modes 1 and 2 return arrays whose size depends on the text.")
    : withRegex(pattern, ci, false, (re) => re.exec(text)?.[0] ?? fail(ErrorType.NA, "No match."))},
  /** Pure function. @example =REGEXREPLACE("a1b22", "[0-9]+", "#") // "a#b#" */
  REGEXREPLACE: {parameters: [STR, STR, STR, opt(INT, 0), opt({...INT, minValue: 0, maxValue: 1}, 0)],
    impl: (text, pattern, replacement, occurrence, ci) => withRegex(pattern, ci, true, (re) => regexReplace(text, re, replacement, occurrence))},

  // ---- Logical ----
  /** Pure function. @example =LET(x, 2, y, x*3, x+y) // 8 */
  LET: {raw: letMethod, size: letSize},

  // ---- Information ----
  /** Pure function. @example =TYPE("a") // 2 */
  TYPE: {raw(ast, state) {
    if (ast.args.length !== 1 || isOmitted(ast.args[0])) return fail(ErrorType.NA, "TYPE takes one argument.");
    return typeCode(this.evaluateAst(ast.args[0], state));
  }},
  /** Pure function. @example =ERROR.TYPE(1/0) // 2 */
  "ERROR.TYPE": {parameters: [SCALAR], impl: (value) => (value instanceof CellError && ERROR_TYPE_CODE[value.type]) || fail(ErrorType.NA, "Not an Excel error value.")},

  // ---- Engineering ----
  /** Pure function. @example =GESTEP(5, 4) // 1 */
  GESTEP: {parameters: [NUM, opt(NUM, 0)], impl: (x, step) => (x >= step ? 1 : 0)},
  /** Pure function. @example =ERF.PRECISE(1) // 0.8427 */
  "ERF.PRECISE": {parameters: [NUM], needsState: true, impl(state, x) { return this.evaluateAst(callNode("ERF", [x]), state); }},
  /** Pure function. @example =ERFC.PRECISE(1) // 0.1573 */
  "ERFC.PRECISE": {parameters: [NUM], needsState: true, impl(state, x) { return this.evaluateAst(callNode("ERFC", [x]), state); }},
  /** Pure function. @example =CONVERT(68, "F", "C") // 20 */
  CONVERT: {parameters: [NUM, STR, STR], impl: (x, from, to) => convertUnits(x, from, to) ?? fail(ErrorType.NA, "Unknown units or different quantities: " + from + ", " + to)},

  // ---- Financial ----
  /** Pure function. @example =VDB(2400, 300, 120, 6, 18) // 396.31 */
  VDB: {parameters: [NUM, NUM, NUM, NUM, NUM, opt(NUM, 2), opt(BOOL, false)], impl: (cost, salvage, life, start, end, factor, noSwitch) => {
    const ok = start >= 0 && end >= start && end <= life && cost >= 0 && salvage >= 0 && salvage <= cost && factor > 0 && life > 0;
    return ok ? variableDecliningBalance(cost, salvage, life, start, end, factor, noSwitch) : fail(ErrorType.NUM, "Needs 0 <= start <= end <= life, 0 <= salvage <= cost, factor > 0.");
  }},
  /** Pure function. @example =DISC(DATE(2007,1,25), DATE(2007,6,15), 97.975, 100, 1) // 0.0524 */
  DISC: {parameters: [NUM, NUM, {...NUM, greaterThan: 0}, {...NUM, greaterThan: 0}, BASIS], needsState: true,
    impl(state, s, m, pr, redemption, basis) { return discountSecurity(this, state, s, m, basis, (t) => (1 - pr / redemption) / t); }},
  /** Pure function. @example =INTRATE(DATE(2008,2,15), DATE(2008,5,15), 1000000, 1014420, 2) // 0.0577 */
  INTRATE: {parameters: [NUM, NUM, {...NUM, greaterThan: 0}, {...NUM, greaterThan: 0}, BASIS], needsState: true,
    impl(state, s, m, investment, redemption, basis) { return discountSecurity(this, state, s, m, basis, (t) => (redemption / investment - 1) / t); }},
  /** Pure function. @example =RECEIVED(DATE(2008,2,15), DATE(2008,5,15), 1000000, 0.0575, 2) // 1014584.65 */
  RECEIVED: {parameters: [NUM, NUM, {...NUM, greaterThan: 0}, {...NUM, greaterThan: 0}, BASIS], needsState: true,
    impl(state, s, m, investment, discount, basis) {
      return discountSecurity(this, state, s, m, basis, (t) => (discount * t < 1 ? investment / (1 - discount * t) : NaN));
    }},
  /** Pure function. @example =PRICEDISC(DATE(2008,2,16), DATE(2008,3,1), 0.0525, 100, 2) // 99.7958 */
  PRICEDISC: {parameters: [NUM, NUM, {...NUM, greaterThan: 0}, {...NUM, greaterThan: 0}, BASIS], needsState: true,
    impl(state, s, m, discount, redemption, basis) { return discountSecurity(this, state, s, m, basis, (t) => redemption * (1 - discount * t)); }},
  /** Pure function. @example =YIELDDISC(DATE(2008,2,16), DATE(2008,3,1), 99.795, 100, 2) // 0.0528 */
  YIELDDISC: {parameters: [NUM, NUM, {...NUM, greaterThan: 0}, {...NUM, greaterThan: 0}, BASIS], needsState: true,
    impl(state, s, m, pr, redemption, basis) { return discountSecurity(this, state, s, m, basis, (t) => (redemption / pr - 1) / t); }},
  /** Pure function. @example =ACCRINTM(DATE(2008,4,1), DATE(2008,6,15), 0.1, 1000, 3) // 20.5479 */
  ACCRINTM: {parameters: [NUM, NUM, {...NUM, greaterThan: 0}, opt({...NUM, greaterThan: 0}, 1000), BASIS], needsState: true,
    impl(state, issue, settlement, rate, par, basis) { return discountSecurity(this, state, issue, settlement, basis, (t) => par * rate * t); }},

  // ---- Lookup ----
  /** Pure function. @example =LOOKUP(4.5, {1,2,3,4,5}, {"a","b","c","d","e"}) // "d" */
  LOOKUP: {parameters: [NOERROR, RANGE, maybe(RANGE)], enableArrayArithmeticForArguments: true, impl: lookup},
  /** Pure function. @example =XMATCH(25, {10,20,30}, 1) // 3 */
  XMATCH: {parameters: [NOERROR, RANGE, omit(INT, 0), omit(INT, 1)], impl: (value, range, matchMode, searchMode) => {
    const cells = vectorOf(range);
    if (!cells) return fail(ErrorType.VALUE, "lookup_array must be one row or one column.");
    if (![-1, 0, 1, 2].includes(matchMode) || ![-2, -1, 1, 2].includes(searchMode)) return fail(ErrorType.VALUE, "Bad match_mode or search_mode.");
    const i = xmatchIndex(value, cells, matchMode, searchMode);
    return i < 0 ? fail(ErrorType.NA, "No match.") : i + 1;
  }},
  /** Pure function. @example =TAKE({1,2;3,4;5,6}, -1) // {5,6} */
  TAKE: {parameters: [RANGE, maybe(INT), maybe(INT)], impl: (range, rows, cols) => slice2d(range, rows, cols, takeSpan), size: sliceSize(takeSpan)},
  /** Pure function. @example =DROP({1,2;3,4;5,6}, 1, 1) // {4;6} */
  DROP: {parameters: [RANGE, maybe(INT), maybe(INT)], impl: (range, rows, cols) => slice2d(range, rows, cols, dropSpan), size: sliceSize(dropSpan)},
  /** Pure function. @example =CHOOSECOLS({1,2,3;4,5,6}, 3, 1) // {3,1;6,4} */
  CHOOSECOLS: {parameters: [RANGE, INT], repeatLastArgs: 1, impl: (range, ...picks) => {
    const cols = pickIndexes(picks, range.width());
    return cols ? rangeOf(range.data.map((row) => cols.map((c) => row[c]))) : fail(ErrorType.VALUE, "A column number is out of range.");
  }, size(ast, state) { return new ArraySize(ast.args.length - 1, argSizes(this, ast, state)[0].height); }},
  /** Pure function. @example =CHOOSEROWS({1,2;3,4;5,6}, -1) // {5,6} */
  CHOOSEROWS: {parameters: [RANGE, INT], repeatLastArgs: 1, impl: (range, ...picks) => {
    const rows = pickIndexes(picks, range.height());
    return rows ? rangeOf(rows.map((r) => range.data[r])) : fail(ErrorType.VALUE, "A row number is out of range.");
  }, size(ast, state) { return new ArraySize(argSizes(this, ast, state)[0].width, ast.args.length - 1); }},
  /** Pure function. @example =TOCOL({1,2;3,4}) // {1;2;3;4} */
  TOCOL: {parameters: [RANGE, omit(INT, 0), omit(BOOL, false)], impl: (range, ignore, byColumn) => flatten(range, ignore, byColumn, true),
    size(ast, state) { const s = argSizes(this, ast, state)[0]; return new ArraySize(1, s.width * s.height); }},
  /** Pure function. @example =TOROW({1,2;3,4}, 0, TRUE) // {1,3,2,4} */
  TOROW: {parameters: [RANGE, omit(INT, 0), omit(BOOL, false)], impl: (range, ignore, byColumn) => flatten(range, ignore, byColumn, false),
    size(ast, state) { const s = argSizes(this, ast, state)[0]; return new ArraySize(s.width * s.height, 1); }},
  /** Pure function. @example =WRAPROWS({1,2,3,4,5}, 2, 0) // {1,2;3,4;5,0} */
  WRAPROWS: {parameters: [RANGE, {...INT, minValue: 1}, maybe(SCALAR)], impl: (range, width, pad) => wrap(range, width, pad, false), size: wrapSize(false)},
  /** Pure function. @example =WRAPCOLS({1,2,3}, 2) // {1,3;2,#N/A} */
  WRAPCOLS: {parameters: [RANGE, {...INT, minValue: 1}, maybe(SCALAR)], impl: (range, height, pad) => wrap(range, height, pad, true), size: wrapSize(true)},
  /** Pure function. @example =EXPAND({1,2}, 2, 3, 0) // {1,2,0;0,0,0} */
  EXPAND: {parameters: [RANGE, maybe(INT), maybe(INT), maybe(SCALAR)], impl: (range, rows, cols, pad) => {
    const [h, w] = [rows ?? range.height(), cols ?? range.width()];
    if (h < range.height() || w < range.width()) return fail(ErrorType.VALUE, "EXPAND cannot shrink an array.");
    const fill = pad ?? NA_CELL();
    return rangeOf(Array.from({length: h}, (_, r) => Array.from({length: w}, (_, c) => range.data[r]?.[c] ?? fill)));
  }, size(ast, state) {
    const s = argSizes(this, ast, state)[0];
    const [rows, cols] = [1, 2].map((i) => (isOmitted(ast.args[i]) ? null : literalOf(ast.args[i])));
    const ok = [rows, cols].every((v) => v === null || (Number.isInteger(v) && v >= 1));
    return ok ? new ArraySize(Math.max(cols ?? s.width, s.width), Math.max(rows ?? s.height, s.height)) : ArraySize.error();
  }},
  /** Pure function. @example =SORTBY({"a";"b";"c"}, {3;1;2}) // {"b";"c";"a"} */
  SORTBY: {parameters: [RANGE, RANGE, omit(INT, 1)], repeatLastArgs: 2, impl: sortBy, size(ast, state) { return argSizes(this, ast, state)[0]; }},
};

/** Pure function. Run `f` on the numbers of some ranges, or return their first error. @example withNumbers([range([[1, 2]])], (xs) => xs.length) // 2 */
function withNumbers(ranges, f) {
  const xs = numbersIn(cellsOf(ranges));
  return xs instanceof CellError ? xs : f(xs);
}

/** Pure function. RANK.EQ / RANK.AVG cell result. @example rank(7, range([[7, 3]]), 0, false) // 1 */
function rank(x, ref, order, average) {
  return withNumbers([ref], (xs) => rankOf(x, xs, order !== 0, average) ?? fail(ErrorType.NA, "The number is not in the list."));
}

/** Pure function. PERCENTRANK cell result. @example percentRankCell(range([[1, 2, 3]]), 2, 3, false) // 0.5 */
function percentRankCell(range, x, digits, exclusive) {
  return withNumbers([range], (xs) => percentRank(xs, x, digits, exclusive) ?? fail(ErrorType.NA, "x is outside the data."));
}

/** Pure function. Apply `f` to the least-squares line through numeric (x, y) pairs. @example withFit(range([[1, 2]]), range([[1, 2]]), (fit) => fit.slope) // 1 */
function withFit(ys, xs, f) {
  const pairs = numberPairs(cellsOf([xs]), cellsOf([ys]));
  if (pairs instanceof CellError) return pairs;
  const fit = linearFit(pairs.xs, pairs.ys);
  return fit ? f(fit) : fail(ErrorType.DIV_BY_ZERO, "The x values have no spread.");
}

/** Pure function. PROB result. @example probability(range([[0, 1]]), range([[0.5, 0.5]]), 1) // 0.5 */
function probability(xRange, pRange, lower, upper) {
  const pairs = numberPairs(cellsOf([xRange]), cellsOf([pRange]));
  if (pairs instanceof CellError) return pairs;
  const {xs, ys: ps} = pairs;
  const total = ps.reduce((a, b) => a + b, 0);
  if (ps.some((p) => p < 0 || p > 1) || Math.abs(total - 1) > PROBABILITY_SUM_TOLERANCE) return fail(ErrorType.NUM, "Probabilities must be in [0, 1] and add up to 1.");
  const hi = upper ?? lower;
  return xs.reduce((s, x, i) => (x >= lower && x <= hi ? s + ps[i] : s), 0);
}

/** Pure function. FREQUENCY counts per bin (bins in their given order) plus one for values above all bins. @example frequency(range([[1, 5, 9]]), range([[4]])) // [[1], [2]] */
function frequency(data, bins) {
  const xs = numbersIn(cellsOf([data]));
  const edges = numbersIn(cellsOf([bins]));
  if (xs instanceof CellError) return xs;
  if (edges instanceof CellError) return edges;
  const order = edges.map((e, i) => [e, i]).sort((a, b) => a[0] - b[0]);
  const counts = new Array(edges.length + 1).fill(0);
  for (const x of xs) counts[order.find(([e]) => x <= e)?.[1] ?? edges.length]++;
  return rangeOf(counts.map((c) => [c]));
}

/** Pure function. A 1x1 range holding only a blank counts as an omitted optional range. @example emptyToUndefined(range([[EmptyValue]])) // undefined */
function emptyToUndefined(range) {
  return range !== undefined && range.width() === 1 && range.height() === 1 && range.data[0][0] === EmptyValue ? undefined : range;
}

/** Pure function. LINEST / LOGEST result. @example linest(range([[1], [3]]), undefined, true, false, false) // [[2, -1]] */
function linest(known_y, known_x, withConst, stats, exponential) {
  const input = regressionInputs(known_y, emptyToUndefined(known_x));
  if (input instanceof CellError) return input;
  if (exponential && input.ys.some((y) => y <= 0)) return fail(ErrorType.NUM, "LOGEST needs positive known_y's.");
  const fit = leastSquares(input.xCols, exponential ? input.ys.map(Math.log) : input.ys, withConst);
  return fit ? rangeOf(linestRows(fit, stats, exponential ? Math.exp : (v) => v)) : fail(ErrorType.NUM, "The x values are collinear.");
}

/** Near-pure function (builds HyperFormula state objects). LINEST / LOGEST spill size. @example linestSize(ast_of("=LINEST(A1:A4,B1:C4,,TRUE)"), state) // ArraySize(3, 5) */
function linestSize(ast, state) {
  const [y, x] = argSizes(this, ast, state);
  const sameShape = x === undefined || (x.width === y.width && x.height === y.height);
  const k = sameShape ? 1 : y.width === 1 ? x.width : x.height;
  const stats = isOmitted(ast.args[3]) ? false : literalOf(ast.args[3]) ?? true;  // computed stats flag: room for 5 rows
  return new ArraySize(k + 1, stats ? STATS_ROWS : 1);
}

/** Near-pure function (builds HyperFormula state objects). TREND / GROWTH spill size. @example trendSize(ast_of("=TREND(A1:A9,B1:B9,C1:C3)"), state) // ArraySize(1, 3) */
function trendSize(ast, state) {
  const [y, x, nx] = argSizes(this, ast, state);
  if (x === undefined || (x.width === y.width && x.height === y.height)) return nx ?? x ?? y;
  return y.width === 1 ? new ArraySize(1, (nx ?? y).height) : new ArraySize((nx ?? y).width, 1);
}

/** Pure function. AGGREGATE result. @example aggregate(9, 6, range([[1, 2]])) // 3 */
function aggregate(fn, options, ...refs) {
  const takesK = fn >= 14 && fn <= 19;  // functions 14-19 take k as their last argument
  if (takesK && refs.length < 2) return fail(ErrorType.VALUE, "Functions 14-19 need a k argument.");
  const k = takesK ? cellNumber(refs.pop().data[0][0]) : 0;
  const ignoreErrors = [2, 3, 6, 7].includes(options);  // Excel's option codes that skip error values
  const cells = cellsOf(refs).filter((c) => !(ignoreErrors && c instanceof CellError));
  const firstError = cells.find((c) => c instanceof CellError);
  if (firstError) return firstError;
  if (options < 0 || options > 7) return fail(ErrorType.VALUE, "options must be 0-7.");
  if (fn === 3) return cells.filter((c) => c !== EmptyValue).length;
  const result = aggregateStatistic(fn, numbersIn(cells), k);
  return typeof result === "number" ? result : fail(ErrorType[result], "AGGREGATE cannot compute this for the data.");
}

/** Pure function. Apply `f` to a square numeric matrix. @example withSquare(range([[2]]), determinant) // 2 */
function withSquare(range, f) {
  const m = numberMatrix(range.data);
  if (!m) return fail(ErrorType.VALUE, "The matrix must contain only numbers.");
  return range.width() === range.height() ? f(m) : fail(ErrorType.VALUE, "The matrix must be square.");
}

/** Pure function. TEXTBEFORE (before=true) / TEXTAFTER result. @example textAround(true, "a-b", "-", 1, 0, 0, undefined) // "a" */
function textAround(before, text, delimiter, instance, matchMode, matchEnd, ifNotFound) {
  const delimiters = delimiter instanceof SimpleRangeValue ? delimiter.data.flat().map(cellText) : [cellText(delimiter)];
  if (instance === 0 || Math.abs(instance) > text.length + 1) return fail(ErrorType.VALUE, "instance_num must be nonzero and at most the text length.");
  const span = delimiterSpan(text, delimiters, instance, matchMode === 1, matchEnd === 1);
  if (span === null) return ifNotFound ?? fail(ErrorType.NA, "Delimiter not found.");
  return before ? text.slice(0, span[0]) : text.slice(span[1]);
}

/** Pure function. VALUETOTEXT of one value. @example valueText("a", true) // "\"a\"" */
function valueText(value, strict) {
  return strict && typeof value === "string" ? '"' + value + '"' : cellText(value);
}

/** Pure function. Run `f` with a compiled pattern, or #VALUE! for a bad pattern. @example withRegex("b", 0, false, (re) => re.test("abc")) // true */
function withRegex(pattern, caseInsensitive, global, f) {
  const re = compileRegex(pattern, caseInsensitive, global);
  return re ? f(re) : fail(ErrorType.VALUE, "Invalid regular expression: " + pattern);
}

/** Pure function. LOOKUP result, vector form or array form. @example lookup(2, range([[1, 2, 3]]), range([["a", "b", "c"]])) // "b" */
function lookup(value, lookupRange, resultRange) {
  let keys = vectorOf(lookupRange);
  let results = resultRange === undefined ? keys : vectorOf(resultRange);
  if (resultRange === undefined && keys === null) {
    const byRow = lookupRange.width() > lookupRange.height();  // Excel searches the longer side
    const rows = byRow ? lookupRange.data : transpose(lookupRange.data);
    [keys, results] = [rows[0], rows[rows.length - 1]];
  }
  if (keys === null || results === null) return fail(ErrorType.NA, "lookup_vector and result_vector must be one row or column.");
  const i = lookupIndex(value, keys);
  if (i < 0) return fail(ErrorType.NA, "No value is less than or equal to the lookup value.");
  return i < results.length ? results[i] : fail(ErrorType.NA, "result_vector is shorter than lookup_vector.");
}

/** Pure function. TAKE / DROP result. @example slice2d(range([[1], [2], [3]]), 2, undefined, takeSpan) // [[1], [2]] */
function slice2d(range, rows, cols, span) {
  if (rows === 0 || cols === 0) return fail(ErrorType.VALUE, "Rows and columns must not be 0.");
  const [r0, r1] = rows === undefined ? [0, range.height()] : span(range.height(), rows);
  const [c0, c1] = cols === undefined ? [0, range.width()] : span(range.width(), cols);
  if (r1 <= r0 || c1 <= c0) return fail(ErrorType.VALUE, "The result would be empty.");
  return rangeOf(range.data.slice(r0, r1).map((row) => row.slice(c0, c1)));
}

/**
 * Pure function. Size method for TAKE / DROP: exact with literal counts, else the input size (an upper bound).
 *
 * @param {function(number, number): [number, number]} span
 * @returns {function(object, object): ArraySize}
 *
 * @example sliceSize(takeSpan).call(plugin, ast_of("=TAKE(A1:B9, 2)"), state) // ArraySize(2, 2)
 */
function sliceSize(span) {
  return function (ast, state) {
    const s = argSizes(this, ast, state)[0];
    const fit = (count, node) => {
      const n = literalOf(node);
      if (isOmitted(node) || typeof n !== "number") return count;
      const [a, b] = span(count, Math.trunc(n));
      return Math.max(b - a, 1);
    };
    return new ArraySize(fit(s.width, ast.args[2]), fit(s.height, ast.args[1]));
  };
}

/** Pure function. TOCOL / TOROW result. ignore: 1 blanks, 2 errors, 3 both. @example flatten(range([[1, 2], [3, 4]]), 0, true, true) // [[1], [3], [2], [4]] */
function flatten(range, ignore, byColumn, asColumn) {
  const skipBlanks = ignore === 1 || ignore === 3;  // Excel's ignore codes
  const skipErrors = ignore === 2 || ignore === 3;
  const cells = (byColumn ? transpose(range.data) : range.data).flat()
    .filter((c) => !(skipBlanks && c === EmptyValue) && !(skipErrors && c instanceof CellError));
  if (cells.length === 0) return fail(ErrorType.VALUE, "The result would be empty.");
  return rangeOf(asColumn ? cells.map((c) => [c]) : [cells]);
}

/** Pure function. WRAPROWS / WRAPCOLS result. @example wrap(range([[1, 2, 3]]), 2, 0, false) // [[1, 2], [3, 0]] */
function wrap(range, count, pad, asColumns) {
  const items = vectorOf(range);
  if (items === null) return fail(ErrorType.VALUE, "The vector must be one row or one column.");
  const rows = wrapRows(items, count, pad ?? NA_CELL());
  return rangeOf(asColumns ? transpose(rows) : rows);
}

/**
 * Pure function. Size method for WRAPROWS / WRAPCOLS: needs a literal wrap count.
 *
 * @param {boolean} asColumns
 * @returns {function(object, object): ArraySize}
 *
 * @example wrapSize(false).call(plugin, ast_of("=WRAPROWS(A1:A5, 2)"), state) // ArraySize(2, 3)
 */
function wrapSize(asColumns) {
  return function (ast, state) {
    const s = argSizes(this, ast, state)[0];
    const count = literalOf(ast.args[1]);
    if (!Number.isInteger(count) || count < 1) return ArraySize.error();
    const lines = Math.ceil((s.width * s.height) / count);
    return asColumns ? new ArraySize(lines, count) : new ArraySize(count, lines);
  };
}

/** Pure function. SORTBY result: rows (or columns) of `range` in the order of the by-arrays. @example sortBy(range([["a"], ["b"]]), range([[2], [1]]), 1) // [["b"], ["a"]] */
function sortBy(range, ...keysAndOrders) {
  const keys = [];
  for (let i = 0; i < keysAndOrders.length; i += 2) {
    const [by, order = 1] = [keysAndOrders[i], keysAndOrders[i + 1]];
    if (order !== 1 && order !== -1) return fail(ErrorType.VALUE, "sort_order must be 1 or -1.");
    const byRows = by.width() === 1 && by.height() === range.height();
    const byCols = by.height() === 1 && by.width() === range.width();
    if (!byRows && !byCols) return fail(ErrorType.VALUE, "Each by_array must be one column as tall as the array, or one row as wide.");
    keys.push({values: by.data.flat(), descending: order === -1, byRows});
  }
  if (keys.some((k) => k.byRows !== keys[0].byRows)) return fail(ErrorType.VALUE, "All by_arrays must have the same orientation.");
  const lines = keys[0].byRows ? range.data : transpose(range.data);
  const order = lines.map((_, i) => i).sort((a, b) => {
    for (const k of keys) {
      const c = sortCompare(k.values[a], k.values[b], k.descending);
      if (c !== 0) return c;
    }
    return 0;
  });
  const sorted = order.map((i) => lines[i]);
  return rangeOf(keys[0].byRows ? sorted : transpose(sorted));
}

/**
 * Pure function. LET's bindings: the calculation AST with every name replaced. Returns null for a malformed LET.
 * With `evaluate`, each value is computed once and scalars are bound as literals (so RAND() keeps one value).
 *
 * @param {object[]} args - LET's argument ASTs
 * @param {function(object): *} [evaluate]
 * @returns {object | null}
 *
 * @example letBody(parse("x, 2, x+1").args) // AST of 2+1
 */
function letBody(args, evaluate) {
  if (args.length < 3 || args.length % 2 === 0) return null;
  const bindings = new Map();
  for (let i = 0; i < args.length - 1; i += 2) {
    if (args[i].type !== AST.NAME) return null;
    const valueAst = substituteNames(args[i + 1], bindings);
    const literal = evaluate === undefined ? undefined : literalNode(evaluate(valueAst));
    bindings.set(args[i].expressionName.toUpperCase(), literal ?? valueAst);
  }
  return substituteNames(args[args.length - 1], bindings);
}

/** Pure function. LET method. @example =LET(x, 2, x*x) // 4 */
function letMethod(ast, state) {
  const body = letBody(ast.args, (valueAst) => this.evaluateAst(valueAst, state));
  return body === null ? fail(ErrorType.VALUE, "LET needs name, value pairs and a final calculation.") : this.evaluateAst(body, state);
}

/** Near-pure function (builds HyperFormula state objects). LET spill size: that of the calculation. @example letSize(ast_of("=LET(r, A1:A3, r*2)"), state) // ArraySize(1, 3) */
function letSize(ast, state) {
  const body = letBody(ast.args);
  return body === null ? ArraySize.error() : this.arraySizeForAst(body, state);
}

// Names that are aliases of another entry (same behavior, Excel keeps both names).
const ALIASES = {RANK: "RANK.EQ", MODE: "MODE.SNGL", FORECAST: "FORECAST.LINEAR", PERCENTRANK: "PERCENTRANK.INC"};

/**
 * Pure function. A HyperFormula function plugin class built from function entries.
 *
 * @param {Function} Base - FunctionPlugin or a built-in plugin class to extend
 * @param {object} entries - Name -> entry (see FUNCTIONS)
 * @returns {Function}
 *
 * @example buildPlugin(FunctionPlugin, {GESTEP: FUNCTIONS.GESTEP}).implementedFunctions.GESTEP.method // "fn_GESTEP"
 */
function buildPlugin(Base, entries) {
  class ExtraFunctionsPlugin extends Base {}
  ExtraFunctionsPlugin.implementedFunctions = {};
  for (const [name, entry] of Object.entries(entries)) {
    const method = "fn_" + name.replace(/\./g, "_");
    const {parameters, repeatLastArgs, isVolatile, enableArrayArithmeticForArguments} = entry;
    const metadata = {method, parameters, repeatLastArgs, isVolatile, enableArrayArithmeticForArguments};
    ExtraFunctionsPlugin.prototype[method] = entry.raw ?? runMethod(name, entry);
    if (entry.size) {
      Object.assign(metadata, {sizeOfResultArrayMethod: method + "_size", vectorizationForbidden: true, enableArrayArithmeticForArguments: true});
      ExtraFunctionsPlugin.prototype[method + "_size"] = entry.size;
    }
    if (entry.raw) Object.assign(metadata, {parameters: [ANY], repeatLastArgs: 1});  // raw methods check their own arguments
    ExtraFunctionsPlugin.implementedFunctions[name] = Object.fromEntries(Object.entries(metadata).filter(([, v]) => v !== undefined));
  }
  return ExtraFunctionsPlugin;
}

/**
 * Pure function. The plugin method of an entry: evaluate and coerce the arguments, call impl, and refuse an array
 * larger than its predicted spill size (the engine would throw while storing it).
 *
 * @param {string} name
 * @param {object} entry
 * @returns {function(object, object): *}
 *
 * @example runMethod("GESTEP", FUNCTIONS.GESTEP).call(plugin, ast_of("=GESTEP(5,4)"), state) // 1
 */
function runMethod(name, entry) {
  return function (ast, state) {
    const impl = entry.needsState ? (...args) => entry.impl.call(this, state, ...args) : entry.impl.bind(this);
    const result = this.runFunction(ast.args, state, this.metadata(name), impl);
    if (!entry.size || !(result instanceof SimpleRangeValue)) return result;
    const predicted = entry.size.call(this, ast, state);
    const fits = predicted.isScalar() || (result.width() <= predicted.width && result.height() <= predicted.height);
    return fits ? result : fail(ErrorType.SPILL, SIZE_UNPREDICTABLE);
  };
}

const ENTRIES = {...FUNCTIONS, ...Object.fromEntries(Object.entries(ALIASES).map(([alias, target]) => [alias, FUNCTIONS[target]]))};
const ExtraFunctions = buildPlugin(FunctionPlugin, ENTRIES);

/**
 * Pure function. AVERAGEIFS through the engine's own criteria matching (the plugin behind SUMIFS), so its criteria
 * work exactly like SUMIFS / COUNTIFS.
 */
class AverageIfsPlugin extends HyperFormula.getFunctionPlugin("SUMIFS") {
  /** Pure function. @example =AVERAGEIFS(B1:B4, A1:A4, ">1") // mean of B where A > 1 */
  fn_AVERAGEIFS(ast, state) {
    const add = (a, b) => (a instanceof CellError ? a : b instanceof CellError ? b : [a[0] + b[0], a[1] + b[1]]);
    const single = (v) => (v instanceof CellError ? v : cellNumber(v) === undefined ? [0, 0] : [cellNumber(v), 1]);
    return this.runFunction(ast.args, state, this.metadata("AVERAGEIFS"), (values, ...criteria) => {
      const total = this.computeConditionalAggregationFunction(values, criteria, "AVERAGEIFS", [0, 0], add, single);
      if (total instanceof CellError) return total;
      return total[1] > 0 ? total[0] / total[1] : fail(ErrorType.DIV_BY_ZERO, "No numeric cells match the criteria.");
    });
  }
}
AverageIfsPlugin.implementedFunctions = {AVERAGEIFS: {method: "fn_AVERAGEIFS", parameters: [RANGE, RANGE, NOERROR], repeatLastArgs: 2}};

/**
 * Pure function. Names of every function this module registers (TEXT replaces the built-in one).
 *
 * @returns {string[]}
 *
 * @example extraFunctionNames().includes("XMATCH") // true
 */
export const extraFunctionNames = () => [...Object.keys(ExtraFunctions.implementedFunctions), ...Object.keys(AverageIfsPlugin.implementedFunctions)];

/**
 * Command. Register the extra functions with HyperFormula's global function registry (affects engines built afterwards).
 * Replaces the built-in TEXT. Safe to call more than once; a second call does nothing.
 *
 * @returns {void}
 *
 * @example registerExtraFunctions(); HyperFormula.buildFromArray([["=XMATCH(3, {1,2,3})"]]) // A1 = 3
 */
export function registerExtraFunctions() {
  if (HyperFormula.getFunctionPlugin("XMATCH") === ExtraFunctions) return;
  const registered = new Set(HyperFormula.getRegisteredFunctionNames("enGB"));
  for (const name of extraFunctionNames()) if (registered.has(name)) HyperFormula.unregisterFunction(name);
  for (const plugin of [ExtraFunctions, AverageIfsPlugin]) {
    const names = Object.keys(plugin.implementedFunctions);
    HyperFormula.registerFunctionPlugin(plugin, {enGB: Object.fromEntries(names.map((n) => [n, n]))});
  }
}
