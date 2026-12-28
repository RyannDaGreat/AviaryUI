/**
 * Krill Census: analyse one (fictional) Southern Ocean survey season.
 *
 * The same pipeline as analyze.py, in TypeScript. Reads data/*.csv, drops bad rows (and says why),
 * then prints per-region statistics, the temperature/density correlation, monthly trends and
 * species composition. Writes output/summary.json and output/report.md.
 *
 * Run it from the terminal with `run analyze.ts`. Paths are relative to the project root.
 * Hover any function or type to see its docs; try renaming a field in `Survey`.
 */
import * as fs from "fs";
import * as path from "path";

// ── Settings worth playing with ──────────────────────────────────────────────

/** A survey or month is "warm" when it is this many °C above its region's season mean. */
const WARM_THRESHOLD_C = 0.5;
const SEASON_START = "2025-11-01";
const SEASON_END = "2026-03-31";
/** Sea water freezes near -1.9 °C; allow a little sensor error below that. */
const MIN_PLAUSIBLE_TEMP_C = -2.5;
/** Warmer than any Southern Ocean surface water. */
const MAX_PLAUSIBLE_TEMP_C = 15.0;
/** |r| at or above this is called a strong correlation. */
const STRONG_R = 0.5;
/** |r| at or above this (and below STRONG_R) is called moderate. */
const MODERATE_R = 0.3;

// ── Layout ───────────────────────────────────────────────────────────────────

/** Fits a classic 80-column terminal; every table is at most this wide. */
const RULE_WIDTH = 80;
/** Characters for the longest bar; keeps the region table within RULE_WIDTH. */
const BAR_WIDTH = 14;
/** Width of "  1. " in front of each finding. */
const FINDING_INDENT = 5;
const DAYS_PER_WEEK = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MISSING_MARKERS = new Set(["", "n/a", "na", "nan", "null", "-"]);
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SALP = "Salpa thompsoni";
const DATA_DIR = "data";
const OUTPUT_DIR = "output";

// ── ANSI colour ──────────────────────────────────────────────────────────────

/** Set to false for plain text (for example when piping the output to a file). */
const USE_COLOR = true;
const STYLES = { bold: "1", dim: "2", cyan: "36", green: "32", yellow: "33", red: "31", heading: "1;36" } as const;
/** Index = eighths of a cell. */
const BLOCKS = " ▏▎▍▌▋▊▉█";
const SPARKS = "▁▂▃▄▅▆▇█";

// ═════════════════════════════════════════════════════════════════════════════
// Types
// ═════════════════════════════════════════════════════════════════════════════

/** A raw CSV row: header name -> cell text. */
type RawRow = Record<string, string>;

/** One terminal style name, e.g. "cyan". */
type Style = keyof typeof STYLES;

/** A table cell: plain text, or text with a style. */
type Cell = string | [text: string, style: Style | null];

/** Column alignment: "<" left, ">" right. */
type Align = "<" | ">";

/** One sampling station (a row of data/stations.csv). */
interface Station {
  station_id: string;
  name: string;
  region: string;
  lat: string;
  lon: string;
}

/** One clean survey: a net tow at a station on a date. */
interface Survey {
  survey_id: string;
  station_id: string;
  region: string;
  /** ISO date, e.g. "2026-01-14". */
  date: string;
  /** Year and month, e.g. "2026-01". */
  month: string;
  depth: number;
  /** Water temperature in °C. */
  temp: number;
  /** Practical salinity units. */
  salinity: number;
  /** Krill per m² of sea surface. */
  density: number;
  notes: string;
}

/** Individuals of one species counted in one survey's tow. */
interface SpeciesCount {
  survey_id: string;
  species: string;
  count: number;
}

/** Why a survey row was dropped. */
type DropReason =
  | "unknown station"
  | "bad date"
  | "date outside season"
  | "missing value"
  | "negative depth"
  | "impossible temperature"
  | "negative density"
  | "duplicate survey_id";

/** The result of checking one row: the clean row, or why it was rejected. */
type Validation<T> = { ok: true; row: T } | { ok: false; reason: DropReason; detail: string };

/** A survey row that cleaning removed. */
interface DroppedRow {
  survey_id: string;
  /** Line number in the CSV file (line 1 is the header). */
  line: number;
  reason: DropReason;
  detail: string;
}

/** Statistics for one region. */
interface RegionStats {
  region: string;
  stations: number;
  surveys: number;
  mean_density: number;
  median_density: number;
  mean_temp: number;
  /** Pearson r between water temperature and krill density. */
  r_temp_density: number;
}

/** Statistics for one calendar month. */
interface MonthStats {
  /** e.g. "2026-01" */
  month: string;
  surveys: number;
  mean_temp: number;
  /** Mean temperature above each survey's regional season mean, °C. */
  mean_anomaly: number;
  mean_density: number;
  warm: boolean;
}

/** Salps per tow in warm surveys versus the rest. */
interface SalpStats {
  warm_surveys: number;
  other_surveys: number;
  warm_mean: number;
  other_mean: number;
  r_anomaly_salps: number;
}

