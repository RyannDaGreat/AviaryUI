/**
 * Pure helpers for growing a village the way old towns grew: a blob-shaped square, lanes that wander out from it, heights that follow
 * the lanes outward one block per cell, and stairs where a lane climbs. Nothing here reads the terrain or draws.
 */
import {STEP} from "../kit.js";
import {cellKey} from "./grid.js";

/**
 * Pure function of the random stream. `n` angles round a circle, evenly spaced but each pushed sideways by up to `jitter` of a gap, from a random start.
 *
 * @param {number} n - how many angles
 * @param {() => number} rnd - random floats
 * @param {number} [jitter] - the most an angle strays, as a share of the gap between neighbours (0 = even)
 * @returns {number[]} angles in radians, ascending from the start
 *
 * @example spreadAngles(4, () => 0.5, 0) // [3.141592653589793, 4.71238898038469, 6.283185307179586, 7.853981633974483]
 */
export function spreadAngles(n, rnd, jitter = 0.3) {
  const base = rnd() * 2 * Math.PI, gap = 2 * Math.PI / n;
  return Array.from({length: n}, (_, i) => base + (i + (rnd() * 2 - 1) * jitter) * gap);
}

/**
 * Pure function of the random stream. An irregular round blob (a village square): its radius at each angle is `r0` bent by two sine waves.
 *
 * @param {number} cx @param {number} cz - centre cell
 * @param {number} r0 - mean radius in cells
 * @param {() => number} rnd - random floats
 * @param {number} [wobble] - how far the radius strays, as a share of r0
 * @returns {{radiusAt: (angle: number) => number, cells: number[][]}} cells [[x, z], ...] inside the blob, row by row
 *
 * @example blob(0, 0, 3, () => 0, 0).cells.length // 29 (a plain disc of radius 3)
 * @example blob(0, 0, 3, () => 0.5, 0.3).radiusAt(0) // 3.0 (the waves cancel here)
 */
export function blob(cx, cz, r0, rnd, wobble = 0.3) {
  const p1 = rnd() * 2 * Math.PI, p2 = rnd() * 2 * Math.PI;
  const radiusAt = a => r0 * (1 + wobble * (0.6 * Math.sin(2 * a + p1) + 0.4 * Math.sin(3 * a + p2)));
  const reach = Math.ceil(r0 * (1 + wobble)), cells = [];
  for (let z = cz - reach; z <= cz + reach; z++) for (let x = cx - reach; x <= cx + reach; x++) {
    if (Math.hypot(x - cx, z - cz) <= radiusAt(Math.atan2(z - cz, x - cx))) cells.push([x, z]);
  }
  return {radiusAt, cells};
}

/**
 * Pure function. The cells of a lane path made `width` cells wide (1 or 2): a second cell on the +z side of a sideways step and on the +x side
 * of a straight one. Every cell carries the natural height of the path cell it grew from, so the two cells of a step get the same height.
 *
 * @param {number[][]} path - centre cells [[x, z], ...]
 * @param {number} width - 1 or 2
 * @param {(x: number, z: number) => number} natural - natural ground height
 * @returns {number[][]} [[x, z, naturalHeight], ...], path cells first
 *
 * @example thicken([[0, 0], [1, 0], [1, 1]], 2, () => 5) // [[0, 0, 5], [1, 0, 5], [1, 1, 5], [0, 1, 5], [2, 0, 5]]
 * @example thicken([[0, 0], [1, 0]], 1, () => 5) // [[0, 0, 5], [1, 0, 5]]
 */
export function thicken(path, width, natural) {
  const out = path.map(([x, z]) => [x, z, natural(x, z)]);
  if (width < 2) return out;
  path.forEach(([x, z], i) => {
    const next = path[i + 1];
    if (!next) return;
    const horizontal = next[0] !== x;
    out.push(horizontal ? [x, z + 1, natural(x, z)] : [x + 1, z, natural(x, z)]);
  });
  return out;
}

/**
 * Pure function. Ground heights for a web of lane cells that never change by more than one block between neighbours: the fixed cells
 * (the square) keep their height, and every other cell, reached breadth first from them, takes its natural height pulled to within one block
 * of the cell it was reached from. Throws when a cell cannot be reached from a fixed one (a lane that hangs loose).
 *
 * @param {Array<[number, number, number, number?]>} cells - [x, z, naturalHeight, fixedHeight?]
 * @returns {number[]} one height per cell
 *
 * @example assignHeights([[0, 0, 9, 10], [1, 0, 14], [2, 0, 14], [3, 0, 14]]) // [10, 11, 12, 13]
 * @example assignHeights([[0, 0, 9, 10], [1, 0, 8]]) // [10, 9]
 */
