/**
 * Sketch constraint solver: a thin wrapper over FreeCAD's planegcs (WebAssembly, @salusoft89/planegcs) plus our own
 * degrees-of-freedom analysis.
 *
 * - solveSketch maps the document sketch (model.js) onto planegcs primitives, solves, and reads the result back.
 * - Every constraint type also has a residual function here in JS. After solving, the Jacobian of those residuals
 *   (central finite differences) is reduced by sparse Gaussian elimination with pivoting: dof = unknowns - rank, and
 *   a parameter is free when it has a non-zero component in the null space (the editor colours fully constrained
 *   geometry from this). The residuals also double-check the planegcs answer.
 *
 * Unknowns: every point's x and y, every circle's and arc's radius. Arcs add two rules |s - c| = r and |e - c| = r
 * (planegcs keeps start/end angles as extra unknowns with two more rules each; the count of free motions is the same).
 * Built-ins: point O (fixed at 0, 0) and lines X and Y (fixed, through O).
 */
import {evalExpr} from "../params.js";

const DEG = Math.PI / 180;
const BUILTIN_POINTS = {O: [0, 0], "§X": [1, 0], "§Y": [0, 1]};  // §X/§Y: hidden far ends of the axis lines (only direction matters)
const BUILTIN_LINES = {X: ["O", "§X"], Y: ["O", "§Y"]};
const BUILTIN_SLOT_COUNT = 2 * Object.keys(BUILTIN_POINTS).length;  // built-in points come first in the value vector
const FD_STEP = 1e-6;  // finite-difference step relative to sketch size: central differences then err ~ step² ≈ 1e-12 relative
const RANK_TOL = 1e-8;  // a unit-normalised Jacobian row whose remainder after elimination is below this is dependent (FD error ~1e-10)
const FREE_TOL = 1e-6;  // a param is free when its null-space coefficient exceeds this (a unit move of the free motion moves it ≥ 1e-6)
const RESIDUAL_TOL = 1e-6;  // relative to sketch size (or radians): a driving constraint further off after a "successful" solve = failure
const SOLVE_OK = new Set([0, 1]);  // planegcs SolveStatus Success, Converged
const NO_DEBUG = 0;  // planegcs DebugMode.NoDebug: otherwise it prints its redundancy diagnosis on every solve

let gcs = null;  // the one GcsWrapper (one wasm instance, reused for every solve)
let loading = null;  // the pending initSolver promise, so concurrent callers share it

/** A constraint that cannot be applied (bad reference, bad value); reported in SolveResult.errors, never thrown out. */
class ConstraintError extends Error {}

/**
 * Command. Loads planegcs once (idempotent; later calls return the same promise). Works in the browser main thread,
 * in a module Web Worker (Vite resolves the wasm URL) and in node (planegcs finds the wasm next to its own file).
 *
 * @param {() => string} [locateWasm] - Returns the URL or file path of planegcs.wasm; default: Vite's asset URL, or
 *   planegcs's own lookup outside Vite
 * @returns {Promise<void>}
 */
export function initSolver(locateWasm) {
  loading ??= (async () => {
    const {make_gcs_wrapper} = await import("@salusoft89/planegcs");
    const locate = locateWasm ?? await viteWasmLocator();
    gcs = await make_gcs_wrapper(locate?.());
    gcs.debug_mode = NO_DEBUG;
  })();
  return loading;
}

/**
 * Query. Under Vite, a function returning the bundled planegcs.wasm URL; elsewhere (node) undefined.
 *
 * @returns {Promise<(() => string) | undefined>}
 */
async function viteWasmLocator() {
  if (!import.meta.env) return undefined;
  const {default: url} = await import("@salusoft89/planegcs/dist/planegcs_dist/planegcs.wasm?url");
  return () => url;
}

/**
 * Near-pure function (uses the shared planegcs wasm instance as scratch; the result depends only on the inputs).
 * Solves a sketch. Synchronous; call initSolver first. Does not mutate its input.
 *
 * @param {{entities: Object[], constraints: Object[]}} sketch - As in model.js
 * @param {Object<string, number>} [scope] - Parameter values for Expr fields (angles in degrees)
 * @param {{drag?: {point: string, x?: number, y?: number, r?: number}[]}} [options] - drag: temporary pulls toward
 *   targets (a point id with x, y; or "<circleOrArcId>.r" with r); they never conflict and do not count as constraints
 * @returns {{entities: Object[], status: "ok"|"failed"|"conflicting"|"redundant", dof: number, conflicting: string[],
 *   redundant: string[], free: Set<string>, errors: {constraint: string, message: string}[], ms: number}}
 *   entities: a new array; points, circles and arcs are new objects with solved x/y and r (others are the same
 *   objects). On "failed" and "conflicting" the input positions are returned unchanged.
 *
 * @example
 *   // await initSolver();
 *   // solveSketch({entities: [{id: "p1", type: "point", x: 3, y: 4}],
 *   //   constraints: [{id: "k1", type: "coincident", a: "p1", b: "O"}]}).entities[0] // {id: "p1", type: "point", x: 0, y: 0}
 *   // ... .dof // 0, .free // Set {}
 */
export function solveSketch(sketch, scope = {}, options = {}) {
  if (!gcs) throw new Error("solveSketch: call await initSolver() first");
  const start = performance.now();
  const system = compileSketch(sketch, scope, options.drag ?? []);
  const values = Float64Array.from(system.values);
  let failed = false;
  for (const units of independentGroups(system)) failed = !solveGroup(system, units, values) || failed;

  const {conflicting, redundant} = system;
  const {rank, freeSlots} = nullSpaceAnalysis(system.rows, values, system.unknown, system.scale);
  return {
    entities: writeEntities(sketch.entities, system, values),
    status: conflicting.size ? "conflicting" : failed ? "failed" : redundant.size ? "redundant" : "ok",
    dof: system.unknown.length - rank,
    conflicting: [...conflicting],
    redundant: [...redundant],
    free: freeEntities(sketch.entities, system, freeSlots),
    errors: system.errors,
    ms: performance.now() - start,
  };
}

