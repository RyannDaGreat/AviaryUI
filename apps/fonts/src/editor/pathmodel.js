/**
 * Glyph outline model of the editor: pure functions over contours.
 *
 * The source of truth for a saved glyph is the opentype.js `Path.commands` list (M L Q C Z). To edit it, it is turned into
 * contours: `{closed, pts}` where `pts` is a flat point list `{x, y, t, smooth?}`. `t` is "on" (on-curve), "q" (the one
 * control point of a quadratic segment) or "c" (one of the two control points of a cubic segment). Between two on-curve
 * points there are 0 (line), 1 "q" (quadratic) or 2 "c" (cubic) control points. A contour always starts with an on-curve
 * point. In a closed contour the control points after the last on-curve point belong to the closing segment back to
 * `pts[0]`. Quadratic and cubic curves stay what they are: nothing here converts one into the other unless asked
 * (`setSegmentKind`). Font space is y-up: counter-clockwise has a positive area.
 *
 * Every function is pure (inputs are never mutated; results share nothing mutable with them).
 */

export const ON = "on", QUAD = "q", CUBIC = "c";
const THIRD = 1 / 3, TWO_THIRDS = 2 / 3;
const CORNER_KINK_DEGREES = 10;  // "Corner" turns the outgoing handle by this much. Smoothness is read from the outline (markSmooth), so a corner needs a real kink: handles on one line always read as smooth
const SMOOTH_COSINE = 0.9998;  // two handles are "collinear" when the angle between them differs from 180 degrees by under about 1 degree
const FLATTEN_STEPS = 16;      // line pieces per curve when a curve is turned into a polygon (area, containment, hit testing)
const HIT_SAMPLES = 24;        // samples per curve for pointer hit testing on a segment
const PARALLEL_EPSILON = 1e-9; // below this the cross product of two directions counts as parallel

/** Pure function. A point object. @example pt(1, 2, "on") // {x: 1, y: 2, t: "on"} */
export const pt = (x, y, t = ON, smooth = false) => smooth ? {x, y, t, smooth: true} : {x, y, t};

/** Pure function. A copy of a point. */
const clonePoint = point => ({...point});
/** Pure function. Deep copy of contours. */
export const cloneContours = contours => contours.map(contour => ({closed: contour.closed, pts: contour.pts.map(clonePoint)}));

/** Pure function. Point at fraction `t` from `a` to `b`. @example mix({x: 0, y: 0}, {x: 10, y: 20}, 0.5) // {x: 5, y: 10} */
const mix = (a, b, t) => ({x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t});
/** Pure function. Length of a vector. @example length({x: 3, y: 4}) // 5 */
const length = v => Math.hypot(v.x, v.y);
/** Pure function. Vector a - b. @example sub({x: 5, y: 5}, {x: 2, y: 1}) // {x: 3, y: 4} */
const sub = (a, b) => ({x: a.x - b.x, y: a.y - b.y});
/** Pure function. Vector a + b. @example add({x: 1, y: 2}, {x: 3, y: 4}) // {x: 4, y: 6} */
const add = (a, b) => ({x: a.x + b.x, y: a.y + b.y});
/** Pure function. Vector scaled by `s`. @example scaleBy({x: 1, y: 2}, 3) // {x: 3, y: 6} */
const scaleBy = (v, s) => ({x: v.x * s, y: v.y * s});
/** Pure function. 2D cross product a x b (positive when b is counter-clockwise from a). @example cross({x: 1, y: 0}, {x: 0, y: 1}) // 1 */
const cross = (a, b) => a.x * b.y - a.y * b.x;
/** Pure function. Dot product. @example dot({x: 1, y: 2}, {x: 3, y: 4}) // 11 */
const dot = (a, b) => a.x * b.x + a.y * b.y;
/** Pure function. Index wrapped into 0..count-1, also for negative indices. @example wrap(-1, 5) // 4 */
const wrap = (index, count) => ((index % count) + count) % count;

/** Pure function. Selection key of a point. @example nodeKey(2, 5) // "2:5" */
export const nodeKey = (contourIndex, pointIndex) => `${contourIndex}:${pointIndex}`;
/** Pure function. Inverse of `nodeKey`. @example parseKey("2:5") // {ci: 2, pi: 5} */
export const parseKey = key => { const [ci, pi] = key.split(":").map(Number); return {ci, pi}; };

// ---------------------------------------------------------------------------------------------------------------------
// commands <-> contours

/**
 * Pure function. Turns opentype.js path commands into editable contours. Every contour is closed (fonts have no open
 * contours); a final on-curve point equal to the start is merged into it. On-curve points with collinear handles on both
 * sides are marked smooth.
 *
 * @param {{type: string, x?: number, y?: number, x1?: number, y1?: number, x2?: number, y2?: number}[]} commands - M L Q C Z
 * @returns {{closed: boolean, pts: object[]}[]}
 *
 * @example commandsToContours([{type:"M",x:0,y:0},{type:"L",x:10,y:0},{type:"L",x:10,y:10},{type:"Z"}])[0].pts.length // 3
 * @example commandsToContours([{type:"M",x:0,y:0},{type:"Q",x1:5,y1:9,x:10,y:0},{type:"L",x:0,y:0},{type:"Z"}])[0].pts.map(p => p.t).join() // "on,q,on"
 */
export function commandsToContours(commands) {
  const contours = [];
  let current = null;
  /** Command. Closes the contour being read (mutates `contours` and `current`); a contour with no points is dropped. */
  const finish = () => {
    if (!current) return;
    const {pts} = current, first = pts[0], last = pts[pts.length - 1];
    if (pts.length > 1 && last.t === ON && last.x === first.x && last.y === first.y) pts.pop();
    current.closed = true;
    markSmooth(current);
    contours.push(current);
    current = null;
  };
  for (const cmd of commands) {
    if (cmd.type === "M") { finish(); current = {closed: true, pts: [pt(cmd.x, cmd.y)]}; }
    else if (!current) throw new Error(`path command ${cmd.type} before any M`);
    else if (cmd.type === "L") current.pts.push(pt(cmd.x, cmd.y));
    else if (cmd.type === "Q") current.pts.push(pt(cmd.x1, cmd.y1, QUAD), pt(cmd.x, cmd.y));
    else if (cmd.type === "C") current.pts.push(pt(cmd.x1, cmd.y1, CUBIC), pt(cmd.x2, cmd.y2, CUBIC), pt(cmd.x, cmd.y));
    else if (cmd.type === "Z") finish();
    else throw new Error(`unknown path command ${cmd.type}`);
  }
  finish();
  return contours;
}

