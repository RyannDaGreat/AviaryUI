/*
  Colours and fill patterns for Doodle: the period 28-colour palette, the one-bit 8 x 8 patterns of the Pebble pattern
  box, and colour conversions (hex, RGB, HSV for the Edit Colors field, HSL for its number fields).
  Colours inside Doodle are RGBA arrays [r, g, b, a] (0-255), the way pixels are stored.
*/

/** The period 28-colour palette, two rows of 14 (top row dark, bottom row light). */
export const PALETTE = [
  "#000000", "#808080", "#800000", "#808000", "#008000", "#008080", "#000080",
  "#800080", "#808040", "#004040", "#0080ff", "#004080", "#8000ff", "#804000",
  "#ffffff", "#c0c0c0", "#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff",
  "#ff00ff", "#ffff80", "#00ff80", "#80ffff", "#8080ff", "#ff0080", "#ff8040",
];

/**
 * One-bit 8 x 8 fill patterns for the pattern box: 64 "0"/"1" characters, row by row; "1" paints the foreground
 * colour, "0" the background colour. The first is solid (plain foreground). All drawn for Doodle.
 */
export const PATTERNS = [
  {name: "Solid", bits: "1".repeat(64)},
  {name: "Dark grey", bits: "1110111010111011111011101011101111101110101110111110111010111011"},
  {name: "Grey", bits: "10101010010101011010101001010101".repeat(2)},
  {name: "Light grey", bits: "1000100000100010100010000010001010001000001000101000100000100010"},
  {name: "Sparse", bits: "1000000000000000000010000000000010000000000000000000100000000000"},
  {name: "White", bits: "0".repeat(64)},
  {name: "Rows", bits: "1111111100000000".repeat(4)},
  {name: "Columns", bits: "10001000".repeat(8)},
  {name: "Rising", bits: "0000000100000010000001000000100000010000001000000100000010000000"},
  {name: "Falling", bits: "1000000001000000001000000001000000001000000001000000001000000001"},
  {name: "Grid", bits: "1111111110001000100010001000100011111111100010001000100010001000"},
  {name: "Checks", bits: "11110000".repeat(4) + "00001111".repeat(4)},
  {name: "Bricks", bits: "1111111110000000100000001000000011111111000010000000100000001000"},
  {name: "Waves", bits: "0000000000011000001001001100001100000000000110000010010011000011"},
  {name: "Scales", bits: "1000000101000010001111000000000000011000001001001100001100000000"},
  {name: "Weave", bits: "1100000001100000001100011001100000001100000001101000001111000001"},
  {name: "Snow", bits: "0000000000100000011100000010000000000000000000100000011100000010"},
  {name: "Diamonds", bits: "0001000000101000010001001000001001000100001010000001000000000000"},
  {name: "Hatch", bits: "1000000101000010001001000001100000011000001001000100001010000001"},
  {name: "Dots", bits: "0000000001100000011000000000000000000000000001100000011000000000"},
];

/**
 * Pure function. Parses "#rrggbb" into an opaque RGBA array.
 *
 * Examples:
 *   hexToRgba("#ff8040") // [255, 128, 64, 255]
 *   hexToRgba("#000000") // [0, 0, 0, 255]
 */
export function hexToRgba(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Not a #rrggbb colour: ${hex}`);
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255];
}

/**
 * Pure function. RGB(A) array to "#rrggbb" (alpha ignored).
 *
 * Examples:
 *   rgbaToHex([255, 128, 64, 255]) // "#ff8040"
 *   rgbaToHex([0, 0, 0])           // "#000000"
 */
export function rgbaToHex([r, g, b]) {
  return "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. RGB (0-255) to HSV: hue 0-360, saturation and value 0-1.
 *
 * Examples:
 *   rgbToHsv([255, 0, 0])     // [0, 1, 1]
 *   rgbToHsv([0, 128, 128])   // [180, 1, 0.5019607843137255]
 *   rgbToHsv([128, 128, 128]) // [0, 0, 0.5019607843137255]
 */
export function rgbToHsv([r, g, b]) {
  const [R, G, B] = [r / 255, g / 255, b / 255], max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min;
  return [hueOf(R, G, B, max, d), max === 0 ? 0 : d / max, max];
}

/**
 * Pure function. HSV (hue 0-360, saturation and value 0-1) to rounded RGB (0-255).
 *
 * Examples:
 *   hsvToRgb([0, 1, 1])     // [255, 0, 0]
 *   hsvToRgb([240, 0.5, 1]) // [128, 128, 255]
 *   hsvToRgb([0, 0, 0.5])   // [128, 128, 128]
 */
export function hsvToRgb([h, s, v]) {
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)].map(x => Math.round(x * 255));
}

