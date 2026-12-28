/**
 * Export: artboards to SVG, PNG and PDF files, named `<document>-<artboard>.<ext>`. One file downloads as it is; several
 * are bundled into one `.zip`. Every format is drawn from the same SVG the canvas uses (svgout.docToSvg).
 */
import {docToSvg} from "../doc/svgout.js";
import {measureText} from "../doc/fonts.js";
import {nodeBox, boxesOverlap, isEmptyBox} from "../doc/geom.js";
import {embeddedFontCss, exportPng} from "./png.js";
import {exportPdf} from "./pdf.js";
import {zipFiles} from "./zip.js";
import {downloadBlob} from "./files.js";

export const FORMATS = [
  {id: "svg", label: "SVG", icon: "mdi:svg", ext: "svg"},
  {id: "png", label: "PNG", icon: "mdi:file-png-box", ext: "png"},
  {id: "pdf", label: "PDF", icon: "mdi:file-pdf-box", ext: "pdf"},
];
export const SCALES = [1, 2, 3, 4];

/**
 * Pure function. A file name made safe: characters that no common file system accepts (\ / : * ? " < > | and control
 * characters; the limit is the operating systems', not ours) become "_", and trailing dots and spaces (Windows) go.
 *
 * Examples:
 *     >>> safeFileName('Logo: "final"/v2.')
 *     "Logo_ _final__v2"
 *     >>> safeFileName("")
 *     "Untitled"
 */
export function safeFileName(name) {
  const cleaned = String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/[. ]+$/, "").trim();
  return cleaned || "Untitled";
}

/**
 * Pure function. The pixel size of an artboard at a scale, as a PNG gets it (rounded up so no edge is cut).
 *
 * Examples:
 *     >>> pixelSize({w: 1280, h: 800}, 2)
 *     {w: 2560, h: 1600}
 *     >>> pixelSize({w: 100.5, h: 50}, 1)
 *     {w: 101, h: 50}
 */
export const pixelSize = (board, scale) => ({w: Math.ceil(board.w * scale), h: Math.ceil(board.h * scale)});

/**
 * Pure function. The files an export makes, in order (artboard by artboard, formats in FORMATS order), each with a
 * unique name: a repeated name gets " 2", " 3" before its extension.
 *
 * Args:
 *     docName (string): the document's name (no extension)
 *     boards (Artboard[])
 *     formats (string[]): format ids
 *
 * Returns:
 *     {board: Artboard, format: object, name: string}[]
 *
 * Examples:
 *     >>> plannedFiles("Doc", [{name: "A"}, {name: "A"}], ["svg"]).map(f => f.name)
 *     ["Doc-A.svg", "Doc-A 2.svg"]
 *     >>> plannedFiles("Doc", [{name: "A"}], ["svg", "pdf"]).map(f => f.name)
 *     ["Doc-A.svg", "Doc-A.pdf"]
 */
export function plannedFiles(docName, boards, formats) {
  const used = new Set();
  const plan = [];
  for (const board of boards) {
    for (const format of FORMATS.filter(f => formats.includes(f.id))) {
      const base = safeFileName(`${docName}-${board.name}`);
      let name = `${base}.${format.ext}`;
      for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}.${format.ext}`;  // case-insensitive: macOS and Windows file systems are
      used.add(name.toLowerCase());
      plan.push({board, format, name});
    }
  }
  return plan;
}

/**
 * Query (text boxes read font metrics). The document cut down to the visible nodes that overlap an artboard (the nodes
 * docToSvg draws), so an SVG embeds only the fonts that artboard uses.
 *
 * Examples:
 *     >>> // artboardContent(doc, doc.artboards[0]).layers[0].children.length ≤ doc.layers[0].children.length
 */
function artboardContent(doc, board) {
  const area = {x1: board.x, y1: board.y, x2: board.x + board.w, y2: board.y + board.h};
  /** Query (reads font metrics). Whether a node is visible and overlaps the artboard. */
  const drawn = n => { const box = nodeBox(n, measureText); return n.visible !== false && (isEmptyBox(box) || boxesOverlap(box, area)); };  // as svgout.docToSvg decides
  return {...doc, layers: doc.layers.filter(l => l.visible !== false).map(l => ({...l, children: l.children.filter(drawn)}))};
}

/**
 * Query (fetches font files for SVG and PNG, loads jsPDF for PDF). One artboard in one format.
 *
 * Args:
 *     doc (Document)
 *     board (Artboard)
 *     formatId (string): "svg" | "png" | "pdf"
 *     opts ({scale: number, transparent: boolean}): scale applies to PNG only
 *
 * Returns:
 *     Promise<Blob>
 */
export async function renderFile(doc, board, formatId, {scale, transparent}) {
  if (formatId === "png") return exportPng(doc, board, {scale, transparent});
  if (formatId === "pdf") return exportPdf(doc, board, {transparent});
  if (formatId === "svg") return new Blob([docToSvg(doc, board, {fontCss: await embeddedFontCss(artboardContent(doc, board)), transparent})], {type: "image/svg+xml"});
  throw new Error(`Unknown export format "${formatId}".`);
}

/**
 * Command (renders, then starts one download). Exports the artboards in the formats. A single file downloads as it is;
 * several become one `<docName>.zip`. Stops early, with nothing downloaded, when `isCancelled()` turns true.
 *
 * Args:
 *     doc (Document)
 *     docName (string): the document's name, without extension
 *     boards (Artboard[])
 *     opts ({formats: string[], scale: number, transparent: boolean})
 *     progress ({onProgress?: (done, total, name) => void, isCancelled?: () => boolean})
 *
 * Returns:
 *     Promise<string | null> the downloaded file's name, or null when cancelled
 */
export async function exportArtboards(doc, docName, boards, opts, {onProgress = () => {}, isCancelled = () => false} = {}) {
  const plan = plannedFiles(docName, boards, opts.formats);
  if (!plan.length) throw new Error("Nothing to export: choose at least one artboard and one format.");
  const files = [];
  for (const [i, {board, format, name}] of plan.entries()) {
    onProgress(i, plan.length, name);
    files.push({name, blob: await renderFile(doc, board, format.id, opts)});
    if (isCancelled()) return null;
  }
  const result = files.length === 1 ? files[0] : {name: `${safeFileName(docName)}.zip`, blob: await zipFiles(files)};
  downloadBlob(result.blob, result.name);
  return result.name;
}
