/**
 * Chart commands: a default chart for the selection, and saving, moving and deleting the sheet's charts.
 */
import {currentRegion} from "../grid/nav.js";
import {MAX_COLS} from "../lib/addr.js";
import {newId} from "../lib/ids.js";

const DEFAULT_CHART_W = 480, DEFAULT_CHART_H = 300;  // px at 100%: a readable chart that leaves room for the data beside it
const GAP_COLS = 1;  // empty columns between the data and a new chart placed beside it

/**
 * Query. A new column chart for the selection: its range (a single cell takes the table around it), placed to the
 * right of the data.
 *
 * @param {object} app
 * @returns {import('../lib/doc.js').Chart}
 */
export function defaultChart(app) {
  const {wb, sheet} = app, g = app.range;
  const one = g.r1 === g.r2 && g.c1 === g.c2;
  const used = wb.contentExtent(sheet);
  const data = one ? currentRegion(wb, sheet, app.selection.active)
    : {r1: g.r1, c1: g.c1, r2: Math.min(g.r2, Math.max(g.r1, used.rows - 1)), c2: Math.min(g.c2, Math.max(g.c1, used.cols - 1))};
  return {id: newId("ch"), type: "column", range: app.qualified(data), legend: "bottom",
    anchor: {r: data.r1, c: Math.min(data.c2 + 1 + GAP_COLS, MAX_COLS - 1), dx: 0, dy: 0}, w: DEFAULT_CHART_W, h: DEFAULT_CHART_H};
}

/** Command. Add a chart, or replace the one with the same id. One undo step. */
export function saveChart(app, spec) {
  const {wb, sheet} = app;
  const exists = sheet.charts.some(c => c.id === spec.id);
  wb.transact(exists ? "Edit chart" : "Insert chart", () => wb.setField(sheet, "charts", exists ? sheet.charts.map(c => c.id === spec.id ? spec : c) : [...sheet.charts, spec]));
  app.selectedChart = spec.id;
}

/** Command. Delete a chart. */
export function removeChart(app, id) {
  const {wb, sheet} = app;
  wb.transact("Delete chart", () => wb.setField(sheet, "charts", sheet.charts.filter(c => c.id !== id)));
  if (app.selectedChart === id) app.selectedChart = null;
}
