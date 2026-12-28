/**
 * A small fluent helper for writing demo workbooks (WorkbookDoc, see ../lib/doc.js) readably.
 *
 *   const b = book("Household budget");
 *   const s = b.sheet("Budget", {gridlines: false, tab: "#0F766E"});
 *   s.set("A1", "Monthly budget", {bold: true, size: 18}).merge("A1:F1");
 *   s.row("A3", ["Item", "Jan", "Feb"], HEADER);           // values rightwards from A3
 *   s.rows("A4", [["Rent", 1850, 1850], ["Food", 420, 390]], [null, MONEY, MONEY]);  // per-column styles
 *   s.style("B4:C5", {numFmt: '"$"#,##0'});                 // merge style keys into every cell of a range
 *   s.width("A", 180).width("B:M", 84).height(1, 36).freeze(3, 1);
 *   s.cf({type: "cellIs", range: "B4:M9", operator: "gt", values: [500], style: {color: "#DC2626"}});
 *   s.validation({type: "list", range: "A4:A9", source: "Rent,Food"});
 *   s.chart({type: "pie", range: "A3:B9", anchor: "H3", w: 420, h: 280});  // range without a sheet = this sheet
 *   b.name("Rate", s.abs("C4"));                            // "=Budget!$C$4"
 *   b.doc()                                                  // the WorkbookDoc
 *
 * Addresses are A1 text and row numbers are 1-based, as a spreadsheet user writes them; the doc stores 0-based.
 * A style argument is a Style object, an array of them (merged left to right; null entries skipped), or null —
 * except in row()/rows(), where an array means one style per column (each entry may itself be such an array).
 * Styles are interned into doc.styles when doc() runs, so equal styles share one index.
 * For very large generated sheets, sheet.bulk(r, c, raw, styleIndex) appends a raw 0-based cell with an index from
 * book.style(); bulk cells skip the per-cell map (fast) and cannot be restyled afterwards.
 */
import {DOC_FORMAT, DOC_VERSION} from "../lib/doc.js";
import {cellKey, cellName, colIndex, parseCell, parseRange, quoteSheet} from "../lib/addr.js";

/**
 * Pure function. Merge a style argument (object, array of objects/nulls, or null) into one Style object.
 *
 * @param {Object|Array<Object|null>|null|undefined} style
 * @returns {Object}
 *
 * @example mergeStyle([{bold: true, size: 14}, null, {size: 18}]) // {bold: true, size: 18}
 * @example mergeStyle(null) // {}
 */
export const mergeStyle = style => Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean).map(mergeStyle)) : {...style};

/**
 * Pure function. A stable text key for a Style object (keys sorted), used to intern equal styles.
 *
 * @param {Object} style
 * @returns {string}
 *
 * @example styleKey({size: 12, bold: true}) === styleKey({bold: true, size: 12}) // true
 */
export const styleKey = style => JSON.stringify(Object.keys(style).sort().map(k => [k, style[k]]));

/**
 * Pure function. 0-based column indexes for "B" or "B:M".
 *
 * @param {string} cols
 * @returns {number[]}
 *
 * @example colSpan("B:D") // [1, 2, 3]
 * @example colSpan("A") // [0]
 */
export function colSpan(cols) {
  const [a, b = a] = cols.split(":").map(colIndex);
  return Array.from({length: b - a + 1}, (_, i) => a + i);
}

/**
 * Pure function. Parse a cell reference or throw a clear error (demos are code: a bad address is a bug).
 *
 * @param {string} ref
 * @returns {{r: number, c: number}}
 *
 * @example mustCell("C5") // {r: 4, c: 2}
 */
export function mustCell(ref) {
  const cell = parseCell(ref);
  if (!cell) throw new Error(`builder: bad cell reference "${ref}"`);
  return cell;
}

/**
 * Pure function. Parse a range (no sheet prefix) or throw a clear error.
 *
 * @param {string} ref
 * @returns {{r1: number, c1: number, r2: number, c2: number, sheet: string}}
 *
 * @example mustRange("A1:B3") // {r1: 0, c1: 0, r2: 2, c2: 1, sheet: ""}
 */
export function mustRange(ref) {
  const range = parseRange(ref);
  if (!range) throw new Error(`builder: bad range "${ref}"`);
  return range;
}

/**
 * Near-pure function (each call returns a fresh mutable builder). Start a workbook.
 *
 * @param {string} title
 * @returns {{sheet: Function, name: Function, style: Function, doc: Function}}
 *
 * @example book("Budget").sheet("Main").set("A1", 5).book.doc().sheets[0].cells // [[0, 0, 5]]
 */
