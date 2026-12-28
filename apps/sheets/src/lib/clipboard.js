/**
 * Copy and paste between Penguin Sheets and other spreadsheets: tab-separated text (TSV) and HTML tables.
 *
 * Copy: copyPayload() gives the three things to put on the clipboard (text, html, and the app's own rich payload).
 * Paste: parseClipboard() reads what other apps put there (an HTML table with formats, else TSV text); when the pasted
 * text is our own (isOwnClipboard), pasteCells() turns the rich payload into cells for the chosen Paste Special mode.
 *
 * Delimited text (parseDelimited / toDelimited) lives here too, because TSV paste and CSV import share one parser.
 */
import colorNames from "color-name";
import {MAX_ROWS, MAX_COLS} from "./addr.js";
import {intern, FONTS} from "./styles.js";
import {parseInput} from "./input.js";
import {shiftFormula} from "./formula-ref.js";

const TAB = "\t";
const PT_PER_PX = 0.75;  // CSS: 96 px per inch, 72 pt per inch
const FONT_SIZE_DECIMALS = 100;  // font sizes read from CSS px are rounded to 1/100 pt (14px = 10.5pt)
const HEX_DIGITS_PER_CHANNEL = 2;
const MAX_CHANNEL = 255;

/** Excel's own face names for the metric-compatible fonts bundled with the app (see FONTS in styles.js), both directions. */
const OFFICE_FONT = {Carlito: "Calibri", Arimo: "Arial", Tinos: "Times New Roman", Caladea: "Cambria", Cousine: "Courier New"};
const BUNDLED_FONT = Object.fromEntries(Object.entries(OFFICE_FONT).map(([bundled, office]) => [office.toLowerCase(), bundled]));
const BUNDLED_FAMILIES = new Map(FONTS.map(f => [f.family.toLowerCase(), f.family]));

/** CSS for each border style of doc.js (hair has no CSS equivalent; the thinnest dotted line is the closest). */
const BORDER_CSS = {thin: "1px solid", medium: "2px solid", thick: "3px solid", dashed: "1px dashed", dotted: "1px dotted", double: "3px double", hair: "1px dotted"};
const DEFAULT_BORDER_COLOR = "#000000";
const BORDER_SIDES = [["Top", "top"], ["Right", "right"], ["Bottom", "bottom"], ["Left", "left"]];

const CSS_H_ALIGN = {left: "left", center: "center", right: "right", justify: "justify", fill: "left", centerAcross: "center"};
const STYLE_H_ALIGN = {left: "left", center: "center", right: "right", justify: "justify", start: "left", end: "right"};
const STYLE_V_ALIGN = {top: "top", middle: "middle", bottom: "bottom"};
const WRAPPING_WHITE_SPACE = new Set(["normal", "pre-wrap", "pre-line", "break-spaces"]);
const NO_COLOR = new Set(["transparent", "none", "auto", "inherit", "initial", "unset", "currentcolor", "windowtext", "window"]);  // "windowtext" is Excel's automatic text colour
/**
 * Pure function. A property of a plain lookup table, undefined when the key is not one of the table's own (so "constructor" is not found).
 *
 * @example own({left: "L"}, "left") // "L"
 * @example own({left: "L"}, "constructor") // undefined
 */
const own = (table, key) => Object.hasOwn(table, key) ? table[key] : undefined;

const BLOCK_TAGS = new Set(["p", "div", "li", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "pre", "blockquote"]);
const BOLD_TAGS = ["b", "strong"], ITALIC_TAGS = ["i", "em"], UNDERLINE_TAGS = ["u", "ins"], STRIKE_TAGS = ["s", "strike", "del"];
const BOLD_WEIGHT = 600;  // CSS font-weight numbers from 600 up read as bold (700 is "bold")

// ---------------------------------------------------------------------------------------------------- delimited text

const escapeForClass = delimiter => delimiter.replace(/[\\\]^-]/g, "\\$&");

/**
 * Pure function. Split delimited text (TSV, CSV) into rows of fields. RFC 4180 quoting: a field starting with `"` runs to
 * the closing quote, may hold delimiters and newlines, and writes a quote as `""`. Rows end at CRLF, LF or CR; one
 * trailing newline makes no extra row. A quote that does not open a properly closed field (`5" pipe`, a lone `"abc`)
 * is plain text, as Excel reads it. The result is ragged (rows keep the number of fields they have).
 *
 * @param {string} text
 * @param {string} [delimiter] - one character ("\t" for TSV, "," for CSV)
 * @returns {string[][]}
 *
 * @example parseDelimited("a\tb\r\n1\t2\r\n") // [["a", "b"], ["1", "2"]]
 * @example parseDelimited('"x,y",z\n"line1\nline2","say ""hi"""', ",") // [["x,y", "z"], ["line1\nline2", 'say "hi"']]
 * @example parseDelimited('5" pipe,ok', ",") // [['5" pipe', "ok"]]
 * @example parseDelimited("a,,\n,b", ",") // [["a", "", ""], ["", "b"]]
 */