/** Pure function. Marks on-curve points whose two neighbouring handles are collinear as smooth. Returns the same contour, mutated (private helper of `commandsToContours`). */
function markSmooth(contour) {
  const {pts} = contour, count = pts.length;
  if (count < 3) return;
  pts.forEach((point, i) => {
    if (point.t !== ON) return;
    const before = pts[wrap(i - 1, count)], after = pts[wrap(i + 1, count)];
    if (before.t === ON || after.t === ON) return;
    const a = sub(point, before), b = sub(after, point), la = length(a), lb = length(b);
    if (la && lb && dot(a, b) / (la * lb) > SMOOTH_COSINE) point.smooth = true;
  });
}

/**
 * Pure function. Turns contours back into path commands. Coordinates are rounded to whole font units when `round` is true:
 * the OpenType writer stores whole units, so the editor keeps them whole to show exactly what is saved.
 *
 * @param {{closed: boolean, pts: object[]}[]} contours
 * @param {boolean} [round] - Round every coordinate to an integer (default true)
 * @returns {object[]} opentype.js path commands
 *
 * @example contoursToCommands(commandsToContours([{type:"M",x:0,y:0},{type:"L",x:5,y:0},{type:"L",x:5,y:5},{type:"Z"}])).map(c => c.type).join("") // "MLLZ"
 * @example contoursToCommands([{closed: true, pts: [pt(0,0), pt(5,9,"q"), pt(10,0)]}])[1] // {type: "Q", x1: 5, y1: 9, x: 0, y: 0}
 */
export function contoursToCommands(contours, round = true) {
  const r = round ? Math.round : value => value;
  const commands = [];
  for (const contour of contours) {
    const {pts} = contour;
    if (!pts.length) continue;
    commands.push({type: "M", x: r(pts[0].x), y: r(pts[0].y)});
    for (const segment of segmentsOf(contour)) {
      const end = pts[segment.end % pts.length], offs = segment.offs.map(i => pts[i]);
      if (offs.length === 0) { if (!(contour.closed && segment.closing)) commands.push({type: "L", x: r(end.x), y: r(end.y)}); }
      else if (offs.length === 1) commands.push({type: "Q", x1: r(offs[0].x), y1: r(offs[0].y), x: r(end.x), y: r(end.y)});
      else commands.push({type: "C", x1: r(offs[0].x), y1: r(offs[0].y), x2: r(offs[1].x), y2: r(offs[1].y), x: r(end.x), y: r(end.y)});
    }
    if (contour.closed) commands.push({type: "Z"});
  }
  return commands;
}

/**
 * Pure function. The segments of a contour: `{start, offs, end, closing, kind}`; `start` and `end` are indices of on-curve
 * points (`end` equals `pts.length` for the closing segment of a closed contour, which ends at point 0), `offs` the
 * indices of the control points between, `kind` "line" | "quad" | "cubic".
 *
 * @example segmentsOf({closed: true, pts: [pt(0,0), pt(5,5), pt(9,0)]}).map(s => s.kind).join() // "line,line,line"
 * @example segmentsOf({closed: false, pts: [pt(0,0), pt(1,1,"c"), pt(2,1,"c"), pt(3,0)]}).map(s => s.kind).join() // "cubic"
 */
export function segmentsOf(contour) {
  const {pts, closed} = contour, ons = [];
  pts.forEach((point, i) => { if (point.t === ON) ons.push(i); });
  const segments = [];
  const count = closed ? ons.length : ons.length - 1;
  for (let k = 0; k < count; k++) {
    const start = ons[k], closing = k + 1 === ons.length, end = closing ? pts.length : ons[k + 1];
    const offs = []; for (let i = start + 1; i < end; i++) offs.push(i);
    segments.push({start, offs, end, closing, kind: offs.length === 0 ? "line" : offs.length === 1 ? "quad" : "cubic"});
  }
  return segments;
}

/** Pure function. Coordinates `[start, ...controls, end]` of a segment. */
export function segmentPoints(contour, segment) {
  const {pts} = contour;
  return [pts[segment.start], ...segment.offs.map(i => pts[i]), pts[segment.end % pts.length]];
}

// ---------------------------------------------------------------------------------------------------------------------
// curve maths

/**
 * Pure function. Point of a Bezier curve (any degree) at t, by de Casteljau.
 * @param {{x: number, y: number}[]} points - 2 (line), 3 (quadratic) or 4 (cubic) control points
 * @example evalCurve([{x:0,y:0},{x:10,y:0}], 0.25) // {x: 2.5, y: 0}
 * @example evalCurve([{x:0,y:0},{x:5,y:10},{x:10,y:0}], 0.5) // {x: 5, y: 5}
 */
export function evalCurve(points, t) {
  let level = points;
  while (level.length > 1) level = level.slice(1).map((p, i) => mix(level[i], p, t));
  return level[0];
}

/**
 * Pure function. Splits a Bezier curve (any degree) at t into two curves of the same degree.
 * @example splitCurve([{x:0,y:0},{x:10,y:0}], 0.5)[0][1] // {x: 5, y: 0}
 * @example splitCurve([{x:0,y:0},{x:5,y:10},{x:10,y:0}], 0.5)[1].map(p => p.x).join() // "5,7.5,10"
 */
