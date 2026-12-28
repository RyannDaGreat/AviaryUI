/**
 * Small grids for planning a village: a lazily filled height survey of the ground, and a keyed set of cells. Plans are made once per
 * generator and then drawn into every column they touch, so everything a draw needs is stored here as plain numbers.
 */
import {SEA} from "../../constants.js";

/** Marks a survey cell that was not read yet (a height never equals it). */
const UNSET = -32768;

/**
 * Query. A lazily filled height survey of the ground in a square around (cx, cz): `h(x, z)` is the generator's surfaceY (the top ground
 * block, trees ignored), read at most once per cell inside the square.
 *
 * @param {object} gen - terrain generator (surfaceY)
 * @param {number} cx - centre x
 * @param {number} cz - centre z
 * @param {number} R - half size of the square
 * @returns {{h: (x: number, z: number) => number, mean: (x: number, z: number, r: number) => number, inside: (x: number, z: number) => boolean,
 *   range: (rect: number[]) => number[], wet: (x: number, z: number) => boolean, cx: number, cz: number, R: number}}
 */
export function makeSurvey(gen, cx, cz, R) {
  const side = 2 * R + 1, grid = new Int16Array(side * side).fill(UNSET);
  const inside = (x, z) => Math.abs(x - cx) <= R && Math.abs(z - cz) <= R;
  const h = (x, z) => {
    if (!inside(x, z)) return gen.surfaceY(x, z);
    const i = (z - cz + R) * side + (x - cx + R);
    return grid[i] === UNSET ? (grid[i] = gen.surfaceY(x, z)) : grid[i];
  };
  /** Query. Mean height over the square of half size r around (x, z), rounded. */
  const mean = (x, z, r) => {
    let sum = 0, n = 0;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { sum += h(x + dx, z + dz); n++; }
    return Math.round(sum / n);
  };
  /** Query. [lowest, highest] ground over an inclusive world rectangle [x0, z0, x1, z1]. */
  const range = r => {
    let lo = Infinity, hi = -Infinity;
    for (let z = r[1]; z <= r[3]; z++) for (let x = r[0]; x <= r[2]; x++) { const y = h(x, z); if (y < lo) lo = y; if (y > hi) hi = y; }
    return [lo, hi];
  };
  /** Query. Whether the ground at (x, z) lies under the sea or too close above it to build on dry ground. */
  const wet = (x, z) => h(x, z) < SEA + 2;
  return {h, mean, inside, range, wet, cx, cz, R};
}

/**
 * Pure function. The key of a cell in a CellSet. Cells are small integers, so the key packs them without strings.
 * @example cellKey(3, -4) === cellKey(3, -4) // true
 */
export const cellKey = (x, z) => (x + 32768) * 65536 + (z + 32768);

/**
 * Pure function. A keyed set of grid cells with a value each (a height, a use). Lookups cost one Map read.
 *
 * @returns {{set: (x: number, z: number, v: any) => void, get: (x: number, z: number) => any, has: (x: number, z: number) => boolean,
 *   cells: () => Array<[number, number, any]>, size: () => number}}
 *
 * @example const s = cellSet(); s.set(2, 3, "path"); s.get(2, 3) // "path"
 */
export function cellSet() {
  const m = new Map();
  return {
    set: (x, z, v) => { m.set(cellKey(x, z), [x, z, v]); },
    get: (x, z) => m.get(cellKey(x, z))?.[2],
    has: (x, z) => m.has(cellKey(x, z)),
    cells: () => [...m.values()],
    size: () => m.size,
  };
}

/**
 * Pure function. The bounding rectangle [x0, z0, x1, z1] of a list of cells and rectangles' corners.
 * @example boundsOf([[0, 5], [4, -2]]) // [0, -2, 4, 5]
 */
export const boundsOf = pts => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];

/**
 * Pure function. Whether an inclusive rectangle holds a cell.
 * @example inRect([0, 0, 4, 4], 2, 3) // true
 */
export const inRect = (r, x, z) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
