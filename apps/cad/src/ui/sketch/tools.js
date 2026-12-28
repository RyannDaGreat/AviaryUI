/**
 * Drawing-tool builders: turn the snapped clicks of a tool into new sketch entities and constraints (model.js).
 * All pure. Every curve owns its own points (like FreeCAD); joins are coincident constraints.
 */
import {nextId} from "../../cad/model.js";
import {ccwSweep} from "../../cad/sketch/geometry.js";
import {BUILTINS} from "./scene.js";
import {relationConstraints} from "./snap.js";

/** Id prefix per kind of item; constraints share the id space with entities so one selection can hold both. */
export const PREFIX = {point: "p", line: "l", circle: "c", arc: "a", spline: "s", constraint: "k"};

/** Tools and what each click means, for the status hint. */
export const TOOL_STEPS = {
  select: ["Click or drag to select; drag geometry to move it; double-click a dimension to edit it"],
  line: ["Click the start point", "Click the next point; double-click or Esc ends, click the start closes"],
  rect: ["Click the first corner", "Click the opposite corner"],
  rectCenter: ["Click the centre", "Click a corner"],
  circle: ["Click the centre", "Click a point on the circle"],
  arc: ["Click the start point", "Click the end point", "Click a point on the arc"],
  arcCenter: ["Click the centre", "Click the start point", "Click the end point (move the pointer to choose the side)"],
  spline: ["Click the first point", "Click more points; double-click or Esc ends, click the first point closes"],
  point: ["Click to place a point"],
  dimension: ["Click a line, circle, arc or point to dimension", "Click a second item, or click empty space to place the dimension"],
};

/**
 * Near-pure function (each call reserves an id in its own closure). Makes unique ids for new items of a sketch.
 *
 * @param {{entities: Object[], constraints: Object[]}} sketch
 * @returns {(kind: keyof PREFIX) => string}
 *
 * @example
 *   const alloc = idAllocator({entities: [{id: "p1"}, {id: "l1"}], constraints: [{id: "k4"}]});
 *   [alloc("point"), alloc("point"), alloc("constraint")] // ["p2", "p3", "k5"]
 */
export function idAllocator(sketch) {
  const used = new Set([...BUILTINS, ...sketch.entities.map(e => e.id), ...sketch.constraints.map(c => c.id)]);
  return kind => {
    const id = nextId(PREFIX[kind], used);
    used.add(id);
    return id;
  };
}

/**
 * Near-pure function (reserves ids through alloc). Gives each constraint an id.
 *
 * @param {Object[]} constraints - without ids
 * @param {(kind: string) => string} alloc
 * @returns {Object[]}
 *
 * @example withIds([{type: "horizontal", l: "l1"}], () => "k1") // [{id: "k1", type: "horizontal", l: "l1"}]
 */
export function withIds(constraints, alloc) {
  return constraints.map(c => ({id: alloc("constraint"), ...c}));
}

/**
 * Near-pure function (reserves ids through alloc). A new point at a snap, with the snap's point relations.
 *
 * @param {(kind: string) => string} alloc
 * @param {{x: number, y: number, relations?: Object[]}} snap
 * @param {boolean} [construction]
 * @returns {{point: Object, constraints: Object[]}}
 *
 * @example makePoint(() => "p1", {x: 1, y: 2, relations: [{type: "coincident", ref: "O"}]}).constraints // [{type: "coincident", a: "p1", b: "O"}]
 */
export function makePoint(alloc, snap, construction = false) {
  const point = {id: alloc("point"), type: "point", x: snap.x, y: snap.y};
  if (construction) point.construction = true;
  return {point, constraints: relationConstraints(snap.relations ?? [], point.id, null)};
}

/**
 * Near-pure function (reserves ids through alloc). A line between two snaps; the end snap may add horizontal /
 * vertical for the line itself.
 *
 * @param {(kind: string) => string} alloc
 * @param {Object} a - start snap
 * @param {Object} b - end snap
 * @returns {{entities: Object[], constraints: Object[], line: Object}}
 *
 * @example
 *   let n = 0; const alloc = kind => kind[0] + ++n;
 *   buildLine(alloc, {x: 0, y: 0}, {x: 5, y: 0, relations: [{type: "horizontal", ref: null}]}).constraints // [{type: "horizontal", l: "l3"}]
 */
export function buildLine(alloc, a, b) {
  const start = makePoint(alloc, a), end = makePoint(alloc, b);
  const line = {id: alloc("line"), type: "line", p1: start.point.id, p2: end.point.id};
  const hv = relationConstraints((b.relations ?? []).filter(r => r.ref === null), end.point.id, line.id);
  return {entities: [start.point, end.point, line], constraints: [...start.constraints, ...end.constraints, ...hv], line};
}