/**
 * Command (runs the shared planegcs instance; writes the solution into `values`, adds to system.conflicting,
 * system.redundant and system.errors). Solves one independent group of units. A group that fails or conflicts keeps
 * its input values. A "successful" planegcs solve that leaves a driving constraint unsatisfied by our own residuals
 * counts as failed (and names the constraint).
 *
 * @param {Object} system - From compileSketch
 * @param {Object[]} units - The group's units, in push order
 * @param {Float64Array} values - Value vector, updated in place
 * @returns {boolean} true when the group solved (redundant constraints included)
 */
function solveGroup(system, units, values) {
  gcs.clear_data();
  gcs.push_primitives_and_params(system.builtinPrims);
  for (const unit of units) gcs.push_primitives_and_params(unit.prims);
  const solved = SOLVE_OK.has(gcs.solve());
  const conflicts = gcs.get_gcs_conflicting_constraints();
  for (const id of conflicts) system.conflicting.add(constraintOf(id));
  for (const id of gcs.get_gcs_redundant_constraints()) system.redundant.add(constraintOf(id));
  if (!solved || conflicts.length) return solved;

  const saved = readSolution(system, values);
  let ok = true;
  for (const unit of units) {
    for (const row of unit.rows) {
      const off = Math.abs(row.f(values));
      if (off <= RESIDUAL_TOL * (row.unit === "mm" ? system.scale : 1)) continue;
      ok = false;
      system.errors.push({constraint: row.constraint, message: `Not satisfied after solving (off by ${off.toPrecision(3)})`});
    }
  }
  if (!ok) for (const [slot, value] of saved.reverse()) values[slot] = value;
  return ok;
}

/**
 * Pure function. Splits the compiled units into groups that share no unknowns (connected through the geometry they
 * reference), so each is solved on its own: planegcs's diagnosis is cubic in system size, so 25 separate rectangles
 * solve far faster apart than together. Groups with nothing to solve (no constraint, arc rule or drag) are left out.
 *
 * @param {{units: {prims: Object[], nodes: string[], solves: boolean}[]}} system
 * @returns {Object[][]} unit lists, each in push order
 *
 * @example
 *   const u = [{nodes: ["a"]}, {nodes: ["b"]}, {nodes: ["a", "b"], solves: true}, {nodes: ["c"]}];
 *   independentGroups({units: u}) // [[u[0], u[1], u[2]]] (c has nothing to solve)
 */
function independentGroups(system) {
  const parent = new Map();
  const find = id => {
    while (parent.has(id)) id = parent.get(id);
    return id;
  };
  for (const unit of system.units) {
    const root = find(unit.nodes[0]);
    for (const node of unit.nodes.slice(1)) { const r = find(node); if (r !== root) parent.set(r, root); }
  }
  const groups = new Map();
  for (const unit of system.units) {
    const root = find(unit.nodes[0]);
    if (!groups.has(root)) groups.set(root, {units: [], solves: false});
    const group = groups.get(root);
    group.units.push(unit);
    group.solves ||= unit.solves;
  }
  return [...groups.values()].filter(group => group.solves).map(group => group.units);
}

/**
 * Pure function. Current value of a dimension constraint measured from the sketch geometry: mm for distance,
 * distanceX, distanceY (signed b - a), length, radius, diameter; degrees for angle (signed, counter-clockwise from
 * line a to line b, in (-180, 180]). Throws for non-dimension constraint types or missing references.
 *
 * @param {{entities: Object[]}} sketch
 * @param {Object} constraint
 * @returns {number}
 *
 * @example
 *   const sk = {entities: [{id: "a", type: "point", x: 0, y: 0}, {id: "b", type: "point", x: 3, y: 4},
 *                          {id: "l", type: "line", p1: "a", p2: "b"}]};
 *   measure(sk, {type: "length", l: "l"}) // 5
 *   measure(sk, {type: "distanceX", a: "a", b: "b"}) // 3
 *   measure(sk, {type: "angle", a: "X", b: "l"}) // 53.13010235415598
 *   measure(sk, {type: "distance", a: "b", b: "X"}) // 4
 */