export function parseDelimited(text, delimiter = TAB) {
  if (!text.includes('"')) {  // no quoting anywhere: plain splitting is much faster
    const lines = text.split(/\r\n|\r|\n/);
    if (lines.at(-1) === "") lines.pop();
    return lines.map(line => line.split(delimiter));
  }
  const plainField = new RegExp(`[^${escapeForClass(delimiter)}\\r\\n]*`, "y");
  const rows = [], n = text.length;
  let pos = 0;
  while (pos < n) {
    const row = [];
    for (;;) {
      const quoted = text[pos] === '"' ? readQuoted(text, pos, delimiter) : null;
      if (quoted) { row.push(quoted.value); pos = quoted.next; }
      else { plainField.lastIndex = pos; const [field] = plainField.exec(text); row.push(field); pos += field.length; }
      if (text[pos] !== delimiter) break;
      pos++;
    }
    rows.push(row);
    if (text[pos] === "\r") pos++;
    if (text[pos] === "\n") pos++;
  }
  return rows;
}

/**
 * Pure function. Read a quoted field that opens at `start`; null when it never closes or is followed by something other
 * than a delimiter, a newline or the end (then the caller reads it as plain text).
 *
 * @example readQuoted('"a""b",c', 0, ",") // {value: 'a"b', next: 6}
 * @example readQuoted('"abc', 0, ",") // null
 * @example readQuoted('"a"b', 0, ",") // null
 */
function readQuoted(text, start, delimiter) {
  let from = start + 1;
  for (;;) {
    const close = text.indexOf('"', from);
    if (close < 0) return null;
    if (text[close + 1] === '"') { from = close + 2; continue; }
    const next = close + 1, after = text[next];
    if (next < text.length && after !== delimiter && after !== "\r" && after !== "\n") return null;
    return {value: text.slice(start + 1, close).replaceAll('""', '"'), next};
  }
}

/**
 * Pure function. Join rows of text into delimited text, quoting fields that hold the delimiter, a quote or a newline
 * (the way Excel does).
 *
 * @param {string[][]} rows
 * @param {string} [delimiter]
 * @param {string} [eol] - row separator
 * @returns {string}
 *
 * @example toDelimited([["a", "b c"], ["1\t2", 'say "hi"']]) // 'a\tb c\n"1\t2"\t"say ""hi"""'
 * @example toDelimited([["x,y", "z"]], ",") // '"x,y",z'
 */
export function toDelimited(rows, delimiter = TAB, eol = "\n") {
  const needsQuotes = new RegExp(`[${escapeForClass(delimiter)}"\\r\\n]`);
  const field = text => needsQuotes.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  return rows.map(row => row.map(field).join(delimiter)).join(eol);
}

// ---------------------------------------------------------------------------------------------------- copy

/**
 * Pure function. Clip a range to the content extent where it is sheet-wide: whole columns (every row) end at the last
 * row with content, whole rows end at the last column with content. Ranges of a normal size are kept as they are.
 *
 * @param {{r1: number, c1: number, r2: number, c2: number}} range
 * @param {{rows: number, cols: number}} extent
 * @returns {{r1: number, c1: number, r2: number, c2: number}}
 *
 * @example clipToContent({r1: 0, c1: 2, r2: 1048575, c2: 2}, {rows: 40, cols: 5}) // {r1: 0, c1: 2, r2: 39, c2: 2}
 * @example clipToContent({r1: 0, c1: 0, r2: 9, c2: 3}, {rows: 2, cols: 2}) // {r1: 0, c1: 0, r2: 9, c2: 3}
 */
export function clipToContent({r1, c1, r2, c2}, {rows, cols}) {
  if (r1 === 0 && r2 === MAX_ROWS - 1) r2 = Math.max(0, rows - 1);
  if (c1 === 0 && c2 === MAX_COLS - 1) c2 = Math.max(0, cols - 1);
  return {r1, c1, r2, c2};
}

/**
 * Pure function. Escape text for HTML (element content or a double-quoted attribute).
 *
 * @example escapeHtml('a<b & "c"') // "a&lt;b &amp; &quot;c&quot;"
 */
export const escapeHtml = text => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Pure function. Excel's `mso-number-format` value for a number format code: in double quotes, punctuation
 * backslash-escaped, quotes as \0022 (the way Excel writes them in its HTML).
 *
 * @example msoNumberFormat("0.00") // '"0\\.00"'
 * @example msoNumberFormat("yyyy-mm-dd") // '"yyyy\\-mm\\-dd"'
 * @example msoNumberFormat('"$"#,##0') // '"\\0022\\$\\0022\\#\\,\\#\\#0"'
 */
export const msoNumberFormat = code => `"${code.replace(/[^A-Za-z0-9% ]/g, ch => ch === '"' ? "\\0022" : "\\" + ch)}"`;

