/**
 * New PDFs made in the browser: a blank page, a picture as a page. Each result is a whole PDF file, read back through
 * readSource like any other, so inserted pages are ordinary pages of an ordinary source.
 */
import {PDFDocument} from "pdf-lib";

export const BLANK_SIZE = [612, 792];  // points: US Letter, the page a new blank sheet gets (the page the user is on gives its own size instead, when there is one)
const FIT_LONG_SIDE = 792;  // points: a picture's page is as large as fits this long side, so a photo prints at a normal size
const NATIVE_IMAGE = new Set(["image/png", "image/jpeg"]);

/**
 * Command (builds a PDF). A PDF with one blank page.
 *
 * @param {number[]} [size] - [width, height] in points
 * @returns {Promise<Uint8Array>}
 */
export async function blankPdf(size = BLANK_SIZE) {
  const doc = await PDFDocument.create({updateMetadata: false});
  doc.addPage(size);
  return doc.save();
}

/**
 * Pure function. The page size for a picture: its own shape, fitted to FIT_LONG_SIDE points on the long side.
 *
 * @param {number} width - Picture width in pixels
 * @param {number} height - Picture height in pixels
 * @returns {number[]} [width, height] in points
 *
 * @example fitPageSize(1000, 500) // [792, 396]
 * @example fitPageSize(300, 600) // [396, 792]
 */
export function fitPageSize(width, height) {
  const scale = FIT_LONG_SIDE / Math.max(width, height);
  return [Math.round(width * scale), Math.round(height * scale)];
}

/**
 * Command (decodes in a canvas). A picture as PNG bytes, for formats pdf-lib cannot embed (WebP, GIF, BMP).
 *
 * @param {Uint8Array} bytes - Image file
 * @param {string} type - Media type
 * @returns {Promise<Uint8Array>}
 */
async function toPng(bytes, type) {
  const bitmap = await createImageBitmap(new Blob([bytes], {type}));
  const canvas = Object.assign(document.createElement("canvas"), {width: bitmap.width, height: bitmap.height});
  canvas.getContext("2d").drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Command (builds a PDF). A PDF with one page showing a picture, edge to edge.
 *
 * @param {Uint8Array} bytes - Image file (PNG, JPEG, or anything the browser decodes)
 * @param {string} type - Media type ("image/png", "image/jpeg", ...)
 * @returns {Promise<Uint8Array>}
 */
export async function imagePdf(bytes, type) {
  const doc = await PDFDocument.create({updateMetadata: false});
  const image = NATIVE_IMAGE.has(type)
    ? await (type === "image/png" ? doc.embedPng(bytes) : doc.embedJpg(bytes))
    : await doc.embedPng(await toPng(bytes, type));
  const [width, height] = fitPageSize(image.width, image.height);
  doc.addPage([width, height]).drawImage(image, {x: 0, y: 0, width, height});
  return doc.save();
}
