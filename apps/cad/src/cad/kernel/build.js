/**
 * Penguin CAD kernel: rebuilds the feature history of a document (model.js) into solid bodies with replicad on
 * OpenCascade (OCCT, WebAssembly), meshes them for the viewport and exports STEP / STL.
 *
 * - Features are applied in order. A feature that fails gets status "error" with a readable message and the rebuild
 *   continues with the model as it was before that feature.
 * - Prefix cache: the state after feature i is cached under a hash of (parameter values, features[0..i]); editing
 *   feature k recomputes only from k. OCCT objects are deleted when no cached state uses them any more.
 * - States are copy-on-write: a body record ({id, name, featureId, shape}) is never mutated (except its memoised
 *   view), so unchanged bodies are shared between consecutive states and meshed once.
 *
 * Ownership rule for OCCT objects: everything a feature creates goes through tracker.temp(); objects stored in the
 * new state go through tracker.keep(); tracker.free() deletes the rest, also when the feature throws.
 */
import {evalExpr, evaluateParams} from "../params.js";
import {STD_PLANES} from "../model.js";
import {findRegions, regionAt, loopPolyline} from "../sketch/regions.js";
import {gearRegion} from "./gear.js";

const MESH_TOLERANCE_FRACTION = 5e-4;  // chordal deviation per body diagonal: 0.05 mm on a 100 mm part, invisible at fit zoom
const MIN_MESH_TOLERANCE = 1e-4;  // mm; OCCT's mesher stalls on a zero tolerance (a degenerate, tiny body would ask for it)
const MESH_ANGULAR_TOLERANCE = 0.15;  // radians (~8.6°): ≥ 42 segments per full circle, so holes and bosses look round
const REF_TOLERANCE_FRACTION = 0.05;  // edge/face refs match within 5% of the body diagonal so picks follow moderate edits
const REF_PARALLEL_DOT = 0.99;  // an edge ref's tangent must be within ~8° of the edge's tangent
const FACE_NORMAL_DOT = 0.999;  // model.js: a face-planed sketch follows the face with the same normal (dot > 0.999)
const REF_NORMAL_DOT = 0.99;  // a face ref's normal must be within ~8° of the face normal at the picked point
const SIDE_FACE_DOT = 1e-3;  // a prism side face contains the extrusion direction: |normal · direction| below this
const AREA_MATCH_REL = 1e-3;  // an OCCT profile face must have the region's area within 0.1% (Béziers are exact cubics)
const SIMPLIFY_ANGULAR_TOL = 1e-3;  // radians; same-domain faces merged after booleans (replicad's default value)
const VOLUME_CHANGE_REL = 1e-9;  // a boolean / shell that changes the volume less than this did nothing
const STL_TOLERANCE_FRACTION = 2e-4;  // STL export chord tolerance per model diagonal: finer than the viewport mesh
const AXIS_VECTORS = {X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1]};
const FULL_TURN = 360;
const DEG = Math.PI / 180;

/** A feature failure with a message for the user (no OCCT internals needed to understand it). */
export class FeatureError extends Error {}

// ---------------------------------------------------------------------------------------------------------------
// Small pure vector helpers (number[3])

/**
 * Pure function. Vector helpers on [x, y, z] arrays.
 *
 * @example add([1, 2, 3], [1, 1, 1]) // [2, 3, 4]
 * @example scale3([1, 0, 0], 5) // [5, 0, 0]
 * @example dot3([1, 2, 3], [0, 1, 0]) // 2
 * @example cross3([1, 0, 0], [0, 1, 0]) // [0, 0, 1]
 * @example norm3([3, 4, 0]) // 5
 */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm3 = a => Math.hypot(a[0], a[1], a[2]);

/**
 * Pure function. Unit vector in the direction of a; throws for a zero vector.
 *
 * @example unit3([0, 0, 5]) // [0, 0, 1]
 */
export function unit3(a) {
  const length = norm3(a);
  if (length === 0) throw new Error("Zero-length direction");
  return scale3(a, 1 / length);
}

/**
 * Pure function. Maps sketch coordinates [x, y] on a frame to world [X, Y, Z].
 *
 * @example toWorld3({origin: [0, 0, 5], xDir: [1, 0, 0], yDir: [0, 1, 0]}, [2, 3]) // [2, 3, 5]
 */
export function toWorld3(frame, [x, y]) {
  return add(frame.origin, add(scale3(frame.xDir, x), scale3(frame.yDir, y)));
}

/**
 * Pure function. 53-bit string hash (cyrb53), as a base-36 string; keys the prefix cache.
 *
 * @example hashString("abc") === hashString("abc") // true
 * @example hashString("abc") === hashString("abd") // false
 */
