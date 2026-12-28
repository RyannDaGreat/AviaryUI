/**
 * Helpers for the preview: formatting, per-feature statistics, the playhead.
 */
import {FEATURES} from "../engine/settings.js";

const SECONDS_PER_MINUTE = 60, SECONDS_PER_HOUR = 3600, MM_PER_M = 1000;

/**
 * Pure function. Seconds as "1h 05m", "7m 30s" or "45s".
 * @example formatDuration(3905) // "1h 05m"
 * @example formatDuration(450) // "7m 30s"
 */
export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds));
  if (s >= SECONDS_PER_HOUR) return `${Math.floor(s / SECONDS_PER_HOUR)}h ${String(Math.floor((s % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)).padStart(2, "0")}m`;
  if (s >= SECONDS_PER_MINUTE) return `${Math.floor(s / SECONDS_PER_MINUTE)}m ${String(s % SECONDS_PER_MINUTE).padStart(2, "0")}s`;
  return `${s}s`;
}

/**
 * Pure function. Filament length: metres above one metre, else millimetres.
 * @example formatFilament(4567.8) // "4.57 m"
 * @example formatFilament(310) // "310 mm"
 */
export const formatFilament = mm => mm >= MM_PER_M ? `${(mm / MM_PER_M).toFixed(2)} m` : `${Math.round(mm)} mm`;

/**
 * Pure function. Seconds of print time per feature id (index = feature id), from the cumulative end times.
 * @param {{n: number, feature: Uint8Array, tEnd: Float32Array}} parsed
 * @returns {number[]} seconds per feature, FEATURES.length entries
 * @example featureTimes({n: 2, feature: Uint8Array.of(1, 4), tEnd: Float32Array.of(3, 10)}) // [0, 3, 0, 0, 7, 0, 0, 0, 0, 0]
 */
export function featureTimes({n, feature, tEnd}) {
  const seconds = new Array(FEATURES.length).fill(0);
  let previous = 0;
  for (let i = 0; i < n; i++) { seconds[feature[i]] += tEnd[i] - previous; previous = tEnd[i]; }
  return seconds;
}

/**
 * Pure function. The colour-map colour of t in 0..1 as a CSS rgb() string (same polynomial turbo map as the toolpath shader).
 * @example turboCss(0) // "rgb(48, 18, 59)"
 */
export function turboCss(t) {
  const x = Math.min(1, Math.max(0, t)), x2 = x * x, x3 = x2 * x, x4 = x3 * x, x5 = x4 * x;
  const channel = (a, b, c, d, e, f) => Math.round(255 * Math.min(1, Math.max(0, a + b * x + c * x2 + d * x3 + e * x4 + f * x5)));
  return `rgb(${channel(0.13572138, 4.6153926, -42.66032258, 132.13108234, -152.94239396, 59.28637943)}, ${channel(0.09140261, 2.19418839, 4.84296658, -14.18503333, 4.27729857, 2.82956604)}, ${channel(0.1066733, 12.64194608, -60.58204836, 110.36276771, -89.90310912, 27.34824973)})`;
}

const LAYER_END_EPSILON = 1e-3;  // the playhead sits this far before the next layer's first segment, so it still belongs to the layer

/**
 * Pure function. Playhead (segment index) that shows layers 0..layer completely: just before the next layer's first segment.
 * @example layerEndHead({layerFirstSeg: Uint32Array.of(0, 10, 25)}, 1) // 24.999
 */
export const layerEndHead = (parsed, layer) => parsed.layerFirstSeg[Math.min(layer + 1, parsed.layerFirstSeg.length - 1)] - LAYER_END_EPSILON;

/**
 * Pure function. Segment index where the print clock reaches `seconds` (binary search over cumulative times).
 * @example headAtTime({n: 3, tEnd: Float32Array.of(1, 2, 4)}, 3) // 2.5
 */
export function headAtTime({n, tEnd}, seconds) {
  if (seconds <= 0) return 0;
  if (seconds >= tEnd[n - 1]) return n;
  let lo = 0, hi = n - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (tEnd[mid] < seconds) lo = mid + 1; else hi = mid; }
  const start = lo === 0 ? 0 : tEnd[lo - 1], span = tEnd[lo] - start;
  return lo + (span > 0 ? (seconds - start) / span : 0);
}

/**
 * Pure function. Print-clock seconds at a fractional segment index (inverse of headAtTime).
 * @example timeAtHead({n: 3, tEnd: Float32Array.of(1, 2, 4)}, 2.5) // 3
 */
export function timeAtHead({n, tEnd}, head) {
  if (head <= 0) return 0;
  if (head >= n) return tEnd[n - 1];
  const i = Math.floor(head), start = i === 0 ? 0 : tEnd[i - 1];
  return start + (tEnd[i] - start) * (head - i);
}
