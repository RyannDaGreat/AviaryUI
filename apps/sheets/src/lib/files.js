/**
 * Saving and loading on the user's computer. Works over plain http and in every browser: the File System Access API
 * (native Save / Open dialogs, silent overwrite on later saves) where it exists, an `<a download>` and a hidden
 * `<input type=file>` everywhere else. Also the file formats: .psheet (the app's JSON), CSV/TSV, .xlsx, and the
 * other spreadsheet types SheetJS reads (.xls, .ods, .xlsm, ...).
 */
import * as XLSX from "xlsx";
import {DOC_FORMAT, DOC_VERSION} from "./doc.js";
import {rangeName} from "./addr.js";
import {parseInput} from "./input.js";
import {formatKind} from "./numfmt.js";
import {readXlsx, writeXlsx, colWidthToPx} from "./io-xlsx.js";
import {parseDelimited, toDelimited} from "./clipboard.js";

const REVOKE_DELAY_MS = 60000;  // a download starts after the click returns; revoking its Blob URL sooner can cancel it in some browsers
const DELIMITER_CANDIDATES = [",", "\t", ";"];  // in order of preference when the file is ambiguous
const SNIFF_CHARS = 65536;  // sniffing the delimiter reads this much of the text (enough rows to be sure; the rest would only cost time)
const MAX_SHEET_NAME = 31;  // the XLSX format cannot hold longer sheet names
const FORBIDDEN_SHEET_CHARS = /[[\]:*?/\\]/g;  // the XLSX format cannot hold these in sheet names
const DAYS_1904_TO_1900 = 1462;  // the 1904 date system counts from 1904-01-01; the app (like Excel's default) from 1899-12-30
const LEADING_ZERO_OR_TOO_LONG = /^[+-]?0\d+$|^\d{16,}$/;  // IDs like 00123, and digit strings past a number's 15 digits: kept as text
const SHEETJS_EXTENSIONS = [".xls", ".ods", ".xlsm", ".xlsb", ".fods"];
const TEXT_EXTENSIONS = [".csv", ".tsv", ".txt"];
export const OPEN_EXTENSIONS = [".psheet", ".json", ".xlsx", ...SHEETJS_EXTENSIONS, ...TEXT_EXTENSIONS];  // what loadAnyFile reads

// ---------------------------------------------------------------------------------------------------- file names

/**
 * Pure function. The lower-case extension of a file name with its dot, or "".
 *
 * @example extensionOf("Budget 2024.XLSX") // ".xlsx"
 * @example extensionOf("README") // ""
 */
export const extensionOf = name => /\.[^./\\]+$/.exec(name)?.[0].toLowerCase() ?? "";

/**
 * Pure function. A file name without its extension.
 *
 * @example baseName("Budget 2024.xlsx") // "Budget 2024"
 * @example baseName("archive.tar.gz") // "archive.tar"
 */
export const baseName = name => name.slice(0, name.length - extensionOf(name).length);

/**
 * Pure function. A valid sheet name from a file name (no extension; characters and length as XLSX allows), "Sheet1" if nothing is left.
 *
 * @example sheetNameFromFile("sales: Q1.csv") // "sales_ Q1"
 * @example sheetNameFromFile(".csv") // "Sheet1"
 */
export const sheetNameFromFile = name => baseName(name).replace(FORBIDDEN_SHEET_CHARS, "_").trim().slice(0, MAX_SHEET_NAME) || "Sheet1";

// ---------------------------------------------------------------------------------------------------- save and open

/**
 * Command. Hand a Blob to the browser as a download (an `<a download>` click; the Blob URL is revoked later).
 *
 * @param {Blob} blob
 * @param {string} name
 */
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/**
 * Command. Save data to the user's computer: the browser's Save dialog when it has one (the returned handle lets a later
 * Save overwrite the same file without asking: pass it back as `handle`), else a download. Cancelling the dialog
 * returns null; every other failure throws.
 *
 * @param {Object} options
 * @param {string | Blob | ArrayBuffer | Uint8Array} options.data
 * @param {string} options.name - suggested file name
 * @param {string} options.mime - e.g. "application/json"
 * @param {string} options.extension - with the dot, e.g. ".psheet"
 * @param {string} [options.description] - shown in the dialog's type list
 * @param {FileSystemFileHandle} [options.handle] - a handle from an earlier save: write there without asking
 * @returns {Promise<{name: string, handle?: FileSystemFileHandle} | null>}
 *
 * @example await saveFile({data: json, name: "Budget.psheet", mime: "application/json", extension: ".psheet", description: "Penguin Sheets"})
 *   // {name: "Budget.psheet", handle: FileSystemFileHandle}  (or {name: "Budget.psheet"} after a plain download, null if cancelled)
 */
