/**
 * Colour helpers. A pixel is one Uint32 in the byte order of ImageData on little-endian machines: 0xAABBGGRR, so a
 * Uint32Array over an ImageData buffer reads and writes whole pixels. 0 is fully transparent.
 */

export const TRANSPARENT = 0;

/**
 * Pure function. Pack 0..255 channels into one pixel (0xAABBGGRR).
 *
 * @param {number} r @param {number} g @param {number} b @param {number} [a=255]
 * @returns {number}
 *
 * @example pack(255, 0, 0) // 4278190335 (0xff0000ff: opaque red)
 * @example pack(0, 0, 0, 0) // 0
 */
export function pack(r, g, b, a = 255) {
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

/**
 * Pure function. Split a pixel into [r, g, b, a] channels.
 *
 * @param {number} c - 0xAABBGGRR
 * @returns {number[]}
 *
 * @example unpack(0xff0000ff) // [255, 0, 0, 255]
 */
export function unpack(c) {
  return [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24];
}

/**
 * Pure function. Parse "#rgb", "#rrggbb" or "#rrggbbaa" into a pixel. Throws on anything else.
 *
 * @param {string} hex
 * @returns {number}
 *
 * @example hexToPixel("#ff0000") // 0xff0000ff
 * @example hexToPixel("#00ff0080") // 0x8000ff00
 * @example hexToPixel("#fff") // 0xffffffff
 */
export function hexToPixel(hex) {
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = [...h].map(ch => ch + ch).join("");
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(h)) throw new Error(`Not a colour: "${hex}"`);
  const n = parseInt(h.slice(0, 6), 16);
  const a = h.length === 8 ? parseInt(h.slice(6), 16) : 255;
  return pack(n >> 16, (n >> 8) & 255, n & 255, a);
}

/**
 * Pure function. A pixel as "#rrggbb", or "#rrggbbaa" when it is not opaque.
 *
 * @param {number} c
 * @returns {string}
 *
 * @example pixelToHex(0xff0000ff) // "#ff0000"
 * @example pixelToHex(0x80ff0000) // "#0000ff80"
 */
export function pixelToHex(c) {
  const [r, g, b, a] = unpack(c);
  const two = v => v.toString(16).padStart(2, "0");
  return `#${two(r)}${two(g)}${two(b)}${a === 255 ? "" : two(a)}`;
}

/**
 * Pure function. Alpha-composite pixel `top` over pixel `bottom`, with an extra opacity 0..1 on top.
 *
 * @param {number} bottom @param {number} top @param {number} [opacity=1]
 * @returns {number}
 *
 * @example over(0xff0000ff, 0xffff0000) // 0xffff0000 (opaque blue covers red)
 * @example over(0xff0000ff, 0xffff0000, 0.5) // 0xff800080 (half blue over red; channels rounded)
 * @example over(0, 0x80ffffff) // 0x80ffffff
 */
export function over(bottom, top, opacity = 1) {
  const ta = ((top >>> 24) / 255) * opacity;
  if (ta >= 1) return top;
  if (ta <= 0) return bottom;
  const ba = (bottom >>> 24) / 255;
  const oa = ta + ba * (1 - ta);
  const mix = shift => Math.round((((top >>> shift) & 255) * ta + ((bottom >>> shift) & 255) * ba * (1 - ta)) / oa);
  return pack(mix(0), mix(8), mix(16), Math.round(oa * 255));
}

/**
 * Pure function. RGB (0..255) to HSV (h 0..360, s and v 0..1).
 *
 * @example rgbToHsv(255, 0, 0) // [0, 1, 1]
 * @example rgbToHsv(0, 128, 128) // [180, 1, 0.50196...]
 */
export function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}

/**
 * Pure function. HSV (h 0..360, s and v 0..1) to RGB (0..255, rounded).
 *
 * @example hsvToRgb(0, 1, 1) // [255, 0, 0]
 * @example hsvToRgb(120, 0.5, 0.5) // [64, 128, 64]
 */
export function hsvToRgb(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)].map(x => Math.round(x * 255));
}

/**
 * Pure function. Perceived lightness 0..1 of a pixel (Rec. 709 luma of the sRGB channels).
 *
 * @example luma(0xffffffff) // 1
 * @example luma(0xff0000ff) // 0.2126
 */
export function luma(c) {
  const [r, g, b] = unpack(c);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Pure function. OKLab [L, a, b] of a pixel: a perceptual space, so distances and blends look even.
 *
 * @example oklab(0xffffffff).map(v => +v.toFixed(3)) // [1, 0, 0]
 */
export function oklab(c) {
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = unpack(c).slice(0, 3).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/**
 * Pure function. Opaque pixel from OKLab [L, a, b] (out-of-gamut channels clipped).
 *
 * @example pixelToHex(fromOklab(oklab(0xff3366cc))) // "#cc6633"
 */
export function fromOklab([L, A, B]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const gam = v => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); };
  return pack(gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s));
}

/**
 * Pure function. A recent-colours list with a colour moved to the front (added when new), at most `max` long.
 *
 * @param {number[]} list - pixels, most recent first
 * @param {number} pixel
 * @param {number} max
 * @returns {number[]}
 *
 * @example pushRecent([1, 2, 3], 2, 5) // [2, 1, 3]
 * @example pushRecent([1, 2, 3], 9, 3) // [9, 1, 2]
 */
export function pushRecent(list, pixel, max) {
  return [pixel, ...list.filter(c => c !== pixel)].slice(0, max);
}
