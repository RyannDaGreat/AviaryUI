/**
 * Every command the menus, the context menu and the keyboard can run, by id: one place says what each does, what it is
 * called and which key it has. menus() builds the menu lists the bar shows; runCommand() does a command.
 */
import * as fmt from "./format.js";
import * as structure from "./structure.js";
import * as data from "./data.js";
import * as clip from "./clip.js";
import * as file from "./file.js";
import {fillCopy} from "./fill.js";
import {DEMOS} from "../demos/index.js";
import {menuRows} from "./catalog.js";

// Lowest zoom: every frame looks up the style and conditional format of every visible cell (grid/render.js drawCells),
// so the cost grows as 1 / zoom²: at 10% a full-HD window of default cells holds about 160,000, at 1% about 16 million
// (seconds a frame). No upper bound: zooming in shows fewer cells. A saved XLSX holds 10%..400% (io-xlsx.js clamps the file).
const MIN_ZOOM = 0.1, MAX_ZOOM = Infinity;
const ZOOM_STEP = 0.1;

const MENUS = ["file", "edit", "insert", "format", "data", "view"];

/**
 * Query. The menu lists, rebuilt from the controller's state (undo availability, toggles).
 *
 * @param {object} app - the Controller
 * @returns {Object<string, Array<{value: string, label: string, icon?: string, hint?: string, disabled?: boolean, heading?: boolean}>>}
 *
 * @example menus(app).file[0] // {value: "new", label: "New", icon: "mdi:file-plus-outline", hint: "", disabled: false}
 */
export function menus(app) {
  return {
    ...Object.fromEntries(MENUS.map(menu => [menu, menuRows(app, menu)])),
    demos: DEMOS.map(d => ({value: `demo:${d.id}`, label: d.name, icon: d.icon})),
  };
}

/**
 * Command. Set the zoom of the active sheet (a factor, 1 = 100%), not below MIN_ZOOM.
 */
export function setZoom(app, zoom) {
  app.sheet.zoom = Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)) * 100) / 100;  // two decimals: 110%, not 1.1000000000000001
  app.sheet.axesDirty = true;
  app.wb.touch();
}

/**
 * Command (async). Run a command by id, with its errors shown in the status bar instead of lost.
 *
 * @param {object} app
 * @param {string} id - a menu value from menus()
 * @param {object} [context] - {ctx: a 2D canvas context for autofit}
 */
