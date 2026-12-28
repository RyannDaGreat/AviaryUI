/**
 * Fractal formula table: names, shader ids and the parameters shown as sliders.
 * The `id` is the number the shader switches on. A parameter's `index` is its slot inside the formula's
 * 16-float block (shader: P(base, index)). Index 15 is always the surface offset used by the linear distance estimate.
 */
import {PARAM_COUNT} from "./layout.js";

/** Index of the surface-offset parameter in every formula's block. */
export const BOUND_INDEX = PARAM_COUNT - 1;

const bound = (def, hint) => ({key: "bound", label: "Surface offset", index: BOUND_INDEX, min: -2, max: 4, step: 0.001, def, hint});

/** Formulas that can be mixed in a hybrid (they share the same iterate-and-scale state). */
export const FORMULAS = Object.freeze({
  mandelbulb: {
    id: 0, name: "Mandelbulb", icon: "mdi:flower-tulip-outline", hybrid: true, boundRadius: 1.9, iterations: 10,
    info: "Spherical power map. Raise the power for more lobes.",
    params: [
      {key: "power", label: "Power", index: 0, min: 1, max: 16, step: 0.01, def: 8},
      {key: "theta", label: "Theta twist", index: 1, min: -3.1416, max: 3.1416, step: 0.001, def: 0},
      {key: "phi", label: "Phi twist", index: 2, min: -3.1416, max: 3.1416, step: 0.001, def: 0},
    ],
  },
  mandelbox: {
    id: 1, name: "Mandelbox", icon: "mdi:cube-outline", hybrid: true, boundRadius: 7, iterations: 14,
    info: "Box folds and sphere folds with a scale.",
    params: [
      {key: "scale", label: "Scale", index: 0, min: -4, max: 5, step: 0.001, def: 2.3},
      {key: "foldLimit", label: "Box fold limit", index: 1, min: 0.2, max: 2, step: 0.001, def: 1},
      {key: "minRadius", label: "Sphere min radius", index: 2, min: 0, max: 1.5, step: 0.001, def: 0.5},
      {key: "fixedRadius", label: "Sphere fixed radius", index: 3, min: 0.1, max: 3, step: 0.001, def: 1},
      bound(0),
    ],
  },
  menger: {
    id: 2, name: "Menger sponge", icon: "mdi:grid", hybrid: true, boundRadius: 2, iterations: 6,
    info: "Cube with holes cut at every scale.",
    params: [
      {key: "scale", label: "Scale", index: 0, min: 1.2, max: 4, step: 0.001, def: 3},
      {key: "offsetX", label: "Offset X", index: 1, min: 0, max: 2, step: 0.001, def: 1},
      {key: "offsetY", label: "Offset Y", index: 2, min: 0, max: 2, step: 0.001, def: 1},
      {key: "offsetZ", label: "Offset Z", index: 3, min: 0, max: 2, step: 0.001, def: 1},
      bound(1),
    ],
  },
  sierpinski: {
    id: 3, name: "Sierpinski tetrahedron", icon: "mdi:pyramid", hybrid: true, boundRadius: 2.2, iterations: 9,
    info: "Four half-size copies of a tetrahedron, repeated.",
    params: [
      {key: "scale", label: "Scale", index: 0, min: 1.2, max: 4, step: 0.001, def: 2},
      {key: "offset", label: "Offset", index: 1, min: 0, max: 2.5, step: 0.001, def: 1},
      bound(0),
    ],
  },
  kifs: {
    id: 4, name: "Kaleidoscopic IFS", icon: "mdi:hexagon-multiple-outline", hybrid: true, boundRadius: 2.6, iterations: 9,
    info: "Mirror folds, a turn and a scale in every step.",
    params: [
      {key: "scale", label: "Scale", index: 0, min: 1.2, max: 4, step: 0.001, def: 2},
      {key: "offsetX", label: "Offset X", index: 1, min: 0, max: 2.5, step: 0.001, def: 1},
      {key: "offsetY", label: "Offset Y", index: 2, min: 0, max: 2.5, step: 0.001, def: 1},
      {key: "offsetZ", label: "Offset Z", index: 3, min: 0, max: 2.5, step: 0.001, def: 1},
      {key: "turnX", label: "Turn X", index: 4, min: -3.1416, max: 3.1416, step: 0.001, def: 0.3},
      {key: "turnY", label: "Turn Y", index: 5, min: -3.1416, max: 3.1416, step: 0.001, def: 0.2},
      {key: "turnZ", label: "Turn Z", index: 6, min: -3.1416, max: 3.1416, step: 0.001, def: 0.5},
      {key: "tetra", label: "Tetra fold mix", index: 7, min: 0, max: 1, step: 0.01, def: 0},
      bound(0.4),
    ],
  },
  burningship: {
    id: 5, name: "Burning Ship 3D", icon: "mdi:ferry", hybrid: true, boundRadius: 1.9, iterations: 10,
    info: "Absolute values before each power step.",
    params: [
      {key: "power", label: "Power", index: 0, min: 1, max: 16, step: 0.01, def: 4},
      {key: "flipX", label: "Absolute X", index: 1, min: 0, max: 1, step: 0.01, def: 1},
      {key: "flipY", label: "Absolute Y", index: 2, min: 0, max: 1, step: 0.01, def: 1},
      {key: "flipZ", label: "Absolute Z", index: 3, min: 0, max: 1, step: 0.01, def: 1},
      {key: "theta", label: "Theta twist", index: 4, min: -3.1416, max: 3.1416, step: 0.001, def: 0},
    ],
  },
  julia: {
    id: 6, name: "Julia quaternion", icon: "mdi:atom-variant", hybrid: false, boundRadius: 1.6, iterations: 10,
    info: "Quaternion z squared plus c, cut by a 3D slice.",
    params: [
      {key: "cx", label: "c real", index: 0, min: -1.5, max: 1.5, step: 0.001, def: -0.2},
      {key: "cy", label: "c i", index: 1, min: -1.5, max: 1.5, step: 0.001, def: 0.6},
      {key: "cz", label: "c j", index: 2, min: -1.5, max: 1.5, step: 0.001, def: 0.2},
      {key: "cw", label: "c k", index: 3, min: -1.5, max: 1.5, step: 0.001, def: 0.2},
      {key: "slice", label: "Slice position", index: 4, min: -1.5, max: 1.5, step: 0.001, def: 0},
    ],
  },
  apollonian: {
    id: 7, name: "Apollonian gasket", icon: "mdi:circle-multiple-outline", hybrid: false, boundRadius: 0, iterations: 8,
    info: "Sphere inversions that pack spheres without gaps.",
    params: [
      {key: "shrink", label: "Inversion scale", index: 0, min: 0.8, max: 1.6, step: 0.001, def: 1.2},
      {key: "shiftX", label: "Shift X", index: 1, min: -1, max: 1, step: 0.001, def: 0},
      {key: "shiftY", label: "Shift Y", index: 2, min: -1, max: 1, step: 0.001, def: 0},
      {key: "shiftZ", label: "Shift Z", index: 3, min: -1, max: 1, step: 0.001, def: 0},
      {key: "plane", label: "Plane offset", index: 4, min: -1, max: 1, step: 0.001, def: 0},
    ],
  },
  kleinian: {
    id: 8, name: "Kleinian (pseudo)", icon: "mdi:vector-circle-variant", hybrid: false, boundRadius: 0, iterations: 12,
    info: "Box folds and sphere inversions, cut by a torus-like shell.",
    params: [
      {key: "csizeX", label: "Box size X", index: 0, min: 0.3, max: 1.6, step: 0.0005, def: 0.92436},
      {key: "csizeY", label: "Box size Y", index: 1, min: 0.3, max: 1.6, step: 0.0005, def: 0.90756},
      {key: "csizeZ", label: "Box size Z", index: 2, min: 0.3, max: 1.6, step: 0.0005, def: 0.92436},
      {key: "inversion", label: "Inversion radius", index: 3, min: 0.2, max: 2.5, step: 0.001, def: 1},
      {key: "shiftX", label: "Shift X", index: 4, min: -1, max: 1, step: 0.001, def: 0},
      {key: "shiftY", label: "Shift Y", index: 5, min: -1, max: 1, step: 0.001, def: 0},
      {key: "shiftZ", label: "Shift Z", index: 6, min: -1, max: 1, step: 0.001, def: 0},
      {key: "shell", label: "Shell offset", index: 7, min: 0, max: 2, step: 0.001, def: 0.5},
    ],
  },
});

