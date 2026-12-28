/**
 * Tables: style presets, merged-cell layout, grid lines and the row/column/merge operations. Pure functions only; the
 * editing commands (table-edit.svelte.js) apply their results inside edit().
 *
 * A table element: {cols: [width], rows: [{h, cells: [cell]}], style: {preset?, header, banded, firstCol, accent, border}}.
 * Column widths and row heights are slide units, drawn scaled to the element's box. Every row keeps one cell per column;
 * a cell with colSpan/rowSpan covers the cells to its right and below, whose content is kept but not drawn.
 */
import {textBody, para} from "../lib/model/deck.js";

// The narrowest column and shortest row a border drag leaves: widths are rounded to 0.01, and at 0 two borders lie on one
// line that no zoom can pull apart again.
const MIN_COL = 0.01, MIN_ROW = 0.01;  // slide units

/**
 * The style presets. look(style) gives each part's look; colours are theme slots. Lines: outerH (top and bottom edge),
 * outerV (left and right edge), header (under the header row), innerH, innerV — each {color, width} or null.
 * `style.border` is the neutral line colour, `style.accent` the accent.
 */
export const TABLE_STYLES = [
  {id: "banded", name: "Banded", look: ({accent, border}) => ({header: {fill: accent, color: "background", b: true}, band: `${accent}/14`, first: {fill: `${accent}/22`, b: true},
    lines: {outerH: {color: accent, width: 2}, outerV: null, header: null, innerH: {color: border, width: 1}, innerV: null}})},
  {id: "lined", name: "Lined", look: ({accent, border}) => ({header: {fill: null, color: accent, b: true}, band: null, first: {fill: null, b: true},
    lines: {outerH: {color: accent, width: 2}, outerV: null, header: {color: accent, width: 3}, innerH: {color: border, width: 1.5}, innerV: null}})},
  {id: "grid", name: "Grid", look: ({border}) => ({header: {fill: "surface", color: "text", b: true}, band: null, first: {fill: "surface", b: true},
    lines: {outerH: {color: border, width: 1.5}, outerV: {color: border, width: 1.5}, header: {color: border, width: 1.5}, innerH: {color: border, width: 1.5}, innerV: {color: border, width: 1.5}}})},
  {id: "bold", name: "Bold", look: ({accent}) => ({header: {fill: accent, color: "background", b: true}, band: "surface", first: {fill: `${accent}/30`, b: true},
    lines: {outerH: null, outerV: null, header: null, innerH: null, innerV: null}})},
  {id: "soft", name: "Soft", look: ({accent}) => ({header: {fill: `${accent}/30`, color: "text", b: true}, band: `${accent}/10`, first: {fill: `${accent}/18`, b: true},
    lines: {outerH: null, outerV: null, header: {color: "background", width: 3}, innerH: {color: "background", width: 3}, innerV: {color: "background", width: 3}}})},
  {id: "dark", name: "Dark", look: () => ({header: {fill: "text", color: "background", b: true}, band: "text/7", first: {fill: "text/14", b: true},
    lines: {outerH: {color: "text", width: 2}, outerV: null, header: null, innerH: {color: "text/15", width: 1}, innerV: null}})},
  {id: "outline", name: "Outline", look: ({accent}) => ({header: {fill: null, color: accent, b: true}, band: null, first: {fill: null, color: accent, b: true},
    lines: {outerH: {color: accent, width: 2}, outerV: {color: accent, width: 2}, header: {color: accent, width: 2}, innerH: {color: `${accent}/40`, width: 1}, innerV: {color: `${accent}/40`, width: 1}}})},
  {id: "minimal", name: "Minimal", look: () => ({header: {fill: null, color: "muted", b: true}, band: null, first: {fill: null, b: true},
    lines: {outerH: null, outerV: null, header: {color: "text", width: 2}, innerH: null, innerV: null}})},
];

/**
 * Pure function. A table style preset by id (Banded for an unknown or missing id).
 *
 * @example tableStyleOf({preset: "grid"}).name // "Grid"
 * @example tableStyleOf({}).id // "banded"
 */
export function tableStyleOf(style) {
  return TABLE_STYLES.find(s => s.id === style?.preset) ?? TABLE_STYLES[0];
}

