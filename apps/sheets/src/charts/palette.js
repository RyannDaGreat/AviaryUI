/**
 * Chart series colours. The dataviz skill's validated categorical palette: eight hues in a fixed order (the order is what
 * keeps neighbours apart under colour blindness), with a light and a dark step of each hue. Checked with the skill's
 * validate_palette.js against the app's panel colours (light #eef2f7..#ffffff, dark #151a23..#2c231d): every check passes in
 * dark mode; in light mode orange, aqua, yellow and magenta sit below 3:1 on the panel, so charts keep the legend and the
 * tooltip (the sheet itself is the table view).
 */

const LIGHT = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const DARK = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

/**
 * Pure function. The eight series colours for a colour mode, in their fixed order (blue, orange, aqua, yellow, magenta,
 * green, violet, red). Series n takes slot n; never reorder or cycle them by rank.
 *
 * @param {'light'|'dark'} mode
 * @returns {string[]} "#rrggbb" colours
 *
 * @example chartPalette("light")[0] // "#257de0"
 * @example chartPalette("dark").length // 8
 */
export const chartPalette = mode => [...(mode === "dark" ? DARK : LIGHT)];

/**
 * Pure function. A "#rrggbb" (or "#rgb") colour with an alpha, as CSS rgba().
 *
 * @param {string} hex
 * @param {number} alpha - 0..1
 * @returns {string}
 *
 * @example withAlpha("#257de0", 0.12) // "rgba(37, 125, 224, 0.12)"
 * @example withAlpha("#fff", 1) // "rgba(255, 255, 255, 1)"
 */
export function withAlpha(hex, alpha) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Pure function. The colour a fraction t of the way from colour a to colour b, as "#rrggbb".
 *
 * @param {string} a - "#rrggbb" or "#rgb"
 * @param {string} b
 * @param {number} t - 0 gives a, 1 gives b
 * @returns {string}
 *
 * @example mixHex("#000000", "#ffffff", 0.5) // "#808080"
 * @example mixHex("#b2bed0", "#eef2f7", 0.5) // "#d0d8e4"
 */
export function mixHex(a, b, t) {
  const [ca, cb] = [rgb(a), rgb(b)];
  return "#" + ca.map((v, i) => Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. The red, green and blue (0..255) of a "#rrggbb" or "#rgb" colour; throws on anything else.
 *
 * @param {string} hex
 * @returns {number[]}
 *
 * @example rgb("#257de0") // [37, 125, 224]
 * @example rgb("#fff") // [255, 255, 255]
 */
export function rgb(hex) {
  const digits = hex.trim().replace("#", "");
  const full = digits.length === 3 ? [...digits].map(d => d + d).join("") : digits;
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`Chart colours must be #rrggbb, got: ${hex}`);
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
}
