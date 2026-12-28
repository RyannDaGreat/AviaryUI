/**
 * Ray walking through the voxel grid (Amanatides and Woo DDA). One function finds what a ray hits (reverb scan), one sums
 * what a segment passes through (occlusion). Both read blocks through a `getBlock(x, y, z)` function and the tables of materials.js.
 * Unloaded columns read as -1; they count as a hit of unknown stone so that a scan at the edge of the loaded world does not see open sky.
 */
import {requireFinite} from "../finite.js";

/** Golden angle in radians; spaces points evenly around a sphere. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** Direction components smaller than this count as zero (the ray never crosses that axis). */
const AXIS_EPSILON = 1e-9;

/**
 * Pure function. n unit vectors spread evenly over the sphere (Fibonacci spiral), x y z interleaved.
 *
 * @param {number} n - number of directions
 * @returns {Float32Array} 3n values: (dx, dy, dz) per direction, y is up; the first has y near +1
 * @example fibonacciDirections(4) // 4 unit vectors, two above the horizon and two below
 */
export function fibonacciDirections(n) {
  const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), a = i * GOLDEN_ANGLE;
    out[3 * i] = Math.cos(a) * r; out[3 * i + 1] = y; out[3 * i + 2] = Math.sin(a) * r;
  }
  return out;
}

/**
 * Query (reads blocks; writes the result into `out`). Walks a ray from (ox, oy, oz) along the unit vector (dx, dy, dz) and stops at the first
 * block that `solid` marks (the start cell is skipped, so a ray can leave a cell it starts inside).
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {Uint8Array} solid - 1 per block id that stops rays (water counts when `liquid` is given and the ray started in air)
 * @param {Uint8Array|null} liquid - 1 per block id that is water, or null to let rays pass through water
 * @param {number} maxDist - blocks
 * @param {{id: number, axis: number}} out - receives the hit block id (-1 unloaded) and the axis (0 x, 1 y, 2 z) of the face the ray crossed
 * @returns {number} distance to the hit in blocks, or maxDist when nothing was hit
 * @example castRay(() => 0, solid, null, 0.5, 0.5, 0.5, 1, 0, 0, 10, out) // 10 (open air)
 */
export function castRay(getBlock, solid, liquid, ox, oy, oz, dx, dy, dz, maxDist, out) {
  requireFinite("castRay", ox, oy, oz, dx, dy, dz, maxDist); // a NaN position never reaches maxDist or a hit: the loop below would never end, and an infinite maxDist never ends in open sky
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
  const deltaX = Math.abs(dx) < AXIS_EPSILON ? Infinity : Math.abs(1 / dx), deltaY = Math.abs(dy) < AXIS_EPSILON ? Infinity : Math.abs(1 / dy), deltaZ = Math.abs(dz) < AXIS_EPSILON ? Infinity : Math.abs(1 / dz);
  let nextX = deltaX === Infinity ? Infinity : (dx > 0 ? x + 1 - ox : ox - x) * deltaX;
  let nextY = deltaY === Infinity ? Infinity : (dy > 0 ? y + 1 - oy : oy - y) * deltaY;
  let nextZ = deltaZ === Infinity ? Infinity : (dz > 0 ? z + 1 - oz : oz - z) * deltaZ;
  for (;;) {
    let t, axis;
    if (nextX < nextY && nextX < nextZ) { t = nextX; nextX += deltaX; x += stepX; axis = 0; }
    else if (nextY < nextZ) { t = nextY; nextY += deltaY; y += stepY; axis = 1; }
    else { t = nextZ; nextZ += deltaZ; z += stepZ; axis = 2; }
    if (t >= maxDist) return maxDist;
    const id = getBlock(x, y, z);
    if (id < 0) { out.id = -1; out.axis = axis; return t; }
    if (id > 0 && (solid[id] === 1 || (liquid !== null && liquid[id] === 1))) { out.id = id; out.axis = axis; return t; }
  }
}

/**
 * Query (reads blocks; writes `out`). What sound loses passing from A to B: every solid block strictly between the two cells
 * adds its dB loss and its muffling octaves. The cells holding A and B themselves are free (a source set in the middle of a block is not blocked by it).
 *
 * @param {Float32Array} loss - dB per block id
 * @param {Float32Array} muffle - octaves per block id
 * @param {{loss: number, muffle: number, blocks: number, mid: number[]}} out - `mid` receives the centre (x, y, z) between the first and the last blocking cell
 * @returns {{loss: number, muffle: number, blocks: number, mid: number[]}} out
 */
export function segmentLoss(getBlock, solid, loss, muffle, ax, ay, az, bx, by, bz, out) {
  requireFinite("segmentLoss", ax, ay, az, bx, by, bz); // a NaN end never equals the cell the loop looks for
  out.loss = 0; out.muffle = 0; out.blocks = 0;
  let firstX = 0, firstY = 0, firstZ = 0;
  const vx = bx - ax, vy = by - ay, vz = bz - az, len = Math.hypot(vx, vy, vz);
  if (len < AXIS_EPSILON) return out;
  const dx = vx / len, dy = vy / len, dz = vz / len;
  let x = Math.floor(ax), y = Math.floor(ay), z = Math.floor(az);
  const endX = Math.floor(bx), endY = Math.floor(by), endZ = Math.floor(bz);
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
  const deltaX = Math.abs(dx) < AXIS_EPSILON ? Infinity : Math.abs(1 / dx), deltaY = Math.abs(dy) < AXIS_EPSILON ? Infinity : Math.abs(1 / dy), deltaZ = Math.abs(dz) < AXIS_EPSILON ? Infinity : Math.abs(1 / dz);
  let nextX = deltaX === Infinity ? Infinity : (dx > 0 ? x + 1 - ax : ax - x) * deltaX;
  let nextY = deltaY === Infinity ? Infinity : (dy > 0 ? y + 1 - ay : ay - y) * deltaY;
  let nextZ = deltaZ === Infinity ? Infinity : (dz > 0 ? z + 1 - az : az - z) * deltaZ;
  for (;;) {
    let t;
    if (nextX < nextY && nextX < nextZ) { t = nextX; nextX += deltaX; x += stepX; }
    else if (nextY < nextZ) { t = nextY; nextY += deltaY; y += stepY; }
    else { t = nextZ; nextZ += deltaZ; z += stepZ; }
    if (t >= len || (x === endX && y === endY && z === endZ)) return out;
    const id = getBlock(x, y, z);
    if (id > 0 && solid[id] === 1) {
      if (out.blocks === 0) { firstX = x; firstY = y; firstZ = z; }
      out.loss += loss[id]; out.muffle += muffle[id]; out.blocks++;
      out.mid[0] = (firstX + x) / 2 + 0.5; out.mid[1] = (firstY + y) / 2 + 0.5; out.mid[2] = (firstZ + z) / 2 + 0.5;
    }
  }
}
