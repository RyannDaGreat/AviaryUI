/**
 * A1 addresses and ranges. Rows and columns are 0-based in code ({r: 0, c: 0} is A1); text uses Excel's A1 notation.
 * A range is {r1, c1, r2, c2}, inclusive, with r1 <= r2 and c1 <= c2.
 */

export const MAX_ROWS = 1048576;  // Excel's sheet size: the XLSX format cannot hold more
export const MAX_COLS = 16384;  // column XFD, the XLSX format's last column

/**
 * Pure function. Column letters for a 0-based column index.
 *
 * @param {number} c - Column index
 * @returns {string}
 *
 * @example colName(0) // "A"
 * @example colName(27) // "AB"
 * @example colName(16383) // "XFD"
 */
export function colName(c) {
  let name = "";
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

/**
 * Pure function. 0-based column index for column letters (any case).
 *
 * @param {string} letters
 * @returns {number}
 *
 * @example colIndex("A") // 0
 * @example colIndex("ab") // 27
 */
export function colIndex(letters) {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

/**
 * Pure function. A1 text of a cell.
 *
 * @param {number} r
 * @param {number} c
 * @returns {string}
 *
 * @example cellName(0, 0) // "A1"
 * @example cellName(9, 2) // "C10"
 */
export const cellName = (r, c) => colName(c) + (r + 1);

/**
 * Pure function. Parse an A1 cell reference (dollar signs allowed), or null.
 *
 * @param {string} text
 * @returns {{r: number, c: number} | null}
 *
 * @example parseCell("B3") // {r: 2, c: 1}
 * @example parseCell("$AA$10") // {r: 9, c: 26}
 * @example parseCell("hello") // null
 */
export function parseCell(text) {
  const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(text.trim());
  if (!m) return null;
  const r = Number(m[2]) - 1, c = colIndex(m[1]);
  return r >= 0 && r < MAX_ROWS && c < MAX_COLS ? {r, c} : null;
}

/**
 * Pure function. Parse "A1", "A1:C3", "A:C" (whole columns) or "2:5" (whole rows), with an optional "Sheet!" prefix.
 * Returns the range and the sheet name ('' when none), or null.
 *
 * @param {string} text
 * @returns {{r1: number, c1: number, r2: number, c2: number, sheet: string} | null}
 *
 * @example parseRange("B2:A1") // {r1: 0, c1: 0, r2: 1, c2: 1, sheet: ""}
 * @example parseRange("'My Sheet'!C3") // {r1: 2, c1: 2, r2: 2, c2: 2, sheet: "My Sheet"}
 * @example parseRange("A:B") // {r1: 0, c1: 0, r2: 1048575, c2: 1, sheet: ""}
 */
export function parseRange(text) {
  let sheet = "", body = text.trim();
  const bang = body.lastIndexOf("!");
  if (bang >= 0) {
    sheet = body.slice(0, bang).replace(/^'(.*)'$/, "$1").replace(/''/g, "'");
    body = body.slice(bang + 1);
  }
  const [a, b = a] = body.split(":");
  const cols = /^\$?([A-Za-z]{1,3})$/, rows = /^\$?(\d+)$/;
  if (cols.test(a) && cols.test(b)) {
    const c1 = colIndex(cols.exec(a)[1]), c2 = colIndex(cols.exec(b)[1]);
    return {r1: 0, c1: Math.min(c1, c2), r2: MAX_ROWS - 1, c2: Math.max(c1, c2), sheet};
  }
  if (rows.test(a) && rows.test(b)) {
    const r1 = Number(a.replace("$", "")) - 1, r2 = Number(b.replace("$", "")) - 1;
    return {r1: Math.min(r1, r2), c1: 0, r2: Math.max(r1, r2), c2: MAX_COLS - 1, sheet};
  }
  const p = parseCell(a), q = parseCell(b);
  if (!p || !q) return null;
  return {r1: Math.min(p.r, q.r), c1: Math.min(p.c, q.c), r2: Math.max(p.r, q.r), c2: Math.max(p.c, q.c), sheet};
}

/**
 * Pure function. A1 text of a range; one cell gives "A1", whole columns "A:C", whole rows "2:5".
 *
 * @param {{r1: number, c1: number, r2: number, c2: number}} range
 * @returns {string}
 *
 * @example rangeName({r1: 0, c1: 0, r2: 2, c2: 1}) // "A1:B3"
 * @example rangeName({r1: 4, c1: 3, r2: 4, c2: 3}) // "D5"
 * @example rangeName({r1: 0, c1: 2, r2: 1048575, c2: 2}) // "C:C"
 */
export function rangeName({r1, c1, r2, c2}) {
  if (r1 === 0 && r2 === MAX_ROWS - 1) return `${colName(c1)}:${colName(c2)}`;
  if (c1 === 0 && c2 === MAX_COLS - 1) return `${r1 + 1}:${r2 + 1}`;
  return r1 === r2 && c1 === c2 ? cellName(r1, c1) : `${cellName(r1, c1)}:${cellName(r2, c2)}`;
}

/**
 * Pure function. Quote a sheet name for a formula reference when it needs quotes.
 *
 * @param {string} name
 * @returns {string}
 *
 * @example quoteSheet("Sheet1") // "Sheet1"
 * @example quoteSheet("My Budget") // "'My Budget'"
 * @example quoteSheet("Bob's") // "'Bob''s'"
 */
export const quoteSheet = name => /^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`;

/**
 * Pure function. Normalise two corners to a range.
 *
 * @example toRange({r: 3, c: 1}, {r: 0, c: 2}) // {r1: 0, c1: 1, r2: 3, c2: 2}
 */
export const toRange = (a, b = a) => ({r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c)});

/**
 * Pure function. Whether a range contains a cell.
 *
 * @example inRange({r1: 0, c1: 0, r2: 2, c2: 2}, 1, 1) // true
 * @example inRange({r1: 0, c1: 0, r2: 2, c2: 2}, 3, 1) // false
 */
export const inRange = (g, r, c) => r >= g.r1 && r <= g.r2 && c >= g.c1 && c <= g.c2;

/**
 * Pure function. Whether two ranges overlap.
 *
 * @example overlaps({r1: 0, c1: 0, r2: 2, c2: 2}, {r1: 2, c1: 2, r2: 5, c2: 5}) // true
 * @example overlaps({r1: 0, c1: 0, r2: 1, c2: 1}, {r1: 2, c1: 0, r2: 3, c2: 0}) // false
 */
export const overlaps = (a, b) => a.r1 <= b.r2 && b.r1 <= a.r2 && a.c1 <= b.c2 && b.c1 <= a.c2;

/**
 * Pure function. Smallest range covering both.
 *
 * @example union({r1: 0, c1: 0, r2: 0, c2: 0}, {r1: 3, c1: 2, r2: 3, c2: 2}) // {r1: 0, c1: 0, r2: 3, c2: 2}
 */
export const union = (a, b) => ({r1: Math.min(a.r1, b.r1), c1: Math.min(a.c1, b.c1), r2: Math.max(a.r2, b.r2), c2: Math.max(a.c2, b.c2)});

/**
 * Pure function. Overlap of two ranges, or null.
 *
 * @example intersect({r1: 0, c1: 0, r2: 4, c2: 4}, {r1: 2, c1: 3, r2: 9, c2: 9}) // {r1: 2, c1: 3, r2: 4, c2: 4}
 * @example intersect({r1: 0, c1: 0, r2: 0, c2: 0}, {r1: 1, c1: 1, r2: 1, c2: 1}) // null
 */
export function intersect(a, b) {
  const g = {r1: Math.max(a.r1, b.r1), c1: Math.max(a.c1, b.c1), r2: Math.min(a.r2, b.r2), c2: Math.min(a.c2, b.c2)};
  return g.r1 <= g.r2 && g.c1 <= g.c2 ? g : null;
}

/**
 * Pure function. Number of cells in a range.
 *
 * @example rangeSize({r1: 0, c1: 0, r2: 9, c2: 1}) // 20
 */
export const rangeSize = g => (g.r2 - g.r1 + 1) * (g.c2 - g.c1 + 1);

/**
 * Pure function. One number per cell for Map keys: row-major, unique for every cell of a sheet.
 *
 * @example cellKey(0, 0) // 0
 * @example cellKey(1, 2) // 16386
 * @example keyCell(16386) // {r: 1, c: 2}
 */
export const cellKey = (r, c) => r * MAX_COLS + c;
export const keyCell = key => ({r: Math.floor(key / MAX_COLS), c: key % MAX_COLS});