/**
 * Pure function. The CSS declarations of a cell style: font, colours, alignment, wrapping and borders. Always states
 * font family and size (receiving apps have other defaults) and the vertical alignment and wrapping; bold, italic and
 * decoration only when set.
 *
 * @param {import('./doc.js').Style} style - effective cell style
 * @returns {string}
 *
 * @example cellCss({bold: true, fill: "#fff2cc", hAlign: "center"})
 *   // "font-family:Calibri;font-size:11pt;font-weight:700;background:#fff2cc;background-color:#fff2cc;text-align:center;vertical-align:bottom;white-space:nowrap"
 * @example cellCss({borderTop: {style: "thin", color: "#ff0000"}}).includes("border-top:1px solid #ff0000") // true
 */
export function cellCss(style) {
  const font = style.font ?? "Carlito", decoration = [style.underline && "underline", style.strike && "line-through"].filter(Boolean);
  const css = [`font-family:${own(OFFICE_FONT, font) ?? (font.includes(" ") ? `'${font}'` : font)}`, `font-size:${style.size ?? 11}pt`];
  if (style.bold) css.push("font-weight:700");
  if (style.italic) css.push("font-style:italic");
  if (decoration.length) css.push(`text-decoration:${decoration.join(" ")}`);
  if (style.color) css.push(`color:${style.color}`);
  if (style.fill) css.push(`background:${style.fill}`, `background-color:${style.fill}`);
  if (style.hAlign && style.hAlign !== "general") css.push(`text-align:${CSS_H_ALIGN[style.hAlign]}`);
  css.push(`vertical-align:${style.vAlign ?? "bottom"}`, `white-space:${style.wrap ? "normal" : "nowrap"}`);
  for (const [key, side] of BORDER_SIDES) {
    const border = style["border" + key];
    if (border) css.push(`border-${side}:${BORDER_CSS[border.style]} ${border.color ?? DEFAULT_BORDER_COLOR}`);
  }
  return css.join(";");
}

/**
 * Pure function. The HTML of one table cell.
 *
 * @param {string} text - displayed text
 * @param {string} css - cellCss() output
 * @param {{colSpan?: number, rowSpan?: number, numFmt?: string, asText?: boolean}} [extra]
 * @returns {string}
 *
 * @example cellHtml("a\nb", "color:red", {colSpan: 2}) // '<td colspan="2" style="color:red">a<br>b</td>'
 * @example cellHtml("00123", "color:red", {asText: true}) // '<td style="color:red;mso-number-format:&quot;\\@&quot;">00123</td>'
 */
export function cellHtml(text, css, {colSpan = 1, rowSpan = 1, numFmt, asText} = {}) {
  const spans = (colSpan > 1 ? ` colspan="${colSpan}"` : "") + (rowSpan > 1 ? ` rowspan="${rowSpan}"` : "");
  const mso = numFmt && numFmt !== "General" ? `;mso-number-format:${msoNumberFormat(numFmt)}` : asText ? `;mso-number-format:${msoNumberFormat("@")}` : "";
  return `<td${spans} style="${escapeHtml(css + mso)}">${escapeHtml(text).replace(/\r\n|\r|\n/g, "<br>")}</td>`;
}

/**
 * Pure function. Whether a stored text value would be read as something else (number, date, formula...) if typed, so a
 * pasted copy must be marked as text.
 *
 * @example needsTextMark("00123") // true
 * @example needsTextMark("hello") // false
 */
const needsTextMark = raw => typeof raw === "string" && raw !== "" && JSON.stringify(parseInput(raw).raw) !== JSON.stringify(raw);

/**
 * Query. What to put on the clipboard for a range: plain TSV text, an HTML table with formats, and the app's own
 * payload (formulas, formats, merges, computed values) for pasting back into Penguin Sheets. A sheet-wide range (whole
 * columns or rows) is clipped to the content extent. Formats are the effective ones (sheet, column, row and cell
 * layers), so a column format travels with its cells.
 *
 * @param {import('./workbook.svelte.js').Workbook} wb
 * @param {import('./workbook.svelte.js').Sheet} sheet
 * @param {{r1: number, c1: number, r2: number, c2: number}} range
 * @returns {{text: string, html: string, internal: {text: string, raws: Array<Array<*>>, values: Array<Array<*>>, styles: Array<Array<object|undefined>>, merges: Array<{r1: number, c1: number, r2: number, c2: number}>, r1: number, c1: number, sheetName: string, rows: number, cols: number}}}
 *
 * @example copyPayload(wb, sheet, {r1: 0, c1: 0, r2: 1, c2: 1}).text // "Item\tQty\nPen\t3"
 * @example copyPayload(wb, sheet, {r1: 0, c1: 0, r2: 0, c2: 0}).html // '<table style="border-collapse:collapse"><tbody><tr><td style="font-family:Calibri;...">Item</td></tr></tbody></table>'
 */
