/**
 * Constraint badges: the small icon squares drawn next to constrained geometry. This file holds the icon art, where each
 * constraint's badges anchor, and a placement that keeps badges from covering each other. All pure; screen space is
 * pixels, y down (view.js).
 */
import {arcAngles, entityPoints} from "./scene.js";
import {toScreen} from "./view.js";

export const BADGE_PX = 16;  // a badge is this many screen pixels square (about the size of the text beside it)
const BADGE_GAP_PX = 2;  // free space kept between neighbouring badges
const BADGE_OFFSET_PX = 14;  // a badge sits this far from the geometry it belongs to, so it never hides it
const LEVEL = 1e-9;  // a unit normal this close to horizontal counts as horizontal (a vertical line)
const RIM_ANGLE = Math.PI / 4;  // a badge on a circle sits at 45 degrees, clear of the usual horizontal / vertical dimensions

/**
 * Icon art per constraint type, in a 12 x 12 box centred on (0, 0): `d` is stroked path data, `dots` are filled
 * circles [cx, cy, r]. Plain shapes (no font glyphs) so they look the same on every machine.
 */
export const GLYPHS = {
  horizontal: {d: "M-3 -4V4M3 -4V4M-3 0H3"},  // the letter H
  vertical: {d: "M-4 -4L0 4L4 -4"},  // the letter V
  parallel: {d: "M-2.5 4.5L0 -4.5M1.5 4.5L4 -4.5"},
  perpendicular: {d: "M-4.5 4H4.5M0 4V-4.5"},
  equal: {d: "M-4 -1.5H4M-4 1.5H4"},
  tangent: {d: "M-3 -1.5a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M-5 1.5H5"},
  coincident: {d: "", dots: [[0, 0, 2.6]]},
  symmetric: {d: "M0 -4.5V4.5M-5 0H-1.5M-3.5 -1.5L-5 0L-3.5 1.5M5 0H1.5M3.5 -1.5L5 0L3.5 1.5"},
  midpoint: {d: "M-5 2.5H5M-5 0.5V4.5M5 0.5V4.5", dots: [[0, -1.5, 1.8]]},
  fix: {d: "M-3.5 -0.5H3.5V4.5H-3.5ZM-2 -0.5V-2.5a2 2 0 0 1 4 0V-0.5"},
  pointOnLine: {d: "M-5 2.5H5", dots: [[0, -1, 2]]},
  pointOnCircle: {d: "M-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0", dots: [[4, 0, 2]]},
};

/**
 * Pure function. Where the badges of a constraint anchor: one per geometry it constrains, as a sketch position and the
 * screen direction to move away from the geometry. Built-in axes never get a badge (they are infinite).
 *
 * @param {Object} constraint - a non-dimension constraint (model.js)
 * @param {Map<string, {x: number, y: number}>} points - pointTable
 * @param {Map<string, Object>} entity - entities by id
 * @param {{zoom: number, panX: number, panY: number}} view
 * @returns {{x: number, y: number, dir: {x: number, y: number}}[]} dir: unit screen vector (y down)
 *
 * @example
 *   const points = new Map([["a", {x: 0, y: 0}], ["b", {x: 10, y: 0}]]);
 *   badgeAnchors({type: "horizontal", l: "l1"}, points, new Map([["l1", {id: "l1", type: "line", p1: "a", p2: "b"}]]), {zoom: 1, panX: 0, panY: 0})
 *   // [{x: 5, y: 0, dir: {x: 0, y: -1}}] (above the line on screen)
 */
export function badgeAnchors(constraint, points, entity, view) {
  const c = constraint;
  const refs = {
    horizontal: c.l ? [c.l] : [c.a, c.b],
    vertical: c.l ? [c.l] : [c.a, c.b],
    parallel: [c.a, c.b], perpendicular: [c.a, c.b], equal: [c.a, c.b], tangent: [c.a, c.b],
    coincident: [c.a], symmetric: [c.a, c.b], fix: [c.p], midpoint: [c.p], pointOnLine: [c.p], pointOnCircle: [c.p],
  }[c.type];
  if (!refs) throw new Error(`badgeAnchors: ${c.type} has no badge`);
  const anchors = [];
  for (const id of refs) {
    const found = labelPoint(id, points, entity);
    if (!found) continue;
    anchors.push({x: found.x, y: found.y, dir: awayFrom(found, points, entity, view)});
  }
  if (c.type === "symmetric" || c.type === "coincident" || (c.a && c.b && (c.type === "horizontal" || c.type === "vertical") && !c.l)) {
    return anchors.length ? [anchors[0]] : [];  // one badge for point-pair constraints
  }
  return anchors;
}