/** Species name -> individuals counted. */
type SpeciesTotals = Record<string, number>;

/** Everything the report needs; written to output/summary.json. */
interface Summary {
  season: string;
  warm_threshold_c: number;
  cleaning: {
    rows_read: number;
    rows_kept: number;
    reasons: Partial<Record<DropReason, number>>;
    dropped: DroppedRow[];
    species_rows_read: number;
    species_rows_kept: number;
    species_dropped: Record<string, number>;
  };
  regions: RegionStats[];
  correlation: { overall: number; by_region: Record<string, number> };
  months: MonthStats[];
  weekly: { density: number[]; temp: number[] };
  species: { overall: SpeciesTotals; by_region: Record<string, SpeciesTotals> };
  salps: SalpStats;
  findings: string[];
}

// ═════════════════════════════════════════════════════════════════════════════
// Generic helpers
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Pure function. Group items into a Map of arrays, keeping first-seen key order.
 *
 * @example groupBy([1, 2, 3, 4, 5], (n) => n % 2) // Map { 1 => [1, 3, 5], 0 => [2, 4] }
 */
function groupBy<T, K>(items: T[], key: (t: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

/**
 * Pure function. Count items per key, most common first (ties keep first-seen order).
 *
 * @example countBy(["b", "a", "a"], (s) => s) // { a: 2, b: 1 }
 */
function countBy<T, K extends string>(items: T[], key: (t: T) => K): Partial<Record<K, number>> {
  const counts = [...groupBy(items, key)].map(([k, group]) => [k, group.length] as const);
  return Object.fromEntries(counts.sort((a, b) => b[1] - a[1])) as Partial<Record<K, number>>;
}

/**
 * Pure function. Arithmetic mean of f over items.
 *
 * @example mean([{ t: 1 }, { t: 2 }, { t: 6 }], (s) => s.t) // 3
 */
function mean<T>(xs: T[], f: (t: T) => number): number {
  return xs.reduce((total, x) => total + f(x), 0) / xs.length;
}

/**
 * Pure function. Median of f over items (mean of the middle two for an even count).
 *
 * @example median([{ d: 5 }, { d: 1 }, { d: 3 }, { d: 9 }], (s) => s.d) // 4
 */
function median<T>(xs: T[], f: (t: T) => number): number {
  const sorted = xs.map(f).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Pure function. Pearson correlation coefficient of two equal-length arrays.
 *
 * @example pearson([1, 2, 3, 4], [10, 8, 7, 3]) // -0.965…
 */
function pearson(xs: number[], ys: number[]): number {
  const mx = mean(xs, (x) => x);
  const my = mean(ys, (y) => y);
  let sxy = 0, sxx = 0, syy = 0;
  xs.forEach((x, i) => {
    sxy += (x - mx) * (ys[i] - my);
    sxx += (x - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  });
  return sxy / Math.sqrt(sxx * syy);
}

/**
 * Pure function. Sum of an object's values.
 *
 * @example sumValues({ a: 2, b: 5 }) // 7
 */
function sumValues(record: Record<string, number>): number {
  return Object.values(record).reduce((a, b) => a + b, 0);
}

// ═════════════════════════════════════════════════════════════════════════════
// Text helpers
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Pure function. Fixed-point number, like Python's f"{x:.2f}".
 *
 * @example fixed(3.14159, 2) // "3.14"
 */
const fixed = (x: number, digits: number): string => x.toFixed(digits);

/**
 * Pure function. Fixed-point number with an explicit sign.
 *
 * @example signed(0.876, 2) // "+0.88"
 * @example signed(-1.5, 2)  // "-1.50"
 */
const signed = (x: number, digits: number): string => (x >= 0 ? "+" : "") + x.toFixed(digits);

/**
 * Pure function. A fraction as a percentage.
 *
 * @example percent(0.5612, 1) // "56.1%"
 */
const percent = (x: number, digits: number): string => (x * 100).toFixed(digits) + "%";

/**
 * Pure function. Wrap text in an ANSI style; null means plain.
 *
 * @example paint("Findings", "cyan") // "\x1b[36mFindings\x1b[0m"
 */
function paint(text: string, style: Style | null): string {
  if (!style || !USE_COLOR) return text;
  return `\x1b[${STYLES[style]}m${text}\x1b[0m`;
}

/**
 * Pure function. A horizontal bar of block characters, with eighth-cell precision.
 *
 * @example bar(4, 4, 8) // "████████"
 * @example bar(1, 3, 4) // "█▍"
 */
function bar(value: number, maxValue: number, width: number = BAR_WIDTH): string {
  const eighths = maxValue > 0 ? Math.round((8 * width * value) / maxValue) : 0;
  const full = Math.floor(eighths / 8);
  const rest = eighths % 8;
  return "█".repeat(full) + (rest ? BLOCKS[rest] : "");
}

/**
 * Pure function. One character per value, scaled between the smallest and largest value.
 *
 * @example sparkline([1, 2, 3, 4, 5, 6, 7, 8]) // "▁▂▃▄▅▆▇█"
 * @example sparkline([3, 1, 3])                // "█▁█"
 */
function sparkline(values: number[]): string {
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  return values.map((v) => SPARKS[Math.round(((v - low) / span) * (SPARKS.length - 1))]).join("");
}

/**
 * Pure function. Pad text to a width.
 *
 * @example pad("7", 3, ">") // "  7"
 */
function pad(text: string, width: number, align: Align): string {
  return align === "<" ? text.padEnd(width) : text.padStart(width);
}

/**
 * Pure function. Render an aligned text table.
 *
 * @param headers - Column titles
 * @param rows - Cells: plain strings or [text, style] pairs
 * @param aligns - One "<" or ">" per column, e.g. "<>>"
 * @returns Lines, ready to print
 *
 * @example renderTable(["Region", "n"], [["Ross", "4"], ["Weddell", "12"]], "<>").slice(2)
 *          // ["  Ross      4", "  Weddell  12"]
 */
function renderTable(headers: string[], rows: Cell[][], aligns: string): string[] {
  const text = (c: Cell): string => (typeof c === "string" ? c : c[0]);
  const style = (c: Cell): Style | null => (typeof c === "string" ? null : c[1]);
  const align = (i: number): Align => aligns[i] as Align;
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => text(r[i]).length)));
  const last = widths.length - 1;
  const cellWidths = widths.map((w, i) => (i === last && align(i) === "<" ? 0 : w)); // no trailing pad on a left-aligned last column
  const head = headers.map((h, i) => pad(h, widths[i], align(i))).join("  ");
  const rule = widths.map((w) => "─".repeat(w)).join("  ");
  const lines = ["  " + paint(head.trimEnd(), "bold"), "  " + paint(rule, "dim")];
  for (const row of rows) {
    const cells = row.map((c, i) => paint(pad(text(c), cellWidths[i], align(i)), style(c)));
    lines.push(("  " + cells.join("  ")).trimEnd());
  }
  return lines;
}

/**
 * Pure function. Greedy word wrap: split text into lines of at most `width` characters
 * (a single word longer than that gets a line of its own).
 *
 * @example wrapWords("warmer water, fewer krill", 13) // ["warmer water,", "fewer krill"]
 */
function wrapWords(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  return line ? [...lines, line] : lines;
}

/**
 * Pure function. "2026-01" -> "Jan 2026".
 *
 * @example monthLabel("2025-11") // "Nov 2025"
 */
function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  return `${MONTH_NAMES[Number(month) - 1]} ${year}`;
}

