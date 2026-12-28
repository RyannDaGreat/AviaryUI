/**
 * Sketch scene helpers: point lookup (with the built-ins O, X, Y), SVG paths of entities in screen space, hit testing,
 * box selection and bounds. All pure. Screen space is pixels relative to the canvas (y down); see view.js.
 */
import {ccwSweep, entityPolyline, segmentDistance, splineBeziers} from "../../cad/sketch/geometry.js";
import {toScreen} from "./view.js";

/** Built-in references every sketch has (model.js): the fixed origin point and the two fixed axis lines. */
export const ORIGIN = "O";
export const AXES = {X: {x: 1, y: 0}, Y: {x: 0, y: 1}};
export const BUILTINS = new Set([ORIGIN, "X", "Y"]);
const CURVE_TYPES = new Set(["line", "circle", "arc", "spline"]);
const HIT_SEGMENTS = 32;  // polyline pieces per curve for hit tests: under a pixel of error at any usual zoom

/**
 * Pure function. Positions of every point entity by id, plus the origin "O".
 *
 * @param {Object[]} entities - sketch entities (model.js)
 * @returns {Map<string, {x: number, y: number}>}
 *
 * @example pointTable([{id: "p1", type: "point", x: 2, y: 3}]).get("p1") // {x: 2, y: 3}
 * @example pointTable([]).get("O") // {x: 0, y: 0}
 */
export function pointTable(entities) {
  const table = new Map([[ORIGIN, {x: 0, y: 0}]]);
  for (const entity of entities) if (entity.type === "point") table.set(entity.id, {x: entity.x, y: entity.y});
  return table;
}

/**
 * Pure function. Whether an entity is a curve (line, circle, arc, spline) rather than a point.
 *
 * @param {Object} entity
 * @returns {boolean}
 *
 * @example isCurve({type: "arc"}) // true
 * @example isCurve({type: "point"}) // false
 */
export function isCurve(entity) {
  return CURVE_TYPES.has(entity.type);
}

/**
 * Pure function. Ids of the points that define a curve (its endpoints, centre or through-points).
 *
 * @param {Object} entity
 * @returns {string[]}
 *
 * @example entityPoints({type: "line", p1: "a", p2: "b"}) // ["a", "b"]
 * @example entityPoints({type: "arc", c: "c", s: "s", e: "e"}) // ["c", "s", "e"]
 */
export function entityPoints(entity) {
  if (entity.type === "line") return [entity.p1, entity.p2];
  if (entity.type === "circle") return [entity.c];
  if (entity.type === "arc") return [entity.c, entity.s, entity.e];
  if (entity.type === "spline") return [...entity.pts];
  if (entity.type === "point") return [entity.id];
  throw new Error(`Unknown sketch entity type ${entity.type}`);
}

/**
 * Pure function. Start and end angles (radians) and CCW sweep of an arc entity.
 *
 * @param {Object} arc - {c, s, e, r}
 * @param {Map<string, {x: number, y: number}>} points
 * @returns {{a0: number, a1: number, sweep: number}}
 *
 * @example arcAngles({c: "c", s: "s", e: "e"}, new Map([["c", {x: 0, y: 0}], ["s", {x: 1, y: 0}], ["e", {x: 0, y: 1}]])).sweep // π/2
 */
export function arcAngles(arc, points) {
  const c = points.get(arc.c), s = points.get(arc.s), e = points.get(arc.e);
  const a0 = Math.atan2(s.y - c.y, s.x - c.x), a1 = Math.atan2(e.y - c.y, e.x - c.x);
  return {a0, a1, sweep: ccwSweep(a0, a1)};
}

/**
 * Pure function. SVG path data of a curve entity in screen pixels.
 *
 * @param {Object} entity - line, circle, arc or spline
 * @param {Map<string, {x: number, y: number}>} points
 * @param {{zoom: number, panX: number, panY: number}} view
 * @returns {string}
 *
 * @example
 *   const pts = new Map([["a", {x: 0, y: 0}], ["b", {x: 10, y: 0}]]);
 *   curvePath({type: "line", p1: "a", p2: "b"}, pts, {zoom: 2, panX: 5, panY: 5}) // "M5 5L25 5"
 */
