/**
 * Penguin CAD document model. This file is the contract between the UI, the sketch solver (sketch/solver.js), the
 * kernel worker (kernel/) and the viewport. All lengths are millimetres, all angles in documents are degrees.
 * World is Z-up. A document is plain JSON (it is what Save writes).
 *
 * @typedef {string|number} Expr - A number, or an expression string over the document parameters ("thickness * 2").
 *
 * @typedef {{name: string, expr: string}} Param - A named document parameter; expr may use earlier parameters.
 *
 * @typedef {{kind: "std", name: "XY"|"XZ"|"YZ", offset?: Expr}
 *         | {kind: "face", feature: string, origin: number[], xDir: number[], normal: number[]}} PlaneRef
 *   std: a base plane, moved along its normal by offset. face: a planar face picked on the model when the sketch was
 *   made; origin/xDir/normal are the frame captured then. On rebuild the kernel finds the planar face of the current
 *   model with the same normal (dot > 0.999) that is nearest to origin and moves origin onto that face's plane, so the
 *   sketch follows the face when an earlier dimension changes.
 *
 * @typedef {{origin: number[], xDir: number[], yDir: number[], normal: number[]}} Frame - A resolved sketch plane.
 *
 * Sketch entities (2D, sketch coordinates; ids are unique within the sketch):
 * @typedef {{id: string, type: "point", x: number, y: number, construction?: boolean}} SkPoint
 * @typedef {{id: string, type: "line", p1: string, p2: string, construction?: boolean}} SkLine
 * @typedef {{id: string, type: "circle", c: string, r: number, construction?: boolean}} SkCircle
 * @typedef {{id: string, type: "arc", c: string, s: string, e: string, r: number, construction?: boolean}} SkArc
 *   Counter-clockwise from s to e around c.
 * @typedef {{id: string, type: "spline", pts: string[], closed?: boolean, construction?: boolean}} SkSpline
 *   Passes through its points (centripetal Catmull-Rom, drawn as cubic Béziers; see sketch/geometry.js); closed wraps round.
 * Built-in references every sketch has (never stored in entities): point "O" (origin, fixed), lines "X" and "Y" (axes,
 * construction, fixed, through O). Constraints may reference them.
 *
 * Constraints (value fields are Expr; dimension values in mm or degrees):
 * @typedef {{id: string, type: string, driving?: boolean, value?: Expr, label?: number[]} & Object} SkConstraint
 *   type and refs:
 *   coincident {a, b}            points
 *   pointOnLine {p, l}           point on (infinite) line
 *   pointOnCircle {p, c}         point on circle or arc
 *   midpoint {p, l}              point at the middle of a line
 *   horizontal {l} | {a, b}      a line, or two points
 *   vertical {l} | {a, b}
 *   parallel {a, b}              lines
 *   perpendicular {a, b}         lines
 *   tangent {a, b}               line-circle, line-arc, circle-circle, arc-arc, arc-circle (in any order)
 *   equal {a, b}                 two lines (length) or two circles/arcs (radius)
 *   symmetric {a, b, about}      points a and b mirror about a line (or a point)
 *   fix {p}                      point stays where it is
 *   distance {a, b, value}       point-point distance; or point-line distance when b is a line
 *   distanceX {a, b, value}      signed horizontal distance b.x - a.x
 *   distanceY {a, b, value}      signed vertical distance b.y - a.y
 *   length {l, value}            line length
 *   radius {c, value}            circle or arc radius
 *   diameter {c, value}          circle or arc diameter
 *   angle {a, b, value}          angle from line a to line b, degrees
 *   label: where the dimension's text sits, as an offset in sketch units from the dimension's natural anchor.
 *   driving false: a reference dimension (measures, does not drive).
 *
 * Features (features[] is the history, rebuilt in order; every feature has id, type, name, and optional suppressed):
 *   sketch   {plane: PlaneRef, entities: Sk*[], constraints: SkConstraint[]}
 *   gear     {plane: PlaneRef, module: Expr, teeth: Expr, pressureAngle: Expr, bore: Expr, clearance?: Expr, backlash?: Expr}
 *            An involute spur gear profile; acts like a closed sketch for extrude.
 *   extrude  {sketch: id, regions?: number[][] | null, distance: Expr, distance2?: Expr,
 *             direction: "normal"|"reverse"|"symmetric"|"two", taper?: Expr, operation: Op, target?: id}
 *            regions: null = every closed region; else one sample point [x, y] per chosen region (sketch coords).
 *   revolve  {sketch: id, regions?, axis: "X"|"Y"|<line entity id>, angle: Expr, operation: Op, target?: id}
 *   fillet   {edges: EdgeRef[], radius: Expr}
 *   chamfer  {edges: EdgeRef[], distance: Expr}
 *   shell    {faces: FaceRef[], thickness: Expr}        hollow the body; the given faces are removed (open)
 *   pattern  {kind: "linear"|"circular", features: id[], count: Expr,
 *             linear: direction: "X"|"Y"|"Z", spacing: Expr, count2?: Expr, direction2?: "X"|"Y"|"Z", spacing2?: Expr
 *             circular: axis: "X"|"Y"|"Z", center?: number[], angle: Expr (total sweep, 360 = full turn, spread evenly)}
 *            Repeats the tool solids of the listed features (each with that feature's own operation and target).
 *   mirror   {features: id[] (empty = the whole target body), plane: "XY"|"XZ"|"YZ", offset?: Expr, target?: id}
 *
 * @typedef {"new"|"join"|"cut"|"intersect"} Op - new makes a new body (its id is the feature id); the others change the
 *   target body (default: the most recently created body).
 * @typedef {{p: number[], t: number[]}} EdgeRef - An edge picked in the viewport: its midpoint and unit tangent there.
 *   Rebuild picks, per ref, the edge of the body whose midpoint is nearest p (within tolerance) and parallel to t.
 * @typedef {{p: number[], n: number[]}} FaceRef - A face picked in the viewport: a point on it and its normal there.
 *
 * Document:
 * @typedef {{format: "penguin-cad", version: 1, name: string, params: Param[], features: Object[], rollback?: number|null,
 *            bodies?: Object<string, {name?: string, color?: string, hidden?: boolean}>}} CadDoc
 *   rollback: index of the last feature to build (null = all), like a history rollback bar.
 */

