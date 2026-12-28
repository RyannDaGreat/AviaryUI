/**
 * Colour conversions for the colour picker. rgb channels are 0..255 integers, hsv is h in [0, 360), s and v in [0, 1].
 */

/**
 * Pure function. Parse what a person types as a hex colour: "#abc", "abc", "#aabbcc", "AABBCC".
 *
 * @param {string} text
 * @returns {string|null} "#rrggbb" in lower case, or null when it is not a hex colour
 *
 * @example normalizeHex("F80") // "#ff8800"
 * @example normalizeHex(" #12abEF ") // "#12abef"
 * @example normalizeHex("blue") // null
 */
export function normalizeHex(text) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join("") : m[1];
  return `#${h.toLowerCase()}`;
}

/**
 * Pure function. "#rrggbb" to [r, g, b].
 *
 * @param {string} hex
 * @returns {number[]}
 *
 * @example hexToRgb("#ff8000") // [255, 128, 0]
 */
export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}

/**
 * Pure function. [r, g, b] to "#rrggbb" (channels rounded and clamped).
 *
 * @param {number[]} rgb
 * @returns {string}
 *
 * @example rgbToHex([255, 128, 0]) // "#ff8000"
 * @example rgbToHex([300, -4, 12.6]) // "#ff000d"
 */
export function rgbToHex(rgb) {
  return "#" + rgb.map(c => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. [r, g, b] to [h, s, v]. Grey has hue 0.
 *
 * @param {number[]} rgb
 * @returns {number[]}
 *
 * @example rgbToHsv([255, 0, 0]) // [0, 1, 1]
 * @example rgbToHsv([0, 128, 128]).map(x => +x.toFixed(3)) // [180, 1, 0.502]
 */
export function rgbToHsv([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

/**
 * Pure function. [h, s, v] to [r, g, b] (0..255, unrounded).
 *
 * @param {number[]} hsv
 * @returns {number[]}
 *
 * @example hsvToRgb([120, 1, 1]) // [0, 255, 0]
 * @example hsvToRgb([0, 0, 0.5]) // [127.5, 127.5, 127.5]
 */
export function hsvToRgb([h, s, v]) {
  const f = n => {
    const k = (n + h / 60) % 6;
    return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return [f(5), f(3), f(1)];
}

/**
 * Pure function. Relative luminance of an sRGB hex colour (WCAG), for choosing a readable mark on a swatch.
 *
 * @param {string} hex
 * @returns {number} 0 (black) .. 1 (white)
 *
 * @example luminance("#ffffff") // 1
 * @example luminance("#000000") // 0
 */
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(c => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
