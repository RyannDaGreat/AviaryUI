/**
 * Copy, cut and paste. Copy puts TSV and an HTML table on the system clipboard (so other spreadsheets paste values and
 * formats) and keeps the app's own payload, so pasting back here keeps formulas, formats and merges. Cut-paste moves the
 * cells with the engine, so formulas that point at them follow.
 */
import {copyPayload, parseClipboard, isOwnClipboard, pasteCells} from "../lib/clipboard.js";
import {parseInput} from "../lib/input.js";
import {applyPatch} from "../lib/styles.js";
import {intersect, cellKey, MAX_ROWS, MAX_COLS} from "../lib/addr.js";

/**
 * Command. Copy or cut the last selected range. With a clipboard event (Ctrl+C / Ctrl+X through the page's own input)
 * the data goes into the event; without one (a menu), the async clipboard API is used when the page is allowed to.
 *
 * @param {object} app
 * @param {boolean} cut
 * @param {ClipboardEvent} [event]
 */
export async function copySelection(app, cut, event) {
  const range = {...app.range};
  const payload = copyPayload(app.wb, app.sheet, range);
  app.clip = {payload, sheet: app.sheet, range, cut};
  if (event) {
    event.clipboardData.setData("text/plain", payload.text);
    event.clipboardData.setData("text/html", payload.html);
    event.preventDefault();
    return;
  }
  if (navigator.clipboard?.write) {
    await navigator.clipboard.write([new ClipboardItem({"text/plain": new Blob([payload.text], {type: "text/plain"}), "text/html": new Blob([payload.html], {type: "text/html"})})]);
  } else app.notify("Copied inside Penguin Sheets only: this page may not use the system clipboard (it needs https or localhost). Use Ctrl+C to copy out.");
}

/**
 * Query (async). What the system clipboard holds, when the page may read it from a menu click; null otherwise.
 *
 * @returns {Promise<{text: string, html: string}|null>}
 */
async function readSystemClipboard() {
  if (!navigator.clipboard?.read) return null;
  const out = {text: "", html: ""};
  for (const item of await navigator.clipboard.read()) {
    if (item.types.includes("text/html")) out.html = await (await item.getType("text/html")).text();
    if (item.types.includes("text/plain")) out.text = await (await item.getType("text/plain")).text();
  }
  return out;
}

/**
 * Command (async). Paste. `data` is what a paste event carried ({text, html}); from a menu it is read from the system
 * clipboard when allowed, else the app's own last copy is pasted.
 *
 * @param {object} app
 * @param {'all'|'values'|'formulas'|'formats'|'transpose'|'values+numfmt'} mode
 * @param {{text: string, html: string}|null} [data]
 */
export async function pasteInto(app, mode = "all", data = null) {
  const clip = app.clip;
  data ??= await readSystemClipboard();
  if (!data && !clip) throw new Error("Nothing to paste. Copy cells first, or press Ctrl+V.");
  const own = clip && (!data || isOwnClipboard(data.text, clip.payload.internal));
  const dest = {r: app.range.r1, c: app.range.c1};
  if (own) return pasteInternal(app, clip, mode, dest);
  if (mode !== "all" && mode !== "values" && mode !== "formulas" && mode !== "formats") throw new Error(`Paste ${mode} works on cells copied inside Penguin Sheets`);
  return pasteExternal(app, parseClipboard(data), mode, dest);
}

/** Command. Paste what the app copied itself, tiled over a selection that is a whole multiple of it. */
function pasteInternal(app, clip, mode, dest) {
  const {wb} = app, sheet = app.sheet, internal = clip.payload.internal;
  const plan = pasteCells(internal, dest.r, dest.c, mode);
  const sel = app.range, selRows = sel.r2 - sel.r1 + 1, selCols = sel.c2 - sel.c1 + 1;
  const tiles = mode !== "transpose" && selRows % plan.rows === 0 && selCols % plan.cols === 0 && (selRows > plan.rows || selCols > plan.cols)
    ? Array.from({length: selRows / plan.rows}, (_, i) => Array.from({length: selCols / plan.cols}, (_, j) => ({r: sel.r1 + i * plan.rows, c: sel.c1 + j * plan.cols}))).flat()
    : [dest];
  const moving = clip.cut && mode === "all" && tiles.length === 1;
  wb.transact(clip.cut ? "Move" : "Paste", () => {
    if (moving) moveCells(app, clip, dest);
    else for (const at of tiles) writePlan(app, sheet, pasteCells(internal, at.r, at.c, mode), at);
    if (clip.cut && !moving) clearSource(app, clip);
  });
  const last = tiles[tiles.length - 1];
  const end = {r1: tiles[0].r, c1: tiles[0].c, r2: Math.min(last.r + plan.rows - 1, MAX_ROWS - 1), c2: Math.min(last.c + plan.cols - 1, MAX_COLS - 1)};
  if (clip.cut) app.clip = null;
  app.selectRanges([end], {r: end.r1, c: end.c1});
}

