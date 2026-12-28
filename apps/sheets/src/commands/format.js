/**
 * Formatting commands: they read the controller's selection and write through the workbook, one undo step each.
 */
import {borderPatch, neighbourPatches} from "./borders.js";
import {adjustDecimals} from "../lib/numfmt.js";
import {applyPatch} from "../lib/styles.js";
import {cellKey, MAX_ROWS, MAX_COLS} from "../lib/addr.js";

const DEFAULT_BORDER = {style: "thin"};
export const CURRENCY_FORMAT = '"$"#,##0.00';
export const PERCENT_FORMAT = "0%";
export const COMMA_FORMAT = "#,##0.00";

/** Command. Apply a style patch (null removes a key) to the selection as one undo step. */
export function format(app, patch, label = "Format") {
  app.wb.formatRanges(app.sheet, app.selection.ranges, patch, label);
}

/**
 * Command. Toggle a boolean style key on the selection: on unless the active cell already has it (Excel's rule).
 *
 * @example toggle(app, "bold") // makes the selection bold, or plain when the active cell was bold
 */
export function toggle(app, key, label = key[0].toUpperCase() + key.slice(1)) {
  const {r, c} = app.selection.active;
  const on = !!app.wb.style(app.sheet, r, c)[key];
  format(app, {[key]: on ? null : true}, label);
}

/** Command. Set horizontal alignment; choosing the one already set returns to General. */
export function align(app, hAlign) {
  const {r, c} = app.selection.active;
  const same = (app.wb.style(app.sheet, r, c).hAlign ?? "general") === hAlign;
  format(app, {hAlign: same ? null : hAlign}, "Align");
}

/** Command. Set vertical alignment. */
export const alignVertical = (app, vAlign) => format(app, {vAlign: vAlign === "bottom" ? null : vAlign}, "Align");

/** Command. Change the indent of the selection by `delta` levels (never below none). */
export function indent(app, delta) {
  format(app, (style) => ({indent: Math.max(0, (style.indent ?? 0) + delta) || null, hAlign: style.hAlign && style.hAlign !== "general" ? undefined : "left"}), "Indent");
}

/** Command. Set the number format code of the selection ("General" clears it). */
export function numberFormat(app, code) { format(app, {numFmt: code === "General" ? null : code}, "Number format"); }

/** Command. Toggle a number format: back to General when the active cell already has it. */
export function toggleNumberFormat(app, code) {
  const {r, c} = app.selection.active;
  numberFormat(app, app.wb.style(app.sheet, r, c).numFmt === code ? "General" : code);
}

/** Command. One more (+1) or one fewer (-1) decimal place on every number in the selection, each by its own format. */
export function stepDecimals(app, delta) {
  const {wb, sheet} = app;
  format(app, (style, r, c) => {
    const value = wb.value(sheet, r, c);
    return {numFmt: adjustDecimals(wb.numFmt(sheet, r, c, style, value), delta, value)};
  }, delta > 0 ? "More decimals" : "Fewer decimals");
}

/**
 * Command. Draw or clear borders on the selection by a preset (see BORDER_KINDS in borders.js). Every range of the selection
 * gets the preset; cells just outside share the line, so it reads as one line.
 *
 * @param {object} app
 * @param {string} kind
 * @param {{style: string, color?: string}} [border]
 */
export function borders(app, kind, border = DEFAULT_BORDER) {
  const {wb, sheet} = app;
  wb.transact("Borders", () => {
    const changes = new Map();
    const apply = (r, c, patch) => {
      const key = cellKey(r, c);
      changes.set(key, applyPatch(changes.has(key) ? changes.get(key) : sheet.styles.get(key) ?? {}, patch));
    };
    for (const g of app.usedRanges()) {
      for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) apply(r, c, borderPatch(kind, g, r, c, border));
      for (const {r, c, patch} of neighbourPatches(kind, g, border)) if (r < MAX_ROWS && c < MAX_COLS) apply(r, c, patch);
    }
    wb.setStyles(sheet, changes);
  });
}

/** Command. Merge (`merge`), merge and centre (`center`), merge each row (`across`) or split (`unmerge`) the selection. */
export function mergeCells(app, mode) {
  const {wb, sheet} = app, ranges = app.selection.ranges;
  if (mode === "unmerge") wb.unmerge(sheet, ranges);
  else wb.merge(sheet, ranges, {across: mode === "across", center: mode === "center"});
  const m = sheet.mergeAt(app.selection.active.r, app.selection.active.c);
  if (m) app.selectRanges([{...m}], {r: m.r1, c: m.c1});
}

/** Command. Remove all formats from the selection. */
export function clearFormats(app) { app.wb.clearFormats(app.sheet, app.selection.ranges); }

/** Command. Remove the contents of the selection (formats stay). */
export function clearContents(app) { app.wb.clearContents(app.sheet, app.selection.ranges); }
