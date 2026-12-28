/**
 * Number helpers for sliders and readouts.
 */

/**
 * Pure function. Number of decimals a step needs.
 *
 * @param {number} step - Slider step, e.g. 0.001
 * @returns {number}
 *
 * @example decimalsOf(0.001) // 3
 * @example decimalsOf(1) // 0
 * @example decimalsOf(0.25) // 2
 */
export function decimalsOf(step) {
  const text = String(step);
  if (text.includes("e-")) return Number(text.split("e-")[1]);
  return text.includes(".") ? text.split(".")[1].length : 0;
}

/**
 * Pure function. Text for a slider value: fixed decimals from the step, or four significant digits when the
 * value is much smaller than the step shows (deep zoom values, log sliders).
 *
 * @param {number} value - Number to show
 * @param {number} step - Slider step
 * @returns {string}
 *
 * @example formatNumber(8, 0.01) // "8.00"
 * @example formatNumber(0.00012346, 0.001) // "1.235e-4"
 * @example formatNumber(-3.14159, 0.001) // "-3.142"
 */
export function formatNumber(value, step) {
  if (!Number.isFinite(value)) return String(value);
  const decimals = decimalsOf(step);
  const SMALL_VALUE_DIGITS = 4;  // significant digits once the fixed decimals would round a value to nothing
  if (value !== 0 && Math.abs(value) < step) return value.toExponential(SMALL_VALUE_DIGITS - 1).replace(/\.?0+e/, "e").replace("e-0", "e-");
  return value.toFixed(decimals);
}

/**
 * Pure function. Parses typed number text, ignoring a trailing unit sign. Returns null when it is not a number.
 *
 * @param {string} text - What the user typed
 * @returns {number|null}
 *
 * @example parseNumber("12.5°") // 12.5
 * @example parseNumber("1e-3") // 0.001
 * @example parseNumber("abc") // null
 * @example parseNumber("") // null
 */
export function parseNumber(text) {
  const cleaned = text.trim().replace(/[°×x%]$/i, "").trim();
  if (cleaned === "") return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

/**
 * Pure function. Slider position (0 to 1) of a value, on a linear or logarithmic scale.
 *
 * @param {number} value - Current value
 * @param {number} min - Value at position 0
 * @param {number} max - Value at position 1
 * @param {boolean} log - Logarithmic scale (needs min > 0)
 * @returns {number} may fall outside 0..1 when the value is outside the range
 *
 * @example toPosition(5, 0, 10, false) // 0.5
 * @example toPosition(10, 1, 100, true) // 0.5
 */
export function toPosition(value, min, max, log) {
  if (log && min > 0 && value > 0) return Math.log(value / min) / Math.log(max / min);
  return (value - min) / (max - min);
}

/**
 * Pure function. Rounds a value on a logarithmic slider to the step when the step is a whole number (a count of
 * samples or march steps cannot be 64.19), and leaves it alone when the step is finer than 1 (those sliders span
 * many orders of magnitude, so a fixed step would flatten their low end).
 *
 * @param {number} value - Value from the logarithmic scale
 * @param {number} step - Slider step
 * @returns {number}
 *
 * @example snapLog(64.19, 1) // 64
 * @example snapLog(0.0123456, 0.001) // 0.0123456
 */
export function snapLog(value, step) {
  return step >= 1 ? Math.round(value / step) * step : value;
}

/**
 * Pure function. The value one keystroke away on a logarithmic slider: multiplied by `factor`, snapped like
 * snapLog, and always at least one step away when the step is a whole number (1 * 1.02 would round back to 1).
 *
 * @param {number} value - Current value
 * @param {number} factor - Multiplier, above 1 to go up, below 1 to go down
 * @param {number} step - Slider step
 * @returns {number}
 *
 * @example stepLog(64, 1.02, 1) // 65
 * @example stepLog(1, 1.02, 1) // 2
 * @example stepLog(300, 1 / 1.02, 1) // 294
 * @example stepLog(0.5, 1.02, 0.001) // 0.51
 */
export function stepLog(value, factor, step) {
  const next = snapLog(value * factor, step);
  return next === value && step >= 1 ? value + Math.sign(factor - 1) * step : next;
}

/**
 * Pure function. Value at a slider position, on a linear or logarithmic scale, snapped to `step` (on log scales
 * only for whole-number steps, see snapLog).
 *
 * @param {number} position - 0 to 1
 * @param {number} min - Value at position 0
 * @param {number} max - Value at position 1
 * @param {boolean} log - Logarithmic scale (needs min > 0)
 * @param {number} step - Snap
 * @returns {number}
 *
 * @example fromPosition(0.5, 0, 10, false, 1) // 5
 * @example fromPosition(0.5, 1, 100, true, 0.01) // 10
 * @example fromPosition(0.5, 1, 1000, true, 1) // 32
 */
export function fromPosition(position, min, max, log, step) {
  if (log && min > 0) return snapLog(min * Math.pow(max / min, position), step);
  const raw = min + position * (max - min);
  const snapped = Math.round(raw / step) * step;
  return Number(snapped.toFixed(decimalsOf(step)));
}