/** Command (inside a step). Write a paste plan: contents, formats, merges. Cells past the sheet's edge are dropped. */
function writePlan(app, sheet, plan, at) {
  const {wb} = app;
  const fits = (r, c) => r < MAX_ROWS && c < MAX_COLS;
  if (plan.contents) wb.setContents(sheet, at.r, at.c, plan.contents.slice(0, MAX_ROWS - at.r).map(row => row.slice(0, MAX_COLS - at.c)));
  if (plan.styles) {
    const changes = new Map();
    plan.styles.forEach((row, i) => row.forEach((style, j) => {
      if (!fits(at.r + i, at.c + j)) return;
      const key = cellKey(at.r + i, at.c + j);
      changes.set(key, plan.mergeStyles ? applyPatch(sheet.styles.get(key) ?? {}, style) : style);
    }));
    wb.setStyles(sheet, changes);
  }
  if (plan.merges.length || plan.styles) {
    const block = {r1: at.r, c1: at.c, r2: at.r + plan.rows - 1, c2: at.c + plan.cols - 1};
    wb.setField(sheet, "merges", [...sheet.merges.filter(m => !intersect(m, block)), ...plan.merges.filter(m => m.r2 < MAX_ROWS && m.c2 < MAX_COLS)]);
  }
}

/** Command (inside a step). Move the cut cells with the engine (formulas pointing at them follow) and carry formats and merges. */
function moveCells(app, clip, dest) {
  const {wb} = app, src = clip.range, from = clip.sheet, to = app.sheet;
  const rows = src.r2 - src.r1 + 1, cols = src.c2 - src.c1 + 1;
  if (from === to && src.r1 === dest.r && src.c1 === dest.c) return;
  const fromId = wb.hfId(from);
  wb.engine(hf => hf.moveCells({start: {sheet: fromId, row: src.r1, col: src.c1}, end: {sheet: fromId, row: src.r2, col: src.c2}}, {sheet: wb.hfId(to), row: dest.r, col: dest.c}));  // HyperFormula 3.5 takes the source as a range
  const changes = new Map(), cleared = new Map();
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) cleared.set(cellKey(src.r1 + i, src.c1 + j), undefined);
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) changes.set(cellKey(dest.r + i, dest.c + j), from.styles.get(cellKey(src.r1 + i, src.c1 + j)));
  wb.setStyles(from, cleared);
  wb.setStyles(to, changes);
  const block = {r1: dest.r, c1: dest.c, r2: dest.r + rows - 1, c2: dest.c + cols - 1};
  const carried = from.merges.filter(m => m.r1 >= src.r1 && m.r2 <= src.r2 && m.c1 >= src.c1 && m.c2 <= src.c2)
    .map(m => ({r1: m.r1 - src.r1 + dest.r, c1: m.c1 - src.c1 + dest.c, r2: m.r2 - src.r1 + dest.r, c2: m.c2 - src.c1 + dest.c}));
  wb.setField(from, "merges", from.merges.filter(m => !(m.r1 >= src.r1 && m.r2 <= src.r2 && m.c1 >= src.c1 && m.c2 <= src.c2)));
  wb.setField(to, "merges", [...to.merges.filter(m => !intersect(m, block)), ...carried]);
}

/** Command (inside a step). Clear the cut cells' contents and formats (after a paste that was not a plain move). */
function clearSource(app, clip) {
  const {wb} = app, g = clip.range, cleared = new Map();
  wb.setContents(clip.sheet, g.r1, g.c1, Array.from({length: g.r2 - g.r1 + 1}, () => Array(g.c2 - g.c1 + 1).fill(null)));
  for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) cleared.set(cellKey(r, c), undefined);
  wb.setStyles(clip.sheet, cleared);
}

/** Command. Paste text or HTML from another program: typed-in rules for every cell, source formats when it had them. */
function pasteExternal(app, parsed, mode, dest) {
  const {wb} = app, sheet = app.sheet;
  const rows = parsed.rows.length, cols = rows ? parsed.rows[0].length : 0;
  if (!rows || !cols) throw new Error("The clipboard holds no cells");
  const year = new Date().getFullYear();
  const entries = parsed.rows.map(row => row.map(text => parseInput(text, {year})));
  const styles = entries.map((row, i) => row.map((entry, j) => {
    const own = parsed.styles[i][j];
    return entry.numFmt && !own?.numFmt ? {...own, numFmt: entry.numFmt} : own;
  }));
  const plan = {contents: mode === "formats" ? null : entries.map(row => row.map(e => e.raw)), styles: mode === "all" || mode === "formats" ? styles : null, mergeStyles: false, merges: parsed.merges.map(m => ({r1: m.r1 + dest.r, c1: m.c1 + dest.c, r2: m.r2 + dest.r, c2: m.c2 + dest.c})), rows, cols};
  wb.transact("Paste", () => writePlan(app, sheet, plan, dest));
  const end = {r1: dest.r, c1: dest.c, r2: Math.min(dest.r + rows - 1, MAX_ROWS - 1), c2: Math.min(dest.c + cols - 1, MAX_COLS - 1)};
  app.selectRanges([end], {r: end.r1, c: end.c1});
}