export async function saveFile({data, name, mime, extension, description = "", handle}) {
  if (!("showSaveFilePicker" in window)) {
    download(data instanceof Blob ? data : new Blob([data], {type: mime}), name);
    return {name};
  }
  if (!handle) {
    try {
      handle = await window.showSaveFilePicker({suggestedName: name, types: [{description, accept: {[mime]: [extension]}}]});
    } catch (error) {
      if (error.name === "AbortError") return null;  // the user closed the dialog
      throw error;
    }
  }
  const writable = await handle.createWritable();
  await writable.write(data);
  await writable.close();
  return {name: handle.name, handle};
}

/**
 * Command. Read a File into the shape loadAnyFile takes.
 *
 * @param {File} file
 * @returns {Promise<{name: string, bytes: ArrayBuffer}>}
 *
 * @example await readDroppedFile(event.dataTransfer.files[0]) // {name: "data.csv", bytes: ArrayBuffer(1204)}
 */
export async function readDroppedFile(file) {
  return {name: file.name, bytes: await file.arrayBuffer()};
}

/**
 * Command. A hidden `<input type=file>`, clicked, resolving with the chosen File or null when the dialog is cancelled
 * (browsers without the `cancel` event never resolve; there is no other signal).
 *
 * @param {string[]} extensions
 * @returns {Promise<File | null>}
 */
function pickWithInput(extensions) {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = extensions.join(",");
    input.hidden = true;
    const finish = file => { input.remove(); resolve(file); };
    input.addEventListener("change", () => finish(input.files[0] ?? null));
    input.addEventListener("cancel", () => finish(null));
    document.body.append(input);
    input.click();
  });
}

/**
 * Command. Let the user pick a file: the browser's Open dialog when it has one, else a hidden file input. Returns null
 * when the dialog is cancelled; every other failure throws.
 *
 * @param {Object} [options]
 * @param {string[]} [options.accept] - extensions with the dot, e.g. [".xlsx", ".csv"]
 * @param {string} [options.description] - shown in the dialog's type list
 * @returns {Promise<{name: string, bytes: ArrayBuffer, handle?: FileSystemFileHandle} | null>}
 *
 * @example await openFile({accept: OPEN_EXTENSIONS, description: "Spreadsheets"}) // {name: "data.csv", bytes: ArrayBuffer(1204), handle: FileSystemFileHandle}
 */
export async function openFile({accept = [], description = ""} = {}) {
  if (!("showOpenFilePicker" in window)) {
    const file = await pickWithInput(accept);
    return file && readDroppedFile(file);
  }
  let handle;
  try {
    [handle] = await window.showOpenFilePicker(accept.length ? {types: [{description, accept: {"application/octet-stream": accept}}]} : {});
  } catch (error) {
    if (error.name === "AbortError") return null;  // the user closed the dialog
    throw error;
  }
  return {...await readDroppedFile(await handle.getFile()), handle};
}

// ---------------------------------------------------------------------------------------------------- .psheet

/**
 * Pure function. A workbook document as .psheet text (compact JSON).
 *
 * @param {import('./doc.js').WorkbookDoc} doc
 * @returns {string}
 *
 * @example docToJson({format: "penguin-sheets", version: 1, sheets: [{name: "S"}]}) // '{"format":"penguin-sheets","version":1,"sheets":[{"name":"S"}]}'
 */
export function docToJson(doc) {
  if (doc?.format !== DOC_FORMAT) throw new Error(`Not a Penguin Sheets document (format "${doc?.format}")`);
  return JSON.stringify(doc);
}

/**
 * Pure function. Read .psheet text. Throws a clear Error for text that is not JSON, JSON that is not a Penguin Sheets
 * document, and documents from a newer version of the app.
 *
 * @param {string} text
 * @returns {import('./doc.js').WorkbookDoc}
 *
 * @example jsonToDoc('{"format":"penguin-sheets","version":1,"sheets":[{"name":"S"}]}').sheets[0].name // "S"
 * @example jsonToDoc("<html>") // throws Error: Not a Penguin Sheets file: the text is not JSON (...)
 * @example jsonToDoc('{"format":"other"}') // throws Error: Not a Penguin Sheets document (format "other")
 */
