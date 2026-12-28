/**
 * The app controller: the open workbook plus everything the screen shows about it (selection, the cell being edited, the
 * clipboard, the find bar, the open file, messages). Components read its fields and call its methods; bigger commands
 * (formatting, structure, data tools, clipboard, files) are functions in ../commands that take the controller.
 */
import {Workbook} from "./workbook.svelte.js";
import {emptyDoc} from "./doc.js";
import {parseInput, dateToSerial, engineFormula} from "./input.js";
import {formatKind, formatValue} from "./numfmt.js";
import {ruleAt, checkValue} from "./validation.js";
import {MAX_ROWS, MAX_COLS, cellName, parseRange, rangeName, toRange, inRange, quoteSheet} from "./addr.js";
import {sheetPrefix} from "./formula-ref.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {stepFrom} from "../grid/nav.js";

const SECONDS_PER_DAY = 86400;
const MESSAGE_MS = 4000;  // how long a status message stays before it fades

/**
 * Pure function. A selection state for one cell.
 *
 * @example cellSelection(2, 1) // {active: {r: 2, c: 1}, focus: {r: 2, c: 1}, ranges: [{r1: 2, c1: 1, r2: 2, c2: 1}]}
 */
export const cellSelection = (r, c) => ({active: {r, c}, focus: {r, c}, ranges: [{r1: r, c1: c, r2: r, c2: c}]});

export class Controller {
  wb;
  selection = $state(cellSelection(0, 0));
  edit = $state(null);  // {text, caret, mode: 'enter'|'edit'|'point', from: 'cell'|'bar', r, c, sheet, caretNonce, point}
  clip = $state(null);  // {payload, sheet: Sheet, range, cut}: what Copy/Cut last took
  message = $state(null);  // {text, kind: 'info'|'error', n}
  dialog = $state(null);  // {name, payload, n}: the dialog to open; App.svelte watches it
  findOpen = $state(false);
  findRequest = $state({replace: false, n: 0});  // bumped each time Find or Replace is asked for, so an open find bar takes focus again
  guide = $state(null);  // {x} or {y}: the line a header resize drag shows
  fillPreview = $state(null);  // the range a fill-handle drag would fill
  findCurrent = $state(null);  // {sheet, r, c}: the match the find bar is on
  selectedChart = $state(null);  // id of the chart the user picked, or null
  fileName = $state("");
  busy = $state("");  // text of the "working" overlay, or ""
  grid = null;  // set by Grid.svelte: {pageRows(), pageCols(), reveal(r, c)}
  fileHandle = null;
  tabOrigin = null;  // column where a run of Tab presses began: Enter then returns to it on the next row, as in a form
  pasteValuesNext = false;  // Ctrl+Shift+V was pressed: the paste event that follows pastes values only
  #messageTimer = 0;
  #dialogCount = 0;

  constructor(doc = emptyDoc()) {
    this.wb = new Workbook(doc);
    this.resetView();
  }

  /** Query. The active sheet. */
  get sheet() { return this.wb.sheet; }
  /** Query. The active cell's merge-expanded range as a one-cell range. */
  get active() { return this.selection.active; }
  /** Query. The last selected range, which is where formats and tools act first. */
  get range() { return this.selection.ranges[this.selection.ranges.length - 1]; }

  // ---------------------------------------------------------------- messages and dialogs

