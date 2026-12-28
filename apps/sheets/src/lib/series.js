/**
 * Fill handle series: the values that dragging a selection's fill handle produces, following Excel's AutoFill rules.
 * Numbers continue their least-squares linear trend, dates step by days or months, "Item 9" -> "Item 10", month and
 * weekday names cycle, "1st" -> "2nd", other text repeats, formulas move their relative references.
 */
import {dateToSerial, serialToDate, daysInMonth} from "./input.js";
import {shiftFormula} from "./formula-ref.js";

const SIGNIFICANT_DIGITS = 15;  // Excel keeps 15 significant digits; rounding there hides float drift (0.1 + 0.2)
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SHORT_NAME = 3;  // short month/weekday names are the first 3 letters ("Jan", "Mon")
const SATURDAY = 0, SUNDAY = 1;  // serial % 7 with HyperFormula's epoch: serial 0 (1899-12-30) was a Saturday

/**
 * Pure function. Round to Excel's 15 significant digits.
 *
 * @example round15(0.1 + 0.2) // 0.3
 */
const round15 = x => Number(x.toPrecision(SIGNIFICANT_DIGITS));

/**
 * Pure function. Letter case style of a word: 'upper', 'lower' or 'title'.
 *
 * @example caseOf("JAN") // "upper"
 * @example caseOf("monday") // "lower"
 * @example caseOf("Mar") // "title"
 */
const caseOf = w => w === w.toUpperCase() ? "upper" : w === w.toLowerCase() ? "lower" : "title";

/**
 * Pure function. A word in a case style.
 *
 * @example inCase("March", "upper") // "MARCH"
 */
const inCase = (w, style) => style === "upper" ? w.toUpperCase() : style === "lower" ? w.toLowerCase() : w;

/**
 * Pure function. Index and style of a month or weekday name ("Jan", "MONDAY", "tue"), or null.
 *
 * @example nameIn(MONTHS, "feb") // {index: 1, long: false, style: "lower"}
 * @example nameIn(WEEKDAYS, "Friday") // {index: 5, long: true, style: "title"}
 */
function nameIn(names, word) {
  const w = word.toLowerCase();
  const short = names.findIndex(n => n.slice(0, SHORT_NAME).toLowerCase() === w);
  if (short >= 0) return {index: short, long: false, style: caseOf(word)};
  const long = names.findIndex(n => n.toLowerCase() === w);
  return long >= 0 ? {index: long, long: true, style: caseOf(word)} : null;
}

/**
 * Pure function. English ordinal suffix of an integer.
 *
 * @example ordinal(1) // "st"
 * @example ordinal(12) // "th"
 * @example ordinal(23) // "rd"
 */
const ordinal = n => n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";

/**
 * Pure function. How one fill-source item extends: its series key (consecutive items with equal keys form one series),
 * its numeric value and a renderer from a fitted value back to a raw. Items without a series copy.
 *
 * @param {number|string|boolean|null} v
 * @param {number} index - Position in the source (keys copy items apart)
 * @param {boolean} isDate - Numbers are date serials
 * @returns {{key: string, kind: string, x?: number, render?: (x: number) => (number|string)}}
 *
 * @example classify("Item 9", 0, false).render(10) // "Item 10"
 * @example classify("Mar", 0, false).render(13) // "Feb"
 * @example classify("2nd", 0, false).render(3) // "3rd"
 */
export function classify(v, index, isDate) {
  if (typeof v === "number") return {key: isDate ? "date" : "number", kind: isDate ? "date" : "number", x: v, render: round15};
  if (typeof v !== "string" || v === "") return {key: `copy${index}`, kind: "copy"};
  if (v[0] === "=") return {key: `formula${index}`, kind: "formula"};
  for (const [names, kind] of [[MONTHS, "month"], [WEEKDAYS, "weekday"]]) {
    const n = nameIn(names, v);
    if (n) return {key: `${kind}:${n.long}:${n.style}`, kind, x: n.index, render: x => {
      const name = names[((Math.round(x) % names.length) + names.length) % names.length];
      return inCase(n.long ? name : name.slice(0, SHORT_NAME), n.style);
    }};
  }
  let m = /^(\d+)(st|nd|rd|th)$/i.exec(v);
  if (m) {
    const style = caseOf(m[2]);
    return {key: `ordinal:${style}`, kind: "ordinal", x: Number(m[1]), render: x => {
      const n = Math.abs(Math.round(x));
      return n + inCase(ordinal(n), style);
    }};
  }
  m = /^(.*?)(\d+)$/s.exec(v) ?? /^()(\d+)(\D.*)$/s.exec(v);
  if (m) {
    const [, prefix, digits, suffix = ""] = m, width = digits[0] === "0" ? digits.length : 1;
    return {key: `text:${prefix}\u0000${suffix}`, kind: "text", x: Number(digits),
      render: x => prefix + String(Math.abs(Math.round(x))).padStart(width, "0") + suffix};
  }
  return {key: `copy${index}`, kind: "copy"};
}

