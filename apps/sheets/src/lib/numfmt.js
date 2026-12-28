/**
 * Number formats: render a cell value with an Excel format code ("#,##0.00", "0%", "yyyy-mm-dd", '0;[Red]-0', ...).
 * The ssf package does the code rendering; this module adds section colours, width-aware General, overflow flags,
 * format classification, presets and the Increase/Decrease Decimal edit. Parsed codes are cached per code string.
 *
 * Dates are serials in the 1900 date system. Note: ssf keeps Excel's fake 1900-02-29 (serial 60), so serials below 61
 * render one day off from HyperFormula (nullDate 1899-12-30); from 1900-03-01 on both agree.
 */
import SSF from "ssf";

const GENERAL_MAX_CHARS = 11;  // Excel's General shows a number in at most 11 characters (sign not counted)
const MAX_FIXED_DECIMALS = 15;  // doubles hold about 15 significant digits; more decimals only show noise
const MAX_SCI_MANTISSA_DECIMALS = 5;  // General's widest scientific form is "1.23457E+11"
const MAX_DATE_SERIAL = 2958465;  // 9999-12-31, the last date Excel can show; later serials show hashes
const TEXT_SECTION_COUNT = 4;  // ssf renders text with the section count it uses for the 4-section (text) case

// Excel's 56-colour number-format palette: [Color1] .. [Color56]
const PALETTE = ("000000 ffffff ff0000 00ff00 0000ff ffff00 ff00ff 00ffff 800000 008000 000080 808000 800080 008080 c0c0c0 " +
  "808080 9999ff 993366 ffffcc ccffff 660066 ff8080 0066cc ccccff 000080 ff00ff ffff00 00ffff 800080 800000 008080 0000ff " +
  "00ccff ccffff ccffcc ffff99 99ccff ff99cc cc99ff ffcc99 3366ff 33cccc 99cc00 ffcc00 ff9900 ff6600 666699 969696 003366 " +
  "339966 003300 333300 993300 993366 333399 333333").split(" ").map(h => "#" + h);
const NAMED_COLORS = {black: 1, white: 2, red: 3, green: 4, blue: 5, yellow: 6, magenta: 7, cyan: 8};  // palette indices

