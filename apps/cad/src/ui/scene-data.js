/**
 * Pure helpers that turn the document and the kernel result into what the 3D view and the sketcher are given:
 * sketch frames, plane references of picked faces, sketch overlays, plane quads and the selection of picked edges.
 */
import {STD_PLANES, PLANE_NAMES} from "../cad/model.js";
import {evalExpr, formatNumber} from "../cad/params.js";
import {matchEdge, matchFace, modelSize} from "../cad/refs.js";
import {entityPolyline} from "../cad/sketch/geometry.js";

const MIN_PLANE_SIZE = 40;  // mm: planes of an empty or tiny model are still big enough to click
const PLANE_MARGIN = 1.4;  // a plane quad is this much larger than the model
const PLANE_SIZE_STEPS = [1, 2, 5];  // plane sizes round up to 1-2-5 per decade, so they look deliberate
const WORLD_UP = [0, 0, 1];
const NEARLY_VERTICAL = 0.99;  // |normal . up| above this: the face is horizontal, so its x axis is the world X axis

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const length = Math.hypot(...a); return a.map(value => value / length); };

/**
 * Pure function. The frame of a plane reference (the offset of a standard plane is evaluated over the parameters).
 *
 * @param {Object} plane - PlaneRef (model.js)
 * @param {Object<string, number>} scope - parameter values
 * @returns {{origin: number[], xDir: number[], yDir: number[], normal: number[]}}
 *
 * @example frameOfPlane({kind: "std", name: "XY", offset: "h"}, {h: 5}).origin // [0, 0, 5]
 * @example frameOfPlane({kind: "face", origin: [0, 0, 10], xDir: [1, 0, 0], normal: [0, 0, 1]}).yDir // [0, 1, 0]
 */
export function frameOfPlane(plane, scope = {}) {
  if (plane.kind === "std") {
    const base = STD_PLANES[plane.name];
    const offset = evalExpr(plane.offset ?? 0, scope);
    return {...base, origin: base.origin.map((value, i) => value + offset * base.normal[i])};
  }
  return {origin: plane.origin, xDir: plane.xDir, yDir: cross(plane.normal, plane.xDir), normal: plane.normal};
}

/**
 * Pure function. A plane reference for a picked planar face: the sketch origin is the face centre; the x axis is the
 * world X axis on horizontal faces, else horizontal along the face.
 *
 * @param {{center: number[], normal: number[]}} face - A kernel face (kind "plane")
 * @param {string} featureId - The feature whose result the face belongs to (the sketch then depends on it)
 * @returns {Object} PlaneRef of kind "face"
 *
 * @example facePlane({center: [0, 0, 10], normal: [0, 0, 1]}, "f2").xDir // [1, 0, 0]
 * @example facePlane({center: [5, 0, 3], normal: [1, 0, 0]}, "f2").xDir // [0, 1, 0]
 */
export function facePlane(face, featureId) {
  const normal = unit(face.normal);
  const horizontal = Math.abs(normal[0] * WORLD_UP[0] + normal[1] * WORLD_UP[1] + normal[2] * WORLD_UP[2]) > NEARLY_VERTICAL;
  const xDir = horizontal ? [1, 0, 0] : unit(cross(WORLD_UP, normal));
  return {kind: "face", feature: featureId, origin: [...face.center], xDir, normal};
}

/**
 * Pure function. The sketch plane reference of one standard plane name.
 *
 * @example stdPlane("XZ") // {kind: "std", name: "XZ", offset: 0}
 */
export function stdPlane(name) {
  return {kind: "std", name, offset: 0};
}

/**
 * Pure function. 1-2-5 size at least as large as a length, for plane quads.
 *
 * @example niceSize(37) // 50
 * @example niceSize(130) // 200
 */
export function niceSize(length) {
  const decade = Math.pow(10, Math.floor(Math.log10(length)));
  const lead = PLANE_SIZE_STEPS.find(step => step * decade >= length) ?? 10;
  return lead * decade;
}

/**
 * Pure function. The three base planes as selectable quads for the 3D view.
 *
 * @param {Object|null} result - kernel result (for the model size)
 * @param {string|null} hoveredId
 * @returns {{id: string, frame: Object, size: number, label: string, hovered: boolean}[]}
 *
 * @example planeQuads(null, "XY").map(plane => plane.label) // ["Top (XY)", "Front (XZ)", "Right (YZ)"]
 */
export function planeQuads(result, hoveredId) {
  const size = niceSize(Math.max(MIN_PLANE_SIZE, modelSize(result) * PLANE_MARGIN));
  return Object.entries(PLANE_NAMES).map(([id, name]) => ({id, frame: STD_PLANES[id], size, label: `${name} (${id})`, hovered: id === hoveredId}));
}

/**
 * Pure function. Overlay polylines of a solved sketch result for the 3D view.
 *
 * @param {{featureId: string, frame: Object, entities?: Object[], polylines?: number[][][], profileOnly?: boolean}} sketch
 * @param {{selected?: boolean}} [options]
 * @returns {{id: string, frame: Object, polylines: {points: number[][], construction?: boolean, selected?: boolean}[], points: number[][]}}
 *
 * @example
 *   const frame = {origin: [0, 0, 0], xDir: [1, 0, 0], yDir: [0, 1, 0], normal: [0, 0, 1]};
 *   const sketch = {featureId: "f1", frame, entities: [{id: "a", type: "point", x: 0, y: 0}, {id: "b", type: "point", x: 2, y: 0}, {id: "l", type: "line", p1: "a", p2: "b"}]};
 *   sketchOverlay(sketch).polylines[0].points // [[0, 0], [2, 0]]
 */