export function measure(sketch, constraint) {
  const geo = indexGeometry(sketch.entities);
  const pt = id => geo.point(id);
  const line = id => geo.line(id).map(pt);
  const radius = id => geo.curve(id).r;
  const c = constraint;
  switch (c.type) {
    case "distance": {
      if (geo.kind(c.b) === "line") return pointLineDistance(pt(c.a), ...line(c.b));
      if (geo.kind(c.a) === "line") return pointLineDistance(pt(c.b), ...line(c.a));
      return Math.hypot(pt(c.b)[0] - pt(c.a)[0], pt(c.b)[1] - pt(c.a)[1]);
    }
    case "distanceX": return pt(c.b)[0] - pt(c.a)[0];
    case "distanceY": return pt(c.b)[1] - pt(c.a)[1];
    case "length": { const [a, b] = line(c.l); return Math.hypot(b[0] - a[0], b[1] - a[1]); }
    case "radius": return radius(c.c);
    case "diameter": return 2 * radius(c.c);
    case "angle": return lineAngle(line(c.a), line(c.b)) / DEG;
    default: throw new Error(`measure: ${c.type} is not a dimension`);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Geometry lookup

/**
 * Pure function. Lookup of a sketch's geometry by id, built-ins (O, X, Y) included.
 * point(id) → [x, y]; line(id) → [p1Id, p2Id]; curve(id) → the circle/arc entity; kind(id) → type or undefined.
 * Throws a ConstraintError naming a missing or wrong-typed reference.
 *
 * @param {Object[]} entities
 * @returns {{point: Function, line: Function, curve: Function, kind: Function, entity: Map<string, Object>}}
 *
 * @example indexGeometry([{id: "p", type: "point", x: 1, y: 2}]).point("p") // [1, 2]
 * @example indexGeometry([]).line("X") // ["O", "§X"]
 */
function indexGeometry(entities) {
  const entity = new Map(entities.map(e => [e.id, e]));
  for (const id of [...Object.keys(BUILTIN_POINTS), ...Object.keys(BUILTIN_LINES)]) {
    if (entity.has(id)) throw new Error(`Sketch entity id "${id}" is reserved for a built-in reference`);
  }
  const kind = id => BUILTIN_POINTS[id] ? "point" : BUILTIN_LINES[id] ? "line" : entity.get(id)?.type;
  const expect = (id, types) => {
    if (!types.includes(kind(id))) throw new ConstraintError(`${id ?? "(missing)"} is not a ${types.join(" or ")}`);
  };
  return {
    entity, kind,
    point(id) { expect(id, ["point"]); const e = entity.get(id); return e ? [e.x, e.y] : BUILTIN_POINTS[id]; },
    line(id) { expect(id, ["line"]); const e = entity.get(id); return e ? [e.p1, e.p2] : BUILTIN_LINES[id]; },
    curve(id) { expect(id, ["circle", "arc"]); return entity.get(id); },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Compiling a sketch into planegcs primitives and JS residual rows

/**
 * Pure function. Turns a sketch into planegcs primitives and our residual rows.
 * Value vector layout: each point has slots [x, y]; each circle/arc one radius slot; built-in points come first and
 * are not in `unknown`. Primitives are grouped into units (a point, a curve, one constraint, one drag target), each
 * listing the geometry nodes (point and curve ids, built-ins excluded) it ties together, so independent parts of the
 * sketch can be solved separately. `solves` marks units that constrain something (constraints, arc rules, drags).
 *
 * @param {{entities: Object[], constraints: Object[]}} sketch
 * @param {Object<string, number>} scope
 * @param {Object[]} drag
 * @returns {{builtinPrims: Object[], units: {prims: Object[], nodes: string[], solves: boolean, rows: Object[]}[],
 *   rows: {constraint: string, deps: number[], f: Function, unit: string}[], values: Float64Array, unknown: number[],
 *   pointSlot: Map<string, number>, radiusSlot: Map<string, number>, errors: Object[], conflicting: Set<string>,
 *   redundant: Set<string>, scale: number}}
 *
 * @example
 *   // compileSketch({entities: [{id: "p", type: "point", x: 1, y: 2}], constraints: []}, {}, []).unknown // [6, 7]
 */
function compileSketch(sketch, scope, drag) {
  const geo = indexGeometry(sketch.entities);
  const pointSlot = new Map(), radiusSlot = new Map();
  const values = [], unknown = [], slotNode = [];
  const builtinPrims = [], units = [], rows = [];
  const gid = id => "g:" + id;
  const unit = (prims, nodes, solves = false, unitRows = []) => {
    nodes = nodes.filter(id => !(id in BUILTIN_POINTS));
    if (nodes.length) units.push({prims, nodes, solves, rows: unitRows});
    rows.push(...unitRows);
  };

  for (const [id, [x, y]] of Object.entries(BUILTIN_POINTS)) {
    pointSlot.set(id, values.length);
    values.push(x, y);
    slotNode.push(null, null);
    builtinPrims.push({id: gid(id), type: "point", x, y, fixed: true});
  }
  for (const [id, [p1, p2]] of Object.entries(BUILTIN_LINES)) builtinPrims.push({id: gid(id), type: "line", p1_id: gid(p1), p2_id: gid(p2)});
  for (const e of sketch.entities) {
    if (e.type !== "point") continue;
    pointSlot.set(e.id, values.length);
    unknown.push(values.length, values.length + 1);
    values.push(e.x, e.y);
    slotNode.push(e.id, e.id);
    unit([{id: gid(e.id), type: "point", x: e.x, y: e.y, fixed: false}], [e.id]);
  }

  const requirePoint = (owner, id) => {
    if (!pointSlot.has(id)) throw new Error(`Sketch entity ${owner} refers to ${id}, which is not a point`);
    return id;
  };
  const addRadius = e => {
    radiusSlot.set(e.id, values.length);
    unknown.push(values.length);
    values.push(e.r);
    slotNode.push(e.id);
    return values.length - 1;
  };
  for (const e of sketch.entities) {
    if (e.type === "line") {
      unit([{id: gid(e.id), type: "line", p1_id: gid(requirePoint(e.id, e.p1)), p2_id: gid(requirePoint(e.id, e.p2))}], [e.p1, e.p2]);
    } else if (e.type === "circle") {
      requirePoint(e.id, e.c);
      addRadius(e);
      unit([{id: gid(e.id), type: "circle", c_id: gid(e.c), radius: e.r}], [e.id, e.c]);
    } else if (e.type === "arc") {
      for (const p of [e.c, e.s, e.e]) requirePoint(e.id, p);
      const r = addRadius(e);
      const [a0, a1] = arcAngles(geo.point(e.c), geo.point(e.s), geo.point(e.e));
      const c = pointSlot.get(e.c);
      const ruleRows = [pointSlot.get(e.s), pointSlot.get(e.e)].map(p => ({
        constraint: e.id, deps: [p, p + 1, c, c + 1, r], unit: "mm", f: v => Math.hypot(v[p] - v[c], v[p + 1] - v[c + 1]) - v[r],
      }));
      unit([
        {id: gid(e.id), type: "arc", c_id: gid(e.c), start_id: gid(e.s), end_id: gid(e.e), start_angle: a0, end_angle: a1, radius: e.r},
        {id: gid(e.id) + "#rules", type: "arc_rules", a_id: gid(e.id)},
      ], [e.id, e.c, e.s, e.e], true, ruleRows);
    } else if (e.type === "spline") {
      for (const p of e.pts) requirePoint(e.id, p);
    } else if (e.type !== "point") {
      throw new Error(`Unknown sketch entity type ${e.type} (${e.id})`);
    }
  }

  const v0 = Float64Array.from(values);
  const scale = sketchScale(v0, radiusSlot);
  const errors = [], conflicting = new Set(), redundant = new Set();
  const joints = coincidenceClasses(sketch.constraints, pointSlot);
  const isUnknown = slot => slot >= BUILTIN_SLOT_COUNT;

  for (const c of sketch.constraints) {
    if (c.driving === false) continue;  // reference dimension: measured by measure(), never drives
    const builder = CONSTRAINTS[c.type];
    if (!builder) { errors.push({constraint: c.id, message: `Unknown constraint type ${c.type}`}); continue; }
    const ctx = constraintContext(c, geo, pointSlot, radiusSlot, joints, scope, v0);
    try {
      builder(c, ctx);
    } catch (error) {
      if (!(error instanceof ConstraintError)) throw error;
      errors.push({constraint: c.id, message: error.message});
      continue;
    }
    if (ctx.redundantAlways) { redundant.add(c.id); continue; }
    const deps = ctx.rows.flatMap(row => row.deps).filter(isUnknown);
    if (!deps.length) {  // only built-ins involved: nothing to solve, just check it
      const holds = ctx.rows.every(row => Math.abs(row.f(v0)) <= RESIDUAL_TOL * (row.unit === "mm" ? scale : 1));
      (holds ? redundant : conflicting).add(c.id);
      continue;
    }
    unit(ctx.prims, [...new Set(deps.map(slot => slotNode[slot]))], true, ctx.rows);
  }

  for (const [n, d] of drag.entries()) {
    const target = d.point.endsWith(".r") ? d.point.slice(0, -2) : d.point;
    unit(dragPrims(d, n, geo, pointSlot, radiusSlot), [target], true);
  }
  return {builtinPrims, units, rows, values: v0, unknown, pointSlot, radiusSlot, errors, conflicting, redundant, scale};
}

/**
 * Pure function. planegcs primitives for one drag target: temporary (soft) constraints toward the target.
 *
 * @param {{point: string, x?: number, y?: number, r?: number}} d
 * @param {number} n - Index, for unique ids
 * @returns {Object[]}
 *
 * @example // dragPrims({point: "p1", x: 5, y: 0}, 0, ...) → [coordinate_x p1 = 5, coordinate_y p1 = 0] (temporary)
 */
function dragPrims(d, n, geo, pointSlot, radiusSlot) {
  const id = `drag#${n}`;
  if (d.point.endsWith(".r")) {
    const curve = d.point.slice(0, -2);
    if (!radiusSlot.has(curve)) throw new Error(`Drag target ${d.point}: ${curve} is not a circle or arc`);
    const type = geo.kind(curve) === "arc" ? "arc_radius" : "circle_radius";
    return [{id, type, [type === "arc_radius" ? "a_id" : "c_id"]: "g:" + curve, radius: d.r, temporary: true}];
  }
  if (!pointSlot.has(d.point) || BUILTIN_POINTS[d.point]) throw new Error(`Drag target ${d.point} is not a sketch point`);
  return [
    {id: id + "x", type: "coordinate_x", p_id: "g:" + d.point, x: d.x, temporary: true},
    {id: id + "y", type: "coordinate_y", p_id: "g:" + d.point, y: d.y, temporary: true},
  ];
}

/**
 * Pure function. Builder context for one constraint: typed reference lookups returning value slots, value
 * evaluation, and collectors for its planegcs primitives and residual rows.
 */
function constraintContext(c, geo, pointSlot, radiusSlot, joints, scope, values) {
  let n = 0;
  const ctx = {
    prims: [], rows: [], redundantAlways: false, values,
    kind: id => geo.kind(id),
    /** Point id → its x slot. */
    point(id) { geo.point(id); return pointSlot.get(id); },
    /** Point id → its input [x, y]. */
    pointXY: id => geo.point(id),
    /** Line id → [p1 slot, p2 slot, p1 id, p2 id]. */
    line(id) { const [a, b] = geo.line(id); return [pointSlot.get(a), pointSlot.get(b), a, b]; },
    /** Circle/arc id → {c, s?, e?, r} slots and ids. */
    curve(id) {
      const e = geo.curve(id);
      return {type: e.type, c: pointSlot.get(e.c), s: pointSlot.get(e.s), e: pointSlot.get(e.e), r: radiusSlot.get(id), sId: e.s, eId: e.e};
    },
    sameJoint: (p, q) => joints(p) === joints(q),
    /** Value of c.value: mm, or radians when angle is true. */
    value(angle = false) {
      let value;
      try { value = evalExpr(c.value, scope); } catch (error) { throw new ConstraintError(error.message); }
      return angle ? value * DEG : value;
    },
    gcs(prim) { ctx.prims.push({...prim, id: `c:${c.id}#${n++}`}); },
    row(deps, f, unit = "mm") { ctx.rows.push({constraint: c.id, deps, f, unit}); },
  };
  return ctx;
}

/**
 * Pure function. Union-find of points joined by (driving) coincident constraints; returns id → class representative.
 *
 * @example coincidenceClasses([{type: "coincident", a: "p", b: "q"}], new Map([["p", 0], ["q", 2]]))("q") // "p" or "q", same as for "p"
 */
function coincidenceClasses(constraints, pointSlot) {
  const parent = new Map();
  const find = id => {
    while (parent.has(id) && parent.get(id) !== id) id = parent.get(id);
    return id;
  };
  for (const c of constraints) {
    if (c.type !== "coincident" || c.driving === false || !pointSlot.has(c.a) || !pointSlot.has(c.b)) continue;
    const ra = find(c.a), rb = find(c.b);
    if (ra !== rb) parent.set(ra, rb);
  }
  return find;
}

// ---------------------------------------------------------------------------------------------------------------
// Constraint types: each adds planegcs primitives (ctx.gcs) and residual rows (ctx.row) that vanish when satisfied.

const g = id => "g:" + id;  // planegcs id of a geometry (point, line, circle, arc) or built-in

/** Pure function. Residual rows forcing two points (slots a, b) together. */
function coincidentRows(ctx, a, b) {
  ctx.row([a, b], v => v[a] - v[b]);
  ctx.row([a + 1, b + 1], v => v[a + 1] - v[b + 1]);
}

/** Pure function. Positive length check for a dimension value (zero or negative makes degenerate geometry). */
function positive(value, what) {
  if (!(value > 0)) throw new ConstraintError(`${what} must be greater than 0 (got ${value})`);
  return value;
}

const CONSTRAINTS = {
  coincident(c, ctx) {
    const a = ctx.point(c.a), b = ctx.point(c.b);
    if (c.a === c.b) { ctx.redundantAlways = true; return; }
    ctx.gcs({type: "p2p_coincident", p1_id: g(c.a), p2_id: g(c.b)});
    coincidentRows(ctx, a, b);
  },
  pointOnLine(c, ctx) {
    const p = ctx.point(c.p), [l1, l2] = ctx.line(c.l);
    ctx.gcs({type: "point_on_line_pl", p_id: g(c.p), l_id: g(c.l)});
    ctx.row([p, p + 1, l1, l1 + 1, l2, l2 + 1], v => signedLineDistance(xy(v, p), xy(v, l1), xy(v, l2)));
  },
  pointOnCircle(c, ctx) {
    const p = ctx.point(c.p), k = ctx.curve(c.c);
    ctx.gcs(k.type === "arc" ? {type: "point_on_arc", p_id: g(c.p), a_id: g(c.c)} : {type: "point_on_circle", p_id: g(c.p), c_id: g(c.c)});
    ctx.row([p, p + 1, k.c, k.c + 1, k.r], v => Math.hypot(v[p] - v[k.c], v[p + 1] - v[k.c + 1]) - v[k.r]);
  },
  midpoint(c, ctx) {
    const p = ctx.point(c.p), [l1, l2, a, b] = ctx.line(c.l);
    ctx.gcs({type: "p2p_symmetric_ppp", p1_id: g(a), p2_id: g(b), p_id: g(c.p)});
    for (const k of [0, 1]) ctx.row([p + k, l1 + k, l2 + k], v => 2 * v[p + k] - v[l1 + k] - v[l2 + k]);
  },
  horizontal(c, ctx) { axisAligned(c, ctx, 1, "horizontal"); },
  vertical(c, ctx) { axisAligned(c, ctx, 0, "vertical"); },
  parallel(c, ctx) {
    const [a1, a2] = ctx.line(c.a), [b1, b2] = ctx.line(c.b);
    ctx.gcs({type: "parallel", l1_id: g(c.a), l2_id: g(c.b)});
    ctx.row([a1, a1 + 1, a2, a2 + 1, b1, b1 + 1, b2, b2 + 1], v => unitCross(dir(v, a1, a2), dir(v, b1, b2)), "rad");
  },
  perpendicular(c, ctx) {
    const [a1, a2] = ctx.line(c.a), [b1, b2] = ctx.line(c.b);
    ctx.gcs({type: "perpendicular_ll", l1_id: g(c.a), l2_id: g(c.b)});
    ctx.row([a1, a1 + 1, a2, a2 + 1, b1, b1 + 1, b2, b2 + 1], v => unitDot(dir(v, a1, a2), dir(v, b1, b2)), "rad");
  },
  tangent(c, ctx) { tangent(c, ctx); },
  equal(c, ctx) {
    const ka = ctx.kind(c.a), kb = ctx.kind(c.b);
    if (ka === "line" && kb === "line") {
      const [a1, a2] = ctx.line(c.a), [b1, b2] = ctx.line(c.b);
      ctx.gcs({type: "equal_length", l1_id: g(c.a), l2_id: g(c.b)});
      ctx.row([a1, a1 + 1, a2, a2 + 1, b1, b1 + 1, b2, b2 + 1], v => norm(dir(v, a1, a2)) - norm(dir(v, b1, b2)));
      return;
    }
    const [x, y] = ka === "arc" && kb === "circle" ? [c.b, c.a] : [c.a, c.b];  // planegcs has circle-arc, not arc-circle
    const kx = ctx.curve(x), ky = ctx.curve(y);
    if (kx.type === "circle" && ky.type === "circle") ctx.gcs({type: "equal_radius_cc", c1_id: g(x), c2_id: g(y)});
    else if (kx.type === "circle") ctx.gcs({type: "equal_radius_ca", c1_id: g(x), a2_id: g(y)});
    else ctx.gcs({type: "equal_radius_aa", a1_id: g(x), a2_id: g(y)});
    ctx.row([kx.r, ky.r], v => v[kx.r] - v[ky.r]);
  },
  symmetric(c, ctx) {
    const a = ctx.point(c.a), b = ctx.point(c.b);
    if (ctx.kind(c.about) === "line") {
      const [l1, l2] = ctx.line(c.about);
      ctx.gcs({type: "p2p_symmetric_ppl", p1_id: g(c.a), p2_id: g(c.b), l_id: g(c.about)});
      const deps = [a, a + 1, b, b + 1, l1, l1 + 1, l2, l2 + 1];
      ctx.row(deps, v => unitDot(dir(v, a, b), dir(v, l1, l2)) * norm(dir(v, a, b)));
      ctx.row(deps, v => signedLineDistance(mid(v, a, b), xy(v, l1), xy(v, l2)));
    } else {
      const p = ctx.point(c.about);
      ctx.gcs({type: "p2p_symmetric_ppp", p1_id: g(c.a), p2_id: g(c.b), p_id: g(c.about)});
      for (const k of [0, 1]) ctx.row([a + k, b + k, p + k], v => v[a + k] + v[b + k] - 2 * v[p + k]);
    }
  },
  fix(c, ctx) {
    const p = ctx.point(c.p);
    const [x, y] = ctx.pointXY(c.p);
    ctx.gcs({type: "coordinate_x", p_id: g(c.p), x});
    ctx.gcs({type: "coordinate_y", p_id: g(c.p), y});
    ctx.row([p], v => v[p] - x);
    ctx.row([p + 1], v => v[p + 1] - y);
  },
  distance(c, ctx) {
    const [pId, lId] = ctx.kind(c.a) === "line" ? [c.b, c.a] : [c.a, c.b];
    if (ctx.kind(lId) === "line") {
      const value = ctx.value();
      if (value < 0) throw new ConstraintError(`Distance must not be negative (got ${value})`);
      const p = ctx.point(pId), [l1, l2] = ctx.line(lId);
      ctx.gcs({type: "p2l_distance", p_id: g(pId), l_id: g(lId), distance: value});
      ctx.row([p, p + 1, l1, l1 + 1, l2, l2 + 1], v => Math.abs(signedLineDistance(xy(v, p), xy(v, l1), xy(v, l2))) - value);
      return;
    }
    const a = ctx.point(c.a), b = ctx.point(c.b), value = positive(ctx.value(), "Distance");
    ctx.gcs({type: "p2p_distance", p1_id: g(c.a), p2_id: g(c.b), distance: value});
    ctx.row([a, a + 1, b, b + 1], v => norm(dir(v, a, b)) - value);
  },
  distanceX(c, ctx) { axisDistance(c, ctx, 0); },
  distanceY(c, ctx) { axisDistance(c, ctx, 1); },
  length(c, ctx) {
    const [l1, l2, a, b] = ctx.line(c.l), value = positive(ctx.value(), "Length");
    ctx.gcs({type: "p2p_distance", p1_id: g(a), p2_id: g(b), distance: value});
    ctx.row([l1, l1 + 1, l2, l2 + 1], v => norm(dir(v, l1, l2)) - value);
  },
  radius(c, ctx) { radiusDimension(c, ctx, 1); },
  diameter(c, ctx) { radiusDimension(c, ctx, 2); },
  angle(c, ctx) {
    const [a1, a2] = ctx.line(c.a), [b1, b2] = ctx.line(c.b), value = ctx.value(true);
    ctx.gcs({type: "l2l_angle_ll", l1_id: g(c.a), l2_id: g(c.b), angle: value});
    ctx.row([a1, a1 + 1, a2, a2 + 1, b1, b1 + 1, b2, b2 + 1], v => wrapAngle(vectorAngle(dir(v, a1, a2), dir(v, b1, b2)) - value), "rad");
  },
};

/** Pure function. horizontal/vertical for a line {l} or two points {a, b}; k = the coordinate that must match. */
function axisAligned(c, ctx, k, name) {
  if (c.l !== undefined) {
    const [p, q] = ctx.line(c.l);
    ctx.gcs({type: `${name}_l`, l_id: g(c.l)});
    ctx.row([p + k, q + k], v => v[q + k] - v[p + k]);
    return;
  }
  const p = ctx.point(c.a), q = ctx.point(c.b);
  ctx.gcs({type: `${name}_pp`, p1_id: g(c.a), p2_id: g(c.b)});
  ctx.row([p + k, q + k], v => v[q + k] - v[p + k]);
}

/** Pure function. distanceX (k = 0) / distanceY (k = 1): signed b - a along the axis. */
function axisDistance(c, ctx, k) {
  const a = ctx.point(c.a), b = ctx.point(c.b), value = ctx.value();
  const prop = k === 0 ? "x" : "y";
  ctx.gcs({type: "difference", param1: {o_id: g(c.a), prop}, param2: {o_id: g(c.b), prop}, difference: value});
  ctx.row([a + k, b + k], v => v[b + k] - v[a + k] - value);
}

/** Pure function. radius (factor 1) / diameter (factor 2) of a circle or arc. */
function radiusDimension(c, ctx, factor) {
  const k = ctx.curve(c.c), value = positive(ctx.value(), factor === 1 ? "Radius" : "Diameter");
  const type = `${k.type}_${factor === 1 ? "radius" : "diameter"}`;
  ctx.gcs({type, [k.type === "arc" ? "a_id" : "c_id"]: g(c.c), [factor === 1 ? "radius" : "diameter"]: value});
  ctx.row([k.r], v => factor * v[k.r] - value);
}

/**
 * Pure function. tangent between line/circle/arc in any order. A line and an arc (or two arcs) that share an endpoint
 * (same point, or joined by a coincident constraint) get endpoint tangency (planegcs angle_via_point, 0 or π so the
 * joint is smooth, as FreeCAD does); otherwise the curves touch anywhere (tangent_lc/la/cc/ca/aa).
 */
function tangent(c, ctx) {
  const ORDER = {line: 0, circle: 1, arc: 2};
  let [x, y] = [c.a, c.b];
  if (ORDER[ctx.kind(x)] > ORDER[ctx.kind(y)]) [x, y] = [y, x];
  const kx = ctx.kind(x), ky = ctx.kind(y);
  if (!(kx in ORDER) || !(ky in ORDER)) throw new ConstraintError("Tangent needs lines, circles or arcs");
  if (kx === "line" && ky === "line") throw new ConstraintError("Tangent needs at least one circle or arc");
  const curveY = ctx.curve(y);
  if (kx === "line") {
    const [l1, l2, p1Id, p2Id] = ctx.line(x);
    const joint = ky === "arc" && endpointJoint(ctx, [[p1Id, l1, -1], [p2Id, l2, 1]], arcEnds(curveY));
    if (joint) return endpointTangent(ctx, x, y, joint, v => dir(v, l1, l2), [l1, l1 + 1, l2, l2 + 1], curveY);
    ctx.gcs(ky === "arc" ? {type: "tangent_la", l_id: g(x), a_id: g(y)} : {type: "tangent_lc", l_id: g(x), c_id: g(y)});
    const k = curveY;
    ctx.row([l1, l1 + 1, l2, l2 + 1, k.c, k.c + 1, k.r],
      v => Math.abs(signedLineDistance(xy(v, k.c), xy(v, l1), xy(v, l2))) - v[k.r]);
    return;
  }
  const curveX = ctx.curve(x);
  if (kx === "arc") {
    const joint = endpointJoint(ctx, arcEnds(curveX), arcEnds(curveY));
    if (joint) return endpointTangent(ctx, x, y, joint, v => arcTangentAt(v, curveX, joint.slotA), arcDeps(curveX), curveY);
  }
  const type = kx === "circle" && ky === "circle" ? "tangent_cc" : kx === "circle" ? "tangent_ca" : "tangent_aa";
  const ids = {tangent_cc: ["c1_id", "c2_id"], tangent_ca: ["c_id", "a_id"], tangent_aa: ["a1_id", "a2_id"]}[type];
  ctx.gcs({type, [ids[0]]: g(x), [ids[1]]: g(y)});
  const v0 = ctx.values;
  const d0 = norm(dir(v0, curveX.c, curveY.c));
  const internal = d0 < v0[curveX.r] || d0 < v0[curveY.r];  // planegcs picks internal/external the same way, from the input geometry
  ctx.row([curveX.c, curveX.c + 1, curveY.c, curveY.c + 1, curveX.r, curveY.r], v => {
    const d = norm(dir(v, curveX.c, curveY.c));
    return internal ? d - Math.abs(v[curveX.r] - v[curveY.r]) : d - v[curveX.r] - v[curveY.r];
  });
}

/** Pure function. [pointId, slot, role] of an arc's ends: role -1 = the curve starts there, +1 = it ends there. */
function arcEnds(k) {
  return [[k.sId, k.s, -1], [k.eId, k.e, 1]];
}

/** Pure function. Slots of an arc's centre, ends and radius. */
function arcDeps(k) {
  return [k.c, k.c + 1, k.s, k.s + 1, k.e, k.e + 1, k.r];
}

/** Pure function. The first pair of ends (one from each list) at the same joint, or null. */
function endpointJoint(ctx, endsA, endsB) {
  for (const [idA, slotA, roleA] of endsA) {
    for (const [idB, slotB, roleB] of endsB) {
      if (ctx.sameJoint(idA, idB)) return {idA, slotA, roleA, idB, slotB, roleB};
    }
  }
  return null;
}

/**
 * Pure function. Endpoint tangency between curve x (direction function dirX over depsX) and arc y at a joint.
 * Smooth joint: one curve arrives where the other leaves, so the tangent directions agree (angle 0) when the roles
 * differ and are opposite (π) when both start or both end there.
 */
function endpointTangent(ctx, x, y, joint, dirX, depsX, arcY) {
  const angle = joint.roleA === joint.roleB ? Math.PI : 0;
  ctx.gcs({type: "angle_via_point", crv1_id: g(x), crv2_id: g(y), p_id: g(joint.idB), angle});
  ctx.row([...depsX, ...arcDeps(arcY)], v => wrapAngle(vectorAngle(dirX(v), arcTangentAt(v, arcY, joint.slotB)) - angle), "rad");
}

/** Pure function. Counter-clockwise tangent direction of arc k at its point slot p. */
function arcTangentAt(v, k, p) {
  return [-(v[p + 1] - v[k.c + 1]), v[p] - v[k.c]];
}

// ---------------------------------------------------------------------------------------------------------------
// Small vector helpers on the value vector (slots) and on [x, y] pairs. All pure.

/** Pure function. @example xy([5, 6, 7], 1) // [6, 7] */
function xy(v, p) { return [v[p], v[p + 1]]; }
/** Pure function. Vector from point slot a to point slot b. @example dir([0, 0, 3, 4], 0, 2) // [3, 4] */
function dir(v, a, b) { return [v[b] - v[a], v[b + 1] - v[a + 1]]; }
/** Pure function. Midpoint of point slots a and b. @example mid([0, 0, 2, 4], 0, 2) // [1, 2] */
function mid(v, a, b) { return [(v[a] + v[b]) / 2, (v[a + 1] + v[b + 1]) / 2]; }
/** Pure function. @example norm([3, 4]) // 5 */
function norm(u) { return Math.hypot(u[0], u[1]); }
/** Pure function. Sine of the angle from u to w. @example unitCross([1, 0], [0, 2]) // 1 */
function unitCross(u, w) { return (u[0] * w[1] - u[1] * w[0]) / (norm(u) * norm(w)); }
/** Pure function. Cosine of the angle between u and w. @example unitDot([1, 0], [2, 0]) // 1 */
function unitDot(u, w) { return (u[0] * w[0] + u[1] * w[1]) / (norm(u) * norm(w)); }
/** Pure function. Signed angle from u to w in (-π, π]. @example vectorAngle([1, 0], [0, 1]) // 1.5707963267948966 */
function vectorAngle(u, w) { return Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]); }
/** Pure function. Angle wrapped into (-π, π]. @example wrapAngle(3 * Math.PI / 2) // -1.5707963267948966 */
function wrapAngle(a) { return a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI)); }

