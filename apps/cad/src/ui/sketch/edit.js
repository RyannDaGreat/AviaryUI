/**
 * Sketch edits on the document (model.js): add, delete, construction, and constraints made from a selection.
 * All pure: each returns a new sketch or a list of constraints and never mutates its input.
 */
import {AXES, ORIGIN, entityPoints, isCurve} from "./scene.js";

/** Constraint types that carry a value (dimensions). */
export const DIMENSION_TYPES = new Set(["distance", "distanceX", "distanceY", "length", "radius", "diameter", "angle"]);
const REF_KEYS = ["a", "b", "p", "l", "c", "about"];  // constraint fields that name entities (model.js)

/**
 * Pure function. Entity ids a constraint refers to.
 *
 * @param {Object} constraint
 * @returns {string[]}
 *
 * @example constraintRefs({id: "k1", type: "symmetric", a: "p1", b: "p2", about: "l3"}) // ["p1", "p2", "l3"]
 */
export function constraintRefs(constraint) {
  return REF_KEYS.filter(key => typeof constraint[key] === "string").map(key => constraint[key]);
}

/**
 * Pure function. The sketch with new entities and constraints appended.
 *
 * @param {{entities: Object[], constraints: Object[]}} sketch
 * @param {Object[]} entities
 * @param {Object[]} constraints - with ids
 * @returns {Object} new sketch
 *
 * @example addItems({entities: [], constraints: [], plane: "P"}, [{id: "p1"}], []).entities // [{id: "p1"}]
 */
export function addItems(sketch, entities, constraints) {
  return {...sketch, entities: [...sketch.entities, ...entities], constraints: [...sketch.constraints, ...constraints]};
}

/**
 * Pure function. The sketch without the given items. Deleting a curve deletes its own points unless another curve
 * uses them; deleting a point that belongs to a curve deletes only the constraints on that point (the curve needs
 * it); every constraint that refers to a deleted entity goes too. Built-ins are never deleted.
 *
 * @param {{entities: Object[], constraints: Object[]}} sketch
 * @param {Iterable<string>} ids - entity and constraint ids
 * @returns {Object} new sketch
 *
 * @example
 *   const sk = {entities: [{id: "p1", type: "point", x: 0, y: 0}, {id: "p2", type: "point", x: 1, y: 0}, {id: "l1", type: "line", p1: "p1", p2: "p2"}],
 *               constraints: [{id: "k1", type: "horizontal", l: "l1"}]};
 *   deleteItems(sk, ["l1"]) // {entities: [], constraints: []}
 * @example
 *   deleteItems({entities: [{id: "p1", type: "point", x: 0, y: 0}], constraints: [{id: "k1", type: "fix", p: "p1"}]}, ["k1"]).constraints // []
 */
export function deleteItems(sketch, ids) {
  const chosen = new Set(ids);
  const curves = sketch.entities.filter(isCurve);
  const doomedCurves = new Set(curves.filter(e => chosen.has(e.id)).map(e => e.id));
  const keptCurvePoints = new Set(curves.filter(e => !doomedCurves.has(e.id)).flatMap(entityPoints));
  const doomed = new Set(doomedCurves);
  for (const curve of curves) if (doomedCurves.has(curve.id)) for (const p of entityPoints(curve)) if (!keptCurvePoints.has(p)) doomed.add(p);
  const pointsOfCurves = new Set(curves.flatMap(entityPoints));
  const unpinned = new Set();  // chosen points a surviving curve needs: drop only their constraints
  for (const e of sketch.entities) {
    if (e.type !== "point" || !chosen.has(e.id)) continue;
    if (keptCurvePoints.has(e.id) || (pointsOfCurves.has(e.id) && !doomed.has(e.id))) unpinned.add(e.id);
    else doomed.add(e.id);
  }
  const constraints = sketch.constraints.filter(c =>
    !chosen.has(c.id) && !constraintRefs(c).some(ref => doomed.has(ref) || unpinned.has(ref)));
  return {...sketch, entities: sketch.entities.filter(e => !doomed.has(e.id)), constraints};
}

