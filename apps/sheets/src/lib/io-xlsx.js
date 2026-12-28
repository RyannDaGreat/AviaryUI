/**
 * XLSX import and export with ExcelJS (it keeps styles), to and from the WorkbookDoc schema in doc.js.
 * JSZip (ExcelJS's own zip library) reads the theme colours and the defined names straight from the file, because
 * ExcelJS keeps only absolute cell ranges as names and does not expose the theme.
 */
import ExcelJS from "exceljs";
import JSZip from "jszip";
import {DOC_FORMAT, DOC_VERSION} from "./doc.js";
import {MAX_COLS, cellName, parseRange, rangeName} from "./addr.js";

const MAX_DIGIT_WIDTH = 7;  // px width of "0" in Calibri 11 at 96 dpi: the unit of Excel column widths
const PX_PER_POINT = 4 / 3;  // 96 dpi screen pixels per typographic point (72 per inch)
const PERCENT = 100;  // Excel stores zoom as a percentage
const XLSX_ZOOM_MIN = 10, XLSX_ZOOM_MAX = 400;  // ECMA-376 sheetView zoomScale: restricted to 10..400 percent
const MS_PER_DAY = 86400000;
const UNIX_EPOCH_SERIAL = 25569;  // Excel 1900-system serial number of 1970-01-01
const DEFAULT_FONT = "Carlito", DEFAULT_SIZE = 11;  // the doc.js Style defaults
const DEFAULT_ROW_PX = 20;  // the doc.js row height default
const TEXT_THEME = 1;  // theme colour index of Text 1 (dk1): ExcelJS's "automatic" font colour
const SYSTEM_FOREGROUND = 64;  // indexed colour that means "automatic" (window text)
export const ERROR_CODES = ["#NULL!", "#DIV/0!", "#VALUE!", "#REF!", "#NAME?", "#NUM!", "#N/A", "#SPILL!", "#CALC!", "#GETTING_DATA"];

// Excel font -> the metric-compatible open font the app ships, and back.
const FONTS_IN = {Calibri: "Carlito", Cambria: "Caladea", Arial: "Arimo", Helvetica: "Arimo", "Times New Roman": "Tinos",
  "Courier New": "Cousine", Aptos: "Inter", "Aptos Narrow": "Inter"};
const FONTS_OUT = {Carlito: "Calibri", Caladea: "Cambria", Arimo: "Arial", Tinos: "Times New Roman", Cousine: "Courier New", Inter: "Aptos"};

// Theme colour slots in Excel's theme index order (the first two pairs are swapped against the XML order).
const THEME_SLOTS = ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];
// The Office 2007-2010 theme, by theme index: used when a file has no theme part.
const OFFICE_THEME = ["#ffffff", "#000000", "#eeece1", "#1f497d", "#4f81bd", "#c0504d", "#9bbb59", "#8064a2", "#4bacc6",
  "#f79646", "#0000ff", "#800080"];
// The legacy 64-colour indexed palette, plus 64 = system foreground and 65 = system background.
const INDEXED = ("000000 ffffff ff0000 00ff00 0000ff ffff00 ff00ff 00ffff 000000 ffffff ff0000 00ff00 0000ff ffff00 ff00ff 00ffff " +
  "800000 008000 000080 808000 800080 008080 c0c0c0 808080 9999ff 993366 ffffcc ccffff 660066 ff8080 0066cc ccccff " +
  "000080 ff00ff ffff00 00ffff 800080 800000 008080 0000ff 00ccff ccffff ccffcc ffff99 99ccff ff99cc cc99ff ffcc99 " +
  "3366ff 33cccc 99cc00 ffcc00 ff9900 ff6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333 " +
  "000000 ffffff").split(" ").map(h => "#" + h);

const H_ALIGN_IN = {left: "left", center: "center", right: "right", fill: "fill", justify: "justify", distributed: "justify",
  centerContinuous: "centerAcross"};
const V_ALIGN_IN = {top: "top", middle: "middle", justify: "middle", distributed: "middle"};  // bottom is the default
const H_ALIGN_OUT = {left: "left", center: "center", right: "right", fill: "fill", justify: "justify", centerAcross: "centerContinuous"};
// Excel border styles -> the doc's (nearest look for the dash-dot family).
const BORDER_IN = {thin: "thin", medium: "medium", thick: "thick", dashed: "dashed", dotted: "dotted", double: "double", hair: "hair",
  mediumDashed: "dashed", dashDot: "dashed", mediumDashDot: "dashed", slantDashDot: "dashed", dashDotDot: "dotted", mediumDashDotDot: "dotted"};
const SIDES = [["top", "borderTop"], ["right", "borderRight"], ["bottom", "borderBottom"], ["left", "borderLeft"]];

const OPS_IN = {greaterThan: "gt", lessThan: "lt", greaterThanOrEqual: "gte", lessThanOrEqual: "lte", equal: "eq", notEqual: "neq",
  between: "between", notBetween: "notBetween"};
const OPS_OUT = Object.fromEntries(Object.entries(OPS_IN).map(([k, v]) => [v, k]));
const ICONS_OUT = {arrows3: "3Arrows", arrows5: "5Arrows", traffic3: "3TrafficLights1", symbols3: "3Symbols", stars3: "3Stars",
  flags3: "3Flags", rating5: "5Rating", quarters5: "5Quarters"};
// Excel icon sets -> the doc's; sets the doc lacks take the nearest look. ExcelJS reads a missing iconSet attribute
// (the XML default, 3TrafficLights1) as "3TrafficLights".
const ICONS_IN = {...Object.fromEntries(Object.entries(ICONS_OUT).map(([k, v]) => [v, k])), "3ArrowsGray": "arrows3",
  "3Triangles": "arrows3", "3TrafficLights": "traffic3", "3TrafficLights2": "traffic3", "3Signs": "traffic3", "4TrafficLights": "traffic3", "3Symbols2": "symbols3",
  "4Arrows": "arrows5", "4ArrowsGray": "arrows5", "5ArrowsGray": "arrows5", "4RedToBlack": "quarters5", "4Rating": "rating5",
  "5Boxes": "quarters5"};
const VALIDATION_TYPES = {list: "list", whole: "whole", decimal: "decimal", date: "date", textLength: "textLength", custom: "custom",
  time: "decimal"};  // a time is a day fraction, so a decimal rule is the same test