/**
 * Pure function. Least-squares line through (t, ys[t]) for t = 0, 1, ...; one point gets slope `single`.
 *
 * @param {number[]} ys
 * @param {number} single - Slope for a single point
 * @returns {(t: number) => number}
 *
 * @example linearFit([1, 3, 4], 1)(3) // 5.666666666666666
 * @example linearFit([5], 1)(2) // 7
 */
export function linearFit(ys, single) {
  const n = ys.length;
  if (n === 1) return t => ys[0] + single * t;
  const tm = (n - 1) / 2, ym = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  ys.forEach((y, t) => { num += (t - tm) * (y - ym); den += (t - tm) ** 2; });
  const slope = num / den, intercept = ym - slope * tm;
  return t => intercept + slope * t;
}

/**
 * Pure function. A date serial moved by whole months, the day clamped to the month's length (Excel's EDATE), keeping
 * the time of day.
 *
 * @example addMonths(45322, 1) // 45351 (2024-01-31 -> 2024-02-29)
 * @example addMonths(45366.5, -12) // 45000.5
 */
export function addMonths(serial, months) {
  const day = Math.floor(serial), {y, m, d} = serialToDate(day);
  const target = dateToSerial(y, m + months, 1), t = serialToDate(target);
  return target + Math.min(d, daysInMonth(t.y, t.m)) - 1 + (serial - day);
}

/**
 * Pure function. Whole months from serial a to serial b when both fall on the same day of the month, else null.
 *
 * @example monthsBetween(45366, 45397) // 1 (Mar 15 -> Apr 15)
 * @example monthsBetween(45366, 45370) // null
 */
function monthsBetween(a, b) {
  const p = serialToDate(Math.floor(a)), q = serialToDate(Math.floor(b));
  return p.d === q.d ? (q.y - p.y) * 12 + q.m - p.m : null;
}

/**
 * Pure function. The serial `steps` weekdays (Mon-Fri) after `serial` (before it for negative steps).
 *
 * @example addWeekdays(45366, 1) // 45369 (Fri 2024-03-15 -> Mon 2024-03-18)
 */
export function addWeekdays(serial, steps) {
  const dir = Math.sign(steps);
  for (let left = Math.abs(steps); left > 0;) {
    serial += dir;
    const wd = ((Math.floor(serial) % 7) + 7) % 7;
    if (wd !== SATURDAY && wd !== SUNDAY) left--;
  }
  return serial;
}

/**
 * Pure function. The date series for an all-date source: value at position P (0 = the first source cell), or null
 * when the dates form a plain linear series (then they fill like numbers). dir (+1/-1) is the step for one date.
 *
 * @example dateSeries([45322], "month", 1)(2) // 45382 (2024-01-31 -> 2024-03-31)
 */
function dateSeries(dates, dateUnit, dir) {
  const n = dates.length, first = dates[0];
  if (dateUnit === "weekday") return P => addWeekdays(dates[n - 1], (P - (n - 1)) * dir);
  if (dateUnit === "day") return n === 1 ? P => first + P * dir : null;
  if (dateUnit === "month" || dateUnit === "year") {
    const unit = (dateUnit === "year" ? 12 : 1) * dir;
    const step = n > 1 ? Math.round(roundMonths(first, dates[n - 1]) / (n - 1) / unit) * unit || unit : unit;
    return P => addMonths(dates[n - 1], (P - (n - 1)) * step);  // forced unit: continue from the last date
  }
  const gaps = dates.slice(1).map((d, k) => monthsBetween(dates[k], d)), step = gaps[0];
  if (n > 1 && step && gaps.every(g => g === step)) return P => addMonths(first, P * step);
  return n === 1 ? P => first + P * dir : null;
}

/**
 * Pure function. Whole calendar months between two serials, ignoring the day.
 *
 * @example roundMonths(45322, 45366) // 2 (Jan 31 -> Mar 15)
 */
function roundMonths(a, b) {
  const p = serialToDate(Math.floor(a)), q = serialToDate(Math.floor(b));
  return (q.y - p.y) * 12 + q.m - p.m;
}

