/**
 * Where rain puddles sit. The shader (weather/wet.js) and the game code (footsteps, splashes) must agree on this, so there is ONE definition
 * of the puddle noise here: an integer hash and value noise written once in JS and once in GLSL with the same constants (`PUDDLE_GLSL`).
 * The old noise used `fract(sin(..))`, which gives different numbers on a GPU and in JS; an integer hash is exact on both.
 *
 * A puddle is a cell of 1/PUDDLE_GRID block where the noise is below a share of the puddle level (0..1, the weather's wetness: it rises in
 * rain and falls when the rain stops, so the puddles grow and shrink in the same places every time). Only open ground can hold one.
 */

/** Blob size in blocks (the noise runs at this many cells per block: smaller numbers, bigger puddles), the fine noise scale and its offset, and the weight of the big blobs. */
export const PUDDLE_SCALE = 0.22, FINE_SCALE = 0.9, FINE_OFFSET = 7, BLOB_WEIGHT = 0.65;
/** Cells per block the puddle edges snap to (pixels of 1/8 block, like the rest of the game's pixel art). */
export const PUDDLE_GRID = 8;
/** Share of the puddle level that becomes puddle area (the noise is below this at that share of flat ground). */
export const PUDDLE_SHARE = 0.55;
/** Constants of the integer hash (odd 32 bit numbers that mix well; the GLSL below uses the same ones). */
const HASH_X = 1597334677, HASH_Z = 3812015801, HASH_A = 2246822519, HASH_B = 3266489917;
/** The hash keeps 24 bits: a float32 holds that many exactly, so JS and GLSL return the same number. */
const HASH_RANGE = 16777216;

/**
 * Pure function. Hash of an integer cell to [0, 1) with 24 bits.
 *
 * @example cellHash(0, 0) === cellHash(0, 0) // true: no state
 * @example cellHash(3, 4) !== cellHash(4, 3) // true
 * @example cellHash(-1, 5) >= 0 && cellHash(-1, 5) < 1 // true: negative cells work
 */
export function cellHash(ix, iz) {
  let h = (Math.imul(ix, HASH_X) ^ Math.imul(iz, HASH_Z)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), HASH_A) >>> 0;
  h = Math.imul(h ^ (h >>> 13), HASH_B) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return (h >>> 8) / HASH_RANGE;
}

/**
 * Pure function. Smooth value noise in [0, 1) at a point (bilinear between the hashes of the four cell corners, smoothstep weights).
 *
 * @example valueNoise(2, 3) === cellHash(2, 3) // true: on a lattice point it is the corner's hash
 * @example Math.abs(valueNoise(2.5, 3) - (cellHash(2, 3) + cellHash(3, 3)) / 2) < 1e-12 // true: halfway between two corners is their mean
 */
export function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = cellHash(ix, iz), b = cellHash(ix + 1, iz), c = cellHash(ix, iz + 1), d = cellHash(ix + 1, iz + 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

/**
 * Pure function. The puddle noise at a world point, 0..1: low values are where puddles form first. The point is snapped to the 1/PUDDLE_GRID cell.
 *
 * @example puddleNoise(10.01, 20.01) === puddleNoise(10.1, 20.1) // true: one cell of 1/8 block has one value
 */
export function puddleNoise(x, z) {
  const qx = Math.floor(x * PUDDLE_GRID) / PUDDLE_GRID, qz = Math.floor(z * PUDDLE_GRID) / PUDDLE_GRID;
  return valueNoise(qx * PUDDLE_SCALE, qz * PUDDLE_SCALE) * BLOB_WEIGHT + valueNoise(qx * FINE_SCALE + FINE_OFFSET, qz * FINE_SCALE + FINE_OFFSET) * (1 - BLOB_WEIGHT);
}

/**
 * Pure function. Whether there is a puddle at a world point.
 *
 * @param {number} x @param {number} z - world position in blocks
 * @param {number} level - puddle level 0..1 (the weather's `puddle`; 0 is dry ground)
 * @param {boolean} [open] - the point is open to the sky (a roof or a tree keeps the rain off: no puddle under it)
 * @returns {boolean}
 *
 * @example inPuddle(10.5, 20.5, 0, true) // false: no rain yet
 * @example inPuddle(10.5, 20.5, 1, false) // false: under a roof
 * @example inPuddle(-7.2, 3.9, 0.6, true) === inPuddle(-7.2, 3.9, 0.6, true) // true: the same places every time
 */
export function inPuddle(x, z, level, open = true) {
  return open && puddleNoise(x, z) <= level * PUDDLE_SHARE;
}

/**
 * GLSL for the chunk shader: `puddleNoiseAt(worldXZ)` is `puddleNoise` above, line for line. WebGL2 shaders are GLSL ES 3.00, which has
 * 32 bit unsigned integers that wrap, like `Math.imul(..) >>> 0`.
 */
export const PUDDLE_GLSL = `
float puddleHash(vec2 cell) {
  uvec2 u = uvec2(ivec2(cell));
  uint h = u.x * ${HASH_X}u ^ u.y * ${HASH_Z}u;
  h = (h ^ (h >> 15u)) * ${HASH_A}u;
  h = (h ^ (h >> 13u)) * ${HASH_B}u;
  h = h ^ (h >> 16u);
  return float(h >> 8u) / ${HASH_RANGE}.0;
}
float puddleValue(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(puddleHash(i), puddleHash(i + vec2(1.0, 0.0)), f.x), mix(puddleHash(i + vec2(0.0, 1.0)), puddleHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float puddleNoiseAt(vec2 wp) {
  vec2 q = floor(wp * ${PUDDLE_GRID.toFixed(1)}) / ${PUDDLE_GRID.toFixed(1)};
  return puddleValue(q * ${PUDDLE_SCALE.toFixed(2)}) * ${BLOB_WEIGHT.toFixed(2)} + puddleValue(q * ${FINE_SCALE.toFixed(2)} + ${FINE_OFFSET.toFixed(1)}) * ${(1 - BLOB_WEIGHT).toFixed(2)};
}`;