/**
 * Pure function. Abbreviate a binomial species name.
 *
 * @example shortSpecies("Euphausia superba") // "E. superba"
 */
function shortSpecies(name: string): string {
  const [genus, epithet] = name.split(" ");
  return `${genus[0]}. ${epithet}`;
}

/**
 * Pure function. Describe a Pearson r in words, with a colour for the terminal.
 *
 * @example correlationStrength(-0.62) // ["strong", "green"]
 * @example correlationStrength(0.1)   // ["weak", "dim"]
 */
function correlationStrength(r: number): [label: string, style: Style] {
  if (Math.abs(r) >= STRONG_R) return ["strong", "green"];
  if (Math.abs(r) >= MODERATE_R) return ["moderate", "yellow"];
  return ["weak", "dim"];
}

// ═════════════════════════════════════════════════════════════════════════════
// Loading and cleaning
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Pure function. Parse CSV text (with "quoted, fields") into rows keyed by the header.
 *
 * @example parseCsv('id,notes\nS-1,"fog, short tow"\n') // [{ id: "S-1", notes: "fog, short tow" }]
 */
function parseCsv(text: string): RawRow[] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { record.push(field); field = ""; }
    else if (ch === "\n") { record.push(field); records.push(record); record = []; field = ""; }
    else if (ch !== "\r") field += ch;
  }
  if (field || record.length) { record.push(field); records.push(record); }
  const [header, ...body] = records;
  return body.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ""])));
}

/** Query. Read a CSV file into rows keyed by the header. */
function readCsv(file: string): RawRow[] {
  return parseCsv(fs.readFileSync(file, "utf8"));
}

/**
 * Pure function. Parse a number; missing markers like "" or "n/a" give null. Garbage throws.
 *
 * @example parseNumber(" 12.5 ") // 12.5
 * @example parseNumber("n/a")    // null
 */
function parseNumber(text: string): number | null {
  const t = text.trim();
  if (MISSING_MARKERS.has(t.toLowerCase())) return null;
  const n = Number(t);
  if (Number.isNaN(n)) throw new Error(`Not a number: "${text}"`);
  return n;
}

/**
 * Pure function. Number of days in a month (month 1-12).
 *
 * @example daysInMonth(2026, 2) // 28
 * @example daysInMonth(2024, 2) // 29
 */
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Pure function. Validate an ISO date (YYYY-MM-DD); anything else gives null.
 *
 * @example parseDate("2026-01-14") // "2026-01-14"
 * @example parseDate("2026-02-30") // null
 * @example parseDate("14/01/2026") // null
 */
