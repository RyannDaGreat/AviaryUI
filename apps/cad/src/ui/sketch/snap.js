/**
 * Snapping while drawing: the pointer jumps to existing points, the origin, line midpoints, curves and axes, and to
 * horizontal / vertical from the previous point. Each snap names the relations (future auto-constraints) it implies.
 * All pure. Distances are screen pixels so snapping feels the same at every zoom.
 */
import {AXES, curveDistance, axisDistance, lineIntersection, lineRay, projectOnCurve, isCurve} from "./scene.js";
import {toScreen} from "./view.js";

export const SNAP_PIXELS = 10;  // a target this close to the pointer (screen px) catches it: easy to hit, hard to hit by accident
const HV_DEGREES = 4;  // a segment within this angle of horizontal / vertical snaps to it (wide enough to find, narrow enough to draw slants)

/**
 * A relation is a constraint the new point will get: {type, ref} with type coincident | midpoint | pointOnLine |
 * pointOnCircle (ref: the other entity), or horizontal | vertical (ref null: applies to the segment being drawn).
 * @typedef {{type: string, ref: string|null}} Relation
 * @typedef {{x: number, y: number, relations: Relation[], target: string|null}} Snap
 */

/**
 * Pure function. The snapped sketch position for a pointer, with the relations it implies.
 *
 * @param {{x: number, y: number}} q - pointer in sketch coordinates
 * @param {Object} ctx
 * @param {Object[]} ctx.entities - solved entities
 * @param {Map<string, {x: number, y: number}>} ctx.points - pointTable(entities)
 * @param {{zoom: number, panX: number, panY: number}} ctx.view
 * @param {Set<string>} [ctx.exclude] - ids never to snap to (the draft's own points and curves)
 * @param {{x: number, y: number}|null} [ctx.anchor] - previous point of a segment: enables horizontal / vertical
 * @returns {Snap}
 *
 * @example
 *   const view = {zoom: 1, panX: 0, panY: 0};
 *   findSnap({x: 3, y: -2}, {entities: [], points: new Map([["O", {x: 0, y: 0}]]), view}) // {x: 0, y: 0, relations: [{type: "coincident", ref: "O"}], target: "O"}
 * @example
 *   findSnap({x: 50, y: 2}, {entities: [], points: new Map(), view: {zoom: 1, panX: 0, panY: 0}, anchor: {x: 0, y: 0}}).relations // [{type: "horizontal", ref: null}]
 */
export function findSnap(q, ctx) {
  const {entities, points, view, exclude = new Set(), anchor = null} = ctx;
  const sp = toScreen(view, q.x, q.y);
  const pixels = p => { const s = toScreen(view, p.x, p.y); return Math.hypot(s.x - sp.x, s.y - sp.y); };

  // 1. Points (and the origin): the strongest snap
  let best = null;
  for (const [id, p] of points) {
    if (exclude.has(id)) continue;
    const d = pixels(p);
    if (d <= SNAP_PIXELS && (!best || d < best.d)) best = {d, id, p};
  }
  if (best) return {x: best.p.x, y: best.p.y, relations: [{type: "coincident", ref: best.id}], target: best.id};

  // 2. Line midpoints
  for (const entity of entities) {
    if (entity.type !== "line" || exclude.has(entity.id)) continue;
    const a = points.get(entity.p1), b = points.get(entity.p2), m = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
    const d = pixels(m);
    if (d <= SNAP_PIXELS && (!best || d < best.d)) best = {d, id: entity.id, p: m};
  }
  if (best) return {x: best.p.x, y: best.p.y, relations: [{type: "midpoint", ref: best.id}], target: best.id};

  // 3. Horizontal / vertical from the anchor, possibly combined with a line below
  const hv = anchor ? hvSnap(q, anchor) : null;
  const guide = hv ? {p: anchor, u: hv.type === "horizontal" ? AXES.X : AXES.Y} : null;

  // 4. Curves and axes
  const curves = [];
  for (const entity of entities) {
    if (!isCurve(entity) || entity.type === "spline" || exclude.has(entity.id)) continue;
    const d = curveDistance(sp, entity, points, view);
    if (d <= SNAP_PIXELS) curves.push({d, curve: entity, id: entity.id});
  }
  for (const axis of ["X", "Y"]) {
    const d = axisDistance(sp, axis, view);
    if (d <= SNAP_PIXELS) curves.push({d, curve: axis, id: axis});
  }
  curves.sort((a, b) => a.d - b.d);
  for (const {curve, id} of curves) {
    const lineLike = curve === "X" || curve === "Y" || curve.type === "line";
    const relation = {type: lineLike ? "pointOnLine" : "pointOnCircle", ref: id};
    if (guide && lineLike) {
      const ray = lineRay(curve, points);
      const hit = lineIntersection(guide.p, guide.u, ray.p, ray.u);
      if (hit && pixels(hit) <= SNAP_PIXELS) return {x: hit.x, y: hit.y, relations: [relation, {type: hv.type, ref: null}], target: id};
    }
    const foot = projectOnCurve(q, curve, points);
    if (foot) return {x: foot.x, y: foot.y, relations: [relation], target: id};
  }
  if (hv) return {x: hv.x, y: hv.y, relations: [{type: hv.type, ref: null}], target: null};
  return {x: q.x, y: q.y, relations: [], target: null};
}

/**
 * Pure function. Horizontal or vertical alignment of q with an anchor, when the segment anchor→q is within
 * HV_DEGREES of an axis; the returned point lies exactly on that axis-parallel line.
 *
 * @param {{x: number, y: number}} q
 * @param {{x: number, y: number}} anchor
 * @returns {{x: number, y: number, type: "horizontal"|"vertical"}|null}
 *
 * @example hvSnap({x: 10, y: 0.3}, {x: 0, y: 0}) // {x: 10, y: 0, type: "horizontal"}
 * @example hvSnap({x: 10, y: 10}, {x: 0, y: 0}) // null
 */
export function hvSnap(q, anchor) {
  const dx = q.x - anchor.x, dy = q.y - anchor.y;
  if (dx === 0 && dy === 0) return null;
  const degrees = Math.abs(Math.atan2(dy, dx)) * 180 / Math.PI;  // 0..180
  if (Math.min(degrees, 180 - degrees) <= HV_DEGREES) return {x: q.x, y: anchor.y, type: "horizontal"};
  if (Math.abs(degrees - 90) <= HV_DEGREES) return {x: anchor.x, y: q.y, type: "vertical"};
  return null;
}

/**
 * Pure function. Constraint objects (without ids) for the relations of a snapped point.
 *
 * @param {Relation[]} relations
 * @param {string} pointId - the new point
 * @param {string|null} segmentId - the line being drawn (for horizontal / vertical), or null
 * @returns {Object[]}
 *
 * @example relationConstraints([{type: "coincident", ref: "O"}], "p3", null) // [{type: "coincident", a: "p3", b: "O"}]
 * @example relationConstraints([{type: "horizontal", ref: null}], "p3", "l2") // [{type: "horizontal", l: "l2"}]
 */
export function relationConstraints(relations, pointId, segmentId) {
  const out = [];
  for (const {type, ref} of relations) {
    if (type === "coincident") out.push({type, a: pointId, b: ref});
    else if (type === "midpoint" || type === "pointOnLine") out.push({type, p: pointId, l: ref});
    else if (type === "pointOnCircle") out.push({type, p: pointId, c: ref});
    else if ((type === "horizontal" || type === "vertical") && segmentId) out.push({type, l: segmentId});
  }
  return out;
}
