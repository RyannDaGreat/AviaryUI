/**
 * Conditional formatting: which format each cell gets from a sheet's CfRule list (doc.js).
 *
 * makeCfEvaluator(rules, ctx).at(r, c) runs for every visible cell each frame, so it is O(rules) per cell: the statistics
 * that rules need over their ranges (min, max, average, n-th largest, median, value counts) are computed once, lazily,
 * in one pass over a typed array, and cached until invalidate().
 *
 * Choices (documented for the lead): a blank cell never matches "Cell value" rules (Excel treats it as 0, which highlights
 * every empty cell under "< 5"; Google Sheets does not). Statistics count only numbers, as Excel's do. Values compare as
 * Excel does: numbers < text (case-insensitive) < FALSE < TRUE.
 */
import {parseRange, inRange} from "./addr.js";
import {ICON_COUNTS} from "./cf-icons.js";

export const CF_TYPES = ["cellIs", "textContains", "top10", "aboveAverage", "duplicate", "blank", "formula", "colorScale", "dataBar", "iconSet"];
export const CF_OPERATORS = ["gt", "lt", "gte", "lte", "eq", "neq", "between", "notBetween"];
export const OPERATOR_TEXT = {gt: ">", lt: "<", gte: "≥", lte: "≤", eq: "=", neq: "≠", between: "between", notBetween: "not between"};
export const ICON_SETS = Object.keys(ICON_COUNTS);

/** Excel's default colours: three-colour scale red, yellow, green; two-colour white to green; data bar blue. */
export const DEFAULT_SCALE3 = ["#f8696b", "#ffeb84", "#63be7b"];
export const DEFAULT_SCALE2 = ["#fcfcff", "#63be7b"];
export const DEFAULT_BAR = "#638ec6";
export const NEGATIVE_BAR = "#e05a4f";  // a negative value's bar (Excel's default draws negatives red)

/** The highlight formats offered by name; the first is the default of a new highlight rule. */
export const CF_PRESETS = [
  {label: "Light red fill with dark red text", style: {fill: "#ffc7ce", color: "#9c0006"}},
  {label: "Yellow fill with dark yellow text", style: {fill: "#ffeb9c", color: "#9c5700"}},
  {label: "Green fill with dark green text", style: {fill: "#c6efce", color: "#006100"}},
  {label: "Light red fill", style: {fill: "#ffc7ce"}},
  {label: "Red text", style: {color: "#9c0006"}},
  {label: "Bold text", style: {bold: true}},
];