function parseDate(text: string): string | null {
  const parts = text.trim().split("-");
  if (parts.length !== 3 || !parts.every((p) => /^\d+$/.test(p))) return null;
  const [year, month, day] = parts.map(Number);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return [String(year).padStart(4, "0"), String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
}

/**
 * Pure function. Days since 1970-01-01 for an ISO date.
 *
 * @example dayNumber("1970-01-02") // 1
 */
function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / MS_PER_DAY;
}

/**
 * Pure function. Check one raw survey row.
 *
 * @example validateSurvey({ station_id: "WS-01", date: "2026-01-02", depth_m: "-35", ... }, stations)
 *          // { ok: false, reason: "negative depth", detail: "depth_m = -35" }
 */
function validateSurvey(row: RawRow, stations: Map<string, Station>): Validation<Survey> {
  const fail = (reason: DropReason, detail: string): Validation<Survey> => ({ ok: false, reason, detail });
  const station = stations.get(row.station_id);
  if (!station) return fail("unknown station", `station_id = ${row.station_id}`);
  const date = parseDate(row.date);
  if (date === null) return fail("bad date", `date = ${row.date}`);
  if (date < SEASON_START || date > SEASON_END) return fail("date outside season", `date = ${row.date}`);
  const numbers: Record<string, number> = {};
  for (const field of ["depth_m", "water_temp_c", "salinity", "krill_density"]) {
    const n = parseNumber(row[field]);
    if (n === null) return fail("missing value", `${field} = ${row[field] || "(empty)"}`);
    numbers[field] = n;
  }
  if (numbers.depth_m <= 0) return fail("negative depth", `depth_m = ${row.depth_m}`);
  if (numbers.water_temp_c < MIN_PLAUSIBLE_TEMP_C || numbers.water_temp_c > MAX_PLAUSIBLE_TEMP_C)
    return fail("impossible temperature", `water_temp_c = ${row.water_temp_c}`);
  if (numbers.krill_density < 0) return fail("negative density", `krill_density = ${row.krill_density}`);
  return {
    ok: true,
    row: {
      survey_id: row.survey_id, station_id: row.station_id, region: station.region, date, month: date.slice(0, 7),
      depth: numbers.depth_m, temp: numbers.water_temp_c, salinity: numbers.salinity,
      density: numbers.krill_density, notes: row.notes,
    },
  };
}

/**
 * Pure function. Validate every survey row; the first copy of a duplicated survey_id wins.
 *
 * @example cleanSurveys([row, row], stations)
 *          // { kept: [survey], dropped: [{ survey_id: "S-9", line: 3, reason: "duplicate survey_id", ... }] }
 */
function cleanSurveys(rows: RawRow[], stations: Map<string, Station>): { kept: Survey[]; dropped: DroppedRow[] } {
  const kept: Survey[] = [];
  const dropped: DroppedRow[] = [];
  const firstLine = new Map<string, number>();
  rows.forEach((raw, index) => {
    const line = index + 2; // line 1 is the header
    let result = validateSurvey(raw, stations);
    if (result.ok && firstLine.has(result.row.survey_id)) {
      result = { ok: false, reason: "duplicate survey_id", detail: `first seen on line ${firstLine.get(raw.survey_id)}` };
    }
    if (result.ok) {
      firstLine.set(result.row.survey_id, line);
      kept.push(result.row);
    } else {
      dropped.push({ survey_id: raw.survey_id, line, reason: result.reason, detail: result.detail });
    }
  });
  return { kept, dropped };
}

/**
 * Pure function. Keep species counts that are whole, non-negative and belong to a kept survey.
 *
 * @example cleanSpecies([{ survey_id: "S-1", species: "Salpa thompsoni", count: "12" }], new Set(["S-1"]))
 *          // { kept: [{ survey_id: "S-1", species: "Salpa thompsoni", count: 12 }], reasons: {} }
 */
function cleanSpecies(rows: RawRow[], surveyIds: Set<string>): { kept: SpeciesCount[]; reasons: Record<string, number> } {
  const kept: SpeciesCount[] = [];
  const reasons: Record<string, number> = {};
  const note = (reason: string) => (reasons[reason] = (reasons[reason] ?? 0) + 1);
  for (const row of rows) {
    const count = parseNumber(row.count);
    if (!surveyIds.has(row.survey_id)) note("survey was dropped");
    else if (count === null || count < 0 || !Number.isInteger(count)) note("bad count");
    else kept.push({ survey_id: row.survey_id, species: row.species, count });
  }
  return { kept, reasons };
}

// ═════════════════════════════════════════════════════════════════════════════
// Statistics
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Pure function. Per-region counts, density, temperature and temp/density correlation,
 * sorted by mean density (highest first).
 *
 * @example regionStats(surveys, stations)[0] // { region: "Weddell Sea", surveys: 82, mean_density: 42.4, ... }
 */