export function hashString(text, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * Pure function. Cache key of every feature prefix: key[i] depends on the parameter values and features[0..i].
 *
 * @param {Object<string, number>} scope - Evaluated parameters
 * @param {Object[]} features
 * @returns {string[]} one key per feature
 *
 * @example featureKeys({w: 1}, [{id: "f1"}, {id: "f2"}]).length // 2
 * @example featureKeys({w: 1}, [{id: "f1"}])[0] === featureKeys({w: 2}, [{id: "f1"}])[0] // false
 */
export function featureKeys(scope, features) {
  let key = hashString(JSON.stringify(scope));
  return features.map(feature => (key = hashString(key + JSON.stringify(feature))));
}

/**
 * Pure function. Index of the last feature to build: upTo (or the document rollback) clamped to the history; null
 * means all. The clamp has a hard reason: an index past the end has no feature.
 *
 * @example lastFeatureIndex(5, null) // 4
 * @example lastFeatureIndex(5, 2) // 2
 * @example lastFeatureIndex(5, 99) // 4
 */
export function lastFeatureIndex(count, upTo) {
  return upTo === null || upTo === undefined ? count - 1 : Math.min(count - 1, Math.max(-1, upTo));
}

/**
 * Pure function. Whether a point is inside a closed polygon (even-odd ray cast).
 *
 * @param {number[]} point - [x, y]
 * @param {number[][]} polygon - [[x, y], ...]
 * @example pointInPolygon([1, 1], [[0, 0], [2, 0], [2, 2], [0, 2]]) // true
 * @example pointInPolygon([3, 1], [[0, 0], [2, 0], [2, 2], [0, 2]]) // false
 */
export function pointInPolygon([x, y], polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Pure function. The regions an extrude uses by default (regions: null): those inside an even number of other
 * regions' outer loops, i.e. the usual even-odd reading of nested loops (a plate with holes extrudes with holes,
 * an island inside a hole extrudes again). Crossing loops give side-by-side regions at depth 0, all used.
 *
 * @param {{outer: Object[], sample: number[]}[]} regions - From findRegions
 * @returns {number[]} indices into regions
 *
 * @example
 *   // square 10 with a circle hole of radius 2 => regions [plate-with-hole (depth 0), disc (depth 1)]
 *   defaultRegionIndices(regions) // [0]
 */
export function defaultRegionIndices(regions) {
  const outlines = regions.map(region => loopPolyline(region.outer));
  return regions.map((region, i) => i).filter(i => {
    const depth = outlines.filter((outline, j) => j !== i && pointInPolygon(regions[i].sample, outline)).length;
    return depth % 2 === 0;
  });
}

/**
 * Pure function. The pieces of an extrusion along the sketch normal: each {offset, length} fills normal
 * coordinates offset .. offset + length (length signed). With a taper every piece starts on the sketch plane, so
 * the draft is measured from the sketch plane on both sides.
 *
 * @param {"normal"|"reverse"|"symmetric"|"two"} direction
 * @param {number} distance
 * @param {number} distance2 - Second side distance ("two" only)
 * @param {boolean} tapered
 * @returns {{offset: number, length: number}[]}
 *
 * @example extrudeSpans("normal", 10, 0, false) // [{offset: 0, length: 10}]
 * @example extrudeSpans("symmetric", 10, 0, false) // [{offset: -5, length: 10}]
 * @example extrudeSpans("two", 10, 4, true) // [{offset: 0, length: 10}, {offset: 0, length: -4}]
 */
export function extrudeSpans(direction, distance, distance2, tapered) {
  if (direction === "normal") return [{offset: 0, length: distance}];
  if (direction === "reverse") return [{offset: 0, length: -distance}];
  if (direction === "symmetric") {
    return tapered ? [{offset: 0, length: distance / 2}, {offset: 0, length: -distance / 2}] : [{offset: -distance / 2, length: distance}];
  }
  if (direction === "two") {
    return tapered ? [{offset: 0, length: distance}, {offset: 0, length: -distance2}] : [{offset: -distance2, length: distance + distance2}];
  }
  throw new FeatureError(`Unknown extrude direction "${direction}"`);
}

/**
 * Pure function. Rigid motions of a pattern, excluding the original (identity): linear 1D/2D grid offsets or
 * circular rotations.
 *
 * @param {Object} feature - pattern feature (model.js) with numbers already evaluated in `values`
 * @param {{count: number, spacing?: number, count2?: number, spacing2?: number, angle?: number}} values
 * @returns {({translate: number[]}|{rotate: number, center: number[], axis: number[]})[]}
 *
 * @example patternMotions({kind: "linear", direction: "X"}, {count: 3, spacing: 10}) // [{translate: [10, 0, 0]}, {translate: [20, 0, 0]}]
 * @example patternMotions({kind: "circular", axis: "Z"}, {count: 4, angle: 360}).map(m => m.rotate) // [90, 180, 270]
 * @example patternMotions({kind: "circular", axis: "Z"}, {count: 3, angle: 90}).map(m => m.rotate) // [45, 90]
 */
export function patternMotions(feature, values) {
  const count = values.count;
  if (feature.kind === "linear") {
    const d1 = AXIS_VECTORS[feature.direction];
    if (!d1) throw new FeatureError(`Pattern direction must be X, Y or Z (got ${feature.direction})`);
    const count2 = values.count2 ?? 1;
    const d2 = count2 > 1 ? AXIS_VECTORS[feature.direction2] : [0, 0, 0];
    if (!d2) throw new FeatureError(`Second pattern direction must be X, Y or Z (got ${feature.direction2})`);
    const motions = [];
    for (let j = 0; j < count2; j++) {
      for (let i = 0; i < count; i++) {
        if (i === 0 && j === 0) continue;
        motions.push({translate: add(scale3(d1, i * values.spacing), scale3(d2, j * (values.spacing2 ?? 0)))});
      }
    }
    return motions;
  }
  if (feature.kind === "circular") {
    const axis = AXIS_VECTORS[feature.axis];
    if (!axis) throw new FeatureError(`Pattern axis must be X, Y or Z (got ${feature.axis})`);
    const fullTurn = Math.abs(Math.abs(values.angle) - FULL_TURN) < 1e-9;
    const step = values.angle / (fullTurn ? count : count - 1);
    return Array.from({length: count - 1}, (_, k) => ({rotate: step * (k + 1), center: feature.center ?? [0, 0, 0], axis}));
  }
  throw new FeatureError(`Unknown pattern kind "${feature.kind}"`);
}

// ---------------------------------------------------------------------------------------------------------------
// OCCT helpers (all near-pure: they allocate OCCT objects that the caller owns)

/**
 * Pure function. A tracker for OCCT objects created while one feature runs (see the ownership rule at the top).
 *
 * @example const t = makeTracker(); const s = t.temp(shape); t.keep(s); t.free(); // s survives
 */
export function makeTracker() {
  const live = new Set();
  return {
    temp: object => (live.add(object), object),
    keep: object => (live.delete(object), object),
    free: () => { for (const object of live) object.delete(); live.clear(); },
  };
}

/**
 * Query. Readable text of an error, including the type and message of an OCCT (C++) exception.
 *
 * @param {Object} oc - The OpenCascade module
 * @param {any} error
 * @returns {string}
 */
export function errorText(oc, error) {
  if (typeof WebAssembly !== "undefined" && error instanceof WebAssembly.Exception) {
    const [type, message] = oc.getExceptionMessage(error);
    oc.decrementExceptionRefcount(error);  // the C++ exception object stays alive until released
    return `${type}${message ? ": " + message : ""}`;
  }
  return error?.message ?? String(error);
}

/**
 * Query. [x, y, z] of a replicad Vector, deleting the Vector.
 */
function takeTuple(vector) {
  const tuple = vector.toTuple();
  vector.delete();
  return tuple;
}

/**
 * Query. Number of solids in a shape.
 */
function solidCount(shape) {
  const solids = shape.solids;
  solids.forEach(solid => solid.delete());
  return solids.length;
}

/**
 * Query. Whether OCCT's checker finds the shape valid (fillets and shells can return broken shapes without
 * throwing).
 */
function isValidShape(oc, shape) {
  const analyzer = new oc.BRepCheck_Analyzer(shape.wrapped, true, false, false);
  const valid = analyzer.IsValid();
  analyzer.delete();
  return valid;
}

/**
 * Query. Bounding box {min, max} of a shape.
 */
function shapeBox(shape) {
  const box = shape.boundingBox;
  const [min, max] = box.bounds;
  box.delete();
  return {min, max};
}

/**
 * Pure function. Union of boxes; null when there are none.
 *
 * @example unionBox([{min: [0, 0, 0], max: [1, 1, 1]}, {min: [-1, 0, 0], max: [0, 2, 0]}]) // {min: [-1, 0, 0], max: [1, 2, 1]}
 */
export function unionBox(boxes) {
  if (!boxes.length) return null;
  return boxes.reduce((a, b) => ({min: a.min.map((v, i) => Math.min(v, b.min[i])), max: a.max.map((v, i) => Math.max(v, b.max[i]))}));
}

/**
 * Near-pure function (allocates OCCT objects the caller owns). One 3D edge of a region loop on a frame.
 *
 * @param {Object} R - replicad
 * @param {Object} frame
 * @param {Object} edge - Loop edge (see regions.js)
 */
function loopEdge(R, frame, edge) {
  const w = point => toWorld3(frame, point);
  if (edge.type === "line") return R.makeLine(w(edge.a), w(edge.b));
  if (edge.type === "arc") {
    const at = a => [edge.c[0] + edge.r * Math.cos(a), edge.c[1] + edge.r * Math.sin(a)];
    return R.makeThreePointArc(w(at(edge.a0)), w(at(edge.a0 + edge.sweep / 2)), w(at(edge.a0 + edge.sweep)));
  }
  if (edge.type === "bezier") return R.makeBezierCurve(edge.pts.map(w));
  if (edge.type === "circle") return R.makeCircle(edge.r, w(edge.c), edge.ccw === false ? scale3(frame.normal, -1) : frame.normal);
  throw new FeatureError(`Unknown profile edge type ${edge.type}`);
}

/**
 * Near-pure function (allocates an OCCT wire the caller owns). A closed wire from a region loop.
 */
function loopWire(R, frame, loop) {
  const edges = loop.map(edge => loopEdge(R, frame, edge));
  try {
    return R.assembleWire(edges);
  } finally {
    edges.forEach(edge => edge.delete());
  }
}

/**
 * Near-pure function (allocates an OCCT face the caller owns). The planar face of a region (outer minus holes) on
 * a frame, oriented with the frame normal. Throws when OCCT's face does not match the region's area.
 */
function regionFace(ctx, frame, region) {
  const {R, track} = ctx;
  const outer = track.temp(loopWire(R, frame, region.outer));
  let face = track.temp(R.makeFace(outer));
  if (region.holes.length) {
    const holes = region.holes.map(loop => track.temp(loopWire(R, frame, loop)));
    face = track.temp(R.addHolesInFace(face, holes));
  }
  const normal = takeTuple(face.normalAt());
  if (dot3(normal, frame.normal) < 0) face = track.temp(face.flipOrientation());
  const area = R.measureArea(face);
  if (Math.abs(area - region.area) > AREA_MATCH_REL * region.area) {
    throw new FeatureError(`Profile face area ${area.toFixed(3)} does not match its region (${region.area.toFixed(3)})`);
  }
  return face;
}

/**
 * Command (allocates the result; the caller owns it). Boolean of a body with tools, each tool a separate OCCT
 * argument (so overlapping pattern copies are fine), simplified afterwards.
 *
 * @param {"join"|"cut"|"intersect"} op
 */
function booleanShapes(ctx, op, base, tools) {
  const {oc, R} = ctx;
  const Builder = {join: oc.BRepAlgoAPI_Fuse, cut: oc.BRepAlgoAPI_Cut, intersect: oc.BRepAlgoAPI_Common}[op];
  if (!Builder) throw new FeatureError(`Unknown operation "${op}"`);
  const builder = new Builder();
  const args = new oc.NCollection_List_TopoDS_Shape();
  const toolList = new oc.NCollection_List_TopoDS_Shape();
  try {
    args.Append(base.wrapped);
    tools.forEach(tool => toolList.Append(tool.wrapped));
    builder.SetArguments(args);
    builder.SetTools(toolList);
    builder.Build();
    if (builder.HasErrors()) throw new FeatureError(`The ${op} operation failed in OpenCascade`);
    builder.SimplifyResult(true, true, SIMPLIFY_ANGULAR_TOL);
    return R.castAndDelete(builder.Shape());
  } finally {
    builder.delete();
    args.delete();
    toolList.delete();
  }
}

/**
 * Command (allocates the result). Union of several shapes (consumes nothing; the caller tracks inputs).
 */
function fuseAll(ctx, shapes) {
  if (shapes.length === 1) return shapes[0];
  return ctx.track.temp(booleanShapes(ctx, "join", shapes[0], shapes.slice(1)));
}

/**
 * Command (allocates the result). A moved copy of a shape (pattern motion or mirror).
 *
 * @param {{translate?: number[], rotate?: number, center?: number[], axis?: number[], mirror?: {normal, origin}}} motion
 */
function movedCopy(ctx, shape, motion) {
  const copy = shape.clone();  // replicad's transforms delete their input; move a cheap clone (shared geometry)
  if (motion.translate) return ctx.track.temp(copy.translate(motion.translate));
  if (motion.rotate !== undefined) return ctx.track.temp(copy.rotate(motion.rotate, motion.center, motion.axis));
  if (motion.mirror) return ctx.track.temp(copy.mirror(motion.mirror.normal, motion.mirror.origin));
  copy.delete();
  throw new Error("Unknown motion");
}

/**
 * Command (allocates the result). Draft (taper) of the side faces of a prism, measured from the plane through
 * `origin` with normal `direction` (the extrusion direction of this piece). Positive angles narrow the solid as it
 * goes away from the plane.
 */
function draftSides(ctx, prism, angleDeg, origin, direction) {
  const {oc, R, track} = ctx;
  const sides = prism.faces.filter(face => {
    const keep = Math.abs(dot3(takeTuple(face.normalAt()), direction)) < SIDE_FACE_DOT;
    if (!keep) face.delete();
    return keep;
  });
  const pnt = new oc.gp_Pnt(...origin);
  const dir = new oc.gp_Dir(...direction);
  const pln = new oc.gp_Pln(pnt, dir);
  const builder = new oc.BRepOffsetAPI_DraftAngle(prism.wrapped);
  try {
    for (const face of sides) {
      builder.Add(face.wrapped, dir, angleDeg * DEG, pln, true);
      if (!builder.AddDone()) throw new FeatureError(`A taper of ${angleDeg}° cannot be applied to this profile`);
    }
    builder.Build();
    const result = track.temp(R.castAndDelete(builder.ModifiedShape(prism.wrapped)));
    if (!isValidShape(oc, result) || solidCount(result) === 0) throw new FeatureError(`A taper of ${angleDeg}° is too steep for this profile`);
    return result;
  } finally {
    builder.delete();
    pln.delete();
    dir.delete();
    pnt.delete();
    sides.forEach(face => face.delete());
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Topology info, meshing (memoised per body record)

const SURFACE_KINDS = {PLANE: "plane", CYLINDRE: "cylinder", CONE: "cone", SPHERE: "sphere", TORUS: "torus", BSPLINE_SURFACE: "bspline", BEZIER_SURFACE: "bspline"};
const CURVE_KINDS = {LINE: "line", CIRCLE: "circle", ELLIPSE: "ellipse", BSPLINE_CURVE: "bspline", BEZIER_CURVE: "bspline"};

/**
 * Query. Kind and geometry of one face (see the result format in the spec).
 */
function faceInfo(ctx, face, id) {
  const {oc, R} = ctx;
  const kind = SURFACE_KINDS[face.geomType] ?? "other";
  const info = {id, kind, center: takeTuple(face.center), normal: takeTuple(face.normalAt()), area: R.measureArea(face)};
  if (kind === "plane") info.origin = info.center;
  if (kind === "cylinder" || kind === "sphere") {
    const adaptor = new oc.BRepAdaptor_Surface(face.wrapped, false);
    const surface = kind === "cylinder" ? adaptor.Cylinder() : adaptor.Sphere();
    info.radius = surface.Radius();
    if (kind === "cylinder") {
      const axis = surface.Axis(), location = axis.Location(), direction = axis.Direction();
      info.origin = [location.X(), location.Y(), location.Z()];
      info.axis = [direction.X(), direction.Y(), direction.Z()];
      [axis, location, direction].forEach(object => object.delete());
    } else {
      const location = surface.Location();
      info.origin = [location.X(), location.Y(), location.Z()];
      location.delete();
    }
    surface.delete();
    adaptor.delete();
  }
  return info;
}

/**
 * Query. Kind and geometry of one edge: midpoint and tangent at the middle parameter (EdgeRefs use the same).
 */
function edgeInfo(ctx, edge, id) {
  const {oc} = ctx;
  const kind = CURVE_KINDS[edge.geomType] ?? "other";
  const info = {
    id, kind, length: edge.length, midpoint: takeTuple(edge.pointAt(0.5)), tangent: unit3(takeTuple(edge.tangentAt(0.5))),
    start: takeTuple(edge.startPoint), end: takeTuple(edge.endPoint),
  };
  if (kind === "circle") {
    const adaptor = new oc.BRepAdaptor_Curve(edge.wrapped);
    const circle = adaptor.Circle(), axis = circle.Axis(), location = circle.Location(), direction = axis.Direction();
    info.center = [location.X(), location.Y(), location.Z()];
    info.radius = circle.Radius();
    info.axis = [direction.X(), direction.Y(), direction.Z()];
    [direction, location, axis, circle, adaptor].forEach(object => object.delete());
  }
  return info;
}

/**
 * Query (memoised on the record). Faces and edges of a body with their hash codes (mesh groups refer to hashes).
 */
function bodyTopology(ctx, record) {
  if (record.topology) return record.topology;
  const faces = record.shape.faces, edges = record.shape.edges;
  record.topology = {
    faces: faces.map((face, i) => faceInfo(ctx, face, i)),
    edgeInfo: edges.map((edge, i) => edgeInfo(ctx, edge, i)),
    faceHashes: faces.map(face => face.hashCode),
    edgeHashes: edges.map(edge => edge.hashCode),
  };
  faces.forEach(face => face.delete());
  edges.forEach(edge => edge.delete());
  return record.topology;
}

/**
 * Pure function. Map from hash code to index; throws on a duplicate (two faces with one hash would mix up picks).
 *
 * @example hashIndex([7, 9]).get(9) // 1
 */
export function hashIndex(hashes) {
  const map = new Map();
  hashes.forEach((hash, i) => {
    if (map.has(hash)) throw new Error(`Two topology items share the hash ${hash}`);
    map.set(hash, i);
  });
  return map;
}

/**
 * Query (memoised on the record; meshing stores a triangulation in the OCCT shape). The viewport data of a body:
 * mesh with faceGroups (start/count in index units of `triangles`, faceId = index into `faces`), edges as segment
 * pairs with edgeGroups (start/count in points of `lines`, edgeId = index into `edgeInfo`), volume, area, bbox.
 *
 * @returns {{volume, area, bbox, mesh: {vertices: Float32Array, normals: Float32Array, triangles: Uint32Array, faceGroups},
 *            edges: {lines: Float32Array, edgeGroups}, faces, edgeInfo}}
 */
function bodyView(ctx, record) {
  if (record.view) return record.view;
  const {R} = ctx;
  const {shape} = record;
  const bbox = shapeBox(shape);
  const tolerance = Math.max(MIN_MESH_TOLERANCE, norm3(sub(bbox.max, bbox.min)) * MESH_TOLERANCE_FRACTION);
  const options = {tolerance, angularTolerance: MESH_ANGULAR_TOLERANCE};
  const mesh = shape.mesh(options);
  const lines = shape.meshEdges(options);
  const topology = bodyTopology(ctx, record);
  const faceIndex = hashIndex(topology.faceHashes), edgeIndex = hashIndex(topology.edgeHashes);
  const groupId = (index, hash, what) => {
    if (!index.has(hash)) throw new Error(`Mesh ${what} group refers to an unknown ${what}`);
    return index.get(hash);
  };
  record.view = {
    volume: R.measureVolume(shape),
    area: R.measureArea(shape),
    bbox,
    mesh: {
      vertices: new Float32Array(mesh.vertices),
      normals: new Float32Array(mesh.normals),
      triangles: new Uint32Array(mesh.triangles),
      faceGroups: mesh.faceGroups.map(g => ({start: g.start, count: g.count, faceId: groupId(faceIndex, g.faceId, "face")})),
    },
    edges: {
      lines: new Float32Array(lines.lines),
      edgeGroups: lines.edgeGroups.map(g => ({start: g.start, count: g.count, edgeId: groupId(edgeIndex, g.edgeId, "edge")})),
    },
    faces: topology.faces,
    edgeInfo: topology.edgeInfo,
  };
  return record.view;
}

// ---------------------------------------------------------------------------------------------------------------
// References (EdgeRef, FaceRef, face-planed sketches)

/**
 * Query. Body diagonal length (for relative tolerances).
 */
function bodyDiagonal(ctx, record) {
  const box = record.view?.bbox ?? (record.box ??= shapeBox(record.shape));
  return norm3(sub(box.max, box.min));
}

/**
 * Query. For each EdgeRef, the best matching edge over all bodies: nearest midpoint within tolerance, tangent
 * parallel. Returns {matches: [{record, index}], missing: count}.
 */
function matchEdges(ctx, state, refs) {
  const matches = [];
  let missing = 0;
  for (const ref of refs) {
    let best = null;
    for (const record of state.bodies) {
      const tolerance = REF_TOLERANCE_FRACTION * bodyDiagonal(ctx, record);
      bodyTopology(ctx, record).edgeInfo.forEach((edge, index) => {
        const distance = norm3(sub(edge.midpoint, ref.p));
        if (distance > tolerance || Math.abs(dot3(edge.tangent, unit3(ref.t))) < REF_PARALLEL_DOT) return;
        if (!best || distance < best.distance) best = {record, index, distance};
      });
    }
    if (best) matches.push(best); else missing++;
  }
  return {matches, missing};
}

/**
 * Query. Distance from a point to a face (OCCT extrema).
 */
function pointFaceDistance(ctx, point, face) {
  const vertex = ctx.R.makeVertex(point);
  try {
    return ctx.R.measureDistanceBetween(vertex, face);
  } finally {
    vertex.delete();
  }
}

/**
 * Query. For each FaceRef, the best matching face over all bodies: the point lies on it (within tolerance) and the
 * face normal there matches. Returns {matches: [{record, index}], missing}.
 */
function matchFaces(ctx, state, refs) {
  const matches = [];
  let missing = 0;
  for (const ref of refs) {
    let best = null;
    for (const record of state.bodies) {
      const tolerance = REF_TOLERANCE_FRACTION * bodyDiagonal(ctx, record);
      const faces = record.shape.faces;
      faces.forEach((face, index) => {
        const distance = pointFaceDistance(ctx, ref.p, face);
        if (distance > tolerance || (best && distance >= best.distance)) return;
        if (dot3(takeTuple(face.normalAt(ref.p)), unit3(ref.n)) < REF_NORMAL_DOT) return;
        best = {record, index, distance};
      });
      faces.forEach(face => face.delete());
    }
    if (best) matches.push(best); else missing++;
  }
  return {matches, missing};
}

/**
 * Pure function. Groups matches by body record: [{record, indices}].
 *
 * @example groupByRecord([{record: a, index: 1}, {record: a, index: 4}]) // [{record: a, indices: [1, 4]}]
 */
export function groupByRecord(matches) {
  const groups = new Map();
  for (const {record, index} of matches) {
    if (!groups.has(record)) groups.set(record, {record, indices: []});
    if (!groups.get(record).indices.includes(index)) groups.get(record).indices.push(index);
  }
  return [...groups.values()];
}

/**
 * Query. The frame of a sketch plane (model.js PlaneRef). A face plane follows the nearest planar face with the
 * same normal in the current model; when there is none it keeps its saved frame and returns a warning.
 *
 * @returns {{frame: Object, warning?: string}}
 */
function resolveFrame(ctx, state, plane) {
  if (plane.kind === "std") {
    const base = STD_PLANES[plane.name];
    if (!base) throw new FeatureError(`Unknown standard plane "${plane.name}"`);
    const offset = plane.offset === undefined ? 0 : num(ctx, plane.offset, "Plane offset");
    return {frame: {...base, origin: scale3(base.normal, offset)}};
  }
  if (plane.kind !== "face") throw new FeatureError(`Unknown sketch plane kind "${plane.kind}"`);
  const normal = unit3(plane.normal), xDir = unit3(plane.xDir);
  const frameFrom = origin => ({origin, xDir, yDir: cross3(normal, xDir), normal});
  let best = null;
  for (const record of state.bodies) {
    const candidates = bodyTopology(ctx, record).faces.filter(info => info.kind === "plane" && dot3(info.normal, normal) > FACE_NORMAL_DOT);
    if (!candidates.length) continue;
    const faces = record.shape.faces;
    for (const info of candidates) {
      const distance = pointFaceDistance(ctx, plane.origin, faces[info.id]);
      if (!best || distance < best.distance) best = {distance, point: info.center};
    }
    faces.forEach(face => face.delete());
  }
  if (!best) return {frame: frameFrom(plane.origin), warning: "The sketch face is gone; the sketch stays where it was"};
  const origin = add(plane.origin, scale3(normal, dot3(sub(best.point, plane.origin), normal)));
  return {frame: frameFrom(origin)};
}

// ---------------------------------------------------------------------------------------------------------------
// Features

/**
 * Pure function. Value of an Expr field of a feature; throws a FeatureError naming the field.
 *
 * @example num({scope: {t: 2}}, "t * 3", "Distance") // 6
 */
export function num(ctx, expr, label) {
  if (expr === undefined || expr === null) throw new FeatureError(`${label} is missing`);
  try {
    return evalExpr(expr, ctx.scope);
  } catch (error) {
    throw new FeatureError(`${label}: ${error.message}`);
  }
}

/**
 * Pure function. A copy of a state for the next feature (copy-on-write containers, shared records).
 */
function nextState(state) {
  return {bodies: state.bodies.slice(), tools: {...state.tools}, profiles: {...state.profiles}, lastBody: state.lastBody};
}

/**
 * Pure function. The point lookup of a solved sketch (built-in O included).
 *
 * @example pointLookup([{id: "a", type: "point", x: 1, y: 2}])("a") // {x: 1, y: 2}
 */
export function pointLookup(entities) {
  const points = new Map([["O", {x: 0, y: 0}]]);
  for (const entity of entities) if (entity.type === "point") points.set(entity.id, {x: entity.x, y: entity.y});
  return id => {
    if (!points.has(id)) throw new FeatureError(`Sketch point "${id}" does not exist`);
    return points.get(id);
  };
}

/**
 * Query (solver state). Solves a sketch feature; a failed solve keeps the drawn positions and warns.
 *
 * @returns {{entities, dof, status, warnings: string[], conflicting, redundant}}
 */
function solveProfile(ctx, feature) {
  const sketch = {entities: feature.entities ?? [], constraints: feature.constraints ?? []};
  if (!ctx.solveSketch) return {entities: sketch.entities, dof: null, status: "unsolved", warnings: [], conflicting: [], redundant: []};
  const result = ctx.solveSketch(sketch, ctx.scope);
  const warnings = result.errors.map(error => `Constraint ${error.constraint}: ${error.message}`);
  if (result.status === "failed") warnings.unshift("The sketch could not be solved; it is shown as drawn");
  if (result.status === "conflicting") warnings.unshift(`Conflicting constraints: ${result.conflicting.join(", ")}`);
  if (result.status === "redundant") warnings.unshift(`Redundant constraints: ${result.redundant.join(", ")}`);
  const entities = result.status === "failed" ? sketch.entities : result.entities;
  return {entities, dof: result.dof, status: result.status, warnings, conflicting: result.conflicting, redundant: result.redundant};
}

/** sketch: solves it, finds its closed regions on its frame. */
function applySketch(ctx, feature, prev) {
  const {frame, warning} = resolveFrame(ctx, prev, feature.plane);
  const solved = solveProfile(ctx, feature);
  const regions = findRegions(solved.entities.filter(entity => !entity.construction), pointLookup(solved.entities));
  const state = nextState(prev);
  state.profiles[feature.id] = {
    featureId: feature.id, frame, entities: solved.entities, regions, dof: solved.dof, status: solved.status,
    conflicting: solved.conflicting, redundant: solved.redundant, profileOnly: false,
  };
  const warnings = [warning, ...solved.warnings].filter(Boolean);
  return {state, warning: warnings.join("; ") || null};
}

/** gear: an involute spur gear profile, one region. */
function applyGear(ctx, feature, prev) {
  const {frame, warning} = resolveFrame(ctx, prev, feature.plane);
  const region = gearRegion({
    module: num(ctx, feature.module, "Module"),
    teeth: num(ctx, feature.teeth, "Teeth"),
    pressureAngle: num(ctx, feature.pressureAngle ?? 20, "Pressure angle"),
    clearance: num(ctx, feature.clearance ?? 0.25, "Clearance"),
    backlash: num(ctx, feature.backlash ?? 0, "Backlash"),
    bore: num(ctx, feature.bore ?? 0, "Bore"),
  });
  const state = nextState(prev);
  state.profiles[feature.id] = {featureId: feature.id, frame, entities: [], regions: [region], dof: 0, status: "ok", profileOnly: true};
  return {state, warning};
}

/**
 * Query. The regions of a profile chosen by a feature (null = even-odd default; else one sample point per region).
 *
 * @returns {{profile, regions, warning?: string}}
 */
function chosenRegions(state, feature) {
  const profile = state.profiles[feature.sketch];
  if (!profile) throw new FeatureError(`Sketch "${feature.sketch}" is not available (missing, suppressed, failed or later in the history)`);
  if (!profile.regions.length) throw new FeatureError("The sketch has no closed regions");
  if (!feature.regions) return {profile, regions: defaultRegionIndices(profile.regions).map(i => profile.regions[i])};
  const picked = [...new Set(feature.regions.map(sample => regionAt(profile.regions, sample)).filter(i => i >= 0))];
  const lost = feature.regions.length - feature.regions.filter(sample => regionAt(profile.regions, sample) >= 0).length;
  if (!picked.length) throw new FeatureError("None of the selected sketch regions exist any more");
  return {profile, regions: picked.map(i => profile.regions[i]), warning: lost ? `${lost} of ${feature.regions.length} selected regions no longer exist` : null};
}

/**
 * Command (mutates `state`: bodies, lastBody, tools). Applies a tool solid with an operation and records the tool
 * for pattern/mirror. Returns a warning or null.
 *
 * @param {{op, tools: Shape3D[], target?: string, newId: string, name: string, featureId: string}} job
 */
function combine(ctx, state, job) {
  const {track} = ctx;
  const {op} = job;
  const hasBody = state.bodies.some(body => body.id === (job.target ?? state.lastBody));
  if (op === "new" || (op === "join" && !state.bodies.length)) {
    const shape = track.keep(fuseAll(ctx, job.tools));
    job.tools.forEach(tool => track.keep(tool));
    const existing = state.bodies.findIndex(body => body.id === job.newId);
    const record = {id: job.newId, name: job.name, featureId: job.featureId, shape};
    if (existing >= 0) state.bodies[existing] = record; else state.bodies.push(record);
    state.lastBody = job.newId;
    return {target: job.newId, warning: null};
  }
  if (!["join", "cut", "intersect"].includes(op)) throw new FeatureError(`Unknown operation "${op}"`);
  if (!hasBody) {
    throw new FeatureError(job.target ? `Target body "${job.target}" does not exist` : `There is no body to ${op}`);
  }
  const index = state.bodies.findIndex(body => body.id === (job.target ?? state.lastBody));
  const body = state.bodies[index];
  const result = track.temp(booleanShapes(ctx, op, body.shape, job.tools));
  if (solidCount(result) === 0) throw new FeatureError(op === "cut" ? "The cut removes the whole body" : "The intersection is empty");
  const before = ctx.R.measureVolume(body.shape), after = ctx.R.measureVolume(result);
  track.keep(result);
  job.tools.forEach(tool => track.keep(tool));
  state.bodies[index] = {id: body.id, name: body.name, featureId: body.featureId, shape: result};
  const unchanged = Math.abs(after - before) <= VOLUME_CHANGE_REL * Math.max(before, 1);
  return {target: body.id, warning: unchanged ? `The ${op} does not change the body (the tool does not touch it)` : null};
}

/** extrude: prisms of the chosen regions, optionally tapered, combined with the target body. */
function applyExtrude(ctx, feature, prev) {
  const {R, track} = ctx;
  const {profile, regions, warning} = chosenRegions(prev, feature);
  const direction = feature.direction ?? "normal";
  const distance = num(ctx, feature.distance, "Distance");
  const distance2 = direction === "two" ? num(ctx, feature.distance2, "Second distance") : 0;
  const taper = feature.taper === undefined || feature.taper === null || feature.taper === "" ? 0 : num(ctx, feature.taper, "Taper");
  if (distance === 0 && distance2 === 0) throw new FeatureError("The extrude distance is 0");
  const {frame} = profile;
  const faces = regions.map(region => regionFace(ctx, frame, region));
  const prisms = [];
  for (const span of extrudeSpans(direction, distance, distance2, taper !== 0)) {
    if (span.length === 0) continue;
    for (const face of faces) {
      const start = span.offset === 0 ? face : track.temp(face.clone().translate(scale3(frame.normal, span.offset)));
      const vector = track.temp(new R.Vector(scale3(frame.normal, span.length)));
      let prism = track.temp(R.basicFaceExtrusion(start, vector));
      if (taper !== 0) prism = draftSides(ctx, prism, taper, frame.origin, scale3(frame.normal, Math.sign(span.length)));
      prisms.push(prism);
    }
  }
  const tool = fuseAll(ctx, prisms);
  return finishTool(ctx, feature, prev, tool, warning);
}

/**
 * Command. Combines a feature's tool with its operation into a new state and records the tool. Shared by
 * extrude and revolve.
 */
function finishTool(ctx, feature, prev, tool, warning) {
  const state = nextState(prev);
  const op = feature.operation ?? "new";
  const result = combine(ctx, state, {op, tools: [tool], target: feature.target, newId: feature.id, name: feature.name, featureId: feature.id});
  state.tools[feature.id] = [{shape: tool, op, target: result.target}];
  return {state, warning: [warning, result.warning].filter(Boolean).join("; ") || null};
}

/** revolve: the chosen regions turned about a sketch axis or a sketch line. */
function applyRevolve(ctx, feature, prev) {
  const {R, oc, track} = ctx;
  const {profile, regions, warning} = chosenRegions(prev, feature);
  const angle = num(ctx, feature.angle ?? FULL_TURN, "Angle");
  if (angle === 0) throw new FeatureError("The revolve angle is 0");
  if (Math.abs(angle) > FULL_TURN) throw new FeatureError(`The revolve angle must be within ±360° (got ${angle}°)`);  // more turns would overlap itself
  const {frame} = profile;
  let center = frame.origin, axis;
  if (feature.axis === "X" || feature.axis === undefined) axis = frame.xDir;
  else if (feature.axis === "Y") axis = frame.yDir;
  else {
    const line = profile.entities.find(entity => entity.id === feature.axis && entity.type === "line");
    if (!line) throw new FeatureError(`Revolve axis line "${feature.axis}" is not in the sketch`);
    const point = pointLookup(profile.entities);
    const a = point(line.p1), b = point(line.p2);
    center = toWorld3(frame, [a.x, a.y]);
    axis = unit3(sub(toWorld3(frame, [b.x, b.y]), center));
  }
  const solids = regions.map(region => track.temp(R.revolution(regionFace(ctx, frame, region), center, axis, angle)));
  const tool = fuseAll(ctx, solids);
  if (!isValidShape(oc, tool) || R.measureVolume(tool) <= 0) throw new FeatureError("The revolve failed: the profile must not cross the axis");
  return finishTool(ctx, feature, prev, tool, warning);
}

/**
 * Command. Fillet or chamfer of referenced edges, per body.
 */
function applyEdgeFeature(ctx, feature, prev, kind) {
  const {R, oc, track} = ctx;
  const label = kind === "fillet" ? "Radius" : "Distance";
  const size = num(ctx, kind === "fillet" ? feature.radius : feature.distance, label);
  if (size <= 0) throw new FeatureError(`${label} must be greater than 0`);
  if (!feature.edges?.length) throw new FeatureError("No edges selected");
  const {matches, missing} = matchEdges(ctx, prev, feature.edges);
  if (missing) throw new FeatureError(`${missing} of ${feature.edges.length} edge references no longer match an edge`);
  const state = nextState(prev);
  const Name = kind === "fillet" ? "Fillet" : "Chamfer";
  const tooLarge = `${Name} ${label.toLowerCase()} ${size} is too large for these edges`;
  for (const {record, indices} of groupByRecord(matches)) {
    const edges = record.shape.edges;
    const chosen = indices.map(i => edges[i]);
    const pick = edge => (chosen.some(c => c.isSame(edge)) ? size : null);
    let result;
    try {
      result = track.temp(kind === "fillet" ? record.shape.fillet(pick) : record.shape.chamfer(pick));
    } catch (error) {
      throw new FeatureError(`${tooLarge} (${errorText(oc, error)})`);
    } finally {
      edges.forEach(edge => edge.delete());
    }
    if (!isValidShape(oc, result) || solidCount(result) !== solidCount(record.shape)) throw new FeatureError(tooLarge);
    if (R.measureVolume(result) <= 0) throw new FeatureError(tooLarge);
    const index = state.bodies.indexOf(record);
    state.bodies[index] = {id: record.id, name: record.name, featureId: record.featureId, shape: track.keep(result)};
  }
  return {state, warning: null};
}

/** shell: hollow the body, removing the referenced faces. */
function applyShell(ctx, feature, prev) {
  const {R, oc, track} = ctx;
  const thickness = num(ctx, feature.thickness, "Thickness");
  if (thickness <= 0) throw new FeatureError("Thickness must be greater than 0");
  const refs = feature.faces ?? [];
  const {matches, missing} = matchFaces(ctx, prev, refs);
  if (missing) throw new FeatureError(`${missing} of ${refs.length} face references no longer match a face`);
  let groups = groupByRecord(matches);
  if (!groups.length) {
    const last = prev.bodies.find(body => body.id === prev.lastBody);
    if (!last) throw new FeatureError("There is no body to shell");
    groups = [{record: last, indices: []}];
  }
  const state = nextState(prev);
  const tooThick = `Shell thickness ${thickness} is too large for this body`;
  for (const {record, indices} of groups) {
    const faces = record.shape.faces;
    const chosen = indices.map(i => faces[i]);
    let result;
    try {
      result = track.temp(record.shape.shell({filter: {find: () => chosen}, thickness}));
    } catch (error) {
      throw new FeatureError(`${tooThick} (${errorText(oc, error)})`);
    } finally {
      faces.forEach(face => face.delete());
    }
    const before = R.measureVolume(record.shape), after = R.measureVolume(result);
    if (!isValidShape(oc, result) || after <= 0 || Math.abs(before - after) <= VOLUME_CHANGE_REL * before) throw new FeatureError(tooThick);
    const index = state.bodies.indexOf(record);
    state.bodies[index] = {id: record.id, name: record.name, featureId: record.featureId, shape: track.keep(result)};
  }
  return {state, warning: null};
}

/**
 * Command. Repeats tool entries ({shape, op, target}) under rigid motions, each copy with its feature's operation;
 * copies of "new" features join one new body with id newId. Records the copies as this feature's tools.
 */
function repeatTools(ctx, feature, prev, entries, motions) {
  const state = nextState(prev);
  const copies = [];
  const warnings = [];
  for (const entry of entries) {
    const shapes = motions.map(motion => movedCopy(ctx, entry.shape, motion));
    const toNew = entry.op === "new";
    const op = toNew ? (state.bodies.some(body => body.id === feature.id) ? "join" : "new") : entry.op;
    const result = combine(ctx, state, {op, tools: shapes, target: toNew ? feature.id : entry.target, newId: feature.id, name: feature.name, featureId: feature.id});
    if (result.warning) warnings.push(result.warning);
    shapes.forEach(shape => copies.push({shape, op: toNew ? "join" : entry.op, target: result.target}));
  }
  state.tools[feature.id] = copies;
  return {state, warning: warnings.join("; ") || null};
}

/**
 * Query. Tool entries of the listed features; throws naming a feature that has none.
 */
function toolEntries(prev, ids) {
  if (!ids?.length) throw new FeatureError("No features selected");
  return ids.flatMap(id => {
    const entries = prev.tools[id];
    if (!entries) throw new FeatureError(`Feature "${id}" has no solid to repeat (extrude, revolve, pattern and mirror features can be repeated; it may also have failed)`);
    return entries;
  });
}

/** pattern: linear (1D/2D) or circular copies of feature tools. */
function applyPattern(ctx, feature, prev) {
  const count = num(ctx, feature.count, "Count");
  if (!Number.isInteger(count) || count < 1) throw new FeatureError(`Count must be a whole number ≥ 1 (got ${count})`);
  const values = {count};
  if (feature.kind === "linear") {
    values.spacing = num(ctx, feature.spacing, "Spacing");
    if (feature.count2 !== undefined && feature.count2 !== null && feature.count2 !== "") {
      values.count2 = num(ctx, feature.count2, "Second count");
      if (!Number.isInteger(values.count2) || values.count2 < 1) throw new FeatureError(`Second count must be a whole number ≥ 1 (got ${values.count2})`);
      if (values.count2 > 1) values.spacing2 = num(ctx, feature.spacing2, "Second spacing");
    }
  } else values.angle = num(ctx, feature.angle ?? FULL_TURN, "Angle");
  const motions = patternMotions(feature, values);
  const entries = toolEntries(prev, feature.features);
  if (!motions.length) return {state: prev, warning: "The pattern has only one instance"};
  return repeatTools(ctx, feature, prev, entries, motions);
}

/** mirror: mirrored copies of feature tools, or of the whole target body joined to it. */
function applyMirror(ctx, feature, prev) {
  const base = STD_PLANES[feature.plane];
  if (!base) throw new FeatureError(`Mirror plane must be XY, XZ or YZ (got ${feature.plane})`);
  const offset = feature.offset === undefined || feature.offset === "" ? 0 : num(ctx, feature.offset, "Offset");
  const motion = {mirror: {normal: base.normal, origin: scale3(base.normal, offset)}};
  if (feature.features?.length) return repeatTools(ctx, feature, prev, toolEntries(prev, feature.features), [motion]);
  const targetId = feature.target ?? prev.lastBody;
  const body = prev.bodies.find(record => record.id === targetId);
  if (!body) throw new FeatureError(targetId ? `Target body "${targetId}" does not exist` : "There is no body to mirror");
  return repeatTools(ctx, feature, prev, [{shape: body.shape, op: "join", target: body.id}], [motion]);
}

const APPLY = {
  sketch: applySketch,
  gear: applyGear,
  extrude: applyExtrude,
  revolve: applyRevolve,
  fillet: (ctx, feature, prev) => applyEdgeFeature(ctx, feature, prev, "fillet"),
  chamfer: (ctx, feature, prev) => applyEdgeFeature(ctx, feature, prev, "chamfer"),
  shell: applyShell,
  pattern: applyPattern,
  mirror: applyMirror,
};

// ---------------------------------------------------------------------------------------------------------------
// Cache and rebuild

const EMPTY_STATE = Object.freeze({bodies: [], tools: {}, profiles: {}, lastBody: null});

/**
 * Pure function. A new, empty rebuild cache (one per OCCT instance; pass it to every rebuild and export).
 *
 * @example createBuildCache().entries // []
 */
export function createBuildCache() {
  return {entries: [], final: null, meta: {}};
}

/**
 * Pure function. All OCCT shapes a state references (bodies and tools).
 */
function stateShapes(state) {
  const shapes = new Set(state.bodies.map(body => body.shape));
  for (const entries of Object.values(state.tools)) for (const entry of entries) shapes.add(entry.shape);
  return shapes;
}

/**
 * Command. Drops cache entries from the first one whose key no longer matches, deleting OCCT shapes that no kept
 * entry uses.
 */
function evictStale(cache, keys) {
  let first = cache.entries.findIndex((entry, i) => entry.key !== keys[i]);
  if (first < 0) return;
  const dropped = cache.entries.splice(first);
  const kept = new Set();
  for (const entry of cache.entries) for (const shape of stateShapes(entry.state)) kept.add(shape);
  const doomed = new Set();
  for (const entry of dropped) for (const shape of stateShapes(entry.state)) if (!kept.has(shape)) doomed.add(shape);
  for (const shape of doomed) shape.delete();
}

/**
 * Command. Deletes every OCCT object the cache holds (use before dropping the cache).
 */
export function clearBuildCache(cache) {
  evictStale(cache, []);
  cache.final = null;
}

/**
 * Command (OCCT allocations owned by the cache). Builds one feature on a state.
 *
 * @returns {{key, state, status: {id, status, message?, ms}}}
 */
function buildEntry(ctx, feature, prev, key) {
  const t0 = performance.now();
  const done = (state, status, message) => ({key, state, status: {id: feature.id, status, ...(message ? {message} : {}), ms: performance.now() - t0}});
  if (feature.suppressed) return done(prev, "suppressed");
  const apply = APPLY[feature.type];
  if (!apply) return done(prev, "error", `Unknown feature type "${feature.type}"`);
  const track = makeTracker();
  try {
    const {state, warning} = apply({...ctx, track}, feature, prev);
    return done(state, warning ? "warning" : "ok", warning);
  } catch (error) {
    if (error instanceof FeatureError) return done(prev, "error", error.message);
    const text = errorText(ctx.oc, error);
    if (!(typeof WebAssembly !== "undefined" && error instanceof WebAssembly.Exception)) console.error(`Feature ${feature.id} (${feature.type}) failed`, error);
    return done(prev, "error", `${feature.type} failed: ${text}`);
  } finally {
    track.free();
  }
}

/**
 * Pure function. Closed polylines of a profile's regions in sketch coordinates (for drawing gear profiles and
 * region tints in 3D).
 */
function profilePolylines(profile) {
  return profile.regions.flatMap(region => [region.outer, ...region.holes].map(loop => loopPolyline(loop)));
}

/**
 * Command (OCCT state: builds, caches and meshes shapes). Rebuilds the document's feature history.
 * Throws only when the document parameters do not evaluate (no feature can be built then).
 *
 * @param {import("../model.js").CadDoc} doc
 * @param {{oc: Object, replicad: Object, solveSketch?: Function|null, upTo?: number|null, cache: Object,
 *          onprogress?: (p: {stage: string, fraction: number, featureId: string}) => void}} options
 * @returns {{bodies: Object[], sketches: Object[], features: Object[], bbox: {min, max}|null, ms: number}}
 *   bodies: [{id, name, color?, volume, area, bbox, mesh, edges, faces, edgeInfo}] (see bodyView);
 *   sketches: [{featureId, frame, entities, regions, polylines, dof, status, conflicting, redundant, profileOnly}];
 *   features: [{id, status: "ok"|"warning"|"error"|"suppressed"|"rolled-back", message?, ms, cached?}].
 */
export function rebuild(doc, {oc, replicad, solveSketch = null, upTo = null, cache, onprogress = null}) {
  const t0 = performance.now();
  const scope = evaluateParams(doc.params ?? []);
  const features = doc.features;
  const keys = featureKeys(scope, features);
  evictStale(cache, keys);
  const ctx = {oc, R: replicad, solveSketch, scope};
  const last = lastFeatureIndex(features.length, upTo ?? doc.rollback);
  let state = EMPTY_STATE;
  const report = [];
  for (let i = 0; i < features.length; i++) {
    if (i > last) { report.push({id: features[i].id, status: "rolled-back", ms: 0}); continue; }
    const cached = Boolean(cache.entries[i]);
    if (!cached) cache.entries[i] = buildEntry(ctx, features[i], state, keys[i]);
    state = cache.entries[i].state;
    report.push({...cache.entries[i].status, ...(cached ? {cached: true} : {})});
    onprogress?.({stage: "feature", fraction: (i + 1) / (last + 1), featureId: features[i].id});
  }
  cache.final = state;
  cache.meta = doc.bodies ?? {};
  const bodies = state.bodies.map(record => {
    const view = bodyView(ctx, record);
    const meta = cache.meta[record.id] ?? {};
    return {id: record.id, name: meta.name ?? record.name ?? record.id, ...(meta.color ? {color: meta.color} : {}), ...view};
  });
  const sketches = features.filter(feature => state.profiles[feature.id]).map(feature => {
    const profile = state.profiles[feature.id];
    return {...profile, polylines: profilePolylines(profile)};
  });
  return {bodies, sketches, features: report, bbox: unionBox(bodies.map(body => body.bbox)), ms: performance.now() - t0};
}

/**
 * Query. Bodies of the last rebuild, all or the listed ids; throws for an unknown id or an empty model.
 */
function exportBodies(cache, bodyIds) {
  if (!cache.final) throw new Error("Nothing has been built yet");
  const bodies = bodyIds?.length ? bodyIds.map(id => {
    const body = cache.final.bodies.find(record => record.id === id);
    if (!body) throw new Error(`Body "${id}" does not exist`);
    return body;
  }) : cache.final.bodies;
  if (!bodies.length) throw new Error("There are no bodies to export");
  return bodies;
}

/**
 * Command (writes a temporary file in the OCCT virtual file system). STEP file of bodies of the last rebuild, one
 * named (and coloured) solid per body.
 *
 * @returns {Blob}
 */
export function exportStep(cache, replicad, bodyIds = null) {
  const bodies = exportBodies(cache, bodyIds);
  return replicad.exportSTEP(bodies.map(body => {
    const meta = cache.meta[body.id] ?? {};
    return {shape: body.shape, name: meta.name ?? body.name ?? body.id, ...(meta.color ? {color: meta.color} : {})};
  }));
}

/**
 * Command (meshes the shapes). STL file of bodies of the last rebuild, meshed finer than the viewport.
 *
 * @param {{binary?: boolean}} [options]
 * @returns {Blob}
 */
export function exportStl(cache, replicad, bodyIds = null, {binary = true} = {}) {
  const bodies = exportBodies(cache, bodyIds);
  const compound = replicad.makeCompound(bodies.map(body => body.shape.clone()));  // makeCompound deletes the shapes it is given: hand it copies so the cache survives
  try {
    const box = unionBox(bodies.map(body => body.view?.bbox ?? shapeBox(body.shape)));
    const tolerance = Math.max(MIN_MESH_TOLERANCE, norm3(sub(box.max, box.min)) * STL_TOLERANCE_FRACTION);
    return compound.blobSTL({binary, tolerance, angularTolerance: MESH_ANGULAR_TOLERANCE});
  } finally {
    compound.delete();
  }
}
