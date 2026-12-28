/** Seeded random numbers and hashes. Everything here is deterministic: the same seed gives the same sequence in every JS engine. */

/**
 * Pure function. 32-bit hash of an integer pair and a seed. Good for "random per tile" with no state.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} [seed=0]
 * @returns {number} unsigned 32-bit integer
 *
 * @example hash2(10, 20, 1) === hash2(10, 20, 1) // true; hash2(10, 20, 1) !== hash2(20, 10, 1)
 */
export function hash2(x, y, seed = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return (h ^ (h >>> 15)) >>> 0;
}

/**
 * Pure function. Hash of a string to a 32-bit seed (FNV-1a).
 *
 * @param {string} text
 * @returns {number}
 *
 * @example hashString("burrow") // 32-bit unsigned integer, same every run
 */
export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Near-pure function (the returned object holds the RNG state). Mulberry32 generator.
 *
 * @param {number} seed
 * @returns {{next: () => number, int: (a: number, b: number) => number, range: (a: number, b: number) => number,
 *   chance: (p: number) => boolean, pick: <T>(list: T[]) => T, sign: () => 1|-1, state: () => number}}
 *   next() is in [0, 1); int(a, b) is an integer in [a, b] inclusive; range(a, b) a float in [a, b); chance(p) is true with probability p.
 *
 * @example const r = rng(7); r.int(1, 6) // same die roll every run for seed 7
 */
export function rng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    range: (a, b) => a + next() * (b - a),
    chance: p => next() < p,
    pick: list => list[Math.floor(next() * list.length)],
    sign: () => (next() < 0.5 ? -1 : 1),
    state: () => s,
  };
}

/**
 * Pure function. Clamp a number.
 *
 * @example clamp(5, 0, 3) // 3
 */
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Pure function. Linear interpolation.
 *
 * @example lerp(10, 20, 0.25) // 12.5
 */
export const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Pure function. Smoothstep between edges.
 *
 * @example smoothstep(0, 1, 0.5) // 0.5
 */
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
