/**
 * Dimension constraints in the sketch editor: which dimension a selection makes, how its text reads, and where its
 * drafting geometry (extension lines, dimension line or arc, arrowheads, text) goes. All pure.
 *
 * A dimension's `label` is an offset (sketch units) from its natural anchor, which is: the midpoint of the two measured
 * points for linear dimensions, the centre for radius and diameter, the intersection of the two lines for angles. The
 * offset places both the text and the dimension line (the line passes through the text's side of the measured items).
 */
import {evalExpr, formatNumber, isPlainNumber} from "../../cad/params.js";
import {arcPoints} from "../../cad/sketch/geometry.js";
import {classify} from "./edit.js";
import {AXES, lineIntersection, lineRay, projectOnCurve} from "./scene.js";
import {toScreen} from "./view.js";

export const ARROW_LENGTH_PX = 9;  // drafting arrowhead length on screen
export const ARROW_HALF_WIDTH_PX = 3;  // half the arrowhead's width on screen
const DEFAULT_OFFSET_PX = 28;  // a dimension line without a stored label sits this far from the measured items (screen px at the time of drawing)
const EXTENSION_GAP_PX = 4;  // extension lines start this far from the measured point, as drafting standards ask
const EXTENSION_OVERSHOOT_PX = 6;  // and run this far past the dimension line
const RADIAL_DEFAULT_RATIO = 1.4;  // a radius/diameter label with no stored offset sits at this many radii from the centre, at 45 degrees
const ARC_SEGMENTS = 40;  // polyline pieces of an angle dimension's arc: smooth at any usual zoom
const UNIT_SIGN = {angle: "\u00b0"};  // text suffix per dimension type; lengths are bare mm
const PREFIX = {radius: "R ", diameter: "\u00d8 "};  // text prefix per dimension type (the capital O with stroke exists in every font)
const TINY = 1e-12;  // a vector shorter than this has no direction

const add = (a, b) => ({x: a.x + b.x, y: a.y + b.y});
const sub = (a, b) => ({x: a.x - b.x, y: a.y - b.y});
const scale = (a, k) => ({x: a.x * k, y: a.y * k});
const dot = (a, b) => a.x * b.x + a.y * b.y;
const length = a => Math.hypot(a.x, a.y);
const unitOr = (a, fallback) => (length(a) < TINY ? fallback : scale(a, 1 / length(a)));

/**
 * Pure function. The dimension constraint (without id or value) that a selection makes: one line → length, one circle
 * → diameter, one arc → radius, two points → distance, a point and a line → distance, two lines → angle. Selected
 * constraints are ignored. Selection order decides the order of a and b.
 *
 * @param {{entities: Object[], constraints: Object[]}} sketch
 * @param {string[]} ids - selection, in order
 * @returns {{constraint: Object}|{error: string}}
 *
 * @example
 *   const sk = {entities: [{id: "l1", type: "line", p1: "a", p2: "b"}, {id: "l2", type: "line", p1: "c", p2: "d"}], constraints: []};
 *   dimensionFor(sk, ["l1"]) // {constraint: {type: "length", l: "l1"}}
 *   dimensionFor(sk, ["l1", "l2"]) // {constraint: {type: "angle", a: "l1", b: "l2"}}
 * @example dimensionFor({entities: [], constraints: []}, ["O", "X"]) // {constraint: {type: "distance", a: "O", b: "X"}}
 */
export function dimensionFor(sketch, ids) {
  const s = classify(sketch, ids);
  const kindOf = id => ["points", "lines", "circles", "arcs", "splines"].find(group => s[group].includes(id));
  const items = ids.filter(id => kindOf(id));
  const kinds = items.map(kindOf);
  if (items.length === 1) {
    const [id] = items;
    if (kinds[0] === "lines") return id in AXES ? {error: "An axis has no length: pick a second item"} : {constraint: {type: "length", l: id}};
    if (kinds[0] === "circles") return {constraint: {type: "diameter", c: id}};
    if (kinds[0] === "arcs") return {constraint: {type: "radius", c: id}};
    return {error: "Pick a second item to measure to"};
  }
  if (items.length === 2) {
    const [a, b] = items;
    if (kinds.every(kind => kind === "points")) return {constraint: {type: "distance", a, b}};
    if (kinds.includes("points") && kinds.includes("lines")) return {constraint: {type: "distance", a: items[kinds.indexOf("points")], b: items[kinds.indexOf("lines")]}};
    if (kinds.every(kind => kind === "lines")) return {constraint: {type: "angle", a, b}};
    return {error: "Cannot dimension that pair: pick two points, a point and a line, or two lines"};
  }
  return {error: "Pick one or two items to dimension"};
}

