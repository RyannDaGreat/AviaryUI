/**
 * Pure geometry of the weather charts: pixel snapping, ticks, runs, extremes, label placement and mark paths.
 * Times are naive ms (see forecast.js); pixel values are CSS pixels.
 */
import {line} from "d3-shape";
import {scaleLinear} from "d3-scale";

export const HOUR_MS = 3600e3;
export const DAY_MS = 24 * HOUR_MS;
const HOUR_TICK_STEPS = [1, 2, 3, 6, 12, 24];  // hours: divisors of a day, so ticks land on the same clock hours every day

/**
 * Pure function. Centre of the pixel column (or row) holding `v`, so a one-pixel stroke covers exactly one pixel.
 *
 * @param {number} v - Coordinate in CSS px
 * @returns {number}
 *
 * @example crisp(10)   // 10.5
 * @example crisp(10.9) // 10.5
 */
export function crisp(v) {
  return Math.floor(v) + 0.5;
}

/**
 * Pure function. The smallest hour step (a divisor of a day) whose ticks are at least `minSpacing` px apart.
 *
 * @param {number} hourWidth - Pixels per hour
 * @param {number} minSpacing - Minimum pixels between tick labels
 * @returns {number} Hours between ticks
 *
 * @example hourTickStep(20, 50) // 3
 * @example hourTickStep(6, 50)  // 12
 * @example hourTickStep(1, 50)  // 24
 */
export function hourTickStep(hourWidth, minSpacing) {
  return HOUR_TICK_STEPS.find(step => step * hourWidth >= minSpacing) ?? HOUR_TICK_STEPS.at(-1);
}

/**
 * Pure function. Runs of consecutive true flags, as half-open index ranges.
 *
 * @param {boolean[]} flags
 * @returns {Array<[number, number]>} [[start, end), ...]
 *
 * @example runs([false, true, true, false, true]) // [[1, 3], [4, 5]]
 * @example runs([])                               // []
 */
export function runs(flags) {
  const out = [];
  flags.forEach((flag, i) => {
    if (!flag) return;
    if (out.length && out.at(-1)[1] === i) out.at(-1)[1] = i + 1;
    else out.push([i, i + 1]);
  });
  return out;
}

/**
 * Pure function. Index of the time closest to `ms`.
 *
 * @param {number[]} times - Ascending naive ms
 * @param {number} ms
 * @returns {number} -1 for an empty list
 *
 * @example nearestIndex([0, 10, 20], 14) // 1
 * @example nearestIndex([0, 10, 20], 16) // 2
 */
export function nearestIndex(times, ms) {
  let best = -1;
  times.forEach((t, i) => { if (best < 0 || Math.abs(t - ms) < Math.abs(times[best] - ms)) best = i; });
  return best;
}

/**
 * Pure function. Nice y domain covering the values (nulls skipped), widened to at least `minSpan` around their middle,
 * optionally from zero. A minimum span keeps a nearly flat series from filling the panel and looking dramatic.
 *
 * @param {Array<number|null>} values
 * @param {{minSpan?: number, zero?: boolean, ticks?: number}} [options] - zero: start at 0 (bars, speeds)
 * @returns {[number, number]}
 *
 * @example niceDomain([3, 7.5])                      // [3, 8]
 * @example niceDomain([1012, 1013], {minSpan: 10})   // [1005, 1020]
 * @example niceDomain([0.2, 0.4], {zero: true, minSpan: 1}) // [0, 1]
 * @example niceDomain([null, null], {minSpan: 10})   // [-5, 5]
 */
export function niceDomain(values, {minSpan = 0, zero = false, ticks = 4} = {}) {
  const present = values.filter(v => v != null && !Number.isNaN(v));
  let lo = present.length ? Math.min(...present) : 0, hi = present.length ? Math.max(...present) : 0;
  if (zero) lo = Math.min(0, lo);
  if (hi - lo < minSpan) {
    if (zero && lo === 0) hi = minSpan;
    else { const mid = (lo + hi) / 2; lo = mid - minSpan / 2; hi = mid + minSpan / 2; }
  }
  return scaleLinear().domain([lo, hi]).nice(ticks).domain();
}

