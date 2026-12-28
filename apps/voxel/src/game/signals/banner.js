/**
 * Banner cloth: a base colour and a stack of pattern layers, each one dye colour over the cloth. Patterns are stepped pixel shapes (stripes, a
 * cross, a border, a diagonal, halves, checks): no curves. Pure functions only; decor.js draws the result on a canvas.
 */
import {CONCRETE_COLORS} from "./constants.js";

/** Cloth size in pixels: 10 x 14 sixteenths of a block, the size of the banner's cloth. */
export const CLOTH_W = 10, CLOTH_H = 14;
/** Colour of undyed cloth. */
export const PLAIN_CLOTH = "#e8e5de";

/** Colour of every dye key (the concrete colours are the dye colours). */
export const DYE_COLOR = Object.fromEntries(CONCRETE_COLORS.map(([key, , color]) => [key, color]));

/** Pattern shapes: name -> (x, y, w, h) => whether the layer covers the pixel. The order is the order dyes cycle through them. */
export const PATTERNS = {
  stripe_h: (x, y, w, h) => y >= h / 3 && y < 2 * h / 3,
  stripe_v: (x, y, w) => x >= w / 3 && x < 2 * w / 3,
  cross: (x, y, w, h) => PATTERNS.stripe_h(x, y, w, h) || PATTERNS.stripe_v(x, y, w, h),
  border: (x, y, w, h) => x === 0 || y === 0 || x === w - 1 || y === h - 1,
  chief: (x, y, w, h) => y < h / 3,
  diag: (x, y, w, h) => Math.abs(Math.floor(x * (h - 1) / (w - 1)) - y) <= 1,
  half: (x, y, w) => x < w / 2,
  checks: (x, y) => (Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0,
};
const PATTERN_NAMES = Object.keys(PATTERNS);

/**
 * Pure function. The pattern a dye adds as the n-th layer: they cycle through PATTERNS in order.
 *
 * @param {number} layerCount - layers already on the banner
 * @returns {string} pattern name
 *
 * @example patternFor(0) // "stripe_h"
 * @example patternFor(8) // "stripe_h"
 */
export const patternFor = layerCount => PATTERN_NAMES[layerCount % PATTERN_NAMES.length];

/**
 * Pure function. The pixel colours of a banner's cloth, row by row, top row first.
 *
 * @param {string|null} base - dye key of the base colour, or null for plain cloth
 * @param {Array<{p: string, c: string}>} layers - pattern name and dye key, bottom layer first
 * @param {number} [w] @param {number} [h] - size in pixels
 * @returns {string[]} w * h CSS colours
 *
 * @example bannerPixels(null, [], 2, 1) // ["#e8e5de", "#e8e5de"]
 * @example bannerPixels("red", [{p: "half", c: "blue"}], 4, 1) // ["#5a7cc0", "#5a7cc0", "#bf5a4e", "#bf5a4e"]
 */
export function bannerPixels(base, layers, w = CLOTH_W, h = CLOTH_H) {
  const out = Array(w * h).fill(base ? DYE_COLOR[base] : PLAIN_CLOTH);
  for (const {p, c} of layers) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (PATTERNS[p](x, y, w, h)) out[y * w + x] = DYE_COLOR[c];
  return out;
}