/**
 * Pure function. Signed distance from p to the infinite line through a and b (positive on the left of a→b).
 *
 * @example signedLineDistance([0, 2], [0, 0], [5, 0]) // 2
 */
function signedLineDistance(p, a, b) {
  const d = [b[0] - a[0], b[1] - a[1]];
  return (d[0] * (p[1] - a[1]) - d[1] * (p[0] - a[0])) / norm(d);
}

/** Pure function. Unsigned point-line distance. @example pointLineDistance([1, 3], [0, 0], [1, 0]) // 3 */
function pointLineDistance(p, a, b) { return Math.abs(signedLineDistance(p, a, b)); }

/**
 * Pure function. Signed angle (radians) from line a to line b, each given as [[x, y], [x, y]].
 *
 * @example lineAngle([[0, 0], [1, 0]], [[0, 0], [0, 1]]) // 1.5707963267948966
 */
function lineAngle(a, b) {
  return vectorAngle([a[1][0] - a[0][0], a[1][1] - a[0][1]], [b[1][0] - b[0][0], b[1][1] - b[0][1]]);
}

/**
 * Pure function. planegcs start/end angles of an arc CCW from s to e around c, with end > start (end - start in
 * (0, 2π]) so planegcs keeps the same side of the circle.
 *
 * @example arcAngles([0, 0], [1, 0], [0, 1]) // [0, 1.5707963267948966]
 * @example arcAngles([0, 0], [0, 1], [1, 0]) // [1.5707963267948966, 6.283185307179586]
 */
