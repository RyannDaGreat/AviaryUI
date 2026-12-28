/**
 * CSV text (RFC 4180): fields with a comma, a quote or a line break are quoted, quotes are doubled, lines end with CRLF.
 */
const NEEDS_QUOTES = /[",\r\n]/;

/**
 * Pure function. One CSV field.
 * @param {string|number} value
 * @returns {string}
 * @example csvField('10k') // '10k'
 * @example csvField('R1, R2') // '"R1, R2"'
 * @example csvField('5" long') // '"5"" long"'
 */
export const csvField = value => {
  const text = String(value ?? "");
  return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * Pure function. A whole CSV file from a header and rows.
 * @param {string[]} header
 * @param {(string|number)[][]} rows
 * @returns {string}
 * @example toCsv(['A', 'B'], [['x', 'y, z']]) // 'A,B\r\nx,"y, z"\r\n'
 */
export const toCsv = (header, rows) => [header, ...rows].map(row => row.map(csvField).join(",")).join("\r\n") + "\r\n";