/**
 * Pure function. The highest and lowest reading of each calendar day (naive ms days) with at least `minHours` readings.
 * A day cut short by the window edge is skipped: its extreme is not the day's high or low.
 *
 * @param {number[]} times - Hourly naive ms
 * @param {Array<number|null>} values
 * @param {number} minHours - Readings a day needs to be labelled
 * @returns {Array<{day: number, max: number, min: number}>} Indices into times/values of each day's max and min
 *
 * @example dailyExtremes([0, 3600e3, 7200e3], [5, 9, 2], 3) // [{day: 0, max: 1, min: 2}]
 * @example dailyExtremes([0, 3600e3], [5, 9], 3)            // []
 */
export function dailyExtremes(times, values, minHours) {
  const days = new Map();
  times.forEach((t, i) => {
    if (values[i] == null) return;
    const day = Math.floor(t / DAY_MS) * DAY_MS;
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(i);
  });
  return [...days].filter(([, indices]) => indices.length >= minHours).map(([day, indices]) => ({
    day,
    max: indices.reduce((a, b) => (values[b] > values[a] ? b : a)),
    min: indices.reduce((a, b) => (values[b] < values[a] ? b : a)),
  }));
}

/**
 * Pure function. Keeps labels that do not overlap a label kept before them (greedy, in the given priority order).
 *
 * @param {Array<{x0: number, x1: number, y0: number, y1: number}>} boxes - Label boxes in px, highest priority first
 * @returns {boolean[]} Whether each label is kept
 *
 * @example placeLabels([{x0: 0, x1: 10, y0: 0, y1: 5}, {x0: 5, x1: 15, y0: 2, y1: 7}, {x0: 20, x1: 30, y0: 0, y1: 5}]) // [true, false, true]
 */
export function placeLabels(boxes) {
  const kept = [];
  return boxes.map(box => {
    const clear = kept.every(k => box.x1 <= k.x0 || box.x0 >= k.x1 || box.y1 <= k.y0 || box.y0 >= k.y1);
    if (clear) kept.push(box);
    return clear;
  });
}

/**
 * Pure function. SVG path of a polyline through the points, with gaps where a value is missing (never bridged).
 *
 * @param {number[]} xs - Pixel x of each point
 * @param {Array<number|null>} ys - Pixel y of each point, null where the reading is missing
 * @returns {string} SVG path data ("" when nothing to draw)
 *
 * @example linePath([0, 10, 20, 30], [5, 6, null, 8]) // "M0,5L10,6M30,8Z" (a lone point after a gap is a dot)
 * @example linePath([0, 10], [null, null])            // ""
 */
export function linePath(xs, ys) {
  return line().defined((_, i) => ys[i] != null).x((_, i) => xs[i]).y((_, i) => ys[i])(xs) ?? "";
}

/**
 * Pure function. SVG path of the band between two series (a lower and an upper edge), split where either is missing.
 *
 * @param {number[]} xs - Pixel x of each point
 * @param {Array<number|null>} lower - Pixel y of the lower edge
 * @param {Array<number|null>} upper - Pixel y of the upper edge
 * @returns {string} SVG path data
 *
 * @example bandPath([0, 10], [20, 20], [5, 8]) // "M0,5L10,8L10,20L0,20Z"
 */
export function bandPath(xs, lower, upper) {
  const ok = xs.map((_, i) => lower[i] != null && upper[i] != null);
  return runs(ok).map(([a, b]) => {
    const top = xs.slice(a, b).map((x, k) => `${x},${upper[a + k]}`);
    const bottom = xs.slice(a, b).map((x, k) => `${x},${lower[a + k]}`).reverse();
    return `M${top.join("L")}L${bottom.join("L")}Z`;
  }).join("");
}