/**
 * Pure function. The look of the cell at (r, c): its fill, and the text colour and weight its style gives it (null = the
 * cell's own). A cell's own fill wins over the style's.
 *
 * @param {object} el - table element
 * @param {number} r
 * @param {number} c
 * @returns {{fill: string|null, color: string|null, b: boolean}}
 *
 * @example cellLook({style: {preset: "banded", header: true, banded: true, accent: "accent1", border: "muted/40"}, rows: [{cells: [{}]}, {cells: [{}]}]}, 0, 0) // {fill: "accent1", color: "background", b: true}
 */
export function cellLook(el, r, c) {
  const style = {accent: "accent1", border: "muted/40", ...el.style};
  const look = tableStyleOf(style).look(style);
  const header = style.header && r === 0, body = style.header ? r - 1 : r;
  let out = {fill: null, color: null, b: false};
  if (header) out = {fill: look.header.fill, color: look.header.color, b: look.header.b};
  else if (style.firstCol && c === 0) out = {fill: look.first.fill, color: look.first.color ?? null, b: look.first.b};
  else if (style.banded && body % 2 === 0) out.fill = look.band;
  return out;
}

/**
 * Pure function. Which cell draws each grid position: [r][c] -> [anchorRow, anchorCol] (itself unless covered).
 *
 * @param {object[]} rows
 * @returns {number[][][]}
 *
 * @example spanMap([{cells: [{colSpan: 2}, {}]}])[0][1] // [0, 0]
 */
export function spanMap(rows) {
  const map = rows.map((row, r) => row.cells.map((_, c) => [r, c]));
  rows.forEach((row, r) => row.cells.forEach((cell, c) => {
    if (map[r][c][0] !== r || map[r][c][1] !== c) return;  // covered by an earlier cell
    for (let i = 0; i < (cell.rowSpan ?? 1); i++) for (let j = 0; j < (cell.colSpan ?? 1); j++) if (map[r + i]?.[c + j]) map[r + i][c + j] = [r, c];
  }));
  return map;
}

/**
 * Pure function. Prefix sums: the start of each column (or row) and the total, scaled so the total is `size`.
 *
 * @example edges([1, 1, 2], 8) // [0, 2, 4, 8]
 */
export function edges(sizes, size) {
  const total = sizes.reduce((a, b) => a + b, 0) || 1;
  const out = [0];
  for (const s of sizes) out.push(out.at(-1) + s / total * size);
  return out;
}

/**
 * Pure function. The boxes of the drawn cells (anchors) in the element's own box, with their spans.
 *
 * @param {object} el
 * @returns {{r: number, c: number, r1: number, c1: number, x: number, y: number, w: number, h: number}[]}
 *
 * @example cellBoxes({w: 100, h: 40, cols: [1, 1], rows: [{h: 1, cells: [{colSpan: 2}, {}]}, {h: 1, cells: [{}, {}]}]}).length // 3
 */
export function cellBoxes(el) {
  const xs = edges(el.cols, el.w), ys = edges(el.rows.map(r => r.h), el.h), map = spanMap(el.rows);
  const out = [];
  el.rows.forEach((row, r) => row.cells.forEach((cell, c) => {
    if (map[r][c][0] !== r || map[r][c][1] !== c) return;
    const r1 = Math.min(el.rows.length, r + (cell.rowSpan ?? 1)) - 1, c1 = Math.min(el.cols.length, c + (cell.colSpan ?? 1)) - 1;
    out.push({r, c, r1, c1, x: xs[c], y: ys[r], w: xs[c1 + 1] - xs[c], h: ys[r1 + 1] - ys[r]});
  }));
  return out;
}

/**
 * Pure function. The table's grid lines as segments in its own box, each edge of each drawn cell once, styled by the
 * preset (outer edges, the line under the header, inner lines).
 *
 * @param {object} el
 * @returns {{x1: number, y1: number, x2: number, y2: number, color: string, width: number}[]}
 *
 * @example tableLines({w: 100, h: 40, cols: [1, 1], rows: [{h: 1, cells: [{}, {}]}], style: {preset: "grid", border: "muted"}}).length // 7
 */
