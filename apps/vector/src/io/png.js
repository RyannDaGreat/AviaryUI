/**
 * Raster export: an artboard as a PNG blob or a thumbnail data URL. The SVG from svgout is drawn into an <img> and
 * then onto a canvas. An SVG drawn as an image cannot reach the page's fonts, so the fonts the document uses are
 * embedded in it as data: URIs (fetched once and cached).
 */
import {docToSvg} from "../doc/svgout.js";
import {FONTS, fontFaceCss, nearestFace} from "../doc/fonts.js";
import {walk} from "../doc/model.js";

// The browser's canvas limits: 32767 px on a side and 16384 x 16384 px in all (Chrome and Safari; Firefox allows more area).
// A bigger canvas silently stays blank, so we refuse it.
const MAX_CANVAS_SIDE = 32767;
const MAX_CANVAS_AREA = 16384 * 16384;
const dataUriCache = new Map();  // font face url → Promise<data: URI>

/**
 * Pure function. Base64 of bytes (chunked: String.fromCharCode cannot take a whole font file as arguments).
 *
 * Args:
 *     bytes (Uint8Array)
 *
 * Returns:
 *     string
 *
 * Examples:
 *     >>> base64(new Uint8Array([72, 105]))
 *     "SGk="
 */
export function base64(bytes) {
  const CHUNK = 0x8000;  // 32 K arguments per call stays far below every engine's argument limit
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(binary);
}

/**
 * Query (fetches the font file once, then cached). A font face url as a data: URI. Throws on an HTTP error.
 *
 * Examples:
 *     >>> // await faceDataUri(FONTS[0].faces[0].url) → "data:font/woff;base64,d09GRgAB…"
 */
export function faceDataUri(url) {
  if (!dataUriCache.has(url)) {
    dataUriCache.set(url, (async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Font file ${url} could not be fetched for embedding: HTTP ${response.status}`);
      return "data:font/woff;base64," + base64(new Uint8Array(await response.arrayBuffer()));
    })());
  }
  return dataUriCache.get(url);
}

/**
 * Pure function. The font face urls a document's text draws with (the bundled face nearest each text node's family,
 * weight and style).
 *
 * Examples:
 *     >>> // usedFaceUrls(doc) → Set {"/node_modules/@fontsource/inter/files/inter-latin-400-normal.woff", …}
 */
export function usedFaceUrls(document) {
  const urls = new Set();
  walk(document, n => { if (n.type === "text") urls.add(nearestFace(n.font, n.weight, n.italic).url); });
  return urls;
}

/**
 * Query (fetches font files). @font-face rules, with data: URI sources, for the faces a document uses ("" when it has
 * no text).
 *
 * Examples:
 *     >>> // await embeddedFontCss(doc) → "@font-face{font-family:'Inter';…src:url(\"data:font/woff;base64,…\")…}"
 */
export async function embeddedFontCss(document) {
  const urls = usedFaceUrls(document);
  const faces = FONTS.flatMap(f => f.faces).filter(face => urls.has(face.url));
  const uris = new Map(await Promise.all(faces.map(async face => [face.url, await faceDataUri(face.url)])));
  const SKIP = "\u0000skip";  // marks rules of unused faces so they can be dropped from fontFaceCss's full list
  return fontFaceCss(face => uris.get(face.url) ?? SKIP).split("\n").filter(rule => !rule.includes(SKIP)).join("\n");
}

/**
 * Command (creates an image and a canvas). Draws SVG markup into a new canvas of the given pixel size. Throws when the
 * size is beyond the browser's canvas limit or the SVG cannot be decoded.
 *
 * Args:
 *     svg (string): a standalone SVG document
 *     width, height (number): canvas size in pixels (rounded up)
 *
 * Returns:
 *     Promise<HTMLCanvasElement>
 *
 * Examples:
 *     >>> // (await svgToCanvas('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>', 4, 4)).width → 4
 */
export async function svgToCanvas(svg, width, height) {
  const w = Math.max(1, Math.ceil(width)), h = Math.max(1, Math.ceil(height));
  if (w > MAX_CANVAS_SIDE || h > MAX_CANVAS_SIDE || w * h > MAX_CANVAS_AREA) throw new Error(`Image of ${w} × ${h} px is larger than the browser's canvas limit (${MAX_CANVAS_SIDE} px per side, ${MAX_CANVAS_AREA} px in all); use a smaller scale.`);
  const url = URL.createObjectURL(new Blob([svg], {type: "image/svg+xml"}));
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(e => { throw new Error(`The browser could not draw the exported SVG (${e.message}).`); });
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Command (creates a canvas). An artboard drawn onto a canvas at `scale`, with its fonts embedded.
 *
 * Args:
 *     document (Document)
 *     artboard (Artboard)
 *     opts ({scale?: number, transparent?: boolean}): transparent leaves out the artboard background
 *
 * Returns:
 *     Promise<HTMLCanvasElement>
 */
export async function renderArtboard(document, artboard, {scale = 1, transparent = false} = {}) {
  const fontCss = await embeddedFontCss(document);
  const svg = docToSvg(document, artboard, {fontCss, scale, transparent, prefix: "png-"});
  return svgToCanvas(svg, artboard.w * scale, artboard.h * scale);
}

/**
 * Command (renders on a canvas). An artboard as a PNG.
 *
 * Args:
 *     document (Document)
 *     artboard (Artboard)
 *     opts ({scale?: number, transparent?: boolean}): scale 2 doubles the pixel size
 *
 * Returns:
 *     Promise<Blob> image/png
 *
 * Examples:
 *     >>> // (await exportPng(doc, doc.artboards[0], {scale: 2})).type → "image/png"
 */
export async function exportPng(document, artboard, opts = {}) {
  const canvas = await renderArtboard(document, artboard, opts);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error(`PNG encoding failed for a ${canvas.width} × ${canvas.height} px image (out of memory?).`);
  return blob;
}

/**
 * Command (renders on a canvas). A thumbnail of an artboard whose longer side is maxSize pixels.
 *
 * Args:
 *     document (Document)
 *     artboard (Artboard)
 *     maxSize (number): pixels
 *
 * Returns:
 *     Promise<string> a data:image/png URL
 *
 * Examples:
 *     >>> // (await renderThumbnail(doc, doc.artboards[0], 256)).startsWith("data:image/png") → true
 */
export async function renderThumbnail(document, artboard, maxSize) {
  const canvas = await renderArtboard(document, artboard, {scale: maxSize / Math.max(artboard.w, artboard.h)});
  return canvas.toDataURL("image/png");
}
