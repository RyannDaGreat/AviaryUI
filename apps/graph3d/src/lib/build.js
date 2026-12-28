/**
 * From a row (text, settings) and its descriptor to a render item for the view: evaluates ranges, samples the
 * expression into a mesh, tube, point set or arrow field, and picks the colour range. Implicit surfaces return a job for
 * the marching-cubes worker instead.
 */
import {compileScalar} from "./math/index.js";
import {surfaceMesh, gridLineSegments, curvePoints, tubeMesh, odeTrajectory, fieldArrows} from "./geometry/index.js";

const TUBE_FRACTION = 0.006;      // a tube's radius at thickness 1×, as a fraction of the box's mean side: thin but still lit
const TUBE_SIDES = 12;            // around a tube: round under the default lighting
const GRID_LINES_PER_SIDE = 16;   // iso-parameter lines drawn on a surface each way: reads as a grid without hiding the colour
const MAX_ODE_STEPS = 200000;     // an ODE is integrated on the main thread: more steps than this would freeze the page
const POINT_BASE_PX = 8;          // a point's diameter in CSS px at size 1×, so 1× reads as a clear dot (the scene takes pixels, the row setting is a multiple)
const MAX_SAMPLES = 100000;       // the same bound for curve samples
const MIN_SAMPLES = 2;            // a curve needs two samples: sample times step by (t1 - t0) / (n - 1)
const MIN_ODE_STEPS = 1;          // zero steps would be the start point alone, no trajectory

/**
 * Pure function. The bound names expressions may use (xmin … zmax, rmax) as numbers.
 *
 * @example boundsParams({x: [-5, 5], y: [-2, 3], z: [0, 1]}).rmax // 5
 * @example boundsParams({x: [-5, 5], y: [-2, 3], z: [0, 1]}).ymin // -2
 */
export function boundsParams(bounds) {
  return {xmin: bounds.x[0], xmax: bounds.x[1], ymin: bounds.y[0], ymax: bounds.y[1], zmin: bounds.z[0], zmax: bounds.z[1],
    rmax: Math.max(Math.abs(bounds.x[0]), Math.abs(bounds.x[1]), Math.abs(bounds.y[0]), Math.abs(bounds.y[1]))};
}

/**
 * Pure function. Parameter names referenced as P["name"] in compiled sources.
 *
 * @example usedParams(['Math.sin(P["a"]*x)+P["b_1"]', null]) // ["a", "b_1"]
 */