/**
 * Near-pure function (reserves ids through alloc). An axis-aligned rectangle from two opposite corners: 4 lines,
 * 4 coincident joins, 2 horizontal and 2 vertical. Corner snaps add their relations to those corners.
 *
 * @param {(kind: string) => string} alloc
 * @param {Object} a - first corner snap
 * @param {Object} b - opposite corner snap
 * @returns {{entities: Object[], constraints: Object[], corners: string[]}} corners: point ids at a, (b.x, a.y), b, (a.x, b.y)
 *
 * @example
 *   let n = 0; const alloc = kind => kind[0] + ++n;
 *   buildRect(alloc, {x: 0, y: 0}, {x: 4, y: 2}).constraints.length // 8
 */
export function buildRect(alloc, a, b) {
  const corners = [{x: a.x, y: a.y}, {x: b.x, y: a.y}, {x: b.x, y: b.y}, {x: a.x, y: b.y}];
  const snaps = [a, null, b, null];
  const entities = [], constraints = [], lines = [];
  for (let i = 0; i < 4; i++) {
    const start = makePoint(alloc, {...corners[i], relations: snaps[i]?.relations?.filter(r => r.ref !== null) ?? []});
    const end = makePoint(alloc, corners[(i + 1) % 4]);
    const line = {id: alloc("line"), type: "line", p1: start.point.id, p2: end.point.id};
    entities.push(start.point, end.point, line);
    constraints.push(...start.constraints);
    lines.push(line);
  }
  for (let i = 0; i < 4; i++) constraints.push({type: "coincident", a: lines[i].p2, b: lines[(i + 1) % 4].p1});
  constraints.push({type: "horizontal", l: lines[0].id}, {type: "vertical", l: lines[1].id}, {type: "horizontal", l: lines[2].id}, {type: "vertical", l: lines[3].id});
  return {entities, constraints, corners: lines.map(line => line.p1)};
}

/**
 * Near-pure function (reserves ids through alloc). A rectangle from its centre and a corner: buildRect plus a
 * construction centre point that the two diagonal corners are symmetric about, so it stays centred.
 *
 * @param {(kind: string) => string} alloc
 * @param {Object} center - centre snap
 * @param {Object} corner - corner snap
 * @returns {{entities: Object[], constraints: Object[]}}
 *
 * @example
 *   let n = 0; const alloc = kind => kind[0] + ++n;
 *   buildRectCenter(alloc, {x: 0, y: 0}, {x: 2, y: 1}).constraints.at(-1).type // "symmetric"
 */
export function buildRectCenter(alloc, center, corner) {
  const opposite = {x: 2 * center.x - corner.x, y: 2 * center.y - corner.y, relations: []};
  const rect = buildRect(alloc, opposite, corner);
  const mid = makePoint(alloc, center, true);
  return {
    entities: [...rect.entities, mid.point],
    constraints: [...rect.constraints, ...mid.constraints, {type: "symmetric", a: rect.corners[0], b: rect.corners[2], about: mid.point.id}],
  };
}

/**
 * Near-pure function (reserves ids through alloc). A circle from its centre and a point on it; a rim snap onto an
 * existing point puts that point on the circle.
 *
 * @param {(kind: string) => string} alloc
 * @param {Object} center - centre snap
 * @param {Object} rim - rim snap
 * @returns {{entities: Object[], constraints: Object[]}|null} null for a zero radius
 *
 * @example
 *   let n = 0; const alloc = kind => kind[0] + ++n;
 *   buildCircle(alloc, {x: 0, y: 0}, {x: 3, y: 4}).entities[1].r // 5
 */
export function buildCircle(alloc, center, rim) {
  const r = Math.hypot(rim.x - center.x, rim.y - center.y);
  if (r === 0) return null;
  const c = makePoint(alloc, center);
  const circle = {id: alloc("circle"), type: "circle", c: c.point.id, r};
  const onRim = (rim.relations ?? []).filter(rel => rel.type === "coincident").map(rel => ({type: "pointOnCircle", p: rel.ref, c: circle.id}));
  return {entities: [c.point, circle], constraints: [...c.constraints, ...onRim]};
}

/**
 * Pure function. Centre and radius of the circle through three points, or null when they are collinear.
 *
 * @param {{x: number, y: number}} a
 * @param {{x: number, y: number}} b
 * @param {{x: number, y: number}} c
 * @returns {{x: number, y: number, r: number}|null}
 *
 * @example circumcircle({x: 1, y: 0}, {x: -1, y: 0}, {x: 0, y: 1}) // {x: 0, y: 0, r: 1}
 * @example circumcircle({x: 0, y: 0}, {x: 1, y: 1}, {x: 2, y: 2}) // null
 */
