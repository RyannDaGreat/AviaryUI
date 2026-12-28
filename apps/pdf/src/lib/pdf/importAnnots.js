/**
 * Importing markup annotations from a PDF into model Annots (../model.js), and removing them from the file so they
 * live only in DocState.
 *
 * Two entry points:
 *   importAnnots(bytes)            exact: reads the raw annotation dictionaries with pdf-lib, strips what it imported.
 *                                  Use this one.
 *   annotsFromPdfjs + stripAnnots  from pdf.js page.getAnnotations() data. pdf.js 6.5 drops information, so this path is
 *                                  lossy: it normalizes /L (a line drawn up-left comes back drawn up-right), exposes
 *                                  /CA opacity only for Ink and Highlight (others come back opaque), never exposes /IC
 *                                  (shape fill) nor a stamp's /Name (stamps are therefore not imported on this path).
 *
 * Both paths turn their input into the same flat "record" and share recordToAnnot, so the mapping rules live once.
 */
import {PDFDocument, PDFName, PDFRef, PDFDict, PDFArray, PDFNumber, PDFString, PDFHexString, PDFBool} from "pdf-lib";
import {NOTE_SIZE, STAMPS} from "../model.js";
import {strokePad} from "./appearance.js";
import {pdfDateToIso} from "./dates.js";

const TYPE_OF_SUBTYPE = {
  Highlight: "highlight", Underline: "underline", StrikeOut: "strikeout", Text: "note", FreeText: "freetext",
  Ink: "ink", Square: "rect", Circle: "ellipse", Line: "line", PolyLine: "line", Stamp: "stamp",
};
const DEFAULT_COLOR = {highlight: [1, 1, 0]};  // what viewers paint a highlight without /C (pdf.js, Acrobat: yellow)
const BLACK = [0, 0, 0];                         // what viewers paint other markup without /C
const DEFAULT_BORDER_WIDTH = 1;                  // PDF 32000 Table 168: /BS /W defaults to 1 point
const DEFAULT_FREETEXT_SIZE = 10;                // font size pdf.js assumes when a FreeText /DA has none
const ARROW_ENDINGS = new Set(["OpenArrow", "ClosedArrow", "ROpenArrow", "RClosedArrow"]);
const HIDDEN_FLAGS = 2 | 32;                     // /F Hidden (bit 2) | NoView (bit 6): not shown, so not imported
const STANDARD_STAMPS = ["Approved", "Experimental", "NotApproved", "AsIs", "Expired", "NotForPublicRelease",
  "Confidential", "Final", "Sold", "Departmental", "ForComment", "TopSecret", "Draft", "ForPublicRelease"];
const KNOWN_STAMP_KEYS = new Set([...STAMPS, ...STANDARD_STAMPS].map(s => s.toUpperCase().replace(/\s+/g, "")));
const PDFJS_REF_ID = /^(\d+)R(\d*)$/;            // pdf.js id of an indirect annotation: "12R", or "12R3" for generation 3
const BYTE = 255;

/**
 * Pure function. A stamp /Name as the upper-case label it shows: CamelCase standard names become words.
 *
 * @param {string} name - /Name value
 * @returns {string}
 *
 * @example stampLabel("NotApproved") // "NOT APPROVED"
 * @example stampLabel("APPROVED") // "APPROVED"
 */
export function stampLabel(name) {
  return name.replace(/([a-z])([A-Z])/g, "$1 $2").toUpperCase();
}

/**
 * Pure function. Whether a stamp label is one this app draws itself (model STAMPS or the 14 standard stamp names).
 * Other stamps (custom or image stamps from other tools) are left in the file, because redrawing them as a text frame
 * would destroy their artwork.
 *
 * @param {string} label - From stampLabel()
 * @returns {boolean}
 *
 * @example isKnownStamp("NOT APPROVED") // true
 * @example isKnownStamp("SIGN HERE PLEASE") // false
 */
export function isKnownStamp(label) {
  return KNOWN_STAMP_KEYS.has(label.replace(/\s+/g, ""));
}

