/**
 * The open workbook: the formula engine (HyperFormula holds every cell's content and computes values, dependency
 * recalculation included) plus each sheet's metadata (styles, sizes, merges, freeze, rules, filters, charts), with one
 * undo history over both. Every edit goes through transact(), which records how to undo it.
 *
 * Reactivity: Svelte watches `version` (bumped after every change) and `sheets` / `active`; the heavy per-cell data stays
 * in plain Maps the canvas grid reads directly.
 */
import {HyperFormula} from "hyperformula";
import {newId} from "./ids.js";
import {MAX_ROWS, MAX_COLS, cellKey, keyCell, parseRange, rangeName, quoteSheet, intersect, inRange} from "./addr.js";
import {Axis} from "./axis.js";
import {intern, applyPatch, layer} from "./styles.js";
import {formatValue, DEFAULT_FORMATS} from "./numfmt.js";
import {shiftFormula, adjustForSheetRename} from "./formula-ref.js";
import {DOC_FORMAT, DOC_VERSION, emptyDoc} from "./doc.js";
import {registerExtraFunctions} from "./hf-plugins.js";
import {engineFormula} from "./input.js";

export const DEFAULT_COL_WIDTH = 64;  // px at 100% zoom, Excel's default column (8.43 characters of Calibri 11)
export const DEFAULT_ROW_HEIGHT = 20;  // px at 100% zoom, Excel's default row (15 pt)

const HF_CONFIG = {
  licenseKey: "gpl-v3",  // HyperFormula 3.x is GPLv3; 4.x needs a commercial key, so the app stays on 3.5
  maxRows: MAX_ROWS, maxColumns: MAX_COLS,
  undoLimit: Infinity,  // the app's own history decides; the engine keeps every step it is asked to
  dateFormats: ["YYYY-MM-DD", "MM/DD/YYYY", "MM/DD/YY", "DD-MMM-YYYY"],
  timeFormats: ["hh:mm", "hh:mm:ss.sss"],
  functionArgSeparator: ",", decimalSeparator: ".", thousandSeparator: "",
  currencySymbol: ["$"],
  precisionRounding: 10,
  useColumnIndex: true,  // fast exact-match lookups over long columns (the 100,000-row demo)
};

/**
 * Pure function. What the engine stores for a cell's raw content: formulas and numbers as they are; text with a leading
 * apostrophe, so the engine never reads "00123" or "2024-01-01" typed as text as a number or a date.
 *
 * @example toEngine("=A1*2") // "=A1*2"
 * @example toEngine("=IF(TRUE,1,2)") // "=IF(TRUE(),1,2)"
 * @example toEngine("00123") // "'00123"
 * @example toEngine(42) // 42
 */
export const toEngine = raw => typeof raw === "string" && raw.startsWith("=") ? engineFormula(raw) : typeof raw === "string" && raw !== "" ? "'" + raw : raw === "" ? null : raw;

/**
 * Pure function. The engine's serialized content back to the app's raw value (drops the text apostrophe).
 *
 * @example fromEngine("'00123") // "00123"
 * @example fromEngine("=SUM(A1:A3)") // "=SUM(A1:A3)"
 * @example fromEngine(undefined) // null
 */
export const fromEngine = content => typeof content === "string" && content.startsWith("'") ? content.slice(1) : content ?? null;

/**
 * Pure function. A copy of a sheet's metadata maps and arrays, for undoing structural edits.
 */
const META_KEYS = ["styles", "colStyles", "rowStyles", "colWidths", "rowHeights", "hiddenRows", "hiddenCols", "merges", "cf", "validations", "filter", "charts", "freeze", "sheetStyle"];
function snapshotMeta(sheet) {
  const out = {};
  for (const key of META_KEYS) {
    const v = sheet[key];
    out[key] = v instanceof Map ? new Map(v) : v instanceof Set ? new Set(v) : v;
  }
  return out;
}

/** One sheet's metadata. Contents live in the engine under `name`. */
export class Sheet {
  constructor(name) {
    this.uid = newId("sh");
    this.name = name;
    this.styles = new Map();  // cellKey -> Style
    this.colStyles = new Map();
    this.rowStyles = new Map();
    this.sheetStyle = undefined;
    this.colWidths = new Map();
    this.rowHeights = new Map();
    this.hiddenRows = new Set();
    this.hiddenCols = new Set();
    this.filterHidden = new Set();  // rows the autofilter hides (derived from filter)
    this.merges = [];  // [{r1, c1, r2, c2}]
    this.freeze = {rows: 0, cols: 0};
    this.gridlines = true;
    this.zoom = 1;
    this.tabColor = undefined;
    this.cf = [];
    this.validations = [];
    this.filter = null;  // {range: {r1, c1, r2, c2}, criteria: {[colOffset]: {values?: string[]}}}
    this.charts = [];
    this.selection = {active: {r: 0, c: 0}, ranges: [{r1: 0, c1: 0, r2: 0, c2: 0}]};
    this.scroll = {x: 0, y: 0};
    this.axesDirty = true;
    this.mergeIndex = null;
  }

  /** Query. Row axis (heights, hidden and filtered rows), rebuilt after a change. */
  get rows() { if (this.axesDirty) this.rebuildAxes(); return this._rows; }
  /** Query. Column axis. */
  get cols() { if (this.axesDirty) this.rebuildAxes(); return this._cols; }
  /** Command. Rebuild both axes from the size maps. */
  rebuildAxes() {
    this._rows = new Axis(DEFAULT_ROW_HEIGHT, this.rowHeights, [this.hiddenRows, this.filterHidden]);
    this._cols = new Axis(DEFAULT_COL_WIDTH, this.colWidths, [this.hiddenCols]);
    this.axesDirty = false;
  }

  /**
   * Query. The merge covering a cell, or null. Indexed by row band for speed.
   */
  mergeAt(r, c) {
    if (!this.merges.length) return null;
    if (!this.mergeIndex) {
      this.mergeIndex = new Map();
      for (const m of this.merges) for (let row = m.r1; row <= m.r2; row++) {
        if (!this.mergeIndex.has(row)) this.mergeIndex.set(row, []);
        this.mergeIndex.get(row).push(m);
      }
    }
    const band = this.mergeIndex.get(r);
    return band?.find(m => c >= m.c1 && c <= m.c2) ?? null;
  }
}