/**
 * Pure function. The text of a dimension: a driving dimension shows its value ("12.5", or "w/2 = 12.5" for an
 * expression); a reference dimension shows the measured value in parentheses. An expression that does not evaluate
 * shows "w/2 = ?" with the reason in `error`.
 *
 * @param {Object} constraint - dimension constraint (model.js)
 * @param {Object<string, number>} scope - parameter values
 * @param {() => number} measured - the current measured value (called only for reference dimensions)
 * @returns {{text: string, error: string|null}}
 *
 * @example dimensionText({type: "length", value: 12.5}, {}, () => 0) // {text: "12.5", error: null}
 * @example dimensionText({type: "radius", value: "w/2"}, {w: 25}, () => 0) // {text: "R w/2 = 12.5", error: null}
 * @example dimensionText({type: "angle", driving: false}, {}, () => 90) // {text: "(90\u00b0)", error: null}
 * @example dimensionText({type: "length", value: "q"}, {}, () => 0).text // "q = ?"
 */
export function dimensionText(constraint, scope, measured) {
  const unit = UNIT_SIGN[constraint.type] ?? "", prefix = PREFIX[constraint.type] ?? "";
  if (constraint.driving === false) return {text: `(${prefix}${formatNumber(measured())}${unit})`, error: null};
  try {
    const value = evalExpr(constraint.value, scope);
    const shown = formatNumber(value) + unit;
    return {text: prefix + (isPlainNumber(constraint.value) ? shown : `${String(constraint.value).trim()} = ${shown}`), error: null};
  } catch (error) {
    return {text: `${prefix}${String(constraint.value).trim()} = ?`, error: error.message};
  }
}

/**
 * Pure function. The drafting geometry of one dimension, in sketch coordinates.
 *
 * @param {Object} constraint - length, distance, distanceX, distanceY, radius, diameter or angle
 * @param {{points: Map<string, {x: number, y: number}>, entity: Map<string, Object>}} ctx - pointTable and entities by id
 * @param {number} px - sketch units per screen pixel (1 / zoom), for the screen-sized parts
 * @returns {{polylines: {x: number, y: number}[][], arrows: {at: {x: number, y: number}, dir: {x: number, y: number}}[], text: {x: number, y: number}, anchor: {x: number, y: number}}}
 *   arrows: the tip and the unit direction the tip points; anchor: the point the label offset is measured from
 *
 * @example
 *   const points = new Map([["a", {x: 0, y: 0}], ["b", {x: 100, y: 0}]]);
 *   const layout = dimensionLayout({type: "distance", a: "a", b: "b", label: [0, 5]}, {points, entity: new Map()}, 1);
 *   layout.text // {x: 50, y: 5}
 *   layout.polylines.at(-1) // [{x: 0, y: 5}, {x: 100, y: 5}] (the dimension line, last)
 */
export function dimensionLayout(constraint, ctx, px) {
  const c = constraint;
  const offset = c.label ? {x: c.label[0], y: c.label[1]} : null;
  const point = id => ctx.points.get(id);
  switch (c.type) {
    case "length": {
      const line = ctx.entity.get(c.l);
      return linearLayout(point(line.p1), point(line.p2), null, offset, px);
    }
    case "distance": return distanceLayout(c, ctx, offset, px);
    case "distanceX": return linearLayout(point(c.a), point(c.b), {x: 1, y: 0}, offset, px);
    case "distanceY": return linearLayout(point(c.a), point(c.b), {x: 0, y: 1}, offset, px);
    case "radius":
    case "diameter": return radialLayout(c.type, point(ctx.entity.get(c.c).c), ctx.entity.get(c.c).r, offset, px);
    case "angle": return angleLayout(lineEnds(c.a, ctx), lineEnds(c.b, ctx), offset, px);
    default: throw new Error(`dimensionLayout: ${c.type} is not a dimension`);
  }
}

/**
 * Pure function. Layout of a point-point or point-line distance.
 *
 * @example
 *   const points = new Map([["p", {x: 0, y: 4}]]);
 *   distanceLayout({a: "p", b: "X"}, {points, entity: new Map()}, null, 1).arrows.length // 2
 */