function arcAngles(c, s, e) {
  const a0 = Math.atan2(s[1] - c[1], s[0] - c[0]);
  let a1 = Math.atan2(e[1] - c[1], e[0] - c[0]);
  while (a1 <= a0) a1 += 2 * Math.PI;
  return [a0, a1];
}

/**
 * Pure function. Size of the sketch for tolerances: diagonal of the bounding box of points and circle extents, ≥ 1 mm.
 *
 * @example sketchScale(Float64Array.from([0, 0, 1, 0, 0, 1, 0, 0, 30, 40]), new Map()) // 50
 */
function sketchScale(values, radiusSlot) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const radii = new Set(radiusSlot.values());
  let i = 0;
  while (i < values.length) {
    if (radii.has(i)) { i++; continue; }
    minX = Math.min(minX, values[i]); maxX = Math.max(maxX, values[i]);
    minY = Math.min(minY, values[i + 1]); maxY = Math.max(maxY, values[i + 1]);
    i += 2;
  }
  let size = Math.hypot(maxX - minX, maxY - minY);
  for (const r of radii) size = Math.max(size, 2 * Math.abs(values[r]));
  return Math.max(1, size);
}

// ---------------------------------------------------------------------------------------------------------------
// Results

/**
 * Command (copies the solution into the shared planegcs instance's primitives, then writes it into `values`).
 *
 * @param {Object} system - From compileSketch
 * @param {Float64Array} values - Updated in place
 * @returns {[number, number][]} [slot, previous value] pairs, to undo the write
 */