export const FORMAT = "penguin-cad";
export const VERSION = 1;

/** Standard planes. replicad's named planes use the same frames. */
export const STD_PLANES = {
  XY: {origin: [0, 0, 0], xDir: [1, 0, 0], yDir: [0, 1, 0], normal: [0, 0, 1]},
  XZ: {origin: [0, 0, 0], xDir: [1, 0, 0], yDir: [0, 0, 1], normal: [0, -1, 0]},
  YZ: {origin: [0, 0, 0], xDir: [0, 1, 0], yDir: [0, 0, 1], normal: [1, 0, 0]},
};

/** Human names of the standard planes, as the UI shows them. */
export const PLANE_NAMES = {XY: "Top", XZ: "Front", YZ: "Right"};

/** Feature types whose output can be extruded or revolved (they make closed 2D regions). */
export const PROFILE_TYPES = new Set(["sketch", "gear"]);

/**
 * Pure function. A new empty document.
 *
 * @param {string} [name]
 * @returns {CadDoc}
 *
 * @example emptyDoc("Part").features // []
 * @example emptyDoc().format // "penguin-cad"
 */
export function emptyDoc(name = "Untitled part") {
  return {format: FORMAT, version: VERSION, name, params: [], features: [], rollback: null, bodies: {}};
}

/**
 * Pure function. The next free id with a prefix, given the ids in use.
 *
 * @param {string} prefix
 * @param {Iterable<string>} used
 * @returns {string}
 *
 * @example nextId("f", ["f1", "f2", "p7"]) // "f3"
 * @example nextId("p", []) // "p1"
 */
export function nextId(prefix, used) {
  let max = 0;
  for (const id of used) if (id.startsWith(prefix)) max = Math.max(max, Number(id.slice(prefix.length)) || 0);
  return prefix + (max + 1);
}

/**
 * Pure function. Checks that a parsed JSON value is a Penguin CAD document; throws with the reason if not.
 *
 * @param {any} doc
 * @returns {CadDoc} the same object
 *
 * @example validateDoc({format: "penguin-cad", version: 1, name: "a", params: [], features: []}).name // "a"
 * @example // validateDoc({}) throws Error("Not a Penguin CAD project (format is undefined)")
 */
export function validateDoc(doc) {
  if (!doc || doc.format !== FORMAT) throw new Error(`Not a Penguin CAD project (format is ${doc?.format})`);
  if (doc.version !== VERSION) throw new Error(`Unsupported Penguin CAD project version ${doc.version}`);
  if (!Array.isArray(doc.features) || !Array.isArray(doc.params)) throw new Error("Project has no features or params list");
  return doc;
}