export class Workbook {
  sheets = $state([]);
  active = $state(0);
  version = $state(0);  // bumped after every change; the grid and toolbar redraw from it
  title = $state("Untitled");
  dirty = $state(false);
  canUndo = $state(false);
  canRedo = $state(false);
  undoLabel = $state("");
  redoLabel = $state("");
  showFormulas = $state(false);

  constructor(doc = emptyDoc()) {
    registerExtraFunctions();
    this.load(doc);
  }

  /** Query. The active sheet. */
  get sheet() { return this.sheets[this.active]; }

  /** Query. Engine sheet id of a sheet. */
  hfId(sheet) { return this.hf.getSheetId(sheet.name); }

  // ---------------------------------------------------------------- loading and saving

  /**
   * Command. Replace everything with a workbook document (clears the undo history).
   *
   * @param {import('./doc.js').WorkbookDoc} doc
   */
  load(doc) {
    if (doc.format !== DOC_FORMAT) throw new Error(`Not a Penguin Sheets document (format "${doc.format}")`);
    const styles = (doc.styles ?? []).map(intern);
    const style = index => index === undefined || index === null ? undefined : styles[index];
    const contents = {};
    const sheets = doc.sheets.map(sd => {
      const sheet = new Sheet(sd.name);
      const rows = [];
      for (const [r, c, raw, s] of sd.cells ?? []) {
        if (raw !== null && raw !== undefined && raw !== "") (rows[r] ??= [])[c] = toEngine(raw);
        if (s !== undefined && s !== null && styles[s] && Object.keys(styles[s]).length) sheet.styles.set(cellKey(r, c), styles[s]);
      }
      for (let r = 0; r < rows.length; r++) rows[r] ??= [];
      contents[sd.name] = rows;
      for (const [c, s] of Object.entries(sd.colStyles ?? {})) sheet.colStyles.set(Number(c), style(s));
      for (const [r, s] of Object.entries(sd.rowStyles ?? {})) sheet.rowStyles.set(Number(r), style(s));
      sheet.sheetStyle = style(sd.sheetStyle);
      for (const [c, w] of Object.entries(sd.colWidths ?? {})) sheet.colWidths.set(Number(c), w);
      for (const [r, h] of Object.entries(sd.rowHeights ?? {})) sheet.rowHeights.set(Number(r), h);
      sheet.hiddenRows = new Set(sd.hiddenRows ?? []);
      sheet.hiddenCols = new Set(sd.hiddenCols ?? []);
      sheet.merges = (sd.merges ?? []).map(text => { const {r1, c1, r2, c2} = parseRange(text); return {r1, c1, r2, c2}; });
      sheet.freeze = {rows: sd.freeze?.rows ?? 0, cols: sd.freeze?.cols ?? 0};
      sheet.gridlines = sd.gridlines ?? true;
      sheet.zoom = sd.zoom ?? 1;
      sheet.tabColor = sd.tabColor;
      sheet.cf = structuredClone(sd.cf ?? []);
      sheet.validations = structuredClone(sd.validations ?? []);
      sheet.charts = structuredClone(sd.charts ?? []).map(chart => ({...chart, id: chart.id ?? newId("ch")}));
      if (sd.filter) {
        const {r1, c1, r2, c2} = parseRange(sd.filter.range);
        sheet.filter = {range: {r1, c1, r2, c2}, criteria: structuredClone(sd.filter.criteria ?? {})};
      }
      if (sd.selection) {
        const active = parseRange(sd.selection.active);
        sheet.selection = {active: {r: active.r1, c: active.c1}, ranges: sd.selection.ranges.map(text => { const {r1, c1, r2, c2} = parseRange(text); return {r1, c1, r2, c2}; })};
      }
      return sheet;
    });
    this.hf?.destroy();
    this.hf = HyperFormula.buildFromSheets(contents, HF_CONFIG, (doc.names ?? []).map(({name, expression}) => ({name, expression})));
    this.sheets = sheets;
    for (const sheet of sheets) if (sheet.filter) this.applyFilter(sheet);
    this.active = Math.min(doc.activeSheet ?? 0, sheets.length - 1);
    this.title = doc.title ?? "Untitled";
    this.undoStack = [];
    this.redoStack = [];
    this.entry = null;
    this.dirty = false;
    this.syncHistory();
    this.touch();
  }