export function sketchOverlay(sketch, {selected = false} = {}) {
  if (sketch.profileOnly || !sketch.entities) {
    return {id: sketch.featureId, frame: sketch.frame, polylines: (sketch.polylines ?? []).map(points => ({points: [...points, points[0]], selected})), points: []};
  }
  const table = new Map(sketch.entities.filter(entity => entity.type === "point").map(entity => [entity.id, entity]));
  const polylines = sketch.entities.filter(entity => entity.type !== "point").map(entity => ({
    points: entityPolyline(entity, id => table.get(id)).map(p => [p.x, p.y]), construction: entity.construction, selected,
  }));
  return {id: sketch.featureId, frame: sketch.frame, polylines, points: []};
}

/**
 * Pure function. Which sketches the 3D view shows: those no later feature uses yet, the selected one, and every
 * sketch when asked; never the one the sketcher is editing (the sketcher draws it).
 *
 * @param {Object[]} features - the document history
 * @param {Object[]} sketches - kernel result sketches
 * @param {{all: boolean, selectedId: string|null, editingId: string|null}} options
 * @returns {Object[]} overlays for the viewport
 *
 * @example
 *   const features = [{id: "f1", type: "sketch"}, {id: "f2", type: "extrude", sketch: "f1"}, {id: "f3", type: "sketch"}];
 *   const frame = {origin: [0, 0, 0], xDir: [1, 0, 0], yDir: [0, 1, 0], normal: [0, 0, 1]};
 *   visibleOverlays(features, [{featureId: "f1", frame, entities: []}, {featureId: "f3", frame, entities: []}], {all: false, selectedId: null, editingId: null}).map(o => o.id) // ["f3"]
 */
export function visibleOverlays(features, sketches, {all, selectedId, editingId}) {
  const used = new Set(features.filter(feature => feature.sketch).map(feature => feature.sketch));
  return sketches
    .filter(sketch => sketch.featureId !== editingId && (all || !used.has(sketch.featureId) || sketch.featureId === selectedId))
    .map(sketch => sketchOverlay(sketch, {selected: sketch.featureId === selectedId}));
}

/**
 * Pure function. The 3D view's selection for the edges and faces a feature lists (fillet, chamfer, shell), found by
 * matching the references against the current bodies.
 *
 * @param {Object|null} feature
 * @param {Object|null} result - kernel result
 * @returns {{faces: {bodyId: string, faceId: number}[], edges: {bodyId: string, edgeId: number}[], bodies: string[]}}
 *
 * @example featureSelection(null, null) // {faces: [], edges: [], bodies: []}
 */
export function featureSelection(feature, result) {
  const selection = {faces: [], edges: [], bodies: []};
  if (!feature || !result) return selection;
  const size = modelSize(result);
  for (const body of result.bodies) {
    for (const ref of feature.edges ?? []) {
      const index = matchEdge(ref, body.edgeInfo, size);
      if (index >= 0) selection.edges.push({bodyId: body.id, edgeId: body.edgeInfo[index].id ?? index});
    }
    for (const ref of feature.faces ?? []) {
      const index = matchFace(ref, body.faces, size);
      if (index >= 0) selection.faces.push({bodyId: body.id, faceId: body.faces[index].id ?? index});
    }
  }
  return selection;
}

/**
 * Pure function. The latest feature before a position that builds geometry (what a sketch on a face depends on).
 *
 * @param {Object[]} features
 * @param {number} count - only the first `count` features are considered
 * @returns {string|null}
 *
 * @example lastSolidFeature([{id: "f1", type: "sketch"}, {id: "f2", type: "extrude"}, {id: "f3", type: "sketch"}], 3) // "f2"
 */
export function lastSolidFeature(features, count) {
  return features.slice(0, count).reverse().find(feature => feature.type !== "sketch" && feature.type !== "gear")?.id ?? null;
}

/**
 * Pure function. One line about what the pointer is over in the 3D view.
 *
 * @param {Object|null} pick - an onhover / onpick object of the viewport
 * @returns {string}
 *
 * @example describePick({kind: "face", info: {kind: "cylinder", area: 314.159, radius: 5}}) // "Cylindrical face · R 5 · 314.159 mm²"
 * @example describePick({kind: "edge", info: {kind: "line", length: 20}}) // "Line edge · 20 mm"
 * @example describePick(null) // ""
 */
export function describePick(pick) {
  if (!pick?.info) return pick?.kind === "plane" ? `Plane ${pick.planeId}` : "";
  const {info} = pick;
  const radius = info.radius ? ` · R ${formatNumber(info.radius)}` : "";
  if (pick.kind === "face") return `${FACE_KINDS[info.kind] ?? "Surface"} face${radius} · ${formatNumber(info.area)} mm²`;
  if (pick.kind === "edge") return `${EDGE_KINDS[info.kind] ?? "Curve"} edge${radius} · ${formatNumber(info.length)} mm`;
  return "";
}

const FACE_KINDS = {plane: "Planar", cylinder: "Cylindrical", cone: "Conical", sphere: "Spherical", torus: "Toroidal", bspline: "Free-form"};
const EDGE_KINDS = {line: "Line", circle: "Circle", ellipse: "Ellipse", bspline: "Curve"};