/**
 * Pure function. The sketch with construction toggled on the selected entities: all become construction unless all
 * already are, then all become normal. A curve's own points follow it.
 *
 * @param {{entities: Object[], constraints: Object[]}} sketch
 * @param {Iterable<string>} ids
 * @returns {Object} new sketch (the same object when nothing selected can toggle)
 *
 * @example
 *   toggleConstructionOf({entities: [{id: "l1", type: "line", p1: "a", p2: "b"}], constraints: []}, ["l1"]).entities[0].construction // true
 */
export function toggleConstructionOf(sketch, ids) {
  const chosen = new Set(ids);
  const targets = sketch.entities.filter(e => chosen.has(e.id));
  if (targets.length === 0) return sketch;
  const on = !targets.every(e => e.construction);
  const affected = new Set(targets.flatMap(e => (isCurve(e) ? [e.id, ...entityPoints(e)] : [e.id])));
  const entities = sketch.entities.map(e => {
    if (!affected.has(e.id)) return e;
    const {construction, ...rest} = e;
    return on ? {...rest, construction: true} : rest;
  });
  return {...sketch, entities};
}

/**
 * Pure function. Splits selected ids by kind. Built-ins count as their kind: "O" a point, "X"/"Y" lines.
 *
 * @param {{entities: Object[], constraints: Object[]}} sketch
 * @param {string[]} ids - in selection order
 * @returns {{points: string[], lines: string[], circles: string[], arcs: string[], splines: string[], constraints: string[], curves: string[]}}
 *   curves: circles and arcs together (in selection order)
 *
 * @example classify({entities: [{id: "l1", type: "line"}], constraints: []}, ["l1", "O", "X"]) // {points: ["O"], lines: ["l1", "X"], circles: [], arcs: [], splines: [], constraints: [], curves: []}
 */
export function classify(sketch, ids) {
  const byId = new Map(sketch.entities.map(e => [e.id, e]));
  const constraintIds = new Set(sketch.constraints.map(c => c.id));
  const out = {points: [], lines: [], circles: [], arcs: [], splines: [], constraints: [], curves: []};
  for (const id of ids) {
    if (id === ORIGIN) out.points.push(id);
    else if (id in AXES) out.lines.push(id);
    else if (constraintIds.has(id)) out.constraints.push(id);
    else {
      const entity = byId.get(id);
      if (!entity) continue;
      out[entity.type + "s"].push(id);
      if (entity.type === "circle" || entity.type === "arc") out.curves.push(id);
    }
  }
  return out;
}

/**
 * Pure function. The geometric constraints (without ids) that a constraint command makes from a selection, or an
 * error text saying what to select. Lists chain: three lines made parallel get two parallel constraints.
 * Dimension types are handled by the editor (they need a measured value).
 *
 * @param {string} type - coincident, horizontal, vertical, parallel, perpendicular, tangent, equal, symmetric, midpoint, fix, pointOnLine, pointOnCircle
 * @param {{entities: Object[], constraints: Object[]}} sketch
 * @param {string[]} ids - selection, in order
 * @returns {{constraints: Object[]}|{error: string}}
 *
 * @example
 *   const sk = {entities: [{id: "l1", type: "line"}, {id: "l2", type: "line"}], constraints: []};
 *   constraintsFor("parallel", sk, ["l1", "l2"]) // {constraints: [{type: "parallel", a: "l1", b: "l2"}]}
 * @example constraintsFor("horizontal", {entities: [], constraints: []}, []) // {error: "Select lines, or two points"}
 */
