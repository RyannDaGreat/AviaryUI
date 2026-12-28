/**
 * Routing grid: node positions, copper "blocked" masks and distance maths for the autorouter.
 * A node is a point on a regular grid (multiples of `step` mm). A mask holds, per node, who owns the copper that blocks it:
 * 0 = free, k = only net k may pass, ALL = nobody may pass. A node is blocked for a track of a given width when the track's centre
 * there would sit closer than clearance + half width (+ a small margin) to foreign copper.
 */
import {bbox, pointInPolygon, pointSegment} from "../core/geom.js";

export const ALL = 0xffff;  // owner value: blocked for every net (a Uint16 mask cannot hold more than 65534 nets anyway)
const BORDER_CELLS = 3;  // grid cells added around the board, so a neighbour lookup never leaves the arrays

/**
 * Pure function. A grid covering a box, one node per `step` mm, with a border of blocked nodes around it.
 * @param {{x1: number, y1: number, x2: number, y2: number}} box
 * @param {number} step node spacing in mm
 * @returns {{step: number, i0: number, j0: number, nx: number, ny: number, N: number}}
 * @example makeGrid({x1: 0, y1: 0, x2: 1, y2: 1}, 0.5).nx // 9
 */
export function makeGrid(box, step) {
  const i0 = Math.floor(box.x1 / step) - BORDER_CELLS, j0 = Math.floor(box.y1 / step) - BORDER_CELLS;
  const nx = Math.ceil(box.x2 / step) + BORDER_CELLS - i0 + 1, ny = Math.ceil(box.y2 / step) + BORDER_CELLS - j0 + 1;
  return {step, i0, j0, nx, ny, N: nx * ny};
}

/** Pure function. Column of a node to its x in mm. @example nodeX(makeGrid({x1: 0, y1: 0, x2: 1, y2: 1}, 0.5), 3) // 0 */
export const nodeX = (grid, i) => Math.round((grid.i0 + i) * grid.step * 1e6) / 1e6;
/** Pure function. Row of a node to its y in mm. @example nodeY(makeGrid({x1: 0, y1: 0, x2: 1, y2: 1}, 0.5), 3) // 0 */
export const nodeY = (grid, j) => Math.round((grid.j0 + j) * grid.step * 1e6) / 1e6;
/** Pure function. The node point [x, y] of a cell index. */
export const cellPoint = (grid, cell) => { const i = cell % grid.nx; return [nodeX(grid, i), nodeY(grid, (cell - i) / grid.nx)]; };
/** Pure function. Nearest column of an x in mm. @example colOf(makeGrid({x1: 0, y1: 0, x2: 1, y2: 1}, 0.5), 0.6) // 4 */
export const colOf = (grid, x) => Math.round(x / grid.step) - grid.i0;
/** Pure function. Nearest row of a y in mm. */
export const rowOf = (grid, y) => Math.round(y / grid.step) - grid.j0;
/** Pure function. Whether a column and row are inside the arrays. */
export const inGrid = (grid, i, j) => i >= 0 && j >= 0 && i < grid.nx && j < grid.ny;

/**
 * Pure function. Distance from a point to the core of a shape ({pts, r, closed}, see core/shapes.js): 0 inside a closed polygon.
 * The shape's own radius r is NOT subtracted.
 * @example coreDistance({pts: [[0, 0], [2, 0]], r: 0.1, closed: false}, [1, 1]) // 1
 * @example coreDistance({pts: [[0, 0], [2, 0], [2, 2], [0, 2]], r: 0, closed: true}, [1, 1]) // 0
 */
export function coreDistance(shape, p) {
  const pts = shape.pts;
  if (pts.length === 1) return Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]);
  if (shape.closed && pointInPolygon(p, pts)) return 0;
  let best = Infinity;
  const last = shape.closed ? pts.length : pts.length - 1;
  for (let k = 0; k < last; k++) best = Math.min(best, pointSegment(p, pts[k], pts[(k + 1) % pts.length]));
  return best;
}

/** Pure function. A long open polyline as one shape per segment, so marking scans small boxes. */
function pieces(shape) {
  if (shape.closed || shape.pts.length <= 2) return [shape];
  return shape.pts.slice(0, -1).map((p, k) => ({pts: [p, shape.pts[k + 1]], r: shape.r, closed: false}));
}