  /**
   * Query. The workbook as a document (what Save writes).
   *
   * @returns {import('./doc.js').WorkbookDoc}
   */
  toDoc() {
    const styles = [], index = new Map();
    const ref = style => {
      if (!style || !Object.keys(style).length) return undefined;
      if (!index.has(style)) { index.set(style, styles.length); styles.push(style); }
      return index.get(style);
    };
    const mapOut = (map, fn = v => v) => Object.fromEntries([...map].map(([k, v]) => [k, fn(v)]).filter(([, v]) => v !== undefined));
    const sheets = this.sheets.map(sheet => {
      const id = this.hfId(sheet);
      const cells = [];
      const {height, width} = this.hf.getSheetDimensions(id);
      const serialized = this.hf.getSheetSerialized(id);
      const seen = new Set();
      for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
        const raw = fromEngine(serialized[r]?.[c]);
        const s = ref(sheet.styles.get(cellKey(r, c)));
        if (raw === null && s === undefined) continue;
        cells.push(s === undefined ? [r, c, raw] : [r, c, raw, s]);
        seen.add(cellKey(r, c));
      }
      for (const [key, style] of sheet.styles) if (!seen.has(key)) { const {r, c} = keyCell(key); const s = ref(style); if (s !== undefined) cells.push([r, c, null, s]); }
      const sd = {name: sheet.name, cells};
      if (sheet.colStyles.size) sd.colStyles = mapOut(sheet.colStyles, ref);
      if (sheet.rowStyles.size) sd.rowStyles = mapOut(sheet.rowStyles, ref);
      if (sheet.sheetStyle) sd.sheetStyle = ref(sheet.sheetStyle);
      if (sheet.colWidths.size) sd.colWidths = mapOut(sheet.colWidths);
      if (sheet.rowHeights.size) sd.rowHeights = mapOut(sheet.rowHeights);
      if (sheet.hiddenRows.size) sd.hiddenRows = [...sheet.hiddenRows];
      if (sheet.hiddenCols.size) sd.hiddenCols = [...sheet.hiddenCols];
      if (sheet.merges.length) sd.merges = sheet.merges.map(rangeName);
      if (sheet.freeze.rows || sheet.freeze.cols) sd.freeze = {...sheet.freeze};
      if (!sheet.gridlines) sd.gridlines = false;
      if (sheet.zoom !== 1) sd.zoom = sheet.zoom;
      if (sheet.tabColor) sd.tabColor = sheet.tabColor;
      if (sheet.cf.length) sd.cf = structuredClone(sheet.cf);
      if (sheet.validations.length) sd.validations = structuredClone(sheet.validations);
      if (sheet.filter) sd.filter = {range: rangeName(sheet.filter.range), criteria: structuredClone(sheet.filter.criteria)};
      if (sheet.charts.length) sd.charts = structuredClone(sheet.charts);
      sd.selection = {active: rangeName({r1: sheet.selection.active.r, c1: sheet.selection.active.c, r2: sheet.selection.active.r, c2: sheet.selection.active.c}), ranges: sheet.selection.ranges.map(rangeName)};
      return sd;
    });
    const names = this.hf.getAllNamedExpressionsSerialized().filter(n => n.scope === undefined).map(({name, expression}) => ({name, expression}));
    return {format: DOC_FORMAT, version: DOC_VERSION, title: this.title, styles, sheets, activeSheet: this.active, ...(names.length ? {names} : {})};
  }

  // ---------------------------------------------------------------- reading cells

  /**
   * Query. Computed value of a cell: number, string, boolean, null, or {error, message}.
   */
  value(sheet, r, c) {
    this.settle();
    const v = this.hf.getCellValue({sheet: this.hfId(sheet), row: r, col: c});
    return v !== null && typeof v === "object" ? {error: v.value, message: v.message} : v;
  }

  /**
   * Command. End the engine's suspended evaluation if a step still has it suspended: the engine refuses to read computed
   * values until it has caught up, and a step that writes and then reads (a filter's rows, an autofit) must see its own
   * writes. The rest of that step then evaluates as it writes; a step that never reads keeps the fast batched path.
   */
  settle() {
    if (this.hf.isEvaluationSuspended()) this.hf.resumeEvaluation();
  }

  /** Query. Raw content: the formula text, number, text or boolean, or null. */
  raw(sheet, r, c) {
    this.settle();
    return fromEngine(this.hf.getCellSerialized({sheet: this.hfId(sheet), row: r, col: c}));
  }

  /** Query. Whether a cell holds a formula. */
  isFormula(sheet, r, c) {
    return this.hf.doesCellHaveFormula({sheet: this.hfId(sheet), row: r, col: c});
  }

  /** Query. Effective style of a cell: sheet, column, row and cell layers. */
  style(sheet, r, c) {
    return layer(sheet.sheetStyle, sheet.colStyles.get(c), sheet.rowStyles.get(r), sheet.styles.get(cellKey(r, c)));
  }

  /**
   * Query. Number format that applies: the cell's own, else the one the engine infers for a date, time, currency or
   * percent result (as Excel formats =TODAY() as a date).
   */
  numFmt(sheet, r, c, style = this.style(sheet, r, c), value) {
    if (style.numFmt) return style.numFmt;
    if (typeof value !== "number") return "General";
    this.settle();
    const type = this.hf.getCellValueDetailedType({sheet: this.hfId(sheet), row: r, col: c});
    return DEFAULT_FORMATS[type] ?? "General";
  }

  /**
   * Query. What the cell shows: {text, color, overflow}. `width` is the number of characters that fit (General shortens).
   */
  display(sheet, r, c, width = Infinity) {
    if (this.showFormulas && this.isFormula(sheet, r, c)) return {text: this.raw(sheet, r, c), color: null};
    const value = this.value(sheet, r, c);
    if (value === null) return {text: "", color: null};
    return formatValue(value, this.numFmt(sheet, r, c, undefined, value), width);
  }

  /** Query. Used extent of a sheet: last row and column with content or a cell format, plus one; at least {rows: 0, cols: 0}. */
  extent(sheet) {
    const {height, width} = this.hf.getSheetDimensions(this.hfId(sheet));
    let rows = height, cols = width;
    for (const key of sheet.styles.keys()) { const {r, c} = keyCell(key); rows = Math.max(rows, r + 1); cols = Math.max(cols, c + 1); }
    for (const m of sheet.merges) { rows = Math.max(rows, m.r2 + 1); cols = Math.max(cols, m.c2 + 1); }
    return {rows, cols};
  }

  /** Query. Content extent only (what Ctrl+End reaches). */
  contentExtent(sheet) {
    const {height, width} = this.hf.getSheetDimensions(this.hfId(sheet));
    return {rows: height, cols: width};
  }

  /** Query. Whether a cell has no content. */
  isEmpty(sheet, r, c) {
    return this.hf.isCellEmpty({sheet: this.hfId(sheet), row: r, col: c});
  }

  /**
   * Query. Values of a range given as text ("A1:B5" on `sheet`, or "Other!A1:B5"), as a 2D array; {error} if it does not parse.
   */
  rangeValues(text, sheet = this.sheet) {
    const range = parseRange(text.replace(/^=/, ""));
    if (!range) return {error: `"${text}" is not a range`};
    const target = range.sheet ? this.sheets.find(s => s.name.toLowerCase() === range.sheet.toLowerCase()) : sheet;
    if (!target) return {error: `No sheet named "${range.sheet}"`};
    const ext = this.contentExtent(target);
    const r2 = Math.min(range.r2, Math.max(range.r1, ext.rows - 1)), c2 = Math.min(range.c2, Math.max(range.c1, ext.cols - 1));
    const out = [];
    for (let r = range.r1; r <= r2; r++) { const row = []; for (let c = range.c1; c <= c2; c++) row.push(this.value(target, r, c)); out.push(row); }
    return out;
  }

  /**
   * Query. Evaluate a formula as if typed in a cell of `sheet` (relative references move from the rule's top-left by dRow, dCol).
   */
  evalFormula(formula, sheet = this.sheet, dRow = 0, dCol = 0) {
    const shifted = dRow || dCol ? shiftFormula(formula, dRow, dCol) : formula;
    this.settle();
    const v = this.hf.calculateFormula(engineFormula(shifted.startsWith("=") ? shifted : "=" + shifted), this.hfId(sheet));
    if (Array.isArray(v)) return v[0]?.[0] ?? null;
    return v !== null && typeof v === "object" ? {error: v.value} : v;
  }

  // ---------------------------------------------------------------- history

  /**
   * Command. Run an edit as one undo step. Inside, change contents with setContents()/engine helpers and metadata with
   * record(); both log how to undo. Bumps the version afterwards.
   *
   * @param {string} label - What Undo will say ("Typing", "Bold", "Sort")
   * @param {() => void} fn
   */
  transact(label, fn) {
    if (this.entry) return fn();  // nested: part of the outer step
    const entry = this.entry = {label, hfOps: 0, undo: [], redo: [], sheet: this.active};
    this.hf.suspendEvaluation();
    try { fn(); } finally {
      this.settle();
      this.entry = null;
      if (entry.hfOps || entry.undo.length) { this.undoStack.push(entry); this.redoStack = []; this.dirty = true; }
      this.syncHistory();
      this.touch();
    }
  }

  /**
   * Command. Apply a metadata change now and log its inverse in the current step.
   *
   * @param {() => void} redo - applies the change
   * @param {() => void} undo - reverts it
   */
  record(redo, undo) {
    redo();
    if (this.entry) { this.entry.redo.push(redo); this.entry.undo.push(undo); }
  }

  /** Command. Run an engine operation inside the current step (counted, so undo replays the engine's own undo). */
  engine(fn) {
    if (!this.entry) throw new Error("Engine edits must run inside transact()");
    fn(this.hf);
    this.entry.hfOps += 1;
  }

  /** Command. Undo the last step. */
  undo() { this.replay(this.undoStack, this.redoStack, "undo"); }
  /** Command. Redo the last undone step. */
  redo() { this.replay(this.redoStack, this.undoStack, "redo"); }

  /** Command. Move one step from one stack to the other, replaying engine and metadata changes. */
  replay(from, to, direction) {
    const entry = from.pop();
    if (!entry) return;
    this.hf.suspendEvaluation();
    if (direction === "undo") {
      for (let i = entry.undo.length - 1; i >= 0; i--) entry.undo[i]();
      for (let i = 0; i < entry.hfOps; i++) this.hf.undo();
    } else {
      for (let i = 0; i < entry.hfOps; i++) this.hf.redo();
      for (const fn of entry.redo) fn();
    }
    this.settle();
    to.push(entry);
    this.active = Math.min(entry.sheet, this.sheets.length - 1);
    for (const sheet of this.sheets) { sheet.axesDirty = true; sheet.mergeIndex = null; if (sheet.filter) this.applyFilter(sheet); }
    this.dirty = true;
    this.syncHistory();
    this.touch();
  }

  /** Command. Mirror the stacks into the reactive flags the toolbar shows. */
  syncHistory() {
    this.canUndo = this.undoStack.length > 0;
    this.canRedo = this.redoStack.length > 0;
    this.undoLabel = this.undoStack.at(-1)?.label ?? "";
    this.redoLabel = this.redoStack.at(-1)?.label ?? "";
  }

  /** Command. Tell the views something changed. */
  touch() { this.version += 1; }

  // ---------------------------------------------------------------- contents

  /**
   * Command. Write raw contents (2D array, row-major) with the top-left at r, c. Raw "=..." is a formula.
   */
  setContents(sheet, r, c, rows) {
    const id = this.hfId(sheet);
    this.engine(hf => hf.setCellContents({sheet: id, row: r, col: c}, rows.map(row => row.map(toEngine))));
  }

  /** Query. Raw contents of a range as a 2D array. */
  rawRange(sheet, {r1, c1, r2, c2}) {
    this.settle();
    const id = this.hfId(sheet);
    const out = [];
    for (let r = r1; r <= r2; r++) { const row = []; for (let c = c1; c <= c2; c++) row.push(fromEngine(this.hf.getCellSerialized({sheet: id, row: r, col: c}))); out.push(row); }
    return out;
  }

  /**
   * Command. Clear the contents of ranges (formats stay). Whole columns/rows are clipped to the used extent.
   */
  clearContents(sheet, ranges) {
    const ext = this.contentExtent(sheet);
    this.transact("Clear", () => {
      for (const range of ranges) {
        const g = intersect(range, {r1: 0, c1: 0, r2: Math.max(0, ext.rows - 1), c2: Math.max(0, ext.cols - 1)});
        if (!g) continue;
        this.setContents(sheet, g.r1, g.c1, Array.from({length: g.r2 - g.r1 + 1}, () => Array(g.c2 - g.c1 + 1).fill(null)));
      }
    });
  }

  // ---------------------------------------------------------------- styles

  /**
   * Command (inside a step). Set cell-layer styles, logging the old ones.
   *
   * @param {Sheet} sheet
   * @param {Map<number, object|undefined>} changes - cellKey -> new style (undefined removes)
   */
  setStyles(sheet, changes) {
    const before = new Map();
    for (const key of changes.keys()) before.set(key, sheet.styles.get(key));
    const write = map => () => { for (const [key, style] of map) { if (style && Object.keys(style).length) sheet.styles.set(key, style); else sheet.styles.delete(key); } };
    this.record(write(changes), write(before));
  }

  /** Command (inside a step). Set one entry of a Map-valued sheet field (colStyles, colWidths...) with undo. */
  setEntry(sheet, field, key, value) {
    const old = sheet[field].get(key);
    const put = v => () => { if (v === undefined) sheet[field].delete(key); else sheet[field].set(key, v); sheet.axesDirty = true; };
    this.record(put(value), put(old));
  }

  /** Command (inside a step). Replace a whole sheet field (merges, cf, freeze, filter...) with undo. */
  setField(sheet, field, value) {
    const old = sheet[field];
    const put = v => () => { sheet[field] = v; sheet.axesDirty = true; sheet.mergeIndex = null; if (field === "filter" || field === "hiddenRows") this.applyFilter(sheet); };
    this.record(put(value), put(old));
  }

  /**
   * Command. Apply a style patch (keys set to null remove) to ranges. Whole columns, rows or the sheet go to that layer
   * (and to the cells already formatted there), so formatting column A never writes a million cells.
   *
   * @param {Sheet} sheet
   * @param {Array<{r1, c1, r2, c2}>} ranges
   * @param {object|((style: object, r: number, c: number) => object)} patch - a patch, or a function giving the patch per cell
   * @param {string} label
   */
  formatRanges(sheet, ranges, patch, label = "Format") {
    const patchFor = typeof patch === "function" ? patch : () => patch;
    this.transact(label, () => {
      const changes = new Map();
      const patchCell = (r, c) => {
        const key = cellKey(r, c);
        const base = changes.has(key) ? changes.get(key) : sheet.styles.get(key) ?? intern({});
        changes.set(key, applyPatch(base, patchFor(this.style(sheet, r, c), r, c)));
      };
      for (const g of ranges) {
        const wholeCols = g.r1 === 0 && g.r2 === MAX_ROWS - 1, wholeRows = g.c1 === 0 && g.c2 === MAX_COLS - 1;
        if (wholeCols && wholeRows) {
          this.setField(sheet, "sheetStyle", applyPatch(sheet.sheetStyle ?? {}, patchFor(sheet.sheetStyle ?? {}, 0, 0)));
          for (const [c, s] of sheet.colStyles) this.setEntry(sheet, "colStyles", c, applyPatch(s, patchFor(s, 0, c)));
          for (const [r, s] of sheet.rowStyles) this.setEntry(sheet, "rowStyles", r, applyPatch(s, patchFor(s, r, 0)));
          for (const key of sheet.styles.keys()) { const {r, c} = keyCell(key); patchCell(r, c); }
        } else if (wholeCols) {
          for (let c = g.c1; c <= g.c2; c++) { const s = sheet.colStyles.get(c) ?? {}; this.setEntry(sheet, "colStyles", c, applyPatch(s, patchFor(s, 0, c))); }
          for (const key of sheet.styles.keys()) { const {r, c} = keyCell(key); if (c >= g.c1 && c <= g.c2) patchCell(r, c); }
          for (const r of sheet.rowStyles.keys()) for (let c = g.c1; c <= g.c2; c++) patchCell(r, c);  // a row format would otherwise win over the new column format
        } else if (wholeRows) {
          for (let r = g.r1; r <= g.r2; r++) { const s = sheet.rowStyles.get(r) ?? {}; this.setEntry(sheet, "rowStyles", r, applyPatch(s, patchFor(s, r, 0))); }
          for (const key of sheet.styles.keys()) { const {r, c} = keyCell(key); if (r >= g.r1 && r <= g.r2) patchCell(r, c); }
        } else {
          for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) patchCell(r, c);
        }
      }
      if (changes.size) this.setStyles(sheet, changes);
    });
  }

  /** Command. Remove all formats from ranges (cell layer; whole columns/rows also clear that layer). */
  clearFormats(sheet, ranges) {
    this.transact("Clear formats", () => {
      const changes = new Map();
      for (const g of ranges) {
        const wholeCols = g.r1 === 0 && g.r2 === MAX_ROWS - 1, wholeRows = g.c1 === 0 && g.c2 === MAX_COLS - 1;
        if (wholeCols) for (let c = g.c1; c <= g.c2; c++) if (sheet.colStyles.has(c)) this.setEntry(sheet, "colStyles", c, undefined);
        if (wholeRows) for (let r = g.r1; r <= g.r2; r++) if (sheet.rowStyles.has(r)) this.setEntry(sheet, "rowStyles", r, undefined);
        if (wholeCols && wholeRows) this.setField(sheet, "sheetStyle", undefined);
        for (const key of sheet.styles.keys()) { const {r, c} = keyCell(key); if (inRange(g, r, c)) changes.set(key, undefined); }
      }
      if (changes.size) this.setStyles(sheet, changes);
    });
  }

  // ---------------------------------------------------------------- sheets

  /** Pure-ish query. A sheet name not yet used ("Sheet4"). */
  freeName(base = "Sheet") {
    const taken = new Set(this.sheets.map(s => s.name.toLowerCase()));
    for (let n = 1; ; n++) if (!taken.has(`${base}${n}`.toLowerCase())) return `${base}${n}`;
  }

  /** Command. Add a sheet at the end and open it. */
  addSheet(name = this.freeName()) {
    const at = this.sheets.length;
    this.transact("New sheet", () => {
      this.engine(hf => hf.addSheet(name));
      const sheet = new Sheet(name);
      this.record(() => { this.sheets.splice(at, 0, sheet); this.active = at; }, () => { this.sheets.splice(at, 1); this.active = Math.min(at - 1, this.sheets.length - 1); });
    });
  }

  /** Command. Delete a sheet (not the last one). */
  removeSheet(index) {
    if (this.sheets.length === 1) throw new Error("A workbook keeps at least one sheet");
    const sheet = this.sheets[index];
    this.transact("Delete sheet", () => {
      this.engine(hf => hf.removeSheet(this.hfId(sheet)));
      this.record(() => { this.sheets.splice(index, 1); this.active = Math.min(this.active, this.sheets.length - 1); }, () => { this.sheets.splice(index, 0, sheet); this.active = index; });
    });
  }

  /**
   * Command. Rename a sheet; formulas follow (the engine), and so do chart ranges and list sources that name it.
   * Throws a readable Error for an empty, duplicate or invalid name.
   */
  renameSheet(index, name) {
    name = name.trim();
    const sheet = this.sheets[index], old = sheet.name;
    if (!name) throw new Error("A sheet needs a name");
    if (/[\\/?*[\]:]/.test(name)) throw new Error("Sheet names cannot contain \\ / ? * [ ] :");
    if (this.sheets.some((s, i) => i !== index && s.name.toLowerCase() === name.toLowerCase())) throw new Error(`"${name}" is already a sheet name`);
    if (name === old) return;
    this.transact("Rename sheet", () => {
      this.engine(hf => hf.renameSheet(this.hfId(sheet), name));
      const rename = (from, to) => () => {
        sheet.name = to;
        for (const s of this.sheets) {
          for (const chart of s.charts) chart.range = adjustForSheetRename("=" + chart.range, from, to).slice(1);
          for (const v of s.validations) if (v.source?.startsWith("=")) v.source = adjustForSheetRename(v.source, from, to);
        }
      };
      this.record(rename(old, name), rename(name, old));
    });
  }

  /** Command. Move a sheet tab to a new position. */
  moveSheet(from, to) {
    if (from === to) return;
    this.transact("Move sheet", () => {
      const move = (a, b) => () => { const [s] = this.sheets.splice(a, 1); this.sheets.splice(b, 0, s); this.active = b; };
      this.record(move(from, to), move(to, from));
    });
  }

  /** Command. Copy a sheet (contents, formats and rules) next to it. */
  duplicateSheet(index) {
    const source = this.sheets[index];
    const copyName = (() => { for (let n = 2; ; n++) { const candidate = `${source.name} (${n})`; if (!this.sheets.some(s => s.name.toLowerCase() === candidate.toLowerCase())) return candidate; } })();
    this.transact("Duplicate sheet", () => {
      this.engine(hf => hf.addSheet(copyName));
      const sheet = new Sheet(copyName);
      Object.assign(sheet, snapshotMeta(source));
      sheet.cf = structuredClone(source.cf); sheet.validations = structuredClone(source.validations);
      sheet.charts = structuredClone(source.charts).map(chart => ({...chart, id: newId("ch"), range: chart.range.replace(new RegExp(`^'?${source.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}'?!`), quoteSheet(copyName) + "!")}));
      sheet.filter = structuredClone(source.filter);
      sheet.freeze = {...source.freeze}; sheet.gridlines = source.gridlines; sheet.zoom = source.zoom; sheet.tabColor = source.tabColor;
      const id = this.hfId(source);
      const {height, width} = this.hf.getSheetDimensions(id);
      const at = index + 1;
      this.record(() => { this.sheets.splice(at, 0, sheet); this.active = at; }, () => { this.sheets.splice(at, 1); this.active = index; });
      this.settle();
      if (height && width) this.engine(hf => hf.setSheetContent(hf.getSheetId(copyName), hf.getSheetSerialized(id)));
      if (sheet.filter) this.applyFilter(sheet);
    });
  }

  /** Command. Set a sheet's tab colour (or undefined). */
  setTabColor(index, color) {
    const sheet = this.sheets[index];
    this.transact("Tab colour", () => this.setField(sheet, "tabColor", color));
  }

  // ---------------------------------------------------------------- rows and columns

  /**
   * Command. Insert (count > 0) or delete (count < 0) rows or columns at `at`. The engine moves formulas; metadata keys
   * and ranges move here.
   *
   * @param {Sheet} sheet
   * @param {'row'|'col'} axis
   * @param {number} at
   * @param {number} count
   */
  shift(sheet, axis, at, count) {
    const label = `${count > 0 ? "Insert" : "Delete"} ${axis === "row" ? "rows" : "columns"}`;
    this.transact(label, () => {
      const id = this.hfId(sheet);
      if (axis === "row") this.engine(hf => count > 0 ? hf.addRows(id, [at, count]) : hf.removeRows(id, [at, -count]));
      else this.engine(hf => count > 0 ? hf.addColumns(id, [at, count]) : hf.removeColumns(id, [at, -count]));
      const before = snapshotMeta(sheet);
      const otherCharts = this.sheets.filter(s => s !== sheet).map(s => [s, structuredClone(s.charts)]);
      shiftSheetMeta(sheet, axis, at, count);
      for (const s of this.sheets) if (s !== sheet) for (const chart of s.charts) chart.range = shiftRangeText(chart.range, axis, at, count, sheet.name) ?? chart.range;
      const after = snapshotMeta(sheet);
      const afterCharts = this.sheets.filter(s => s !== sheet).map(s => [s, structuredClone(s.charts)]);
      const restore = (meta, charts) => () => { Object.assign(sheet, snapshotMeta(meta)); for (const [s, list] of charts) s.charts = structuredClone(list); sheet.axesDirty = true; sheet.mergeIndex = null; this.applyFilter(sheet); };
      this.record(restore(after, afterCharts), restore(before, otherCharts));
    });
  }

  /** Command. Set sizes (px at 100%) of rows or columns; undefined restores the default. */
  setSizes(sheet, axis, indexes, size, label = "Resize") {
    const field = axis === "row" ? "rowHeights" : "colWidths";
    this.transact(label, () => { for (const i of indexes) this.setEntry(sheet, field, i, size); });
  }

  /** Command. Hide or show rows or columns. */
  setHidden(sheet, axis, indexes, hidden) {
    const field = axis === "row" ? "hiddenRows" : "hiddenCols";
    const next = new Set(sheet[field]);
    for (const i of indexes) hidden ? next.add(i) : next.delete(i);
    this.transact(hidden ? "Hide" : "Unhide", () => this.setField(sheet, field, next));
  }

  // ---------------------------------------------------------------- merges, freeze

  /**
   * Command. Merge each range (or each row of it when `across`); keeps the top-left content as Excel does.
   */
  merge(sheet, ranges, {across = false, center = false} = {}) {
    this.transact("Merge", () => {
      const parts = across ? ranges.flatMap(g => Array.from({length: g.r2 - g.r1 + 1}, (_, i) => ({r1: g.r1 + i, c1: g.c1, r2: g.r1 + i, c2: g.c2}))) : ranges;
      const keep = sheet.merges.filter(m => !parts.some(p => intersect(p, m)));
      const added = parts.filter(p => p.r1 !== p.r2 || p.c1 !== p.c2);
      for (const p of added) {
        const rows = this.rawRange(sheet, p);
        if (rows.flat().slice(1).some(v => v !== null)) {
          const cleared = rows.map((row, i) => row.map((v, j) => (i || j) ? null : v));
          this.setContents(sheet, p.r1, p.c1, cleared);
        }
      }
      this.setField(sheet, "merges", [...keep, ...added]);
      if (center) this.formatRanges(sheet, added, {hAlign: "center"});
    });
  }

  /** Command. Remove merges that overlap the ranges. */
  unmerge(sheet, ranges) {
    this.transact("Unmerge", () => this.setField(sheet, "merges", sheet.merges.filter(m => !ranges.some(g => intersect(g, m)))));
  }

  /** Command. Freeze rows above and columns left (0, 0 unfreezes). */
  setFreeze(sheet, rows, cols) {
    this.transact(rows || cols ? "Freeze panes" : "Unfreeze panes", () => this.setField(sheet, "freeze", {rows, cols}));
  }

  // ---------------------------------------------------------------- filter

  /**
   * Command. Recompute which rows the autofilter hides (no undo step: derived from sheet.filter).
   */
  applyFilter(sheet) {
    const hidden = new Set();
    const f = sheet.filter;
    if (f) {
      const active = Object.entries(f.criteria ?? {}).filter(([, crit]) => crit && (crit.values || crit.condition));
      if (active.length) {
        const sets = active.map(([offset, crit]) => [Number(offset), crit.values ? new Set(crit.values) : null, crit.condition]);
        for (let r = f.range.r1 + 1; r <= f.range.r2; r++) {
          for (const [offset, values, condition] of sets) {
            const c = f.range.c1 + offset;
            const text = this.display(sheet, r, c).text;
            if ((values && !values.has(text)) || (condition && !matchCondition(condition, text, this.value(sheet, r, c)))) { hidden.add(r); break; }
          }
        }
      }
    }
    sheet.filterHidden = hidden;
    sheet.axesDirty = true;
  }

  /** Command. Turn the autofilter on for a range (with its header row), or off (null). */
  setFilter(sheet, range) {
    this.transact(range ? "Filter" : "Remove filter", () => this.setField(sheet, "filter", range ? {range, criteria: {}} : null));
  }

  /** Command. Set the criteria of one filter column (offset in the range), or clear it with null. */
  setFilterCriteria(sheet, offset, criteria) {
    const f = sheet.filter;
    const next = {...f, criteria: {...f.criteria}};
    if (criteria) next.criteria[offset] = criteria; else delete next.criteria[offset];
    this.transact("Filter", () => this.setField(sheet, "filter", next));
  }

  /**
   * Command. Sort the rows of a range by keys; formulas move with their rows (relative references shift), formats too.
   *
   * @param {Sheet} sheet
   * @param {{r1, c1, r2, c2}} range - rows to sort (no header)
   * @param {Array<{col: number, desc: boolean}>} keys - absolute column indexes, most significant first
   */
  sortRange(sheet, range, keys) {
    const rows = [];
    for (let r = range.r1; r <= range.r2; r++) rows.push({r, keys: keys.map(k => this.value(sheet, r, k.col))});
    const order = rows.slice().sort((a, b) => {
      for (let i = 0; i < keys.length; i++) {
        const d = compareValues(a.keys[i], b.keys[i]);
        if (d) return keys[i].desc && !isBlank(a.keys[i]) && !isBlank(b.keys[i]) ? -d : d;  // blanks stay last either way, as in Excel
      }
      return a.r - b.r;
    });
    if (order.every((row, i) => row.r === range.r1 + i)) return;
    const raw = this.rawRange(sheet, range);
    const contents = order.map((row, i) => raw[row.r - range.r1].map(v => typeof v === "string" && v.startsWith("=") ? shiftFormula(v, range.r1 + i - row.r, 0) : v));
    this.transact("Sort", () => {
      this.setContents(sheet, range.r1, range.c1, contents);
      const changes = new Map();
      order.forEach((row, i) => {
        for (let c = range.c1; c <= range.c2; c++) changes.set(cellKey(range.r1 + i, c), sheet.styles.get(cellKey(row.r, c)));
      });
      this.setStyles(sheet, changes);
    });
  }
}