export function book(title) {
  const styles = [], styleIndex = new Map(), sheets = [], names = [];
  let active = 0;

  const internStyle = style => {
    const merged = mergeStyle(style);
    if (!Object.keys(merged).length) return undefined;
    const key = styleKey(merged);
    if (!styleIndex.has(key)) { styleIndex.set(key, styles.length); styles.push(merged); }
    return styleIndex.get(key);
  };

  const b = {
    /** Command. Add a sheet; opts: {gridlines, tab (colour), zoom, active (make it the open sheet)}. */
    sheet(name, opts = {}) {
      if (opts.active) active = sheets.length;
      const s = makeSheet(b, name, opts);
      sheets.push(s);
      return s;
    },
    /** Command. Add a named range or constant, e.g. b.name("Rate", "=Loan!$C$4"). */
    name(name, expression) { names.push({name, expression}); return b; },
    /** Command. Intern a style now and return its index (for sheet.bulk). */
    style: style => internStyle(style),
    /** Query. Build the WorkbookDoc. */
    doc() {
      const out = sheets.map(s => s.toDoc(internStyle));
      return {format: DOC_FORMAT, version: DOC_VERSION, title, styles, sheets: out, activeSheet: active, ...(names.length ? {names} : {})};
    },
  };
  return b;
}

/**
 * Near-pure function (returns a fresh mutable builder). A sheet builder; use book().sheet(name) instead of calling this.
 *
 * @param {Object} b - The owning book builder
 * @param {string} name
 * @param {{gridlines?: boolean, tab?: string, zoom?: number}} opts
 * @returns {Object} sheet builder (methods chain and return the sheet)
 *
 * @example book("x").sheet("Data").set("B2", "=1+1").toDoc(() => undefined).cells // [[1, 1, "=1+1"]]
 */
function makeSheet(b, name, opts) {
  const cells = new Map();  // cellKey -> {r, c, raw, style}
  const bulk = [];          // [r, c, raw, styleIndex] appended raw, for huge generated sheets
  const meta = {colWidths: {}, rowHeights: {}, merges: [], cf: [], validations: [], charts: [], hiddenCols: [], hiddenRows: []};
  let ids = 0;
  const nextId = kind => `${kind}${++ids}`;
  const qname = quoteSheet(name);

  const cellAt = (r, c) => {
    const key = cellKey(r, c);
    if (!cells.has(key)) cells.set(key, {r, c, raw: null, style: {}});
    return cells.get(key);
  };
  const ranges = spec => (spec.ranges ?? [spec.range]).map(text => { mustRange(text); return text; });
  const withRanges = (spec, kind) => {
    const {range, ...rest} = spec;
    return {id: nextId(kind), ...rest, ranges: ranges(spec)};
  };

  const s = {
    book: b,
    name,
    /** Command. Set one cell's raw value ("=..." is a formula), merging the style. */
    set(ref, raw, style) {
      const {r, c} = mustCell(ref);
      const cell = cellAt(r, c);
      cell.raw = raw;
      Object.assign(cell.style, mergeStyle(style));
      return s;
    },
    /** Command. Write values rightwards from ref; style is one style for all, or an array of per-column styles. */
    row(ref, values, style) {
      const {r, c} = mustCell(ref);
      values.forEach((v, i) => {
        const cell = cellAt(r, c + i);
        cell.raw = v;
        Object.assign(cell.style, mergeStyle(isPerColumn(style) ? style[i] : style));
      });
      return s;
    },
    /** Command. Write a 2D block from ref downwards; style as in row(). */
    rows(ref, block, style) {
      const {r, c} = mustCell(ref);
      block.forEach((values, i) => s.row(cellName(r + i, c), values, style));
      return s;
    },
    /** Command. Merge style keys into every cell of a range (creates empty styled cells where needed). */
    style(range, style) {
      const g = mustRange(range), add = mergeStyle(style);
      for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) Object.assign(cellAt(r, c).style, add);
      return s;
    },
    /** Command. Append a raw 0-based cell with a book.style() index; fast path for huge sheets, no restyling. */
    bulk(r, c, raw, styleIndex) { bulk.push(styleIndex === undefined ? [r, c, raw] : [r, c, raw, styleIndex]); return s; },
    /** Command. Column width in px for "B" or "B:M". */
    width(cols, px) { for (const c of colSpan(cols)) meta.colWidths[c] = px; return s; },
    /** Command. Row height in px; row is the 1-based row number (or an array of them). */
    height(rows, px) { for (const r of [rows].flat()) meta.rowHeights[r - 1] = px; return s; },
    /** Command. Merge a range, e.g. "A1:F1"; optional style merges into its cells. */
    merge(range, style) { mustRange(range); meta.merges.push(range); if (style) s.style(range, style); return s; },
    /** Command. Freeze rows above and columns left. */
    freeze(rows, cols = 0) { meta.freeze = {rows, cols}; return s; },
    /** Command. Hide columns "B" or "B:D". */
    hideCols(cols) { meta.hiddenCols.push(...colSpan(cols)); return s; },
    /** Command. Conditional format; give `range` (one) or `ranges`; id is generated. */
    cf(spec) { meta.cf.push(withRanges(spec, "cf")); return s; },
    /** Command. Data validation; give `range` or `ranges`; id is generated. */
    validation(spec) { meta.validations.push(withRanges(spec, "dv")); return s; },
    /** Command. Chart; anchor is "H3" (or {r, c}); a range without "Sheet!" refers to this sheet. */
    chart(spec) {
      const anchor = typeof spec.anchor === "string" ? mustCell(spec.anchor) : spec.anchor;
      const range = spec.range.includes("!") ? spec.range : `${qname}!${spec.range}`;
      if (!parseRange(range)) throw new Error(`builder: bad chart range "${range}"`);
      meta.charts.push({id: nextId("chart"), ...spec, range, anchor});
      return s;
    },
    /** Command. Autofilter over a range with its header row. */
    filter(range) { mustRange(range); meta.filter = {range}; return s; },
    /** Pure function. Absolute reference to a cell or range on this sheet as a formula: s.abs("C4") -> "=Loan!$C$4". */
    abs: ref => "=" + s.ref(ref),
    /** Pure function. Absolute reference text without "=": s.ref("A2:A9") -> "Data!$A$2:$A$9". */
    ref: ref => `${qname}!${ref.split(":").map(p => p.replace(/^([A-Z]+)(\d+)$/, "$$$1$$$2")).join(":")}`,
    /** Query. This sheet as a SheetDoc, interning styles through the book. */
    toDoc(intern) {
      const out = [...cells.values()].sort((x, y) => x.r - y.r || x.c - y.c).map(({r, c, raw, style}) => {
        const index = intern(style);
        return index === undefined ? [r, c, raw] : [r, c, raw, index];
      });
      const doc = {name, cells: bulk.length ? out.concat(bulk) : out};
      for (const [key, value] of Object.entries(meta)) if (isPresent(value)) doc[key] = value;
      if (opts.gridlines === false) doc.gridlines = false;
      if (opts.tab) doc.tabColor = opts.tab;
      if (opts.zoom) doc.zoom = opts.zoom;
      return doc;
    },
  };
  return s;
}

