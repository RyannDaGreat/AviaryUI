/**
 * Helpers shared by demo scenes.
 */

/**
 * Pure function. A deterministic hash of an integer to [0, 1), for per-step randomness that repeats exactly.
 *
 * @param {number} n
 * @returns {number}
 *
 * @example hash01(7) === hash01(7) // true
 * @example hash01(1) !== hash01(2) // true
 */
export function hash01(n) {
  let a = Math.imul(n, 0x9E3779B1) >>> 0;  // integer multiply: exact for any step count (a float product loses bits past 2^53)
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}