export function copyPayload(wb, sheet, range) {
  const g = clipToContent(range, wb.contentExtent(sheet));
  const rows = g.r2 - g.r1 + 1, cols = g.c2 - g.c1 + 1;
  const raws = wb.rawRange(sheet, g), texts = [], values = [], styles = [], cssOf = new Map();
  for (let r = 0; r < rows; r++) {
    const textRow = [], valueRow = [], styleRow = [];
    for (let c = 0; c < cols; c++) {
      textRow.push(wb.display(sheet, g.r1 + r, g.c1 + c).text);
      const value = wb.value(sheet, g.r1 + r, g.c1 + c);
      valueRow.push(value !== null && typeof value === "object" ? value.error : value);
      const style = wb.style(sheet, g.r1 + r, g.c1 + c);
      styleRow.push(Object.keys(style).length ? style : undefined);
    }
    texts.push(textRow); values.push(valueRow); styles.push(styleRow);
  }
  const merges = sheet.merges.filter(m => m.r1 >= g.r1 && m.r2 <= g.r2 && m.c1 >= g.c1 && m.c2 <= g.c2)
    .map(m => ({r1: m.r1 - g.r1, c1: m.c1 - g.c1, r2: m.r2 - g.r1, c2: m.c2 - g.c1}));
  const text = toDelimited(texts);
  const html = tableHtml(texts, raws, styles, merges, cssOf);
  return {text, html, internal: {text, raws, values, styles, merges, r1: g.r1, c1: g.c1, sheetName: sheet.name, rows, cols}};
}

/**
 * Pure function. The `<table>` for copied cells (merges become colspan/rowspan; cells a merge covers are left out).
 *
 * @param {string[][]} texts - displayed text
 * @param {Array<Array<*>>} raws - raw contents (to mark text that looks like a number)
 * @param {Array<Array<object|undefined>>} styles
 * @param {Array<{r1: number, c1: number, r2: number, c2: number}>} merges - relative to the block
 * @param {Map<object, string>} cssOf - cache of cellCss() by interned style
 * @returns {string}
 *
 * @example tableHtml([["a"]], [["a"]], [[undefined]], [], new Map()).startsWith('<table style="border-collapse:collapse"><tbody><tr><td ') // true
 */
function tableHtml(texts, raws, styles, merges, cssOf) {
  const anchors = new Map(merges.map(m => [m.r1 * MAX_COLS + m.c1, m])), covered = new Set();
  for (const m of merges) for (let r = m.r1; r <= m.r2; r++) for (let c = m.c1; c <= m.c2; c++) if (r !== m.r1 || c !== m.c1) covered.add(r * MAX_COLS + c);
  const out = ['<table style="border-collapse:collapse"><tbody>'];
  texts.forEach((row, r) => {
    out.push("<tr>");
    row.forEach((text, c) => {
      const key = r * MAX_COLS + c;
      if (covered.has(key)) return;
      const style = styles[r][c] ?? {};
      if (!cssOf.has(style)) cssOf.set(style, cellCss(style));
      const m = anchors.get(key);
      out.push(cellHtml(text, cssOf.get(style), {colSpan: m ? m.c2 - m.c1 + 1 : 1, rowSpan: m ? m.r2 - m.r1 + 1 : 1, numFmt: style.numFmt, asText: needsTextMark(raws[r][c])}));
    });
    out.push("</tr>");
  });
  out.push("</tbody></table>");
  return out.join("");
}

// ---------------------------------------------------------------------------------------------------- reading HTML

/**
 * Pure function. A CSS colour as "#rrggbb", or undefined for no colour (transparent, none, automatic, "windowtext") and
 * for anything it cannot read. Understands #rgb, #rrggbb, #rrggbbaa, rgb()/rgba() and the CSS colour names; a fully
 * transparent colour is no colour, partial transparency is ignored.
 *
 * @param {string} value
 * @returns {string | undefined}
 *
 * @example cssColor("#FFF2CC") // "#fff2cc"
 * @example cssColor("rgb(255, 0, 0)") // "#ff0000"
 * @example cssColor("red") // "#ff0000"
 * @example cssColor("rgba(0,0,0,0)") // undefined
 * @example cssColor("windowtext") // undefined
 */