  /**
   * Command. Show a message in the status bar for a few seconds.
   *
   * @param {string} text
   * @param {'info'|'error'} [kind]
   */
  notify(text, kind = "info") {
    clearTimeout(this.#messageTimer);
    this.message = {text, kind, n: ++this.#dialogCount};
    this.#messageTimer = setTimeout(() => { this.message = null; }, MESSAGE_MS);
  }

  /** Command. Ask App.svelte to open a dialog (`sort`, `find`, `chart`, `cf`, `validation`, `numfmt`, `function`, `size`, `help`). */
  openDialog(name, payload = null) { this.dialog = {name, payload, n: ++this.#dialogCount}; }

  /** Command. Show the find bar (with its replace row when `replace`) and send the keyboard to it. */
  requestFind(replace) {
    this.findOpen = true;
    this.findRequest = {replace, n: this.findRequest.n + 1};
  }

  /** Command. Run an action; an Error it throws shows in the status bar and in the console, never silently. */
  async guard(fn) {
    try { return await fn(); } catch (error) { console.error(error); this.notify(error.message, "error"); }
  }

  // ---------------------------------------------------------------- selection

  /** Command. Load the active sheet's saved selection into the live one (after a sheet switch or a file load). */
  resetView() {
    const saved = this.wb.sheet.selection;
    const active = saved.active, last = saved.ranges[saved.ranges.length - 1];
    const corner = active.r === last.r1 && active.c === last.c1 ? {r: last.r2, c: last.c2} : {r: last.r1, c: last.c1};
    this.selection = {active: {...active}, focus: corner, ranges: saved.ranges.map(g => ({...g}))};
  }

  /** Command. Keep the sheet's own record of the selection in step (it is saved with the file). */
  #remember() {
    this.wb.sheet.selection = {active: {...this.selection.active}, ranges: this.selection.ranges.map(g => ({...g}))};
  }

  /** Command. Select a single cell (its merge counts as the cell) and scroll to it. */
  selectCell(r, c, reveal = true) {
    const m = this.sheet.mergeAt(r, c);
    const [rr, cc] = m ? [m.r1, m.c1] : [r, c];
    this.tabOrigin = null;
    this.selection = cellSelection(rr, cc);
    this.#remember();
    if (reveal) this.grid?.reveal(rr, cc);
  }

  /** Command. Replace the selection by ranges (the last holds the focus corner, the first cell of the last is active). */
  selectRanges(ranges, active = {r: ranges[ranges.length - 1].r1, c: ranges[ranges.length - 1].c1}, focus) {
    const last = ranges[ranges.length - 1];
    this.selection = {active, focus: focus ?? (active.r === last.r1 && active.c === last.c1 ? {r: last.r2, c: last.c2} : {r: last.r1, c: last.c1}), ranges};
    this.#remember();
  }

  /** Command. Select a range given as text ("B2:D9", "Sheet2!A1"), the name box's job. Throws when it is not a reference. */
  selectText(text) {
    const g = parseRange(text.trim());
    if (!g) throw new Error(`"${text}" is not a cell or range`);
    if (g.sheet) {
      const index = this.wb.sheets.findIndex(s => s.name.toLowerCase() === g.sheet.toLowerCase());
      if (index < 0) throw new Error(`No sheet named "${g.sheet}"`);
      this.switchSheet(index);
    }
    this.selectRanges([{r1: g.r1, c1: g.c1, r2: g.r2, c2: g.c2}]);
    this.grid?.reveal(g.r1, g.c1);
  }

  /**
   * Command. Move the active cell by (dr, dc), skipping hidden cells; with `extend`, move the focus corner of the
   * last range instead (Shift+Arrow). Inside a multi-cell selection (`within`), Tab and Enter cycle through it. With a single
   * cell, Enter after a run of Tab presses goes to the row below, in the column where the run began.
   */
  move(dr, dc, {extend = false, within = false} = {}) {
    const sel = this.selection;
    if (extend) {
      const focus = stepFrom(this.sheet, sel.focus, dr, dc);
      this.extendTo(focus.r, focus.c);
      return;
    }
    if (within) {
      const g = this.range, multi = g.r1 !== g.r2 || g.c1 !== g.c2 || sel.ranges.length > 1;
      if (multi) {
        const next = cycleWithin(this.selection, this.sheet, dr, dc);
        this.selection = {...sel, active: next, focus: next};
        this.#remember();
        this.grid?.reveal(next.r, next.c);
        return;
      }
    }
    const tabbing = within && dr === 0 && dc !== 0, returning = within && dc === 0 && dr > 0 && this.tabOrigin !== null;
    const origin = tabbing ? this.tabOrigin ?? sel.active.c : null;
    const to = stepFrom(this.sheet, returning ? {r: sel.active.r, c: this.tabOrigin} : sel.active, dr, dc);
    this.selectCell(to.r, to.c);
    this.tabOrigin = origin;
  }

  /** Command. Stretch the last range from the active cell to (r, c), as Shift+click or a drag. */
  extendTo(r, c) {
    const sel = this.selection, ranges = sel.ranges.slice();
    let g = toRange(sel.active, {r, c});
    g = this.#withMerges(g);
    ranges[ranges.length - 1] = g;
    this.selection = {active: sel.active, focus: {r, c}, ranges};
    this.#remember();
    this.grid?.reveal(r, c);
  }

  /** Query. A range grown to take in every merge that it touches (as Excel does, repeating until stable). */
  #withMerges(g) {
    let out = {...g};
    for (let grew = true; grew;) {
      grew = false;
      for (const m of this.sheet.merges) {
        if (m.r1 <= out.r2 && m.r2 >= out.r1 && m.c1 <= out.c2 && m.c2 >= out.c1 && (m.r1 < out.r1 || m.r2 > out.r2 || m.c1 < out.c1 || m.c2 > out.c2)) {
          out = {r1: Math.min(out.r1, m.r1), c1: Math.min(out.c1, m.c1), r2: Math.max(out.r2, m.r2), c2: Math.max(out.c2, m.c2)};
          grew = true;
        }
      }
    }
    return out;
  }

  /** Command. Add a range to the selection (Ctrl+click or Ctrl+drag start); its first cell becomes active. */
  addRange(r, c) {
    const ranges = [...this.selection.ranges, {r1: r, c1: c, r2: r, c2: c}];
    this.selection = {active: {r, c}, focus: {r, c}, ranges};
    this.#remember();
  }

  /** Command. Select whole columns c1..c2 (a column header click or Ctrl+Space). */
  selectColumns(c1, c2, keepActive = false) {
    const g = {r1: 0, c1: Math.min(c1, c2), r2: MAX_ROWS - 1, c2: Math.max(c1, c2)};
    const active = keepActive ? this.selection.active : {r: this.#topVisibleRow(), c: g.c1};
    this.selectRanges([g], active, {r: MAX_ROWS - 1, c: c2});
  }

  /** Command. Select whole rows r1..r2. */
  selectRows(r1, r2, keepActive = false) {
    const g = {r1: Math.min(r1, r2), c1: 0, r2: Math.max(r1, r2), c2: MAX_COLS - 1};
    const active = keepActive ? this.selection.active : {r: g.r1, c: this.#leftVisibleCol()};
    this.selectRanges([g], active, {r: r2, c: MAX_COLS - 1});
  }

  /** Command. Select the whole sheet. */
  selectAll() { this.selectRanges([{r1: 0, c1: 0, r2: MAX_ROWS - 1, c2: MAX_COLS - 1}], this.selection.active, {r: MAX_ROWS - 1, c: MAX_COLS - 1}); }

  #topVisibleRow() { return this.sheet.freeze.rows ? 0 : this.grid?.firstRow() ?? 0; }
  #leftVisibleCol() { return this.sheet.freeze.cols ? 0 : this.grid?.firstCol() ?? 0; }

  /** Query. The selection as text, "A1" or "B2:D9" (the name box shows it); a whole-column selection reads "B:B". */
  selectionText() {
    const g = this.range, one = g.r1 === g.r2 && g.c1 === g.c2;
    if (g.r1 === 0 && g.r2 === MAX_ROWS - 1 && g.c1 === 0 && g.c2 === MAX_COLS - 1) return "A1:XFD1048576";
    if (g.r1 === 0 && g.r2 === MAX_ROWS - 1) return rangeName(g);
    if (one) return cellName(g.r1, g.c1);
    const m = this.sheet.mergeAt(g.r1, g.c1);
    if (m && m.r1 === g.r1 && m.c1 === g.c1 && m.r2 === g.r2 && m.c2 === g.c2) return cellName(g.r1, g.c1);
    return rangeName(g);
  }

  /** Query. Each selected range clipped to the used area, for commands that read every cell (a whole-column range is a million rows). */
  usedRanges(ranges = this.selection.ranges) {
    const ext = this.wb.extent(this.sheet);
    return ranges.map(g => ({r1: g.r1, c1: g.c1, r2: Math.min(g.r2, Math.max(g.r1, ext.rows - 1)), c2: Math.min(g.c2, Math.max(g.c1, ext.cols - 1))}));
  }

  // ---------------------------------------------------------------- sheets

  /** Command. Open sheet `index`; a formula being typed keeps going (its references can point at other sheets). */
  switchSheet(index) {
    if (index === this.wb.active) return;
    if (this.edit && !(this.edit.text.startsWith("=") && this.edit.mode !== "edit")) this.commitEdit();
    this.wb.active = index;
    this.resetView();
  }

  /** Command. Make the controller's views follow a workbook that was replaced, an undo that changed sheets, or a load. */
  afterLoad(name = "") {
    this.edit = null;
    this.clip = null;
    this.fileName = name;
    this.resetView();
  }

  // ---------------------------------------------------------------- reading what a cell shows for editing

  /**
   * Query. The text a cell offers for editing: a formula or text as written; a number as Excel shows it in the formula bar
   * (dates, times and percents in their format, other numbers to 15 digits).
   *
   * @param {number} r
   * @param {number} c
   * @returns {string}
   *
   * @example editText(0, 0) // "=SUM(B1:B9)" for a formula cell; "3/15/2024" for a date cell
   */
  editText(r, c) {
    const wb = this.wb, sheet = this.sheet;
    const raw = wb.raw(sheet, r, c);
    if (raw === null) return "";
    if (typeof raw === "boolean") return raw ? "TRUE" : "FALSE";
    if (typeof raw === "string") return raw.startsWith("=") || (raw[0] !== "'" && parseInput(raw).raw === raw) ? raw : "'" + raw;  // text that would read as a number, date or TRUE keeps its apostrophe
    const code = wb.numFmt(sheet, r, c, undefined, raw);
    const kind = formatKind(code);
    if (kind === "date" || kind === "datetime" || kind === "time" || kind === "percent") return formatValue(raw, code).text;
    return String(Number(raw.toPrecision(15)));
  }

  // ---------------------------------------------------------------- editing

  /**
   * Command. Begin editing the active cell.
   *
   * @param {'enter'|'edit'} mode - enter: typing replaces the cell, arrows move to other cells; edit: arrows move the caret
   * @param {string} [text] - the starting text; default the cell's own
   * @param {'cell'|'bar'} [from] - which input has the caret
   */
  startEdit(mode, text, from = "cell") {
    if (this.edit) return;
    const {r, c} = this.selection.active;
    const m = this.sheet.mergeAt(r, c), rr = m ? m.r1 : r, cc = m ? m.c1 : c;
    const value = text ?? this.editText(rr, cc);
    this.edit = {text: value, caret: value.length, caretNonce: 0, mode, from, r: rr, c: cc, sheet: this.wb.active, point: null, pointCursor: null};
    this.grid?.reveal(rr, cc);
  }

  /** Command. Replace the text being edited (the inputs call this on every keystroke) and forget the reference being pointed at. */
  setEditText(text, caret = text.length) {
    if (!this.edit) return;
    this.edit.text = text;
    this.edit.caret = caret;
    this.edit.point = null;
    this.edit.pointCursor = null;
  }

  /**
   * Command. Put a reference into the formula being edited at the caret (or over the one just pointed at): the grid calls
   * this as the pointer clicks or drags cells, and as arrow keys move through them.
   */
  pointReference(range) {
    const e = this.edit;
    const g = {r1: range.r1, c1: range.c1, r2: range.r2, c2: range.c2};
    const own = this.wb.active === e.sheet;
    const prefix = own ? "" : sheetPrefix(this.wb.sheets[this.wb.active].name);
    const single = g.r1 === g.r2 && g.c1 === g.c2;
    const text = prefix + (single ? cellName(g.r1, g.c1) : rangeName(g));
    const at = e.point ?? {start: e.caret, end: e.caret};
    e.text = e.text.slice(0, at.start) + text + e.text.slice(at.end);
    e.caret = at.start + text.length;
    e.point = {start: at.start, end: e.caret};
    e.mode = "point";
    e.caretNonce++;
  }

  /**
   * Command. Point at cells while a formula is typed: the reference from `anchor` to `focus` goes into the text. The grid
   * calls this for a click or drag on a cell; pointMove() for an arrow key.
   */
  pointTo(anchor, focus) {
    this.edit.pointCursor = {anchor, focus};
    const keep = this.edit.pointCursor;
    this.pointReference(toRange(anchor, focus));
    this.edit.pointCursor = keep;
  }

  /** Command. Arrow key while pointing: the pointed cell moves one step (Shift stretches the range from where it started). */
  pointMove(dr, dc, extend) {
    const e = this.edit;
    const start = e.pointCursor ?? {anchor: {r: e.r, c: e.c}, focus: {r: e.r, c: e.c}};
    const focus = stepFrom(this.sheet, start.focus, dr, dc);
    this.pointTo(extend ? start.anchor : focus, focus);
    this.grid?.reveal(focus.r, focus.c);
  }

  /** Command. Abandon the edit. */
  cancelEdit() { this.edit = null; }

  /**
   * Command (async: validation may ask). Write the edit into its cell. Returns false when the entry was refused and the edit
   * stays open: data validation (Stop), a formula the engine cannot read, a sheet name that no longer exists.
   *
   * @returns {Promise<boolean>}
   */
  async commitEdit() {
    const e = this.edit;
    if (!e) return true;
    const sheet = this.wb.sheets[e.sheet], wb = this.wb;
    const typed = e.text;
    const parsed = parseInput(typed, {year: new Date().getFullYear()});
    if (typeof parsed.raw === "string" && parsed.raw.startsWith("=") && !wb.hf.validateFormula(engineFormula(parsed.raw))) {
      await ask("Formula problem", `"${typed}" is not a formula that can be calculated. Check the brackets, commas and names.`, [{value: "ok", label: "OK"}]);
      return false;
    }
    const rule = ruleAt(sheet.validations, e.r, e.c);
    if (rule && !(await this.#passesValidation(rule, typed, parsed, e))) return false;
    this.edit = null;
    if (wb.sheets[e.sheet] !== wb.sheet) { wb.active = e.sheet; this.resetView(); }
    if (typed === this.editText(e.r, e.c)) return true;  // nothing changed
    wb.transact("Typing", () => {
      wb.setContents(sheet, e.r, e.c, [[parsed.raw]]);
      if (parsed.numFmt && !wb.style(sheet, e.r, e.c).numFmt) wb.formatRanges(sheet, [{r1: e.r, c1: e.c, r2: e.r, c2: e.c}], {numFmt: parsed.numFmt});
    });
    return true;
  }

  /** Command (async). Check the entry against the cell's validation rule; Stop refuses, Warning and Information ask. Returns whether to go on. */
  async #passesValidation(rule, typed, parsed, e) {
    const wb = this.wb, sheet = wb.sheets[e.sheet];
    const ctx = {r: e.r, c: e.c, evalFormula: (formula, dRow, dCol) => wb.evalFormula(formula, sheet, dRow, dCol), rangeValues: text => wb.rangeValues(text, sheet).flat()};
    const result = checkValue(rule, parsed.raw === null ? "" : typed.startsWith("=") ? typed : parsed.raw, ctx);
    if (result.ok) return true;
    if (result.style === "stop") {
      const choice = await ask("Invalid entry", result.message, [{value: "cancel", label: "Cancel"}, {value: "retry", label: "Retry"}]);
      if (choice === "cancel") this.edit = null;
      return false;
    }
    const choice = await ask(result.style === "warning" ? "Check this entry" : "Entry notice", `${result.message}\n\nKeep this value?`, [{value: "no", label: "No"}, {value: "yes", label: "Yes"}]);
    return choice === "yes";
  }

  // ---------------------------------------------------------------- history

  /** Command. Undo the last step; shows what was undone. Commits a pending edit first. */
  undo() { if (this.edit) this.cancelEdit(); const label = this.wb.undoLabel; if (!this.wb.canUndo) return; this.wb.undo(); this.#afterHistory(`Undid ${label.toLowerCase()}`); }
  /** Command. Redo the last undone step. */
  redo() { if (this.edit) this.cancelEdit(); const label = this.wb.redoLabel; if (!this.wb.canRedo) return; this.wb.redo(); this.#afterHistory(`Redid ${label.toLowerCase()}`); }
  #afterHistory(text) {
    this.notify(text);
    this.resetView();
  }

  // ---------------------------------------------------------------- whole-workbook actions

  /** Query. Text of the sheet reference for a range in the workbook ("Sales!A1:D9") for charts and rules. */
  qualified(g, sheet = this.sheet) { return `${quoteSheet(sheet.name)}!${rangeName(g)}`; }

  /** Query. A range as A1 text ("B2:D9"); used for the ranges of rules and charts. */
  rangeText(g) { return rangeName(g); }

  /** Command. Put today's date (or the time now) into the active cell, with a format that shows it. */
  insertNow(time) {
    const now = new Date(), {r, c} = this.selection.active;
    const date = dateToSerial(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const clock = (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) / SECONDS_PER_DAY;
    this.wb.transact(time ? "Insert time" : "Insert date", () => {
      this.wb.setContents(this.sheet, r, c, [[time ? clock : date]]);
      this.wb.formatRanges(this.sheet, [{r1: r, c1: c, r2: r, c2: c}], {numFmt: time ? "h:mm AM/PM" : "m/d/yyyy"});
    });
  }

  /** Command (async). Enter a value into a cell as if typed (list choices from a validation dropdown): validated, then written. */
  async enterValue(r, c, text) {
    this.selectCell(r, c);
    this.startEdit("enter", text);
    return this.commitEdit();
  }

  /** Query. Whether (r, c) is inside the selection. */
  isSelected(r, c) { return this.selection.ranges.some(g => inRange(g, r, c)); }
}

/**
 * Pure function. The next active cell when Tab or Enter cycles inside a multi-cell selection: right (dc) or down (dr)
 * through the active range, wrapping to the next row or column and on to the next range; Shift reverses.
 *
 * @param {{active: {r: number, c: number}, ranges: Array<{r1, c1, r2, c2}>}} selection
 * @param {object} sheet - for merges and hidden axes
 * @param {number} dr - 1 or -1 (Enter) or 0
 * @param {number} dc - 1 or -1 (Tab) or 0
 * @returns {{r: number, c: number}}
 *
 * @example cycleWithin({active: {r: 0, c: 0}, ranges: [{r1: 0, c1: 0, r2: 1, c2: 1}]}, sheet, 0, 1) // {r: 0, c: 1}
 * @example cycleWithin({active: {r: 0, c: 1}, ranges: [{r1: 0, c1: 0, r2: 1, c2: 1}]}, sheet, 0, 1) // {r: 1, c: 0}
 */
export function cycleWithin(selection, sheet, dr, dc) {
  const {active, ranges} = selection;
  const index = Math.max(0, ranges.findIndex(g => inRange(g, active.r, active.c)));
  const g = ranges[index];
  const rowMajor = dc !== 0, step = dr + dc;
  let {r, c} = active;
  for (let guard = 0; guard < (g.r2 - g.r1 + 1) * (g.c2 - g.c1 + 1) + 1; guard++) {
    if (rowMajor) { c += step; if (c > g.c2) { c = g.c1; r++; } else if (c < g.c1) { c = g.c2; r--; } }
    else { r += step; if (r > g.r2) { r = g.r1; c++; } else if (r < g.r1) { r = g.r2; c--; } }
    if (r > g.r2 || c > g.c2 || r < g.r1 || c < g.c1) {  // past the end of this range: the next range, wrapping
      const next = ranges[(index + (step > 0 ? 1 : ranges.length - 1)) % ranges.length];
      return step > 0 ? {r: next.r1, c: next.c1} : {r: next.r2, c: next.c2};
    }
    if (sheet.rows.size(r) > 0 && sheet.cols.size(c) > 0) { const m = sheet.mergeAt(r, c); return m ? {r: m.r1, c: m.c1} : {r, c}; }
  }
  return active;
}