/**
 * Pure function. A PDF colour array (0, 1, 3 or 4 components in 0..1) as [r, g, b] in 0..1; null for "no colour".
 *
 * @param {number[]|null|undefined} c - Gray, RGB or CMYK components
 * @returns {number[]|null}
 *
 * @example toRgb([0.5]) // [0.5, 0.5, 0.5]
 * @example toRgb([0, 1, 1, 0]) // [1, 0, 0]
 * @example toRgb([]) // null
 */
export function toRgb(c) {
  if (!c || c.length === 0) return null;
  if (c.length === 1) return [c[0], c[0], c[0]];
  if (c.length === 3) return [...c];
  if (c.length === 4) return c.slice(0, 3).map(v => (1 - v) * (1 - c[3]));
  throw new Error(`importAnnots: a colour has ${c.length} components (expected 0, 1, 3 or 4)`);
}

/**
 * Pure function. Font size and fill colour from a default-appearance string (/DA).
 *
 * @param {string|null} da - e.g. "/Helv 12 Tf 1 0 0 rg"
 * @returns {{fontSize: number|null, color: number[]|null}}
 *
 * @example parseDA("/Helv 12 Tf 1 0 0 rg") // {fontSize: 12, color: [1, 0, 0]}
 * @example parseDA("0.5 g /F1 9 Tf") // {fontSize: 9, color: [0.5, 0.5, 0.5]}
 * @example parseDA(null) // {fontSize: null, color: null}
 */
export function parseDA(da) {
  const num = "(-?\\d*\\.?\\d+)";
  const size = da && new RegExp(`${num}\\s+Tf`).exec(da);
  const col = da && (new RegExp(`${num}\\s+${num}\\s+${num}\\s+${num}\\s+k\\b`).exec(da)
    ?? new RegExp(`${num}\\s+${num}\\s+${num}\\s+rg\\b`).exec(da) ?? new RegExp(`${num}\\s+g\\b`).exec(da));
  return {fontSize: size ? +size[1] : null, color: col ? toRgb(col.slice(1).map(Number)) : null};
}

/**
 * Pure function. Splits a flat number list into chunks.
 *
 * @param {ArrayLike<number>} flat - Numbers
 * @param {number} n - Chunk length
 * @returns {number[][]}
 *
 * @example chunk([1, 2, 3, 4], 2) // [[1, 2], [3, 4]]
 */
function chunk(flat, n) {
  const out = [];
  for (let i = 0; i + n <= flat.length; i += n) out.push(Array.from(flat).slice(i, i + n));
  return out;
}

/**
 * Pure function. The model Annot for a normalized annotation record, or null when this app does not edit it (an
 * unsupported subtype, a hidden annotation, a reply in a comment thread, a FreeText callout, an unknown stamp, or
 * missing geometry). Records come from rawRecord (pdf-lib) or pdfjsRecord (pdf.js).
 *
 * @param {object} r - {id, subtype, rect, color, opacity, contents, author, modified, flags, replyTo, intent, quads,
 *                     inkList, line, lineEndings, width, fill, name, da, open}; colours in 0..1, absent fields null
 * @returns {object|null} Annot
 *
 * @example recordToAnnot({id: "a", subtype: "Square", rect: [9, 9, 51, 31], color: [1, 0, 0], opacity: 0.5,
 *   contents: "", author: "Ann", modified: "D:20260101000000Z", width: 2, fill: null})
 * // {id: "a", type: "rect", color: [1, 0, 0], opacity: 0.5, contents: "", author: "Ann",
 * //  modified: "2026-01-01T00:00:00.000Z", rect: [10, 10, 50, 30], width: 2, fill: null}
 * @example recordToAnnot({id: "b", subtype: "Link", rect: [0, 0, 1, 1]}) // null
 */
