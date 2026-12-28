/**
 * Data validation: whether an entered value obeys a cell's Validation rule (doc.js), the options of a list rule, and which
 * rule covers a cell.
 */
import {parseRange, inRange} from "./addr.js";
import {testOperator, operandFromText, truthy, isError, CF_OPERATORS} from "./cf.js";

export const VALIDATION_TYPES = ["list", "whole", "decimal", "date", "textLength", "custom"];
export const VALIDATION_OPERATORS = CF_OPERATORS;
export const OPERATOR_WORDS = {between: "between", notBetween: "not between", eq: "equal to", neq: "not equal to", gt: "greater than", lt: "less than",
  gte: "greater than or equal to", lte: "less than or equal to"};
const TYPE_NOUNS = {whole: "a whole number", decimal: "a number", date: "a date", textLength: "text with length"};

const DAY_MS = 86400000;
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);  // serial 0; Excel's 1900 leap-year bug makes serials from 1900-03-01 count from here
const ISO_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

/**
 * Pure function. Excel date serial of "yyyy-mm-dd" (optionally " hh:mm[:ss]"), or NaN when the text is not such a date.
 *
 * @param {string} text
 * @returns {number}
 *
 * @example dateSerial("2026-12-21") // 46377
 * @example dateSerial("1900-03-01") // 61
 * @example dateSerial("2026-02-30") // NaN
 */
export function dateSerial(text) {
  const m = ISO_DATE.exec(text.trim());
  if (!m) return NaN;
  const [y, mo, d, h = 0, mi = 0, s = 0] = m.slice(1).map(x => Number(x ?? 0));
  const ms = Date.UTC(y, mo - 1, d, h, mi, s), back = new Date(ms);
  if (back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return NaN;  // rolled over: 30 February is not a date
  return (ms - EXCEL_EPOCH) / DAY_MS;
}

/**
 * Pure function. A value as a number for the number and date types: numbers stay, numeric text converts, ISO dates become
 * serials when `dates` is set; anything else is NaN.
 *
 * @param {*} v
 * @param {boolean} [dates]
 * @returns {number}
 *
 * @example toNumber("12") // 12
 * @example toNumber("2026-01-01", true) // 46023
 * @example toNumber("abc") // NaN
 */
export function toNumber(v, dates = false) {
  if (typeof v === "number") return v;
  if (typeof v !== "string") return NaN;
  const n = operandFromText(v);
  return typeof n === "number" ? n : dates ? dateSerial(v) : NaN;
}

/**
 * Pure function. A value as the text a list compares and shows: booleans as TRUE/FALSE, blanks as "".
 *
 * @param {*} v
 * @returns {string}
 *
 * @example valueText(true) // "TRUE"
 * @example valueText(3.5) // "3.5"
 * @example valueText(null) // ""
 */
export const valueText = v => v == null ? "" : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v);

/**
 * Pure function. A validation rule's problem as a sentence for the dialog, or null when it is complete.
 *
 * @param {import('./doc.js').Validation} rule
 * @returns {string|null}
 *
 * @example validationProblem({id: "v", ranges: ["B2:B9"], type: "list", source: "Yes,No"}) // null
 * @example validationProblem({id: "v", ranges: ["B2:B9"], type: "whole", operator: "between", values: [1]}) // "Enter both values"
 * @example validationProblem({id: "v", ranges: ["B2:B9"], type: "date", operator: "gt", values: ["soon"]}) // 'Enter dates as yyyy-mm-dd or a formula'
 */
export function validationProblem(rule) {
  if (!rule.ranges?.length) return "Enter a range";
  const bad = rule.ranges.find(text => !parseRange(text));
  if (bad !== undefined) return `Range "${bad}" is not a cell range`;
  if (rule.type === "list") return (rule.source ?? "").trim() && rule.source.trim() !== "=" ? null : "Enter the list items or a range";
  if (rule.type === "custom") return /^=./.test(rule.formula ?? "") ? null : "Enter a formula starting with =";
  if (!VALIDATION_TYPES.includes(rule.type)) return `Unknown validation type "${rule.type}"`;
  if (!VALIDATION_OPERATORS.includes(rule.operator)) return "Choose a comparison";
  const operands = (rule.values ?? []).slice(0, /etween/.test(rule.operator) ? 2 : 1);
  if (operands.length < (/etween/.test(rule.operator) ? 2 : 1) || operands.some(v => v === "" || v == null)) return /etween/.test(rule.operator) ? "Enter both values" : "Enter a value";
  const formula = v => typeof v === "string" && v.startsWith("=");
  if (operands.some(v => !formula(v) && Number.isNaN(toNumber(v, rule.type === "date")))) return rule.type === "date" ? "Enter dates as yyyy-mm-dd or a formula" : "Enter numbers or a formula";
  return null;
}

/**
 * Pure function. The default error message of a rule, e.g. "Enter a whole number between 1 and 10".
 *
 * @param {import('./doc.js').Validation} rule
 * @returns {string}
 *
 * @example defaultMessage({type: "whole", operator: "between", values: [1, 10]}) // "Enter a whole number between 1 and 10"
 * @example defaultMessage({type: "textLength", operator: "lte", values: [5]}) // "Enter text with length less than or equal to 5"
 * @example defaultMessage({type: "list"}) // "Choose a value from the list"
 */
export function defaultMessage(rule) {
  if (rule.type === "list") return "Choose a value from the list";
  if (rule.type === "custom") return "This value is not allowed here";
  const [a, b] = rule.values ?? [];
  return `Enter ${TYPE_NOUNS[rule.type]} ${OPERATOR_WORDS[rule.operator]} ${a}${/etween/.test(rule.operator) ? ` and ${b}` : ""}`;
}

