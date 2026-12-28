// Axis tick helpers (1, 2, 5 x 10^k steps). Pure.

/** Below this a 1-step is kept, below NICE_TWO a 2-step, below NICE_FIVE a 5-step; these are the geometric midpoints-ish of 1-2-5-10. */
const NICE_ONE = 1.5;
const NICE_TWO = 3.5;
const NICE_FIVE = 7.5;
/** Tick labels switch to exponent notation outside this magnitude window, where fixed notation gets too long to read. */
const FIXED_MAX = 1e5;
const FIXED_MIN = 1e-4;

/**
 * Pure function. A 1, 2 or 5 x 10^k step that splits `span` into about `target` parts.
 *
 * @param {number} span - positive length to divide
 * @param {number} target - wanted number of intervals
 * @returns {number}
 *
 * @example niceStep(10, 5)   // 2
 * @example niceStep(7.3, 6)  // 1
 * @example niceStep(0.03, 4) // 0.01
 */
export function niceStep(span, target) {
  if (!(span > 0) || !(target > 0)) throw new Error(`niceStep needs span > 0 and target > 0, got ${span}, ${target}`);
  const raw = span / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const nice = norm < NICE_ONE ? 1 : norm < NICE_TWO ? 2 : norm < NICE_FIVE ? 5 : 10;
  return nice * mag;
}

/**
 * Pure function. Multiples of `step` inside [lo, hi], rounded to the step's decimals so 0.1*3 prints as 0.3.
 *
 * @param {number} lo
 * @param {number} hi
 * @param {number} step - positive
 * @returns {number[]}
 *
 * @example tickValues(-1, 1, 0.5)    // [-1, -0.5, 0, 0.5, 1]
 * @example tickValues(0.05, 0.35, 0.1) // [0.1, 0.2, 0.3]
 */
export function tickValues(lo, hi, step) {
  const decimals = stepDecimals(step);
  const out = [];
  for (let k = Math.ceil(lo / step - 1e-9); k <= Math.floor(hi / step + 1e-9); k++)
    out.push(Number((k * step).toFixed(decimals)) || 0);
  return out;
}

/**
 * Pure function. Number of decimals needed to print multiples of `step`.
 *
 * @param {number} step
 * @returns {number}
 *
 * @example stepDecimals(0.25) // 2
 * @example stepDecimals(5)    // 0
 */
export function stepDecimals(step) {
  for (let d = 0; d < 15; d++) if (Math.abs(Math.round(step * 10 ** d) - step * 10 ** d) < 1e-6) return d;
  return 15; // toFixed accepts at most 100, but float64 holds ~15 significant digits, so more is noise
}

/**
 * Pure function. Prints a tick value with the decimals its step needs, a true minus sign, and
 * exponent notation for very large or small steps.
 *
 * @param {number} v
 * @param {number} step
 * @returns {string}
 *
 * @example formatTick(-0.5, 0.5) // "−0.5"
 * @example formatTick(3, 1)      // "3"
 * @example formatTick(200000, 100000) // "2e5"
 * @example formatTick(-0.00005, 0.00005) // "−5e−5"
 */
export function formatTick(v, step) {
  if (v === 0) return "0";
  const text = step >= FIXED_MAX || step < FIXED_MIN
    ? v.toExponential().replace(/\.?0+e/, "e").replace("e+", "e")
    : v.toFixed(stepDecimals(step));
  return text.replaceAll("-", "−");
}