export function constraintsFor(type, sketch, ids) {
  const s = classify(sketch, ids);
  const geometry = s.points.length + s.lines.length + s.curves.length + s.splines.length;
  const pairs = list => list.slice(1).map((id, i) => [list[i], id]);
  const ok = constraints => ({constraints});
  switch (type) {
    case "horizontal":
    case "vertical": {
      const lines = s.lines.filter(id => !(id in AXES));
      if (lines.length > 0 && s.points.length === 0) return ok(lines.map(l => ({type, l})));
      if (s.points.length >= 2 && lines.length === 0) return ok(pairs(s.points).map(([a, b]) => ({type, a, b})));
      return {error: "Select lines, or two points"};
    }
    case "coincident": {
      if (s.points.length >= 2 && geometry === s.points.length) return ok(pairs(s.points).map(([a, b]) => ({type, a, b})));
      if (s.points.length >= 1 && s.lines.length + s.curves.length === 1 && geometry === s.points.length + 1) {
        const curve = s.lines[0] ?? s.curves[0];
        return ok(s.points.map(p => (s.lines.length ? {type: "pointOnLine", p, l: curve} : {type: "pointOnCircle", p, c: curve})));
      }
      return {error: "Select two points, or points and one curve"};
    }
    case "pointOnLine":
      if (s.points.length >= 1 && s.lines.length === 1) return ok(s.points.map(p => ({type, p, l: s.lines[0]})));
      return {error: "Select points and one line"};
    case "pointOnCircle":
      if (s.points.length >= 1 && s.curves.length === 1) return ok(s.points.map(p => ({type, p, c: s.curves[0]})));
      return {error: "Select points and one circle or arc"};
    case "midpoint":
      if (s.points.length === 1 && s.lines.length === 1 && !(s.lines[0] in AXES)) return ok([{type, p: s.points[0], l: s.lines[0]}]);
      return {error: "Select a point and a line"};
    case "parallel":
    case "perpendicular":
      if (s.lines.length >= 2 && geometry === s.lines.length && (type === "parallel" || s.lines.length === 2)) return ok(pairs(s.lines).map(([a, b]) => ({type, a, b})));
      return {error: type === "parallel" ? "Select two or more lines" : "Select two lines"};
    case "equal": {
      const same = s.lines.length >= 2 && geometry === s.lines.length ? s.lines : s.curves.length >= 2 && geometry === s.curves.length ? s.curves : null;
      if (same) return ok(pairs(same).map(([a, b]) => ({type, a, b})));
      return {error: "Select two or more lines, or two or more circles and arcs"};
    }
    case "tangent": {
      const items = ids.filter(id => s.lines.includes(id) || s.curves.includes(id));
      const lineCount = items.filter(id => s.lines.includes(id)).length;
      if (items.length === 2 && geometry === 2 && lineCount < 2) return ok([{type, a: items[0], b: items[1]}]);
      return {error: "Select a line and a circle or arc, or two circles and arcs"};
    }
    case "symmetric": {
      if (s.points.length === 2 && s.lines.length === 1 && geometry === 3) return ok([{type, a: s.points[0], b: s.points[1], about: s.lines[0]}]);
      if (s.points.length === 3 && geometry === 3) return ok([{type, a: s.points[0], b: s.points[1], about: s.points[2]}]);
      if (s.lines.length === 2 && geometry === 2 && !(s.lines[0] in AXES)) {
        const line = sketch.entities.find(e => e.id === s.lines[0]);
        return ok([{type, a: line.p1, b: line.p2, about: s.lines[1]}]);
      }
      return {error: "Select two points and a line (or a centre point)"};
    }
    case "fix": {
      const points = [...s.points.filter(p => p !== ORIGIN)];
      for (const id of [...s.lines, ...s.curves, ...s.splines]) {
        const entity = sketch.entities.find(e => e.id === id);
        if (entity) points.push(...entityPoints(entity));
      }
      if (points.length) return ok([...new Set(points)].map(p => ({type, p})));
      return {error: "Select points or curves to fix"};
    }
    default:
      throw new Error(`constraintsFor: unknown constraint type ${type}`);
  }
}

/**
 * Pure function. Whether a constraint of the same type on the same references already exists (adding it again would
 * be redundant).
 *
 * @param {Object[]} constraints - existing
 * @param {Object} candidate - without id
 * @returns {boolean}
 *
 * @example hasDuplicate([{id: "k1", type: "horizontal", l: "l1"}], {type: "horizontal", l: "l1"}) // true
 * @example hasDuplicate([{id: "k1", type: "parallel", a: "l1", b: "l2"}], {type: "parallel", a: "l2", b: "l1"}) // true
 */
export function hasDuplicate(constraints, candidate) {
  const key = c => c.type + ":" + constraintRefs(c).slice().sort().join(",");
  const wanted = key(candidate);
  return constraints.some(c => !DIMENSION_TYPES.has(c.type) && key(c) === wanted);
}