export function runCommand(app, id, context = {}) {
  return app.guard(async () => {
    if (id.startsWith("demo:")) return file.openDemo(app, id.slice("demo:".length));
    const {wb, sheet} = app;
    switch (id) {
      case "new": return file.newWorkbook(app);
      case "open": return file.openWorkbook(app);
      case "save": return file.saveWorkbook(app, false);
      case "saveAs": return file.saveWorkbook(app, true);
      case "exportXlsx": return file.exportXlsx(app);
      case "exportCsv": return file.exportCsv(app);
      case "undo": return app.undo();
      case "redo": return app.redo();
      case "cut": return clip.copySelection(app, true);
      case "copy": return clip.copySelection(app, false);
      case "paste": return clip.pasteInto(app, "all");
      case "pasteValues": return clip.pasteInto(app, "values");
      case "pasteFormats": return clip.pasteInto(app, "formats");
      case "pasteTranspose": return clip.pasteInto(app, "transpose");
      case "clearContents": return fmt.clearContents(app);
      case "clearFormats": return fmt.clearFormats(app);
      case "fillDown": return fillCopy(app, "down");
      case "fillRight": return fillCopy(app, "right");
      case "find": return app.requestFind(false);
      case "replace": return app.requestFind(true);
      case "selectAll": return app.selectAll();
      case "insertRow": return structure.insertRows(app);
      case "insertCol": return structure.insertCols(app);
      case "deleteRow": return structure.deleteRows(app);
      case "deleteCol": return structure.deleteCols(app);
      case "chart": return app.openDialog("chart");
      case "function": return app.openDialog("function");
      case "newSheet": wb.addSheet(); return app.resetView();
      case "insertDate": return app.insertNow(false);
      case "insertTime": return app.insertNow(true);
      case "numberFormat": return app.openDialog("numfmt");
      case "conditional": return app.openDialog("cf");
      case "mergeCenter": return fmt.mergeCells(app, "center");
      case "mergeAcross": return fmt.mergeCells(app, "across");
      case "mergeAll": return fmt.mergeCells(app, "merge");
      case "unmerge": return fmt.mergeCells(app, "unmerge");
      case "wrap": return fmt.toggle(app, "wrap", "Wrap text");
      case "rowHeight": return app.openDialog("size", {axis: "row"});
      case "colWidth": return app.openDialog("size", {axis: "col"});
      case "autofitCol": return structure.autofit(app, "col", context.ctx);
      case "autofitRow": return structure.autofit(app, "row", context.ctx);
      case "hideRow": return structure.hide(app, "row");
      case "hideCol": return structure.hide(app, "col");
      case "unhideRow": return structure.unhide(app, "row");
      case "unhideCol": return structure.unhide(app, "col");
      case "sortAsc": return data.sortActive(app, false);
      case "sortDesc": return data.sortActive(app, true);
      case "sortCustom": return app.openDialog("sort");
      case "filter": return data.toggleFilter(app);
      case "clearFilter": return data.clearFilterCriteria(app);
      case "validation": return app.openDialog("validation");
      case "removeDuplicates": { const {removed, kept} = data.removeDuplicates(app); return app.notify(removed ? `Removed ${removed} duplicate ${removed === 1 ? "row" : "rows"}; ${kept} unique ${kept === 1 ? "row" : "rows"} remain` : "No duplicates found"); }
      case "freezeTop": return structure.freeze(app, "top");
      case "freezeLeft": return structure.freeze(app, "left");
      case "freezeBoth": return structure.freeze(app, "both");
      case "unfreeze": return structure.freeze(app, "none");
      case "gridlines": return wb.transact("Gridlines", () => wb.record(() => { sheet.gridlines = !sheet.gridlines; }, () => { sheet.gridlines = !sheet.gridlines; }));
      case "formulas": wb.showFormulas = !wb.showFormulas; return wb.touch();
      case "zoomIn": return setZoom(app, sheet.zoom + ZOOM_STEP);
      case "zoomOut": return setZoom(app, sheet.zoom - ZOOM_STEP);
      case "zoomReset": return setZoom(app, 1);
      case "help": return app.openDialog("help");
      case "bold": return fmt.toggle(app, "bold", "Bold");
      case "italic": return fmt.toggle(app, "italic", "Italic");
      case "underline": return fmt.toggle(app, "underline", "Underline");
      case "strike": return fmt.toggle(app, "strike", "Strikethrough");
      case "alignLeft": return fmt.align(app, "left");
      case "alignCenter": return fmt.align(app, "center");
      case "alignRight": return fmt.align(app, "right");
      case "indentMore": return fmt.indent(app, 1);
      case "indentLess": return fmt.indent(app, -1);
      case "currency": return fmt.toggleNumberFormat(app, fmt.CURRENCY_FORMAT);
      case "percent": return fmt.toggleNumberFormat(app, fmt.PERCENT_FORMAT);
      case "comma": return fmt.toggleNumberFormat(app, fmt.COMMA_FORMAT);
      case "decimalsMore": return fmt.stepDecimals(app, 1);
      case "decimalsLess": return fmt.stepDecimals(app, -1);
      case "editCell": return app.startEdit("edit");
      case "selectColumn": return app.selectColumns(app.selection.active.c, app.selection.active.c, true);
      case "selectRow": return app.selectRows(app.selection.active.r, app.selection.active.r, true);
      default: throw new Error(`Unknown command "${id}"`);
    }
  });
}