/**
 * Near-pure function (fills shiftFormula's token cache). The next `count` raw values when the fill handle drags `source`
 * (the selected cells along the drag, in sheet order). Excel's AutoFill rules:
 * - One number copies; with ctrl (Ctrl-drag) it counts up by 1. Two or more numbers follow their least-squares line.
 * - Dates (isDate): one date steps by days; dates on the same day of the month a constant number of months apart step
 *   by months (EDATE: Jan 31 + 1 month = Feb 29 2024); dateUnit forces 'day' | 'weekday' | 'month' | 'year'.
 * - Text ending (or starting) with a whole number counts it ("Item 9" -> "Item 10", "Q1" -> "Q2", "007" padding kept);
 *   month and weekday names cycle in their form and case; "1st" -> "2nd". Other text, booleans and blanks repeat.
 * - A mixed source repeats as a pattern, and each run of series items continues across the repetitions.
 * - Formulas repeat with their relative references moved by the distance travelled (step = the per-cell move).
 * - ctrl with anything but a single number copies the source pattern, as Ctrl-drag does in Excel.
 *
 * @param {Array<number|string|boolean|null>} source
 * @param {number} count
 * @param {{ctrl?: boolean, isDate?: boolean, dateUnit?: 'day'|'weekday'|'month'|'year'|null, reverse?: boolean,
 *   step?: {dRow: number, dCol: number}}} [options] - reverse: dragging up/left; the result is then ordered moving
 *   away from the source (result[0] is the cell just above/left of source[0]). step: one cell in the drag's axis
 *   (default {dRow: 1, dCol: 0} for vertical drags; {dRow: 0, dCol: 1} for horizontal; keep it positive with reverse).
 * @returns {Array<number|string|boolean|null>}
 *
 * @example fillSeries([1, 2], 3) // [3, 4, 5]
 * @example fillSeries([1, 3, 4], 3) // [5.66666666666667, 7.16666666666667, 8.66666666666667]
 * @example fillSeries([5], 2) // [5, 5]
 * @example fillSeries([5], 2, {ctrl: true}) // [6, 7]
 * @example fillSeries(["Item 9"], 2) // ["Item 10", "Item 11"]
 * @example fillSeries(["Jan"], 2) // ["Feb", "Mar"]
 * @example fillSeries([45322], 2, {isDate: true, dateUnit: "month"}) // [45351, 45382]
 * @example fillSeries(["=A1*2"], 2) // ["=A2*2", "=A3*2"]
 * @example fillSeries([3, 4], 2, {reverse: true}) // [2, 1]
 */
export function fillSeries(source, count, {ctrl = false, isDate = false, dateUnit = null, reverse = false, step = {dRow: 1, dCol: 0}} = {}) {
  if (!source.length) throw new Error("fillSeries needs at least one source cell");
  // dragging up/left continues the reversed source; dir sets the default step's sign
  const dir = reverse ? -1 : 1, src = reverse ? [...source].reverse() : source;
  const n = src.length, items = src.map((v, k) => classify(v, k, isDate));
  const shifted = (k, P) => shiftFormula(src[k], (P - k) * step.dRow * dir, (P - k) * step.dCol * dir);
  const copyAt = P => items[P % n].kind === "formula" ? shifted(P % n, P) : src[P % n];
  const emit = valueAt => Array.from({length: count}, (_, i) => valueAt(n + i));
  // Ctrl swaps copy and series: a single number copies unless Ctrl is held; anything else copies only when it is
  if (ctrl !== (n === 1 && items[0].kind === "number")) return emit(copyAt);
  if (items.every(it => it.kind === "date")) {
    const dates = dateSeries(src, dateUnit, dir);
    if (dates) return emit(dates);
  }
  // runs of consecutive items sharing a series key; each run continues across repetitions of the pattern
  const runOf = [], runs = [];
  items.forEach((it, k) => {
    if (it.kind === "copy" || it.kind === "formula") return;
    const prev = runs[runs.length - 1];
    if (prev && prev.key === it.key && prev.end === k) prev.end++, prev.xs.push(it.x);
    else runs.push({key: it.key, start: k, end: k + 1, xs: [it.x]});
    runOf[k] = runs[runs.length - 1];
  });
  for (const run of runs) run.fit = linearFit(run.xs, dir);
  return emit(P => {
    const k = P % n, run = runOf[k];
    if (!run) return copyAt(P);
    const t = Math.floor(P / n) * run.xs.length + (k - run.start);
    return items[k].render(run.fit(t));
  });
}