export function splitCurve(points, t) {
  const left = [points[0]], right = [points[points.length - 1]];
  let level = points;
  while (level.length > 1) {
    level = level.slice(1).map((p, i) => mix(level[i], p, t));
    left.push(level[0]);
    right.unshift(level[level.length - 1]);
  }
  return [left, right];
}

/** Pure function. Control points of a segment as a polyline of `steps` pieces (points on the curve). */
function flattenPoints(points, steps = FLATTEN_STEPS) {
  if (points.length === 2) return [points[0]];
  return Array.from({length: steps}, (_, i) => evalCurve(points, i / steps));
}

/**
 * Pure function. A contour as a polygon (on-curve points and samples along curves).
 * @example flatten({closed: true, pts: [pt(0,0), pt(4,0), pt(4,4)]}).length // 3
 */
export function flatten(contour) {
  return segmentsOf(contour).flatMap(segment => flattenPoints(segmentPoints(contour, segment)))
    .concat(contour.closed ? [] : [contour.pts[contour.pts.length - 1]]);
}

/**
 * Pure function. Signed area of a contour (shoelace over its flattened polygon). In y-up font space counter-clockwise is positive.
 * @example signedArea({closed: true, pts: [pt(0,0), pt(10,0), pt(10,10), pt(0,10)]}) // 100
 * @example signedArea({closed: true, pts: [pt(0,0), pt(0,10), pt(10,10), pt(10,0)]}) // -100
 */
export function signedArea(contour) {
  const poly = flatten(contour);
  let sum = 0;
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; sum += p.x * q.y - q.x * p.y; });
  return sum / 2;
}

/** Pure function. Is the point inside the polygon (even-odd ray casting)? */
const insidePolygon = (p, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
};

/**
 * Pure function. Exact bounding box of contours (curve extrema included), or null when there is nothing.
 * @returns {{xMin: number, yMin: number, xMax: number, yMax: number}|null}
 * @example boundsOf([{closed: true, pts: [pt(0,0), pt(5,10,"q"), pt(10,0)]}]) // {xMin: 0, yMin: 0, xMax: 10, yMax: 5}
 */
export function boundsOf(contours) {
  let box = null;
  /** Command. Grows the bounding box `box` to contain a point. */
  const include = p => {
    box = box ? {xMin: Math.min(box.xMin, p.x), yMin: Math.min(box.yMin, p.y), xMax: Math.max(box.xMax, p.x), yMax: Math.max(box.yMax, p.y)}
      : {xMin: p.x, yMin: p.y, xMax: p.x, yMax: p.y};
  };
  for (const contour of contours) {
    contour.pts.forEach(p => { if (p.t === ON) include(p); });
    for (const segment of segmentsOf(contour)) {
      const points = segmentPoints(contour, segment);
      if (points.length > 2) for (const t of extremaParameters(points)) include(evalCurve(points, t));
    }
  }
  return box;
}

/** Pure function. Parameters in (0, 1) where a quadratic or cubic has a horizontal or vertical tangent. */
function extremaParameters(points) {
  const roots = [];
  for (const axis of ["x", "y"]) {
    const v = points.map(p => p[axis]);
    if (v.length === 3) {
      const denominator = v[0] - 2 * v[1] + v[2];
      if (Math.abs(denominator) > PARALLEL_EPSILON) roots.push((v[0] - v[1]) / denominator);
    } else {
      const a = -v[0] + 3 * v[1] - 3 * v[2] + v[3], b = 2 * (v[0] - 2 * v[1] + v[2]), c = v[1] - v[0];
      if (Math.abs(a) < PARALLEL_EPSILON) { if (Math.abs(b) > PARALLEL_EPSILON) roots.push(-c / b); }
      else {
        const discriminant = b * b - 4 * a * c;
        if (discriminant >= 0) { const root = Math.sqrt(discriminant); roots.push((-b + root) / (2 * a), (-b - root) / (2 * a)); }
      }
    }
  }
  return roots.filter(t => t > 0 && t < 1);
}

/** Pure function. Exact bounds of path commands (see `boundsOf`). */
export const commandsBounds = commands => boundsOf(commandsToContours(commands));

// ---------------------------------------------------------------------------------------------------------------------
// editing operations. A selection is a Set of node keys ("contour:point").

/** Pure function. Indices of the off-curve points that sit directly beside the point at `index` (cyclic). */
const adjacentOffs = (contour, index) => {
  const {pts, closed} = contour, count = pts.length, result = [];
  for (const step of [-1, 1]) {
    const next = index + step;
    if (!closed && (next < 0 || next >= count)) continue;
    const neighbour = wrap(next, count);
    if (pts[neighbour].t !== ON) result.push(neighbour);
  }
  return result;
};

/**
 * Pure function. Moves the selected points by (dx, dy). An on-curve point takes the control points beside it along.
 * Moving a control point alone keeps a smooth on-curve point smooth: the opposite handle turns to stay collinear (its length is kept).
 *
 * @param {object[]} contours
 * @param {Set<string>} selection
 * @param {number} dx
 * @param {number} dy
 * @returns {object[]} new contours
 *
 * @example const c = [{closed: true, pts: [pt(0,0), pt(10,0), pt(10,10)]}]; moveSelected(c, new Set(["0:1"]), 5, 0)[0].pts[1] // {x: 15, y: 0, t: "on"}
 */
export function moveSelected(contours, selection, dx, dy) {
  const result = cloneContours(contours);
  const moving = new Set();
  for (const key of selection) {
    const {ci, pi} = parseKey(key);
    if (!result[ci]?.pts[pi]) continue;
    moving.add(key);
    if (result[ci].pts[pi].t === ON) for (const off of adjacentOffs(result[ci], pi)) moving.add(nodeKey(ci, off));
  }
  for (const key of moving) { const {ci, pi} = parseKey(key); result[ci].pts[pi].x += dx; result[ci].pts[pi].y += dy; }
  for (const key of selection) {
    const {ci, pi} = parseKey(key);
    const point = result[ci]?.pts[pi];
    if (point && point.t !== ON) keepSmooth(result[ci], pi);
  }
  return result;
}