/** Keys of formulas that can sit in a hybrid slot. */
export const HYBRID_KEYS = Object.freeze(Object.keys(FORMULAS).filter(key => FORMULAS[key].hybrid));

/** Hybrid schedules: how the two formulas take turns across the iterations. */
export const HYBRID_MODES = Object.freeze([
  {value: 0, label: "Off (formula A only)"},
  {value: 1, label: "Alternate every N steps"},
  {value: 2, label: "A for N steps, then B"},
]);

/** Colour sources for the orbit trap: which trap measurements make the palette coordinate. */
export const TRAP_PRESETS = Object.freeze([
  {value: "mix", label: "Mixed traps", weights: [0.35, 0.35, 0.35, 0.8], iter: 0.1},
  {value: "radius", label: "Orbit radius", weights: [0, 0, 0, 1], iter: 0},
  {value: "x", label: "X plane trap", weights: [1, 0, 0, 0], iter: 0},
  {value: "y", label: "Y plane trap", weights: [0, 1, 0, 0], iter: 0},
  {value: "z", label: "Z plane trap", weights: [0, 0, 1, 0], iter: 0},
  {value: "iter", label: "Iteration count", weights: [0, 0, 0, 0], iter: 1},
  {value: "axes", label: "Axis traps", weights: [1, 1, 1, 0], iter: 0},
]);

/**
 * Pure function. Default parameter values of one formula, keyed by parameter key.
 *
 * @param {string} type - Key of FORMULAS
 * @returns {Object<string, number>}
 *
 * @example defaultParams("mandelbulb") // {power: 8, theta: 0, phi: 0}
 */
export function defaultParams(type) {
  return Object.fromEntries(FORMULAS[type].params.map(param => [param.key, param.def]));
}

/**
 * Pure function. Packs a formula's parameter values into its 16-float shader block.
 *
 * @param {string} type - Key of FORMULAS
 * @param {Object<string, number>} values - Parameter values by key; missing keys use the default
 * @returns {number[]} PARAM_COUNT floats
 *
 * @example packParams("mandelbulb", {power: 6}).slice(0, 3) // [6, 0, 0]
 * @example packParams("sierpinski", {})[15] // 0
 */
export function packParams(type, values) {
  const block = new Array(PARAM_COUNT).fill(0);
  for (const param of FORMULAS[type].params) block[param.index] = values[param.key] ?? param.def;
  return block;
}
