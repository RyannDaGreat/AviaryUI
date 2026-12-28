const BYTE = 255;

/**
 * Pure function. "#rrggbb" as [r, g, b] in 0..1.
 *
 * @param {string} hex
 * @returns {number[]}
 *
 * @example hexRgb("#ff8000") // [1, 0.5019607843137255, 0]
 */
export function hexRgb(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / BYTE);
}

/**
 * Pure function. [r, g, b, ...] in 0..1 as "#rrggbb" (values outside 0..1 are clamped: a swatch cannot show them).
 *
 * @param {number[]} color
 * @returns {string}
 *
 * @example rgbHex([1, 0.5, 0, 1]) // "#ff8000"
 * @example rgbHex([2, -1, 0]) // "#ff0000"
 */
export function rgbHex(color) {
  return `#${color.slice(0, 3).map(v => Math.round(Math.min(1, Math.max(0, v)) * BYTE).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Pure function. A colour as a CSS rgba() string.
 *
 * @param {number[]} color - [r, g, b, a] in 0..1
 * @returns {string}
 *
 * @example cssRgba([1, 0, 0, 0.5]) // "rgba(255, 0, 0, 0.5)"
 */
export function cssRgba([r, g, b, a = 1]) {
  return `rgba(${[r, g, b].map(v => Math.round(Math.min(1, Math.max(0, v)) * BYTE)).join(", ")}, ${a})`;
}

/**
 * Pure function. The colour of a ramp at a position (linear between stops, flat beyond the end stops).
 *
 * @param {Array<{t: number, color: number[]}>} stops
 * @param {number} t
 * @returns {number[]}
 *
 * @example rampAt([{t: 0, color: [0, 0, 0, 1]}, {t: 1, color: [1, 1, 1, 1]}], 0.5) // [0.5, 0.5, 0.5, 1]
 */
export function rampAt(stops, t) {
  const sorted = [...stops].sort((a, b) => a.t - b.t);
  if (t <= sorted[0].t) return [...sorted[0].color];
  const last = sorted.at(-1);
  if (t >= last.t) return [...last.color];
  const k = sorted.findIndex(stop => stop.t > t) - 1;
  const a = sorted[k], b = sorted[k + 1], f = (t - a.t) / (b.t - a.t);
  return a.color.map((v, i) => v + (b.color[i] - v) * f);
}