const SEARCH_RE = /^NOT\(ISERROR\(SEARCH\("((?:[^"]|"")*)",\$?[A-Z]+\$?\d+\)\)\)$/;  // Excel's "cell contains text" formula
const COUNTIF_RE = /^(?:COUNTIF\(\$[A-Z]+\$\d+(?::\$[A-Z]+\$\d+)?,[A-Z]+\d+\)\+?)+(>1|=1)$/;  // how writeXlsx writes duplicate rules

// ---------------------------------------------------------------------------------------------------------------- units

/**
 * Pure function. Excel column width (characters, as stored in the file) to pixels, the way Excel rounds it.
 *
 * @param {number} width
 * @returns {number}
 *
 * @example colWidthToPx(9.140625) // 64 (Excel's default column)
 * @example colWidthToPx(13) // 91
 */
export const colWidthToPx = width => Math.trunc(((256 * width + Math.trunc(128 / MAX_DIGIT_WIDTH)) / 256) * MAX_DIGIT_WIDTH);

/**
 * Pure function. Pixels to the Excel column width that maps back to the same pixels (inverse of colWidthToPx).
 *
 * @param {number} px
 * @returns {number}
 *
 * @example pxToColWidth(64) // 9.140625
 * @example colWidthToPx(pxToColWidth(100)) // 100
 */
export const pxToColWidth = px => Math.trunc((px / MAX_DIGIT_WIDTH) * 256) / 256;

/**
 * Pure function. A JS Date (as ExcelJS reads date cells, in UTC) to a 1900-system Excel serial number.
 *
 * @param {Date} date
 * @returns {number}
 *
 * @example dateToSerial(new Date(Date.UTC(2024, 0, 31))) // 45322
 * @example dateToSerial(new Date(Date.UTC(2024, 0, 31, 18))) // 45322.75
 */
export const dateToSerial = date => date.getTime() / MS_PER_DAY + UNIX_EPOCH_SERIAL;

// ---------------------------------------------------------------------------------------------------------------- colours

/**
 * Pure function. "#rrggbb" to [hue, saturation, lightness], each 0..1.
 *
 * @param {string} hex
 * @returns {number[]}
 *
 * @example hexToHsl("#ff0000") // [0, 1, 0.5]
 */