/**
 * Query (reads ctx.rangeValues). The options of a list rule: its comma list, or the values of its source range, blanks dropped.
 *
 * @param {import('./doc.js').Validation} rule
 * @param {{rangeValues: (rangeText: string) => Array<*>}} ctx - rangeValues("Lists!$A$1:$A$5") gives the range's computed values
 * @returns {string[]}
 *
 * @example listOptions({type: "list", source: "Yes, No ,Maybe"}, ctx) // ["Yes", "No", "Maybe"]
 * @example listOptions({type: "list", source: "=$H$2:$H$4"}, {rangeValues: () => ["Red", null, 7]}) // ["Red", "7"]
 */
export function listOptions(rule, ctx) {
  const source = (rule.source ?? "").trim();
  const items = source.startsWith("=") ? ctx.rangeValues(source.slice(1)).map(valueText) : source.split(",");
  return items.map(text => text.trim()).filter(Boolean);
}

/**
 * Pure function. Whether two list entries are the same: same text ignoring case, or equal numbers ("5.0" and "5").
 *
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 *
 * @example sameEntry("yes", "Yes") // true
 * @example sameEntry("5.0", "5") // true
 * @example sameEntry("5", "6") // false
 */
export function sameEntry(a, b) {
  if (a.toLowerCase() === b.toLowerCase()) return true;
  const x = toNumber(a), y = toNumber(b);
  return !Number.isNaN(x) && x === y;
}

/**
 * Query (evaluates formulas and reads ranges through ctx). Whether `raw`, the value being entered, obeys the rule.
 *
 * @param {import('./doc.js').Validation} rule
 * @param {number|string|boolean|null} raw - The entered value (a typed string, or a parsed number / boolean)
 * @param {{r?: number, c?: number, evalFormula?: (formula: string, dRow: number, dCol: number) => *,
 *   rangeValues?: (rangeText: string) => Array<*>}} ctx
 *   r, c: the target cell (needed for formulas). evalFormula: evaluates a formula as if written dRow rows and dCol columns
 *   from the top-left of rule.ranges[0], with the target cell holding `raw` (custom rules test the new value).
 *   rangeValues: values of a list's source range.
 * @returns {{ok: true} | {ok: false, message: string, style: 'stop'|'warning'|'information'}}
 *   style: the rule's error style; the app blocks the entry for 'stop' and asks for the others.
 *
 * @example checkValue({type: "whole", operator: "between", values: [1, 10]}, "7", {}) // {ok: true}
 * @example checkValue({type: "whole", operator: "between", values: [1, 10]}, "7.5", {}) // {ok: false, message: "Enter a whole number between 1 and 10", style: "stop"}
 * @example checkValue({type: "list", source: "Yes,No"}, "yes", {}) // {ok: true}
 */
export function checkValue(rule, raw, ctx) {
  const fail = () => ({ok: false, message: rule.errorMessage || defaultMessage(rule), style: rule.errorStyle ?? "stop"});
  if (raw == null || raw === "") return rule.allowBlank === false ? {ok: false, message: "Enter a value", style: rule.errorStyle ?? "stop"} : {ok: true};
  const formula = text => {
    if (!ctx.evalFormula || ctx.r === undefined || ctx.c === undefined) throw new Error(`Validation ${rule.id}: a formula needs ctx.evalFormula, ctx.r and ctx.c`);
    const origin = parseRange(rule.ranges[0]);
    return ctx.evalFormula(text, ctx.r - origin.r1, ctx.c - origin.c1);
  };
  if (rule.type === "list") return listOptions(rule, ctx).some(option => sameEntry(option, valueText(raw).trim())) ? {ok: true} : fail();
  if (rule.type === "custom") return truthy(formula(rule.formula)) ? {ok: true} : fail();
  const dates = rule.type === "date";
  const value = rule.type === "textLength" ? valueText(raw).length : toNumber(raw, dates);
  if (Number.isNaN(value) || (rule.type === "whole" && !Number.isInteger(value))) return fail();
  const operand = v => {
    const x = typeof v === "string" && v.startsWith("=") ? formula(v) : v;
    return isError(x) ? NaN : toNumber(x, dates);
  };
  const a = operand(rule.values[0]), b = /etween/.test(rule.operator) ? operand(rule.values[1]) : undefined;
  if (Number.isNaN(a) || Number.isNaN(b)) return fail();  // an operand formula that errors or is not a number allows nothing, as Excel
  return testOperator(rule.operator, value, a, b) ? {ok: true} : fail();
}

/**
 * Pure function. The validation rule covering cell (r, c), or null; when ranges overlap, the later rule wins.
 *
 * @param {import('./doc.js').Validation[]} validations
 * @param {number} r
 * @param {number} c
 * @returns {import('./doc.js').Validation|null}
 *
 * @example ruleAt([{id: "v", ranges: ["B2:B9"], type: "list", source: "a,b"}], 3, 1).id // "v"
 * @example ruleAt([{id: "v", ranges: ["B2:B9"], type: "list", source: "a,b"}], 0, 0) // null
 */
export function ruleAt(validations = [], r, c) {
  for (let i = validations.length - 1; i >= 0; i--) {
    if (validations[i].ranges.some(text => inRange(parseRange(text) ?? badRange(validations[i], text), r, c))) return validations[i];
  }
  return null;
}

/**
 * Command (throws). Reports a validation range that does not parse.
 *
 * @param {import('./doc.js').Validation} rule
 * @param {string} text
 * @returns {never}
 *
 * @example badRange({id: "v1"}, "Q0") // throws Error('Validation v1: range "Q0" is not a cell range')
 */
function badRange(rule, text) {
  throw new Error(`Validation ${rule.id}: range "${text}" is not a cell range`);
}
