/**
 * Typed cell entries: what the text a user types into a cell becomes (number, date serial, boolean, formula, text) and
 * the number format Excel would give it ("12%" -> 0.12 with "0%"). Dates are serials in the 1900 date system counted
 * from 1899-12-30, as HyperFormula's default nullDate does (serial 45366 = 2024-03-15).
 */

const SECONDS_PER_DAY = 86400;
const EPOCH_DAYS = daysFromCivil(1899, 12, 30);  // serial 0
const TWO_DIGIT_YEAR_PIVOT = 30;  // Excel: typed years 00-29 mean 2000-2029, 30-99 mean 1930-1999
const SIGNIFICANT_DIGITS = 15;  // Excel keeps 15 significant digits; rounding there hides float noise like 0.011000000000000001
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/**
 * Pure function. Days since 1970-01-01 of a proleptic Gregorian date (Howard Hinnant's days_from_civil).
 *
 * @example daysFromCivil(1970, 1, 1) // 0
 * @example daysFromCivil(2000, 3, 1) // 11017
 */
function daysFromCivil(y, m, d) {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400), yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}

/**
 * Pure function. Date serial of a calendar date. Months and days past their range roll over (month 13 = January of
 * the next year, day 32 = the next month), like Excel's DATE.
 *
 * @param {number} y - Year
 * @param {number} m - Month 1-12
 * @param {number} d - Day of month
 * @returns {number}
 *
 * @example dateToSerial(2024, 3, 15) // 45366
 * @example dateToSerial(1900, 3, 1) // 61
 * @example dateToSerial(2023, 14, 1) // 45323 (2024-02-01)
 */
export function dateToSerial(y, m, d) {
  y += Math.floor((m - 1) / 12);
  m = (((m - 1) % 12) + 12) % 12 + 1;
  return daysFromCivil(y, m, d) - EPOCH_DAYS;
}

/**
 * Pure function. Calendar date and clock time of a serial, to the nearest second.
 *
 * @param {number} serial
 * @returns {{y: number, m: number, d: number, H: number, M: number, S: number}}
 *
 * @example serialToDate(45366) // {y: 2024, m: 3, d: 15, H: 0, M: 0, S: 0}
 * @example serialToDate(45366.75) // {y: 2024, m: 3, d: 15, H: 18, M: 0, S: 0}
 */
export function serialToDate(serial) {
  let day = Math.floor(serial), secs = Math.round((serial - day) * SECONDS_PER_DAY);
  if (secs === SECONDS_PER_DAY) day++, secs = 0;
  const z = day + EPOCH_DAYS + 719468, era = Math.floor(z / 146097), doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)), mp = Math.floor((5 * doy + 2) / 153);
  const m = mp < 10 ? mp + 3 : mp - 9;
  return {y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d: doy - Math.floor((153 * mp + 2) / 5) + 1,
    H: Math.floor(secs / 3600), M: Math.floor(secs / 60) % 60, S: secs % 60};
}

/**
 * Pure function. Days in a month.
 *
 * @example daysInMonth(2024, 2) // 29
 * @example daysInMonth(2023, 2) // 28
 */
export const daysInMonth = (y, m) => dateToSerial(y, m + 1, 1) - dateToSerial(y, m, 1);

/**
 * Pure function. Round to Excel's 15 significant digits.
 *
 * @example round15(1.1 / 100) // 0.011
 */
const round15 = x => Number(x.toPrecision(SIGNIFICANT_DIGITS));

/**
 * Pure function. Month number (1-12) of an English month name or 3-letter abbreviation (any case), and whether it is
 * the full name; null when not a month.
 *
 * @example monthOf("Mar") // {m: 3, long: false}
 * @example monthOf("SEPTEMBER") // {m: 9, long: true}
 * @example monthOf("Sept") // {m: 9, long: false}
 * @example monthOf("Ma") // null
 */
function monthOf(word) {
  const w = word.toLowerCase().replace(/\.$/, "");
  const full = MONTHS.indexOf(w);
  if (full >= 0) return {m: full + 1, long: w.length > 3};
  const short = MONTHS.findIndex(name => w.length >= 3 && name.startsWith(w));
  return short >= 0 ? {m: short + 1, long: false} : null;
}