/**
 * Command. Visit every node whose distance to the shape's core is below `reach`, calling visit(cell). Used to mark masks and
 * to list the nodes inside copper.
 * @param {object} grid
 * @param {{pts: number[][], r: number, closed: boolean}} shape
 * @param {number} reach mm: nodes with core distance < reach are visited
 * @param {(cell: number) => void} visit
 */
export function eachNodeNear(grid, shape, reach, visit) {
  for (const part of pieces(shape)) {
    const box = bbox(part.pts);
    const i1 = Math.max(0, colOf(grid, box.x1 - reach) - 1), i2 = Math.min(grid.nx - 1, colOf(grid, box.x2 + reach) + 1);
    const j1 = Math.max(0, rowOf(grid, box.y1 - reach) - 1), j2 = Math.min(grid.ny - 1, rowOf(grid, box.y2 + reach) + 1);
    for (let j = j1; j <= j2; j++) for (let i = i1; i <= i2; i++) {
      if (coreDistance(part, [nodeX(grid, i), nodeY(grid, j)]) < reach) visit(j * grid.nx + i);
    }
  }
}

/**
 * Command. Mark nodes near a shape as blocked by `owner` in a mask: a node already owned by another net becomes ALL.
 * @param {Uint16Array} mask
 * @param {object} grid
 * @param {{pts: number[][], r: number, closed: boolean}} shape
 * @param {number} reach mm from the shape's core (so it includes the shape's own radius)
 * @param {number} owner net number, or ALL
 */
export function markShape(mask, grid, shape, reach, owner) {
  eachNodeNear(grid, shape, reach, cell => {
    const old = mask[cell];
    mask[cell] = old === 0 || old === owner ? owner : ALL;
  });
}

/**
 * Query. Signed distance from every node to the board outline: positive inside, negative outside.
 * @param {object} grid
 * @param {number[][]} outline polygon corners
 * @returns {Float32Array}
 */
export function edgeDistances(grid, outline) {
  const out = new Float32Array(grid.N), edgeShape = {pts: outline, r: 0, closed: true};
  for (let cell = 0; cell < grid.N; cell++) {
    const p = cellPoint(grid, cell), d = coreDistanceOfEdges(edgeShape, p);
    out[cell] = pointInPolygon(p, outline) ? d : -d;
  }
  return out;
}

/** Pure function. Distance from a point to the closed outline's edges (never 0 inside). */
function coreDistanceOfEdges(shape, p) {
  let best = Infinity;
  for (let k = 0; k < shape.pts.length; k++) best = Math.min(best, pointSegment(p, shape.pts[k], shape.pts[(k + 1) % shape.pts.length]));
  return best;
}

/**
 * Command. Visit every node inside a set of rings by the even-odd rule (an outer ring with hole rings inside it), one row at a time.
 * Same result as testing each node with pointInPolygon, but each ring edge is visited once per row it crosses instead of once per node.
 * @param {object} grid
 * @param {number[][][]} rings polygons
 * @param {(i: number, j: number) => void} visit column and row of a node inside
 */
export function nodesInRings(grid, rings, visit) {
  const rows = new Map();
  for (const ring of rings) for (let k = 0; k < ring.length; k++) {
    const [x1, y1] = ring[k], [x2, y2] = ring[(k + 1) % ring.length];
    if (y1 === y2) continue;
    const jLow = Math.max(0, rowOf(grid, Math.min(y1, y2)) - 1), jHigh = Math.min(grid.ny - 1, rowOf(grid, Math.max(y1, y2)) + 1);
    for (let j = jLow; j <= jHigh; j++) {
      const y = nodeY(grid, j);
      if (y1 > y === y2 > y) continue;  // same crossing rule as pointInPolygon
      if (!rows.has(j)) rows.set(j, []);
      rows.get(j).push(((x2 - x1) * (y - y1)) / (y2 - y1) + x1);
    }
  }
  for (const [j, xs] of rows) {
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let i = Math.max(0, Math.ceil(xs[k] / grid.step) - grid.i0); i < grid.nx && nodeX(grid, i) < xs[k + 1]; i++) if (nodeX(grid, i) >= xs[k]) visit(i, j);
    }
  }
}