const LUT_STEPS = 257;  // colour-scale fills per rule: finer than the eye separates neighbouring cell fills; odd, so the middle entry is exactly the mid colour
const ICON_SPLITS = {3: [33, 67], 4: [25, 50, 75], 5: [20, 40, 60, 80]};  // Excel's default icon thresholds, percent of min..max
const MEDIAN = 0.5;  // a three-colour scale's midpoint is the 50th percentile, as Excel's default
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Pure function. Whether a computed value is blank: empty, null, or only spaces (Excel's "blanks" rule trims).
 *
 * @param {*} v
 * @returns {boolean}
 *
 * @example isBlank(null) // true
 * @example isBlank("  ") // true
 * @example isBlank(0) // false
 */
export const isBlank = v => v == null || (typeof v === "string" && v.trim() === "");

/**
 * Pure function. Whether a computed value is a formula error ({error}).
 *
 * @param {*} v
 * @returns {boolean}
 *
 * @example isError({error: "#DIV/0!"}) // true
 * @example isError("x") // false
 */
export const isError = v => v !== null && typeof v === "object" && "error" in v;

/**
 * Pure function. An operand as the dialogs store it: a number when the text is numeric, else the text ("=..." is a formula).
 *
 * @param {string|number} text
 * @returns {number|string}
 *
 * @example operandFromText("100") // 100
 * @example operandFromText(" 2.5e3 ") // 2500
 * @example operandFromText("=B1*2") // "=B1*2"
 * @example operandFromText("apple") // "apple"
 */
export function operandFromText(text) {
  if (typeof text === "number") return text;
  const n = Number(text);
  return text.trim() !== "" && Number.isFinite(n) ? n : text;
}

/**
 * Pure function. Excel's order of two values: -1, 0 or 1. Numbers < text (case-insensitive) < FALSE < TRUE.
 *
 * @param {number|string|boolean} a
 * @param {number|string|boolean} b
 * @returns {number}
 *
 * @example compareValues(2, 10) // -1
 * @example compareValues("Apple", "apple") // 0
 * @example compareValues(999, "a") // -1
 */
export function compareValues(a, b) {
  const rank = v => typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2;
  if (rank(a) !== rank(b)) return Math.sign(rank(a) - rank(b));
  if (typeof a === "string") { a = a.toLowerCase(); b = b.toLowerCase(); }
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Pure function. Whether `v` satisfies `operator` against operands a (and b for between / notBetween).
 *
 * @param {string} operator - One of CF_OPERATORS
 * @param {number|string|boolean} v
 * @param {number|string|boolean} a
 * @param {number|string|boolean} [b]
 * @returns {boolean}
 *
 * @example testOperator("gt", 150, 100) // true
 * @example testOperator("between", 5, 10, 1) // true (either operand order)
 * @example testOperator("notBetween", 5, 1, 10) // false
 * @example testOperator("eq", "YES", "yes") // true
 */
export function testOperator(operator, v, a, b) {
  const d = compareValues(v, a);
  switch (operator) {
    case "gt": return d > 0;
    case "lt": return d < 0;
    case "gte": return d >= 0;
    case "lte": return d <= 0;
    case "eq": return d === 0;
    case "neq": return d !== 0;
    case "between": case "notBetween": {
      const [lo, hi] = compareValues(a, b) <= 0 ? [a, b] : [b, a];
      const inside = compareValues(v, lo) >= 0 && compareValues(v, hi) <= 0;
      return operator === "between" ? inside : !inside;
    }
  }
  throw new Error(`Unknown operator "${operator}"`);
}

/**
 * Pure function (in-place). Rearranges `a` so a[k] is the k-th smallest value (0-based) and returns it; values before k
 * are <= it, values after are >= it. Average O(n) (Hoare partition, median-of-three pivot).
 *
 * @param {Float64Array} a - Reordered in place
 * @param {number} k
 * @returns {number}
 *
 * @example quickselect(Float64Array.of(9, 1, 8, 2, 7), 1) // 2
 * @example quickselect(Float64Array.of(5, 5, 5, 1), 3) // 5
 */
export function quickselect(a, k) {
  let lo = 0, hi = a.length - 1;
  while (hi > lo) {
    const x = a[lo], y = a[(lo + hi) >> 1], z = a[hi];
    const pivot = x < y ? (y < z ? y : x < z ? z : x) : (x < z ? x : y < z ? z : y);
    let i = lo, j = hi;
    while (i <= j) {
      while (a[i] < pivot) i++;
      while (a[j] > pivot) j--;
      if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else break;  // a[j+1 .. i-1] all equal the pivot
  }
  return a[k];
}

/**
 * Pure function. Excel's PERCENTILE.INC of numbers (interpolates between neighbours). Copies, so `nums` is unchanged.
 *
 * @param {Float64Array} nums - At least one number
 * @param {number} p - 0..1
 * @returns {number}
 *
 * @example percentile(Float64Array.of(1, 2, 3, 4), 0.5) // 2.5
 * @example percentile(Float64Array.of(7, 1, 3), 0.5) // 3
 */
export function percentile(nums, p) {
  const a = nums.slice(), h = (a.length - 1) * p, k = Math.floor(h);
  const low = quickselect(a, k);
  if (h === k) return low;
  let high = Infinity;
  for (let i = k + 1; i < a.length; i++) if (a[i] < high) high = a[i];  // after quickselect, everything past k is >= low
  return low + (h - k) * (high - low);
}

/**
 * Pure function. The k-th largest number (k = 1 is the largest); k past the count gives the smallest. Copies `nums`.
 *
 * @param {Float64Array} nums - At least one number
 * @param {number} k
 * @returns {number}
 *
 * @example nthLargest(Float64Array.of(4, 9, 1, 7), 2) // 7
 * @example nthLargest(Float64Array.of(4, 9), 10) // 4
 */
export const nthLargest = (nums, k) => quickselect(nums.slice(), Math.max(0, nums.length - Math.max(1, k)));

/**
 * Pure function. The k-th smallest number (k = 1 is the smallest); k past the count gives the largest. Copies `nums`.
 *
 * @param {Float64Array} nums - At least one number
 * @param {number} k
 * @returns {number}
 *
 * @example nthSmallest(Float64Array.of(4, 9, 1, 7), 2) // 4
 * @example nthSmallest(Float64Array.of(4, 9), 10) // 9
 */
export const nthSmallest = (nums, k) => quickselect(nums.slice(), Math.min(nums.length, Math.max(1, k)) - 1);

/**
 * Pure function. Ranges clipped to the used size of a sheet (rows x cols from A1); ranges wholly outside are dropped.
 *
 * @param {Array<{r1: number, c1: number, r2: number, c2: number}>} ranges
 * @param {{rows: number, cols: number}} extent
 * @returns {Array<{r1: number, c1: number, r2: number, c2: number}>}
 *
 * @example clipRanges([{r1: 0, c1: 0, r2: 1048575, c2: 0}], {rows: 40, cols: 5}) // [{r1: 0, c1: 0, r2: 39, c2: 0}]
 * @example clipRanges([{r1: 50, c1: 0, r2: 60, c2: 0}], {rows: 40, cols: 5}) // []
 */
export const clipRanges = (ranges, {rows, cols}) =>
  ranges.map(g => ({...g, r2: Math.min(g.r2, rows - 1), c2: Math.min(g.c2, cols - 1)})).filter(g => g.r1 <= g.r2 && g.c1 <= g.c2);

/**
 * Near-pure function (calls the caller's `value` reader). One pass over the cells of `ranges`: their numbers in a typed
 * array, with count, min, max and sum. Other values (text, booleans, blanks, errors) are skipped, as in Excel's statistics.
 *
 * @param {Array<{r1: number, c1: number, r2: number, c2: number}>} ranges
 * @param {(r: number, c: number) => *} value
 * @returns {{nums: Float64Array, count: number, min: number, max: number, sum: number}}
 *
 * @example numberStats([{r1: 0, c1: 0, r2: 2, c2: 0}], r => [3, "x", 5][r]) // {nums: Float64Array [3, 5], count: 2, min: 3, max: 5, sum: 8}
 */
export function numberStats(ranges, value) {
  const nums = new Float64Array(ranges.reduce((n, g) => n + (g.r2 - g.r1 + 1) * (g.c2 - g.c1 + 1), 0));
  let count = 0, min = Infinity, max = -Infinity, sum = 0;
  for (const {r1, c1, r2, c2} of ranges) for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
    const v = value(r, c);
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    nums[count++] = v;
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return {nums: nums.subarray(0, count), count, min, max, sum};
}

/**
 * Pure function. The key under which `duplicate` rules count a value: numbers by value, text case-insensitively, booleans
 * apart from both; null for blanks and errors (never counted).
 *
 * @param {*} v
 * @returns {number|string|null}
 *
 * @example valueKey(3) // 3
 * @example valueKey("Apple") // "sapple"
 * @example valueKey(true) // "btrue"
 * @example valueKey(null) // null
 */
export function valueKey(v) {
  if (isBlank(v) || isError(v)) return null;
  return typeof v === "number" ? v : typeof v === "string" ? "s" + v.toLowerCase() : "b" + v;
}

/**
 * Near-pure function (calls the caller's `value` reader). How often each value key occurs in `ranges`.
 *
 * @param {Array<{r1: number, c1: number, r2: number, c2: number}>} ranges
 * @param {(r: number, c: number) => *} value
 * @returns {Map<number|string, number>}
 *
 * @example valueCounts([{r1: 0, c1: 0, r2: 2, c2: 0}], r => ["a", "A", 1][r]) // Map {"sa" => 2, 1 => 1}
 */
export function valueCounts(ranges, value) {
  const counts = new Map();
  for (const {r1, c1, r2, c2} of ranges) for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
    const key = valueKey(value(r, c));
    if (key !== null) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * Pure function. OKLab [L, a, b] of a "#rrggbb" colour (perceptual space: even steps look even).
 *
 * @param {string} hex
 * @returns {[number, number, number]}
 *
 * @example hexToOklab("#ffffff") // [1, 0, 0] (to rounding)
 */
export function hexToOklab(hex) {
  const lin = i => { const u = parseInt(hex.slice(i, i + 2), 16) / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; };
  const r = lin(1), g = lin(3), b = lin(5);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}

/**
 * Pure function. "#rrggbb" of an OKLab colour, clamped to the sRGB gamut (a mix of two sRGB colours can fall just outside).
 *
 * @param {[number, number, number]} lab
 * @returns {string}
 *
 * @example oklabToHex([1, 0, 0]) // "#ffffff"
 */
export function oklabToHex([L, A, B]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.2914855480 * B) ** 3;
  const channel = x => {
    const u = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, u)) * 255).toString(16).padStart(2, "0");
  };
  return "#" + channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) + channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)
    + channel(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
}