/** Pure function. Turns the handle opposite to the control point `index` so its owner stays smooth. Mutates `contour` (private helper). */
function keepSmooth(contour, index) {
  const {pts} = contour, count = pts.length, handle = pts[index];
  const owners = [];
  for (const step of [-1, 1]) {
    const neighbour = wrap(index + step, count);
    if (pts[neighbour].t === ON && (contour.closed || (index + step >= 0 && index + step < count))) owners.push({owner: neighbour, step});
  }
  for (const {owner, step} of owners) {
    const on = pts[owner];
    if (!on.smooth) continue;
    const oppositeIndex = wrap(owner + step, count), opposite = pts[oppositeIndex];
    if (opposite.t !== handle.t || oppositeIndex === index) continue;
    const direction = sub(on, handle), size = length(direction);
    if (!size) continue;
    const keep = length(sub(opposite, on));
    const unit = scaleBy(direction, keep / size);
    opposite.x = on.x + unit.x; opposite.y = on.y + unit.y;
  }
}

/**
 * Pure function. Deletes the selected points. A deleted on-curve point is bridged: the segments around it merge into one
 * (a line if both were lines, a quadratic if both were quadratic, else a cubic). A deleted control point is retracted: a
 * quadratic segment becomes a line; a cubic handle moves onto its on-curve point (both retracted: a line). A contour left
 * with fewer than two on-curve points is dropped (it has no area).
 *
 * @returns {{contours: object[], selection: Set<string>}} The new contours; nothing stays selected
 * @example deleteSelected([{closed: true, pts: [pt(0,0), pt(10,0), pt(10,10), pt(0,10)]}], new Set(["0:1"])).contours[0].pts.length // 3
 */
export function deleteSelected(contours, selection) {
  let result = cloneContours(contours);
  const byContour = new Map();
  for (const key of selection) { const {ci, pi} = parseKey(key); byContour.set(ci, [...(byContour.get(ci) ?? []), pi]); }
  for (const [ci, indices] of byContour) {
    let contour = result[ci];
    for (const index of [...indices].sort((a, b) => b - a)) {
      if (!contour.pts[index]) continue;
      contour = contour.pts[index].t === ON ? removeOnPoint(contour, index) : retractControl(contour, index);
      if (!contour) break;
    }
    result[ci] = contour;
  }
  result = result.filter(Boolean);
  return {contours: result, selection: new Set()};
}

/** Pure function. A contour without the on-curve point at `index`, its two segments merged; null if too few on-curve points remain. */
function removeOnPoint(contour, index) {
  const {pts, closed} = contour, count = pts.length;
  const onCount = pts.filter(p => p.t === ON).length;
  if (onCount <= (closed ? 2 : 1)) return null;
  const segments = segmentsOf(contour);
  const segIn = segments.find(s => s.end % count === index && (closed || s.end < count)), segOut = segments.find(s => s.start === index);
  const removed = new Set([index, ...(segIn?.offs ?? []), ...(segOut?.offs ?? [])]);
  let merged = [];
  if (segIn && segOut) {
    const a = pts[segIn.start], b = pts[segOut.end % count];
    if (segIn.kind === "quad" && segOut.kind === "quad") merged = [pt(...intersectOrMid(a, pts[segIn.offs[0]], b, pts[segOut.offs[0]]), QUAD)];
    else if (segIn.kind !== "line" || segOut.kind !== "line") {
      const c1 = segIn.kind === "line" ? a : segIn.kind === "quad" ? cubicControlAtStart(a, pts[segIn.offs[0]]) : pts[segIn.offs[0]];
      const c2 = segOut.kind === "line" ? b : segOut.kind === "quad" ? cubicControlAtEnd(b, pts[segOut.offs[0]]) : pts[segOut.offs[1]];
      merged = [pt(c1.x, c1.y, CUBIC), pt(c2.x, c2.y, CUBIC)];
    }
    const kept = pts.filter((_, i) => !removed.has(i));
    kept.splice(kept.indexOf(a) + 1, 0, ...merged);
    return {closed, pts: kept};
  }
  return {closed, pts: pts.filter((_, i) => !removed.has(i))};
}

/** Pure function. Quadratic control point `q` between `start` and the curve's end, as the cubic control point next to `start` (exact degree elevation). */
const cubicControlAtStart = (start, q) => add(scaleBy(start, THIRD), scaleBy(q, TWO_THIRDS));
/** Pure function. Quadratic control point `q` as the cubic control point next to `end`. */
const cubicControlAtEnd = (end, q) => add(scaleBy(end, THIRD), scaleBy(q, TWO_THIRDS));

/** Pure function. Intersection of the lines start-q1 and end-q2 as [x, y]; the midpoint of q1 and q2 when they are parallel. */
function intersectOrMid(start, q1, end, q2) {
  const d1 = sub(q1, start), d2 = sub(q2, end), denominator = cross(d1, d2);
  if (Math.abs(denominator) < PARALLEL_EPSILON) { const m = mix(q1, q2, 0.5); return [m.x, m.y]; }
  const t = cross(sub(end, start), d2) / denominator;
  const p = add(start, scaleBy(d1, t));
  return [p.x, p.y];
}

/** Pure function. A contour with the control point at `index` retracted (see `deleteSelected`). */
function retractControl(contour, index) {
  const pts = contour.pts.map(clonePoint), count = pts.length, handle = pts[index];
  if (handle.t === QUAD) { pts.splice(index, 1); return {closed: contour.closed, pts}; }
  const previous = pts[wrap(index - 1, count)];
  const owner = previous.t === ON ? previous : pts[wrap(index + 1, count)];
  handle.x = owner.x; handle.y = owner.y;
  const segment = segmentsOf({closed: contour.closed, pts}).find(s => s.offs.includes(index));
  if (segment) {
    const [c1, c2] = segment.offs.map(i => pts[i]), a = pts[segment.start], b = pts[segment.end % count];
    if (c1.x === a.x && c1.y === a.y && c2.x === b.x && c2.y === b.y) {
      const drop = new Set(segment.offs);
      return {closed: contour.closed, pts: pts.filter((_, i) => !drop.has(i))};
    }
  }
  return {closed: contour.closed, pts};
}