function regionStats(surveys: Survey[], stations: Map<string, Station>): RegionStats[] {
  const stationCount = countBy([...stations.values()], (s) => s.region);
  const stats = [...groupBy(surveys, (s) => s.region)].map(([region, group]): RegionStats => ({
    region,
    stations: stationCount[region] ?? 0,
    surveys: group.length,
    mean_density: mean(group, (s) => s.density),
    median_density: median(group, (s) => s.density),
    mean_temp: mean(group, (s) => s.temp),
    r_temp_density: pearson(group.map((s) => s.temp), group.map((s) => s.density)),
  }));
  return stats.sort((a, b) => b.mean_density - a.mean_density);
}

/**
 * Pure function. Each survey's temperature minus its region's season mean, keyed by survey_id.
 *
 * @example temperatureAnomalies([{ survey_id: "S-1", region: "Ross Shelf", temp: -1.0, ... }],
 *                               [{ region: "Ross Shelf", mean_temp: -1.5, ... }]) // Map { "S-1" => 0.5 }
 */
function temperatureAnomalies(surveys: Survey[], regions: RegionStats[]): Map<string, number> {
  const meanTemp = new Map(regions.map((r) => [r.region, r.mean_temp]));
  return new Map(surveys.map((s) => [s.survey_id, s.temp - meanTemp.get(s.region)!]));
}

/**
 * Pure function. Per-month statistics, sorted by month; "warm" when the mean anomaly exceeds WARM_THRESHOLD_C.
 *
 * @example monthlyStats(surveys, anomalies)[2] // { month: "2026-01", mean_anomaly: 0.88, warm: true, ... }
 */
function monthlyStats(surveys: Survey[], anomalies: Map<string, number>): MonthStats[] {
  const months = [...groupBy(surveys, (s) => s.month)].sort(([a], [b]) => (a < b ? -1 : 1));
  return months.map(([month, group]) => {
    const anomaly = mean(group, (s) => anomalies.get(s.survey_id)!);
    return {
      month, surveys: group.length, mean_temp: mean(group, (s) => s.temp), mean_anomaly: anomaly,
      mean_density: mean(group, (s) => s.density), warm: anomaly > WARM_THRESHOLD_C,
    };
  });
}

/**
 * Pure function. Mean density and mean temperature for each week of the season that has surveys.
 *
 * @example weeklySeries(surveys) // { density: [31.2, 30.8, ...], temp: [-0.21, -0.18, ...] }
 */
function weeklySeries(surveys: Survey[]): Summary["weekly"] {
  const start = dayNumber(SEASON_START);
  const week = (s: Survey) => Math.floor((dayNumber(s.date) - start) / DAYS_PER_WEEK);
  const weeks = [...groupBy(surveys, week)].sort(([a], [b]) => a - b).map(([, group]) => group);
  return { density: weeks.map((g) => mean(g, (s) => s.density)), temp: weeks.map((g) => mean(g, (s) => s.temp)) };
}

/**
 * Pure function. Individuals counted per species, overall and per region (species sorted by total).
 *
 * @example speciesComposition(species, surveys).overall // { "Euphausia superba": 26569, ... }
 */
function speciesComposition(species: SpeciesCount[], surveys: Survey[]): Summary["species"] {
  const regionOf = new Map(surveys.map((s) => [s.survey_id, s.region]));
  const total = (rows: SpeciesCount[]) => rows.reduce((n, r) => n + r.count, 0);
  const totals = [...groupBy(species, (r) => r.species)].map(([name, rows]) => [name, total(rows)] as const);
  const order = totals.sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const byRegion = groupBy(species, (r) => regionOf.get(r.survey_id)!);
  const tally = (rows: SpeciesCount[]): SpeciesTotals =>
    Object.fromEntries(order.map((name) => [name, total(rows.filter((r) => r.species === name))]));
  return {
    overall: tally(species),
    by_region: Object.fromEntries([...byRegion].map(([region, rows]) => [region, tally(rows)])),
  };
}

/**
 * Pure function. Mean salps per tow in warm surveys (anomaly > WARM_THRESHOLD_C) versus the rest.
 *
 * @example salpsVsWarmth(species, surveys, anomalies) // { warm_mean: 46.9, other_mean: 8.5, ... }
 */
function salpsVsWarmth(species: SpeciesCount[], surveys: Survey[], anomalies: Map<string, number>): SalpStats {
  const salps = new Map<string, number>();
  for (const r of species) if (r.species === SALP) salps.set(r.survey_id, (salps.get(r.survey_id) ?? 0) + r.count);
  const salpsOf = (s: Survey) => salps.get(s.survey_id) ?? 0;
  const isWarm = (s: Survey) => anomalies.get(s.survey_id)! > WARM_THRESHOLD_C;
  const warm = surveys.filter(isWarm);
  const other = surveys.filter((s) => !isWarm(s));
  return {
    warm_surveys: warm.length, other_surveys: other.length,
    warm_mean: mean(warm, salpsOf), other_mean: mean(other, salpsOf),
    r_anomaly_salps: pearson(surveys.map((s) => anomalies.get(s.survey_id)!), surveys.map(salpsOf)),
  };
}

/**
 * Pure function. Plain-English findings generated from the summary numbers.
 *
 * @example findings(summary)[4] // "Density peaked in Feb 2026 at 47.0/m²."
 */
