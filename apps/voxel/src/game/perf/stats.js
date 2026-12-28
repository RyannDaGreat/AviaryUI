/**
 * Pure helpers of the performance panel (perf/): frame-time statistics and text. Nothing here touches the game, so the numbers and
 * the report text can be tested in node (tests/perf.mjs).
 */

/** Share of the slowest frames that make the "worst 1%" figure. */
export const WORST_SHARE = 0.01;

/** Milliseconds per second. */
const MS_PER_SECOND = 1000;

/**
 * Pure function. Nearest-rank percentile of a list of numbers.
 *
 * @param {ArrayLike<number>} values
 * @param {number} p - 0..100
 * @returns {number} NaN for an empty list
 *
 * @example percentile([5, 1, 3, 2, 4], 50) // 3
 * @example percentile([1, 2, 3, 4, 100], 99) // 100
 * @example percentile([], 50) // NaN
 */
export function percentile(values, p) {
  if (!values.length) return NaN;
  const sorted = Float64Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p / 100 * sorted.length) - 1))];
}

/**
 * Pure function. Mean of the slowest `share` of the values (at least one value): the "1% low" frame time.
 *
 * @param {ArrayLike<number>} values - frame times in ms
 * @param {number} [share] - 0..1
 * @returns {number} NaN for an empty list
 *
 * @example worstMean([10, 10, 10, 10, 10, 10, 10, 10, 10, 90], 0.1) // 90 (the one slowest frame of ten)
 * @example worstMean(Array.from({length: 200}, (_, i) => i < 198 ? 16 : 50), 0.01) // 50 (two frames of two hundred)
 * @example worstMean([16, 17, 18], 0.01) // 18 (never fewer than one frame)
 */
export function worstMean(values, share = WORST_SHARE) {
  if (!values.length) return NaN;
  const sorted = Float64Array.from(values).sort(), n = Math.max(1, Math.ceil(values.length * share));
  let sum = 0;
  for (let i = sorted.length - n; i < sorted.length; i++) sum += sorted[i];
  return sum / n;
}

/**
 * Ring of the last `size` numbers (frame times). Writing allocates nothing.
 *
 * @example const r = new Ring(2); r.push(1); r.push(2); r.push(3); [...r.values()].sort() // [2, 3]
 */
export class Ring {
  /** @param {number} size - how many values it keeps @param {Function} [Type] - the typed array class that holds them */
  constructor(size, Type = Float32Array) { this.data = new Type(size); this.at = 0; this.count = 0; }

  /** Command. Adds a value, forgetting the oldest once full. */
  push(v) { this.data[this.at] = v; this.at = (this.at + 1) % this.data.length; if (this.count < this.data.length) this.count++; }

  /** Query. The values held (oldest not first: order does not matter to a percentile). */
  values() { return this.data.subarray(0, this.count); }

  /** Command. Forgets everything. */
  clear() { this.at = 0; this.count = 0; }
}

/**
 * Pure function. Milliseconds as text: one decimal under 100, none above.
 *
 * @param {number} ms
 * @returns {string}
 *
 * @example fmtMs(3.14159) // "3.1"
 * @example fmtMs(250.4) // "250"
 * @example fmtMs(NaN) // "-"
 */
export const fmtMs = ms => !Number.isFinite(ms) ? "-" : ms < 100 ? ms.toFixed(1) : ms.toFixed(0);

/**
 * Pure function. A frame time as frames per second.
 *
 * @param {number} ms
 * @returns {number} 0 for a missing or zero time
 *
 * @example fps(16.67) // 60 (rounded to a whole number)
 * @example fps(100) // 10
 */
export const fps = ms => ms > 0 ? Math.round(MS_PER_SECOND / ms) : 0;

/**
 * Pure function. The entries of a name -> ms map, biggest first, dropping those under `floor` ms.
 *
 * @param {Record<string, number>} byName
 * @param {number} [floor] - ms under which an entry is not worth a line
 * @returns {Array<[string, number]>}
 *
 * @example ranked({mobs: 0.2, world: 3.5, light: 0.01}, 0.05) // [["world", 3.5], ["mobs", 0.2]]
 */
export const ranked = (byName, floor = 0) => Object.entries(byName).filter(([, ms]) => ms >= floor).sort((a, b) => b[1] - a[1]);

/**
 * Pure function. Lines "name  1.2 ms" for the biggest entries, with the rest folded into one line.
 *
 * @param {Array<[string, number]>} entries - from `ranked`
 * @param {number} top - how many lines before the rest is folded
 * @returns {string[]}
 *
 * @example topLines([["world", 3.5], ["mobs", 0.2], ["fx", 0.1]], 2) // ["world 3.5", "mobs 0.2", "(1 more) 0.1"]
 */
export function topLines(entries, top) {
  const lines = entries.slice(0, top).map(([name, ms]) => `${name} ${fmtMs(ms)}`), rest = entries.slice(top);
  if (rest.length) lines.push(`(${rest.length} more) ${fmtMs(rest.reduce((n, [, ms]) => n + ms, 0))}`);
  return lines;
}