export function curvePath(entity, points, view) {
  const at = id => toScreen(view, points.get(id).x, points.get(id).y);
  const r = entity.r * view.zoom;
  if (entity.type === "line") {
    const a = at(entity.p1), b = at(entity.p2);
    return `M${a.x} ${a.y}L${b.x} ${b.y}`;
  }
  if (entity.type === "circle") {
    const c = at(entity.c);
    return `M${c.x - r} ${c.y}A${r} ${r} 0 1 0 ${c.x + r} ${c.y}A${r} ${r} 0 1 0 ${c.x - r} ${c.y}`;
  }
  if (entity.type === "arc") {
    const c = points.get(entity.c);
    const {a0, sweep} = arcAngles(entity, points);
    const p = angle => toScreen(view, c.x + entity.r * Math.cos(angle), c.y + entity.r * Math.sin(angle));
    // Sketch CCW looks CCW on screen too (y is flipped once), which is SVG sweep-flag 0. Split in halves so a full
    // or near-full sweep never collapses into an ambiguous single arc command.
    const s = p(a0), m = p(a0 + sweep / 2), e = p(a0 + sweep);
    return `M${s.x} ${s.y}A${r} ${r} 0 0 0 ${m.x} ${m.y}A${r} ${r} 0 0 0 ${e.x} ${e.y}`;
  }
  if (entity.type === "spline") {
    const screen = entity.pts.map(at);
    const segments = splineBeziers(screen, entity.closed);
    return `M${screen[0].x} ${screen[0].y}` + segments.map(([, c1, c2, e]) => `C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${e.x} ${e.y}`).join("");
  }
  throw new Error(`curvePath: ${entity.type} is not a curve`);
}

/**
 * Pure function. Screen polyline of a curve, for hit tests and box selection.
 *
 * @param {Object} entity
 * @param {Map<string, {x: number, y: number}>} points
 * @param {{zoom: number, panX: number, panY: number}} view
 * @returns {{x: number, y: number}[]}
 *
 * @example
 *   const pts = new Map([["a", {x: 0, y: 0}], ["b", {x: 1, y: 0}]]);
 *   screenPolyline({type: "line", p1: "a", p2: "b"}, pts, {zoom: 10, panX: 0, panY: 0}) // [{x: 0, y: 0}, {x: 10, y: 0}]
 */
export function screenPolyline(entity, points, view) {
  return entityPolyline(entity, id => points.get(id), HIT_SEGMENTS).map(p => toScreen(view, p.x, p.y));
}

/**
 * Pure function. Screen distance from a pixel to a curve entity (exact for lines, circles and arcs).
 *
 * @param {{x: number, y: number}} p - screen pixel
 * @param {Object} entity
 * @param {Map<string, {x: number, y: number}>} points
 * @param {{zoom: number, panX: number, panY: number}} view
 * @returns {number}
 *
 * @example
 *   const pts = new Map([["c", {x: 0, y: 0}]]);
 *   curveDistance({x: 13, y: 0}, {type: "circle", c: "c", r: 1}, pts, {zoom: 10, panX: 0, panY: 0}) // 3
 */
export function curveDistance(p, entity, points, view) {
  if (entity.type === "line") {
    const a = points.get(entity.p1), b = points.get(entity.p2);
    return segmentDistance(p, toScreen(view, a.x, a.y), toScreen(view, b.x, b.y));
  }
  if (entity.type === "circle" || entity.type === "arc") {
    const c = points.get(entity.c), cs = toScreen(view, c.x, c.y);
    const radial = Math.abs(Math.hypot(p.x - cs.x, p.y - cs.y) - entity.r * view.zoom);
    if (entity.type === "circle") return radial;
    const {a0, sweep} = arcAngles(entity, points);
    const angle = Math.atan2(-(p.y - cs.y), p.x - cs.x);  // screen y is down: flip back to sketch orientation
    if (ccwSweep(a0, angle) <= sweep) return radial;
    const ends = [entity.s, entity.e].map(id => toScreen(view, points.get(id).x, points.get(id).y));
    return Math.min(...ends.map(e => Math.hypot(p.x - e.x, p.y - e.y)));
  }
  const line = screenPolyline(entity, points, view);
  let best = Infinity;
  for (let i = 1; i < line.length; i++) best = Math.min(best, segmentDistance(p, line[i - 1], line[i]));
  return best;
}

