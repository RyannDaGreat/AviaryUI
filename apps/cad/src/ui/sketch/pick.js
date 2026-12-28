/**
 * Picking in the sketch editor: what is under the pointer, what a selection box takes, and how a drag moves geometry.
 * All pure. Screen space is pixels, y down (view.js).
 */
import {segmentDistance} from "../../cad/sketch/geometry.js";
import {AXES, ORIGIN, axisDistance, curveDistance, entityPoints, isCurve, polylineInRect, screenPolyline} from "./scene.js";
import {toScreen} from "./view.js";

export const HIT_POINT_PX = 8;  // a point is hit from this far (screen px): small squares are hard to hit exactly
export const HIT_CURVE_PX = 6;  // a curve, dimension line or axis is hit from this far
export const DRAG_START_PX = 4;  // the pointer must travel this far with the button down before a click becomes a drag
const AXIS_NAMES = Object.keys(AXES);

/**
 * @typedef {{id: string, kind: "point"|"curve"|"axis"|"badge"|"dimension"|"dimensionLabel"}} Hit
 */

/**
 * Pure function. The item under a screen pixel. Priority: points, constraint badges, dimension text, dimension lines,
 * curves (nearest), axes. Within a class the nearest wins.
 *
 * @param {{x: number, y: number}} p - screen pixel
 * @param {Object} scene
 * @param {Object[]} scene.entities - solved entities
 * @param {Map<string, {x: number, y: number}>} scene.points - pointTable
 * @param {{zoom: number, panX: number, panY: number}} scene.view
 * @param {{id: string, sx: number, sy: number}[]} scene.badges - placed badge centres
 * @param {number} scene.badgeSize - badge side (px)
 * @param {{id: string, polylines: Object[][], text: {x: number, y: number}, textWidth: number, textHeight: number}[]} scene.dimensions - screen layouts
 * @returns {Hit|null}
 *
 * @example
 *   const view = {zoom: 1, panX: 0, panY: 0};
 *   const scene = {entities: [{id: "p1", type: "point", x: 10, y: 0}], points: new Map([["p1", {x: 10, y: 0}]]), view, badges: [], badgeSize: 16, dimensions: []};
 *   hitTest({x: 12, y: 3}, scene) // {id: "p1", kind: "point"}
 *   hitTest({x: 500, y: 500}, scene) // null
 */
export function hitTest(p, scene) {
  const {entities, points, view, badges, badgeSize, dimensions} = scene;
  let best = null;
  for (const [id, at] of points) {
    const s = toScreen(view, at.x, at.y), d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d <= HIT_POINT_PX && (!best || d < best.d)) best = {d, id};
  }
  if (best) return {id: best.id, kind: "point"};
  const half = badgeSize / 2;
  for (const badge of badges) if (Math.abs(badge.sx - p.x) <= half && Math.abs(badge.sy - p.y) <= half) return {id: badge.id, kind: "badge"};
  for (const dim of dimensions) {
    if (Math.abs(dim.text.x - p.x) <= dim.textWidth / 2 && Math.abs(dim.text.y - p.y) <= dim.textHeight / 2) return {id: dim.id, kind: "dimensionLabel"};
  }
  for (const dim of dimensions) {
    for (const line of dim.polylines) {
      for (let i = 1; i < line.length; i++) if (segmentDistance(p, line[i - 1], line[i]) <= HIT_CURVE_PX) return {id: dim.id, kind: "dimension"};
    }
  }
  best = null;
  for (const entity of entities) {
    if (!isCurve(entity)) continue;
    const d = curveDistance(p, entity, points, view);
    if (d <= HIT_CURVE_PX && (!best || d < best.d)) best = {d, id: entity.id};
  }
  if (best) return {id: best.id, kind: "curve"};
  for (const axis of AXIS_NAMES) if (axisDistance(p, axis, view) <= HIT_CURVE_PX) return {id: axis, kind: "axis"};
  return null;
}

/**
 * Pure function. Ids a selection box takes: curves and points that belong to no curve. (A curve's own points are not
 * taken, so a box round a drawing selects lines and circles, which is what constraint commands want.) A window box
 * (dragged left to right) takes what lies inside it; a crossing box (right to left) takes what it touches.
 *
 * @param {Object[]} entities - solved entities
 * @param {Map<string, {x: number, y: number}>} points
 * @param {{zoom: number, panX: number, panY: number}} view
 * @param {{x0: number, y0: number, x1: number, y1: number}} rect - screen pixels, x0 < x1, y0 < y1
 * @param {boolean} crossing
 * @returns {string[]}
 *
 * @example
 *   const entities = [{id: "p1", type: "point", x: 5, y: -5}, {id: "p2", type: "point", x: 50, y: -5}, {id: "l1", type: "line", p1: "p1", p2: "p2"}];
 *   const points = new Map([["p1", {x: 5, y: -5}], ["p2", {x: 50, y: -5}]]);
 *   boxSelect(entities, points, {zoom: 1, panX: 0, panY: 0}, {x0: 0, y0: 0, x1: 20, y1: 20}, true) // ["l1"]
 *   boxSelect(entities, points, {zoom: 1, panX: 0, panY: 0}, {x0: 0, y0: 0, x1: 20, y1: 20}, false) // []
 */