/**
 * Pure function. A representative sketch position of an item: a point's place, a line's midpoint, a circle's 45-degree
 * rim point, an arc's middle. Built-in axes have none (null).
 *
 * @param {string} id
 * @param {Map<string, {x: number, y: number}>} points
 * @param {Map<string, Object>} entity
 * @returns {{x: number, y: number, entity?: Object}|null}
 *
 * @example labelPoint("p1", new Map([["p1", {x: 1, y: 2}]]), new Map()) // {x: 1, y: 2}
 * @example labelPoint("X", new Map(), new Map()) // null
 */
export function labelPoint(id, points, entity) {
  if (points.has(id)) return points.get(id);
  const e = entity.get(id);
  if (!e) return null;
  if (e.type === "line") {
    const a = points.get(e.p1), b = points.get(e.p2);
    return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, entity: e};
  }
  if (e.type === "circle" || e.type === "arc") {
    const c = points.get(e.c);
    const {a0, sweep} = e.type === "arc" ? arcAngles(e, points) : {a0: RIM_ANGLE, sweep: 0};
    const angle = a0 + sweep / 2;
    return {x: c.x + e.r * Math.cos(angle), y: c.y + e.r * Math.sin(angle), entity: e};
  }
  if (e.type === "spline") {
    const ids = entityPoints(e), middle = points.get(ids[Math.floor(ids.length / 2)]);
    return {x: middle.x, y: middle.y, entity: e};
  }
  return null;
}

/**
 * Pure function. The screen direction a badge moves away from its anchor: off the side of a line (the upper or right
 * side on screen), off the outside of a circle, up and right of a point.
 *
 * @param {{x: number, y: number, entity?: Object}} found - from labelPoint
 * @param {Map<string, {x: number, y: number}>} points
 * @param {Map<string, Object>} entity
 * @param {{zoom: number, panX: number, panY: number}} view
 * @returns {{x: number, y: number}} unit vector
 *
 * @example awayFrom({x: 0, y: 0}, new Map(), new Map(), {zoom: 1, panX: 0, panY: 0}) // {x: 0.7071067811865476, y: -0.7071067811865476}
 */
function awayFrom(found, points, entity, view) {
  const e = found.entity;
  if (e?.type === "line") {
    const a = toScreen(view, points.get(e.p1).x, points.get(e.p1).y), b = toScreen(view, points.get(e.p2).x, points.get(e.p2).y);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!length) return {x: Math.SQRT1_2, y: -Math.SQRT1_2};  // a collapsed line has no side; a zero direction would make placeBadges loop forever
    const n = {x: (b.y - a.y) / length, y: -(b.x - a.x) / length};
    const upward = n.y < -LEVEL || (Math.abs(n.y) <= LEVEL && n.x > 0);  // choose the normal that points up (or right for a vertical line)
    return upward ? n : {x: -n.x, y: -n.y};
  }
  if (e?.type === "circle" || e?.type === "arc") {
    const c = toScreen(view, points.get(e.c).x, points.get(e.c).y), p = toScreen(view, found.x, found.y);
    const length = Math.hypot(p.x - c.x, p.y - c.y);
    if (!length) return {x: Math.SQRT1_2, y: -Math.SQRT1_2};  // zero radius: same reason as a collapsed line
    return {x: (p.x - c.x) / length, y: (p.y - c.y) / length};
  }
  return {x: Math.SQRT1_2, y: -Math.SQRT1_2};
}

/**
 * Pure function. Screen positions of badges, pushed apart so none overlaps another: each badge starts at its anchor
 * moved BADGE_OFFSET_PX along its direction, and slides sideways in whole badge steps until it is free.
 *
 * @param {{id: string, x: number, y: number, dir: {x: number, y: number}}[]} anchors - sketch positions, in draw order
 * @param {{zoom: number, panX: number, panY: number}} view
 * @returns {{id: string, sx: number, sy: number}[]} badge centres in screen pixels
 *
 * @example
 *   const view = {zoom: 1, panX: 0, panY: 0};
 *   placeBadges([{id: "k1", x: 0, y: 0, dir: {x: 0, y: -1}}, {id: "k2", x: 0, y: 0, dir: {x: 0, y: -1}}], view) // [{id: "k1", sx: 0, sy: -14}, {id: "k2", sx: 18, sy: -14}]
 */
export function placeBadges(anchors, view) {
  const step = BADGE_PX + BADGE_GAP_PX;
  const placed = [];
  for (const {id, x, y, dir} of anchors) {
    const base = toScreen(view, x, y);
    const home = {x: base.x + dir.x * BADGE_OFFSET_PX, y: base.y + dir.y * BADGE_OFFSET_PX};
    let slot = 0;
    const spot = () => ({sx: home.x - dir.y * slot * step, sy: home.y + dir.x * slot * step});  // slide along the perpendicular of dir
    while (placed.some(other => Math.abs(other.sx - spot().sx) < step && Math.abs(other.sy - spot().sy) < step)) slot++;
    placed.push({id, ...spot()});
  }
  return placed;
}