function readSolution(system, values) {
  gcs.apply_solution();
  const saved = [];
  const write = (slot, value) => { saved.push([slot, values[slot]]); values[slot] = value; };
  for (const p of gcs.sketch_index.get_primitives()) {
    if (!p.id.startsWith("g:")) continue;
    const id = p.id.slice(2);
    if (p.type === "point" && !p.fixed && system.pointSlot.has(id)) {
      const i = system.pointSlot.get(id);
      write(i, p.x);
      write(i + 1, p.y);
    } else if ((p.type === "circle" || p.type === "arc") && system.radiusSlot.has(id)) {
      write(system.radiusSlot.get(id), p.radius);
    }
  }
  return saved;
}

/** Pure function. "c:k12#0" → "k12" (our constraint id of a planegcs constraint id). @example constraintOf("c:k12#0") // "k12" */
function constraintOf(id) {
  return id.slice(2, id.lastIndexOf("#"));
}

/** Pure function. New entity list with values from the vector (points x/y, circles/arcs r). */
function writeEntities(entities, system, values) {
  return entities.map(e => {
    if (e.type === "point") { const i = system.pointSlot.get(e.id); return {...e, x: values[i], y: values[i + 1]}; }
    if (e.type === "circle" || e.type === "arc") return {...e, r: values[system.radiusSlot.get(e.id)]};
    return e;
  });
}