export function boxSelect(entities, points, view, rect, crossing) {
  return selectableIds(entities).filter(id => {
    const entity = entities.find(e => e.id === id);
    if (entity.type === "point") {
      const s = toScreen(view, entity.x, entity.y);
      return s.x >= rect.x0 && s.x <= rect.x1 && s.y >= rect.y0 && s.y <= rect.y1;
    }
    return polylineInRect(screenPolyline(entity, points, view), rect, crossing);
  });
}

/**
 * Pure function. Ids that "select all" and box selection work on: every curve, and the points that belong to no curve.
 *
 * @param {Object[]} entities
 * @returns {string[]}
 *
 * @example
 *   selectableIds([{id: "p1", type: "point", x: 0, y: 0}, {id: "p2", type: "point", x: 1, y: 0}, {id: "l1", type: "line", p1: "p1", p2: "p1"}, {id: "p3", type: "point", x: 5, y: 5}]) // ["l1", "p3"]
 */
export function selectableIds(entities) {
  const owned = new Set(entities.filter(isCurve).flatMap(entityPoints));
  return entities.filter(e => isCurve(e) || (e.type === "point" && !owned.has(e.id))).map(e => e.id);
}

/**
 * Pure function. How a drag of a hit item moves the sketch. A circle or arc dragged alone by its curve resizes (a radius
 * pull). Anything else translates: every point of the dragged items (the hit item plus the whole selection when the
 * hit item belongs to it) moves with the pointer, and the solver keeps the constraints.
 *
 * @param {string} hitId - the item grabbed
 * @param {string[]} selection - selected ids
 * @param {Object[]} entities - solved entities at the start of the drag
 * @returns {{kind: "radius", curve: string, center: string}|{kind: "translate", from: Map<string, {x: number, y: number}>}|null} null: nothing to drag (an axis, a dimension)
 *
 * @example
 *   const entities = [{id: "c", type: "point", x: 1, y: 2}, {id: "k", type: "circle", c: "c", r: 3}];
 *   planDrag("k", ["k"], entities) // {kind: "radius", curve: "k", center: "c"}
 *   planDrag("c", ["c"], entities).from.get("c") // {x: 1, y: 2}
 *   planDrag("X", ["X"], entities) // null
 */
export function planDrag(hitId, selection, entities) {
  const byId = new Map(entities.map(e => [e.id, e]));
  const hit = byId.get(hitId);
  const alone = selection.length === 1 && selection[0] === hitId;
  if (hit && alone && (hit.type === "circle" || hit.type === "arc")) return {kind: "radius", curve: hitId, center: hit.c};
  const items = selection.includes(hitId) ? selection : [hitId];
  const from = new Map();
  for (const id of items) {
    const entity = byId.get(id);
    if (!entity) continue;
    for (const pointId of entityPoints(entity)) {
      if (pointId !== ORIGIN && !from.has(pointId)) from.set(pointId, {x: byId.get(pointId).x, y: byId.get(pointId).y});
    }
  }
  return from.size ? {kind: "translate", from} : null;
}

/**
 * Pure function. The solver drag targets (solveSketch options.drag) for a pointer position during a drag.
 *
 * @param {NonNullable<ReturnType<typeof planDrag>>} plan
 * @param {{x: number, y: number}} start - sketch position of the pointer when the drag began
 * @param {{x: number, y: number}} now - sketch position of the pointer now
 * @param {Map<string, {x: number, y: number}>} points - current points (only the radius drag reads the centre)
 * @returns {{point: string, x?: number, y?: number, r?: number}[]}
 *
 * @example
 *   const plan = {kind: "translate", from: new Map([["p1", {x: 1, y: 2}]])};
 *   dragTargets(plan, {x: 0, y: 0}, {x: 3, y: 4}, new Map()) // [{point: "p1", x: 4, y: 6}]
 * @example
 *   dragTargets({kind: "radius", curve: "k", center: "c"}, {x: 0, y: 0}, {x: 3, y: 4}, new Map([["c", {x: 0, y: 0}]])) // [{point: "k.r", r: 5}]
 */
export function dragTargets(plan, start, now, points) {
  if (plan.kind === "radius") {
    const c = points.get(plan.center);
    return [{point: plan.curve + ".r", r: Math.hypot(now.x - c.x, now.y - c.y)}];
  }
  const dx = now.x - start.x, dy = now.y - start.y;
  return [...plan.from].map(([point, p]) => ({point, x: p.x + dx, y: p.y + dy}));
}