/**
 * Pure function. Inserts an on-curve point into a segment at parameter t (the curve is split there, so its shape is kept).
 * @param {object[]} contours
 * @param {number} ci - Contour index
 * @param {number} start - Index of the segment's start on-curve point
 * @param {number} t - Parameter in (0, 1)
 * @returns {{contours: object[], index: number}} The new contours and the index of the new point
 * @example insertPoint([{closed: true, pts: [pt(0,0), pt(10,0), pt(10,10)]}], 0, 0, 0.5).contours[0].pts[1] // {x: 5, y: 0, t: "on"}
 */
export function insertPoint(contours, ci, start, t) {
  const result = cloneContours(contours), contour = result[ci];
  const segment = segmentsOf(contour).find(s => s.start === start);
  if (!segment) throw new Error(`contour ${ci} has no segment starting at ${start}`);
  const points = segmentPoints(contour, segment), [left, right] = splitCurve(points, t);
  const middle = left[left.length - 1];
  const kind = points.length === 2 ? ON : points.length === 3 ? QUAD : CUBIC;
  const inserted = [...left.slice(1, -1).map(p => pt(p.x, p.y, kind)), pt(middle.x, middle.y, ON, kind !== ON),
    ...right.slice(1, -1).map(p => pt(p.x, p.y, kind))];
  const replaceFrom = start + 1, replaceCount = segment.offs.length;
  contour.pts.splice(replaceFrom, replaceCount, ...inserted);
  return {contours: result, index: replaceFrom + left.length - 2};
}

/**
 * Pure function. Makes the selected on-curve points smooth (`smooth` true) or corners (false).
 * Corner: a point whose two handles lie on one line gets its outgoing handle turned by CORNER_KINK_DEGREES (the outline stores no
 * smooth flag, it reads smoothness from the handles); a point that already has a kink or a line on one side is left as it is.
 * Smooth: the two handles beside a point are turned onto one line (lengths kept); a point between line segments gets
 * cubic handles of a third of the neighbouring segment lengths along the line through its neighbours.
 * @example const c = [{closed: true, pts: [pt(0,0), pt(10,0), pt(10,10), pt(0,10)]}]; setSmooth(c, new Set(["0:1"]), true)[0].pts.length // 6
 * @example const c = [{closed: true, pts: [pt(-10,0,CUBIC), pt(0,0,ON,true), pt(10,0,CUBIC), pt(20,20), pt(-20,20)]}]; setSmooth(c, new Set(["0:1"]), false)[0].pts[2].y > 0 // true: the handle turned
 */
export function setSmooth(contours, selection, smooth) {
  const result = cloneContours(contours);
  const keys = [...selection].map(parseKey).filter(({ci, pi}) => result[ci]?.pts[pi]?.t === ON)
    .sort((a, b) => a.ci - b.ci || b.pi - a.pi);
  for (const {ci, pi} of keys) {
    const contour = result[ci];
    if (smooth) smoothPoint(contour, pi); else cornerPoint(contour, pi);
  }
  return result;
}

/** Pure function. Makes the on-curve point at `index` of `contour` a corner in place by kinking its handles (private helper of `setSmooth`; see CORNER_KINK_DEGREES). */
function cornerPoint(contour, index) {
  const {pts} = contour, count = pts.length, point = pts[index];
  delete point.smooth;
  const before = pts[wrap(index - 1, count)], after = pts[wrap(index + 1, count)];
  if (count < 3 || before.t === ON || after.t === ON) return;
  const incoming = sub(point, before), outgoing = sub(after, point), lengths = length(incoming) * length(outgoing);
  if (!lengths || dot(incoming, outgoing) / lengths <= SMOOTH_COSINE) return;  // a handle has no length, or the handles already make a kink
  const angle = CORNER_KINK_DEGREES * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  after.x = point.x + outgoing.x * cos - outgoing.y * sin;
  after.y = point.y + outgoing.x * sin + outgoing.y * cos;
}

/** Pure function. Smooths the on-curve point at `index` of `contour` in place (private helper of `setSmooth`). A point between two lines gets cubic handles. */
function smoothPoint(contour, index) {
  const {pts, closed} = contour, count = pts.length, point = pts[index];
  const prevOn = prevOnIndex(contour, index), nextOn = nextOnIndex(contour, index);
  if (prevOn < 0 || nextOn < 0) return;
  const prev = pts[prevOn], next = pts[nextOn];
  const beforeIndex = closed || index > 0 ? wrap(index - 1, count) : -1, afterIndex = closed || index < count - 1 ? wrap(index + 1, count) : -1;
  const inIndex = beforeIndex >= 0 && pts[beforeIndex].t !== ON ? beforeIndex : -1;
  const outIndex = afterIndex >= 0 && pts[afterIndex].t !== ON ? afterIndex : -1;
  if (inIndex < 0 && outIndex < 0) {
    const tangent = unitVector(sub(next, prev));
    if (!length(tangent)) return;
    const lengthIn = length(sub(point, prev)) * THIRD, lengthOut = length(sub(next, point)) * THIRD;
    const before = [pt(prev.x, prev.y, CUBIC), pt(point.x - tangent.x * lengthIn, point.y - tangent.y * lengthIn, CUBIC)];
    const after = [pt(point.x + tangent.x * lengthOut, point.y + tangent.y * lengthOut, CUBIC), pt(next.x, next.y, CUBIC)];
    if (index === 0) { pts.splice(1, 0, ...after); pts.push(...before); }
    else pts.splice(index, 1, ...before, point, ...after);
  } else {
    const keepIn = inIndex >= 0 ? length(sub(pts[inIndex], point)) : 0, keepOut = outIndex >= 0 ? length(sub(pts[outIndex], point)) : 0;
    const directionIn = inIndex >= 0 ? unitVector(sub(point, pts[inIndex])) : null, directionOut = outIndex >= 0 ? unitVector(sub(pts[outIndex], point)) : null;
    // a line on one side fixes the tangent; with two handles it is their bisector
    const tangent = directionIn && directionOut ? unitVector(add(directionIn, directionOut)) : directionIn ?? directionOut;
    const direction = length(tangent) ? tangent : directionIn ?? directionOut;
    const lineTangent = inIndex < 0 ? unitVector(sub(point, prev)) : outIndex < 0 ? unitVector(sub(next, point)) : null;
    const final = lineTangent ?? direction;
    if (inIndex >= 0) { pts[inIndex].x = point.x - final.x * keepIn; pts[inIndex].y = point.y - final.y * keepIn; }
    if (outIndex >= 0) { pts[outIndex].x = point.x + final.x * keepOut; pts[outIndex].y = point.y + final.y * keepOut; }
  }
  point.smooth = true;
}