function findings(summary: Omit<Summary, "findings">): string[] {
  const { regions, months, cleaning, correlation: corr, salps } = summary;
  const densest = regions[0];
  const sparsest = regions[regions.length - 1];
  const strongest = regions.reduce((a, b) => (b.r_temp_density < a.r_temp_density ? b : a));
  const peak = months.reduce((a, b) => (b.mean_density > a.mean_density ? b : a));
  const warmest = months.reduce((a, b) => (b.mean_anomaly > a.mean_anomaly ? b : a));
  const others = months.filter((m) => m !== warmest);
  const drop = 1 - warmest.mean_density / mean(others, (m) => m.mean_density);
  const [topReason, topCount] = Object.entries(cleaning.reasons)[0];
  const direction = corr.overall < 0 ? "fewer" : "more";
  return [
    `${cleaning.dropped.length} of ${cleaning.rows_read} survey rows were dropped during cleaning ` +
      `(most common reason: ${topReason}, ${topCount} rows).`,
    `${densest.region} had the densest krill (mean ${fixed(densest.mean_density, 1)}/m²), ` +
      `${sparsest.region} the sparsest (${fixed(sparsest.mean_density, 1)}/m²).`,
    `Warmer water goes with ${direction} krill: r = ${fixed(corr.overall, 2)} across all surveys ` +
      `(${correlationStrength(corr.overall)[0]}), strongest in ${strongest.region} ` +
      `(r = ${fixed(strongest.r_temp_density, 2)}).`,
    `${monthLabel(warmest.month)} was the warmest month (${signed(warmest.mean_anomaly, 2)} °C above normal); ` +
      `mean density that month was ${percent(drop, 0)} below the other months.`,
    `Density peaked in ${monthLabel(peak.month)} at ${fixed(peak.mean_density, 1)}/m².`,
    `Salps follow the heat: ${fixed(salps.warm_mean, 1)} per tow in warm surveys versus ` +
      `${fixed(salps.other_mean, 1)} in the rest (${fixed(salps.warm_mean / salps.other_mean, 1)}×).`,
  ];
}

/**
 * Pure function. Clean the raw rows and compute every statistic the report needs.
 *
 * @example buildSummary(stations, surveyRows, speciesRows).cleaning.rows_kept // 350
 */
function buildSummary(stations: Map<string, Station>, surveyRows: RawRow[], speciesRows: RawRow[]): Summary {
  const { kept: surveys, dropped } = cleanSurveys(surveyRows, stations);
  const { kept: species, reasons } = cleanSpecies(speciesRows, new Set(surveys.map((s) => s.survey_id)));
  const regions = regionStats(surveys, stations);
  const anomalies = temperatureAnomalies(surveys, regions);
  const partial: Omit<Summary, "findings"> = {
    season: `${SEASON_START} to ${SEASON_END}`,
    warm_threshold_c: WARM_THRESHOLD_C,
    cleaning: {
      rows_read: surveyRows.length, rows_kept: surveys.length,
      reasons: countBy(dropped, (d) => d.reason), dropped,
      species_rows_read: speciesRows.length, species_rows_kept: species.length, species_dropped: reasons,
    },
    regions,
    correlation: {
      overall: pearson(surveys.map((s) => s.temp), surveys.map((s) => s.density)),
      by_region: Object.fromEntries(regions.map((r) => [r.region, r.r_temp_density])),
    },
    months: monthlyStats(surveys, anomalies),
    weekly: weeklySeries(surveys),
    species: speciesComposition(species, surveys),
    salps: salpsVsWarmth(species, surveys, anomalies),
  };
  return { ...partial, findings: findings(partial) };
}

/**
 * Pure function. JSON with every non-integer number rounded (for tidy output files).
 *
 * @example roundedJson({ r: -0.61234 }, 3) // '{\n  "r": -0.612\n}'
 */
function roundedJson(value: unknown, digits: number = 3): string {
  const scale = 10 ** digits;
  const round = (_key: string, v: unknown) => (typeof v === "number" && !Number.isInteger(v) ? Math.round(v * scale) / scale : v);
  return JSON.stringify(value, round, 2) + "\n";
}

// ═════════════════════════════════════════════════════════════════════════════
// Markdown report
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Pure function. A GitHub-style Markdown table; aligns has one "<" or ">" per column.
 *
 * @example markdownTable(["Region", "n"], [["Ross", "4"]], "<>")
 *          // "| Region | n |\n| :-- | --: |\n| Ross | 4 |"
 */
function markdownTable(headers: string[], rows: string[][], aligns: string): string {
  const rule = [...aligns].map((a) => (a === ">" ? "--:" : ":--"));
  return [headers, rule, ...rows].map((cells) => "| " + cells.join(" | ") + " |").join("\n");
}

/**
 * Pure function. The full Markdown report for output/report.md.
 *
 * @example reportMarkdown(summary).split("\n")[0] // "# Krill Census: season report"
 */