/**
 * Pure function. Four-digit year of a typed year (2-digit years pivot at 30, as Excel).
 *
 * @example fullYear("24") // 2024
 * @example fullYear("85") // 1985
 * @example fullYear("2024") // 2024
 */
const fullYear = text => text.length > 2 ? Number(text) : Number(text) + (Number(text) < TWO_DIGIT_YEAR_PIVOT ? 2000 : 1900);

/**
 * Pure function. Parse a typed number: signs, parentheses for negatives, "$", thousands commas, decimals, exponent,
 * trailing "%". Returns the value and the format Excel would apply, or null.
 *
 * @param {string} s - Trimmed text
 * @returns {{raw: number, numFmt?: string} | null}
 *
 * @example parseNumber("1,234") // {raw: 1234, numFmt: "#,##0"}
 * @example parseNumber("$3.50") // {raw: 3.5, numFmt: '"$"#,##0.00'}
 * @example parseNumber("12.5%") // {raw: 0.125, numFmt: "0.0%"}
 * @example parseNumber("(100)") // {raw: -100}
 * @example parseNumber("abc") // null
 */
export function parseNumber(s) {
  const m = /^(\()?([+-])?(\$)?([+-])?(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?(%)?(\))?$/.exec(s);
  if (!m) return null;
  const [, open, sign1, dollar, sign2, int, frac, exp, pct, close] = m;
  if (!int && !frac || Boolean(open) !== Boolean(close) || (sign1 && sign2) || (open && (sign1 || sign2))) return null;
  if (exp !== undefined && (dollar || pct || int.includes(","))) return null;
  const negative = open || sign1 === "-" || sign2 === "-";
  let raw = Number(int.replace(/,/g, "") + "." + (frac ?? "") + (exp !== undefined ? "e" + exp : "")) * (negative ? -1 : 1) || 0;
  if (pct) raw = round15(raw / 100);
  const decimals = frac ? frac.length : 0, places = decimals ? "." + "0".repeat(decimals) : "";
  if (pct) return {raw, numFmt: "0" + places + "%"};
  if (dollar) return {raw, numFmt: '"$"#,##0' + (decimals ? ".00" : "")};
  if (exp !== undefined) return {raw, numFmt: "0.00E+00"};
  if (int.includes(",")) return {raw, numFmt: "#,##0" + (decimals ? ".00" : "")};
  return {raw};
}

/**
 * Pure function. Parse a typed time of day ("9:30", "9:30 PM", "13:45:10", "9 pm", "25:30") to a day fraction and
 * its format, or null. Hours of 24 or more give a duration ("[h]:mm").
 *
 * @param {string} s - Trimmed text
 * @returns {{raw: number, numFmt: string} | null}
 *
 * @example parseTime("9:30") // {raw: 0.3958333333333333, numFmt: "h:mm"}
 * @example parseTime("6 PM") // {raw: 0.75, numFmt: "h:mm AM/PM"}
 * @example parseTime("13:45:10").numFmt // "h:mm:ss"
 * @example parseTime("9:75") // null
 */
export function parseTime(s) {
  const m = /^(\d{1,2})(?::(\d{2})(?::(\d{2}(?:\.\d+)?))?)?\s*([ap]\.?m?\.?)?$/i.exec(s);
  if (!m || (m[2] === undefined && !m[4])) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0), sec = Number(m[3] ?? 0), ampm = m[4]?.[0].toLowerCase();
  if (min >= 60 || sec >= 60 || (ampm && h > 12)) return null;
  if (ampm) h = (h % 12) + (ampm === "p" ? 12 : 0);
  const secs = m[3] !== undefined ? ":ss" : "";
  const numFmt = ampm ? `h:mm${secs} AM/PM` : h >= 24 ? `[h]:mm${secs}` : `h:mm${secs}`;
  return {raw: (h * 3600 + min * 60 + sec) / SECONDS_PER_DAY, numFmt};
}