/**
 * Pure function. Colour at t (0..1) along evenly spaced stops, interpolated in OKLab.
 *
 * @param {string[]} colors - Two or more "#rrggbb"
 * @param {number} t
 * @returns {string}
 *
 * @example mixColors(["#000000", "#ffffff"], 0) // "#000000"
 * @example mixColors(["#f8696b", "#ffeb84", "#63be7b"], 0.5) // "#ffeb84"
 */
export function mixColors(colors, t) {
  const span = colors.length - 1, i = Math.min(span - 1, Math.floor(t * span)), u = t * span - i;
  const a = hexToOklab(colors[i]), b = hexToOklab(colors[i + 1]);
  return oklabToHex(a.map((x, j) => x + (b[j] - x) * u));
}

/**
 * Pure function. LUT_STEPS fills from the first colour to the last, so each cell picks one instead of mixing per frame.
 *
 * @param {string[]} colors
 * @returns {string[]}
 *
 * @example colorLut(["#000000", "#ffffff"]).length // 257
 * @example colorLut(["#000000", "#ffffff"])[256] // "#ffffff"
 */
export const colorLut = colors => Array.from({length: LUT_STEPS}, (_, i) => mixColors(colors, i / (LUT_STEPS - 1)));

/**
 * Pure function. A rule's problem as a sentence for the dialog, or null when the rule is complete and valid.
 *
 * @param {import('./doc.js').CfRule} rule
 * @returns {string|null}
 *
 * @example validateCfRule({id: "a", ranges: ["A1:A9"], type: "cellIs", operator: "gt", values: [5], style: {}}) // null
 * @example validateCfRule({id: "a", ranges: ["A1:A9"], type: "cellIs", operator: "between", values: [5]}) // "Enter both values"
 * @example validateCfRule({id: "a", ranges: ["Z0"], type: "blank"}) // 'Range "Z0" is not a cell range'
 */