/**
 * Pure function. RGB (0-255) to HSL in the period dialog's units: hue 0-239, saturation and luminance 0-240.
 *
 * Examples:
 *   rgbToHsl([255, 0, 0])     // [0, 240, 120]
 *   rgbToHsl([0, 0, 255])     // [160, 240, 120]
 *   rgbToHsl([255, 255, 255]) // [0, 0, 240]
 */
export function rgbToHsl([r, g, b]) {
  const [R, G, B] = [r / 255, g / 255, b / 255], max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min;
  const l = (max + min) / 2, s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return [Math.round(hueOf(R, G, B, max, d) / 360 * HSL_HUE_STEPS) % HSL_HUE_STEPS, Math.round(s * HSL_SCALE), Math.round(l * HSL_SCALE)];
}

export const HSL_HUE_STEPS = 240;  // the period colour dialog counts hue 0-239
export const HSL_SCALE = 240;      // ... and saturation / luminance 0-240

/**
 * Pure function. HSL in the period dialog's units (hue 0-239, saturation and luminance 0-240) to RGB (0-255).
 *
 * Examples:
 *   hslToRgb([0, 240, 120])   // [255, 0, 0]
 *   hslToRgb([160, 240, 120]) // [0, 0, 255]
 *   hslToRgb([0, 0, 240])     // [255, 255, 255]
 */
export function hslToRgb([h, s, l]) {
  const H = h / HSL_HUE_STEPS * 360, S = s / HSL_SCALE, L = l / HSL_SCALE;
  const a = S * Math.min(L, 1 - L);
  const f = n => { const k = (n + H / 30) % 12; return L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)].map(x => Math.round(x * 255));
}

/**
 * Pure function. Hue in degrees (0-360) of an RGB colour in 0-1 with its max and (max - min) precomputed.
 *
 * Examples:
 *   hueOf(0, 1, 0, 1, 1) // 120
 *   hueOf(0.5, 0.5, 0.5, 0.5, 0) // 0
 */
function hueOf(R, G, B, max, d) {
  if (d === 0) return 0;
  const h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return (h * 60 + 360) % 360;
}

/**
 * Pure function. A pattern's bits string as a Uint8Array of 64 zeros and ones.
 *
 * Examples:
 *   patternBits("10".repeat(32))[0] // 1
 *   patternBits("10".repeat(32))[1] // 0
 */
export function patternBits(bits) {
  if (bits.length !== 64 || /[^01]/.test(bits)) throw new Error(`A pattern needs 64 zeros and ones, got "${bits}"`);
  return Uint8Array.from(bits, ch => +ch);
}

/**
 * Pure function. True if a pattern paints every pixel in the foreground colour (so it acts as a plain colour).
 *
 * Examples:
 *   isSolid(PATTERNS[0].bits) // true
 *   isSolid(PATTERNS[2].bits) // false
 */
export function isSolid(bits) {
  return !bits.includes("0");
}

/**
 * Pure function. A CSS url() of an SVG tile showing a pattern (8 x 8 bits, `fg` on `bg`), for pattern swatches.
 *
 * Examples:
 *   patternUrl("1".repeat(64), "#000000", "#ffffff").startsWith('url("data:image/svg+xml,') // true
 */
export function patternUrl(bits, fg, bg) {
  let d = "";
  for (let i = 0; i < 64; i++) if (bits[i] === "1") d += `M${i % 8} ${Math.floor(i / 8)}h1v1h-1z`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" shape-rendering="crispEdges"><rect width="8" height="8" fill="${bg}"/><path fill="${fg}" d="${d}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
