/**
 * Data tools: sort, filter, remove duplicates, data validation and conditional formatting rules.
 */
import {currentRegion} from "../grid/nav.js";
import {parseRange} from "../lib/addr.js";
import {shiftFormula} from "../lib/formula-ref.js";
import {newId} from "../lib/ids.js";

/**
 * Query. The cells a data tool acts on: a multi-cell selection as it is; inside an active filter, that filter's table;
 * else the table (current region) around the active cell.
 *
 * @returns {{r1: number, c1: number, r2: number, c2: number}}
 */
export function dataRegion(app) {
  const {wb, sheet} = app, g = app.range, {active} = app.selection;
  const f = sheet.filter;
  if (f && active.r >= f.range.r1 && active.r <= f.range.r2 && active.c >= f.range.c1 && active.c <= f.range.c2) return {...f.range};
  if (g.r1 !== g.r2 || g.c1 !== g.c2) {
    const used = wb.contentExtent(sheet);
    return {r1: g.r1, c1: g.c1, r2: Math.min(g.r2, Math.max(g.r1, used.rows - 1)), c2: Math.min(g.c2, Math.max(g.c1, used.cols - 1))};
  }
  return currentRegion(wb, sheet, active);
}

/**
 * Query. Whether the first row of a range is a header: it is text, and either a column below it holds numbers or dates, or the
 * row is bold. (A table of text only has no way to tell, so it is data.)
 */
export function hasHeaderRow(app, g) {
  const {wb, sheet} = app;
  if (g.r2 === g.r1) return false;
  const first = [], second = [];
  for (let c = g.c1; c <= g.c2; c++) { first.push(wb.value(sheet, g.r1, c)); second.push(wb.value(sheet, g.r1 + 1, c)); }
  const filled = first.filter(v => v !== null && v !== "");
  if (!filled.length || !filled.every(v => typeof v === "string")) return false;
  const bold = [...Array(g.c2 - g.c1 + 1).keys()].some(i => wb.style(sheet, g.r1, g.c1 + i).bold);
  return bold || second.some(v => typeof v === "number");
}

/**
 * Command. Sort the data region by keys (absolute columns); with no keys, by the active column. Excel's order, header row kept in place.
 *
 * @param {object} app
 * @param {{col: number, desc: boolean}[]|null} keys
 * @param {boolean} [header] - whether the first row is a header; default: detected
 */
export function sortData(app, keys, header) {
  const g = dataRegion(app);
  const skip = app.sheet.filter || (header ?? hasHeaderRow(app, g)) ? 1 : 0;  // a filter's first row is always its header
  const body = {r1: g.r1 + skip, c1: g.c1, r2: g.r2, c2: g.c2};
  if (body.r1 > body.r2) throw new Error("There is nothing to sort");
  app.wb.sortRange(app.sheet, body, keys ?? [{col: activeColumn(app, g), desc: false}]);
}

/** Query. The active cell's column, held inside the region (a region that does not reach the active column sorts by its first). */
const activeColumn = (app, g) => Math.min(Math.max(app.selection.active.c, g.c1), g.c2);

/** Command. Sort the data region by the active column, ascending or descending. */
export const sortActive = (app, desc) => sortData(app, [{col: activeColumn(app, dataRegion(app)), desc}]);

/** Command. Turn the filter on (header buttons on the data region's first row) or off. */
export function toggleFilter(app) {
  const {wb, sheet} = app;
  if (sheet.filter) { wb.setFilter(sheet, null); return; }
  const g = dataRegion(app);
  if (g.r1 === g.r2 && g.c1 === g.c2 && wb.isEmpty(sheet, g.r1, g.c1)) throw new Error("Select a cell inside a table to filter it");
  wb.setFilter(sheet, g);
}

/** Command. Show every row again (keeps the filter buttons). */
export function clearFilterCriteria(app) {
  const f = app.sheet.filter;
  if (f) app.wb.transact("Clear filter", () => app.wb.setField(app.sheet, "filter", {...f, criteria: {}}));
}

/**
 * Command. Remove rows of the data region whose cells (as displayed, ignoring case) repeat an earlier row's. Returns {removed, kept}.
 */
export function removeDuplicates(app) {
  const {wb, sheet} = app;
  const g = dataRegion(app);
  const skip = hasHeaderRow(app, g) ? 1 : 0;
  const rows = [], seen = new Set();
  for (let r = g.r1 + skip; r <= g.r2; r++) {
    let key = "";
    for (let c = g.c1; c <= g.c2; c++) key += wb.display(sheet, r, c).text.toLowerCase() + "\u0000";
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(r);
  }
  const total = g.r2 - g.r1 + 1 - skip, removed = total - rows.length;
  if (!removed) return {removed, kept: rows.length};
  const raw = wb.rawRange(sheet, g);
  wb.transact("Remove duplicates", () => {
    const body = rows.map((r, i) => raw[r - g.r1].map(v => typeof v === "string" && v.startsWith("=") ? shiftFormula(v, g.r1 + skip + i - r, 0) : v));
    wb.setContents(sheet, g.r1 + skip, g.c1, body.concat(Array.from({length: removed}, () => Array(g.c2 - g.c1 + 1).fill(null))));
  });
  return {removed, kept: rows.length};
}

/**
 * Command. Replace the validation of the selection: the rule (its ranges set to the selection) or none. Rules the selection
 * covers completely go; the new rule is added last, so it wins where ranges overlap.
 *
 * @param {object} app
 * @param {object|null} rule - a Validation without ranges, or null to remove validation from the selection
 */
export function setValidation(app, rule) {
  const {wb, sheet} = app, selected = app.selection.ranges;
  const covered = text => { const g = parseRange(text); return selected.some(s => g.r1 >= s.r1 && g.r2 <= s.r2 && g.c1 >= s.c1 && g.c2 <= s.c2); };
  const rest = sheet.validations.filter(v => !v.ranges.every(covered));
  const next = rule ? [...rest, {...rule, id: rule.id ?? newId("dv"), ranges: selected.map(g => app.rangeText(g))}] : rest;
  wb.transact(rule ? "Data validation" : "Clear validation", () => wb.setField(sheet, "validations", next));
}

/** Command. Replace the sheet's conditional formatting rules. */
export function setConditionalFormats(app, rules) {
  app.wb.transact("Conditional formatting", () => app.wb.setField(app.sheet, "cf", rules));
}