export function tableLines(el) {
  const style = {accent: "accent1", border: "muted/40", ...el.style};
  const lines = tableStyleOf(style).look(style).lines;
  const last = el.rows.length - 1, lastCol = el.cols.length - 1;
  const seen = new Map();
  const add = (x1, y1, x2, y2, spec) => {
    if (!spec) return;
    const key = [x1, y1, x2, y2].map(v => Math.round(v * 10)).join(",");
    if (!seen.has(key)) seen.set(key, {x1, y1, x2, y2, color: spec.color, width: spec.width});
  };
  const horizontal = row => row === 0 || row === last + 1 ? lines.outerH : style.header && row === 1 ? lines.header ?? lines.innerH : lines.innerH;
  for (const b of cellBoxes(el)) {
    add(b.x, b.y, b.x + b.w, b.y, horizontal(b.r));
    add(b.x, b.y + b.h, b.x + b.w, b.y + b.h, horizontal(b.r1 + 1));
    add(b.x, b.y, b.x, b.y + b.h, b.c === 0 ? lines.outerV : lines.innerV);
    add(b.x + b.w, b.y, b.x + b.w, b.y + b.h, b.c1 === lastCol ? lines.outerV : lines.innerV);
  }
  return [...seen.values()];
}

/**
 * Pure function. An empty text body like `body` (same defaults, padding, alignment), for a new cell.
 *
 * @example emptyBody({vAlign: "middle", padding: [1, 2, 1, 2], defaults: {size: 18}, paragraphs: [{align: "center", runs: [{text: "x"}]}]}).paragraphs[0].runs[0].text // ""
 */
export function emptyBody(body) {
  const {paragraphs, ...rest} = body ?? textBody("", {padding: [6, 10, 6, 10], vAlign: "middle", defaults: {size: 18}});
  const {runs, ...first} = paragraphs?.[0] ?? {};
  return {...structuredClone(rest), paragraphs: [para("", first)]};
}

/**
 * Pure function. Cell texts as a plain grid (anchors' texts; covered cells blank), for tests and export.
 *
 * @example cellTexts({rows: [{cells: [{text: textBody("a")}]}]}) // [["a"]]
 */
export function cellTexts(el) {
  return el.rows.map(row => row.cells.map(cell => (cell.text?.paragraphs ?? []).map(p => p.runs.map(r => r.text).join("")).join("\n")));
}

/**
 * Pure function. Insert a row at index `at` copying the look of row `from` (its height, cell styles and fills, empty
 * texts). A merged cell the new row cuts through grows to cover it.
 *
 * @param {object} el
 * @param {number} at - 0…rows.length
 * @param {number} from - the row whose look the new one copies
 * @returns {{rows: object[], h: number}}
 *
 * @example insertRow({h: 40, rows: [{h: 40, cells: [{text: textBody("a")}]}]}, 1, 0).rows.length // 2
 */
export function insertRow(el, at, from) {
  const rows = structuredClone(el.rows), map = spanMap(el.rows), src = rows[from];
  const row = {h: src.h, cells: src.cells.map(cell => ({text: emptyBody(cell.text), fill: cell.fill ?? null}))};
  if (at > 0 && at < rows.length) map[at].forEach(([ar, ac], c) => {
    if (ar < at && ac === c) { rows[ar].cells[ac].rowSpan = (rows[ar].cells[ac].rowSpan ?? 1) + 1; }
  });
  rows.splice(at, 0, row);
  return {rows, h: el.h + src.h / el.rows.reduce((a, r) => a + r.h, 0) * el.h};
}

/**
 * Pure function. Delete row r. Merged cells crossing it shrink; one starting on it moves its text to the next row.
 *
 * @example deleteRow({h: 80, rows: [{h: 40, cells: [{text: textBody("a")}]}, {h: 40, cells: [{text: textBody("b")}]}]}, 0).rows.length // 1
 */
export function deleteRow(el, r) {
  const total = el.rows.reduce((a, row) => a + row.h, 0);
  const rows = structuredClone(el.rows), map = spanMap(el.rows);
  map[r].forEach(([ar, ac], c) => {
    const cell = rows[ar].cells[ac];
    if (ac !== c || (cell.rowSpan ?? 1) <= 1) return;
    if (ar < r) cell.rowSpan -= 1;
    else if (rows[r + 1]) { rows[r + 1].cells[c] = {...cell, rowSpan: cell.rowSpan - 1}; }
  });
  const gone = rows.splice(r, 1)[0];
  return {rows, h: el.h - gone.h / total * el.h};
}

