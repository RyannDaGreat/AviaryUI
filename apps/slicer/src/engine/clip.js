/**
 * Polygon helpers on top of clipper-lib (jsclipper 6.4.2).
 *
 * A "region" is a Clipper `Paths`: Array<Array<{X, Y}>> with integer coordinates in micrometres (1 mm = 1000 units),
 * outer boundaries counter-clockwise and holes clockwise (what Clipper returns for NonZero unions).
 * Toolpaths (loops and lines) are NOT regions: they are `Float64Array`s of interleaved x, y in millimetres.
 */
import ClipperLib from "clipper-lib";

export const UM_PER_MM = 1000;
export const UM2_PER_MM2 = UM_PER_MM * UM_PER_MM;
/** Max distance between an offset arc and the true circle, in micrometres (finer than any printer resolves). */
const ARC_TOLERANCE_UM = 10;
/** ClipperOffset needs a miter limit even when only round joins are used. */
const MITER_LIMIT = 2;
/** Vertices closer than this to the line through their neighbours are removed (micrometres): thins dense meshes. */
const CLEAN_DISTANCE_UM = 8;
/** Clipper's integer range is about 4.5e15; offsets beyond this overflow, so deltas are clamped to it (hard technical limit). */
const MAX_OFFSET_MM = 1e6;

const {ptSubject, ptClip} = ClipperLib.PolyType;
const {ctIntersection, ctUnion, ctDifference} = ClipperLib.ClipType;
const {pftEvenOdd, pftNonZero} = ClipperLib.PolyFillType;

/**
 * Pure function. Millimetres to integer micrometres.
 * @example toUm(0.4) // 400
 */
export const toUm = mm => Math.round(mm * UM_PER_MM);

/**
 * Pure function. Builds a Clipper path from interleaved millimetre coordinates.
 * @param {ArrayLike<number>} xy [x0, y0, x1, y1, ...] mm
 * @returns {{X: number, Y: number}[]} micrometres
 * @example pathFromXY([0, 0, 1, 0, 1, 1]) // [{X: 0, Y: 0}, {X: 1000, Y: 0}, {X: 1000, Y: 1000}]
 */
export function pathFromXY(xy) {
  const path = new Array(xy.length / 2);
  for (let i = 0; i < path.length; i++) path[i] = {X: toUm(xy[2 * i]), Y: toUm(xy[2 * i + 1])};
  return path;
}

/**
 * Pure function. Converts a Clipper path to interleaved millimetre coordinates.
 * @param {{X: number, Y: number}[]} path micrometres
 * @returns {Float64Array} [x0, y0, x1, y1, ...] mm
 * @example pathToXY([{X: 1000, Y: 500}]) // Float64Array [1, 0.5]
 */
export function pathToXY(path) {
  const xy = new Float64Array(path.length * 2);
  for (let i = 0; i < path.length; i++) { xy[2 * i] = path[i].X / UM_PER_MM; xy[2 * i + 1] = path[i].Y / UM_PER_MM; }
  return xy;
}

/**
 * Near-pure function (allocates a Clipper instance). Boolean operation on two regions.
 * @param {number} clipType ClipperLib.ClipType value
 * @param {object[][]} subject region
 * @param {object[][]} clip region
 * @param {number} subjFill fill rule of the subject
 * @param {number} clipFill fill rule of the clip
 * @returns {object[][]} region
 */
function boolean(clipType, subject, clip, subjFill, clipFill) {
  const clipper = new ClipperLib.Clipper();
  clipper.AddPaths(subject, ptSubject, true);
  if (clip.length) clipper.AddPaths(clip, ptClip, true);
  const out = new ClipperLib.Paths();
  clipper.Execute(clipType, out, subjFill, clipFill);
  return out;
}

/**
 * Near-pure function. Union of regions (NonZero fill).
 * @example union([square(0, 0, 10)], [square(5, 0, 10)]) // one 15 x 10 rectangle
 */
export const union = (a, b = []) => boolean(ctUnion, a, b, pftNonZero, pftNonZero);

/** Near-pure function. Region `a` minus region `b`. */
export const difference = (a, b) => (b.length && a.length ? boolean(ctDifference, a, b, pftNonZero, pftNonZero) : a);

/** Near-pure function. Intersection of two regions (empty if either is empty). */
export const intersection = (a, b) => (a.length && b.length ? boolean(ctIntersection, a, b, pftNonZero, pftNonZero) : []);

/**
 * Near-pure function. Turns raw (possibly self-overlapping, arbitrarily oriented) closed loops into a normalized region using EvenOdd fill.
 * @param {object[][]} loops closed loops
 * @returns {object[][]} region
 */
export const normalizeEvenOdd = loops => (loops.length ? boolean(ctUnion, loops, [], pftEvenOdd, pftEvenOdd) : []);

/**
 * Near-pure function. Grows (delta > 0) or shrinks (delta < 0) a region by delta millimetres with round joins.
 * @param {object[][]} region
 * @param {number} deltaMm
 * @returns {object[][]} region ([] when everything vanishes)
 * @example offset([square(0, 0, 10)], -1) // 8 x 8 square
 */