export function hexToHsl(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (l > 0.5 ? 2 - max - min : max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

/**
 * Pure function. [hue, saturation, lightness] (each 0..1) to "#rrggbb".
 *
 * @param {number} h
 * @param {number} s
 * @param {number} l
 * @returns {string}
 *
 * @example hslToHex(0, 1, 0.5) // "#ff0000"
 * @example hslToHex(0, 0, 0.75) // "#bfbfbf"
 */
export function hslToHex(h, s, l) {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const channel = t => {
    t = (t + 1) % 1;
    const v = t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
    return Math.round(v * 255).toString(16).padStart(2, "0");
  };
  return "#" + channel(h + 1 / 3) + channel(h) + channel(h - 1 / 3);
}

/**
 * Pure function. Apply an Excel tint (-1 darker .. 1 lighter) to a colour, in HSL lightness as Excel does.
 *
 * @param {string} hex - "#rrggbb"
 * @param {number} tint
 * @returns {string}
 *
 * @example tintColor("#000000", 0.5) // "#808080"
 * @example tintColor("#4f81bd", -0.5) // "#254061" (Accent 1, darker 50%; Excel shows #244062, its HLS uses whole numbers)
 * @example tintColor("#4f81bd", 0) // "#4f81bd"
 */
export function tintColor(hex, tint) {
  if (!tint) return hex;
  const [h, s, l] = hexToHsl(hex);
  return hslToHex(h, s, tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint);
}

/**
 * Pure function. Theme colours by theme index from a theme1.xml part (Office defaults for slots it lacks).
 *
 * @param {string} xml
 * @returns {string[]} 12 "#rrggbb" colours: lt1, dk1, lt2, dk2, accent1-6, hlink, folHlink
 *
 * @example parseThemeColors('<a:clrScheme><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>' +
 *   '<a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:accent1><a:srgbClr val="156082"/></a:accent1></a:clrScheme>')
 *   // ["#ffffff", "#000000", "#eeece1", "#1f497d", "#156082", "#c0504d", ...]
 */
export function parseThemeColors(xml) {
  const slots = {};
  for (const m of xml.matchAll(/<a:(dk[12]|lt[12]|accent[1-6]|hlink|folHlink)>([\s\S]*?)<\/a:\1>/g)) {
    const hex = /(?:lastClr|val)="([0-9A-Fa-f]{6})"/.exec(m[2]);
    if (hex && !slots[m[1]]) slots[m[1]] = "#" + hex[1].toLowerCase();
  }
  return THEME_SLOTS.map((slot, i) => slots[slot] ?? OFFICE_THEME[i]);
}

/**
 * Pure function. An ExcelJS colour ({argb} | {theme, tint} | {indexed}) to "#rrggbb", or undefined when it has none.
 * Theme or palette indexes past the table (not valid in a well-formed file) give undefined: automatic colour.
 *
 * @param {{argb?: string, theme?: number, tint?: number, indexed?: number} | undefined} color
 * @param {string[]} theme - from parseThemeColors
 * @returns {string | undefined}
 *
 * @example excelColor({argb: "FF1F4E79"}, OFFICE_THEME) // "#1f4e79"
 * @example excelColor({theme: 4, tint: 0.3999755851924192}, OFFICE_THEME) // "#95b3d7"
 * @example excelColor({indexed: 10}, OFFICE_THEME) // "#ff0000"
 */
export function excelColor(color, theme) {
  if (!color) return undefined;
  if (color.argb) return "#" + color.argb.slice(-6).toLowerCase();
  if (color.theme !== undefined) return theme[color.theme] && tintColor(theme[color.theme], color.tint ?? 0);
  return INDEXED[color.indexed];
}

/**
 * Pure function. Whether an ExcelJS font colour means "automatic".
 *
 * @example isAutoColor({theme: 1}) // true
 * @example isAutoColor({argb: "FF000000"}) // false
 */
const isAutoColor = c => (c.theme === TEXT_THEME && !c.tint) || c.indexed === SYSTEM_FOREGROUND || c.auto === true;

/**
 * Pure function. "#rrggbb" to an ExcelJS colour.
 *
 * @example argb("#1f4e79") // {argb: "FF1F4E79"}
 */
const argb = hex => ({argb: "FF" + hex.slice(1).toUpperCase()});

// ---------------------------------------------------------------------------------------------------------------- styles

/**
 * Pure function. An ExcelJS style (or a conditional-format dxf style) to a doc Style, leaving out default values.
 * A dxf's solid fill colour is its bgColor (fgColor in a cell format).
 *
 * @param {Object} xs - ExcelJS style: {font, fill, alignment, numFmt, border}
 * @param {string[]} theme
 * @param {boolean} [dxf] - xs is a conditional format's style
 * @returns {import("./doc.js").Style}
 *
 * @example styleFromExcel({font: {name: "Arial", size: 14, bold: true, color: {argb: "FFC00000"}},
 *   fill: {type: "pattern", pattern: "solid", fgColor: {argb: "FFFFFF00"}}, alignment: {horizontal: "center", wrapText: true},
 *   numFmt: "0.00%", border: {bottom: {style: "medium", color: {argb: "FF000000"}}}}, OFFICE_THEME)
 *   // {font: "Arimo", size: 14, bold: true, color: "#c00000", fill: "#ffff00", hAlign: "center", wrap: true,
 *   //  numFmt: "0.00%", borderBottom: {style: "medium", color: "#000000"}}
 * @example styleFromExcel({font: {name: "Calibri", size: 11, color: {theme: 1}}}, OFFICE_THEME) // {}
 */
export function styleFromExcel(xs, theme, dxf = false) {
  const st = {};
  const put = (key, value) => { if (value !== undefined && value !== false) st[key] = value; };
  const f = xs.font ?? {};
  const font = FONTS_IN[f.name] ?? f.name;
  put("font", font !== DEFAULT_FONT ? font : undefined);
  put("size", f.size !== DEFAULT_SIZE ? f.size : undefined);
  put("bold", !!f.bold);
  put("italic", !!f.italic);
  put("underline", !!f.underline && f.underline !== "none");
  put("strike", !!f.strike);
  put("color", f.color && !isAutoColor(f.color) ? excelColor(f.color, theme) : undefined);
  const fill = xs.fill;
  if (fill?.type === "pattern" && (fill.pattern === "solid" || (dxf && !fill.pattern)))
    put("fill", excelColor(dxf ? fill.bgColor ?? fill.fgColor : fill.fgColor, theme));
  const a = xs.alignment ?? {};
  put("hAlign", H_ALIGN_IN[a.horizontal]);
  put("vAlign", V_ALIGN_IN[a.vertical]);
  put("wrap", !!a.wrapText);
  put("indent", a.indent || undefined);
  put("numFmt", xs.numFmt && xs.numFmt !== "General" ? xs.numFmt : undefined);
  for (const [side, key] of SIDES) {
    const b = xs.border?.[side];
    if (!b?.style) continue;
    const color = b.color && !isAutoColor(b.color) ? excelColor(b.color, theme) : undefined;
    st[key] = color ? {style: BORDER_IN[b.style] ?? "thin", color} : {style: BORDER_IN[b.style] ?? "thin"};
  }
  return st;
}

/**
 * Pure function. A doc Style to an ExcelJS style (reverse of styleFromExcel). A dxf (conditional format) style carries
 * only the keys it sets, so it has no font name or size.
 *
 * @param {import("./doc.js").Style} st
 * @param {boolean} [dxf]
 * @returns {Object}
 *
 * @example styleToExcel({bold: true, fill: "#ffff00", hAlign: "centerAcross"})
 *   // {font: {name: "Calibri", size: 11, bold: true}, fill: {type: "pattern", pattern: "solid", fgColor: {argb: "FFFFFF00"},
 *   //  bgColor: {argb: "FFFFFF00"}}, alignment: {horizontal: "centerContinuous"}}
 * @example styleToExcel({color: "#9c0006"}, true) // {font: {color: {argb: "FF9C0006"}}}
 */
export function styleToExcel(st, dxf = false) {
  const xs = {};
  if (["font", "size", "bold", "italic", "underline", "strike", "color"].some(k => k in st)) {
    const font = dxf ? {} : {name: FONTS_OUT[st.font ?? DEFAULT_FONT] ?? st.font, size: st.size ?? DEFAULT_SIZE};
    for (const k of ["bold", "italic", "underline", "strike"]) if (st[k]) font[k] = true;
    if (st.color) font.color = argb(st.color);
    xs.font = font;
  }
  if (st.fill) xs.fill = {type: "pattern", pattern: "solid", fgColor: argb(st.fill), bgColor: argb(st.fill)};
  const alignment = {};
  if (H_ALIGN_OUT[st.hAlign]) alignment.horizontal = H_ALIGN_OUT[st.hAlign];
  if (st.vAlign && st.vAlign !== "bottom") alignment.vertical = st.vAlign;
  if (st.wrap) alignment.wrapText = true;
  if (st.indent) alignment.indent = st.indent;
  if (Object.keys(alignment).length) xs.alignment = alignment;
  if (st.numFmt) xs.numFmt = st.numFmt;
  const border = {};
  for (const [side, key] of SIDES) if (st[key]) border[side] = st[key].color ? {style: st[key].style, color: argb(st[key].color)} : {style: st[key].style};
  if (Object.keys(border).length) xs.border = border;
  return xs;
}

/**
 * Command (appends to its own table). A style table that hands out one index per distinct Style. The returned
 * `index(xs)` converts an ExcelJS style and returns its index, or undefined for a style with nothing set.
 * ExcelJS shares one style object between cells with the same format, so conversions are cached by identity.
 *
 * @param {string[]} theme
 * @returns {{styles: import("./doc.js").Style[], index: (xs: Object) => number | undefined}}
 *
 * @example const t = styleTable(OFFICE_THEME); [t.index({font: {bold: true}}), t.index({font: {bold: true}}), t.index({})]
 *   // [0, 0, undefined]; t.styles // [{bold: true}]
 */
function styleTable(theme) {
  const styles = [], byKey = new Map(), byObject = new Map();
  const index = xs => {
    if (!xs || byObject.has(xs)) return xs && byObject.get(xs);
    const st = styleFromExcel(xs, theme), key = JSON.stringify(st);
    let i;
    if (key !== "{}") {
      if (!byKey.has(key)) byKey.set(key, styles.push(st) - 1);
      i = byKey.get(key);
    }
    byObject.set(xs, i);
    return i;
  };
  return {styles, index};
}

// ---------------------------------------------------------------------------------------------------------------- values

/**
 * Pure function. A plain-text string from ExcelJS rich text runs.
 *
 * @example richTextString([{text: "Hello "}, {font: {bold: true}, text: "world"}]) // "Hello world"
 */
const richTextString = runs => runs.map(run => run.text).join("");

/**
 * Pure function. An ExcelJS cell value to a doc raw value: dates to serial numbers, formulas to "=...", rich text and
 * hyperlinks to their text, errors to their code. Throws on a value kind it does not know, so nothing is lost silently.
 *
 * @param {*} value - cell.value
 * @param {string} [formula] - cell.formula (ExcelJS expands shared formulas there)
 * @returns {number|string|boolean|null}
 *
 * @example rawFromExcel({formula: "SUM(A1:A3)", result: 6}, "SUM(A1:A3)") // "=SUM(A1:A3)"
 * @example rawFromExcel({richText: [{text: "a"}, {text: "b"}]}) // "ab"
 * @example rawFromExcel({error: "#N/A"}) // "#N/A"
 * @example rawFromExcel(new Date(Date.UTC(2024, 0, 31))) // 45322
 */
export function rawFromExcel(value, formula) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return dateToSerial(value);
  if (typeof value !== "object") return value;
  if (value.formula !== undefined || value.sharedFormula !== undefined) return "=" + formula;
  if (value.richText) return richTextString(value.richText);
  if (value.error) return value.error;
  if (value.text !== undefined) return rawFromExcel(value.text);  // hyperlink: keep its text
  throw new Error(`XLSX import: unknown cell value ${JSON.stringify(value)}`);
}

/**
 * Pure function. A formula result (from the app's engine) to ExcelJS's cached `result`: errors as {error}.
 * An error may be its code string or an object with the code in `.value` (HyperFormula's DetailedCellError).
 *
 * @example resultToExcel(6) // 6
 * @example resultToExcel("#DIV/0!") // {error: "#DIV/0!"}
 * @example resultToExcel({type: "DIV_BY_ZERO", value: "#DIV/0!"}) // {error: "#DIV/0!"}
 * @example resultToExcel(null) // undefined
 */
export function resultToExcel(v) {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "object") return {error: v.value};
  return ERROR_CODES.includes(v) ? {error: v} : v;
}