/**
 * Pure function. Parse a typed date to its serial and a format in the same style, or null. Understands
 * "2024-03-15", "2024/3/15", "3/15/2024", "3-15-24", "15-Mar-2024", "15 March 2024", "Mar 15, 2024", "March 2024".
 * When `year` is given, also "3/15", "Mar 15", "15-Mar" (Excel uses the current year; pass it in).
 *
 * @param {string} s - Trimmed text
 * @param {number} [year] - Year for dates typed without one
 * @returns {{raw: number, numFmt: string} | null}
 *
 * @example parseDate("2024-03-15") // {raw: 45366, numFmt: "yyyy-mm-dd"}
 * @example parseDate("Mar 15, 2024") // {raw: 45366, numFmt: "mmm d, yyyy"}
 * @example parseDate("March 2024") // {raw: 45352, numFmt: "mmmm yyyy"}
 * @example parseDate("2/30/2024") // null
 */
export function parseDate(s, year) {
  let m, y, mo, d, numFmt;
  const mmm = mon => "mmm" + (mon.long ? "m" : "");
  if ((m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s))) [y, mo, d, numFmt] = [+m[1], +m[2], +m[3], "yyyy-mm-dd"];
  else if ((m = /^(\d{1,2})([-/])(\d{1,2})\2(\d{4}|\d{2})$/.exec(s))) [y, mo, d, numFmt] = [fullYear(m[4]), +m[1], +m[3], "m/d/yyyy"];
  else if ((m = /^(\d{1,2})([- ])([a-z]+\.?)(?:\2|,? )(\d{4}|\d{2})$/i.exec(s)) && monthOf(m[3])) {
    const mon = monthOf(m[3]), sep = m[2];
    [y, mo, d, numFmt] = [fullYear(m[4]), mon.m, +m[1], `d${sep}${mmm(mon)}${sep}${m[4].length > 2 ? "yyyy" : "yy"}`];
  } else if ((m = /^([a-z]+\.?)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i.exec(s)) && monthOf(m[1])) {
    const mon = monthOf(m[1]);
    [y, mo, d, numFmt] = [+m[3], mon.m, +m[2], `${mmm(mon)} d, yyyy`];
  } else if ((m = /^([a-z]+\.?)[\s-]+(\d{4})$/i.exec(s)) && monthOf(m[1])) {
    const mon = monthOf(m[1]);
    [y, mo, d, numFmt] = [+m[2], mon.m, 1, `${mmm(mon)} yyyy`];
  } else if (year !== undefined && (m = /^(\d{1,2})\/(\d{1,2})$/.exec(s))) [y, mo, d, numFmt] = [year, +m[1], +m[2], "d-mmm"];
  else if (year !== undefined && (m = /^([a-z]+\.?)\s+(\d{1,2})$/i.exec(s)) && monthOf(m[1])) [y, mo, d, numFmt] = [year, monthOf(m[1]).m, +m[2], "d-mmm"];
  else if (year !== undefined && (m = /^(\d{1,2})[- ]([a-z]+\.?)$/i.exec(s)) && monthOf(m[2])) [y, mo, d, numFmt] = [year, monthOf(m[2]).m, +m[1], "d-mmm"];
  else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return {raw: dateToSerial(y, mo, d), numFmt};
}

/**
 * Pure function. Parse "1 1/2" (a whole number and a fraction) to 1.5 with a fraction format, or null. A bare "1/2"
 * is a date in Excel, so it is not taken here.
 *
 * @example parseFraction("1 1/2") // {raw: 1.5, numFmt: "# ?/?"}
 * @example parseFraction("-2 3/16") // {raw: -2.1875, numFmt: "# ??/??"}
 */
function parseFraction(s) {
  const m = /^([+-])?(\d+) (\d+)\/(\d+)$/.exec(s);
  if (!m || Number(m[4]) === 0) return null;
  const raw = (Number(m[2]) + Number(m[3]) / Number(m[4])) * (m[1] === "-" ? -1 : 1);
  return {raw, numFmt: m[4].length > 1 ? "# ??/??" : "# ?/?"};
}

