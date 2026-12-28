/**
 * Procedural noise for demo sculpts: 3D gradient noise, fractal sums and cellular (Worley) noise.
 * Plain JS, no DOM, deterministic (fixed seed), so it runs the same in Node, a Worker and the browser.
 */

const TABLE_SIZE = 256; // permutation table length; coordinates wrap every 256 lattice cells
const TABLE_MASK = TABLE_SIZE - 1;
const DEFAULT_SEED = 1337; // any fixed seed; keeps demos identical on every build
const FBM_LACUNARITY = 2.03; // slightly off 2 so octave lattices do not line up (avoids grid artefacts)
const FBM_GAIN = 0.5; // amplitude falloff per octave (classic pink-ish fractal)
const GRADIENT_NOISE_SCALE = 0.97; // brings 3D gradient noise output close to [-1, 1]

/**
 * Pure function. Mulberry32 step: maps a 32-bit state to [0, 1).
 *
 * @param {number} state - 32-bit integer state
 * @returns {number} value in [0, 1)
 *
 * @example hash01(1) // 0.6270739405881613
 * @example hash01(2) // 0.7342509443406016
 */
export function hash01(state) {
  let t = (state + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Pure function. Builds a doubled permutation table (length 512) from a seed (Fisher-Yates with mulberry32).
 *
 * @param {number} seed
 * @returns {Uint8Array} 512 entries; perm[i] === perm[i + 256]
 *
 * @example makePermutation(1).length // 512
 * @example makePermutation(1)[3] === makePermutation(1)[259] // true
 */
export function makePermutation(seed) {
  const perm = new Uint8Array(TABLE_SIZE * 2);
  for (let i = 0; i < TABLE_SIZE; i++) perm[i] = i;
  for (let i = TABLE_SIZE - 1; i > 0; i--) {
    const j = Math.floor(hash01(seed * 7919 + i) * (i + 1));
    const t = perm[i]; perm[i] = perm[j]; perm[j] = t;
  }
  for (let i = 0; i < TABLE_SIZE; i++) perm[i + TABLE_SIZE] = perm[i];
  return perm;
}

const PERM = makePermutation(DEFAULT_SEED);

/**
 * Pure function. Dot product of one of 12 cube-edge gradients (picked by hash) with (x, y, z).
 *
 * @param {number} hash - permutation value
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example grad3(0, 1, 2, 3) // 3 (gradient (1,1,0))
 */
function grad3(hash, x, y, z) {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

/**
 * Pure function. Quintic fade curve 6t^5 - 15t^4 + 10t^3 (C2 continuous interpolation weight).
 *
 * @param {number} t - in [0, 1]
 * @returns {number}
 *
 * @example fade(0.5) // 0.5
 * @example fade(0.25) // 0.103515625
 */
function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Pure function. Improved Perlin gradient noise in 3D, roughly in [-1, 1], zero at lattice points.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 *
 * @example noise3(0, 0, 0) // 0
 * @example Math.abs(noise3(0.3, 1.7, 2.2)) < 1 // true
 */
export function noise3(x, y, z) {
  const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
  const X = fx & TABLE_MASK, Y = fy & TABLE_MASK, Z = fz & TABLE_MASK;
  x -= fx; y -= fy; z -= fz;
  const u = fade(x), v = fade(y), w = fade(z);
  const p = PERM;
  const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z;
  const B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
  const x1 = x - 1, y1 = y - 1, z1 = z - 1;
  const l0 = grad3(p[AA], x, y, z) + u * (grad3(p[BA], x1, y, z) - grad3(p[AA], x, y, z));
  const l1 = grad3(p[AB], x, y1, z) + u * (grad3(p[BB], x1, y1, z) - grad3(p[AB], x, y1, z));
  const l2 = grad3(p[AA + 1], x, y, z1) + u * (grad3(p[BA + 1], x1, y, z1) - grad3(p[AA + 1], x, y, z1));
  const l3 = grad3(p[AB + 1], x, y1, z1) + u * (grad3(p[BB + 1], x1, y1, z1) - grad3(p[AB + 1], x, y1, z1));
  const m0 = l0 + v * (l1 - l0);
  const m1 = l2 + v * (l3 - l2);
  return (m0 + w * (m1 - m0)) * GRADIENT_NOISE_SCALE;
}

/**
 * Pure function. Fractal Brownian motion: sum of `octaves` noise3 layers, normalised to roughly [-1, 1].
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} octaves - integer >= 1
 * @returns {number}
 *
 * @example fbm3(0, 0, 0, 1) // 0 (one octave is zero at a lattice point)
 * @example Math.abs(fbm3(1.3, 0.2, 5.1, 4)) < 1 // true
 */
export function fbm3(x, y, z, octaves) {
  let sum = 0, amp = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise3(x, y, z);
    norm += amp;
    amp *= FBM_GAIN;
    x = x * FBM_LACUNARITY + 17.1; y = y * FBM_LACUNARITY + 31.7; z = z * FBM_LACUNARITY + 5.3;
  }
  return sum / norm;
}

/**
 * Pure function. Ridged fractal noise in [0, 1]: sharp crests (1) along noise zero-crossings, good for crags.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} octaves - integer >= 1
 * @returns {number}
 *
 * @example ridged3(0, 0, 0, 1) // 1 (zero noise is a ridge crest)
 */
export function ridged3(x, y, z, octaves) {
  let sum = 0, amp = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    const r = 1 - Math.abs(noise3(x, y, z));
    sum += amp * r * r;
    norm += amp;
    amp *= FBM_GAIN;
    x = x * FBM_LACUNARITY + 11.3; y = y * FBM_LACUNARITY + 7.9; z = z * FBM_LACUNARITY + 23.1;
  }
  return sum / norm;
}

/**
 * Pure function. Hash of an integer lattice cell to a jittered feature point offset in [0, 1)^3 (written to out).
 *
 * @param {number} ix
 * @param {number} iy
 * @param {number} iz
 * @param {Float64Array} out - length >= 3
 * @returns {Float64Array} out
 *
 * @example cellPoint(0, 0, 0, new Float64Array(3))[0] < 1 // true
 */
function cellPoint(ix, iy, iz, out) {
  const h = Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791);
  out[0] = hash01(h);
  out[1] = hash01(h + 1013);
  out[2] = hash01(h + 2027);
  return out;
}

const scratchPoint = new Float64Array(3);
const scratchWorley = new Float64Array(2);

/**
 * Near-pure function (writes to the caller's `out` array and a module scratch buffer). Cellular (Worley) noise:
 * distances to the nearest (F1) and second-nearest (F2) jittered feature points. F2 - F1 is ~0 on cell borders,
 * which makes crack and scale patterns.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {Float64Array} [out] - length >= 2, receives [F1, F2]
 * @returns {Float64Array} [F1, F2]
 *
 * @example const [f1, f2] = worley3(0.5, 0.5, 0.5); f1 <= f2 // true
 */
export function worley3(x, y, z, out = scratchWorley) {
  const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
  let f1 = Infinity, f2 = Infinity;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const p = cellPoint(fx + dx, fy + dy, fz + dz, scratchPoint);
        const px = fx + dx + p[0] - x, py = fy + dy + p[1] - y, pz = fz + dz + p[2] - z;
        const d = px * px + py * py + pz * pz;
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
    }
  }
  out[0] = Math.sqrt(f1);
  out[1] = Math.sqrt(f2);
  return out;
}