export function recordToAnnot(r) {
  const type = TYPE_OF_SUBTYPE[r.subtype];
  if (!type || (r.flags ?? 0) & HIDDEN_FLAGS || r.replyTo || !r.rect) return null;
  const base = {
    id: r.id, type, color: r.color ?? DEFAULT_COLOR[type] ?? BLACK, opacity: r.opacity ?? 1,
    contents: r.contents ?? "", author: r.author ?? "", modified: pdfDateToIso(r.modified) ?? "",
  };
  const width = r.width ?? DEFAULT_BORDER_WIDTH;
  switch (type) {
    case "highlight": case "underline": case "strikeout":
      return r.quads?.length ? {...base, quads: chunk(r.quads, 8)} : null;
    case "note":
      return {...base, x: r.rect[0], y: r.rect[3], open: !!r.open};
    case "freetext": {
      if (r.intent === "FreeTextCallout") return null;
      const da = parseDA(r.da);
      return {...base, contents: "", color: da.color ?? BLACK, rect: [...r.rect], text: r.contents ?? "",
        fontSize: da.fontSize || DEFAULT_FREETEXT_SIZE, fill: r.color ?? null};
    }
    case "ink":
      return r.inkList?.length ? {...base, paths: r.inkList.map(p => Array.from(p)), width} : null;
    case "rect": case "ellipse": {
      const d = strokePad(width);
      return {...base, rect: [r.rect[0] + d, r.rect[1] + d, r.rect[2] - d, r.rect[3] - d], width, fill: r.fill ?? null};
    }
    case "line": {
      if (!r.line || r.line.length !== 4) return null;
      const [start, end] = r.lineEndings ?? ["None", "None"];
      const flip = ARROW_ENDINGS.has(start) && !ARROW_ENDINGS.has(end);
      const [x1, y1, x2, y2] = r.line;
      return {...base, points: flip ? [x2, y2, x1, y1] : [x1, y1, x2, y2], width, arrow: ARROW_ENDINGS.has(flip ? start : end)};
    }
    case "stamp": {
      const label = r.name ? stampLabel(r.name) : null;
      return label && isKnownStamp(label) ? {...base, rect: [...r.rect], label} : null;
    }
  }
  return null;
}

/**
 * Pure function. A pdf-lib object (looked up through refs) as plain JS: numbers, strings, booleans, arrays.
 *
 * @param {object} ctx - PDFContext the object lives in
 * @param {object} obj - PDFObject or undefined
 * @returns {*} number | string | boolean | Array | null (names become their string, dicts become null)
 *
 * @example // plain(ctx, PDFNumber.of(3)) → 3 ; plain(ctx, ctx.obj([1, "A"])) → [1, "A"]
 */
function plain(ctx, obj) {
  const v = obj instanceof PDFRef ? ctx.lookup(obj) : obj;
  if (v === undefined) return null;
  if (v instanceof PDFNumber) return v.asNumber();
  if (v instanceof PDFString || v instanceof PDFHexString) return v.decodeText();
  if (v instanceof PDFName) return v.decodeText();
  if (v instanceof PDFArray) return v.asArray().map(x => plain(ctx, x));
  if (v instanceof PDFBool) return v.asBoolean();
  return null;
}

/**
 * Pure function. The normalized record of a raw annotation dictionary (pdf-lib), for recordToAnnot.
 *
 * @param {object} ctx - PDFContext
 * @param {object} dict - The annotation PDFDict
 * @param {string} id - Id to use when the annotation has no /NM
 * @returns {object} record
 *
 * @example // rawRecord(ctx, squareDict, "imp-12R").subtype → "Square"
 */
function rawRecord(ctx, dict, id) {
  const get = k => plain(ctx, dict.get(PDFName.of(k)));
  const bs = dict.lookup(PDFName.of("BS"));
  const width = bs instanceof PDFDict ? plain(ctx, bs.get(PDFName.of("W"))) : get("Border")?.[2] ?? null;
  const popup = dict.lookup(PDFName.of("Popup"));
  const color = get("C");
  return {
    id: get("NM") || id, subtype: get("Subtype"), rect: normRect(get("Rect")), color: color ? toRgb(color) : null,
    opacity: get("CA"), contents: get("Contents"), author: get("T"), modified: get("M") ?? get("CreationDate"),
    flags: get("F"), replyTo: dict.has(PDFName.of("IRT")), intent: get("IT"), quads: get("QuadPoints"),
    inkList: get("InkList"), line: get("L") ?? (get("Vertices")?.length === 4 ? get("Vertices") : null),
    lineEndings: get("LE"), width, fill: get("IC") ? toRgb(get("IC")) : null, name: get("Name"), da: get("DA"),
    open: popup instanceof PDFDict ? !!plain(ctx, popup.get(PDFName.of("Open"))) : !!get("Open"),
  };
}