/**
 * Pure function. Insert a column at index `at`, copying the width and cell looks of column `from`.
 *
 * @example insertCol({w: 100, cols: [100], rows: [{h: 40, cells: [{text: textBody("a")}]}]}, 1, 0).cols.length // 2
 */
export function insertCol(el, at, from) {
  const rows = structuredClone(el.rows), map = spanMap(el.rows);
  rows.forEach((row, r) => {
    const [ar, ac] = map[r][Math.min(at, el.cols.length - 1)];
    const cuts = at > 0 && at < el.cols.length && ac < at && ar === r;
    if (cuts) row.cells[ac].colSpan = (row.cells[ac].colSpan ?? 1) + 1;
    const src = row.cells[from];
    row.cells.splice(at, 0, {text: emptyBody(src.text), fill: src.fill ?? null});
  });
  const cols = [...el.cols];
  cols.splice(at, 0, el.cols[from]);
  const total = el.cols.reduce((a, b) => a + b, 0);
  return {rows, cols, w: el.w + el.cols[from] / total * el.w};
}

/**
 * Pure function. Delete column c. Merged cells crossing it shrink; one starting on it moves its text right.
 *
 * @example deleteCol({w: 100, cols: [50, 50], rows: [{h: 40, cells: [{text: textBody("a")}, {text: textBody("b")}]}]}, 0).cols // [50]
 */
export function deleteCol(el, c) {
  const rows = structuredClone(el.rows), map = spanMap(el.rows);
  rows.forEach((row, r) => {
    const [ar, ac] = map[r][c];
    const cell = rows[ar].cells[ac];
    if (ar === r && (cell.colSpan ?? 1) > 1) {
      if (ac < c) cell.colSpan -= 1;
      else row.cells[c + 1] = {...cell, colSpan: cell.colSpan - 1};
    }
  });
  rows.forEach(row => row.cells.splice(c, 1));
  const total = el.cols.reduce((a, b) => a + b, 0);
  const cols = el.cols.filter((_, i) => i !== c);
  return {rows, cols, w: el.w - el.cols[c] / total * el.w};
}

/**
 * Pure function. A cell range grown to hold every merged cell it touches (so a merge never cuts one).
 *
 * @param {object[]} rows
 * @param {{r0: number, c0: number, r1: number, c1: number}} range - inclusive, any corner order
 * @returns {{r0: number, c0: number, r1: number, c1: number}}
 *
 * @example expandRange([{cells: [{colSpan: 2}, {}]}, {cells: [{}, {}]}], {r0: 0, c0: 1, r1: 1, c1: 1}) // {r0: 0, c0: 0, r1: 1, c1: 1}
 */
export function expandRange(rows, range) {
  let r0 = Math.min(range.r0, range.r1), r1 = Math.max(range.r0, range.r1), c0 = Math.min(range.c0, range.c1), c1 = Math.max(range.c0, range.c1);
  const map = spanMap(rows);
  for (let grown = true; grown;) {
    grown = false;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const [ar, ac] = map[r][c], cell = rows[ar].cells[ac];
      const er = ar + (cell.rowSpan ?? 1) - 1, ec = ac + (cell.colSpan ?? 1) - 1;
      if (ar < r0 || ac < c0 || er > r1 || ec > c1) { r0 = Math.min(r0, ar); c0 = Math.min(c0, ac); r1 = Math.max(r1, er); c1 = Math.max(c1, ec); grown = true; }
    }
  }
  return {r0, c0, r1, c1};
}

/**
 * Pure function. Merge a range into its top-left cell; the other cells' non-empty texts join it as more paragraphs.
 *
 * @example mergeCells({rows: [{cells: [{text: textBody("a")}, {text: textBody("b")}]}]}, {r0: 0, c0: 0, r1: 0, c1: 1})[0].cells[0].colSpan // 2
 */