/**
 * Pure function. Whether a row() style argument is a per-column array (one entry per column) rather than one style.
 * To give a whole row one composite style, pass mergeStyle([...]) or an object.
 *
 * @param {*} style
 * @returns {boolean}
 *
 * @example isPerColumn([{bold: true}, null]) // true
 * @example isPerColumn({bold: true}) // false
 */
const isPerColumn = style => Array.isArray(style);

/**
 * Pure function. Whether a SheetDoc meta value is worth writing (non-empty array/object, or a defined scalar).
 *
 * @example isPresent([]) // false
 * @example isPresent({rows: 1, cols: 0}) // true
 */
const isPresent = v => Array.isArray(v) ? v.length > 0 : typeof v === "object" ? v !== null && Object.keys(v).length > 0 : v !== undefined;

/**
 * Near-pure function (the returned generator advances its own state). Seeded PRNG (mulberry32) so demo data is
 * the same on every build.
 *
 * @param {number} seed
 * @returns {() => number} uniform in [0, 1)
 *
 * @example const rand = prng(42); rand() // 0.6011037519201636 (always, for seed 42)
 */
export function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. Helpers over a uniform generator: pick from a list, weighted pick, integer in [lo, hi], normal.
 *
 * @param {() => number} rand
 * @returns {{pick: Function, weighted: Function, int: Function, normal: Function}}
 *
 * @example const r = randomTools(prng(1)); r.int(1, 6) // an integer 1..6, the same every run
 */
export function randomTools(rand) {
  return {
    pick: list => list[Math.floor(rand() * list.length)],
    weighted(list, weights) {
      let x = rand() * weights.reduce((a, w) => a + w, 0);
      for (let i = 0; i < list.length; i++) if ((x -= weights[i]) < 0) return list[i];
      return list[list.length - 1];
    },
    int: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)),
    // Box-Muller transform; 1 - rand() keeps the log argument in (0, 1]
    normal: (mean, sd) => mean + sd * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()),
  };
}

const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);  // serial 0 in the 1900 date system (Excel, HyperFormula)
const DAY_MS = 86400000;

/**
 * Pure function. Spreadsheet date serial for a calendar date (1900 date system, valid after 1900-03-01).
 *
 * @param {number} y
 * @param {number} m - Month 1..12 (overflow rolls into the next year, like DATE())
 * @param {number} d
 * @returns {number}
 *
 * @example serial(2026, 1, 1) // 46023
 */
export const serial = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - EXCEL_EPOCH_MS) / DAY_MS);

/**
 * Pure function. Calendar date {y, m, d} for a date serial.
 *
 * @example fromSerial(46023) // {y: 2026, m: 1, d: 1}
 */
export function fromSerial(n) {
  const t = new Date(EXCEL_EPOCH_MS + n * DAY_MS);
  return {y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate()};
}

/** Number format codes shared by the demos. */
export const FMT = {
  money: '"$"#,##0.00;[Red]-"$"#,##0.00',
  money0: '"$"#,##0;[Red]-"$"#,##0',
  moneyK: '"$"#,##0.0,"k"',  // thousands: 125400 -> $125.4k
  int: "#,##0",
  dec1: "#,##0.0",
  pct: "0%",
  pct1: "0.0%",
  pct2: "0.00%",
  date: "yyyy-mm-dd",
  dateLong: "d mmm yyyy",
  month: "mmm",
  monthYear: "mmm yyyy",
  delta: '+0.0%;[Red]-0.0%;0.0%',
};