export function validateCfRule(rule) {
  if (!rule.ranges?.length) return "Enter a range";
  const bad = rule.ranges.find(text => !parseRange(text));
  if (bad !== undefined) return `Range "${bad}" is not a cell range`;
  const filled = v => v !== undefined && v !== null && v !== "";
  switch (rule.type) {
    case "cellIs":
      if (!CF_OPERATORS.includes(rule.operator)) return "Choose a comparison";
      if (rule.operator === "between" || rule.operator === "notBetween") return filled(rule.values?.[0]) && filled(rule.values?.[1]) ? null : "Enter both values";
      return filled(rule.values?.[0]) ? null : "Enter a value";
    case "textContains": return filled(rule.text) ? null : "Enter the text to find";
    case "top10": return Number.isFinite(rule.rank) && rule.rank > 0 ? null : "Enter how many (more than 0)";
    case "formula": return /^=./.test(rule.formula ?? "") ? null : "Enter a formula starting with =";
    case "colorScale": return (rule.colors?.length === 2 || rule.colors?.length === 3) && rule.colors.every(c => HEX.test(c)) ? null : "A colour scale needs 2 or 3 colours";
    case "dataBar": return !rule.colors?.length || HEX.test(rule.colors[0]) ? null : "Choose a bar colour";
    case "iconSet": return ICON_COUNTS[rule.icons] ? null : "Choose an icon set";
    case "aboveAverage": case "duplicate": case "blank": return null;
  }
  return `Unknown rule type "${rule.type}"`;
}