export function jsonToDoc(text) {
  let doc;
  try {
    doc = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new Error(`Not a Penguin Sheets file: the text is not JSON (${error.message})`);
  }
  if (doc?.format !== DOC_FORMAT) throw new Error(`Not a Penguin Sheets document (format "${doc?.format}")`);
  if (!Array.isArray(doc.sheets)) throw new Error("Penguin Sheets document has no sheets list");
  if (doc.version > DOC_VERSION) throw new Error(`This file is from a newer Penguin Sheets (version ${doc.version}; this one reads up to ${DOC_VERSION})`);
  return doc;
}

// ---------------------------------------------------------------------------------------------------- CSV

/**
 * Pure function. Which delimiter a CSV/TSV text uses: of comma, tab and semicolon, the one that splits the first rows
 * into the most rows of one consistent width (more than one column). Comma when none splits anything.
 *
 * @param {string} text
 * @returns {string}
 *
 * @example detectDelimiter("a;b;c\n1;2,5;3") // ";"
 * @example detectDelimiter("name\tage\nBo\t4") // "\t"
 * @example detectDelimiter("just one column") // ","
 */
export function detectDelimiter(text) {
  const sample = text.slice(0, SNIFF_CHARS);
  let best = {delimiter: DELIMITER_CANDIDATES[0], score: 0, width: 1};
  for (const delimiter of DELIMITER_CANDIDATES) {
    const rows = parseDelimited(sample, delimiter);
    if (sample.length < text.length) rows.pop();  // the cut may have split the last row
    const widths = new Map();
    for (const row of rows) widths.set(row.length, (widths.get(row.length) ?? 0) + 1);
    for (const [width, score] of widths) if (width > 1 && (score > best.score || (score === best.score && width > best.width))) best = {delimiter, score, width};
  }
  return best.delimiter;
}

/**
 * Pure function. What a CSV field becomes in a cell: typed as Excel would read it (numbers, dates, booleans, formulas),
 * except that IDs with leading zeros ("00123"), digit strings too long for a number's 15 digits, and text starting
 * with an apostrophe stay text.
 *
 * @param {string} text
 * @returns {{raw: number|string|boolean|null, numFmt?: string}}
 *
 * @example typedCell("1,200") // {raw: 1200, numFmt: "#,##0"}
 * @example typedCell("00123") // {raw: "00123"}
 * @example typedCell("0.5") // {raw: 0.5}
 * @example typedCell("1234567890123456789") // {raw: "1234567890123456789"}
 * @example typedCell("2024-03-15") // {raw: 45366, numFmt: "yyyy-mm-dd"}
 */
export function typedCell(text) {
  if (text[0] === "'") return {raw: text};
  const typed = parseInput(text);
  return typeof typed.raw === "number" && LEADING_ZERO_OR_TOO_LONG.test(text.trim()) ? {raw: text} : typed;
}

/**
 * Pure function. Parse CSV/TSV text into a one-sheet workbook document. RFC 4180 quoting, BOM, CRLF; the delimiter is
 * sniffed when not given. Fields are typed by typedCell(); number and date formats go into the document's style table.
 *
 * @param {string} text
 * @param {Object} [options]
 * @param {string} [options.name] - file name; gives the sheet name and title
 * @param {string} [options.delimiter] - "," "\t" ";" ... (sniffed when omitted)
 * @returns {import('./doc.js').WorkbookDoc}
 *
 * @example csvToDoc("Item,Qty,Price\nPen,3,$1.50\nCode,00123,2024-03-15", {name: "stock.csv"}).sheets[0].cells
 *   // [[0,0,"Item"],[0,1,"Qty"],[0,2,"Price"],[1,0,"Pen"],[1,1,3],[1,2,1.5,0],[2,0,"Code"],[2,1,"00123"],[2,2,45366,1]]
 */
export function csvToDoc(text, {name = "Sheet1.csv", delimiter} = {}) {
  const body = text.replace(/^\uFEFF/, "");
  const rows = parseDelimited(body, delimiter ?? detectDelimiter(body));
  const styles = [], styleIndex = new Map(), cells = [];
  const styleFor = numFmt => {
    if (!styleIndex.has(numFmt)) { styleIndex.set(numFmt, styles.length); styles.push({numFmt}); }
    return styleIndex.get(numFmt);
  };
  rows.forEach((row, r) => row.forEach((field, c) => {
    if (field === "") return;
    const {raw, numFmt} = typedCell(field);
    cells.push(numFmt ? [r, c, raw, styleFor(numFmt)] : [r, c, raw]);
  }));
  return {format: DOC_FORMAT, version: DOC_VERSION, title: baseName(name), styles, sheets: [{name: sheetNameFromFile(name), cells}], activeSheet: 0};
}