function distanceLayout(c, ctx, offset, px) {
  const kind = id => (id in AXES || ctx.entity.get(id)?.type === "line" ? "line" : "point");
  if (kind(c.a) === "point" && kind(c.b) === "point") return linearLayout(ctx.points.get(c.a), ctx.points.get(c.b), null, offset, px);
  const [pointId, lineId] = kind(c.a) === "point" ? [c.a, c.b] : [c.b, c.a];
  const p = ctx.points.get(pointId);
  const line = id => (id in AXES ? id : ctx.entity.get(id));
  const foot = projectOnCurve(p, line(lineId), ctx.points);
  const ray = lineRay(line(lineId), ctx.points);
  const lineNormal = unitOr({x: -ray.u.y, y: ray.u.x}, {x: 0, y: 1});
  return linearLayout(p, foot, length(sub(foot, p)) < TINY ? lineNormal : null, offset, px);  // on the line: measure along the normal
}

/**
 * Pure function. Layout of a linear dimension between a and b, measured along u (default: from a to b). The dimension
 * line is parallel to u through the text; extension lines join a and b to it; the arrows sit inside the extension
 * lines, or outside pointing in when they do not fit.
 *
 * @param {{x: number, y: number}} a
 * @param {{x: number, y: number}} b
 * @param {{x: number, y: number}|null} u - unit measuring direction, or null for a→b
 * @param {{x: number, y: number}|null} offset - text position relative to the midpoint of a and b, or null for the default
 * @param {number} px - sketch units per screen pixel
 * @returns {{polylines: Object[][], arrows: Object[], text: {x: number, y: number}, anchor: {x: number, y: number}}}
 *
 * @example linearLayout({x: 0, y: 0}, {x: 10, y: 0}, null, {x: 0, y: 5}, 1).text // {x: 5, y: 5}
 */
function linearLayout(a, b, u, offset, px) {
  const dir = u ?? unitOr(sub(b, a), {x: 1, y: 0});
  const n = {x: -dir.y, y: dir.x};
  const mid = scale(add(a, b), 0.5);
  const o = offset ?? scale(n, DEFAULT_OFFSET_PX * px);
  const d = dot(n, o), tText = dot(dir, o);
  const tA = dot(sub(a, mid), dir), tB = dot(sub(b, mid), dir);
  const at = t => add(add(mid, scale(n, d)), scale(dir, t));
  const tight = Math.abs(tB - tA) < 2 * ARROW_LENGTH_PX * px;  // inside arrows do not fit: they go outside, pointing in
  const reach = tight ? ARROW_LENGTH_PX * px : 0;
  const polylines = [];
  for (const [p, t] of [[a, tA], [b, tB]]) {
    const toLine = sub(at(t), p);
    const run = length(toLine);
    if (run < TINY) continue;
    const e = scale(toLine, 1 / run);
    polylines.push([add(p, scale(e, Math.min(EXTENSION_GAP_PX * px, run))), add(at(t), scale(e, EXTENSION_OVERSHOOT_PX * px))]);
  }
  polylines.push([at(Math.min(tA, tB, tText) - reach), at(Math.max(tA, tB, tText) + reach)]);
  const outward = tight ? -1 : 1;
  const arrows = [
    {at: at(tA), dir: scale(dir, (tA <= tB ? -1 : 1) * outward)},
    {at: at(tB), dir: scale(dir, (tA <= tB ? 1 : -1) * outward)},
  ];
  return {polylines, arrows, text: add(mid, o), anchor: mid};
}

/**
 * Pure function. Layout of a radius or diameter: a line through the centre at the label's angle, an arrowhead on the
 * rim (two for a diameter), the text at the label offset from the centre.
 *
 * @param {"radius"|"diameter"} type
 * @param {{x: number, y: number}} c - centre
 * @param {number} r
 * @param {{x: number, y: number}|null} offset - text position relative to the centre, or null for the default
 * @param {number} px
 * @returns {{polylines: Object[][], arrows: Object[], text: {x: number, y: number}, anchor: {x: number, y: number}}}
 *
 * @example radialLayout("radius", {x: 0, y: 0}, 10, {x: 20, y: 0}, 1).arrows // [{at: {x: 10, y: 0}, dir: {x: 1, y: 0}}]
 */