/**
 * Pure function. A short description of a rule for the rule list.
 *
 * @param {import('./doc.js').CfRule} rule
 * @returns {string}
 *
 * @example describeRule({type: "cellIs", operator: "gt", values: [100]}) // "Cell value > 100"
 * @example describeRule({type: "cellIs", operator: "between", values: [1, 10]}) // "Cell value between 1 and 10"
 * @example describeRule({type: "top10", rank: 10, percent: true, bottom: true}) // "Bottom 10%"
 * @example describeRule({type: "iconSet", icons: "traffic3"}) // "Icon set: traffic3"
 */
export function describeRule(rule) {
  const values = rule.values ?? [];
  switch (rule.type) {
    case "cellIs": return `Cell value ${OPERATOR_TEXT[rule.operator] ?? "?"} ${values[0] ?? ""}${/etween/.test(rule.operator) ? ` and ${values[1] ?? ""}` : ""}`;
    case "textContains": return `Text contains "${rule.text ?? ""}"`;
    case "top10": return `${rule.bottom ? "Bottom" : "Top"} ${rule.rank ?? ""}${rule.percent ? "%" : ""}`;
    case "aboveAverage": return rule.below ? "Below average" : "Above average";
    case "duplicate": return rule.unique ? "Unique values" : "Duplicate values";
    case "blank": return rule.not ? "Cells with a value" : "Blank cells";
    case "formula": return `Formula ${rule.formula ?? ""}`;
    case "colorScale": return `Colour scale, ${rule.colors?.length ?? 0} colours`;
    case "dataBar": return "Data bar";
    case "iconSet": return `Icon set: ${rule.icons}`;
  }
  return rule.type;
}

/**
 * Near-pure function (random id). A new rule of `type` on `range` with sensible defaults.
 *
 * @param {string} type - One of CF_TYPES
 * @param {string} range - A1 text, e.g. "B2:B40"
 * @returns {import('./doc.js').CfRule}
 *
 * @example newCfRule("cellIs", "B2:B9") // {id: "cf-k3j9x0a1", ranges: ["B2:B9"], type: "cellIs", operator: "gt", values: [0], style: {fill: "#ffc7ce", color: "#9c0006"}}
 * @example newCfRule("colorScale", "C:C").colors // ["#f8696b", "#ffeb84", "#63be7b"]
 */
export function newCfRule(type, range) {
  const id = "cf-" + Math.random().toString(36).slice(2, 10);  // not crypto.randomUUID: it is missing on plain-http LAN pages
  const base = {id, ranges: [range], type};
  const style = {...CF_PRESETS[0].style};
  switch (type) {
    case "cellIs": return {...base, operator: "gt", values: [0], style};
    case "textContains": return {...base, text: "", style};
    case "top10": return {...base, rank: 10, percent: false, bottom: false, style};
    case "aboveAverage": return {...base, below: false, style};
    case "duplicate": return {...base, unique: false, style};
    case "blank": return {...base, not: false, style};
    case "formula": return {...base, formula: "", style};
    case "colorScale": return {...base, colors: [...DEFAULT_SCALE3]};
    case "dataBar": return {...base, colors: [DEFAULT_BAR]};
    case "iconSet": return {...base, icons: "arrows3", reverse: false};
  }
  throw new Error(`Unknown rule type "${type}"`);
}