export function usedParams(sources) {
  const names = new Set();
  for (const src of sources) for (const match of (src ?? "").matchAll(/P\["([^"]+)"\]/g)) names.add(match[1]);
  return [...names];
}

/**
 * Near-pure function (compiles expressions with new Function). Evaluates a range or bound expression to a number.
 * Returns {value} or {error}.
 *
 * @example evalNumber("2pi", {}, []).value // 6.283185307179586
 * @example evalNumber("xmax + 1", {xmax: 5}, []).value // 6
 */
export function evalNumber(text, P, descs) {
  const compiled = compileScalar(String(text), [], descs);
  if (compiled.error) return {error: `${text}: ${compiled.error}`};
  const value = compiled.fn(P);
  return Number.isFinite(value) ? {value} : {error: `${text} is not a finite number`};
}

/**
 * Pure function. The low and high end of the finite values of an array, or null when there are none.
 *
 * @example finiteRange(new Float32Array([3, NaN, -1, 2])) // [-1, 3]
 * @example finiteRange(new Float32Array([NaN])) // null
 */
export function finiteRange(values) {
  let lo = Infinity, hi = -Infinity;
  for (const v of values) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return lo <= hi ? [lo, hi] : null;
}

/**
 * Pure function. The colour range for an item: height maps use the data's span inside the box, so a clipped surface
 * still spends the whole colormap on what is visible; other maps use the data span.
 *
 * @example colorRange(new Float32Array([-9, 0, 9]), [-5, 5], true) // [-5, 5]
 * @example colorRange(new Float32Array([1, 2]), null, false) // [1, 2]
 */
export function colorRange(values, zBounds, isHeight) {
  const range = finiteRange(values) ?? [0, 1];
  if (isHeight && zBounds) return [Math.max(range[0], zBounds[0]), Math.min(range[1], zBounds[1])];
  return range[0] === range[1] ? [range[0] - 1, range[1] + 1] : range;
}

/**
 * Near-pure function (compiles the colour expression). A colour function over a sample: (x, y, z, a, b, P) -> number,
 * or null for the default (height). `extra` names the sample's own parameters (u, v, θ, t …) after x, y, z.
 */
function colorFunction(text, extra, descs) {
  if (!text.trim()) return {fn: null};
  const names = extra.filter(name => !["x", "y", "z"].includes(name));
  const compiled = compileScalar(text, ["x", "y", "z", ...names], descs);
  if (compiled.error) return {error: `Colour: ${compiled.error}`};
  const slots = names.map(name => extra.indexOf(name));  // which of the sample's parameters each extra name reads
  const fn = (x, y, z, a, b, P) => compiled.fn(x, y, z, ...slots.map(slot => (slot === 0 ? a : b)), P);
  return {fn, src: compiled.src};
}

/**
 * Pure function. The tube radius in math units for a thickness multiple and a box.
 *
 * @example tubeRadius(1, {x: [-5, 5], y: [-5, 5], z: [-5, 5]}) // 0.06
 */
export function tubeRadius(multiple, bounds) {
  const mean = (bounds.x[1] - bounds.x[0] + bounds.y[1] - bounds.y[0] + bounds.z[1] - bounds.z[0]) / 3;
  return multiple * TUBE_FRACTION * mean;
}

/**
 * Near-pure function (compiles expressions). Per-point colour values for a polyline, from a colour expression in x, y, z, t
 * (t: the curve parameter or ODE time of each point).
 */
function pointValues(points, times, colorText, P, descs) {
  const compiled = compileScalar(colorText, ["x", "y", "z", "t"], descs);
  if (compiled.error) return {error: `Colour: ${compiled.error}`};
  const values = new Float32Array(times.length);
  for (let i = 0; i < times.length; i++) values[i] = compiled.fn(points[3 * i], points[3 * i + 1], points[3 * i + 2], times[i], P);
  return {values, src: compiled.src};
}

/**
 * Near-pure function (compiles expressions). A tube item from a polyline and the time of each point, coloured by time or
 * by the row's colour expression.
 */
function tubeItem(points, times, row, P, descs, bounds) {
  const s = row.settings;
  const colored = s.colorExpr.trim() ? pointValues(points, times, s.colorExpr, P, descs) : {values: times};
  if (colored.error) return {error: colored.error};
  const tube = tubeMesh(points, {radius: tubeRadius(s.radius, bounds), radialSegments: TUBE_SIDES, closed: false});
  const values = new Float32Array(tube.pointIndex.length);
  for (let i = 0; i < values.length; i++) values[i] = colored.values[tube.pointIndex[i]];
  return {item: {type: "mesh", mesh: {...tube, values}, valueRange: colorRange(colored.values, null, false), style: {shading: "smooth"}}};
}

/**
 * Near-pure function (samples compiled expressions). The render item for one row, or {job} for the implicit worker,
 * or {error}, or {} for rows that draw nothing (sliders, definitions, empty rows).
 *
 * @param {object} row - Document row
 * @param {object} desc - Its descriptor
 * @param {object} P - Parameter values (sliders, definitions, bounds names)
 * @param {object} bounds - {x, y, z} ranges
 * @param {object[]} descs - All descriptors (for compiling colour and range expressions)
 * @returns {{item?: object, job?: object, error?: string}}
 */
export function buildItem(row, desc, P, bounds, descs) {
  const s = row.settings;
  const base = {id: row.id, visible: !row.hidden, color: row.color, opacity: s.opacity, colorMode: s.colorMode, colormap: s.colormap};
  const contours = {on: s.contours, count: s.contourCount, project: s.project};
  if (desc.kind === "surface") {
    const ranges = (s.ranges ?? desc.ranges).map(pair => pair.map(text => evalNumber(text, P, descs)));
    const bad = ranges.flat().find(r => r.error);
    if (bad) return {error: bad.error};
    const color = colorFunction(s.colorExpr, desc.params, descs);
    if (color.error) return {error: color.error};
    const n = s.resolution;
    const mesh = surfaceMesh({fn: desc.fn, P, uRange: ranges[0].map(r => r.value), vRange: ranges[1].map(r => r.value), nu: n, nv: n, colorFn: color.fn, bounds});
    const gridLines = s.gridLines ? gridLineSegments(mesh, GRID_LINES_PER_SIDE) : null;
    return {item: {...base, type: "mesh", mesh, valueRange: colorRange(mesh.values, bounds.z, !color.fn), style: {gridLines, contours, shading: "smooth"}}};
  }
  if (desc.kind === "implicit") {
    const color = s.colorExpr.trim() ? compileScalar(s.colorExpr, ["x", "y", "z"], descs) : {src: null};
    if (color.error) return {error: `Colour: ${color.error}`};
    return {job: {src: desc.src, P, bounds, res: [s.implicitRes, s.implicitRes, s.implicitRes], colorSrc: color.src}, base: {...base, style: {contours, shading: "smooth"}}, isHeight: !color.src};
  }
  if (desc.kind === "curve") {
    const range = (s.ranges?.[0] ?? desc.range).map(text => evalNumber(text, P, descs));
    const bad = range.find(r => r.error);
    if (bad) return {error: bad.error};
    const n = Math.min(Math.max(MIN_SAMPLES, Math.round(s.samples)), MAX_SAMPLES);
    const [t0, t1] = range.map(r => r.value);
    const points = curvePoints({fn: desc.fn, P, tRange: [t0, t1], n});
    const times = Float32Array.from({length: n}, (_, i) => t0 + (t1 - t0) * i / (n - 1));
    const built = tubeItem(points, times, row, P, descs, bounds);
    return built.error ? built : {item: {...base, ...built.item, opacity: 1}};
  }
  if (desc.kind === "ode") {
    const start = s.start.map(text => evalNumber(text, P, descs)), dt = evalNumber(s.dt, P, descs);
    const bad = [...start, dt].find(r => r.error);
    if (bad) return {error: bad.error};
    const steps = Math.min(Math.max(MIN_ODE_STEPS, Math.round(s.steps)), MAX_ODE_STEPS);
    const points = odeTrajectory({fn: desc.fn, P, start: start.map(r => r.value), t0: 0, dt: dt.value, steps});
    const times = Float32Array.from({length: points.length / 3}, (_, i) => i * dt.value);
    const built = tubeItem(points, times, row, P, descs, bounds);
    return built.error ? built : {item: {...base, ...built.item, opacity: 1}};
  }
  if (desc.kind === "point" || desc.kind === "points") {
    let points;
    if (desc.kind === "point") { const out = [0, 0, 0]; desc.fn(P, out); points = Float32Array.from(out); }
    else points = Float32Array.from(desc.fn(P));
    return {item: {...base, type: "points", points, opacity: 1, colorMode: "solid", style: {size: s.pointSize * POINT_BASE_PX, connect: s.connect}}};
  }
  if (desc.kind === "field") {
    const arrows = fieldArrows({fn: desc.fn, P, bounds, n: s.density});
    const valueRange = [0, arrows.maxMagnitude || 1];
    return {item: {...base, type: "arrows", arrows, opacity: 1, valueRange, style: {}}};
  }
  return {};
}

const SAMPLE_VARS = ["x", "y", "z", "u", "v", "t", "θ", "φ"];  // every name a colour expression may read from a sample

/**
 * Near-pure function (compiles the row's side expressions). A string that changes whenever the geometry of a row would
 * change: its text, the settings that shape it, the parameter values it and its side expressions (colour, ranges, start
 * point) read, and the box. Colour, opacity and visibility are not in it: they restyle without a rebuild.
 *
 * @example geometryKey({text: "z=a", settings: {resolution: 64, colorExpr: "", start: [], dt: "1"}}, {kind: "surface", surface: {src: 'return P["a"]'}}, {a: 1}, {x: [0, 1]}, [])
 * // '["z=a",{"resolution":64,"colorExpr":"","start":[],"dt":"1"},[1],{"x":[0,1]}]'
 */
export function geometryKey(row, desc, P, bounds, descs) {
  const {color, opacity, colormap, ...shape} = row.settings;
  const side = [shape.colorExpr, ...(shape.ranges ?? []).flat(), ...(desc.kind === "ode" ? [...shape.start, shape.dt] : [])].filter(text => String(text).trim());
  const sources = [desc.src, ...side.map(text => compileScalar(String(text), SAMPLE_VARS, descs).src)];
  return JSON.stringify([row.text, shape, usedParams(sources).sort().map(name => P[name]), bounds]);
}
