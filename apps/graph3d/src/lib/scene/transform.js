// Math box -> display (world) transform. Pure helpers, no three.js.
//
// Math axes: x right, y away, z up. three.js world is Y-up, so math (x, y, z) maps to world (x, z, -y)
// (a proper rotation, so handedness is kept). The math box is centred at the world origin and scaled
// so its longest side spans DISPLAY_SIZE world units.

/** Side length (world units) of the display cube; everything else (camera distance, arrow sizes) is relative to it. */
export const DISPLAY_SIZE = 2;

const AXES = ["x", "y", "z"];

/**
 * Pure function. Checks a bounds object and returns it as three [lo, hi] number pairs.
 *
 * @param {{x: number[], y: number[], z: number[]}} bounds - math box, each [lo, hi] with lo < hi
 * @returns {number[][]} [[xlo, xhi], [ylo, yhi], [zlo, zhi]]
 *
 * @example boundsList({x: [-5, 5], y: [0, 1], z: [-2, 2]}) // [[-5, 5], [0, 1], [-2, 2]]
 * @example boundsList({x: [1, 1], y: [0, 1], z: [0, 1]}) // throws "bounds.x must have lo < hi, got [1, 1]"
 */
export function boundsList(bounds) {
  return AXES.map((axis) => {
    const range = bounds[axis];
    if (!range || !(Number(range[0]) < Number(range[1])))
      throw new Error(`bounds.${axis} must have lo < hi, got [${range}]`);
    return [Number(range[0]), Number(range[1])];
  });
}

/**
 * Pure function. World units per math unit along math x, y, z.
 * 'cube' stretches each axis to DISPLAY_SIZE; 'equal' keeps one unit the same length on every axis.
 *
 * @param {{x: number[], y: number[], z: number[]}} bounds
 * @param {'cube'|'equal'} aspect
 * @returns {number[]} [sx, sy, sz]
 *
 * @example displayScale({x: [-10, 10], y: [-1, 1], z: [0, 4]}, 'cube')  // [0.1, 1, 0.5]
 * @example displayScale({x: [-10, 10], y: [-1, 1], z: [0, 4]}, 'equal') // [0.1, 0.1, 0.1]
 */
export function displayScale(bounds, aspect) {
  const spans = boundsList(bounds).map(([lo, hi]) => hi - lo);
  if (aspect === "cube") return spans.map((s) => DISPLAY_SIZE / s);
  if (aspect === "equal") return spans.map(() => DISPLAY_SIZE / Math.max(...spans));
  throw new Error(`aspect must be 'cube' or 'equal', got ${aspect}`);
}

/**
 * Pure function. Column-major 4x4 matrix (three.js Matrix4.elements order) taking math points to world:
 * world = (sx (x - cx), sz (z - cz), -sy (y - cy)).
 *
 * @param {{x: number[], y: number[], z: number[]}} bounds
 * @param {'cube'|'equal'} aspect
 * @returns {number[]} 16 numbers
 *
 * @example displayMatrix({x: [0, 2], y: [0, 2], z: [0, 2]}, 'cube')
 * // [1,0,0,0, 0,0,-1,0, 0,1,0,0, -1,-1,1,1]
 */
export function displayMatrix(bounds, aspect) {
  const [sx, sy, sz] = displayScale(bounds, aspect);
  const [cx, cy, cz] = boundsList(bounds).map(([lo, hi]) => (lo + hi) / 2);
  return [sx, 0, 0, 0, 0, 0, -sy, 0, 0, sz, 0, 0, -sx * cx, -sz * cz, sy * cy, 1];
}

/**
 * Pure function. Maps one math point to world coordinates (same transform as displayMatrix).
 *
 * @param {number[]} p - [x, y, z] math
 * @param {{x: number[], y: number[], z: number[]}} bounds
 * @param {'cube'|'equal'} aspect
 * @returns {number[]} [X, Y, Z] world
 *
 * @example mathToWorld([2, 2, 2], {x: [0, 2], y: [0, 2], z: [0, 2]}, 'cube') // [1, 1, -1]
 */
export function mathToWorld(p, bounds, aspect) {
  const m = displayMatrix(bounds, aspect);
  return [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
}

/**
 * Pure function. Inverse of mathToWorld.
 *
 * @param {number[]} w - [X, Y, Z] world
 * @param {{x: number[], y: number[], z: number[]}} bounds
 * @param {'cube'|'equal'} aspect
 * @returns {number[]} [x, y, z] math
 *
 * @example worldToMath([1, 1, -1], {x: [0, 2], y: [0, 2], z: [0, 2]}, 'cube') // [2, 2, 2]
 */
export function worldToMath(w, bounds, aspect) {
  const [sx, sy, sz] = displayScale(bounds, aspect);
  const [cx, cy, cz] = boundsList(bounds).map(([lo, hi]) => (lo + hi) / 2);
  return [w[0] / sx + cx, -w[2] / sy + cy, w[1] / sz + cz];
}

/**
 * Pure function. Half extents of the box in WORLD axes (X, Y up, Z).
 *
 * @param {{x: number[], y: number[], z: number[]}} bounds
 * @param {'cube'|'equal'} aspect
 * @returns {number[]} [hX, hY, hZ]
 *
 * @example worldHalfExtents({x: [-10, 10], y: [-1, 1], z: [0, 4]}, 'equal') // [1, 0.2, 0.1]
 */
export function worldHalfExtents(bounds, aspect) {
  const [sx, sy, sz] = displayScale(bounds, aspect);
  const [rx, ry, rz] = boundsList(bounds).map(([lo, hi]) => hi - lo);
  return [(sx * rx) / 2, (sz * rz) / 2, (sy * ry) / 2];
}

/**
 * Pure function. True when a math point lies inside the box, allowing a relative slack per axis.
 *
 * @param {number[]} p - [x, y, z] math
 * @param {{x: number[], y: number[], z: number[]}} bounds
 * @param {number} slack - fraction of each axis span allowed outside
 * @returns {boolean}
 *
 * @example insideBounds([0, 0, 2.01], {x: [-1, 1], y: [-1, 1], z: [-2, 2]}, 0.01) // true
 * @example insideBounds([0, 0, 2.5], {x: [-1, 1], y: [-1, 1], z: [-2, 2]}, 0.01)  // false
 */
export function insideBounds(p, bounds, slack) {
  return boundsList(bounds).every(([lo, hi], i) => {
    const pad = (hi - lo) * slack;
    return p[i] >= lo - pad && p[i] <= hi + pad;
  });
}
