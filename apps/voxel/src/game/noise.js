/**
 * Seeded noise helpers shared by the world generator (worker) and the main thread (biome queries).
 * All functions are deterministic in their inputs.
 */
import {createNoise2D, createNoise3D} from "simplex-noise";
import alea from "alea";

/**
 * Pure function. 32-bit integer from any seed value (number or string), the base of all hashing.
 *
 * @param {number|string} seed
 * @returns {number} uint32
 *
 * @example seedToInt("meadow") === seedToInt("meadow") // true
 * @example seedToInt(42) // 42
 */
export function seedToInt(seed) {
  if (typeof seed === "number" && Number.isInteger(seed)) return seed >>> 0;
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * Pure function. Mixes a seed and three integer coordinates into a uint32 (murmur-style finaliser).
 *
 * @example hash3(1, 2, 3, 4) === hash3(1, 2, 3, 4) // true
 * @example hash3(1, 2, 3, 4) !== hash3(1, 2, 3, 5) // true
 */
export function hash3(seed, x, y, z) {
  let h = (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Pure function. A uint32 hash as a float in [0, 1). @example rand01(0) // 0 */
export const rand01 = h => h / 4294967296;

/**
 * Pure function. A small seeded random generator (mulberry32) from a uint32.
 *
 * @param {number} a - uint32 seed
 * @returns {() => number} function returning floats in [0, 1)
 *
 * @example const r = rng(5); r() === rng(5)() // true
 */
export function rng(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Near-pure function (allocates the permutation tables). Independent 2D and 3D simplex noise generators for a seed and a salt.
 *
 * @param {number} seed - uint32
 * @param {string} salt - different salts give uncorrelated fields
 * @returns {{n2: (x:number, z:number) => number, n3: (x:number, y:number, z:number) => number}} noise in [-1, 1]
 */
export function makeNoise(seed, salt) {
  const prng = alea(`${seed}:${salt}`);
  return {n2: createNoise2D(prng), n3: createNoise3D(prng)};
}

/**
 * Pure function. Fractal sum of a noise function, normalised to about [-1, 1].
 *
 * @param {(x:number, z:number) => number} n - 2D noise
 * @param {number} x
 * @param {number} z
 * @param {number} octaves
 * @returns {number}
 *
 * @example fbm2((x, z) => 1, 0, 0, 3) // 1
 */
export function fbm2(n, x, z, octaves) {
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let i = 0; i < octaves; i++) { sum += n(x * f, z * f) * amp; norm += amp; amp *= 0.5; f *= 2; }
  return sum / norm;
}

/** Pure function. Fractal sum of a 3D noise function, normalised to about [-1, 1]. @example fbm3((x, y, z) => 1, 0, 0, 0, 2) // 1 */
export function fbm3(n, x, y, z, octaves) {
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let i = 0; i < octaves; i++) { sum += n(x * f, y * f, z * f) * amp; norm += amp; amp *= 0.5; f *= 2; }
  return sum / norm;
}

/** Pure function. Smooth 0..1 ramp between two edges. @example smoothstep(0, 1, 0.5) // 0.5 */
export function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Pure function. Linear blend. @example lerp(0, 10, 0.25) // 2.5 */
export const lerp = (a, b, t) => a + (b - a) * t;

/** Pure function. Clamp. @example clamp(5, 0, 3) // 3 */
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