export function circumcircle(a, b, c) {
  const COLLINEAR = 1e-12;  // relative area below this: the three points are on one line (infinite radius)
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  const scale = Math.max(Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - a.x, c.y - a.y)) ** 2;
  if (Math.abs(d) <= COLLINEAR * scale || scale === 0) return null;
  const a2 = a.x * a.x + a.y * a.y, b2 = b.x * b.x + b.y * b.y, c2 = c.x * c.x + c.y * c.y;
  const x = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const y = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  return {x: x + 0, y: y + 0, r: Math.hypot(a.x - x, a.y - y)};
}

/**
 * Near-pure function (reserves ids through alloc). An arc through start, end and a third point on it. Our arcs run
 * CCW from s to e, so the ends swap when the third point is on the clockwise side.
 *
 * @param {(kind: string) => string} alloc
 * @param {Object} s - start snap
 * @param {Object} e - end snap
 * @param {{x: number, y: number}} m - point on the arc
 * @returns {{entities: Object[], constraints: Object[]}|null} null when the points are collinear
 *
 * @example
 *   let n = 0; const alloc = kind => kind[0] + ++n;
 *   buildArc3(alloc, {x: 1, y: 0}, {x: -1, y: 0}, {x: 0, y: 1}).entities[3] // {id: "a4", type: "arc", c: "p1", s: "p2", e: "p3", r: 1}
 */
export function buildArc3(alloc, s, e, m) {
  const circle = circumcircle(s, e, m);
  if (!circle) return null;
  const angle = p => Math.atan2(p.y - circle.y, p.x - circle.x);
  const ccw = ccwSweep(angle(s), angle(m)) < ccwSweep(angle(s), angle(e));
  return arcFrom(alloc, {x: circle.x, y: circle.y, relations: []}, ccw ? s : e, ccw ? e : s, circle.r);
}

/**
 * Near-pure function (reserves ids through alloc). An arc from its centre, start and end direction. `ccw` says which
 * way the user swept; a clockwise sweep becomes a CCW arc from the end to the start.
 *
 * @param {(kind: string) => string} alloc
 * @param {Object} c - centre snap
 * @param {Object} s - start snap (sets the radius)
 * @param {{x: number, y: number}} toward - end direction point
 * @param {boolean} ccw
 * @returns {{entities: Object[], constraints: Object[]}|null} null for a zero radius
 *
 * @example
 *   let n = 0; const alloc = kind => kind[0] + ++n;
 *   buildArcCenter(alloc, {x: 0, y: 0}, {x: 2, y: 0}, {x: 0, y: 5}, true).entities[2] // {id: "p3", type: "point", x: ~0, y: 2}
 */
export function buildArcCenter(alloc, c, s, toward, ccw) {
  const r = Math.hypot(s.x - c.x, s.y - c.y);
  if (r === 0) return null;
  const a = Math.atan2(toward.y - c.y, toward.x - c.x);
  const e = {x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a), relations: []};
  return arcFrom(alloc, c, ccw ? s : e, ccw ? e : s, r);
}

/**
 * Near-pure function (reserves ids through alloc). The points and arc entity for a CCW arc.
 *
 * @example
 *   let n = 0; const alloc = kind => kind[0] + ++n;
 *   arcFrom(alloc, {x: 0, y: 0}, {x: 1, y: 0}, {x: 0, y: 1}, 1).entities.length // 4
 */
function arcFrom(alloc, c, s, e, r) {
  const cp = makePoint(alloc, c), sp = makePoint(alloc, s), ep = makePoint(alloc, e);
  const arc = {id: alloc("arc"), type: "arc", c: cp.point.id, s: sp.point.id, e: ep.point.id, r};
  return {entities: [cp.point, sp.point, ep.point, arc], constraints: [...cp.constraints, ...sp.constraints, ...ep.constraints]};
}

/**
 * Near-pure function (reserves ids through alloc). A spline through snapped points.
 *
 * @param {(kind: string) => string} alloc
 * @param {Object[]} snaps - two or more
 * @param {boolean} closed
 * @returns {{entities: Object[], constraints: Object[]}}
 *
 * @example
 *   let n = 0; const alloc = kind => kind[0] + ++n;
 *   buildSpline(alloc, [{x: 0, y: 0}, {x: 1, y: 1}, {x: 2, y: 0}], false).entities.at(-1).pts // ["p1", "p2", "p3"]
 */
export function buildSpline(alloc, snaps, closed) {
  const made = snaps.map(snap => makePoint(alloc, snap));
  const spline = {id: alloc("spline"), type: "spline", pts: made.map(m => m.point.id)};
  if (closed) spline.closed = true;
  return {entities: [...made.map(m => m.point), spline], constraints: made.flatMap(m => m.constraints)};
}