export function cssColor(value) {
  const v = value.trim().toLowerCase();
  if (!v || NO_COLOR.has(v)) return undefined;
  const hex = /^#([0-9a-f]{3,8})$/.exec(v);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3 || digits.length === 4) digits = [...digits].map(d => d + d).join("");
    if (digits.length !== 6 && digits.length !== 8) return undefined;
    return digits.length === 8 && digits.slice(6) === "00" ? undefined : "#" + digits.slice(0, 6);
  }
  const fn = /^rgba?\(([^)]*)\)$/.exec(v);
  if (fn) {
    const [r, g, b, alpha] = fn[1].split(/[\s,/]+/).filter(Boolean).map(part => part.endsWith("%") ? parseFloat(part) * MAX_CHANNEL / 100 : parseFloat(part));
    if ([r, g, b].some(Number.isNaN) || alpha === 0) return undefined;
    return "#" + [r, g, b].map(ch => Math.min(MAX_CHANNEL, Math.max(0, Math.round(ch))).toString(16).padStart(HEX_DIGITS_PER_CHANNEL, "0")).join("");
  }
  const named = own(colorNames, v);
  return named ? "#" + named.map(ch => ch.toString(16).padStart(HEX_DIGITS_PER_CHANNEL, "0")).join("") : undefined;
}

/**
 * Pure function. A CSS font size in points (pt and px understood), or undefined.
 *
 * @example cssFontSize("10pt") // 10
 * @example cssFontSize("14px") // 10.5
 * @example cssFontSize("1.2em") // undefined
 */
export function cssFontSize(value) {
  const m = /^([\d.]+)(pt|px)$/i.exec(value.trim());
  if (!m) return undefined;
  const pt = m[2].toLowerCase() === "pt" ? Number(m[1]) : Number(m[1]) * PT_PER_PX;
  return Math.round(pt * FONT_SIZE_DECIMALS) / FONT_SIZE_DECIMALS;
}

/**
 * Pure function. Split a CSS declaration list into {property: value}. Semicolons inside quotes or escaped with a
 * backslash (Excel's number formats) do not split; "!important" is dropped; properties are lower-cased.
 *
 * @example parseDecls("color:Red; font-weight:700 !important") // {color: "Red", "font-weight": "700"}
 * @example parseDecls('mso-number-format:"0\\;[Red]0";background:#fff') // {"mso-number-format": '"0\\;[Red]0"', background: "#fff"}
 */