/** Pure function. Ids of entities with at least one free slot (their own, or one of their points'). */
function freeEntities(entities, system, freeSlots) {
  const pointFree = id => { const i = system.pointSlot.get(id); return freeSlots.has(i) || freeSlots.has(i + 1); };
  const free = new Set();
  for (const e of entities) {
    const isFree =
      e.type === "point" ? pointFree(e.id) :
      e.type === "line" ? pointFree(e.p1) || pointFree(e.p2) :
      e.type === "circle" ? pointFree(e.c) || freeSlots.has(system.radiusSlot.get(e.id)) :
      e.type === "arc" ? [e.c, e.s, e.e].some(pointFree) || freeSlots.has(system.radiusSlot.get(e.id)) :
      e.type === "spline" ? e.pts.some(pointFree) : false;
    if (isFree) free.add(e.id);
  }
  return free;
}

// ---------------------------------------------------------------------------------------------------------------
// Degrees of freedom

/**
 * Pure function. Rank of the residual Jacobian at `values` and the unknown slots that can still move.
 * Jacobian rows by central finite differences over each row's own dependencies (sparse), scaled to unit length,
 * then sparse Gaussian elimination with partial pivoting to reduced row echelon form. A slot is free when it is not
 * a pivot column, or its pivot row still has a coefficient on a non-pivot column (it moves in some null-space
 * direction).
 *
 * @param {{deps: number[], f: Function}[]} rows
 * @param {Float64Array} values
 * @param {number[]} unknown - Unknown slots
 * @param {number} scale - Sketch size, for the finite-difference step
 * @returns {{rank: number, freeSlots: Set<number>}}
 *
 * @example
 *   // One point (slots 0, 1) with x fixed by a row: rank 1, only y (slot 1) free.
 *   nullSpaceAnalysis([{deps: [0], f: v => v[0] - 2}], Float64Array.from([2, 5]), [0, 1], 1) // {rank: 1, freeSlots: Set {1}}
 */
