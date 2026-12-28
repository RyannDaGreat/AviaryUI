/**
 * Guards for the loops that must end (hang295). A loop whose exit compares numbers never ends when one of them is NaN, Infinity, zero or not a whole number where the loop counts by
 * whole steps (`while (x !== target)`, `while (t < max)` with a NaN step). The guard goes at the top of the function that owns such a loop and throws a plain error naming the
 * function and the values: a thrown error shows up in the console and the freeze report, a frozen page shows nothing.
 */

/**
 * Pure function (throws). Throws a RangeError unless every value is a finite number.
 *
 * @param {string} what - the function name, for the message
 * @param {...number} values
 * @returns {void}
 *
 * @example requireFinite("castRay", 1, 2.5, -3) // nothing
 * @example requireFinite("castRay", 1, NaN) // throws RangeError: castRay: expected finite numbers, got 1, NaN
 */
export function requireFinite(what, ...values) {
  if (!values.every(Number.isFinite)) throw new RangeError(`${what}: expected finite numbers, got ${values.join(", ")}`);
}

/**
 * Pure function (throws). Throws a RangeError unless every value is a whole number (a loop that steps by 1 until it equals the target never ends for 0.5 or NaN).
 *
 * @param {string} what
 * @param {...number} values
 * @returns {void}
 *
 * @example requireInteger("straightCells", 0, -4) // nothing
 * @example requireInteger("straightCells", 0.5) // throws RangeError: straightCells: expected whole numbers, got 0.5
 */
export function requireInteger(what, ...values) {
  if (!values.every(Number.isInteger)) throw new RangeError(`${what}: expected whole numbers, got ${values.join(", ")}`);
}

/**
 * Pure function (throws). Throws a RangeError unless every value is a finite number above zero (a step, a period or a size that a loop counts in).
 *
 * @param {string} what
 * @param {...number} values
 * @returns {void}
 *
 * @example requirePositive("resample", 4) // nothing
 * @example requirePositive("resample", 0) // throws RangeError: resample: expected numbers above zero, got 0
 */
export function requirePositive(what, ...values) {
  if (!values.every(v => Number.isFinite(v) && v > 0)) throw new RangeError(`${what}: expected numbers above zero, got ${values.join(", ")}`);
}