/**
 * Pure function. Screen distance from a pixel to an axis line (X or Y, infinite, through the origin).
 *
 * @param {{x: number, y: number}} p
 * @param {"X"|"Y"} axis
 * @param {{zoom: number, panX: number, panY: number}} view
 * @returns {number}
 *
 * @example axisDistance({x: 30, y: 47}, "X", {zoom: 1, panX: 0, panY: 50}) // 3
 */
export function axisDistance(p, axis, view) {
  return axis === "X" ? Math.abs(p.y - view.panY) : Math.abs(p.x - view.panX);
}

/**
 * Pure function. The nearest point on a curve (sketch coordinates) to a sketch point: the foot on a line's infinite
 * extension (or an axis), the radial projection on a circle or arc (null outside an arc's sweep), null for splines.
 *
 * @param {{x: number, y: number}} q - sketch point
 * @param {Object|"X"|"Y"} curve - entity, or an axis name
 * @param {Map<string, {x: number, y: number}>} points
 * @returns {{x: number, y: number, t?: number}|null} t: position along a line, 0 at p1, 1 at p2
 *
 * @example projectOnCurve({x: 3, y: 4}, "X", new Map()) // {x: 3, y: 0, t: 3}
 */
export function projectOnCurve(q, curve, points) {
  if (curve === "X" || curve === "Y") {
    const d = AXES[curve];
    const t = q.x * d.x + q.y * d.y;
    return {x: t * d.x, y: t * d.y, t};
  }
  if (curve.type === "line") {
    const a = points.get(curve.p1), b = points.get(curve.p2);
    const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
    if (len2 === 0) return null;
    const t = ((q.x - a.x) * dx + (q.y - a.y) * dy) / len2;
    return {x: a.x + t * dx, y: a.y + t * dy, t};
  }
  if (curve.type === "circle" || curve.type === "arc") {
    const c = points.get(curve.c);
    const angle = Math.atan2(q.y - c.y, q.x - c.x);
    if (curve.type === "arc") {
      const {a0, sweep} = arcAngles(curve, points);
      if (ccwSweep(a0, angle) > sweep) return null;
    }
    return {x: c.x + curve.r * Math.cos(angle), y: c.y + curve.r * Math.sin(angle)};
  }
  return null;
}

/**
 * Pure function. Intersection of two infinite lines given as point + direction, or null when parallel.
 *
 * @param {{x: number, y: number}} p - a point on the first line
 * @param {{x: number, y: number}} u - its direction
 * @param {{x: number, y: number}} q - a point on the second line
 * @param {{x: number, y: number}} v - its direction
 * @returns {{x: number, y: number}|null}
 *
 * @example lineIntersection({x: 0, y: 1}, {x: 1, y: 0}, {x: 2, y: 0}, {x: 0, y: 1}) // {x: 2, y: 1}
 * @example lineIntersection({x: 0, y: 0}, {x: 1, y: 0}, {x: 0, y: 1}, {x: 2, y: 0}) // null
 */
export function lineIntersection(p, u, q, v) {
  const PARALLEL = 1e-12;  // cross product of unit-ish directions below this: no stable intersection
  const cross = u.x * v.y - u.y * v.x;
  if (Math.abs(cross) < PARALLEL * Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y)) return null;
  const t = ((q.x - p.x) * v.y - (q.y - p.y) * v.x) / cross;
  return {x: p.x + t * u.x, y: p.y + t * u.y};
}