function reportMarkdown(summary: Summary): string {
  const c = summary.cleaning;
  const salps = summary.salps;
  const overall = summary.species.overall;
  const names = Object.keys(overall);
  const total = sumValues(overall);
  const regionRows = summary.regions.map((r) => [
    r.region, String(r.stations), String(r.surveys), fixed(r.mean_density, 1),
    fixed(r.median_density, 1), fixed(r.mean_temp, 2), fixed(r.r_temp_density, 2),
  ]);
  const monthRows = summary.months.map((m) => [
    monthLabel(m.month), String(m.surveys), fixed(m.mean_temp, 2), signed(m.mean_anomaly, 2),
    fixed(m.mean_density, 1), m.warm ? "warm" : "",
  ]);
  const speciesRows = names.map((name) => [`*${name}*`, String(overall[name]), percent(overall[name] / total, 1)]);
  const mixRows = Object.entries(summary.species.by_region).map(([region, counts]) => [
    region, ...names.map((name) => percent(counts[name] / sumValues(counts), 0)),
  ]);
  const droppedRows = c.dropped.map((d) => [d.survey_id, String(d.line), d.reason, `\`${d.detail}\``]);
  return [
    "# Krill Census: season report",
    "",
    `Season ${summary.season}. ${c.rows_kept} clean surveys from ${summary.regions.length} regions. ` +
      "Krill density is individuals per m² of sea surface.",
    "",
    "## Findings",
    "",
    ...summary.findings.map((line) => `- ${line}`),
    "",
    "## Regions",
    "",
    markdownTable(["Region", "Stations", "Surveys", "Mean density", "Median density", "Mean temp °C",
      "r (temp, density)"], regionRows, "<>>>>>>"),
    "",
    `Overall correlation between water temperature and krill density: **r = ${fixed(summary.correlation.overall, 2)}**.`,
    "",
    "## Month by month",
    "",
    markdownTable(["Month", "Surveys", "Mean temp °C", "Anomaly °C", "Mean density", ""], monthRows, "<>>>><"),
    "",
    "A month is marked *warm* when its mean anomaly (temperature above the region's season mean) " +
      `is more than ${summary.warm_threshold_c} °C.`,
    "",
    "## Species",
    "",
    markdownTable(["Species", "Individuals", "Share"], speciesRows, "<>>"),
    "",
    markdownTable(["Region", ...names], mixRows, "<" + ">".repeat(names.length)),
    "",
    `Salps per tow: **${fixed(salps.warm_mean, 1)}** in ${salps.warm_surveys} warm surveys, ` +
      `**${fixed(salps.other_mean, 1)}** in the other ${salps.other_surveys}.`,
    "",
    "## Data cleaning",
    "",
    `Kept ${c.rows_kept} of ${c.rows_read} survey rows and ${c.species_rows_kept} of ` +
      `${c.species_rows_read} species rows.`,
    "",
    markdownTable(["Survey", "Line", "Reason", "Detail"], droppedRows, "<><<"),
    "",
  ].join("\n");
}

// ═════════════════════════════════════════════════════════════════════════════
// Terminal output
// ═════════════════════════════════════════════════════════════════════════════

/** Command. Print a section heading with a rule under it. */
function printSection(title: string): void {
  console.log();
  console.log(paint(`▌ ${title}`, "heading"));
  console.log(paint("─".repeat(RULE_WIDTH), "dim"));
}

/** Command. Print each line. */
function printLines(lines: string[]): void {
  for (const line of lines) console.log(line);
}

/** Command. Print the cleaning report: what was dropped and why. */
function printCleaning(c: Summary["cleaning"]): void {
  printSection("Cleaning report");
  console.log(`  surveys  ${paint(String(c.rows_kept), "green")} kept, ${paint(String(c.dropped.length), "red")} dropped ` +
    `of ${c.rows_read} rows`);
  const speciesDropped = Object.entries(c.species_dropped).map(([reason, n]) => `${n} ${reason}`).join(", ");
  console.log(`  species  ${paint(String(c.species_rows_kept), "green")} kept, ` +
    `${paint(String(c.species_rows_read - c.species_rows_kept), "red")} dropped (${speciesDropped})`);
  console.log();
  const rows: Cell[][] = c.dropped.map((d) => [d.survey_id, String(d.line), [d.reason, "yellow"], [d.detail, "dim"]]);
  printLines(renderTable(["Survey", "Line", "Reason", "Detail"], rows, "<><<"));
}

/** Command. Print the per-region table and the temperature/density correlation. */
function printRegions(summary: Summary): void {
  printSection("Regions  (krill per m², sorted by mean density)");
  const top = Math.max(...summary.regions.map((r) => r.mean_density));
  const rows: Cell[][] = summary.regions.map((r) => {
    const style = correlationStrength(r.r_temp_density)[1];
    return [r.region, String(r.stations), String(r.surveys), fixed(r.mean_density, 1), fixed(r.median_density, 1),
      signed(r.mean_temp, 2), [signed(r.r_temp_density, 2), style], [bar(r.mean_density, top), "cyan"]];
  });
  printLines(renderTable(["Region", "Stns", "Surveys", "Mean", "Median", "Temp °C", "r", ""], rows, "<>>>>>><"));
  const overall = summary.correlation.overall;
  const [label, style] = correlationStrength(overall);
  console.log();
  console.log(`  all surveys  r = ${paint(signed(overall, 2), style)}  ${label}` +
    `${overall < 0 ? ": warmer water, fewer krill" : ""}`);
  console.log(paint(`  r = temperature/density correlation; |r| ≥ ${STRONG_R} strong, ≥ ${MODERATE_R} moderate`, "dim"));
}

