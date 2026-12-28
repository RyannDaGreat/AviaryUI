// Graph editor maths (all pure): ticks, value ranges, view zoom, the bezier form of eases, and moving keys.
import {EASE_BEZIERS, valueAt} from "../../model/anim.js";

/**
 * Pure function. A "nice" tick step (1, 2 or 5 times a power of ten) at least `raw` long.
 *
 * @param {number} raw - The smallest acceptable step
 * @returns {number}
 *
 * @example niceStep(0.37) // 0.5
 * @example niceStep(13) // 20
 * @example niceStep(0.001) // 0.001
 */
export function niceStep(raw) {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const mantissa = raw / power;
  return (mantissa <= 1 ? 1 : mantissa <= 2 ? 2 : mantissa <= 5 ? 5 : 10) * power;
}

/**
 * Pure function. The multiples of `step` inside [low, high].
 *
 * @param {number} low
 * @param {number} high
 * @param {number} step
 * @returns {number[]}
 *
 * @example ticks(0.3, 2.1, 0.5) // [0.5, 1, 1.5, 2]
 */
export function ticks(low, high, step) {
  const out = [];
  for (let k = Math.ceil(low / step - 1e-9); k * step <= high + 1e-9; k++) out.push(Number((k * step).toFixed(10)));
  return out;
}

/**
 * Pure function. A value range holding every number, padded so curves never touch the plot edge; a flat set gets a
 * unit-sized range around it.
 *
 * @param {number[]} values
 * @param {number} padShare - Padding as a share of the span, each side
 * @returns {{low: number, high: number}}
 *
 * @example fitRange([0, 10], 0.1) // {low: -1, high: 11}
 * @example fitRange([5, 5], 0.1) // {low: 4, high: 6}
 */
export function fitRange(values, padShare) {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return {low: -1, high: 1};
  let low = Math.min(...finite), high = Math.max(...finite);
  if (high - low < 1e-9) { const half = Math.max(Math.abs(low) * padShare, 1); return {low: low - half, high: high + half}; }
  const pad = (high - low) * padShare;
  return {low: low - pad, high: high + pad};
}

/**
 * Pure function. A view range zoomed by `factor` about a fixed point (factor > 1 zooms out).
 *
 * @param {{t0: number, t1: number}} view
 * @param {number} anchor - The time that stays under the pointer
 * @param {number} factor
 * @returns {{t0: number, t1: number}}
 *
 * @example zoomView({t0: 0, t1: 10}, 5, 0.5) // {t0: 2.5, t1: 7.5}
 */
export const zoomView = ({t0, t1}, anchor, factor) => ({t0: anchor + (t0 - anchor) * factor, t1: anchor + (t1 - anchor) * factor});

/**
 * Pure function. The cubic-bezier form of an ease, or null for eases a bezier cannot draw (hold, bounce, elastic).
 *
 * @param {string|number[]} ease
 * @returns {number[]|null} [x1, y1, x2, y2]
 *
 * @example bezierOf("easeIn") // [0.42, 0, 1, 1]
 * @example bezierOf([0.2, 0.9, 0.3, 1]) // [0.2, 0.9, 0.3, 1]
 * @example bezierOf("bounce") // null
 */
export function bezierOf(ease) {
  if (Array.isArray(ease)) return ease;
  return EASE_BEZIERS[ease ?? "linear"] ?? null;
}

/**
 * Pure function. One component of a value (a plain number is its own component 0).
 *
 * @param {number|number[]} value
 * @param {number} component
 * @returns {number}
 *
 * @example componentOf([0.1, 0.2, 0.3], 2) // 0.3
 * @example componentOf(7, 0) // 7
 */
export const componentOf = (value, component) => Array.isArray(value) ? value[component] : value;

/**
 * Pure function. A value with one component replaced (a plain number is replaced whole).
 *
 * @param {number|number[]} value
 * @param {number} component
 * @param {number} next
 * @returns {number|number[]}
 *
 * @example withComponent([1, 2, 3], 1, 9) // [1, 9, 3]
 * @example withComponent(4, 0, 9) // 9
 */
export const withComponent = (value, component, next) => Array.isArray(value) ? value.map((old, i) => i === component ? next : old) : next;

/**
 * Pure function. Keys with some of them moved by dt seconds and, on one component, by a value change; returns the
 * keys sorted by time and the new indices of the moved keys.
 *
 * @param {Array<{t: number, v: *, ease: *}>} keys - The keys at the start of the drag
 * @param {number[]} indices - The moved keys
 * @param {number} dt - Seconds
 * @param {(v: number) => number} shift - Maps a moved key's component value to its new value
 * @param {number} component
 * @returns {{keys: Array, indices: number[]}}
 *
 * @example moveKeys([{t: 0, v: 0}, {t: 1, v: 5}], [0], 2, v => v + 1, 0) // {keys: [{t: 1, v: 5}, {t: 2, v: 1}], indices: [1]}
 */
export function moveKeys(keys, indices, dt, shift, component) {
  const moving = new Set(indices);
  const tagged = keys.map((key, i) => ({key: moving.has(i) ? {...key, t: key.t + dt, v: withComponent(key.v, component, shift(componentOf(key.v, component)))} : key, moved: moving.has(i)}));
  tagged.sort((a, b) => a.key.t - b.key.t);
  return {keys: tagged.map(entry => entry.key), indices: tagged.flatMap((entry, i) => entry.moved ? [i] : [])};
}

/**
 * Pure function. Samples one component of a parameter at n + 1 evenly spaced times between t0 and t1.
 *
 * @param {*} param - Static value or keyframed track
 * @param {number} component
 * @param {number} t0
 * @param {number} t1
 * @param {number} n
 * @returns {number[]}
 *
 * @example sampleParam({keys: [{t: 0, v: 0, ease: "linear"}, {t: 2, v: 10, ease: "linear"}]}, 0, 0, 2, 2) // [0, 5, 10]
 */
export function sampleParam(param, component, t0, t1, n) {
  return Array.from({length: n + 1}, (_, i) => componentOf(valueAt(param, t0 + (t1 - t0) * i / n), component));
}