function radialLayout(type, c, r, offset, px) {
  const diagonal = {x: Math.SQRT1_2, y: Math.SQRT1_2};
  const o = offset && length(offset) > TINY ? offset : scale(diagonal, r * RADIAL_DEFAULT_RATIO);
  const dir = unitOr(o, diagonal);
  const rim = add(c, scale(dir, r));
  const tip = add(c, scale(dir, Math.max(length(o), r)));
  const arrows = [{at: rim, dir}];
  let from = c;
  if (type === "diameter") {
    from = sub(c, scale(dir, r));
    arrows.push({at: from, dir: scale(dir, -1)});
  }
  return {polylines: [[from, tip]], arrows, text: add(c, o), anchor: c};
}

/**
 * Pure function. Point and unit direction of a line given by id (entity or axis), and its extent for extension lines.
 *
 * @example lineEnds("X", {points: new Map(), entity: new Map()}) // {p: {x: 0, y: 0}, u: {x: 1, y: 0}, a: {x: 0, y: 0}, b: {x: 0, y: 0}}
 */
function lineEnds(id, ctx) {
  if (id in AXES) return {p: {x: 0, y: 0}, u: AXES[id], a: {x: 0, y: 0}, b: {x: 0, y: 0}};
  const line = ctx.entity.get(id);
  const a = ctx.points.get(line.p1), b = ctx.points.get(line.p2);
  return {p: a, u: unitOr(sub(b, a), {x: 1, y: 0}), a, b};
}

/**
 * Pure function. Layout of an angle between two lines: an arc about their intersection from the first line's
 * direction through the signed angle to the second's, arrowheads on both ends, extension lines where the arc lies
 * beyond a line, the text at the label offset from the intersection. Parallel lines have no intersection: only text.
 *
 * @param {{p: Object, u: Object, a: Object, b: Object}} la
 * @param {{p: Object, u: Object, a: Object, b: Object}} lb
 * @param {{x: number, y: number}|null} offset
 * @param {number} px
 * @returns {{polylines: Object[][], arrows: Object[], text: {x: number, y: number}, anchor: {x: number, y: number}}}
 *
 * @example
 *   const X = {p: {x: 0, y: 0}, u: {x: 1, y: 0}, a: {x: 0, y: 0}, b: {x: 10, y: 0}}, Y = {p: {x: 0, y: 0}, u: {x: 0, y: 1}, a: {x: 0, y: 0}, b: {x: 0, y: 10}};
 *   angleLayout(X, Y, {x: 5, y: 5}, 1).arrows.length // 2
 */
function angleLayout(la, lb, offset, px) {
  const vertex = lineIntersection(la.p, la.u, lb.p, lb.u);
  if (!vertex) {
    const mid = scale(add(la.p, lb.p), 0.5);
    return {polylines: [], arrows: [], text: add(mid, offset ?? scale({x: -la.u.y, y: la.u.x}, DEFAULT_OFFSET_PX * px)), anchor: mid};
  }
  const a0 = Math.atan2(la.u.y, la.u.x);
  const sweep = Math.atan2(la.u.x * lb.u.y - la.u.y * lb.u.x, dot(la.u, lb.u));  // signed angle from la to lb in (-pi, pi]
  const bisector = a0 + sweep / 2;
  const defaultOffset = scale({x: Math.cos(bisector), y: Math.sin(bisector)}, DEFAULT_OFFSET_PX * px);
  const o = offset && length(offset) > TINY ? offset : defaultOffset;
  const radius = length(o);
  const tangent = angle => ({x: -Math.sin(angle), y: Math.cos(angle)});  // direction of counter-clockwise motion
  const sign = sweep < 0 ? -1 : 1;
  const polylines = [arcPoints(vertex, radius, a0, sweep, ARC_SEGMENTS)];
  const end = radius + EXTENSION_OVERSHOOT_PX * px;
  for (const line of [la, lb]) {  // draw the part of each line's ray (from the vertex out to the arc) that the line itself does not cover
    const ts = [line.a, line.b].map(p => dot(sub(p, vertex), line.u));
    const tMin = Math.min(...ts), tMax = Math.max(...ts);
    if (tMin > 0) polylines.push([vertex, add(vertex, scale(line.u, Math.min(tMin, end)))]);
    if (tMax < end) polylines.push([add(vertex, scale(line.u, Math.max(tMax, 0))), add(vertex, scale(line.u, end))]);
  }
  const arrows = [
    {at: add(vertex, scale({x: Math.cos(a0), y: Math.sin(a0)}, radius)), dir: scale(tangent(a0), -sign)},
    {at: add(vertex, scale({x: Math.cos(a0 + sweep), y: Math.sin(a0 + sweep)}, radius)), dir: scale(tangent(a0 + sweep), sign)},
  ];
  return {polylines, arrows, text: add(vertex, o), anchor: vertex};
}

