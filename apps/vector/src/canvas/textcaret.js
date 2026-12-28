/**
 * Text caret maths, independent of fonts: every function takes `widthOf(string)` (the advance width of a string in the
 * text's font) so it can be reasoned about and tested without loading a font.
 */

/**
 * Pure function. The line and column a character offset falls on.
 *
 * Args:
 *     text (string): may hold "\n"
 *     offset (number): 0..text.length
 *
 * Returns:
 *     {line: number, col: number}
 *
 * Examples:
 *     >>> lineCol("ab\ncde", 4)
 *     {line: 1, col: 1}
 *     >>> lineCol("ab\ncde", 2)
 *     {line: 0, col: 2}
 */
export function lineCol(text, offset) {
  const before = text.slice(0, offset).split("\n");
  return {line: before.length - 1, col: before[before.length - 1].length};
}

/**
 * Pure function. The character offset nearest to a point inside text.
 *
 * Args:
 *     text (string)
 *     lx (number): x relative to the text's anchor, in the text's units
 *     ly (number): y relative to the first baseline
 *     lineHeight (number): size × leading
 *     widthOf (function): string → advance width
 *     shift (function): line width → x of the line's start relative to the anchor (alignment)
 *
 * Returns:
 *     number
 *
 * Examples:
 *     >>> offsetAt("ab\ncd", 9, 0, 10, s => s.length * 10, () => 0)
 *     1
 *     >>> offsetAt("ab\ncd", 9, 11, 10, s => s.length * 10, () => 0)
 *     4
 */
export function offsetAt(text, lx, ly, lineHeight, widthOf, shift) {
  const rows = text.split("\n");
  const line = Math.max(0, Math.min(rows.length - 1, Math.round(ly / lineHeight)));
  const row = rows[line], start = shift(widthOf(row));
  let col = 0, best = Infinity;
  for (let c = 0; c <= row.length; c++) {
    const d = Math.abs(start + widthOf(row.slice(0, c)) - lx);
    if (d < best) { best = d; col = c; }
  }
  return rows.slice(0, line).reduce((n, r) => n + r.length + 1, 0) + col;
}

/**
 * Pure function. Rectangles (x1, x2 per line) covering the selected characters, one per line.
 *
 * Examples:
 *     >>> selectionRows("ab\ncd", 1, 4, s => s.length * 10, () => 0)
 *     [{line: 0, x1: 10, x2: 20}, {line: 1, x1: 0, x2: 10}]
 */
export function selectionRows(text, start, end, widthOf, shift) {
  const lo = Math.min(start, end), hi = Math.max(start, end), rows = text.split("\n"), out = [];
  const a = lineCol(text, lo), b = lineCol(text, hi);
  for (let line = a.line; line <= b.line; line++) {
    const row = rows[line], s0 = shift(widthOf(row));
    const from = line === a.line ? a.col : 0, to = line === b.line ? b.col : row.length;
    out.push({line, x1: s0 + widthOf(row.slice(0, from)), x2: s0 + widthOf(row.slice(0, to))});
  }
  return out;
}