/**
 * Pure function. A doc raw value to an ExcelJS cell value; `result` gives a formula's cached value.
 *
 * @param {number|string|boolean} raw
 * @param {() => *} result
 * @returns {*}
 *
 * @example rawToExcel("=A1*2", () => 10) // {formula: "A1*2", result: 10}
 * @example rawToExcel("#N/A", () => null) // {error: "#N/A"}
 * @example rawToExcel(42, () => null) // 42
 */
export function rawToExcel(raw, result) {
  if (typeof raw === "string" && raw.length > 1 && raw.startsWith("=")) return {formula: raw.slice(1), result: resultToExcel(result())};
  if (typeof raw === "string" && ERROR_CODES.includes(raw)) return {error: raw};
  return raw;
}

/**
 * Pure function. A formula operand as Excel stores it in a rule ("5", "\"abc\"", "$A$1") to a doc value
 * (number, text, or "=formula").
 *
 * @example operandFromExcel("5") // 5
 * @example operandFromExcel('"Done"') // "Done"
 * @example operandFromExcel("$B$1*2") // "=$B$1*2"
 */
export function operandFromExcel(f) {
  if (/^-?(\d+\.?\d*|\.\d+)(E[+-]?\d+)?$/i.test(f)) return Number(f);
  const text = /^"((?:[^"]|"")*)"$/.exec(f);
  return text ? text[1].replace(/""/g, '"') : "=" + f;
}

/**
 * Pure function. A doc operand to Excel's rule formula text (reverse of operandFromExcel).
 *
 * @example operandToExcel(5) // "5"
 * @example operandToExcel('Say "hi"') // '"Say ""hi"""'
 * @example operandToExcel("=$B$1*2") // "$B$1*2"
 */
export function operandToExcel(v) {
  if (typeof v === "number") return String(v);
  return v.startsWith("=") ? v.slice(1) : `"${v.replace(/"/g, '""')}"`;
}

/**
 * Pure function. Cover a set of cells with few rectangles: vertical runs per column, then runs with the same rows
 * in adjacent columns joined.
 *
 * @param {Array<{r: number, c: number}>} cells
 * @returns {string[]} A1 ranges
 *
 * @example compressCells([{r: 0, c: 0}, {r: 1, c: 0}, {r: 0, c: 1}, {r: 1, c: 1}, {r: 5, c: 3}]) // ["A1:B2", "D6"]
 */
export function compressCells(cells) {
  const sorted = [...cells].sort((a, b) => a.c - b.c || a.r - b.r);
  const runs = [];
  for (const {r, c} of sorted) {
    const last = runs.at(-1);
    if (last && last.c1 === c && r <= last.r2 + 1) last.r2 = Math.max(last.r2, r);
    else runs.push({r1: r, c1: c, r2: r, c2: c});
  }
  const rects = [], open = new Map();  // "r1,r2" -> the rectangle that may grow right
  for (const run of runs) {
    const key = `${run.r1},${run.r2}`, rect = open.get(key);
    if (rect && rect.c2 === run.c1 - 1) rect.c2 = run.c1;
    else { rects.push(run); open.set(key, run); }
  }
  return rects.map(rangeName);
}

/**
 * Pure function. Drop undefined values, empty arrays and empty objects from an object's top level.
 *
 * @example compact({a: 1, b: [], c: {}, d: undefined, e: [2]}) // {a: 1, e: [2]}
 */
export const compact = obj => Object.fromEntries(Object.entries(obj).filter(([, v]) =>
  v !== undefined && !(Array.isArray(v) && !v.length) && !(v?.constructor === Object && !Object.keys(v).length)));

/**
 * Pure function. Decode the five XML entities and numeric character references.
 *
 * @example xmlText("Q1 &amp; Q2 &#8211; &quot;x&quot;") // 'Q1 & Q2 – "x"'
 */
