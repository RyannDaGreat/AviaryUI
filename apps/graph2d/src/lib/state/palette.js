/**
 * Curve colours. Six saturated inks that stay distinct on light paper and, lifted by `inkForMode`, on dark paper.
 * New rows take the next colour in order, like a pen cup.
 */
export const PALETTE = [
  {name: 'Red', hex: '#c74440'},
  {name: 'Blue', hex: '#2d70b3'},
  {name: 'Green', hex: '#388c46'},
  {name: 'Purple', hex: '#6042a6'},
  {name: 'Orange', hex: '#fa7e19'},
  {name: 'Ink', hex: '#1f2430'},
  {name: 'Teal', hex: '#1d8a8a'},
  {name: 'Magenta', hex: '#b8337a'},
];

const DARK_LIFT = 0.32;  // share of white mixed into an ink on dark paper: keeps hue, reaches ~4.5:1 contrast on the darkest panels
const INK_LUMA_LIMIT = 0.18;  // inks darker than this (the near-black Ink) turn into the theme's text colour on dark paper

/**
 * Pure function. Parses a #rrggbb colour into [r, g, b] (0–255).
 *
 * @param {string} hex
 * @returns {number[]}
 * @example hexToRgb('#c74440') // [199, 68, 64]
 */
export function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * Pure function. Formats [r, g, b] (0–255, rounded) as #rrggbb.
 *
 * @param {number[]} rgb
 * @returns {string}
 * @example rgbToHex([199, 68, 64]) // '#c74440'
 */
export function rgbToHex(rgb) {
  return '#' + rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('');
}

/**
 * Pure function. Relative luminance (0–1) of a #rrggbb colour, sRGB-weighted without gamma (good enough to rank inks).
 *
 * @param {string} hex
 * @returns {number}
 * @example luma('#ffffff') // 1
 * @example luma('#000000') // 0
 */
export function luma(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Pure function. The colour to draw an ink with in the given mode: unchanged on light paper; on dark paper lifted
 * toward white, and a near-black ink becomes the theme's text colour.
 *
 * @param {string} hex - the stored ink
 * @param {boolean} dark - dark mode
 * @param {string} textColor - the theme's text colour, used for near-black inks in dark mode
 * @returns {string}
 * @example inkForMode('#c74440', false, '#eee') // '#c74440'
 * @example inkForMode('#1f2430', true, '#e4e8f0') // '#e4e8f0'
 * @example inkForMode('#2d70b3', true, '#eee') // '#709ecb'
 */
export function inkForMode(hex, dark, textColor) {
  if (!dark) return hex;
  if (luma(hex) < INK_LUMA_LIMIT) return textColor;
  return rgbToHex(hexToRgb(hex).map(c => c + (255 - c) * DARK_LIFT));
}

/**
 * Pure function. The palette colour that follows the colours already used, so new rows rotate through the inks.
 *
 * @param {number} count - how many coloured rows exist
 * @returns {string}
 * @example nextColor(0) // '#c74440'
 * @example nextColor(9) // '#2d70b3'
 */
export function nextColor(count) {
  const ROTATION = 6;  // the first six inks rotate; Teal and Magenta are picked by hand only
  return PALETTE[count % ROTATION].hex;
}