/**
 * Pure function. Point and direction of a line entity or axis.
 *
 * @param {Object|"X"|"Y"} line
 * @param {Map<string, {x: number, y: number}>} points
 * @returns {{p: {x: number, y: number}, u: {x: number, y: number}}}
 *
 * @example lineRay("Y", new Map()) // {p: {x: 0, y: 0}, u: {x: 0, y: 1}}
 */
export function lineRay(line, points) {
  if (line === "X" || line === "Y") return {p: {x: 0, y: 0}, u: AXES[line]};
  const a = points.get(line.p1), b = points.get(line.p2);
  return {p: a, u: {x: b.x - a.x, y: b.y - a.y}};
}

/**
 * Pure function. Bounding box of the sketch geometry (sketch coordinates), or null when there is none.
 *
 * @param {Object[]} entities
 * @returns {{minX: number, minY: number, maxX: number, maxY: number}|null}
 *
 * @example sketchBounds([{id: "p", type: "point", x: 1, y: 2}, {id: "c", type: "circle", c: "p", r: 1}]) // {minX: 0, minY: 1, maxX: 2, maxY: 3}
 * @example sketchBounds([]) // null
 */
export function sketchBounds(entities) {
  const points = pointTable(entities);
  let box = null;
  const add = (x, y) => {
    box = box ? {minX: Math.min(box.minX, x), minY: Math.min(box.minY, y), maxX: Math.max(box.maxX, x), maxY: Math.max(box.maxY, y)}
              : {minX: x, minY: y, maxX: x, maxY: y};
  };
  for (const entity of entities) {
    if (entity.type === "point") add(entity.x, entity.y);
    else if (entity.type === "circle") { const c = points.get(entity.c); add(c.x - entity.r, c.y - entity.r); add(c.x + entity.r, c.y + entity.r); }
    else if (entity.type === "arc" || entity.type === "spline") for (const p of entityPolyline(entity, id => points.get(id), HIT_SEGMENTS)) add(p.x, p.y);
  }
  return box;
}

/**
 * Pure function. Whether a segment touches an axis-aligned rectangle (screen space).
 *
 * @param {{x: number, y: number}} a
 * @param {{x: number, y: number}} b
 * @param {{x0: number, y0: number, x1: number, y1: number}} rect - x0 < x1, y0 < y1
 * @returns {boolean}
 *
 * @example segmentTouchesRect({x: -5, y: 5}, {x: 15, y: 5}, {x0: 0, y0: 0, x1: 10, y1: 10}) // true
 * @example segmentTouchesRect({x: -5, y: -5}, {x: -1, y: 20}, {x0: 0, y0: 0, x1: 10, y1: 10}) // false
 */
export function segmentTouchesRect(a, b, rect) {
  const inside = p => p.x >= rect.x0 && p.x <= rect.x1 && p.y >= rect.y0 && p.y <= rect.y1;
  if (inside(a) || inside(b)) return true;
  // Liang–Barsky clipping: the segment touches the rectangle when its clipped parameter range is not empty
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - rect.x0], [dx, rect.x1 - a.x], [-dy, a.y - rect.y0], [dy, rect.y1 - a.y]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * Pure function. Whether a screen polyline is inside a rectangle (window selection) or touches it (crossing).
 *
 * @param {{x: number, y: number}[]} line
 * @param {{x0: number, y0: number, x1: number, y1: number}} rect
 * @param {boolean} crossing - true: touching is enough; false: every vertex must be inside
 * @returns {boolean}
 *
 * @example polylineInRect([{x: 1, y: 1}, {x: 20, y: 1}], {x0: 0, y0: 0, x1: 10, y1: 10}, false) // false
 * @example polylineInRect([{x: 1, y: 1}, {x: 20, y: 1}], {x0: 0, y0: 0, x1: 10, y1: 10}, true) // true
 */
export function polylineInRect(line, rect, crossing) {
  const inside = p => p.x >= rect.x0 && p.x <= rect.x1 && p.y >= rect.y0 && p.y <= rect.y1;
  if (!crossing) return line.every(inside);
  if (line.length === 1) return inside(line[0]);
  for (let i = 1; i < line.length; i++) if (segmentTouchesRect(line[i - 1], line[i], rect)) return true;
  return false;
}