/**
 * Pure function. The label offset that puts a dimension's text at a sketch position: the position minus the natural
 * anchor of the layout computed with a zero offset. Used when the user clicks to place a label or drags one.
 *
 * @param {Object} constraint
 * @param {{points: Map<string, Object>, entity: Map<string, Object>}} ctx
 * @param {{x: number, y: number}} position - sketch coordinates of the wanted text position
 * @param {number} px
 * @returns {number[]} [dx, dy] sketch units, to store as constraint.label
 *
 * @example
 *   const points = new Map([["a", {x: 0, y: 0}], ["b", {x: 10, y: 0}]]);
 *   labelFor({type: "distance", a: "a", b: "b"}, {points, entity: new Map()}, {x: 5, y: 7}, 1) // [0, 7]
 */
export function labelFor(constraint, ctx, position, px) {
  const {anchor} = dimensionLayout(constraint, ctx, px);
  return [position.x - anchor.x, position.y - anchor.y];
}

/**
 * Pure function. The default label offset of a dimension drawn without one: where its text would sit.
 *
 * @param {Object} constraint
 * @param {{points: Map<string, Object>, entity: Map<string, Object>}} ctx
 * @param {number} px
 * @returns {number[]} [dx, dy]
 *
 * @example
 *   const points = new Map([["a", {x: 0, y: 0}], ["b", {x: 10, y: 0}]]);
 *   defaultLabel({type: "length", l: "l"}, {points, entity: new Map([["l", {id: "l", type: "line", p1: "a", p2: "b"}]])}, 1) // [0, 28]
 */
export function defaultLabel(constraint, ctx, px) {
  const {text, anchor} = dimensionLayout({...constraint, label: undefined}, ctx, px);
  return [text.x - anchor.x, text.y - anchor.y];
}

/**
 * Pure function. A layout on screen (pixels, y down): the polylines, arrow tips and directions, and the text position.
 *
 * @param {{polylines: Object[][], arrows: Object[], text: Object}} layout - from dimensionLayout
 * @param {{zoom: number, panX: number, panY: number}} view
 * @returns {{polylines: Object[][], arrows: {tip: {x: number, y: number}, dir: {x: number, y: number}}[], text: {x: number, y: number}}}
 *
 * @example
 *   dimensionScreen({polylines: [[{x: 0, y: 0}, {x: 1, y: 0}]], arrows: [{at: {x: 1, y: 0}, dir: {x: 1, y: 0}}], text: {x: 0, y: 1}}, {zoom: 10, panX: 0, panY: 0}).text // {x: 0, y: -10}
 */
export function dimensionScreen(layout, view) {
  const at = p => toScreen(view, p.x, p.y);
  return {
    polylines: layout.polylines.map(line => line.map(at)),
    arrows: layout.arrows.map(({at: tip, dir}) => ({tip: at(tip), dir: {x: dir.x, y: -dir.y}})),
    text: at(layout.text),
  };
}

/**
 * Pure function. SVG path data of a drafting arrowhead (a filled triangle) on screen.
 *
 * @param {{x: number, y: number}} tip
 * @param {{x: number, y: number}} dir - unit vector the tip points along
 * @returns {string}
 *
 * @example arrowPath({x: 10, y: 0}, {x: 1, y: 0}) // "M10 0L1 3L1 -3Z"
 */
export function arrowPath(tip, dir) {
  const base = {x: tip.x - dir.x * ARROW_LENGTH_PX, y: tip.y - dir.y * ARROW_LENGTH_PX};
  const side = {x: -dir.y * ARROW_HALF_WIDTH_PX, y: dir.x * ARROW_HALF_WIDTH_PX};
  const num = value => Math.round(value * 100) / 100 + 0;
  return `M${num(tip.x)} ${num(tip.y)}L${num(base.x + side.x)} ${num(base.y + side.y)}L${num(base.x - side.x)} ${num(base.y - side.y)}Z`;
}