/** Pure function. The vector scaled to length 1 ({x: 0, y: 0} stays). @example unitVector({x: 0, y: 5}) // {x: 0, y: 1} */
const unitVector = v => { const size = length(v); return size ? scaleBy(v, 1 / size) : {x: 0, y: 0}; };
/** Pure function. Index of the previous on-curve point (cyclic if closed), or -1. */
function prevOnIndex(contour, index) {
  const {pts, closed} = contour, count = pts.length;
  for (let step = 1; step < count; step++) { const i = index - step; if (!closed && i < 0) return -1; if (pts[wrap(i, count)].t === ON) return wrap(i, count); }
  return -1;
}
/** Pure function. Index of the next on-curve point (cyclic if closed), or -1. */
function nextOnIndex(contour, index) {
  const {pts, closed} = contour, count = pts.length;
  for (let step = 1; step < count; step++) { const i = index + step; if (!closed && i >= count) return -1; if (pts[wrap(i, count)].t === ON) return wrap(i, count); }
  return -1;
}

/**
 * Pure function. Changes the kind of the segment that starts at on-curve point `start`.
 * line to quad: the control at the midpoint. line to cubic: controls at a third and two thirds. quad to cubic: exact
 * degree elevation (same shape). cubic to quad: the best single control (average of the two thirds-rule points).
 * Anything to line: controls dropped.
 *
 * @param {"line"|"quad"|"cubic"} kind
 * @example const c = [{closed: true, pts: [pt(0,0), pt(10,0), pt(10,10)]}]; setSegmentKind(c, 0, 0, "quad")[0].pts.map(p => p.t).join() // "on,q,on,on"
 */
export function setSegmentKind(contours, ci, start, kind) {
  const result = cloneContours(contours), contour = result[ci];
  const segment = segmentsOf(contour).find(s => s.start === start);
  if (!segment || segment.kind === kind) return result;
  const a = contour.pts[segment.start], b = contour.pts[segment.end % contour.pts.length];
  const controls = segment.offs.map(i => contour.pts[i]);
  let replacement;
  if (kind === "line") replacement = [];
  else if (segment.kind === "line") replacement = kind === "quad" ? [pt(...midpoint(a, b), QUAD)] : [mix(a, b, THIRD), mix(a, b, TWO_THIRDS)].map(p => pt(p.x, p.y, CUBIC));
  else if (kind === "cubic") replacement = [cubicControlAtStart(a, controls[0]), cubicControlAtEnd(b, controls[0])].map(p => pt(p.x, p.y, CUBIC));
  else { const q = scaleBy(sub(add(scaleBy(add(controls[0], controls[1]), 3), {x: 0, y: 0}), add(a, b)), 1 / 4); replacement = [pt(q.x, q.y, QUAD)]; }
  contour.pts.splice(segment.start + 1, segment.offs.length, ...replacement);
  if (kind === "line") { delete a.smooth; delete b.smooth; }
  return result;
}
/** Pure function. Middle of two points as `[x, y]`. @example midpoint({x: 0, y: 0}, {x: 4, y: 2}) // [2, 1] */
const midpoint = (a, b) => { const m = mix(a, b, 0.5); return [m.x, m.y]; };

/**
 * Pure function. Reverses the direction of a contour (the start point stays the start).
 * @example reverseContour({closed: true, pts: [pt(0,0), pt(10,0), pt(10,10)]}).pts.map(p => p.x + "," + p.y).join(" ") // "0,0 10,10 10,0"
 */
export function reverseContour(contour) {
  const [first, ...rest] = contour.pts.map(clonePoint);
  return contour.closed ? {closed: true, pts: [first, ...rest.reverse()]} : {closed: false, pts: [first, ...rest].reverse()};
}

/** Pure function. Reverses the contours with these indices. */
export const reverseContours = (contours, indices) => contours.map((contour, i) => indices.has(i) ? reverseContour(contour) : contour);

/**
 * Pure function. Sets every contour's direction from its nesting: outer contours (even depth) counter-clockwise, holes
 * (odd depth) clockwise. This is the convention of PostScript outlines, which the OTF writer produces, and it makes
 * nonzero winding fill like a font.
 * @example const outer = {closed: true, pts: [pt(0,0), pt(0,100), pt(100,100), pt(100,0)]}; const hole = {closed: true, pts: [pt(25,25), pt(75,25), pt(75,75), pt(25,75)]}; fixDirections([outer, hole]).map(signedArea).map(Math.sign).join() // "1,-1"
 */
export function fixDirections(contours) {
  const polygons = contours.map(flatten);
  return contours.map((contour, i) => {
    const probe = contour.pts[0];
    const depth = polygons.reduce((count, poly, j) => count + (j !== i && insidePolygon(probe, poly) ? 1 : 0), 0);
    const wantPositive = depth % 2 === 0;
    return (signedArea(contour) > 0) === wantPositive ? contour : reverseContour(contour);
  });
}