/**
 * Pure function. Parse a typed date with a time ("2024-03-15 9:30", "3/15/2024 9:30 PM", "2024-03-15T09:30:00").
 *
 * @example parseDateTime("2024-03-15 9:30") // {raw: 45366.395833333336, numFmt: "yyyy-mm-dd h:mm"}
 */
function parseDateTime(s, year) {
  const m = /^(.+?)(?:\s+|T)(\d{1,2}(?::\d{2}){1,2}(?:\.\d+)?(?:\s*[ap]\.?m?\.?)?|\d{1,2}\s*[ap]\.?m?\.?)$/i.exec(s);
  const date = m && parseDate(m[1], year), time = m && parseTime(m[2]);
  return date && time && time.raw < 1 ? {raw: date.raw + time.raw, numFmt: `${date.numFmt} ${time.numFmt}`} : null;
}

/**
 * Pure function. What a typed cell entry becomes, as Excel does: "=..." stays a formula, a leading apostrophe forces
 * text, numbers / percents / currency / dates / times become numbers with a fitting format, TRUE/FALSE become
 * booleans, empty text becomes null, anything else stays the string unchanged.
 *
 * @param {string} text - What the user typed
 * @param {{year?: number}} [options] - year: used for dates typed without a year ("3/15"); without it they stay text
 * @returns {{raw: number|string|boolean|null, numFmt?: string}}
 *
 * @example parseInput("12%") // {raw: 0.12, numFmt: "0%"}
 * @example parseInput("$1,200") // {raw: 1200, numFmt: '"$"#,##0'}
 * @example parseInput("3/15/2024") // {raw: 45366, numFmt: "m/d/yyyy"}
 * @example parseInput("9:30 PM") // {raw: 0.8958333333333334, numFmt: "h:mm AM/PM"}
 * @example parseInput("'00123") // {raw: "00123"}
 * @example parseInput("=SUM(A1:A3)") // {raw: "=SUM(A1:A3)"}
 * @example parseInput("true") // {raw: true}
 * @example parseInput("hello") // {raw: "hello"}
 */
export function parseInput(text, {year} = {}) {
  if (text === "") return {raw: null};
  if (text[0] === "=") return {raw: text};
  if (text[0] === "'") return {raw: text.slice(1)};
  const s = text.trim();
  if (/^(true|false)$/i.test(s)) return {raw: s.toLowerCase() === "true"};
  return parseNumber(s) ?? parseTime(s) ?? parseDate(s, year) ?? parseDateTime(s, year) ?? parseFraction(s) ?? {raw: text};
}

const FORMULA_PIECE = /("(?:[^"]|"")*"|'(?:[^']|'')*'!?)|(?<![A-Za-z0-9_$.!])(\d+\.?\d*|\.\d+)E([+-]?\d+)(?![A-Za-z_(])|(?<![A-Za-z0-9_$.!])(TRUE|FALSE)\b(?!\s*\()/gi;  // a quoted string or sheet name (left alone) | a number with a capital E exponent | a bare TRUE or FALSE

/**
 * Pure function. A formula as the engine reads it. HyperFormula wants TRUE() and FALSE() where a spreadsheet user types
 * TRUE and FALSE (`=IF(TRUE,1,2)`, `VLOOKUP(x,range,2,FALSE)`), and wants a lower-case exponent (`1e3`, not `1E3`).
 * Text in quotes and quoted sheet names stay as they are.
 *
 * @param {string} formula - Starts with "="
 * @returns {string}
 *
 * @example engineFormula("=VLOOKUP(2,A1:B3,2,FALSE)") // "=VLOOKUP(2,A1:B3,2,FALSE())"
 * @example engineFormula("=IF(true,\"TRUE\",1.5E-2)") // '=IF(TRUE(),"TRUE",1.5e-2)'
 * @example engineFormula("=TRUE()+'My TRUE sheet'!A1") // "=TRUE()+'My TRUE sheet'!A1"
 */
export const engineFormula = formula => formula.replace(FORMULA_PIECE, (all, quoted, mantissa, exponent, word) =>
  quoted ? all : word ? `${word.toUpperCase()}()` : `${mantissa}e${exponent}`);