/**
 * Query. A sheet as CSV text, the way Excel saves it: the formatted display text of every cell up to the content extent
 * (so dates show as dates and 0.5 with "0%" as "50%"), fields quoted when needed, CRLF row ends, a final CRLF.
 *
 * @param {import('./workbook.svelte.js').Workbook} wb
 * @param {import('./workbook.svelte.js').Sheet} sheet
 * @param {Object} [options]
 * @param {string} [options.delimiter]
 * @returns {string}
 *
 * @example sheetToCsv(wb, wb.sheet) // 'Item,Qty,"Note, long"\r\nPen,3,hi\r\n'
 */
export function sheetToCsv(wb, sheet, {delimiter = ","} = {}) {
  const {rows, cols} = wb.contentExtent(sheet);
  const table = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) row.push(wb.display(sheet, r, c).text);
    table.push(row);
  }
  return table.length ? toDelimited(table, delimiter, "\r\n") + "\r\n" : "";
}

// ---------------------------------------------------------------------------------------------------- SheetJS import

/**
 * Pure function. A SheetJS cell as a document cell: raw content and the number format it asks for. Formulas keep their
 * text ("=SUM(B2:B4)"), errors their code, dates their serial (shifted to the 1900 system when the file uses 1904).
 *
 * @param {{t: string, v?: *, f?: string, z?: string, w?: string}} cell
 * @param {boolean} date1904
 * @returns {{raw: number|string|boolean|null, numFmt?: string} | null} null for blank cells
 *
 * @example sheetJsCell({t: "n", v: 0.25, z: "0%"}, false) // {raw: 0.25, numFmt: "0%"}
 * @example sheetJsCell({t: "n", f: "SUM(A1:A2)", v: 3}, false) // {raw: "=SUM(A1:A2)"}
 * @example sheetJsCell({t: "n", v: 100, z: "yyyy-mm-dd"}, true) // {raw: 1562, numFmt: "yyyy-mm-dd"}
 * @example sheetJsCell({t: "e", v: 7, w: "#DIV/0!"}, false) // {raw: "#DIV/0!"}
 */
export function sheetJsCell(cell, date1904) {
  if (cell.t === "z") return null;
  if (cell.t === "e" && cell.f === undefined && cell.w === undefined) throw new Error(`Spreadsheet cell holds error code ${cell.v} without its text`);
  let raw = cell.f !== undefined ? "=" + cell.f : cell.t === "e" ? cell.w : cell.v ?? null;
  const numFmt = cell.z && cell.z !== "General" ? cell.z : undefined;
  if (date1904 && cell.t === "n" && cell.f === undefined && numFmt && ["date", "datetime"].includes(formatKind(numFmt))) raw += DAYS_1904_TO_1900;
  return raw === null ? null : numFmt ? {raw, numFmt} : {raw};
}

/**
 * Pure function. A SheetJS workbook as a document: values, formulas, number formats, merges, column widths, row heights,
 * hidden rows and columns, and workbook-level defined names. SheetJS's free edition does not read fonts, fills or borders.
 *
 * @param {import('xlsx').WorkBook} book
 * @returns {import('./doc.js').WorkbookDoc}
 *
 * @example sheetJsToDoc(XLSX.read(bytes, {type: "array", cellFormula: true, cellNF: true})).sheets[0].cells // [[0, 0, "Name"], [1, 1, 3, 0], ...]
 */