/**
 * Pure function. Excel's sort order: numbers < text (case-insensitive) < booleans < errors < blanks.
 *
 * @example compareValues(2, 10) // -8
 * @example compareValues("b", "A") > 0 // true
 * @example compareValues(null, 5) > 0 // true (blanks last)
 */
export function compareValues(a, b) {
  const rank = v => isBlank(v) ? 4 : typeof v === "number" ? 0 : typeof v === "string" ? 1 : typeof v === "boolean" ? 2 : 3;
  const ra = rank(a), rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (ra === 0) return a - b;
  if (ra === 1) return a.localeCompare(b, undefined, {sensitivity: "base", numeric: true});
  if (ra === 2) return Number(a) - Number(b);
  return 0;
}
const isBlank = v => v === null || v === "";

/**
 * Pure function. Whether a filter condition holds for a cell ({op: 'contains'|'notContains'|'begins'|'ends'|'eq'|'neq'|'gt'|'lt'|'gte'|'lte', value}).
 *
 * @example matchCondition({op: "contains", value: "ar"}, "Garden", "Garden") // true
 * @example matchCondition({op: "gt", value: "10"}, "12", 12) // true
 */
export function matchCondition({op, value}, text, raw) {
  const t = text.toLowerCase(), v = String(value).toLowerCase(), n = Number(value);
  const num = typeof raw === "number" && value !== "" && !Number.isNaN(n);
  switch (op) {
    case "contains": return t.includes(v);
    case "notContains": return !t.includes(v);
    case "begins": return t.startsWith(v);
    case "ends": return t.endsWith(v);
    case "eq": return num ? raw === n : t === v;
    case "neq": return num ? raw !== n : t !== v;
    case "gt": return num && raw > n;
    case "lt": return num && raw < n;
    case "gte": return num && raw >= n;
    case "lte": return num && raw <= n;
    default: throw new Error(`Unknown filter condition "${op}"`);
  }
}

