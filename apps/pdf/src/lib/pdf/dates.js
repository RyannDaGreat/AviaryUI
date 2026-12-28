/**
 * PDF date strings ("D:YYYYMMDDHHmmSS+HH'mm'") to and from ISO 8601, for annotation /M and document dates.
 */

const PDF_DATE = /^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(?:([Z+-])(\d{2})?'?(\d{2})?'?)?/;
const MINUTE_MS = 60 * 1000;

/**
 * Pure function. An ISO date as a PDF date string in UTC (whole seconds; PDF dates have no milliseconds).
 *
 * @param {string} iso - ISO 8601 date
 * @returns {string}
 *
 * @example isoToPdfDate("2026-12-21T15:04:05.678Z") // "D:20261221150405Z"
 * @example isoToPdfDate("2026-12-21T10:00:00-05:00") // "D:20261221150000Z"
 */
export function isoToPdfDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`isoToPdfDate: "${iso}" is not a date`);
  return `D:${d.toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z`;
}

/**
 * Pure function. A PDF date string as an ISO 8601 UTC string; null when the string is missing or not a PDF date.
 * Missing month/day default to 1, missing time parts to 0, missing time zone to UTC (PDF 32000 7.9.4).
 *
 * @param {string|null|undefined} pdfDate - e.g. "D:20261221150405+01'00'"
 * @returns {string|null}
 *
 * @example pdfDateToIso("D:20261221150405Z") // "2026-12-21T15:04:05.000Z"
 * @example pdfDateToIso("D:20261221150405+01'00'") // "2026-12-21T14:04:05.000Z"
 * @example pdfDateToIso("D:2026") // "2026-01-01T00:00:00.000Z"
 * @example pdfDateToIso("yesterday") // null
 */
export function pdfDateToIso(pdfDate) {
  const m = typeof pdfDate === "string" ? PDF_DATE.exec(pdfDate) : null;
  if (!m) return null;
  const [, y, mo = "01", d = "01", h = "00", mi = "00", s = "00", sign, oh = "00", om = "00"] = m;
  const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  const offset = sign === "+" ? 1 : sign === "-" ? -1 : 0;
  return new Date(utc - offset * (+oh * 60 + +om) * MINUTE_MS).toISOString();
}
