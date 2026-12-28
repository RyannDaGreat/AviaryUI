/** Seeded 2D simplex noise and fractal sums. Deterministic. */
import {rng} from "./rng.js";

const GRAD = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const SIMPLEX_SCALE = 70;  // scales the raw sum of the three corner contributions to about [-1, 1]

/**
 * Near-pure function (builds a permutation table). Make a noise function from a seed.
 *
 * @param {number} seed
 * @returns {(x: number, y: number) => number} simplex noise in about [-1, 1]
 *
 * @example const n = makeNoise(3); n(0.5, 0.5) // same value every run
 */
export function makeNoise(seed) {
  const r = rng(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = r.int(0, i); [p[i], p[j]] = [p[j], p[i]]; }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  return (x, y) => {
    const s = (x + y) * F2;
    const i = Math.floor(x + s), j = Math.floor(y + s);
    const t = (i + j) * G2;
    const x0 = x - (i - t), y0 = y - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let n = 0;
    for (const [dx, dy, gi] of [[x0, y0, perm[ii + perm[jj]]], [x1, y1, perm[ii + i1 + perm[jj + j1]]], [x2, y2, perm[ii + 1 + perm[jj + 1]]]]) {
      const tt = 0.5 - dx * dx - dy * dy;
      if (tt > 0) { const g = GRAD[gi & 7]; n += tt * tt * tt * tt * (g[0] * dx + g[1] * dy); }
    }
    return n * SIMPLEX_SCALE;
  };
}

/**
 * Near-pure function. Fractal (fBm) noise function: octaves of simplex noise, normalised to about [-1, 1].
 *
 * @param {number} seed
 * @param {number} [octaves=4]
 * @param {number} [gain=0.5] amplitude multiplier per octave
 * @param {number} [lacunarity=2] frequency multiplier per octave
 * @returns {(x: number, y: number) => number}
 *
 * @example const f = fractal(9, 3); f(10, 20) // deterministic, |value| < ~1
 */
export function fractal(seed, octaves = 4, gain = 0.5, lacunarity = 2) {
  const n = makeNoise(seed);
  let norm = 0, a = 1;
  for (let o = 0; o < octaves; o++) { norm += a; a *= gain; }
  return (x, y) => {
    let sum = 0, amp = 1, f = 1;
    for (let o = 0; o < octaves; o++) { sum += amp * n(x * f + o * 17.3, y * f - o * 9.1); amp *= gain; f *= lacunarity; }
    return sum / norm;
  };
}
