/**
 * Turn a polygon with holes into ONE closed contour without holes by joining every hole to the outline with a zero-width bridge
 * ("keyhole", what KiCad does before it plots a copper pour). A Gerber region then needs no clear polarity: nothing can erase
 * copper drawn before it, whatever order the regions come in.
 */
import {pointInPolygon, polygonArea, segmentsCross} from "../core/geom.js";

const SAME_POINT = 1e-9;  // mm: two points closer than this are one point

/** Pure function. Whether two points are the same point. @example samePoint([1, 1], [1, 1]) // true */
const samePoint = (a, b) => Math.abs(a[0] - b[0]) < SAME_POINT && Math.abs(a[1] - b[1]) < SAME_POINT;

/** Pure function. A ring without its repeated closing point and without repeated neighbours. @example openRing([[0, 0], [1, 0], [1, 0], [0, 0]]) // [[0, 0], [1, 0]] */
export function openRing(ring) {
  const out = ring.filter((p, k) => k === 0 || !samePoint(p, ring[k - 1]));
  while (out.length > 1 && samePoint(out[0], out.at(-1))) out.pop();
  return out;
}

/**
 * Query. The first vertex of a ring that can see the point p: the segment p to the vertex crosses no edge of `rings` and runs inside the region.
 * @param {number[]} p [x, y] a hole vertex
 * @param {number[][]} ring the outline built so far (open ring)
 * @param {number[][][]} others rings whose edges must not be crossed (holes not joined yet, and the hole of p)
 * @param {(point: number[]) => boolean} insideRegion
 * @returns {number} index into ring, or -1
 */
function visibleVertex(p, ring, others, insideRegion) {
  const order = ring.map((_, k) => k).sort((a, b) => Math.hypot(ring[a][0] - p[0], ring[a][1] - p[1]) - Math.hypot(ring[b][0] - p[0], ring[b][1] - p[1]));
  const blocked = (v, a, b) => !samePoint(a, p) && !samePoint(b, p) && !samePoint(a, v) && !samePoint(b, v) && segmentsCross(p, v, a, b);
  const clear = (v, list) => list.every((a, k) => !blocked(v, a, list[(k + 1) % list.length]));
  for (const k of order) {
    const v = ring[k];
    if (samePoint(v, p)) continue;
    if (!insideRegion([(v[0] + p[0]) / 2, (v[1] + p[1]) / 2])) continue;
    if (clear(v, ring) && others.every(o => clear(v, o))) return k;
  }
  return -1;
}

/**
 * Pure function. One contour for a polygon with holes: each hole is joined to the outline by a bridge that is walked out and back.
 * The result is an open ring (the caller repeats the first point to close it). Holes run opposite to the outline, so the filled area is exact
 * under any fill rule.
 * @param {number[][]} outer outline points
 * @param {number[][][]} holes hole outlines
 * @returns {number[][]} ring
 * @example fractureRegion([[0, 0], [10, 0], [10, 10], [0, 10]], []).length // 4
 * @example fractureRegion([[0, 0], [10, 0], [10, 10], [0, 10]], [[[4, 4], [6, 4], [6, 6], [4, 6]]]).length // 4 + 4 + 2 + 1
 */
export function fractureRegion(outer, holes) {
  let ring = openRing(outer);
  const outerSign = Math.sign(polygonArea(ring));
  const pending = holes.map(openRing).filter(h => h.length >= 3).map(h => (Math.sign(polygonArea(h)) === outerSign ? [...h].reverse() : h));
  if (!pending.length) return ring;
  const original = [ring, ...pending];
  const insideRegion = pt => pointInPolygon(pt, original[0]) && !original.slice(1).some(h => pointInPolygon(pt, h));
  const rightmost = h => Math.max(...h.map(p => p[0]));
  pending.sort((a, b) => rightmost(b) - rightmost(a));
  while (pending.length) {
    const hole = pending.shift();
    let bridge = null;
    for (const hIndex of hole.map((_, k) => k).sort((a, b) => hole[b][0] - hole[a][0])) {
      const rIndex = visibleVertex(hole[hIndex], ring, [hole, ...pending], insideRegion);
      if (rIndex >= 0) { bridge = {hIndex, rIndex}; break; }
    }
    if (!bridge) throw new Error("A copper pour hole could not be joined to the pour outline (no vertex of the hole sees the outline)");
    const {hIndex, rIndex} = bridge;
    const around = [...hole.slice(hIndex), ...hole.slice(0, hIndex)];
    ring = [...ring.slice(0, rIndex + 1), ...around, around[0], ring[rIndex], ...ring.slice(rIndex + 1)];
  }
  return ring;
}