export function assignHeights(cells) {
  const index = new Map(cells.map(([x, z], i) => [cellKey(x, z), i])), y = new Array(cells.length).fill(null), queue = [];
  cells.forEach((c, i) => { if (c[3] !== undefined) { y[i] = c[3]; queue.push(i); } });
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q], [x, z] = cells[i];
    for (const [dx, dz] of STEP) {
      const j = index.get(cellKey(x + dx, z + dz));
      if (j === undefined || y[j] !== null) continue;
      y[j] = Math.max(y[i] - 1, Math.min(y[i] + 1, cells[j][2]));
      queue.push(j);
    }
  }
  const loose = y.findIndex(v => v === null);
  if (loose >= 0) throw new Error(`villages: lane cell ${cells[loose][0]},${cells[loose][1]} is not joined to the square`);
  return y;
}

/**
 * Pure function. The stair facing of every cell: a cell one block higher than a neighbour is a stair that climbs from that neighbour
 * (facing 0 n, 1 e, 2 s, 3 w is the direction of the climb); -1 where no neighbour is lower. Cells of one level next to each other stay flat.
 *
 * @param {number[][]} cells - [[x, z], ...]
 * @param {number[]} ys - height of each cell
 * @returns {number[]}
 *
 * @example stairFacings([[0, 0], [1, 0], [2, 0]], [5, 5, 6]) // [-1, -1, 1] (the east end climbs east)
 * @example stairFacings([[0, 0], [1, 0]], [7, 6]) // [3, -1] (the west end is higher: it climbs west)
 */
export function stairFacings(cells, ys) {
  const index = new Map(cells.map(([x, z], i) => [cellKey(x, z), i]));
  return cells.map(([x, z], i) => {
    for (const [f, [dx, dz]] of STEP.entries()) {
      const j = index.get(cellKey(x - dx, z - dz)); // the neighbour the climb starts from lies behind the cell
      if (j !== undefined && ys[j] === ys[i] - 1) return f;
    }
    return -1;
  });
}

/**
 * Pure function. The cells of a loop inside a blob, `inset` cells in from its edge, one cell apart round the ring: where houses on a
 * square face out from.
 *
 * @param {number} cx @param {number} cz - centre
 * @param {(angle: number) => number} radiusAt - blob radius by angle
 * @param {number} inset - cells in from the edge
 * @returns {number[][]} [[x, z], ...] in walking order, no cell twice in a row
 *
 * @example rimCells(0, 0, () => 5, 1).length // 32
 * @example rimCells(0, 0, () => 5, 1)[0] // [4, 0]
 */
export function rimCells(cx, cz, radiusAt, inset) {
  const steps = Math.ceil(2 * Math.PI * (radiusAt(0) - inset) * 1.5), out = [];
  for (let i = 0; i < steps; i++) {
    const a = i * 2 * Math.PI / steps, r = radiusAt(a) - inset, c = [Math.round(cx + Math.cos(a) * r), Math.round(cz + Math.sin(a) * r)], last = out[out.length - 1];
    if (!last || last[0] !== c[0] || last[1] !== c[1]) out.push(c);
  }
  return out;
}

/**
 * Pure function. Mean length of the maximal straight runs (horizontal or vertical, 2 or more cells) of a set of cells: how straight and gridlike a street web is (long runs) or how much it winds (short runs).
 *
 * @param {number[][]} cells - [[x, z], ...]
 * @returns {number} mean length of the maximal horizontal and vertical runs of 2 or more cells; 0 when there is none
 *
 * @example meanRun([[0, 0], [1, 0], [2, 0], [3, 0]]) // 4
 * @example meanRun([[0, 0], [1, 0], [1, 1], [2, 1]]) // 2
 */
export function meanRun(cells) {
  const has = new Set(cells.map(([x, z]) => cellKey(x, z))), runs = [];
  for (const [x, z] of cells) {
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      if (has.has(cellKey(x - dx, z - dz)) || !has.has(cellKey(x + dx, z + dz))) continue; // only count from the start of a run
      let n = 1;
      while (has.has(cellKey(x + dx * n, z + dz * n))) n++;
      runs.push(n);
    }
  }
  return runs.length ? runs.reduce((s, n) => s + n, 0) / runs.length : 0;
}
