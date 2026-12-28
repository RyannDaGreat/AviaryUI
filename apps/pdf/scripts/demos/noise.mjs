// Seeded randomness and procedural noise for the demo illustrations.
// Everything here is deterministic: the same seed always gives the same numbers.

/**
 * Pure function. Makes a seeded pseudo-random generator (mulberry32).
 *
 * @param {number} seed - Any 32-bit integer
 * @returns {() => number} Function that returns floats in [0, 1)
 *
 * @example const r = makeRng(7); r() // 0.3044... (same every run)
 * @example makeRng(7)() === makeRng(7)() // true
 */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. Hashes two integers and a seed to a float in [0, 1).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} seed
 * @returns {number}
 *
 * @example hash2(3, 4, 1) === hash2(3, 4, 1) // true
 * @example hash2(3, 4, 1) !== hash2(4, 3, 1) // true
 */
export function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * Pure function. 2D gradient (Perlin-style) noise, roughly in [-0.7, 0.7].
 *
 * @param {number} x
 * @param {number} y
 * @param {number} seed
 * @returns {number}
 *
 * @example gradientNoise(0, 0, 1) // 0 (zero at integer lattice points)
 * @example Math.abs(gradientNoise(1.5, 2.25, 1)) < 1 // true
 */
export function gradientNoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const corner = (cx, cy) => {
    const angle = hash2(xi + cx, yi + cy, seed) * Math.PI * 2;
    return Math.cos(angle) * (xf - cx) + Math.sin(angle) * (yf - cy);
  };
  const u = fade(xf), v = fade(yf);
  const top = corner(0, 0) + u * (corner(1, 0) - corner(0, 0));
  const bottom = corner(0, 1) + u * (corner(1, 1) - corner(0, 1));
  return top + v * (bottom - top);
}

/**
 * Pure function. Fractal Brownian motion: summed octaves of gradient noise, roughly in [-1, 1].
 *
 * @param {number} x
 * @param {number} y
 * @param {number} seed
 * @param {number} [octaves=5]
 * @param {number} [gain=0.5] - Amplitude multiplier per octave
 * @returns {number}
 *
 * @example fbm(0.3, 0.7, 2) === fbm(0.3, 0.7, 2) // true
 * @example Math.abs(fbm(12.3, 4.5, 9, 6)) <= 1 // true
 */
export function fbm(x, y, seed, octaves = 5, gain = 0.5) {
  const LACUNARITY = 2.03; // slightly off 2 so octave lattices do not line up
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * gradientNoise(x * f, y * f, seed + i * 101);
    norm += amp;
    amp *= gain;
    f *= LACUNARITY;
  }
  return (sum / norm) * 1.6;
}

/**
 * Pure function. Ridged multifractal noise in [0, 1], good for mountain crests.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} seed
 * @param {number} [octaves=5]
 * @returns {number}
 *
 * @example const r = ridged(0.4, 0.1, 3); r >= 0 && r <= 1 // true
 */
export function ridged(x, y, seed, octaves = 5) {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(gradientNoise(x * f, y * f, seed + i * 57) * 1.4);
    sum += amp * n * n;
    norm += amp;
    amp *= 0.5;
    f *= 2.1;
  }
  return Math.min(1, Math.max(0, sum / norm));
}

/**
 * Pure function. Cellular (Worley) noise: distances to the nearest two jittered cell points.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} seed
 * @returns {{f1: number, f2: number, id: number}} id is a hash in [0, 1) of the nearest cell
 *
 * @example const v = voronoi(2.5, 3.5, 1); v.f1 <= v.f2 // true
 */
export function voronoi(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = Infinity, f2 = Infinity, id = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = xi + dx, cy = yi + dy;
      const px = cx + hash2(cx, cy, seed), py = cy + hash2(cx, cy, seed + 1);
      const d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; id = hash2(cx, cy, seed + 2); }
      else if (d < f2) f2 = d;
    }
  }
  return { f1, f2, id };
}