/**
 * Pure function. Move an index for an insert (count > 0) or delete (count < 0) at `at`; null if deleted.
 *
 * @example shiftIndex(5, 2, 3) // 8
 * @example shiftIndex(1, 2, 3) // 1
 * @example shiftIndex(3, 2, -2) // null
 * @example shiftIndex(6, 2, -2) // 4
 */
export function shiftIndex(i, at, count) {
  if (i < at) return i;
  if (count < 0 && i < at - count) return null;
  return i + count;
}

/**
 * Pure function. Move a range's span on one axis for an insert or delete; null when it is deleted entirely.
 * An insert inside a range grows it; a delete shrinks it, as Excel does for formats and rules.
 *
 * @example shiftSpan(2, 5, 3, 2) // [2, 7]
 * @example shiftSpan(2, 5, 0, -1) // [1, 4]
 * @example shiftSpan(2, 3, 2, -5) // null
 */
export function shiftSpan(lo, hi, at, count) {
  if (count > 0) return [lo >= at ? lo + count : lo, hi >= at ? hi + count : hi];
  const end = at - count;  // first index after the deleted block
  const keep = i => i < at ? i : i >= end ? i + count : null;
  let a = keep(lo), b = keep(hi);
  if (a === null && b === null) return lo < at || hi >= end ? [at, at - 1 + (hi >= end ? hi + count - at + 1 : 0)] : null;
  if (a === null) a = at;
  if (b === null) b = at - 1;
  return a <= b ? [a, b] : null;
}