/** Command. Print the monthly trend table and weekly sparklines. */
function printMonths(summary: Summary): void {
  printSection(`Month by month  (warm = anomaly above +${WARM_THRESHOLD_C} °C)`);
  const top = Math.max(...summary.months.map((m) => m.mean_density));
  const rows: Cell[][] = summary.months.map((m) => [
    monthLabel(m.month), String(m.surveys), signed(m.mean_temp, 2), [signed(m.mean_anomaly, 2), m.warm ? "red" : null],
    fixed(m.mean_density, 1), [bar(m.mean_density, top), m.warm ? "red" : "green"], m.warm ? ["▲ warm", "red"] : "",
  ]);
  printLines(renderTable(["Month", "Surveys", "Temp °C", "Anomaly", "Density", "", ""], rows, "<>>>><<"));
  const { density, temp } = summary.weekly;
  console.log();
  console.log(`  density by week  ${paint(sparkline(density), "green")}  ` +
    paint(`${fixed(Math.min(...density), 0)}–${fixed(Math.max(...density), 0)} per m²`, "dim"));
  console.log(`  temp by week     ${paint(sparkline(temp), "red")}  ` +
    paint(`${signed(Math.min(...temp), 2)} to ${signed(Math.max(...temp), 2)} °C`, "dim"));
}

/** Command. Print species composition overall, per region (as a console.table), and salps versus warmth. */
function printSpecies(summary: Summary): void {
  printSection("Species  (individuals counted in net tows)");
  const overall = summary.species.overall;
  const total = sumValues(overall);
  const top = Math.max(...Object.values(overall));
  const rows: Cell[][] = Object.entries(overall).map(([name, n]) => [name, String(n), percent(n / total, 1), [bar(n, top), "cyan"]]);
  printLines(renderTable(["Species", "Count", "Share", ""], rows, "<>><"));
  console.log();
  const mix = Object.fromEntries(Object.entries(summary.species.by_region).map(([region, counts]) => [
    region, Object.fromEntries(Object.keys(overall).map((name) => [shortSpecies(name), percent(counts[name] / sumValues(counts), 0)])),
  ]));
  console.table(mix);
  const s = summary.salps;
  console.log();
  console.log(`  salps per tow  ${paint(fixed(s.warm_mean, 1), "red")} in ${s.warm_surveys} warm surveys, ` +
    `${paint(fixed(s.other_mean, 1), "green")} in the other ${s.other_surveys}`);
  console.log(`                 r(temperature anomaly, salps) = ${signed(s.r_anomaly_salps, 2)}`);
}

/** Command. Print the numbered findings. */
function printFindings(summary: Summary): void {
  printSection("Findings");
  summary.findings.forEach((line, i) => {
    const [first, ...rest] = wrapWords(line, RULE_WIDTH - FINDING_INDENT);
    console.log(`  ${paint(`${i + 1}.`, "cyan")} ${first}`);
    for (const more of rest) console.log(" ".repeat(FINDING_INDENT) + more);
  });
}

/** Command. Write output/summary.json and output/report.md; returns the paths written. */
function writeOutputs(summary: Summary): string[] {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const jsonPath = path.join(OUTPUT_DIR, "summary.json");
  const mdPath = path.join(OUTPUT_DIR, "report.md");
  fs.writeFileSync(jsonPath, roundedJson(summary));
  fs.writeFileSync(mdPath, reportMarkdown(summary));
  return [jsonPath, mdPath];
}

/** Command. Load, clean, analyse, print, and write the outputs. */
function main(): void {
  const stationRows = readCsv(path.join(DATA_DIR, "stations.csv")) as unknown as Station[];
  const stations = new Map(stationRows.map((s) => [s.station_id, s]));
  const summary = buildSummary(stations, readCsv(path.join(DATA_DIR, "surveys.csv")), readCsv(path.join(DATA_DIR, "species.csv")));
  const regions = new Set(stationRows.map((s) => s.region)).size;
  console.log(paint("  KRILL CENSUS", "heading") + paint(`  ·  season ${summary.season}`, "dim"));
  console.log(paint(`  ${stations.size} stations in ${regions} regions  ·  ${summary.cleaning.rows_read} survey rows  ·  ` +
    `${summary.cleaning.species_rows_read} species rows`, "dim"));
  printCleaning(summary.cleaning);
  printRegions(summary);
  printMonths(summary);
  printSpecies(summary);
  printFindings(summary);
  console.log();
  for (const file of writeOutputs(summary)) console.log(paint(`  wrote ${file}`, "dim"));
}

main();
