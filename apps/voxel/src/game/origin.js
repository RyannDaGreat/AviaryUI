/**
 * The render origin: how the renderer keeps every number the GPU sees small, however far from (0, 0, 0) the player is.
 *
 * A float32 has 24 bits of mantissa: at 1e7 blocks its steps are 1 block wide, so a position held in one jiggles or snaps to whole blocks.
 * Blocks are whole numbers, so a world position is kept as an integer part and a small part:
 *   world = origin + local
 * `origin` is a multiple of ORIGIN_STEP (an integer, exact in a float32 and in a JS number), `local` is the distance from it, a few thousand
 * blocks at most. Everything is worked out in JS float64 (exact for integers up to 2^53) and only the small `local` numbers go to the GPU.
 * Shaders read a position as `camera-relative + uCamLocal` (shaders/frame.js), cell hashes add the origin back as an integer.
 *
 * Hard limits, with their reasons:
 * - 2^31 blocks: world.js reads cells with `x >> 4` and `x & 15`, which are 32 bit integer operations in JS.
 * - 2^53 blocks: where a JS number stops being exact for integers.
 */

/**
 * Blocks between two possible origins. A multiple of the chunk size (16), so a chunk never straddles two frames, and small enough that the
 * local part stays under about 5000 blocks (a float32 step there is 0.0005 blocks, a twentieth of a pixel at arm's length).
 */
export const ORIGIN_STEP = 4096;

/**
 * Pure function. The origin to use for a camera position: the old one while the camera is within one ORIGIN_STEP of it (so the frame does
 * not flip back and forth at a border), else the multiple of ORIGIN_STEP nearest the camera.
 *
 * @param {number} position - camera coordinate along one axis
 * @param {number} current - origin in use along that axis
 * @returns {number}
 *
 * @example originFor(100, 0) // 0 (near the origin: nothing changes)
 * @example originFor(10_000_000.5, 0) // 9998336 (the multiple of 4096 nearest 1e7)
 * @example originFor(9_998_636, 9_998_336) // 9998336 (still inside the step: kept)
 */
export function originFor(position, current) {
  return Math.abs(position - current) <= ORIGIN_STEP ? current : Math.round(position / ORIGIN_STEP) * ORIGIN_STEP;
}

/**
 * Pure function. The origin for a camera position along all three axes.
 *
 * @param {number[]} position - [x, y, z]
 * @param {number[]} current - [x, y, z] origin in use
 * @returns {number[]} [x, y, z], each a multiple of ORIGIN_STEP
 *
 * @example originFor3([5, 70, -9000], [0, 0, 0]) // [0, 0, -8192]
 */
export const originFor3 = (position, current) => position.map((p, i) => originFor(p, current[i]));

/**
 * Pure function. A world position as the GPU sees it: relative to the origin. Exact in float64 for any integer origin, and the result is
 * small, so a float32 holds it to 1 / 2000 of a block.
 *
 * @param {number[]} point - [x, y, z] in world blocks
 * @param {number[]} origin - [x, y, z] from originFor3
 * @returns {number[]} [x, y, z] relative to the origin
 *
 * @example toLocal([9_998_337.5, 64, 3], [9_998_336, 0, 0]) // [1.5, 64, 3]
 */
export const toLocal = (point, origin) => point.map((p, i) => p - origin[i]);

/**
 * Pure function. Splits a world coordinate into the origin it belongs to and the local part.
 *
 * @param {number} x - world coordinate (a number, an integer block plus a fraction)
 * @returns {{origin: number, local: number}} x === origin + local
 *
 * @example splitCoordinate(9_998_337.5) // {origin: 9998336, local: 1.5}
 * @example splitCoordinate(-5000.25) // {origin: -4096, local: -904.25}
 */
export function splitCoordinate(x) {
  const origin = Math.round(x / ORIGIN_STEP) * ORIGIN_STEP;
  return {origin, local: x - origin};
}

/**
 * Pure function. Splits a world point for a shader uniform pair (hi, lo): hi is a multiple of ORIGIN_STEP (x and z; y is 0, the origin's y) and lo the small
 * rest, so `hi - uOrigin + lo` is the point's frame position (GLSL `frameFromSplit`) whatever the origin is now: no write order against the origin's moves.
 *
 * @param {number[]} point - [x, y, z] world
 * @returns {{hi: number[], lo: number[]}} point === hi + lo, each [x, y, z]
 *
 * @example splitPoint([9_998_337.5, 64, -5000.25]) // {hi: [9998336, 0, -4096], lo: [1.5, 64, -904.25]}
 * @example splitPoint([3, 70, 4]) // {hi: [0, 0, 0], lo: [3, 70, 4]}
 */
export function splitPoint([x, y, z]) {
  const sx = splitCoordinate(x), sz = splitCoordinate(z);
  return {hi: [sx.origin, 0, sz.origin], lo: [sx.local, y, sz.local]};
}

/**
 * Pure function. The integer cell offset a shader adds to the cells it computes in the local frame, so a hash of a cell is the same number
 * whatever the origin is: cell_in_world = cell_in_frame + origin * scale. Exact when origin * scale is a whole number (scale a whole number or a
 * power of two up to ORIGIN_STEP).
 *
 * @param {number} origin - one axis of the origin
 * @param {number} scale - cells per block (1 for block cells, 16 for texel cells, 0.5 for cells two blocks wide)
 * @returns {number} an integer, as a JS number
 *
 * @example cellOffset(9_998_336, 16) // 159973376
 * @example cellOffset(8192, 0.5) // 4096
 */
export function cellOffset(origin, scale) {
  const cells = origin * scale;
  if (!Number.isInteger(cells)) throw new Error(`cellOffset: origin ${origin} times scale ${scale} is not a whole number of cells`);
  return cells;
}
