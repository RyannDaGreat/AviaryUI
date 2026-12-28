/**
 * Rendering pdf.js pages to canvases: whole pages up to a pixel budget, and the visible part of a page at full sharpness.
 */
import {AnnotationMode, RenderingCancelledException, viewportOf} from "./pdfjs.js";

export const MAX_CANVAS_PIXELS = 2 ** 24;  // 16.7 M pixels: the largest canvas area iOS Safari allows; bigger canvases render blank

/**
 * Pure function. The largest render scale not above `wanted` whose canvas stays within MAX_CANVAS_PIXELS.
 *
 * @param {number} widthPt - Page width at scale 1
 * @param {number} heightPt - Page height at scale 1
 * @param {number} wanted - Desired device px per point
 * @returns {number}
 *
 * @example cappedScale(612, 792, 2) // 2
 * @example Math.round(cappedScale(612, 792, 10) * 100) / 100 // 5.88
 */
export function cappedScale(widthPt, heightPt, wanted) {
  return Math.min(wanted, Math.sqrt(MAX_CANVAS_PIXELS / (widthPt * heightPt)));
}

/**
 * Command. Render a page (or a region of it) into a canvas. Resolves false when cancelled.
 *
 * @param {object} page - PDFPageProxy
 * @param {HTMLCanvasElement} canvas - Target; resized here
 * @param {{scale: number, rotate: number, region?: {x, y, w, h}, mode?: number, storage?: object}} options -
 *   scale in device px per point; rotate: extra degrees; region in device px of the full render; mode: pdf.js AnnotationMode
 * @returns {{promise: Promise<boolean>, cancel: () => void}}
 */
export function renderPage(page, canvas, {scale, rotate, region = null, mode = AnnotationMode.ENABLE_FORMS}) {
  const viewport = viewportOf(page, scale, rotate);
  const box = region ?? {x: 0, y: 0, w: viewport.width, h: viewport.height};
  const scratch = document.createElement("canvas");  // drawn off screen, then copied: the old picture stays until the new one is complete
  scratch.width = Math.max(1, Math.ceil(box.w));
  scratch.height = Math.max(1, Math.ceil(box.h));
  const task = page.render({canvas: scratch, viewport, annotationMode: mode, transform: region ? [1, 0, 0, 1, -box.x, -box.y] : undefined});
  const promise = task.promise.then(() => {
    canvas.width = scratch.width;
    canvas.height = scratch.height;
    canvas.getContext("2d").drawImage(scratch, 0, 0);
    return true;
  }, error => {
    if (error instanceof RenderingCancelledException) return false;
    throw error;
  });
  return {promise, cancel: () => task.cancel()};
}

/**
 * Command. Render a page small, for thumbnails and previews.
 *
 * @param {object} page - PDFPageProxy
 * @param {number} rotate - Extra degrees
 * @param {number} longSide - Device px of the longer side
 * @param {number} [mode] - AnnotationMode (default: everything the file draws, form values from storage included)
 * @returns {Promise<string>} Object URL of a PNG (the caller revokes it)
 */
export async function thumbnailUrl(page, rotate, longSide, mode = AnnotationMode.ENABLE_STORAGE) {
  const base = viewportOf(page, 1, rotate);
  const scale = longSide / Math.max(base.width, base.height);
  const canvas = document.createElement("canvas");
  await renderPage(page, canvas, {scale, rotate, mode}).promise;
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  return URL.createObjectURL(blob);
}
