/**
 * Distance maths between copper shapes. A shape is {pts: [[x, y], ...], r, closed}: a point, a polyline or a polygon, grown by radius r
 * (a track is a polyline with r = width / 2, a round pad a point with r = diameter / 2, a rectangular pad a closed polygon with r = 0).
 */
import {pointInPolygon, segmentSegment, bbox, growBox} from "./geom.js";

/**
 * Pure function. Gap between two shapes in mm; zero or negative when they touch or overlap.
 * @param {{pts: number[][], r: number, closed: boolean}} a
 * @param {{pts: number[][], r: number, closed: boolean}} b
 * @returns {number}
 * @example shapeGap({pts: [[0, 0]], r: 0.5, closed: false}, {pts: [[3, 0]], r: 0.5, closed: false}) // 2
 * @example shapeGap({pts: [[0, 0], [2, 0]], r: 0.1, closed: false}, {pts: [[1, 1]], r: 0.2, closed: false}).toFixed(2) // '0.70'
 */
export function shapeGap(a, b) {
  return coreGap(a, b) - a.r - b.r;
}

/** Pure function. Edges of a shape as segment pairs (a single point is a zero-length segment). */
function edges(shape) {
  const pts = shape.pts;
  if (pts.length === 1) return [[pts[0], pts[0]]];
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) out.push([pts[i], pts[i + 1]]);
  if (shape.closed) out.push([pts.at(-1), pts[0]]);
  return out;
}

/** Pure function. Distance between the cores of two shapes (their points, lines and filled polygons). */
function coreGap(a, b) {
  if (a.closed && pointInPolygon(b.pts[0], a.pts)) return 0;
  if (b.closed && pointInPolygon(a.pts[0], b.pts)) return 0;
  let best = Infinity;
  for (const [p, q] of edges(a)) for (const [s, t] of edges(b)) { best = Math.min(best, segmentSegment(p, q, s, t)); if (best === 0) return 0; }
  return best;
}

/**
 * Pure function. Bounding box of a shape including its radius.
 * @example shapeBox({pts: [[0, 0], [2, 1]], r: 0.5, closed: false}) // {x1: -0.5, y1: -0.5, x2: 2.5, y2: 1.5}
 */
export const shapeBox = shape => growBox(bbox(shape.pts), shape.r);

/**
 * Pure function. A uniform grid index of boxes so nearby items are found without comparing every pair.
 * @param {{box: object}[]} items
 * @param {number} cell cell size in mm
 * @returns {(box: object) => Set<object>} query: items whose cell range meets the box
 * @example const q = spatialIndex([{box: {x1: 0, y1: 0, x2: 1, y2: 1}}], 5); q({x1: 0, y1: 0, x2: 2, y2: 2}).size // 1
 */
export function spatialIndex(items, cell = 5) {
  const grid = new Map();
  const cells = box => { const out = []; for (let x = Math.floor(box.x1 / cell); x <= Math.floor(box.x2 / cell); x++) for (let y = Math.floor(box.y1 / cell); y <= Math.floor(box.y2 / cell); y++) out.push(`${x},${y}`); return out; };
  for (const item of items) for (const c of cells(item.box)) { if (!grid.has(c)) grid.set(c, []); grid.get(c).push(item); }
  return box => { const found = new Set(); for (const c of cells(box)) for (const item of grid.get(c) ?? []) found.add(item); return found; };
}