export function mergeCells(el, range) {
  const {r0, c0, r1, c1} = expandRange(el.rows, range);
  const rows = structuredClone(el.rows), map = spanMap(el.rows);
  const anchor = rows[r0].cells[c0];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    if ((r === r0 && c === c0) || map[r][c][0] !== r || map[r][c][1] !== c) continue;
    const cell = rows[r].cells[c];
    if (cell.text?.paragraphs.some(p => p.runs.some(run => run.text))) anchor.text.paragraphs.push(...cell.text.paragraphs);
    rows[r].cells[c] = {text: emptyBody(cell.text), fill: cell.fill ?? null};
  }
  anchor.colSpan = c1 - c0 + 1;
  anchor.rowSpan = r1 - r0 + 1;
  if (anchor.colSpan === 1) delete anchor.colSpan;
  if (anchor.rowSpan === 1) delete anchor.rowSpan;
  return rows;
}

/**
 * Pure function. Split the merged cell at (r, c) back into single cells (the text stays in the top-left one).
 *
 * @example splitCell({rows: [{cells: [{colSpan: 2}, {}]}]}, 0, 0)[0].cells[0].colSpan // undefined
 */
export function splitCell(el, r, c) {
  const rows = structuredClone(el.rows);
  delete rows[r].cells[c].colSpan;
  delete rows[r].cells[c].rowSpan;
  return rows;
}

/**
 * Pure function. Drag the border after column i by dx slide units: column i and i+1 trade width (the table keeps its
 * width). Widths come back in slide units of the box.
 *
 * @example resizeCol({w: 200, cols: [1, 1]}, 0, 30) // [130, 70]
 */
export function resizeCol(el, i, dx) {
  const xs = edges(el.cols, el.w), cols = el.cols.map((_, k) => xs[k + 1] - xs[k]);
  const d = Math.max(MIN_COL - cols[i], Math.min(cols[i + 1] - MIN_COL, dx));
  cols[i] += d; cols[i + 1] -= d;
  return cols.map(v => Math.round(v * 100) / 100);
}

/**
 * Pure function. Drag the bottom border of row i by dy: that row grows or shrinks and the table with it.
 *
 * @example resizeRow({h: 80, rows: [{h: 1}, {h: 1}]}, 0, 20) // {heights: [60, 40], h: 100}
 */
export function resizeRow(el, i, dy) {
  const ys = edges(el.rows.map(r => r.h), el.h), heights = el.rows.map((_, k) => ys[k + 1] - ys[k]);
  const d = Math.max(MIN_ROW - heights[i], dy);
  heights[i] += d;
  return {heights: heights.map(v => Math.round(v * 100) / 100), h: Math.round((el.h + d) * 100) / 100};
}

/**
 * Pure function. A new table's cell grid: a header row of column names, then blank rows.
 *
 * @example starterGrid(2, 3) // [["Column 1", "Column 2", "Column 3"], ["", "", ""]]
 */
export function starterGrid(rows, cols) {
  return Array.from({length: rows}, (_, r) => Array.from({length: cols}, (_, c) => (r === 0 ? `Column ${c + 1}` : "")));
}

/**
 * Pure function. A cell's text body with its style's text colour and weight as defaults (the cell's own runs still win).
 *
 * @example styledBody({defaults: {size: 18, color: "text"}}, {color: "background", b: true}).defaults // {size: 18, color: "background", b: true}
 * @example styledBody({defaults: {size: 18}}, {color: null, b: false}).defaults // {size: 18}
 */
export function styledBody(body, look) {
  if (!look.color && !look.b) return body;
  return {...body, defaults: {...body.defaults, ...(look.color ? {color: look.color} : {}), ...(look.b ? {b: true} : {})}};
}

/**
 * Pure function. The drawn cell after (dir 1) or before (dir -1) cell (r, c) in reading order, or null past the ends.
 *
 * @example nextCell({rows: [{cells: [{colSpan: 2}, {}]}, {cells: [{}, {}]}]}, 0, 0, 1) // {r: 1, c: 0}
 * @example nextCell({rows: [{cells: [{}, {}]}]}, 0, 1, 1) // null
 */
export function nextCell(el, r, c, dir) {
  const map = spanMap(el.rows), order = [];
  el.rows.forEach((row, i) => row.cells.forEach((_, j) => { if (map[i][j][0] === i && map[i][j][1] === j) order.push({r: i, c: j}); }));
  const at = order.findIndex(p => p.r === r && p.c === c);
  return order[at + dir] ?? null;
}