const COLOR_TAG = /\[(black|white|red|green|blue|yellow|magenta|cyan|color\s*(\d+))\]/i;
const COND_TAG = /\[(=|<>|>=|<=|>|<)\s*(-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\]/i;
const ANY_COND = /\[[=<>]/;
// Section index for [positive, negative, zero] by the number of numeric sections (-1 = General), as ssf chooses
const NUMERIC_SECTIONS = [[-1, -1, -1], [0, 0, 0], [0, 1, 0], [0, 1, 2], [0, 1, 2]];

/**
 * Pure function. Hex colour of the first colour tag in a format section, or null.
 *
 * @param {string} section - One section of a format code
 * @returns {string | null}
 *
 * @example sectionColor("[Red]-0") // "#ff0000"
 * @example sectionColor("[Color10]0.00") // "#008000"
 * @example sectionColor("#,##0") // null
 */
export function sectionColor(section) {
  const m = COLOR_TAG.exec(section);
  if (!m) return null;
  const index = m[2] ? Number(m[2]) : NAMED_COLORS[m[1].toLowerCase()];
  return PALETTE[index - 1] ?? null;
}

/**
 * Pure function. Parse a section's condition tag ("[>100]") to {op, value}, or null.
 *
 * @example parseCondition("[>=100]0") // {op: ">=", value: 100}
 * @example parseCondition("0.00") // null
 */
function parseCondition(section) {
  const m = COND_TAG.exec(section);
  return m ? {op: m[1], value: Number(m[2])} : null;
}

/**
 * Pure function. Whether v satisfies a parsed condition (false for null).
 *
 * @example meets(150, {op: ">", value: 100}) // true
 * @example meets(5, null) // false
 */
function meets(v, cond) {
  if (!cond) return false;
  const t = cond.value;
  switch (cond.op) {
    case "=": return v === t;
    case "<>": return v !== t;
    case ">": return v > t;
    case "<": return v < t;
    case ">=": return v >= t;
    case "<=": return v <= t;
  }
}

/**
 * Pure function. Whether a section is just "General" (with optional colour/condition tags).
 *
 * @example isGeneralSection("[Red]General") // true
 * @example isGeneralSection("0.00") // false
 */
const isGeneralSection = section => /^general$/i.test(section.replace(/\[[^\]]*\]/g, "").trim());

/**
 * Pure function. Compile a format code: its sections (code, colour, General?, date?), the section indices used for
 * positive/negative/zero numbers, and the section for text. Mirrors ssf's section choice so colours match the text.
 *
 * @param {string} code
 * @returns {{sections: Array<{code: string, color: string|null, general: boolean, date: boolean}>, numeric: number[],
 *   numLen: number, conds: Array<{op: string, value: number}|null>|null, text: number}}
 *   numeric indices of -1 mean General; text index of -1 means show the string unchanged.
 *
 * @example compileFormat("0;[Red]-0").numeric // [0, 1, 0]
 * @example compileFormat("0;[Red]-0").sections[1].color // "#ff0000"
 */
export function compileFormat(code) {
  const parts = SSF._split(code);
  if (parts.length > 4) throw new Error(`Number format "${code}" has more than 4 sections`);
  const sections = parts.map(s => ({code: s, color: sectionColor(s), general: isGeneralSection(s), date: SSF.is_date(s)}));
  const last = parts.length - 1, hasText = parts[last].includes("@");
  const numLen = parts.length < 4 && hasText ? parts.length - 1 : parts.length;
  const numeric = NUMERIC_SECTIONS[numLen];
  const conds = ANY_COND.test(parts[numeric[0]] ?? "") || ANY_COND.test(parts[numeric[1]] ?? "")
    ? [parseCondition(parts[numeric[0]]), parseCondition(parts[numeric[1]])] : null;
  return {sections, numeric, numLen, conds, text: parts.length === 4 || hasText ? last : -1};
}

const compiled = new Map();  // code -> compileFormat(code); one entry per distinct code in use

/**
 * Near-pure function (memoises compileFormat in a module-level Map). Cached compiled format.
 *
 * @example getFormat("0.00").sections.length // 1
 */
function getFormat(code) {
  let f = compiled.get(code);
  if (!f) compiled.set(code, f = compileFormat(code));
  return f;
}

/**
 * Pure function. Index of the section ssf uses for number v (-1 = General).
 *
 * @example chooseSection(compileFormat("0;[Red]-0"), -5) // 1
 * @example chooseSection(compileFormat('[>100]"big";0'), 150) // 0
 */
function chooseSection(f, v) {
  const n = f.numeric;
  if (f.conds) {
    const [c1, c2] = f.conds;
    return meets(v, c1) ? n[0] : meets(v, c2) ? n[1] : n[c1 && c2 ? 2 : 1];
  }
  return v > 0 ? n[0] : v < 0 ? n[1] : n[2];
}

/**
 * Pure function. Strip trailing zeros (and a bare point) from a fixed-point number text.
 *
 * @example stripZeros("3.1400") // "3.14"
 * @example stripZeros("2.000") // "2"
 */
const stripZeros = t => t.includes(".") ? t.replace(/\.?0+$/, "") : t;

/**
 * Pure function. JS exponential text in Excel's General style: trimmed mantissa, at least 2 exponent digits.
 *
 * @example excelExp("1.20000e+11") // "1.2E+11"
 * @example excelExp("5e-7") // "5E-07"
 */
const excelExp = t => {
  const [mant, exp] = t.toUpperCase().split("E");
  return stripZeros(mant) + "E" + exp[0] + exp.slice(1).padStart(2, "0");
};

/**
 * Pure function. Excel General text for a number that fits in `width` characters: fewer decimals first, then
 * scientific with fewer mantissa digits. Overflow only when even "1E+11" style does not fit.
 *
 * @param {number} v
 * @param {number} width - Characters available
 * @returns {{text: string, overflow: boolean}}
 *
 * @example generalNumber(1 / 3, 11) // {text: "0.333333333", overflow: false}
 * @example generalNumber(1234.5678, 6) // {text: "1234.6", overflow: false}
 * @example generalNumber(123456789012, 8) // {text: "1.23E+11", overflow: false}
 * @example generalNumber(123456789, 3) // {text: "1E+08", overflow: true}
 */
export function generalNumber(v, width) {
  const full = SSF._general(v);
  if (full.length <= width) return {text: full, overflow: false};
  const w = Math.floor(width), exp = Math.floor(Math.log10(Math.abs(v)));
  const intChars = (v < 0 ? 1 : 0) + (exp >= 0 ? exp + 1 : 1);
  let fixed = null, sci = null;
  if (exp < GENERAL_MAX_CHARS && intChars <= w)
    for (let d = Math.min(Math.max(w - intChars - 1, 0), MAX_FIXED_DECIMALS); d >= 0 && !fixed; d--) {
      const t = stripZeros(v.toFixed(d));
      if (t.length <= w && Number(t) !== 0) fixed = t;
    }
  for (let m = MAX_SCI_MANTISSA_DECIMALS; m >= 0 && !sci; m--) {
    const t = excelExp(v.toExponential(m));
    if (t.length <= w) sci = t;
  }
  if (fixed && !(sci && sigDigits(sci) > sigDigits(fixed))) return {text: fixed, overflow: false};
  return sci ? {text: sci, overflow: false} : {text: excelExp(v.toExponential(0)), overflow: true};
}

/**
 * Pure function. Significant digits shown in a General number text (fixed or scientific).
 *
 * @example sigDigits("0.00012") // 2
 * @example sigDigits("1.23E+11") // 3
 */
const sigDigits = t => t.split("E")[0].replace(/[^\d]/g, "").replace(/^0+/, "").length;

/**
 * Near-pure function (fills the compiled-format cache). Display text and colour of a cell value under a format code.
 * Fixed-format numbers that do not fit `width` characters return overflow: true (the caller draws "#####");
 * General numbers shrink their decimals or go scientific instead. Booleans show TRUE/FALSE, errors their code.
 * An invalid format code returns the General text plus `error` (the message) so the caller can flag it.
 *
 * @param {number|string|boolean|null|{error: string}} value
 * @param {string} [numFmt] - Excel format code
 * @param {number} [width] - Characters that fit in the cell
 * @returns {{text: string, color: string|null, overflow: boolean, error?: string}}
 *
 * @example formatValue(1234.5, "#,##0.00") // {text: "1,234.50", color: null, overflow: false}
 * @example formatValue(-5, "0;[Red]-0") // {text: "-5", color: "#ff0000", overflow: false}
 * @example formatValue(45366, "yyyy-mm-dd") // {text: "2024-03-15", color: null, overflow: false}
 * @example formatValue(123456789012, "General", 11) // {text: "1.23457E+11", color: null, overflow: false}
 * @example formatValue(1234567, "#,##0", 5) // {text: "1,234,567", color: null, overflow: true}
 */
export function formatValue(value, numFmt = "General", width = Infinity) {
  if (value == null || value === "") return {text: "", color: null, overflow: false};
  if (typeof value === "boolean") return {text: value ? "TRUE" : "FALSE", color: null, overflow: false};
  if (typeof value === "object") return {text: String(value.error), color: null, overflow: false};
  try {
    return formatWith(getFormat(numFmt), value, width);
  } catch (e) {  // an invalid or unsupported code from the user or a file: report it, show the value plainly
    const plain = typeof value === "number" ? generalNumber(value, width) : {text: value, overflow: false};
    return {...plain, color: null, error: `Number format "${numFmt}": ${e.message ?? e}`};
  }
}

/**
 * Pure function. formatValue's core for a number or string under a compiled format.
 *
 * @example formatWith(compileFormat("0.0"), 2, Infinity) // {text: "2.0", color: null, overflow: false}
 */
function formatWith(f, value, width) {
  if (typeof value === "string") {
    if (f.text < 0) return {text: value, color: null, overflow: false};
    const s = f.sections[f.text];
    return {text: SSF._eval(s.code, value, {}, TEXT_SECTION_COUNT), color: s.color, overflow: false};
  }
  const i = chooseSection(f, value);
  if (i < 0) return {...generalNumber(value, width), color: null};
  const s = f.sections[i];
  if (s.general) return {...generalNumber(value < 0 && f.numLen > 1 ? -value : value, width), color: s.color};
  if (s.date && (value < 0 || value >= MAX_DATE_SERIAL + 1)) return {text: "", color: s.color, overflow: true};
  const text = value < 0 && f.numLen === 1 && !f.conds ? negate(SSF._eval(s.code, -value, {}, 1))
    : SSF._eval(s.code, value, {}, f.numLen);
  return {text, color: s.color, overflow: text.length > width};
}

/**
 * Pure function. Sign a one-section format's text for a negative number. ssf rounds negatives toward +infinity
 * (-0.5 under "0" gives "0"), so formatValue formats the magnitude and adds the sign; no sign when all digits are 0.
 *
 * @example negate("$3.00") // "-$3.00"
 * @example negate("0.000") // "0.000"
 */
const negate = text => /[1-9]/.test(text) ? "-" + text : text;

/**
 * Pure function. The section that classifies a code: the positive-number section without tags or quoted text.
 *
 * @example classBody('[Blue]"$"#,##0.00;[Red]-0') // "#,##0.00"
 */
const classBody = code => SSF._split(code)[0].replace(/"[^"]*"/g, "").replace(/\\./g, "")
  .replace(/\[(?![hms]+\])[^\]]*\]/gi, m => /^\[\$/.test(m) ? "$" : "");

