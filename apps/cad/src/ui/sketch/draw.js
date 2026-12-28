/**
 * The drawing tools as one function: given the snapped clicks so far (the last may be the pointer), the entities and
 * constraints that tool makes. The same call draws the rubber-band preview and builds the finished shape.
 */
import {ccwSweep} from "../../cad/sketch/geometry.js";
import {buildArc3, buildArcCenter, buildCircle, buildLine, buildRect, buildRectCenter, buildSpline, makePoint} from "./tools.js";

/** Tools that finish by themselves after this many snaps (line and spline end by a gesture; point finishes at one). */
export const CLICKS_TO_FINISH = {line: 2, rect: 2, rectCenter: 2, circle: 2, arc: 3, arcCenter: 3, point: 1};

/**
 * Near-pure function (reserves ids through alloc). The shape a drawing tool makes from its snaps.
 *
 * @param {string} tool - line, rect, rectCenter, circle, arc, arcCenter, spline or point
 * @param {(kind: string) => string} alloc - id allocator (tools.js idAllocator)
 * @param {{x: number, y: number, relations?: Object[]}[]} snaps - the clicks so far, then the pointer; at least one
 * @param {boolean} [ccw] - arcCenter only: which way the pointer swept round the centre
 * @returns {{entities: Object[], constraints: Object[], complete: boolean, endPoint?: string, startPoint?: string, guide?: Object[]}|{error: string}|null}
 *   complete: the snaps are enough to finish; error: a degenerate shape the editor must refuse; null: nothing to draw yet
 *   (one snap of a two-click tool). endPoint/startPoint: a line's end and start point ids, for chaining. guide: two snaps
 *   to draw as a straight guide line (an arc after its first two clicks).
 *
 * @example
 *   let n = 0; const alloc = kind => kind[0] + ++n;
 *   shapeFor("rect", alloc, [{x: 0, y: 0}, {x: 4, y: 2}]).complete // true
 *   shapeFor("circle", alloc, [{x: 0, y: 0}, {x: 3, y: 4}]).entities[1].r // 5
 * @example shapeFor("rect", alloc => "p", [{x: 0, y: 0}, {x: 4, y: 0}]) // {error: "The rectangle has no area"}
 */
export function shapeFor(tool, alloc, snaps, ccw = true) {
  const need = CLICKS_TO_FINISH[tool];
  const complete = need !== undefined && snaps.length >= need;
  const [a, b, c] = snaps;
  const done = shape => (shape ? {...shape, complete} : {error: DEGENERATE[tool]});
  switch (tool) {
    case "point": return {...makeOne(alloc, a), complete};
    case "line": {
      if (snaps.length < 2) return null;
      if (a.x === b.x && a.y === b.y) return {error: DEGENERATE.line};  // a zero-length line has no direction: the solver cannot use it
      const {entities, constraints, line} = buildLine(alloc, a, b);
      return {entities, constraints, complete, startPoint: line.p1, endPoint: line.p2};
    }
    case "rect":
    case "rectCenter": {
      if (snaps.length < 2) return null;
      if (a.x === b.x || a.y === b.y) return {error: DEGENERATE[tool]};  // a flat rectangle is a line: no area, degenerate for the solver
      return {...(tool === "rect" ? buildRect(alloc, a, b) : buildRectCenter(alloc, a, b)), complete};
    }
    case "circle": return snaps.length < 2 ? null : done(buildCircle(alloc, a, b));
    case "arc": {
      if (snaps.length < 2) return null;
      if (snaps.length === 2) return {entities: [], constraints: [], complete: false, guide: [a, b]};  // before the third point: just the chord
      return done(buildArc3(alloc, a, b, c));
    }
    case "arcCenter": {
      if (snaps.length < 2) return null;
      if (snaps.length === 2) {  // before the end: the full circle as a guide
        const circle = buildCircle(alloc, a, b);
        return circle ? {...circle, complete: false} : {error: DEGENERATE.arcCenter};
      }
      return done(buildArcCenter(alloc, a, b, c, ccw));
    }
    case "spline": {
      if (snaps.length < 2) return null;
      return {...buildSpline(alloc, snaps, false), complete: false};
    }
    default: throw new Error(`shapeFor: unknown tool ${tool}`);
  }
}

const DEGENERATE = {
  line: "The line has no length",
  rect: "The rectangle has no area",
  rectCenter: "The rectangle has no area",
  circle: "The circle has no radius",
  arc: "The three points are in a line",
  arcCenter: "The arc has no radius",
};

/**
 * Near-pure function (reserves ids through alloc). A single point as {entities, constraints}.
 *
 * @example
 *   let n = 0; makeOne(kind => kind[0] + ++n, {x: 1, y: 2}).entities[0] // {id: "p1", type: "point", x: 1, y: 2}
 */
function makeOne(alloc, snap) {
  const {point, constraints} = makePoint(alloc, snap);
  return {entities: [point], constraints};
}

/**
 * Pure function. The signed sweep so far of a pointer circling a centre, updated by one pointer move. Each move adds
 * the smallest turn (-pi..pi) from the last angle, so sweeping past 180 degrees keeps counting the same way.
 *
 * @param {number} sweep - signed sweep before this move (radians, counter-clockwise positive)
 * @param {number} lastAngle - pointer angle at the last move
 * @param {number} angle - pointer angle now
 * @returns {number} the new sweep
 *
 * @example trackSweep(0, 0, Math.PI / 2) // 1.5707963267948966
 * @example trackSweep(1, 3, -3) // 1.2831853071795867 (crossing the -pi/pi seam keeps going the same way)
 */
export function trackSweep(sweep, lastAngle, angle) {
  const turn = ccwSweep(lastAngle, angle);  // 0 < turn <= 2pi
  return sweep + (turn > Math.PI ? turn - 2 * Math.PI : turn);
}