/**
 * Pure function. Whether a formula result counts as true: TRUE or a non-zero number (as Excel's formula rules).
 *
 * @param {*} v
 * @returns {boolean}
 *
 * @example truthy(true) // true
 * @example truthy(2) // true
 * @example truthy("TRUE") // false
 */
export const truthy = v => v === true || (typeof v === "number" && v !== 0);

/**
 * Command. An evaluator over a sheet's rules. Statistics are computed on first use and kept until invalidate() (call it
 * after any edit of the cells in the rules' ranges, or of the values they depend on). Throws on an invalid rule, naming it.
 *
 * at(r, c) returns the merged result of every rule covering the cell, in array order (later style keys win; the last
 * data bar and icon win), or null:
 *   {style?: Partial<Style>, dataBar?: {from, to, color, negative}, icon?: {set, index, count}, hideValue?: boolean}
 * dataBar.from/to are fractions 0..1 of the cell width: with negatives the axis sits at the zero point and a negative bar
 * runs from its value to the axis (negative: true, color NEGATIVE_BAR). icon.index 0 is the lowest band (reverse flips).
 *
 * @param {import('./doc.js').CfRule[]} rules
 * @param {{value: (r: number, c: number) => *, evalFormula: (formula: string, dRow: number, dCol: number) => *,
 *   extent?: () => {rows: number, cols: number}}} ctx
 *   value: the computed cell value. evalFormula: a rule formula evaluated as if written dRow rows and dCol columns from the
 *   top-left of the rule's first range (the app shifts relative references). extent (optional): the used size of the
 *   sheet; whole-column ranges ("A:A") are clipped to it so their statistics do not walk a million empty rows.
 * @returns {{at: (r: number, c: number) => (Object|null), invalidate: () => void}}
 *
 * @example makeCfEvaluator([{id: "a", ranges: ["A1:A3"], type: "cellIs", operator: "gt", values: [1], style: {bold: true}}], ctx).at(1, 0) // {style: {bold: true}} when A2 is 2
 */