/**
 * Pure function. Applies a point mapping to the selected points (all points when `selection` is null).
 * @param {(p: {x: number, y: number}) => {x: number, y: number}} mapper
 * @example transformPoints([{closed: true, pts: [pt(1,2), pt(3,4)]}], null, p => ({x: -p.x, y: p.y}))[0].pts[0].x // -1
 */
export function transformPoints(contours, selection, mapper) {
  return contours.map((contour, ci) => ({closed: contour.closed, pts: contour.pts.map((point, pi) => {
    if (selection && !selection.has(nodeKey(ci, pi))) return clonePoint(point);
    return {...point, ...mapper(point)};
  })}));
}

/** Pure function. Points of the selection (on-curve and control, plus the controls beside selected on-curve points), or every point when the selection is empty. */
export function effectiveSelection(contours, selection) {
  if (!selection.size) return null;
  const all = new Set(selection);
  for (const key of selection) {
    const {ci, pi} = parseKey(key);
    if (contours[ci]?.pts[pi]?.t === ON) for (const off of adjacentOffs(contours[ci], pi)) all.add(nodeKey(ci, off));
  }
  return all;
}

/** Pure function. Centre of the bounding box of the chosen points (all points when `selection` is null). @example boxCentre([{closed: true, pts: [pt(0,0), pt(10,20)]}], null) // {x: 5, y: 10} */
export function boxCentre(contours, selection) {
  const chosen = contours.map((contour, ci) => ({closed: contour.closed, pts: contour.pts.filter((p, pi) => !selection || selection.has(nodeKey(ci, pi)))})).filter(c => c.pts.length);
  const xs = chosen.flatMap(c => c.pts.map(p => p.x)), ys = chosen.flatMap(c => c.pts.map(p => p.y));
  if (!xs.length) return {x: 0, y: 0};
  return {x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2};
}

/**
 * Pure function. Scale, flip, rotate or shear about a centre. Factors are applied to x and y; angles are degrees.
 * @example transformAbout({x: 10, y: 0}, {x: 0, y: 0}, {sx: 2, sy: 1}) // {x: 20, y: 0}
 * @example transformAbout({x: 10, y: 0}, {x: 0, y: 0}, {rotate: 90}) // {x: 0, y: 10}
 */
export function transformAbout(point, centre, {sx = 1, sy = 1, rotate = 0, shear = 0}) {
  let dx = point.x - centre.x, dy = point.y - centre.y;
  dx = dx * sx; dy = dy * sy;
  dx += dy * Math.tan(shear * Math.PI / 180);
  const angle = rotate * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  return {x: Math.round((centre.x + dx * cos - dy * sin) * 1e6) / 1e6, y: Math.round((centre.y + dx * sin + dy * cos) * 1e6) / 1e6};
}

/**
 * Pure function. Aligns the selected points to the left, right, top, bottom or centre of their bounding box.
 * @param {"left"|"right"|"top"|"bottom"|"hcentre"|"vcentre"} mode
 * @example alignPoints([{closed: true, pts: [pt(0,0), pt(10,5)]}], new Set(["0:0","0:1"]), "left")[0].pts[1].x // 0
 */
export function alignPoints(contours, selection, mode) {
  const chosen = contours.flatMap((contour, ci) => contour.pts.filter((_, pi) => selection.has(nodeKey(ci, pi))));
  if (chosen.length < 2) return cloneContours(contours);
  const xs = chosen.map(p => p.x), ys = chosen.map(p => p.y);
  const target = {left: Math.min(...xs), right: Math.max(...xs), bottom: Math.min(...ys), top: Math.max(...ys),
    hcentre: Math.round((Math.min(...xs) + Math.max(...xs)) / 2), vcentre: Math.round((Math.min(...ys) + Math.max(...ys)) / 2)}[mode];
  if (target === undefined) throw new Error(`unknown alignment ${mode}`);
  const horizontal = mode === "left" || mode === "right" || mode === "hcentre";
  return transformPoints(contours, selection, p => horizontal ? {x: target} : {y: target});
}

// ---------------------------------------------------------------------------------------------------------------------
// the pen

/**
 * Pure function. The pen adds one point to an open contour. `out` is the control point the previous click's drag left
 * pending (the outgoing handle of the last on-curve point). A drag at this click sets a handle for the next segment.
 *
 * - cubic mode: the new segment is a cubic if `out` or the (mirrored) drag handle exists, else a line. A drag makes the new point smooth.
 * - quad mode: the new segment is a quadratic with `out` as its control if there is one, else a line; a drag sets the next control.
 *
 * @param {object[]} pts - Points of the open contour so far (ends with an on-curve point)
 * @param {{x: number, y: number}|null} out - Pending control point of the last point
 * @param {{x: number, y: number}} point - The clicked position
 * @param {{x: number, y: number}|null} drag - Where the pointer is now if it was dragged
 * @param {"quad"|"cubic"} mode
 * @returns {{pts: object[], out: {x: number, y: number}|null}}
 * @example penAppend([pt(0,0)], null, {x: 10, y: 0}, null, "cubic").pts.map(p => p.t).join() // "on,on"
 * @example penAppend([pt(0,0)], {x: 3, y: 5}, {x: 10, y: 0}, null, "cubic").pts.map(p => p.t).join() // "on,c,c,on"
 * @example penAppend([pt(0,0)], {x: 5, y: 8}, {x: 10, y: 0}, null, "quad").pts.map(p => p.t).join() // "on,q,on"
 */
export function penAppend(pts, out, point, drag, mode) {
  const last = pts[pts.length - 1], next = pts.map(clonePoint);
  const smooth = Boolean(drag) && mode === "cubic";
  if (mode === "quad") { if (out) next.push(pt(out.x, out.y, QUAD)); }
  else {
    const incoming = drag ? {x: 2 * point.x - drag.x, y: 2 * point.y - drag.y} : null;
    if (out || incoming) next.push(pt((out ?? last).x, (out ?? last).y, CUBIC), pt((incoming ?? point).x, (incoming ?? point).y, CUBIC));
  }
  next.push(pt(point.x, point.y, ON, smooth));
  return {pts: next, out: drag ? {x: drag.x, y: drag.y} : null};
}