function nullSpaceAnalysis(rows, values, unknown, scale) {
  const isUnknown = new Set(unknown);
  const h = FD_STEP * scale;
  const work = Float64Array.from(values);
  const pivots = [];  // [{col, row: Map<col, coef>}] in insertion order
  const pivotOf = new Map();  // col → index in pivots

  for (const r of rows) {
    let row = new Map();
    for (const slot of new Set(r.deps)) {
      if (!isUnknown.has(slot)) continue;
      work[slot] = values[slot] + h; const up = r.f(work);
      work[slot] = values[slot] - h; const down = r.f(work);
      work[slot] = values[slot];
      const d = (up - down) / (2 * h);
      if (d !== 0 && Number.isFinite(d)) row.set(slot, d);
    }
    normalizeRow(row);
    eliminate(row, pivots, pivotOf);
    let best = 0, col = -1;
    for (const [k, x] of row) if (Math.abs(x) > best) { best = Math.abs(x); col = k; }
    if (best < RANK_TOL) continue;
    const p = row.get(col);
    for (const [k, x] of row) row.set(k, x / p);
    pivotOf.set(col, pivots.length);
    pivots.push({col, row});
  }

  // Back substitution to reduced row echelon form: later pivot rows only hold their own pivot among pivot columns.
  for (let i = pivots.length - 1; i >= 0; i--) {
    const {col, row} = pivots[i];
    for (const [k, x] of [...row]) {
      if (k === col || !pivotOf.has(k) || x === 0) continue;
      const other = pivots[pivotOf.get(k)].row;
      for (const [k2, y] of other) row.set(k2, (row.get(k2) ?? 0) - x * y);
      row.delete(k);
    }
  }

  const freeSlots = new Set();
  for (const slot of unknown) {
    const i = pivotOf.get(slot);
    if (i === undefined) { freeSlots.add(slot); continue; }
    for (const [k, x] of pivots[i].row) {
      if (k !== slot && !pivotOf.has(k) && Math.abs(x) > FREE_TOL) { freeSlots.add(slot); break; }
    }
  }
  return {rank: pivots.length, freeSlots};
}

/** Pure function (mutates only its argument). Scales a sparse row to unit Euclidean length (empty rows stay empty). */
function normalizeRow(row) {
  let sum = 0;
  for (const x of row.values()) sum += x * x;
  const len = Math.sqrt(sum);
  if (len > 0) for (const [k, x] of row) row.set(k, x / len);
}

/**
 * Pure function (mutates only `row`). Eliminates every existing pivot column from a sparse row, in pivot insertion
 * order (a pivot row holds only columns that were not pivots when it was added, so one pass in that order suffices).
 */
function eliminate(row, pivots, pivotOf) {
  for (;;) {
    let first = Infinity;
    for (const k of row.keys()) { const i = pivotOf.get(k); if (i !== undefined && i < first) first = i; }
    if (first === Infinity) return;
    const {col, row: p} = pivots[first];
    const x = row.get(col);
    for (const [k, y] of p) {
      const next = (row.get(k) ?? 0) - x * y;
      if (Math.abs(next) < Number.EPSILON) row.delete(k); else row.set(k, next);
    }
    row.delete(col);
  }
}
