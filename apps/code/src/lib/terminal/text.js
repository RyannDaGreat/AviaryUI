/*
 * Pure text helpers for terminal output: ANSI colour codes, visible widths, ls-style columns, box-drawn tables and human
 * sizes. The shell, its commands and the JS runtime's console.table use them. Every function here is pure.
 */

const ESC = "\x1b[";
const ANSI_PATTERN = /\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07/g;  // CSI sequences (colours, cursor moves) and OSC titles

/** SGR codes by name; the bright and bold ones read well on both light and dark terminal palettes. */
export const SGR = {
  reset: 0, bold: 1, dim: 2, italic: 3, underline: 4,
  red: 31, green: 32, yellow: 33, blue: 34, magenta: 35, cyan: 36, white: 37, gray: 90,
  brightRed: 91, brightGreen: 92, brightYellow: 93, brightBlue: 94, brightMagenta: 95, brightCyan: 96,
};

/**
 * Pure function. Wrap text in SGR styles (names from SGR), resetting after it.
 *
 * @param {string} text
 * @param {...string} styles - e.g. "bold", "blue"
 * @returns {string}
 *
 * @example paint("src", "bold", "blue") // "\x1b[1;34msrc\x1b[0m"
 * @example paint("plain") // "plain"
 */
export function paint(text, ...styles) {
  if (!styles.length) return text;
  return `${ESC}${styles.map(style => SGR[style]).join(";")}m${text}${ESC}0m`;
}

/**
 * Pure function. Remove ANSI escape sequences.
 *
 * @example stripAnsi("\x1b[1;34msrc\x1b[0m/") // "src/"
 */
export function stripAnsi(text) {
  return text.replace(ANSI_PATTERN, "");
}

/**
 * Pure function. The number of terminal cells a string takes (ANSI codes take none; every other character one).
 *
 * @example visibleLength("\x1b[32mok\x1b[0m") // 2
 */
export function visibleLength(text) {
  return [...stripAnsi(text)].length;
}

/**
 * Pure function. Pad a (possibly coloured) string with spaces to a visible width.
 *
 * @example padVisible("\x1b[32mok\x1b[0m", 4) // "\x1b[32mok\x1b[0m  "
 * @example padVisible("12", 4, "left") // "  12"
 */
export function padVisible(text, width, align = "right-pad") {
  const room = Math.max(0, width - visibleLength(text));
  return align === "left" ? " ".repeat(room) + text : text + " ".repeat(room);
}

/**
 * Pure function. Lay names out in columns that fill a terminal width, column by column like `ls`. The fewest rows win.
 *
 * @param {string[]} names - Plain names (widths are measured on them)
 * @param {number} width - Terminal columns
 * @param {number} [gap] - Spaces between columns
 * @returns {{rows: number[][], colWidths: number[]}} rows[r][c] is an index into names; colWidths[c] the widest name in c
 *
 * @example layoutColumns(["a", "bb", "c", "dd"], 20) // {rows: [[0, 1, 2, 3]], colWidths: [1, 2, 1, 2]}
 * @example layoutColumns(["alpha", "beta", "gamma"], 12) // {rows: [[0, 2], [1]], colWidths: [5, 5]}
 */
export function layoutColumns(names, width, gap = 2) {
  const widths = names.map(name => visibleLength(name));
  for (let rowCount = 1; rowCount <= names.length; rowCount++) {
    const colCount = Math.ceil(names.length / rowCount);
    const colWidths = Array.from({length: colCount}, (_, c) => Math.max(...widths.slice(c * rowCount, (c + 1) * rowCount)));
    const total = colWidths.reduce((sum, w) => sum + w, 0) + gap * (colCount - 1);
    if (total <= width || rowCount === names.length) {
      const rows = Array.from({length: rowCount}, (_, r) => colWidths.map((_, c) => c * rowCount + r).filter(i => i < names.length));
      return {rows, colWidths};
    }
  }
  return {rows: [], colWidths: []};
}

/**
 * Pure function. Draw a table with box characters (like Node's console.table). Cells may hold ANSI colours.
 *
 * @param {string[]} header
 * @param {string[][]} rows
 * @param {(text: string) => string} [frame] - Paints the box lines (e.g. dim them)
 * @returns {string} Lines joined with "\n" (no trailing newline)
 *
 * @example boxTable(["(index)", "a"], [["0", "1"]])
 * // "┌─────────┬─────┐\n│ (index) │ a   │\n├─────────┼─────┤\n│ 0       │ 1   │\n└─────────┴─────┘"
 */
export function boxTable(header, rows, frame = text => text) {
  const widths = header.map((cell, c) => Math.max(visibleLength(cell), ...rows.map(row => visibleLength(row[c] ?? "")), 3));
  const line = (left, mid, right) => frame(left + widths.map(w => "─".repeat(w + 2)).join(mid) + right);
  const row = cells => frame("│") + widths.map((w, c) => ` ${padVisible(cells[c] ?? "", w)} `).join(frame("│")) + frame("│");
  return [line("┌", "┬", "┐"), row(header), line("├", "┼", "┤"), ...rows.map(row), line("└", "┴", "┘")].join("\n");
}

/**
 * Pure function. A byte count written short, like `ls -lh`.
 *
 * @example humanSize(512) // "512"
 * @example humanSize(2048) // "2.0K"
 * @example humanSize(5 * 1024 * 1024) // "5.0M"
 */
export function humanSize(bytes) {
  const UNITS = ["K", "M", "G", "T"];
  const STEP = 1024;  // binary units, as ls -h uses
  if (bytes < STEP) return String(bytes);
  let value = bytes, unit = -1;
  while (value >= STEP && unit < UNITS.length - 1) { value /= STEP; unit++; }
  return value.toFixed(1) + UNITS[unit];
}
