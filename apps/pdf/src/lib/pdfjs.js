/**
 * pdf.js set-up for Penguin PDF: the bundled worker, the bundled data folders (public/pdfjs/), loading and rendering.
 */
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export const {AnnotationMode, AnnotationType, TextLayer, Util, PixelsPerInch, RenderingCancelledException} = pdfjs;
export const CSS_UNITS = PixelsPerInch.PDF_TO_CSS_UNITS;  // CSS px per PDF point at 100% (96 / 72): "100%" means print size on screen

/**
 * Query. The absolute URL of a folder the site ships (relative to the page), as pdf.js needs for its data files.
 *
 * @param {string} folder - Folder under public/, ending in "/"
 * @returns {string}
 *
 * @example assetUrl("pdfjs/cmaps/") // "https://host/repo/pdf/pdfjs/cmaps/"
 */
export const assetUrl = folder => new URL(folder, document.baseURI).href;

/**
 * Command. Open a PDF from bytes with pdf.js. pdf.js takes ownership of the buffer it is given, so it gets a copy and the
 * caller keeps its bytes.
 *
 * @param {Uint8Array} bytes - PDF file
 * @param {string} [password] - For an encrypted file
 * @returns {Promise<import("pdfjs-dist").PDFDocumentProxy>}
 */
export function loadPdf(bytes, password) {
  return pdfjs.getDocument({
    data: bytes.slice(),
    password,
    cMapUrl: assetUrl("pdfjs/cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: assetUrl("pdfjs/standard_fonts/"),
    wasmUrl: assetUrl("pdfjs/wasm/"),
    iccUrl: assetUrl("pdfjs/iccs/"),
    isEvalSupported: false,  // no eval of font programs: a static site has no reason to allow it
  }).promise;
}

/**
 * Command. Release a document opened with loadPdf (its worker memory and pages). pdf.js 6 puts destroy on the loading task.
 *
 * @param {import("pdfjs-dist").PDFDocumentProxy} pdf
 * @returns {Promise<void>}
 */
export const closePdf = pdf => pdf.loadingTask.destroy();

export const PasswordException = pdfjs.PasswordException;

/**
 * Pure function. The pdf.js viewport of a page at a scale, with an extra clockwise rotation added to the page's own.
 *
 * @param {object} page - PDFPageProxy
 * @param {number} scale - Device px per PDF point
 * @param {number} rotate - Extra degrees (multiple of 90)
 * @returns {object} PageViewport
 *
 * @example // viewportOf(page, CSS_UNITS, 90).width === page height in pt × 4/3
 */
export const viewportOf = (page, scale, rotate) => page.getViewport({scale, rotation: (page.rotate + rotate) % 360});