/**
 * Pure function. A range moved for an insert/delete on one axis, or null if removed.
 *
 * @example shiftRange({r1: 2, c1: 0, r2: 4, c2: 1}, "row", 0, 2) // {r1: 4, c1: 0, r2: 6, c2: 1}
 */
export function shiftRange(g, axis, at, count) {
  const [lo, hi] = axis === "row" ? [g.r1, g.r2] : [g.c1, g.c2];
  const span = (axis === "row" ? g.r2 === MAX_ROWS - 1 && g.r1 === 0 : g.c2 === MAX_COLS - 1 && g.c1 === 0) ? [lo, hi] : shiftSpan(lo, hi, at, count);
  if (!span) return null;
  return axis === "row" ? {...g, r1: span[0], r2: span[1]} : {...g, c1: span[0], c2: span[1]};
}

/**
 * Pure function. A range text moved for an insert/delete; keeps its sheet prefix. With `onlySheet`, ranges naming
 * another sheet are left as they are. Returns null if the range was deleted.
 *
 * @example shiftRangeText("Data!B2:B10", "row", 0, 1, "Data") // "Data!B3:B11"
 * @example shiftRangeText("B2:B10", "col", 0, 1) // "C2:C10"
 */
export function shiftRangeText(text, axis, at, count, onlySheet) {
  const g = parseRange(text);
  if (!g) return text;
  if (onlySheet !== undefined && g.sheet.toLowerCase() !== onlySheet.toLowerCase()) return text;
  const moved = shiftRange(g, axis, at, count);
  if (!moved) return null;
  return (g.sheet ? quoteSheet(g.sheet) + "!" : "") + rangeName(moved);
}