export function offset(region, deltaMm) {
  if (!region.length || deltaMm === 0) return region;
  const delta = Math.max(-MAX_OFFSET_MM, Math.min(MAX_OFFSET_MM, deltaMm));
  const co = new ClipperLib.ClipperOffset(MITER_LIMIT, ARC_TOLERANCE_UM);
  co.AddPaths(region, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
  const out = new ClipperLib.Paths();
  co.Execute(out, delta * UM_PER_MM);
  return out;
}

/**
 * Near-pure function. Morphological opening: removes parts narrower than 2 * radiusMm.
 * @example opening([rect(0, 0, 10, 0.2)], 0.2) // []
 */
export const opening = (region, radiusMm) => offset(offset(region, -radiusMm), radiusMm);

/**
 * Near-pure function. Removes near-collinear and near-duplicate vertices (see CLEAN_DISTANCE_UM) and degenerate loops.
 * @param {object[][]} region
 * @returns {object[][]} region
 */
export function clean(region) {
  const cleaned = ClipperLib.Clipper.CleanPolygons(region, CLEAN_DISTANCE_UM);
  return cleaned.filter(p => p.length >= 3);
}

/**
 * Pure function. Net area of a region in mm2 (holes subtract when the orientation convention holds).
 * @example areaMm2([square(0, 0, 10)]) // 100
 */
export function areaMm2(region) {
  let um2 = 0;
  for (const path of region) um2 += ClipperLib.Clipper.Area(path);
  return um2 / UM2_PER_MM2;
}

/**
 * Pure function. Drops loops whose absolute area is below `minMm2`.
 * @example dropSmall([square(0, 0, 0.1), square(0, 0, 10)], 1).length // 1
 */
export const dropSmall = (region, minMm2) => region.filter(p => Math.abs(ClipperLib.Clipper.Area(p)) >= minMm2 * UM2_PER_MM2);

/**
 * Pure function. Bounding box of a region in millimetres, or null when empty.
 * @returns {{minX: number, minY: number, maxX: number, maxY: number} | null}
 * @example bounds([square(0, 0, 10)]) // {minX: 0, minY: 0, maxX: 10, maxY: 10}
 */
export function bounds(region) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const path of region) for (const {X, Y} of path) {
    if (X < minX) minX = X; if (X > maxX) maxX = X;
    if (Y < minY) minY = Y; if (Y > maxY) maxY = Y;
  }
  if (minX === Infinity) return null;
  return {minX: minX / UM_PER_MM, minY: minY / UM_PER_MM, maxX: maxX / UM_PER_MM, maxY: maxY / UM_PER_MM};
}

/**
 * Pure function. Cheap content hash of a region, used to detect identical consecutive layers.
 * @example regionKey([square(0, 0, 10)]) === regionKey([square(0, 0, 10)]) // true
 */
export function regionKey(region) {
  let h = 2166136261 ^ region.length;
  for (const path of region) {
    h = Math.imul(h ^ path.length, 16777619);
    for (const {X, Y} of path) { h = Math.imul(h ^ X, 16777619); h = Math.imul(h ^ Y, 16777619); }
  }
  return h >>> 0;
}

/**
 * Near-pure function. Splits a region into islands: each island is [outer, ...holes] (nested islands inside holes are separate islands).
 * @param {object[][]} region
 * @returns {object[][][]} list of regions, one per island
 */
export function islandsOf(region) {
  if (!region.length) return [];
  const tree = new ClipperLib.PolyTree();
  const clipper = new ClipperLib.Clipper();
  clipper.AddPaths(region, ptSubject, true);
  clipper.Execute(ctUnion, tree, pftNonZero, pftNonZero);
  const islands = [];
  const visit = node => {
    const island = [node.Contour()];
    for (const hole of node.Childs()) {
      island.push(hole.Contour());
      for (const inner of hole.Childs()) visit(inner);
    }
    islands.push(island);
  };
  for (const node of tree.Childs()) visit(node);
  return islands;
}

/**
 * Pure function. The outer boundaries of a region only (holes removed).
 * @example outerOnly(ringRegion).length // 1
 */
export const outerOnly = region => region.filter(p => ClipperLib.Clipper.Orientation(p));

/**
 * Near-pure function. Clips open polylines to a region (keeps the parts inside).
 * @param {Float64Array[]} polylines each [x0, y0, x1, y1, ...] mm
 * @param {object[][]} region
 * @returns {Float64Array[]} the surviving polylines, mm
 * @example clipLines([Float64Array.of(-5, 5, 15, 5)], [square(0, 0, 10)]) // [Float64Array [0, 5, 10, 5]]
 */
export function clipLines(polylines, region) {
  if (!polylines.length || !region.length) return [];
  const clipper = new ClipperLib.Clipper();
  clipper.AddPaths(polylines.map(pathFromXY), ptSubject, false);
  clipper.AddPaths(region, ptClip, true);
  const tree = new ClipperLib.PolyTree();
  clipper.Execute(ctIntersection, tree, pftNonZero, pftNonZero);
  return ClipperLib.Clipper.OpenPathsFromPolyTree(tree).map(pathToXY);
}

/**
 * Pure function. Whether a point is inside a region (even-odd over all loops; boundary counts as inside).
 * @example pointInRegion(5, 5, [square(0, 0, 10)]) // true
 */
export function pointInRegion(x, y, region) {
  const pt = {X: toUm(x), Y: toUm(y)};
  let inside = false;
  for (const path of region) {
    const r = ClipperLib.Clipper.PointInPolygon(pt, path);
    if (r === -1) return true;
    if (r === 1) inside = !inside;
  }
  return inside;
}