const xmlText = s => s.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (_, e) =>
  ({amp: "&", lt: "<", gt: ">", quot: '"', apos: "'"})[e] ?? String.fromCodePoint(Number(e[1] === "x" ? "0" + e.slice(1) : e.slice(1))));

/**
 * Pure function. The workbook's user defined names from xl/workbook.xml (built-in "_xlnm." names and hidden names
 * left out; sheet-scoped names become workbook names).
 *
 * @param {string} xml
 * @returns {Array<{name: string, expression: string}>}
 *
 * @example parseDefinedNames('<definedNames><definedName name="Rate">Loan!$C$4</definedName>' +
 *   '<definedName name="_xlnm.Print_Area" localSheetId="0">Loan!$A$1:$D$9</definedName></definedNames>')
 *   // [{name: "Rate", expression: "=Loan!$C$4"}]
 */
export function parseDefinedNames(xml) {
  return [...xml.matchAll(/<definedName\b([^>]*)>([^<]*)<\/definedName>/g)]
    .map(([, attrs, text]) => ({name: xmlText(/\bname="([^"]*)"/.exec(attrs)[1]), hidden: /\bhidden="(1|true)"/.test(attrs), text}))
    .filter(n => !n.name.startsWith("_xlnm.") && !n.hidden)
    .map(n => ({name: n.name, expression: "=" + xmlText(n.text)}));
}

// ---------------------------------------------------------------------------------------------------------------- read

/**
 * Pure function. An ExcelJS conditional-format rule to a doc CfRule, or null (with a console warning) for a rule
 * the doc cannot hold. Rule kinds the doc lacks but that carry a formula (beginsWith, timePeriod, containsErrors...)
 * become formula rules.
 *
 * @param {Object} rule - ExcelJS rule
 * @param {string[]} ranges
 * @param {string} id
 * @param {string[]} theme
 * @returns {import("./doc.js").CfRule | null}
 *
 * @example cfFromExcel({type: "cellIs", operator: "greaterThan", formulae: ["100"], style: {font: {bold: true}}}, ["C2:C9"], "cf1", OFFICE_THEME)
 *   // {id: "cf1", ranges: ["C2:C9"], type: "cellIs", operator: "gt", values: [100], style: {bold: true}}
 */
export function cfFromExcel(rule, ranges, id, theme) {
  const base = {id, ranges};
  const style = rule.style ? styleFromExcel(rule.style, theme, true) : undefined;
  const f = rule.formulae ?? [];
  const icons = n => rule.iconSet ? ICONS_IN[rule.iconSet] ?? (n > 3 ? "arrows5" : "arrows3") : "traffic3";
  switch (rule.type) {
    case "cellIs": return compact({...base, type: "cellIs", operator: OPS_IN[rule.operator], values: f.map(operandFromExcel), style});
    case "containsText": {
      if (rule.operator === "containsBlanks" || rule.operator === "notContainsBlanks")
        return compact({...base, type: "blank", not: rule.operator === "notContainsBlanks" || undefined, style});
      const m = rule.operator === "containsText" && SEARCH_RE.exec(f[0] ?? "");
      if (m) return compact({...base, type: "textContains", text: m[1].replace(/""/g, '"'), style});
      break;
    }
    case "top10": return compact({...base, type: "top10", rank: rule.rank ?? 10, percent: rule.percent || undefined, bottom: rule.bottom || undefined, style});
    case "aboveAverage": return compact({...base, type: "aboveAverage", below: rule.aboveAverage === false || undefined, style});
    case "duplicateValues": return compact({...base, type: "duplicate", style});
    case "uniqueValues": return compact({...base, type: "duplicate", unique: true, style});
    case "expression": {
      const dup = COUNTIF_RE.exec(f[0] ?? "");
      if (dup) return compact({...base, type: "duplicate", unique: dup[1] === "=1" || undefined, style});
      break;
    }
    case "colorScale": return {...base, type: "colorScale", colors: rule.color.map(c => excelColor(c, theme) ?? "#000000")};
    case "dataBar": return compact({...base, type: "dataBar", colors: [excelColor(rule.color, theme) ?? "#638ec6"], showValue: rule.showValue === false ? false : undefined});
    case "iconSet": return compact({...base, type: "iconSet", icons: icons(rule.cfvo?.length ?? 3), reverse: rule.reverse || undefined,
      showValue: rule.showValue === false ? false : undefined});
  }
  if (f[0]) return compact({...base, type: "formula", formula: "=" + f[0], style});
  console.warn(`XLSX import: conditional format "${rule.type}" on ${ranges.join(" ")} is not supported and was left out`);
  return null;
}

/**
 * Pure function. ExcelJS's data validations (one entry per cell, cells of one rule sharing one object) to doc
 * Validations. Rules the doc cannot hold, or whose operands ExcelJS lost, are left out with a console warning.
 *
 * @param {Object<string, Object>} model - worksheet.dataValidations.model
 * @returns {import("./doc.js").Validation[]}
 *
 * @example const v = {type: "list", formulae: ['"Yes,No"'], allowBlank: true}; validationsFromExcel({B2: v, B3: v})
 *   // [{id: "dv1", ranges: ["B2:B3"], type: "list", source: "Yes,No"}]
 */
export function validationsFromExcel(model) {
  const groups = new Map();  // rule object -> its addresses
  for (const [address, v] of Object.entries(model)) if (v) groups.has(v) ? groups.get(v).push(address) : groups.set(v, [address]);
  const out = [];
  for (const [v, addresses] of groups) {
    const type = VALIDATION_TYPES[v.type];
    const where = addresses.length > 1 ? `${addresses[0]}...` : addresses[0];
    if (!type) {
      if (v.type !== "any") console.warn(`XLSX import: data validation "${v.type}" at ${where} is not supported and was left out`);
      continue;
    }
    const ranges = addresses.filter(a => a.includes(":"));
    const cells = addresses.filter(a => !a.includes(":")).map(a => parseRange(a)).map(g => ({r: g.r1, c: g.c1}));
    const dv = {id: `dv${out.length + 1}`, ranges: [...ranges, ...compressCells(cells)], type};
    const f = v.formulae ?? [];
    if (type === "list") dv.source = f[0] === undefined ? "" : /^"(.*)"$/s.exec(f[0])?.[1] ?? "=" + f[0];
    else if (type === "custom") dv.formula = "=" + f[0];
    else {
      const values = f.map(x => x instanceof Date ? (isNaN(x) ? NaN : x.toISOString().slice(0, 10)) : typeof x === "number" ? x : operandFromExcel(String(x)));
      if (values.some(x => Number.isNaN(x))) {
        console.warn(`XLSX import: data validation at ${where} compares with a formula, which ExcelJS cannot read; left out`);
        continue;
      }
      dv.operator = OPS_IN[v.operator] ?? v.operator ?? "between";
      dv.values = values;
    }
    if (!v.allowBlank) dv.allowBlank = false;
    if (v.errorStyle && v.errorStyle !== "stop") dv.errorStyle = v.errorStyle;
    if (v.error) dv.errorMessage = v.error;
    if (v.prompt) dv.prompt = v.prompt;
    out.push(dv);
  }
  return out;
}

/**
 * Pure function. The autofilter range from ExcelJS (a string, or {from, to} of address strings or {row, column}).
 *
 * @example filterRange("A1:D20") // "A1:D20"
 * @example filterRange({from: {row: 1, column: 1}, to: {row: 20, column: 4}}) // "A1:D20"
 */
function filterRange(af) {
  if (typeof af === "string") return af;
  const corner = p => typeof p === "string" ? p : cellName(p.row - 1, p.column - 1);
  return `${corner(af.from)}:${corner(af.to)}`;
}

/**
 * Pure function (reads only the given ExcelJS worksheet). One ExcelJS worksheet to a SheetDoc; styles go into `table`.
 * Uses ExcelJS 4.4.0 internals `_rows`, `_cells` and `_merges` (sparse arrays and a map): the public iterators either
 * skip style-only cells or create every missing row and cell.
 *
 * @param {Object} ws - ExcelJS Worksheet
 * @param {string[]} theme
 * @param {ReturnType<typeof styleTable>} table
 * @returns {import("./doc.js").SheetDoc}
 */
function readSheet(ws, theme, table) {
  const cells = [], rowHeights = {}, hiddenRows = [], rowStyles = {}, colWidths = {}, hiddenCols = [];
  let colStyles = {};
  const arrayAreas = [];  // cells of an array formula other than its anchor hold spilled results: leave them empty
  ws._rows.forEach(row => row._cells.forEach(cell => {
    if (cell.value?.shareType === "array" && cell.value.ref) arrayAreas.push({...parseRange(cell.value.ref), anchor: cell.address});
  }));
  const spilled = cell => arrayAreas.some(g => cell.address !== g.anchor && cell.row - 1 >= g.r1 && cell.row - 1 <= g.r2 && cell.col - 1 >= g.c1 && cell.col - 1 <= g.c2);
  ws._rows.forEach(row => {
    const r = row.number - 1;
    if (row.height !== undefined) rowHeights[r] = row.height * PX_PER_POINT;
    if (row.hidden) hiddenRows.push(r);
    const rs = table.index(row.style);
    if (rs !== undefined) rowStyles[r] = rs;
    row._cells.forEach(cell => {
      const covered = (cell.isMerged && cell.master !== cell) || spilled(cell);
      const raw = covered ? null : rawFromExcel(cell.value, cell.formula);
      const s = table.index(cell.style);
      if (raw !== null || s !== undefined) cells.push(s === undefined ? [r, cell.col - 1, raw] : [r, cell.col - 1, raw, s]);
    });
  });
  (ws.columns ?? []).forEach(col => {
    const c = col.number - 1;
    if (col.width !== undefined) colWidths[c] = colWidthToPx(col.width);
    if (col.hidden) hiddenCols.push(c);
    const s = table.index(col.style);
    if (s !== undefined) colStyles[c] = s;
  });
  let sheetStyle;
  const colStyleSet = new Set(Object.values(colStyles));
  if (Object.keys(colStyles).length === MAX_COLS && colStyleSet.size === 1) [sheetStyle, colStyles] = [[...colStyleSet][0], {}];
  const view = ws.views?.[0] ?? {};
  const freeze = view.state === "frozen" && (view.xSplit || view.ySplit) ? {rows: view.ySplit ?? 0, cols: view.xSplit ?? 0} : undefined;
  const rules = ws.conditionalFormattings.flatMap(cf => cf.rules.map(rule => ({rule, ranges: cf.ref.split(/\s+/)})))
    .sort((a, b) => (b.rule.priority ?? 0) - (a.rule.priority ?? 0));  // Excel priority 1 wins; in the doc the last rule wins
  return compact({
    name: ws.name, cells, colStyles, rowStyles, sheetStyle, colWidths, rowHeights, hiddenRows, hiddenCols,
    merges: Object.values(ws._merges).map(m => m.range), freeze,
    gridlines: view.showGridLines === false ? false : undefined,
    zoom: view.zoomScale && view.zoomScale !== PERCENT ? view.zoomScale / PERCENT : undefined,
    tabColor: excelColor(ws.properties.tabColor, theme),
    cf: rules.map(({rule, ranges}, i) => cfFromExcel(rule, ranges, `cf${i + 1}`, theme)).filter(Boolean),
    validations: validationsFromExcel(ws.dataValidations.model),
    filter: ws.autoFilter ? {range: filterRange(ws.autoFilter)} : undefined,
    selection: view.activeCell ? {active: view.activeCell, ranges: [view.activeCell]} : undefined,
  });
}

/**
 * Near-pure function (async: returns a Promise). Read an .xlsx file into a WorkbookDoc: every sheet's values, formulas,
 * styles, sizes, merges, view settings, conditional formats, validations, autofilter range, and the defined names.
 * Features the doc cannot hold are left out with a console warning. Charts, images, comments, hyperlink targets and
 * filter criteria are not read.
 *
 * @param {ArrayBuffer | Uint8Array} arrayBuffer - the file's bytes
 * @returns {Promise<import("./doc.js").WorkbookDoc>}
 *
 * @example (await readXlsx(bytes)).sheets[0] // {name: "Sales", cells: [[0, 0, "Region", 0], [1, 1, 1200], [5, 1, "=SUM(B2:B5)"]], ...}
 */
export async function readXlsx(arrayBuffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(arrayBuffer);
  const zip = await JSZip.loadAsync(arrayBuffer);
  const themeXml = await zip.file("xl/theme/theme1.xml")?.async("string");
  const theme = themeXml ? parseThemeColors(themeXml) : OFFICE_THEME;
  const workbookXml = await zip.file("xl/workbook.xml")?.async("string");
  if (workbookXml === undefined) throw new Error("XLSX import: the file has no xl/workbook.xml part");
  const table = styleTable(theme);
  const sheets = wb.worksheets.map(ws => readSheet(ws, theme, table));
  return compact({
    format: DOC_FORMAT, version: DOC_VERSION, title: wb.title || undefined, styles: table.styles, sheets,
    activeSheet: wb.views?.[0]?.activeTab || undefined, names: parseDefinedNames(workbookXml),
  });
}

// ---------------------------------------------------------------------------------------------------------------- write

/**
 * Pure function. A doc CfRule to an ExcelJS rule (without priority), or null when ExcelJS cannot write it.
 * Duplicate/unique rules become COUNTIF expressions (ExcelJS cannot write duplicateValues); readXlsx turns them back.
 *
 * @param {import("./doc.js").CfRule} rule
 * @returns {Object | null}
 *
 * @example cfToExcel({id: "a", ranges: ["B2:B9"], type: "textContains", text: "late", style: {color: "#9c0006"}})
 *   // {type: "containsText", operator: "containsText", text: "late", formulae: ['NOT(ISERROR(SEARCH("late",B2)))'],
 *   //  style: {font: {color: {argb: "FF9C0006"}}}}
 * @example cfToExcel({id: "b", ranges: ["A1:A5", "C1:C5"], type: "duplicate"}).formulae
 *   // ["COUNTIF($A$1:$A$5,A1)+COUNTIF($C$1:$C$5,A1)>1"]
 */
export function cfToExcel(rule) {
  const g = parseRange(rule.ranges[0]), tl = cellName(g.r1, g.c1);
  const style = rule.style ? styleToExcel(rule.style, true) : undefined;
  const withStyle = x => style ? {...x, style} : x;
  const absolute = range => range.split(":").map(a => a.replace(/^([A-Z]+)(\d+)$/, "$$$1$$$2")).join(":");
  const thresholds = n => Array.from({length: n}, (_, k) => ({type: "percent", value: Math.round((PERCENT * k) / n)}));
  switch (rule.type) {
    case "cellIs": return withStyle({type: "cellIs", operator: OPS_OUT[rule.operator], formulae: rule.values.map(operandToExcel)});
    case "textContains": return withStyle({type: "containsText", operator: "containsText", text: rule.text,
      formulae: [`NOT(ISERROR(SEARCH("${rule.text.replace(/"/g, '""')}",${tl})))`]});
    case "blank": return withStyle({type: "containsText", operator: rule.not ? "notContainsBlanks" : "containsBlanks",
      formulae: [`LEN(TRIM(${tl}))${rule.not ? ">" : "="}0`]});
    case "top10": return withStyle({type: "top10", rank: rule.rank ?? 10, percent: !!rule.percent, bottom: !!rule.bottom});
    case "aboveAverage": return withStyle({type: "aboveAverage", aboveAverage: !rule.below});
    case "duplicate": return withStyle({type: "expression",
      formulae: [rule.ranges.map(r => `COUNTIF(${absolute(r)},${tl})`).join("+") + (rule.unique ? "=1" : ">1")]});
    case "formula": return withStyle({type: "expression", formulae: [rule.formula.replace(/^=/, "")]});
    case "colorScale": return {type: "colorScale", color: rule.colors.map(argb),
      cfvo: rule.colors.length > 2 ? [{type: "min"}, {type: "percentile", value: 50}, {type: "max"}] : [{type: "min"}, {type: "max"}]};
    case "dataBar": return {type: "dataBar", cfvo: [{type: "min"}, {type: "max"}], color: argb(rule.colors?.[0] ?? "#638ec6"), gradient: true};
    case "iconSet": {
      const iconSet = ICONS_OUT[rule.icons ?? "traffic3"];
      return {type: "iconSet", iconSet, reverse: !!rule.reverse, showValue: rule.showValue !== false, cfvo: thresholds(Number(iconSet[0]))};
    }
  }
  return null;
}

/**
 * Pure function. A doc Validation to [ranges, ExcelJS validation], or a string saying why ExcelJS cannot write it.
 *
 * @param {import("./doc.js").Validation} dv
 * @returns {[string[], Object] | string}
 *
 * @example validationToExcel({id: "v", ranges: ["B2:B9"], type: "list", source: "Yes,No", prompt: "Pick one"})
 *   // [["B2:B9"], {type: "list", allowBlank: true, formulae: ['"Yes,No"'], showErrorMessage: true, errorStyle: "stop",
 *   //  showInputMessage: true, prompt: "Pick one"}]
 * @example validationToExcel({id: "w", ranges: ["C2"], type: "date", operator: "gt", values: ["=TODAY()"]})
 *   // "a date validation that compares with a formula"
 */
export function validationToExcel(dv) {
  const x = {type: dv.type, allowBlank: dv.allowBlank !== false};
  if (dv.type === "list") x.formulae = [dv.source.startsWith("=") ? dv.source.slice(1) : `"${dv.source}"`];
  else if (dv.type === "custom") x.formulae = [dv.formula.replace(/^=/, "")];
  else {
    // ExcelJS writes date operands as new Date(operand), so a formula there would become NaN
    if (dv.type === "date" && dv.values.some(v => typeof v === "string" && v.startsWith("="))) return "a date validation that compares with a formula";
    x.operator = OPS_OUT[dv.operator ?? "between"];
    x.formulae = dv.values.map(v => typeof v === "string" && v.startsWith("=") ? v.slice(1) : v);
  }
  Object.assign(x, {showErrorMessage: true, errorStyle: dv.errorStyle ?? "stop"});
  if (dv.errorMessage) x.error = dv.errorMessage;
  if (dv.prompt) Object.assign(x, {showInputMessage: true, prompt: dv.prompt});
  return [dv.ranges, x];
}

/**
 * Command (fills the ExcelJS worksheet; appends to `dropped`). Write one SheetDoc into an ExcelJS worksheet.
 *
 * @param {Object} ws - empty ExcelJS Worksheet
 * @param {import("./doc.js").SheetDoc} sheet
 * @param {(r: number, c: number) => *} cachedValue - this sheet's formula results
 * @param {Object[]} xStyles - doc.styles converted by styleToExcel
 * @param {string[]} dropped - what could not be written, e.g. "2 charts"
 */
function writeSheet(ws, sheet, cachedValue, xStyles, dropped) {
  const {freeze, selection} = sheet;
  ws.views = [{state: freeze ? "frozen" : "normal", xSplit: freeze?.cols || undefined, ySplit: freeze?.rows || undefined,
    topLeftCell: freeze ? cellName(freeze.rows, freeze.cols) : undefined, showGridLines: sheet.gridlines !== false,
    zoomScale: Math.min(XLSX_ZOOM_MAX, Math.max(XLSX_ZOOM_MIN, Math.round((sheet.zoom ?? 1) * PERCENT))), activeCell: selection?.active}];
  if (sheet.tabColor) ws.properties.tabColor = argb(sheet.tabColor);
  if (sheet.sheetStyle !== undefined)  // XLSX has no sheet format: give every column the style (ExcelJS writes one <col> run)
    for (let c = 1; c <= MAX_COLS; c++) ws.getColumn(c).style = xStyles[sheet.sheetStyle];
  for (const [c, s] of Object.entries(sheet.colStyles ?? {})) ws.getColumn(Number(c) + 1).style = xStyles[s];
  for (const [c, px] of Object.entries(sheet.colWidths ?? {})) ws.getColumn(Number(c) + 1).width = pxToColWidth(px);
  for (const c of sheet.hiddenCols ?? []) ws.getColumn(c + 1).hidden = true;
  for (const [r, s] of Object.entries(sheet.rowStyles ?? {})) ws.getRow(Number(r) + 1).style = xStyles[s];
  for (const [r, px] of Object.entries(sheet.rowHeights ?? {})) ws.getRow(Number(r) + 1).height = px / PX_PER_POINT;
  for (const r of sheet.hiddenRows ?? []) ws.getRow(r + 1).hidden = true;
  // ExcelJS drops a row that has neither cells nor a height, losing its hidden flag or style: give it the default height
  for (const r of [...(sheet.hiddenRows ?? []), ...Object.keys(sheet.rowStyles ?? {}).map(Number)]) {
    const row = ws.getRow(r + 1);
    row.height ??= DEFAULT_ROW_PX / PX_PER_POINT;
  }
  for (const m of sheet.merges ?? []) ws.mergeCells(m);
  let underMerges = 0;
  for (const [r, c, raw, s] of sheet.cells ?? []) {
    const cell = ws.getCell(r + 1, c + 1);
    if (s !== undefined) cell.style = xStyles[s];
    if (raw === null || raw === undefined) continue;
    if (cell.isMerged && cell.master !== cell) { underMerges++; continue; }  // ExcelJS would write it into the anchor
    cell.value = rawToExcel(raw, () => cachedValue(r, c));
  }
  if (underMerges) dropped.push(`${underMerges} values hidden under merged cells on ${sheet.name}`);
  const cfs = sheet.cf ?? [];
  cfs.forEach((rule, i) => {
    const x = cfToExcel(rule);
    if (!x) return dropped.push(`a "${rule.type}" conditional format on ${sheet.name}`);
    ws.addConditionalFormatting({ref: rule.ranges.join(" "), rules: [{...x, priority: cfs.length - i}]});  // last doc rule wins
    if (rule.type === "dataBar" && rule.showValue === false) dropped.push(`"bar only" on a data bar on ${sheet.name}`);
  });
  for (const dv of sheet.validations ?? []) {
    const x = validationToExcel(dv);
    if (typeof x === "string") { dropped.push(`${x} on ${sheet.name}`); continue; }
    for (const range of x[0]) ws.dataValidations.add(range, x[1]);
    if (dv.dropdown === false) dropped.push(`a hidden list arrow on ${sheet.name}`);
  }
  if (sheet.filter) {
    ws.autoFilter = sheet.filter.range;
    if (Object.keys(sheet.filter.criteria ?? {}).length || sheet.filter.sort) dropped.push(`filter criteria and sort on ${sheet.name}`);
  }
}

/**
 * Pure function. "3 charts" style count, or null for zero.
 *
 * @example countPhrase(3, "chart") // "3 charts"
 * @example countPhrase(1, "chart") // "1 chart"
 */
const countPhrase = (n, noun) => n ? `${n} ${noun}${n === 1 ? "" : "s"}` : null;

/**
 * Near-pure function (async: returns a Promise). Write a WorkbookDoc as .xlsx bytes. Formulas carry their cached
 * results so other apps show values before recalculating. ExcelJS cannot write charts or filter criteria; what
 * was left out is listed in `dropped` for the app to tell the user.
 *
 * @param {import("./doc.js").WorkbookDoc} doc
 * @param {(sheetIndex: number, r: number, c: number) => *} [cachedValue] - a formula cell's current value
 * @returns {Promise<{data: Uint8Array, dropped: string[]}>}
 *
 * @example await writeXlsx(doc, (s, r, c) => wb.value(s, r, c)) // {data: Uint8Array(8123), dropped: ["3 charts"]}
 */
export async function writeXlsx(doc, cachedValue = () => undefined) {
  const wb = new ExcelJS.Workbook();
  if (doc.title) wb.title = doc.title;
  const xStyles = (doc.styles ?? []).map(s => styleToExcel(s));
  const dropped = [countPhrase(doc.sheets.reduce((n, s) => n + (s.charts?.length ?? 0), 0), "chart")].filter(Boolean);
  doc.sheets.forEach((sheet, i) => writeSheet(wb.addWorksheet(sheet.name), sheet, (r, c) => cachedValue(i, r, c), xStyles, dropped));
  wb.views = [{activeTab: doc.activeSheet ?? 0}];
  // ExcelJS 4.4.0 keeps only absolute cell ranges as names, but its writer prints model[].ranges as given:
  // hand it the expressions so constants, formulas and whole-column names survive.
  if (doc.names?.length) wb._definedNames = {model: doc.names.map(n => ({name: n.name, ranges: [n.expression.replace(/^=/, "")]}))};
  return {data: new Uint8Array(await wb.xlsx.writeBuffer()), dropped};
}