export function sheetJsToDoc(book) {
  const styles = [], styleIndex = new Map();
  const styleFor = numFmt => {
    if (!styleIndex.has(numFmt)) { styleIndex.set(numFmt, styles.length); styles.push({numFmt}); }
    return styleIndex.get(numFmt);
  };
  const date1904 = Boolean(book.Workbook?.WBProps?.date1904);
  const sheets = book.SheetNames.map(name => {
    const ws = book.Sheets[name], sheet = {name, cells: []};
    for (const [address, cell] of Object.entries(ws)) {
      if (address[0] === "!") continue;
      const {r, c} = XLSX.utils.decode_cell(address), typed = sheetJsCell(cell, date1904);
      if (typed) sheet.cells.push(typed.numFmt ? [r, c, typed.raw, styleFor(typed.numFmt)] : [r, c, typed.raw]);
    }
    sheet.cells.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (ws["!merges"]?.length) sheet.merges = ws["!merges"].map(m => rangeName({r1: m.s.r, c1: m.s.c, r2: m.e.r, c2: m.e.c}));
    const colWidths = {}, rowHeights = {}, hiddenCols = [], hiddenRows = [];
    (ws["!cols"] ?? []).forEach((col, c) => {
      if (col?.hidden) hiddenCols.push(c);
      else if (col?.wpx ?? col?.width) colWidths[c] = col.wpx ?? colWidthToPx(col.width);
    });
    (ws["!rows"] ?? []).forEach((row, r) => {
      if (row?.hidden) hiddenRows.push(r);
      else if (row?.hpx) rowHeights[r] = row.hpx;
    });
    if (Object.keys(colWidths).length) sheet.colWidths = colWidths;
    if (Object.keys(rowHeights).length) sheet.rowHeights = rowHeights;
    if (hiddenCols.length) sheet.hiddenCols = hiddenCols;
    if (hiddenRows.length) sheet.hiddenRows = hiddenRows;
    return sheet;
  });
  const names = (book.Workbook?.Names ?? []).filter(n => n.Sheet === undefined && !n.Name.startsWith("_xlnm.")).map(n => ({name: n.Name, expression: "=" + n.Ref}));
  return {format: DOC_FORMAT, version: DOC_VERSION, styles, sheets, activeSheet: 0, ...(names.length ? {names} : {})};
}

// ---------------------------------------------------------------------------------------------------- load / export

/**
 * Pure function. Decode a text file's bytes: UTF-8 (a BOM is dropped); when the bytes are not valid UTF-8 (an old
 * "CSV" saved by Excel on Windows), as Windows-1252.
 *
 * @param {ArrayBuffer | Uint8Array} bytes
 * @returns {string}
 *
 * @example decodeText(new TextEncoder().encode("caf\u00e9")) // "café"
 * @example decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9])) // "café" (Windows-1252)
 */
export function decodeText(bytes) {
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  return utf8.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(bytes) : utf8;
}

/**
 * Near-pure function (async). Open a file's bytes as a workbook document, by the file name's extension: .psheet / .json,
 * .xlsx (the app's own reader, with styles), .csv / .tsv / .txt, and .xls / .ods / .xlsm / .xlsb / .fods through SheetJS
 * (values, formulas, number formats, sizes, merges, names; no fonts or fills). Throws for any other extension.
 *
 * @param {{name: string, bytes: ArrayBuffer | Uint8Array}} file
 * @returns {Promise<import('./doc.js').WorkbookDoc>}
 *
 * @example (await loadAnyFile({name: "data.csv", bytes})).sheets[0].name // "data"
 * @example await loadAnyFile({name: "notes.pdf", bytes}) // throws Error: Cannot open "notes.pdf": ".pdf" files are not supported. Supported: .psheet, .json, ...
 */
export async function loadAnyFile({name, bytes}) {
  const extension = extensionOf(name);
  if (extension === ".psheet" || extension === ".json") return jsonToDoc(decodeText(bytes));
  if (extension === ".xlsx") return {...await readXlsx(bytes), title: baseName(name)};
  if (TEXT_EXTENSIONS.includes(extension)) return csvToDoc(decodeText(bytes), {name, delimiter: extension === ".tsv" ? "\t" : undefined});
  if (SHEETJS_EXTENSIONS.includes(extension)) {
    const book = XLSX.read(bytes, {type: "array", cellFormula: true, cellNF: true, cellDates: false, cellStyles: true});
    return {title: baseName(name), ...sheetJsToDoc(book)};
  }
  throw new Error(`Cannot open "${name}": ${extension ? `"${extension}" files are` : "files without an extension are"} not supported. Supported: ${OPEN_EXTENSIONS.join(", ")}`);
}

/**
 * Query. The workbook as .xlsx bytes (formulas carry their current results). `dropped` lists what the format cannot
 * hold here (charts, ...), for the app to tell the user.
 *
 * @param {import('./workbook.svelte.js').Workbook} wb
 * @returns {Promise<{data: Uint8Array, dropped: string[]}>}
 *
 * @example await exportXlsxBytes(wb) // {data: Uint8Array(8123), dropped: ["3 charts"]}
 */
export function exportXlsxBytes(wb) {
  return writeXlsx(wb.toDoc(), (sheetIndex, r, c) => wb.value(wb.sheets[sheetIndex], r, c));
}
