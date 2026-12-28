// Adapters from the geometry module's colormaps and contour levels to what the scene needs.
import {colormap, colorizeValues, niceLevels} from "../geometry/index.js";

/**
 * Pure function. Sampler t -> sRGB [r, g, b] for a named colormap (throws on unknown names).
 *
 * @param {string} name
 * @returns {(t: number) => number[]}
 *
 * @example colormapSampler('viridis')(0) // [0.2667, 0.0039, 0.3294]
 */
export function colormapSampler(name) {
  colormap(name, 0); // fail now, with the geometry module's clear message, not inside a render
  return (t) => colormap(name, t);
}

/**
 * Pure function. sRGB channel (0..1) -> linear, the IEC 61966-2-1 transfer curve.
 *
 * @example srgbToLinear(1) // 1
 * @example srgbToLinear(0.5) // ≈ 0.2140
 */
export function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/**
 * Pure function. Per-vertex LINEAR rgb (what three.js vertex/instance colours expect) of values through a colormap.
 *
 * @param {Float32Array} values - [N]
 * @param {string} name - colormap
 * @param {number[]} range - [lo, hi]
 * @returns {Float32Array} [N*3]
 *
 * @example colorizeLinear(new Float32Array([1]), 'viridis', [0, 1]) // Float32Array [0.981, 0.80, 0.019]
 */
export function colorizeLinear(values, name, range) {
  return colorizeValues(values, range[0], range[1], name).map(srgbToLinear);
}

/**
 * Pure function. Contour levels as start + k * step (what the GPU contour shader takes), from niceLevels.
 * No level inside the range -> an empty `range` so nothing is drawn.
 *
 * @param {number[]} range - [lo, hi] of the values
 * @param {number} count - wanted number of levels
 * @returns {{start: number, step: number, range: number[]}}
 *
 * @example contourLevels([0, 10], 5) // {start: 0, step: 2, range: [0, 10]}
 * @example contourLevels([0, 10], 0) // {start: 0, step: 1, range: [1, 0]}
 */
export function contourLevels(range, count) {
  const levels = niceLevels(range[0], range[1], count);
  if (levels.length === 0) return {start: 0, step: 1, range: [1, 0]};
  const step = levels.length > 1 ? levels[1] - levels[0] : range[1] - range[0];
  return {start: levels[0], step, range: [range[0], range[1]]};
}

/**
 * Pure function. [min, max] of the finite entries; [0, 1] when there are none (nothing to normalize).
 *
 * @param {Float32Array|null} values
 * @returns {number[]}
 *
 * @example finiteRange(new Float32Array([3, NaN, -1])) // [-1, 3]
 * @example finiteRange(null) // [0, 1]
 */
export function finiteRange(values) {
  let lo = Infinity, hi = -Infinity;
  for (const v of values ?? []) if (Number.isFinite(v)) (lo = Math.min(lo, v), hi = Math.max(hi, v));
  return lo <= hi ? [lo, hi] : [0, 1];
}
