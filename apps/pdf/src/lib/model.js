/**
 * The Penguin PDF document model: the one contract between the viewer, the editors, the importer and the writer.
 *
 * A document (one open tab) is:
 *   sources : Map<srcId, Source>      every PDF file the document draws pages from (append-only, never in undo history)
 *   state   : DocState                 the editable part; each edit makes a new DocState (immutable), undo restores an old one
 *
 * Source  = {id, name, bytes: Uint8Array, pdf: PDFDocumentProxy (pdf.js), fields: FieldInfo[]}
 *           `bytes` are the file with the importable markup annotations removed (they live in DocState instead).
 *
 * DocState = {
 *   pages: Page[],                      the document's pages in order
 *   forms: {[srcId]: {[fieldName]: FieldValue}},   AcroForm values the user set (absent: the file's own value)
 *   info:  {title, author, subject, keywords},     document properties written on save
 * }
 * Page  = {key: string (unique in the document), src: srcId, index: page index in the source (0-based),
 *          rotate: extra clockwise rotation in degrees (0, 90, 180, 270) added to the source page's own /Rotate,
 *          annots: Annot[]}
 *
 * Coordinates: every annotation geometry is in the source page's PDF user space, unrotated, in points, origin at the
 * bottom-left of the page's view box (as in the PDF file), y up. So annotations never change when the page or the view
 * rotates; the viewer maps them with the pdf.js viewport transform.
 *
 * Colours are [r, g, b] with each channel in 0..1 (PDF DeviceRGB).
 *
 * Annot (common fields): {id, type, color, opacity (0..1), contents (comment text, may be ''), author, modified (ISO string)}
 *   type 'highlight' | 'underline' | 'strikeout' : {quads: number[][]}  each quad [x1,y1, x2,y2, x3,y3, x4,y4] in the PDF
 *                                                  QuadPoints order: upper-left, upper-right, lower-left, lower-right
 *   type 'note'      : {x, y, open: boolean}      sticky note; (x, y) is the top-left of its icon; icon size NOTE_SIZE
 *   type 'freetext'  : {rect, text, fontSize, fill: Color|null}   text drawn in `color`; rect [x1, y1, x2, y2], x1<x2, y1<y2
 *   type 'ink'       : {paths: number[][], width}  each path [x0,y0, x1,y1, ...]
 *   type 'rect' | 'ellipse' : {rect, width, fill: Color|null}
 *   type 'line'      : {points: [x1, y1, x2, y2], width, arrow: boolean}   arrow head at (x2, y2)
 *   type 'stamp'     : {rect, label: string}       a framed uppercase word (APPROVED, DRAFT…) in `color`
 *
 * FieldValue: string (text field, combo box, radio group's export value, '' for none), boolean (check box),
 *             string[] (multi-select list box).
 * FieldInfo (from pdf.js widget annotations, read once on load): {id, name, page (0-based), rect, kind: 'text' | 'checkbox'
 *            | 'radio' | 'combo' | 'list' | 'button' | 'signature', options: [{value, label}], exportValue, multiline,
 *            maxLen, comb, align (0 left, 1 centre, 2 right), readOnly, required, fontSize (0 = auto), value: FieldValue}
 */

export const NOTE_SIZE = 20;  // sticky-note icon edge in points: the size viewers commonly draw a /Text annotation icon
export const ANNOT_TYPES = ["highlight", "underline", "strikeout", "note", "freetext", "ink", "rect", "ellipse", "line", "stamp"];
export const STAMPS = ["APPROVED", "REVIEWED", "DRAFT", "CONFIDENTIAL", "FINAL", "REJECTED", "VOID", "COPY"];

let counter = 0;

/**
 * Near-pure function (advances a module counter and reads the clock). A new id, unique in this browser session.
 *
 * @param {string} prefix - Readable prefix
 * @returns {string}
 *
 * @example newId("a") // "a-lq3k9x-1"
 */
export function newId(prefix) {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

/**
 * Pure function. The axis-aligned bounds [x1, y1, x2, y2] of an annotation in PDF user space, before any line width.
 *
 * @param {object} annot - Annot
 * @returns {number[]} [x1, y1, x2, y2] with x1 <= x2, y1 <= y2
 *
 * @example annotBounds({type: "rect", rect: [10, 20, 110, 70]}) // [10, 20, 110, 70]
 * @example annotBounds({type: "line", points: [50, 10, 0, 40]}) // [0, 10, 50, 40]
 * @example annotBounds({type: "note", x: 100, y: 700}) // [100, 680, 120, 700]
 * @example annotBounds({type: "highlight", quads: [[0, 20, 50, 20, 0, 10, 50, 10], [0, 8, 30, 8, 0, 0, 30, 0]]}) // [0, 0, 50, 20]
 */
export function annotBounds(annot) {
  if (annot.rect) return [...annot.rect];
  if (annot.type === "note") return [annot.x, annot.y - NOTE_SIZE, annot.x + NOTE_SIZE, annot.y];
  const flat = annot.quads ? annot.quads.flat() : annot.paths ? annot.paths.flat() : annot.points;
  const xs = flat.filter((_, i) => i % 2 === 0), ys = flat.filter((_, i) => i % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/**
 * Pure function. A copy of an annotation moved by (dx, dy) points.
 *
 * @param {object} annot - Annot
 * @param {number} dx - Points right
 * @param {number} dy - Points up
 * @returns {object} Annot
 *
 * @example translateAnnot({type: "rect", rect: [0, 0, 10, 10]}, 5, -5).rect // [5, -5, 15, 5]
 * @example translateAnnot({type: "line", points: [0, 0, 10, 10]}, 1, 2).points // [1, 2, 11, 12]
 */
export function translateAnnot(annot, dx, dy) {
  const shift = flat => flat.map((v, i) => v + (i % 2 ? dy : dx));
  const out = {...annot};
  if (annot.rect) out.rect = shift(annot.rect);
  if (annot.points) out.points = shift(annot.points);
  if (annot.paths) out.paths = annot.paths.map(shift);
  if (annot.quads) out.quads = annot.quads.map(shift);
  if (annot.type === "note") Object.assign(out, {x: annot.x + dx, y: annot.y + dy});
  return out;
}
