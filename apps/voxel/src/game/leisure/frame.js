/**
 * Table-local coordinates for the games of the alley (bowling lanes, pool tables). A frame has an origin on the ground plane (world x, z) and a
 * unit direction `a` along the game's long axis. `u` runs along `a`; `v` runs along (-az, ax), the axis turned a quarter turn (so toward +z when `a` is +x).
 * Every function writes into an `out` array you give it: they run every frame while a player aims, so they must not allocate.
 */

/**
 * Pure function. A frame: origin (ox, oz), unit axis (ax, az) and the size of one frame unit in blocks (`k`: a table of 2 by 1 units is 2k by k blocks; 1 for the small ones).
 *
 * @example makeFrame(10, 20, 0, 1) // {ox: 10, oz: 20, ax: 0, az: 1, k: 1}
 * @example makeFrame(10, 20, 0, 1, 1.5).k // 1.5
 */
export const makeFrame = (ox, oz, ax, az, k = 1) => ({ox, oz, ax, az, k});

/**
 * Near-pure function (writes `out`). A world point as [u, v] of a frame.
 *
 * @param {{ox: number, oz: number, ax: number, az: number}} f
 * @param {number} x @param {number} z - world position
 * @param {number[]} out - [u, v]
 * @returns {number[]} out
 *
 * @example toLocal(makeFrame(10, 20, 0, 1), 10.25, 22, []) // [2, -0.25]  (the frame looks along +z, so v grows toward -x)
 */
export function toLocal(f, x, z, out) {
  const dx = (x - f.ox) / f.k, dz = (z - f.oz) / f.k;
  out[0] = dx * f.ax + dz * f.az;
  out[1] = -dx * f.az + dz * f.ax;
  return out;
}

/**
 * Near-pure function (writes `out`). A local point as world [x, z]; the inverse of `toLocal`.
 *
 * @example toWorld(makeFrame(10, 20, 0, 1), 2, 0.25, []) // [9.75, 22]
 * @example toWorld(makeFrame(10, 20, 0, 1, 2), 2, 0.25, []) // [9.5, 24]
 */
export function toWorld(f, u, v, out) {
  out[0] = f.ox + (u * f.ax - v * f.az) * f.k;
  out[1] = f.oz + (u * f.az + v * f.ax) * f.k;
  return out;
}

/**
 * Near-pure function (writes `out`). Where a ray from `eye` along `dir` crosses the horizontal plane at height `y`, as [x, z]. Returns false (and leaves `out`)
 * when the ray never reaches the plane in front of the eye.
 *
 * @param {number[]} eye - [x, y, z] @param {number[]} dir - [dx, dy, dz] @param {number} y @param {number[]} out - [x, z]
 *
 * @example const out = []; planePoint([0, 2, 0], [0, -0.5, -1], 1, out); out // [0, -2]
 * @example planePoint([0, 2, 0], [0, 0.5, -1], 1, []) // false (looking up)
 */
export function planePoint(eye, dir, y, out) {
  if (dir[1] === 0) return false;
  const t = (y - eye[1]) / dir[1];
  if (t <= 0) return false;
  out[0] = eye[0] + dir[0] * t; out[1] = eye[2] + dir[2] * t;
  return true;
}

/**
 * Pure function. The number rounded to a fixed number of decimals. Shots are rounded before they are simulated and sent, so every player
 * runs the exact same numbers.
 *
 * @example quantize(0.123456789, 10000) // 0.1235
 */
export const quantize = (value, scale) => Math.round(value * scale) / scale;