/**
 * Pure function. A rectangle with x1 <= x2 and y1 <= y2; null when it is not four numbers.
 *
 * @param {number[]|null} r - [x1, y1, x2, y2] in any corner order
 * @returns {number[]|null}
 *
 * @example normRect([10, 50, 0, 20]) // [0, 20, 10, 50]
 */
function normRect(r) {
  if (!Array.isArray(r) || r.length !== 4 || r.some(v => typeof v !== "number")) return null;
  return [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
}

/**
 * Command (mutates the loaded document: removes annotation objects). Removes the given annotations from a page's
 * /Annots and deletes them, plus the /Popup each one owns, from the document.
 *
 * @param {object} doc - PDFDocument
 * @param {object} page - PDFPage
 * @param {Function} shouldStrip - (entry: PDFRef|PDFDict, index) => boolean
 * @returns {number} how many annotations were removed
 */
function stripFromPage(doc, page, shouldStrip) {
  const ctx = doc.context;
  const annots = page.node.lookup(PDFName.of("Annots"));
  if (!(annots instanceof PDFArray)) return 0;
  const entries = annots.asArray();
  const gone = new Set();
  entries.forEach((entry, i) => {
    if (!shouldStrip(entry, i)) return;
    gone.add(entry);
    const dict = entry instanceof PDFRef ? ctx.lookup(entry) : entry;
    const popup = dict instanceof PDFDict ? dict.get(PDFName.of("Popup")) : undefined;
    if (popup) gone.add(popup);
  });
  if (gone.size === 0) return 0;
  page.node.set(PDFName.of("Annots"), ctx.obj(entries.filter(e => !gone.has(e))));
  for (const e of gone) if (e instanceof PDFRef) ctx.delete(e);
  return gone.size;
}

/**
 * Pure function. The pdf.js id of an indirect object reference.
 *
 * @param {object} ref - PDFRef
 * @returns {string}
 *
 * @example pdfjsId(PDFRef.of(12, 0)) // "12R"
 * @example pdfjsId(PDFRef.of(12, 3)) // "12R3"
 */
export function pdfjsId(ref) {
  return `${ref.objectNumber}R${ref.generationNumber || ""}`;
}

/**
 * Query (parses the bytes). Reads every editable markup annotation of a PDF as model Annots, exactly as stored, and
 * returns the file without them (their /Popup windows removed too). Links, widgets, file attachments, hidden
 * annotations, thread replies, callouts and unknown stamps stay in the file untouched.
 *
 * @param {Uint8Array} bytes - PDF file
 * @param {string} [idPrefix] - Prepended to the ids of annotations that have no /NM (e.g. the source id, so ids
 *                              stay unique when several files are merged)
 * @returns {Promise<{bytes: Uint8Array, pages: object[][]}>} stripped file and the Annots of each page (0-based)
 *
 * @example // const {bytes: clean, pages} = await importAnnots(fileBytes, "s1"); pages[0][0].type → "highlight"
 */
export async function importAnnots(bytes, idPrefix = "") {
  const doc = await PDFDocument.load(bytes, {updateMetadata: false});
  const ctx = doc.context;
  let removed = 0;
  const pages = doc.getPages().map((page, p) => {
    const found = new Map();
    removed += stripFromPage(doc, page, (entry, i) => {
      const dict = entry instanceof PDFRef ? ctx.lookup(entry) : entry;
      if (!(dict instanceof PDFDict)) return false;
      const id = `${idPrefix}imp-${entry instanceof PDFRef ? pdfjsId(entry) : `p${p}i${i}`}`;
      const annot = recordToAnnot(rawRecord(ctx, dict, id));
      if (annot) found.set(i, annot);
      return !!annot;
    });
    return [...found.values()];
  });
  return {bytes: removed ? await doc.save({updateFieldAppearances: false}) : bytes, pages};
}

/**
 * Pure function. A pdf.js 0..255 colour (Uint8ClampedArray) in 0..1, or null.
 *
 * @param {ArrayLike<number>|null} c - pdf.js colour
 * @returns {number[]|null}
 *
 * @example fromBytes(new Uint8ClampedArray([255, 0, 51])) // [1, 0, 0.2]
 */
function fromBytes(c) {
  return c ? Array.from(c, v => v / BYTE) : null;
}

/**
 * Pure function. The normalized record of one pdf.js annotation data object, for recordToAnnot.
 *
 * @param {object} d - Element of page.getAnnotations()
 * @param {Map<string, object>} byId - All annotations of the page by id (to read a note's popup /Open)
 * @returns {object} record
 */
function pdfjsRecord(d, byId) {
  const da = d.defaultAppearanceData;
  const width = d.borderStyle ? (d.borderStyle.width === 0 ? 0 : d.borderStyle.rawWidth ?? d.borderStyle.width) : null;
  const daString = da ? `/F ${da.fontSize} Tf ${Array.from(da.fontColor, v => v / BYTE).join(" ")} rg` : null;
  return {
    id: d.id, subtype: d.subtype, rect: d.rect ? Array.from(d.rect) : null, color: fromBytes(d.color),
    opacity: d.opacity ?? 1, contents: d.contentsObj?.str, author: d.titleObj?.str,
    modified: d.modificationDate ?? d.creationDate, flags: d.annotationFlags, replyTo: d.inReplyTo ?? null,
    intent: d.it ?? null, quads: d.quadPoints ? Array.from(d.quadPoints) : null,
    inkList: d.inkLists ?? null, line: d.lineCoordinates ?? (d.vertices?.length === 4 ? Array.from(d.vertices) : null),
    lineEndings: d.lineEndings ?? null, width, fill: null, name: null, da: daString,
    open: d.popupRef ? !!byId.get(d.popupRef)?.open : false,
  };
}

/**
 * Pure function. Converts pdf.js page.getAnnotations() results into model Annots, and lists the pdf.js ids to strip
 * from the file (each imported annotation and its popup). Lossy, see the file header; prefer importAnnots.
 * Annotations stored directly inside /Annots (no object number, pdf.js id not like "12R") are skipped, because
 * stripAnnots could not remove them and they would show twice.
 *
 * @param {object[]} annotations - From `await page.getAnnotations()` (default "display" intent)
 * @param {number} pageIndex - 0-based page index (used in ids)
 * @returns {{annots: object[], strip: Set<string>}}
 *
 * @example annotsFromPdfjs([{id: "7R", subtype: "Square", rect: [9, 9, 51, 31], color: new Uint8ClampedArray([255, 0, 0]),
 *   borderStyle: {width: 2, rawWidth: 2}, contentsObj: {str: ""}, titleObj: {str: ""}}], 0).strip // Set {"7R"}
 */
export function annotsFromPdfjs(annotations, pageIndex) {
  const byId = new Map(annotations.map(d => [d.id, d]));
  const annots = [], strip = new Set();
  for (const d of annotations) {
    if (!PDFJS_REF_ID.test(d.id ?? "")) continue;
    const annot = recordToAnnot({...pdfjsRecord(d, byId), id: `imp-p${pageIndex}-${d.id}`});
    if (!annot) continue;
    annots.push(annot);
    strip.add(d.id);
    if (d.popupRef) strip.add(d.popupRef);
  }
  return {annots, strip};
}

/**
 * Query (parses the bytes). Removes annotations, given by pdf.js id per page, from a PDF (with the /Popup each owns).
 * pdf.js ids "12R" / "12R3" are matched against pdf-lib refs (object 12, generation 0 / 3).
 *
 * @param {Uint8Array} bytes - PDF file
 * @param {Map<number, Set<string>>|Object<number, Iterable<string>>} stripByPage - page index -> pdf.js ids
 * @returns {Promise<Uint8Array>} the new file (the same bytes when nothing was removed)
 *
 * @example // await stripAnnots(bytes, new Map([[0, new Set(["12R", "13R"])]]))
 */
export async function stripAnnots(bytes, stripByPage) {
  const doc = await PDFDocument.load(bytes, {updateMetadata: false});
  const entries = stripByPage instanceof Map ? [...stripByPage] : Object.entries(stripByPage);
  const pages = doc.getPages();
  let removed = 0;
  for (const [index, ids] of entries) {
    const page = pages[+index];
    if (!page) throw new Error(`stripAnnots: page ${index} does not exist (the file has ${pages.length} pages)`);
    const wanted = new Set(ids);
    removed += stripFromPage(doc, page, entry => entry instanceof PDFRef && wanted.has(pdfjsId(entry)));
  }
  return removed ? doc.save({updateFieldAppearances: false}) : bytes;
}
