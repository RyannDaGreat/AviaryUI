// Renders procedural scenes to JPEG and embeds them, logging how long each takes.
import { renderScene, encodeJpeg, mix, hexToRgb, smoothstep } from './raster.mjs';

const JPEG_QUALITY = 82; // visually clean on gradients while keeping each photo in the low hundreds of KB
const jpegCache = new Map(); // encoded JPEGs by render settings, so a scene used by several documents renders once

/**
 * Command. Renders a scene and embeds it as a JPEG in the document (logs timing and size).
 * The encoded JPEG is cached by (label, size, seed, supersample, quality), so the label must name the
 * scene and its wrap uniquely: two different pictures must never share a label.
 *
 * @param {import('pdf-lib').PDFDocument} doc
 * @param {string} label - Name used in the log
 * @param {(aspect: number, seed: number) => Function} makeScene
 * @param {{width: number, height: number, seed: number, supersample?: number, quality?: number, wrap?: (scene: Function) => Function}} o
 *   wrap lets a caller post-process the scene (for example fade it into a page colour).
 * @returns {Promise<import('pdf-lib').PDFImage>}
 */
export async function embedScene(doc, label, makeScene, { width, height, seed, supersample = 1, quality = JPEG_QUALITY, wrap = (s) => s }) {
  const t0 = Date.now();
  const key = `${label}|${width}x${height}|${seed}|${supersample}|${quality}`;
  const cached = jpegCache.get(key);
  const jpg = cached ?? encodeJpeg(renderScene(width, height, wrap(makeScene(width / height, seed)), { supersample, seed }), quality);
  jpegCache.set(key, jpg);
  console.log(`  image ${label}: ${width}x${height}, ${(jpg.length / 1024).toFixed(0)} KB, ${Date.now() - t0} ms${cached ? ' (cached)' : ''}`);
  return doc.embedJpg(jpg);
}

/**
 * Pure function. Wraps a scene so its lower part fades into a flat colour (for text over photos).
 *
 * @param {string} colour - "#rrggbb"
 * @param {number} from - y (0 top .. 1 bottom) where the fade starts
 * @param {number} to - y where the colour is solid
 * @returns {(scene: Function) => Function}
 *
 * @example fadeBottom('#000000', 0.5, 1)(() => [1, 1, 1])(0, 1) // [0, 0, 0]
 */
export function fadeBottom(colour, from, to) {
  const c = hexToRgb(colour);
  return (scene) => (x, y, aspect) => (y < from ? scene(x, y, aspect) : mix(scene(x, y, aspect), c, smoothstep(from, to, y)));
}

/**
 * Pure function. Wraps a scene so the whole picture is mixed toward a flat colour (a uniform dimming, for text over busy art).
 *
 * @param {string} colour - "#rrggbb"
 * @param {number} amount - 0 keeps the scene, 1 gives the flat colour
 * @returns {(scene: Function) => Function}
 *
 * @example dimAll('#000000', 0.5)(() => [1, 1, 1])(0, 0) // [0.5, 0.5, 0.5]
 */
export function dimAll(colour, amount) {
  const c = hexToRgb(colour);
  return (scene) => (x, y, aspect) => mix(scene(x, y, aspect), c, amount);
}