/**
 * Pure function. SVG path of a bar with rounded data ends (the dataviz mark spec: rounded data end, square baseline).
 * The radius shrinks to fit a narrow or short bar.
 *
 * @param {number} x - Left edge px
 * @param {number} y - Top edge px
 * @param {number} w - Width px
 * @param {number} h - Height px
 * @param {number} r - Corner radius px
 * @param {{top?: boolean, bottom?: boolean}} [round] - Which ends are data ends (a floating range bar has two)
 * @returns {string} SVG path data ("" for an empty bar)
 *
 * @example barPath(0, 0, 10, 20, 4)                           // "M0,20V4Q0,0 4,0H6Q10,0 10,4V20Z"
 * @example barPath(0, 0, 10, 20, 4, {top: true, bottom: true}) // "M0,16V4Q0,0 4,0H6Q10,0 10,4V16Q10,20 6,20H4Q0,20 0,16Z"
 * @example barPath(0, 0, 10, 0, 4)                            // ""
 */
export function barPath(x, y, w, h, r, {top = true, bottom = false} = {}) {
  if (w <= 0 || h <= 0) return "";
  const ends = (top ? 1 : 0) + (bottom ? 1 : 0);
  const k = Math.min(r, w / 2, ends ? h / ends : r);
  const rt = top ? k : 0, rb = bottom ? k : 0;
  const x1 = x + w, y1 = y + h;
  const topEdge = rt ? `V${y + rt}Q${x},${y} ${x + rt},${y}H${x1 - rt}Q${x1},${y} ${x1},${y + rt}` : `V${y}H${x1}`;
  const bottomEdge = rb ? `V${y1 - rb}Q${x1},${y1} ${x1 - rb},${y1}H${x + rb}Q${x},${y1} ${x},${y1 - rb}` : `V${y1}`;
  return `M${x},${y1 - rb}${topEdge}${bottomEdge}Z`;
}

/**
 * Pure function. The liquid and frozen parts of an hour's precipitation, as water depth. Open-Meteo's precipitation is
 * rain + showers + the water of the snowfall, so the frozen part is what is left after the liquid: no snow-to-water
 * ratio is assumed.
 *
 * @param {number|null} precipitation - Total, mm of water
 * @param {number|null} rain - mm
 * @param {number|null} showers - mm
 * @returns {{liquid: number|null, frozen: number|null}}
 *
 * @example precipitationParts(3, 1, 0.5)       // {liquid: 1.5, frozen: 1.5}
 * @example precipitationParts(1, 1, 0.05)      // {liquid: 1.05, frozen: 0} (rounding noise is not snow)
 * @example precipitationParts(null, null, null) // {liquid: null, frozen: null}
 */
export function precipitationParts(precipitation, rain, showers) {
  const liquid = rain == null && showers == null ? null : (rain ?? 0) + (showers ?? 0);
  if (precipitation == null) return {liquid, frozen: null};
  return {liquid: liquid ?? precipitation, frozen: liquid == null ? 0 : Math.max(0, precipitation - liquid)};
}

/**
 * Pure function. Which hours get a wind arrow: every `step` hours on the clock, with the step the smallest that keeps
 * arrows at least `minSpacing` px apart.
 *
 * @param {number[]} times - Hourly naive ms
 * @param {number} hourWidth - Pixels per hour
 * @param {number} minSpacing - Minimum px between arrows
 * @returns {number[]} Indices into times
 *
 * @example arrowIndices([0, 3600e3, 7200e3, 10800e3], 10, 25) // [0, 3]
 */
export function arrowIndices(times, hourWidth, minSpacing) {
  const step = hourTickStep(hourWidth, minSpacing);
  return times.flatMap((t, i) => (Math.round(t / HOUR_MS) % step === 0 ? [i] : []));
}

/**
 * Pure function. Midnights (naive ms) strictly inside a time span.
 *
 * @param {number} from - Naive ms
 * @param {number} to - Naive ms
 * @returns {number[]}
 *
 * @example midnights(0, 2 * 86400e3)      // [86400000]
 * @example midnights(3600e3, 86400e3 + 1) // [86400000]
 */
export function midnights(from, to) {
  const out = [];
  for (let day = Math.floor(from / DAY_MS) * DAY_MS + DAY_MS; day < to; day += DAY_MS) out.push(day);
  return out;
}