/**
 * Pure function. Kind of a format code, from its positive section.
 *
 * @param {string} numFmt
 * @returns {'general'|'number'|'currency'|'accounting'|'percent'|'scientific'|'fraction'|'date'|'time'|'datetime'|'text'}
 *
 * @example formatKind("General") // "general"
 * @example formatKind('"$"#,##0.00') // "currency"
 * @example formatKind("yyyy-mm-dd hh:mm") // "datetime"
 * @example formatKind("[h]:mm:ss") // "time"
 * @example formatKind("# ?/?") // "fraction"
 */
export function formatKind(numFmt) {
  if (isGeneralSection(numFmt.split(";")[0])) return "general";
  const quoted = SSF._split(numFmt)[0];
  const body = classBody(numFmt);
  if (SSF.is_date(quoted)) {
    const t = body.replace(/_.|\*./g, "");
    const time = /[hs]|am\/pm|a\/p|\[m+\]/i.test(t);
    const date = /[yde]|mmm/i.test(t) || (/m/i.test(t) && !time);
    return date && time ? "datetime" : time ? "time" : "date";
  }
  if (/^\s*@\s*$/.test(body)) return "text";
  if (/\*./.test(body) && /[$€£¥]/.test(body + quoted)) return "accounting";
  if (/%/.test(body)) return "percent";
  if (/[eE][+-]/.test(body)) return "scientific";
  if (/[#0?]\s*\/\s*[#0?\d]/.test(body)) return "fraction";
  if (/[$€£¥]/.test(quoted)) return "currency";
  return "number";
}

/** Format presets for the toolbar dropdown. */
export const NUMBER_FORMATS = [
  {id: "general", label: "General", code: "General"},
  {id: "number", label: "Number", code: "#,##0.00"},
  {id: "integer", label: "Number, no decimals", code: "#,##0"},
  {id: "number-red", label: "Number, negative red", code: "#,##0.00;[Red]-#,##0.00"},
  {id: "number-paren-red", label: "Number, negative (red)", code: "#,##0.00_);[Red](#,##0.00)"},
  {id: "currency", label: "Currency", code: '"$"#,##0.00'},
  {id: "currency-red", label: "Currency, negative red", code: '"$"#,##0.00;[Red]-"$"#,##0.00'},
  {id: "accounting", label: "Accounting", code: '_("$"* #,##0.00_);_("$"* (#,##0.00);_("$"* "-"??_);_(@_)'},
  {id: "percent", label: "Percent", code: "0%"},
  {id: "percent2", label: "Percent, 2 decimals", code: "0.00%"},
  {id: "scientific", label: "Scientific", code: "0.00E+00"},
  {id: "fraction", label: "Fraction", code: "# ?/?"},
  {id: "short-date", label: "Short date", code: "m/d/yyyy"},
  {id: "iso-date", label: "ISO date", code: "yyyy-mm-dd"},
  {id: "long-date", label: "Long date", code: "dddd, mmmm d, yyyy"},
  {id: "time", label: "Time", code: "h:mm:ss AM/PM"},
  {id: "datetime", label: "Date-time", code: "yyyy-mm-dd hh:mm"},
  {id: "duration", label: "Duration", code: "[h]:mm:ss"},
  {id: "text", label: "Text", code: "@"},
];

/** Display format for a value by its HyperFormula detailed type (getCellValueDetailedType), when the cell has none. */
export const DEFAULT_FORMATS = {
  NUMBER_DATE: "yyyy-mm-dd",
  NUMBER_DATETIME: "yyyy-mm-dd hh:mm",
  NUMBER_TIME: "h:mm AM/PM",
  NUMBER_CURRENCY: '"$"#,##0.00',
  NUMBER_PERCENT: "0%",
};

/**
 * Pure function. Positions in a format section that are live format characters (not quoted, escaped, bracketed,
 * or the character after "_" / "*").
 *
 * @example livePositions('"a"0.0').join() // "3,4,5"
 */
function livePositions(section) {
  const live = [];
  for (let i = 0; i < section.length; i++) {
    const ch = section[i];
    if (ch === '"') i = section.indexOf('"', i + 1);
    else if (ch === "[") i = section.indexOf("]", i + 1);
    else if (ch === "\\" || ch === "_" || ch === "*") i++;
    else live.push(i);
    if (i < 0) break;  // unterminated quote/bracket: nothing live after it
  }
  return live;
}

/**
 * Pure function. One section with one more (step 1) or one fewer (step -1) decimal place. Sections without digit
 * placeholders, and date/time sections, come back unchanged.
 *
 * @example stepSection("#,##0", 1) // "#,##0.0"
 * @example stepSection("0.0%", -1) // "0%"
 * @example stepSection("0.00E+00", 1) // "0.000E+00"
 * @example stepSection('"-"??', 1) // '"-"???'
 */
function stepSection(section, step) {
  if (SSF.is_date(section) || isGeneralSection(section)) return section;
  const live = livePositions(section);
  const expAt = live.find(i => /e/i.test(section[i]) && /[+-]/.test(section[i + 1] ?? ""));
  const mant = live.filter(i => expAt === undefined || i < expAt);
  const digits = mant.filter(i => /[0#?]/.test(section[i]));
  if (!digits.length) return section;
  const at = (i, insert, cut = 0) => section.slice(0, i) + insert + section.slice(i + cut);
  const lastDigit = digits[digits.length - 1];
  if (digits.every(i => section[i] === "?") && !mant.some(i => section[i] === "."))  // accounting's zero dash
    return step > 0 ? at(lastDigit + 1, "?") : digits.length > 1 ? at(lastDigit, "", 1) : section;
  const dot = mant.find(i => section[i] === ".");
  if (step > 0) return dot === undefined ? at(lastDigit + 1, ".0") : at(Math.max(lastDigit, dot) + 1, "0");
  if (dot === undefined) return section;
  const decimals = digits.filter(i => i > dot);
  if (decimals.length > 1) return at(lastDigit, "", 1);
  return decimals.length ? at(dot, "", lastDigit - dot + 1) : at(dot, "", 1);
}

/**
 * Pure function. Excel's Increase/Decrease Decimal buttons: the code with |delta| more (delta > 0) or fewer decimal
 * places in every numeric section. General becomes "0.00..." with the decimals the sample value shows in General.
 *
 * @param {string} numFmt
 * @param {number} delta - +1 for Increase Decimal, -1 for Decrease
 * @param {number|string|boolean|null} [sampleValue] - The active cell's value (used for General)
 * @returns {string}
 *
 * @example adjustDecimals("General", -1, 3.14159) // "0.0000"
 * @example adjustDecimals("General", 1, 5) // "0.0"
 * @example adjustDecimals("#,##0.00", 1) // "#,##0.000"
 * @example adjustDecimals("0;[Red]-0", 1) // "0.0;[Red]-0.0"
 */
export function adjustDecimals(numFmt, delta, sampleValue) {
  if (isGeneralSection(numFmt)) {
    const shown = typeof sampleValue === "number" ? SSF._general(sampleValue) : "0";
    const [mant, exp] = shown.split("E");
    const decimals = Math.max(0, (mant.split(".")[1] ?? "").length + delta);
    return "0" + (decimals ? "." + "0".repeat(decimals) : "") + (exp === undefined ? "" : "E+00");
  }
  const sections = SSF._split(numFmt);
  for (let k = 0; k < Math.abs(delta); k++)
    for (let s = 0; s < sections.length; s++) sections[s] = stepSection(sections[s], Math.sign(delta));
  return sections.join(";");
}