/**
 * Command. Move one sheet's metadata for an insert/delete of rows or columns (mutates the sheet).
 */
function shiftSheetMeta(sheet, axis, at, count) {
  const remap = (map, keyFn) => { const out = new Map(); for (const [k, v] of map) { const nk = keyFn(k); if (nk !== null) out.set(nk, v); } return out; };
  const remapSet = set => new Set([...set].map(i => shiftIndex(i, at, count)).filter(i => i !== null));
  if (axis === "row") {
    sheet.styles = remap(sheet.styles, key => { const {r, c} = keyCell(key); const nr = shiftIndex(r, at, count); return nr === null ? null : cellKey(nr, c); });
    sheet.rowStyles = remap(sheet.rowStyles, r => shiftIndex(r, at, count));
    sheet.rowHeights = remap(sheet.rowHeights, r => shiftIndex(r, at, count));
    sheet.hiddenRows = remapSet(sheet.hiddenRows);
    if (sheet.freeze.rows > at) sheet.freeze = {...sheet.freeze, rows: Math.max(at, sheet.freeze.rows + count)};
  } else {
    sheet.styles = remap(sheet.styles, key => { const {r, c} = keyCell(key); const nc = shiftIndex(c, at, count); return nc === null ? null : cellKey(r, nc); });
    sheet.colStyles = remap(sheet.colStyles, c => shiftIndex(c, at, count));
    sheet.colWidths = remap(sheet.colWidths, c => shiftIndex(c, at, count));
    sheet.hiddenCols = remapSet(sheet.hiddenCols);
    if (sheet.freeze.cols > at) sheet.freeze = {...sheet.freeze, cols: Math.max(at, sheet.freeze.cols + count)};
  }
  sheet.merges = sheet.merges.map(m => shiftRange(m, axis, at, count)).filter(m => m && (m.r1 !== m.r2 || m.c1 !== m.c2));
  const shiftRules = list => list.map(rule => ({...rule, ranges: rule.ranges.map(text => shiftRangeText(text, axis, at, count)).filter(Boolean)})).filter(rule => rule.ranges.length);
  sheet.cf = shiftRules(sheet.cf);
  sheet.validations = shiftRules(sheet.validations);
  if (sheet.filter) {
    const range = shiftRange(sheet.filter.range, axis, at, count);
    sheet.filter = range ? {...sheet.filter, range} : null;
  }
  sheet.charts = sheet.charts.map(chart => {
    const range = shiftRangeText(chart.range, axis, at, count, sheet.name) ?? chart.range;
    const key = axis === "row" ? "r" : "c";
    const anchor = {...chart.anchor, [key]: shiftIndex(chart.anchor[key], at, count) ?? at};
    return {...chart, range, anchor};
  });
  sheet.axesDirty = true;
  sheet.mergeIndex = null;
}