export function parseDecls(text) {
  const out = {};
  for (const part of text.match(/(?:[^;"\\]|\\.|"(?:[^"\\]|\\.)*")+/g) ?? []) {
    const colon = part.indexOf(":");
    if (colon > 0) out[part.slice(0, colon).trim().toLowerCase()] = part.slice(colon + 1).replace(/!\s*important/i, "").trim();
  }
  return out;
}

/**
 * Pure function. The rules of a style sheet whose selector is a tag, a class list, or both (`td`, `.xl65`, `td.xl65`;
 * Excel's clipboard HTML uses these). Comments, at-rules and other selectors (descendants, pseudo-classes) are skipped.
 *
 * @param {string} css
 * @returns {Array<{tag: string, classes: string[], decls: Object<string, string>}>}
 *
 * @example parseStyleSheet("<!-- .xl65 {color:red} td.b, .c {font-weight:700} @page {margin:1in} a b {x:y} -->")
 *   // [{tag: "", classes: ["xl65"], decls: {color: "red"}}, {tag: "td", classes: ["b"], decls: {"font-weight": "700"}}, {tag: "", classes: ["c"], decls: {"font-weight": "700"}}]
 */
export function parseStyleSheet(css) {
  const plain = css.replace(/<!--|-->/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@[^{;]+\{(?:[^{}]|\{[^{}]*\})*\}/g, "");
  const rules = [];
  for (const [, selectors, body] of plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls = parseDecls(body);
    for (const selector of selectors.split(",")) {
      const m = /^([a-z][a-z0-9]*)?((?:\.[\w-]+)*)$/i.exec(selector.trim());
      if (m && (m[1] || m[2])) rules.push({tag: (m[1] ?? "").toLowerCase(), classes: m[2].split(".").filter(Boolean), decls});
    }
  }
  return rules;
}

/**
 * Query. The CSS declarations that apply to an element: matching style-sheet rules (tag rules, then class rules), then
 * its inline style attribute.
 *
 * @param {Element} el
 * @param {ReturnType<typeof parseStyleSheet>} rules
 * @returns {Object<string, string>}
 *
 * @example elementDecls(td, parseStyleSheet(".a {color:red}")) // {color: "red", ...inline style of td}
 */
function elementDecls(el, rules) {
  const tag = el.localName, classes = new Set((el.getAttribute("class") ?? "").split(/\s+/));
  const specificity = rule => rule.classes.length * 2 + (rule.tag ? 1 : 0);
  const matching = rules.filter(rule => (!rule.tag || rule.tag === tag) && rule.classes.every(cls => classes.has(cls)));
  matching.sort((a, b) => specificity(a) - specificity(b));
  return Object.assign({}, ...matching.map(rule => rule.decls), parseDecls(el.getAttribute("style") ?? ""));
}

/**
 * Query. Text of a table cell as typed into a spreadsheet: `<br>` and block elements are line breaks, runs of white
 * space collapse, non-breaking spaces are spaces, the whole is trimmed.
 *
 * @param {Node} cell
 * @returns {string}
 *
 * @example cellText(td) // td = <td> Total <b>due</b><br>now </td> -> "Total due\nnow"
 */
function cellText(cell) {
  let out = "";
  const walk = node => {
    for (const child of node.childNodes) {
      if (child.nodeType === child.TEXT_NODE) out += child.nodeValue.replace(/[ \t\r\n\f]+/g, " ");
      else if (child.nodeType === child.ELEMENT_NODE) {
        const tag = child.localName, block = BLOCK_TAGS.has(tag);
        if (tag === "br") out += "\n";
        else if (tag === "style" || tag === "script") continue;
        else {
          if (block && out && !out.endsWith("\n")) out += "\n";
          walk(child);
          if (block && !out.endsWith("\n")) out += "\n";
        }
      }
    }
  };
  walk(cell);
  return out.replace(/\u00a0/g, " ").split("\n").map(line => line.replace(/ {2,}/g, " ").trim()).join("\n").replace(/^\n+|\n+$/g, "");
}

/**
 * Query. Whether the cell's whole text sits inside one of the given tags (`<td><b>Total</b></td>`).
 *
 * @example wrappedIn(td, ["b", "strong"]) // true for <td><b>Total</b></td>
 */
const wrappedIn = (cell, tags) => {
  const first = cell.firstElementChild;
  return Boolean(first) && tags.includes(first.localName) && first.textContent.trim() === cell.textContent.trim() && cell.textContent.trim() !== "";
};

/**
 * Pure function. A Style from CSS declarations (and the HTML alignment attributes), or undefined when nothing applies.
 * Reads background, color, font family (office names map to the bundled equivalents), font size, bold, italic,
 * underline, strike, horizontal and vertical alignment, and wrapping.
 *
 * @param {Object<string, string>} decls
 * @param {{align?: string, valign?: string, bold?: boolean, italic?: boolean, underline?: boolean, strike?: boolean}} [hints] - what HTML tags and attributes add
 * @returns {import('./doc.js').Style | undefined}
 *
 * @example styleFromDecls({background: "#FFFF00", "font-weight": "700", "font-size": "12pt", "text-align": "center"})
 *   // {bold: true, fill: "#ffff00", hAlign: "center", size: 12}
 * @example styleFromDecls({"font-family": "Arial, sans-serif", "text-decoration": "underline line-through", "white-space": "normal"})
 *   // {font: "Arimo", strike: true, underline: true, wrap: true}  (Calibri would read as the default font, Carlito, and add nothing)
 * @example styleFromDecls({"vertical-align": "bottom"}) // undefined (the default)
 */
export function styleFromDecls(decls, hints = {}) {
  const weight = decls["font-weight"], decoration = (decls["text-decoration-line"] ?? decls["text-decoration"] ?? "").toLowerCase();
  const family = (decls["font-family"] ?? "").split(",")[0].replace(/^\s*["']|["']\s*$/g, "").trim().toLowerCase();
  const fill = cssColor(decls["background-color"] ?? decls.background ?? "");
  const style = {
    font: BUNDLED_FAMILIES.get(family) ?? own(BUNDLED_FONT, family),
    size: cssFontSize(decls["font-size"] ?? ""),
    bold: weight ? weight === "bold" || weight === "bolder" || Number(weight) >= BOLD_WEIGHT : hints.bold,
    italic: decls["font-style"] ? /italic|oblique/i.test(decls["font-style"]) : hints.italic,
    underline: decoration ? decoration.includes("underline") : hints.underline,
    strike: decoration ? decoration.includes("line-through") : hints.strike,
    color: cssColor(decls.color ?? ""),
    fill,
    hAlign: own(STYLE_H_ALIGN, (decls["text-align"] ?? hints.align ?? "").trim().toLowerCase()),
    vAlign: own(STYLE_V_ALIGN, (decls["vertical-align"] ?? hints.valign ?? "").trim().toLowerCase()),
    wrap: decls["white-space"] ? WRAPPING_WHITE_SPACE.has(decls["white-space"].trim().toLowerCase()) : undefined,
  };
  const clean = intern(style);
  return Object.keys(clean).length ? clean : undefined;
}

/**
 * Query. Read the first `<table>` of an HTML document: cell text, formats and merged ranges. Needs a browser's DOMParser
 * (or a stand-in with the same interface). Returns null when the HTML has no table. Style-sheet rules with
 * simple selectors (Excel's classes) and inline styles are applied; a row's own styles apply to its cells.
 *
 * @param {string} html
 * @returns {{rows: string[][], styles: Array<Array<import('./doc.js').Style|undefined>>, merges: Array<{r1: number, c1: number, r2: number, c2: number}>} | null}
 *
 * @example parseHtmlTable('<table><tr><td style="font-weight:700" colspan=2>Hi</td></tr><tr><td>1</td><td>2</td></tr></table>')
 *   // {rows: [["Hi", ""], ["1", "2"]], styles: [[{bold: true}, undefined], [undefined, undefined]], merges: [{r1: 0, c1: 0, r2: 0, c2: 1}]}
 */
export function parseHtmlTable(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const table = doc.querySelector("table");
  if (!table) return null;
  const rules = parseStyleSheet([...doc.querySelectorAll("style")].map(s => s.textContent).join("\n"));
  const rows = [], styles = [], merges = [], taken = new Set(), styleCache = new Map();
  let nCols = 0;
  const put = (grid, r, c, value) => { (grid[r] ??= [])[c] = value; };
  [...table.rows].forEach((tr, r) => {
    const rowDecls = elementDecls(tr, rules);
    let c = 0;
    for (const td of tr.cells) {
      while (taken.has(r * MAX_COLS + c)) c++;
      const colSpan = td.colSpan || 1, rowSpan = td.rowSpan || 1;  // the DOM already limits spans to what HTML allows; rowspan 0 (to the end of the section) reads as 1
      for (let rr = r; rr < r + rowSpan; rr++) for (let cc = c; cc < c + colSpan; cc++) taken.add(rr * MAX_COLS + cc);
      put(rows, r, c, cellText(td));
      const hints = {
        align: td.getAttribute("align") ?? undefined, valign: td.getAttribute("valign") ?? undefined,
        bold: td.localName === "th" || wrappedIn(td, BOLD_TAGS) || undefined, italic: wrappedIn(td, ITALIC_TAGS) || undefined,
        underline: wrappedIn(td, UNDERLINE_TAGS) || undefined, strike: wrappedIn(td, STRIKE_TAGS) || undefined,
      };
      const key = JSON.stringify([tr.getAttribute("class"), tr.getAttribute("style"), td.getAttribute("class"), td.getAttribute("style"), td.localName, hints]);  // equal inputs, equal style: most cells repeat a few formats
      if (!styleCache.has(key)) styleCache.set(key, styleFromDecls({...rowDecls, ...elementDecls(td, rules)}, hints));
      put(styles, r, c, styleCache.get(key));
      if (colSpan > 1 || rowSpan > 1) merges.push({r1: r, c1: c, r2: r + rowSpan - 1, c2: c + colSpan - 1});
      c += colSpan;
      nCols = Math.max(nCols, c);
    }
  });
  const nRows = table.rows.length;
  const grid = (source, fill) => Array.from({length: nRows}, (_, r) => Array.from({length: nCols}, (_, c) => source[r]?.[c] ?? fill));
  const fitted = merges.map(m => ({...m, r2: Math.min(m.r2, nRows - 1), c2: Math.min(m.c2, nCols - 1)})).filter(m => m.r2 > m.r1 || m.c2 > m.c1);
  return {rows: grid(rows, ""), styles: grid(styles, undefined), merges: fitted};
}

/**
 * Near-pure function (needs the browser's DOMParser for HTML). What was pasted, as rows of text the way a user would
 * type them, with formats where the source had them. An HTML `<table>` (Excel, Google Sheets, web pages) wins; otherwise
 * the text is read as TSV (quoted fields with tabs and newlines, CRLF, trailing newline). Rows are padded to the same
 * length. `styles` has an entry per cell (undefined = none); the app feeds the rows through parseInput.
 *
 * @param {{text?: string, html?: string}} clip
 * @returns {{rows: string[][], styles: Array<Array<import('./doc.js').Style|undefined>>, merges: Array<{r1: number, c1: number, r2: number, c2: number}>}}
 *
 * @example parseClipboard({text: 'a\t"b\tc"\r\n1\t2\r\n'}) // {rows: [["a", "b\tc"], ["1", "2"]], styles: [[undefined, undefined], [undefined, undefined]], merges: []}
 * @example parseClipboard({html: "<table><tr><td>x</td></tr></table>", text: "x"}).rows // [["x"]]
 */
export function parseClipboard({text = "", html = ""}) {
  const fromHtml = html.includes("<") && /<table/i.test(html) ? parseHtmlTable(html) : null;
  if (fromHtml) return fromHtml;
  const parsed = parseDelimited(text, TAB), cols = Math.max(0, ...parsed.map(row => row.length));
  const rows = parsed.map(row => row.length === cols ? row : [...row, ...Array(cols - row.length).fill("")]);
  return {rows, styles: rows.map(row => row.map(() => undefined)), merges: []};
}

// ---------------------------------------------------------------------------------------------------- paste

/**
 * Pure function. Whether pasted text is the text this app copied (the line endings and trailing newlines a clipboard
 * may change are ignored), so the paste should use the rich internal payload.
 *
 * @param {string} text - pasted text
 * @param {{text: string} | null | undefined} internal - the payload from the last copyPayload()
 * @returns {boolean}
 *
 * @example isOwnClipboard("a\tb\r\n1\t2\r\n", {text: "a\tb\n1\t2"}) // true
 * @example isOwnClipboard("other", {text: "a\tb"}) // false
 * @example isOwnClipboard("a", null) // false
 */
export function isOwnClipboard(text, internal) {
  const normal = s => s.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  return Boolean(internal) && normal(text) === normal(internal.text);
}

/**
 * Pure function. A 2D array with rows and columns swapped.
 *
 * @example transpose([[1, 2, 3], [4, 5, 6]]) // [[1, 4], [2, 5], [3, 6]]
 */
export const transpose = grid => grid.length ? grid[0].map((_, c) => grid.map(row => row[c])) : [];

/**
 * Pure function. A style turned a quarter: top and left borders swap, bottom and right swap (what transposing cells does
 * to their outlines).
 *
 * @example transposeStyle({borderTop: {style: "thin"}, bold: true}) // {bold: true, borderLeft: {style: "thin"}}
 */
export function transposeStyle(style) {
  if (!style) return style;
  const swap = {borderTop: "borderLeft", borderLeft: "borderTop", borderBottom: "borderRight", borderRight: "borderBottom"};
  return intern(Object.fromEntries(Object.entries(style).map(([key, value]) => [swap[key] ?? key, value])));
}

/**
 * Pure function. What to write at a destination for a Paste Special mode, from a copyPayload().internal.
 *
 * Modes:
 *   - "all": formulas (relative references shifted by the move, as Excel does), formats and merges.
 *   - "values": computed values only (errors as their text); the destination keeps its formats. A text value that starts
 *     with "=" would be read as a formula by the engine (no escape exists for it).
 *   - "formulas": contents as in "all", no formats, no merges.
 *   - "formats": formats and merges only; contents stay (`contents` is null).
 *   - "transpose": rows and columns swapped, as "all". Formulas are kept as written (not shifted): their references
 *     keep pointing where they pointed, which is not what Excel does for relative references; formats and merges
 *     transpose with the cells.
 *   - "values+numfmt": computed values plus each cell's number format (`styles` entries are patches, see `mergeStyles`).
 *
 * @param {object} internal - copyPayload().internal
 * @param {number} destR - destination top-left row
 * @param {number} destC - destination top-left column
 * @param {'all'|'values'|'formulas'|'formats'|'transpose'|'values+numfmt'} [mode]
 * @returns {{contents: Array<Array<*>>|null, styles: Array<Array<object|undefined>>|null, mergeStyles: boolean, merges: Array<{r1: number, c1: number, r2: number, c2: number}>, rows: number, cols: number}}
 *   contents: raw contents per cell (null cell = empty), or null = leave contents alone. styles: a format per cell
 *   (undefined = no format, replacing the destination's), or null = leave formats alone. mergeStyles: true when the
 *   style entries are patches for applyPatch (a null value removes a key) instead of replacements. merges: absolute
 *   merged ranges at the destination. rows/cols: size of the pasted block.
 *
 * @example pasteCells({raws: [["=A1+1"]], values: [[6]], styles: [[{bold: true}]], merges: [], r1: 0, c1: 1, rows: 1, cols: 1}, 4, 1, "all")
 *   // {contents: [["=A5+1"]], styles: [[{bold: true}]], mergeStyles: false, merges: [], rows: 1, cols: 1}
 * @example pasteCells({raws: [["=A1+1"]], values: [[6]], styles: [[{bold: true}]], merges: [], r1: 0, c1: 1, rows: 1, cols: 1}, 4, 1, "values").contents // [[6]]
 */
export function pasteCells(internal, destR, destC, mode = "all") {
  const {raws, values, styles, merges, r1, c1, rows, cols} = internal;
  const dR = destR - r1, dC = destC - c1;
  const place = m => ({r1: m.r1 + destR, c1: m.c1 + destC, r2: m.r2 + destR, c2: m.c2 + destC});
  const shifted = () => raws.map(row => row.map(raw => typeof raw === "string" && raw.startsWith("=") ? shiftFormula(raw, dR, dC) : raw));
  const computed = () => { if (!values) throw new Error(`Paste "${mode}" needs the computed values in the payload (internal.values)`); return values; };
  const result = (contents, newStyles, newMerges, extra = {}) => ({contents, styles: newStyles, mergeStyles: false, merges: newMerges.map(place), rows, cols, ...extra});
  switch (mode) {
    case "all": return result(shifted(), styles, merges);
    case "values": return result(computed(), null, []);
    case "formulas": return result(shifted(), null, []);
    case "formats": return result(null, styles, merges);
    case "transpose": return result(transpose(raws), transpose(styles).map(row => row.map(transposeStyle)), merges.map(m => ({r1: m.c1, c1: m.r1, r2: m.c2, c2: m.r2})), {rows: cols, cols: rows});
    case "values+numfmt": return result(computed(), styles.map(row => row.map(style => ({numFmt: style?.numFmt ?? null}))), [], {mergeStyles: true});
    default: throw new Error(`Unknown paste mode "${mode}"`);
  }
}
