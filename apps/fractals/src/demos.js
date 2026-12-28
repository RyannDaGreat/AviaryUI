/**
 * Built-in demos: hand-picked views across the fractal kinds, and one animated fly-through.
 * A view is described by a formula, parameter overrides, a palette, a lighting preset and a camera given as a
 * position and a target; `buildScene` turns that into a complete scene.
 */
import {defaultScene} from "./engine/scene.js";
import {defaultParams} from "./engine/formulas.js";
import {LIGHTING} from "./engine/presets.js";
import {lookAt, sub} from "./engine/camera.js";

/**
 * Pure function. A complete scene from a short description.
 *
 * @param {object} view - {name, a, b?, pa?, pb?, n?, hybridMode?, deMode?, juliaOn?, palette, trap?, lighting, eye, target, mode?}
 * @returns {object} scene
 *
 * @example buildScene({name: "x", a: "menger", palette: "gold", lighting: "studio", eye: [0, 0, 4], target: [0, 0, 0]}).camera.pos // [0, 0, 4]
 */
export function buildScene(view) {
  const scene = defaultScene(view.a);
  const light = LIGHTING[view.lighting];
  Object.assign(scene.n, light.n, view.n ?? {});
  scene.colors = {...light.colors, ...(view.colors ?? {})};
  scene.lighting = view.lighting;
  scene.name = view.name;
  scene.pa = {...defaultParams(view.a), ...(view.pa ?? {})};
  if (view.b) { scene.b = view.b; scene.pb = {...defaultParams(view.b), ...(view.pb ?? {})}; }
  Object.assign(scene, {palette: view.palette, trap: view.trap ?? "mix", hybridMode: view.hybridMode ?? 0, deMode: view.deMode ?? 0, juliaOn: view.juliaOn ?? false});
  const distance = Math.hypot(...sub(view.eye, view.target));
  scene.camera = {pos: [...view.eye], quat: lookAt(view.eye, view.target), mode: view.mode ?? "orbit", pivot: distance};
  return scene;
}

/** The demo views. `note` says in one plain line what to look at. */
export const DEMOS = [
  {id: "bulb", name: "Mandelbulb, power 8", note: "The classic. Zoom into a bulb on its surface.",
    view: {name: "Mandelbulb, power 8", a: "mandelbulb", palette: "ember", lighting: "cave", n: {colorScale: 1}, eye: [1.1, 0.9, 3.0], target: [0, 0, 0]}},
  {id: "menger", name: "Menger sponge", note: "A cube with holes cut at every scale.",
    view: {name: "Menger sponge", a: "menger", palette: "gold", lighting: "noon", n: {colorScale: 1.6}, eye: [2.6, 1.7, 3.2], target: [0, 0, 0]}},
  {id: "box", name: "Mandelbox", note: "Box and sphere folds.",
    view: {name: "Mandelbox", a: "mandelbox", palette: "ocean", lighting: "studio", n: {colorScale: 0.8, fogDensity: 0.004}, eye: [12, 8, 16], target: [0, 0, 0]}},
  {id: "tetra", name: "Sierpinski tetrahedron", note: "Four half-size copies, again and again.",
    view: {name: "Sierpinski tetrahedron", a: "sierpinski", palette: "candy", lighting: "overcast", eye: [2.4, 1.8, 3], target: [0, 0, 0]}},
  {id: "kifs", name: "Kaleidoscopic IFS", note: "Mirror folds and turns.",
    view: {name: "Kaleidoscopic IFS", a: "kifs", palette: "gold", lighting: "studio", n: {colorScale: 0.4}, eye: [3, 2, 3.5], target: [0, 0, 0]}},
  {id: "julia", name: "Julia quaternion", note: "A 3D slice of a 4D Julia set.",
    view: {name: "Julia quaternion", a: "julia", palette: "aurora", lighting: "neon", n: {colorScale: 0.9}, eye: [2.2, 1.2, 2.6], target: [0, 0, 0]}},
  {id: "apollo", name: "Apollonian gasket", note: "Spheres packed without gaps. The camera sits inside.",
    view: {name: "Apollonian gasket", a: "apollonian", palette: "aurora", lighting: "overcast", n: {colorScale: 1.6, exposure: 1.5}, eye: [2.8, 0.4, 2.2], target: [0, 0, 0]}},
  {id: "klein", name: "Kleinian (pseudo)", note: "Folds and inversions. Fly in with W.",
    view: {name: "Kleinian", a: "kleinian", palette: "gold", lighting: "noon", n: {colorScale: 1.6}, eye: [-0.5, 0.8, 2.2], target: [0, 0, 0]}},
  {id: "ship", name: "Burning Ship 3D", note: "Absolute values bend the bulb.",
    view: {name: "Burning Ship 3D", a: "burningship", palette: "gold", lighting: "cave", n: {colorScale: 0.8}, eye: [2, 1.4, 2.8], target: [0, 0, 0]}},
];