/**
 * Pure function. The pen closes an open contour (clicking its first point): the closing segment uses the pending `out`
 * control of the last point, and in cubic mode the mirror of the first point's outgoing handle when the first point is smooth.
 * @example penClose([pt(0,0), pt(10,0), pt(10,10)], null, "cubic").closed // true
 */
export function penClose(pts, out, mode) {
  const next = pts.map(clonePoint), first = next[0], last = next[next.length - 1];
  if (mode === "quad") { if (out) next.push(pt(out.x, out.y, QUAD)); }
  else {
    const firstHandle = next[1]?.t === CUBIC && first.smooth ? next[1] : null;
    const incoming = firstHandle ? {x: 2 * first.x - firstHandle.x, y: 2 * first.y - firstHandle.y} : null;
    if (out || incoming) next.push(pt((out ?? last).x, (out ?? last).y, CUBIC), pt((incoming ?? first).x, (incoming ?? first).y, CUBIC));
  }
  return {closed: true, pts: next};
}

/**
 * Pure function. Turns the pen's first drag into the outgoing handle: the on-curve start point becomes smooth. For the
 * first point only; later points go through `penAppend`.
 */
export const penStart = (point, drag) => ({pts: [pt(point.x, point.y, ON, Boolean(drag))], out: drag ? {x: drag.x, y: drag.y} : null});

// ---------------------------------------------------------------------------------------------------------------------
// hit testing and snapping (screen space)

/**
 * Pure function. The point nearest to `at` within `radius` (screen distance), or null. On-curve points win over control points within the radius.
 * @param {object[]} contours
 * @param {{x: number, y: number}} at - Pointer position (screen)
 * @param {(p: {x: number, y: number}) => {x: number, y: number}} toScreen - Font space to screen
 * @param {number} radius
 * @param {boolean} [controls] - Whether control points can be hit (default true)
 * @returns {{ci: number, pi: number}|null}
 * @example hitNode([{closed: true, pts: [pt(0,0), pt(10,0), pt(10,10)]}], {x: 9, y: 1}, p => p, 3) // {ci: 0, pi: 1}
 */
export function hitNode(contours, at, toScreen, radius, controls = true) {
  let best = null, bestScore = Infinity;
  contours.forEach((contour, ci) => contour.pts.forEach((point, pi) => {
    if (point.t !== ON && !controls) return;
    const screen = toScreen(point), distance = Math.hypot(screen.x - at.x, screen.y - at.y);
    if (distance > radius) return;
    const score = distance + (point.t === ON ? 0 : radius);  // an on-curve point beats a control point that is merely closer
    if (score < bestScore) { best = {ci, pi}; bestScore = score; }
  }));
  return best;
}

/**
 * Pure function. The segment nearest to `at` within `radius` (screen distance), with the curve parameter of the nearest point.
 * @returns {{ci: number, start: number, t: number, distance: number}|null}
 * @example hitSegment([{closed: true, pts: [pt(0,0), pt(10,0), pt(10,10)]}], {x: 5, y: 1}, p => p, 3) // {ci: 0, start: 0, t: 0.5, distance: 1}
 */
export function hitSegment(contours, at, toScreen, radius) {
  let best = null;
  contours.forEach((contour, ci) => segmentsOf(contour).forEach(segment => {
    const points = segmentPoints(contour, segment);
    const samples = points.length === 2 ? 1 : HIT_SAMPLES;
    let previous = toScreen(points[0]);
    for (let i = 1; i <= samples; i++) {
      const t1 = i / samples, current = toScreen(evalCurve(points, t1));
      const edge = sub(current, previous), edgeLength2 = dot(edge, edge);
      const along = edgeLength2 ? Math.max(0, Math.min(1, dot(sub(at, previous), edge) / edgeLength2)) : 0;
      const nearest = add(previous, scaleBy(edge, along));
      const distance = Math.hypot(at.x - nearest.x, at.y - nearest.y);
      if (distance <= radius && (!best || distance < best.distance)) best = {ci, start: segment.start, t: (i - 1 + along) / samples, distance};
      previous = current;
    }
  }));
  return best;
}

/**
 * Pure function. Snaps a coordinate to the nearest target within a tolerance (font units), else returns it unchanged.
 * @example snapValue(98, [0, 100, 700], 5) // 100
 * @example snapValue(50, [0, 100], 5) // 50
 */
export function snapValue(value, targets, tolerance) {
  let best = value, bestDistance = tolerance;
  for (const target of targets) { const distance = Math.abs(target - value); if (distance <= bestDistance) { best = target; bestDistance = distance; } }
  return best;
}

/** Pure function. Number of on-curve points in contours. */
export const onCurveCount = contours => contours.reduce((sum, contour) => sum + contour.pts.filter(p => p.t === ON).length, 0);

/**
 * Pure function. Moves all contours by (dx, dy), rounded to whole units.
 * @example translateContours([{closed: true, pts: [pt(1,1)]}], 2, 3)[0].pts[0] // {x: 3, y: 4, t: "on"}
 */
export const translateContours = (contours, dx, dy) => transformPoints(contours, null, p => ({x: p.x + dx, y: p.y + dy}));

/** Pure function. SVG path data of path commands (y not flipped: the caller flips with a transform). @example commandsToSvg([{type:"M",x:1,y:2},{type:"L",x:3,y:4},{type:"Z"}]) // "M1 2L3 4Z" */
export function commandsToSvg(commands) {
  return commands.map(c => c.type === "Z" ? "Z" : c.type === "M" || c.type === "L" ? `${c.type}${c.x} ${c.y}` :
    c.type === "Q" ? `Q${c.x1} ${c.y1} ${c.x} ${c.y}` : `C${c.x1} ${c.y1} ${c.x2} ${c.y2} ${c.x} ${c.y}`).join("");
}