export function makeCfEvaluator(rules, ctx) {
  const entries = rules.map(rule => {
    const problem = validateCfRule(rule);
    if (problem) throw new Error(`Conditional format ${rule.id}: ${problem}`);
    const ranges = rule.ranges.map(text => parseRange(text));
    return {rule, ranges, origin: {r: ranges[0].r1, c: ranges[0].c1}, lut: rule.type === "colorScale" ? colorLut(rule.colors) : null, cache: {}};
  });

  /** Query. The rule's ranges clipped to the used sheet size (when ctx.extent is given). */
  const statRanges = e => ctx.extent ? clipRanges(e.ranges, ctx.extent()) : e.ranges;
  /** Query. Number statistics of the rule's ranges, cached. */
  const stats = e => e.cache.stats ??= numberStats(statRanges(e), ctx.value);
  /** Query. A cellIs operand: a formula is evaluated for this cell. */
  const operand = (e, x, r, c) => typeof x === "string" && x.startsWith("=") ? ctx.evalFormula(x, r - e.origin.r, c - e.origin.c) : operandFromText(x);

  /**
   * Query (reads the cells through ctx, fills the rule's cache). One rule's result for cell (r, c) whose value is v.
   *
   * @param {Object} e - Entry: {rule, ranges, origin, lut, cache}
   * @param {*} v - The cell's computed value
   * @param {number} r
   * @param {number} c
   * @returns {Object|null} - {style} | {dataBar, hideValue} | {icon, hideValue} | null
   *
   * @example evaluate(entryOf({type: "aboveAverage", style: {bold: true}}), 9, 0, 0) // {style: {bold: true}} when 9 is above the average
   */
  function evaluate(e, v, r, c) {
    const {rule} = e, hit = {style: rule.style ?? {}};
    switch (rule.type) {
      case "cellIs": {
        if (isBlank(v) || isError(v)) return null;
        const a = operand(e, rule.values[0], r, c), b = /etween/.test(rule.operator) ? operand(e, rule.values[1], r, c) : undefined;
        if (isError(a) || isError(b) || isBlank(a)) return null;
        return testOperator(rule.operator, v, a, b) ? hit : null;
      }
      case "textContains": return !isBlank(v) && !isError(v) && String(v).toLowerCase().includes(rule.text.toLowerCase()) ? hit : null;
      case "blank": return isBlank(v) !== !!rule.not ? hit : null;
      case "formula": return truthy(ctx.evalFormula(rule.formula, r - e.origin.r, c - e.origin.c)) ? hit : null;
      case "duplicate": {
        const key = valueKey(v);
        if (key === null) return null;
        const n = (e.cache.counts ??= valueCounts(statRanges(e), ctx.value)).get(key);
        return (n > 1) !== !!rule.unique ? hit : null;
      }
    }
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    const s = stats(e);
    switch (rule.type) {
      case "top10": {
        const k = rule.percent ? Math.max(1, Math.floor(s.count * rule.rank / 100)) : rule.rank;
        const edge = e.cache.edge ??= rule.bottom ? nthSmallest(s.nums, k) : nthLargest(s.nums, k);  // ties at the edge are included, as in Excel
        return (rule.bottom ? v <= edge : v >= edge) ? hit : null;
      }
      case "aboveAverage": return (rule.below ? v < s.sum / s.count : v > s.sum / s.count) ? hit : null;
      case "colorScale": {
        let t = 0.5;  // all values equal: the middle of the scale
        if (s.max > s.min) {
          if (rule.colors.length === 2) t = (v - s.min) / (s.max - s.min);
          else {
            const mid = e.cache.mid ??= percentile(s.nums, MEDIAN);
            t = v <= mid ? (mid > s.min ? (v - s.min) / (mid - s.min) / 2 : 0.5) : (s.max > mid ? 0.5 + (v - mid) / (s.max - mid) / 2 : 0.5);
          }
        }
        return {style: {fill: e.lut[Math.round(t * (LUT_STEPS - 1))]}};
      }
      case "dataBar": {
        const lo = Math.min(0, s.min), span = Math.max(0, s.max) - lo, axis = span ? Math.abs(lo) / span : 0, end = span ? (v - lo) / span : 0;
        const negative = v < 0;
        return {dataBar: {from: negative ? end : axis, to: negative ? axis : end, color: negative ? NEGATIVE_BAR : rule.colors?.[0] ?? DEFAULT_BAR, negative},
          hideValue: rule.showValue === false};
      }
      case "iconSet": {
        const count = ICON_COUNTS[rule.icons];
        const edges = e.cache.iconEdges ??= ICON_SPLITS[count].map(p => s.min + (s.max - s.min) * p / 100);
        let band = 0;
        while (band < edges.length && v >= edges[band]) band++;
        return {icon: {set: rule.icons, index: rule.reverse ? count - 1 - band : band, count}, hideValue: rule.showValue === false};
      }
    }
  }

  return {
    /** Query (fills the caches on first use). The merged result for cell (r, c), or null when no rule applies. */
    at(r, c) {
      let out = null, v, read = false;
      for (const e of entries) {
        let covered = false;
        for (const g of e.ranges) if (inRange(g, r, c)) { covered = true; break; }
        if (!covered) continue;
        if (!read) { v = ctx.value(r, c); read = true; }
        const hit = evaluate(e, v, r, c);
        if (!hit) continue;
        out ??= {};
        if (hit.style) out.style = {...out.style, ...hit.style};
        if (hit.dataBar) out.dataBar = hit.dataBar;
        if (hit.icon) out.icon = hit.icon;
        if (hit.hideValue) out.hideValue = true;
      }
      return out;
    },
    /** Command. Drops every cached statistic; the next at() recomputes what it needs. */
    invalidate() { for (const e of entries) e.cache = {}; },
  };
}
