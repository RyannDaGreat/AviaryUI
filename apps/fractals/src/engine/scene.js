/**
 * The scene: everything that defines one picture. Plain JSON, so files, bookmarks and keyframes can store it.
 * `n` holds every plain number that can be animated; `pa` and `pb` hold the formula parameters.
 * Camera positions are doubles. Slider ranges are only slider travel: typed values may go past them.
 */
import {FORMULAS, defaultParams, packParams, TRAP_PRESETS} from "./formulas.js";
import {PALETTES, LIGHTING} from "./presets.js";
import {FIELDS, SLOT_COUNT, PARAM_SLOT_A, PARAM_SLOT_B, setField} from "./layout.js";
import {basis, normalizeQuat, lookAt} from "./camera.js";

export const SCENE_VERSION = 1;

/** Slider definitions for the plain numbers in scene.n. group names the panel section. */
export const NUMBER_DEFS = Object.freeze({
  iterations: {label: "Iterations", group: "fractal", min: 1, max: 40, step: 1, def: 10},
  bailout: {label: "Bailout radius", group: "fractal", min: 1, max: 1000, step: 0.1, def: 16, log: true},
  hybridBlock: {label: "Steps per turn (N)", group: "fractal", min: 1, max: 10, step: 1, def: 2},
  juliaX: {label: "Julia c X", group: "fractal", min: -2, max: 2, step: 0.001, def: 0.3},
  juliaY: {label: "Julia c Y", group: "fractal", min: -2, max: 2, step: 0.001, def: 0.2},
  juliaZ: {label: "Julia c Z", group: "fractal", min: -2, max: 2, step: 0.001, def: 0.1},
  rotX: {label: "Turn per step X", group: "fractal", min: -3.1416, max: 3.1416, step: 0.001, def: 0},
  rotY: {label: "Turn per step Y", group: "fractal", min: -3.1416, max: 3.1416, step: 0.001, def: 0},
  rotZ: {label: "Turn per step Z", group: "fractal", min: -3.1416, max: 3.1416, step: 0.001, def: 0},
  colorScale: {label: "Colour scale", group: "colour", min: 0, max: 8, step: 0.01, def: 0.7},
  colorOffset: {label: "Colour offset", group: "colour", min: -2, max: 2, step: 0.001, def: 0},
  sunAz: {label: "Sun azimuth", group: "light", min: 0, max: 360, step: 0.1, def: 35, unit: "°"},
  sunEl: {label: "Sun elevation", group: "light", min: -10, max: 90, step: 0.1, def: 48, unit: "°"},
  sunPower: {label: "Sun power", group: "light", min: 0, max: 8, step: 0.01, def: 2.6},
  shadowSoft: {label: "Shadow sharpness", group: "light", min: 1, max: 40, step: 0.1, def: 7},
  ambient: {label: "Sky light", group: "light", min: 0, max: 3, step: 0.01, def: 0.75},
  aoStrength: {label: "Occlusion", group: "light", min: 0, max: 4, step: 0.01, def: 1.5},
  aoDist: {label: "Occlusion reach", group: "light", min: 0.005, max: 0.5, step: 0.001, def: 0.06, log: true},
  specular: {label: "Specular", group: "light", min: 0, max: 2, step: 0.01, def: 0.5},
  shininess: {label: "Shininess", group: "light", min: 1, max: 200, step: 1, def: 40, log: true},
  rim: {label: "Sky reflection", group: "light", min: 0, max: 2, step: 0.01, def: 0.35},
  fogDensity: {label: "Fog density", group: "light", min: 0, max: 2, step: 0.001, def: 0.05},
  glowStrength: {label: "Glow", group: "light", min: 0, max: 3, step: 0.01, def: 0.15},
  glowWidth: {label: "Glow width", group: "light", min: 0.002, max: 0.2, step: 0.001, def: 0.02, log: true},
  exposure: {label: "Exposure", group: "light", min: 0.1, max: 4, step: 0.01, def: 1.05, log: true},
  contrast: {label: "Contrast", group: "light", min: 0.5, max: 1.8, step: 0.01, def: 1.05},
  saturation: {label: "Saturation", group: "light", min: 0, max: 2, step: 0.01, def: 1.05},
  vignette: {label: "Vignette", group: "light", min: 0, max: 2, step: 0.01, def: 0.35},
  fov: {label: "Field of view", group: "camera", min: 5, max: 140, step: 0.1, def: 50, unit: "°"},
  aperture: {label: "Aperture", group: "camera", min: 0, max: 1, step: 0.001, def: 0},
  focus: {label: "Focus distance", group: "camera", min: 0.0001, max: 20, step: 0.001, def: 3, log: true},
});

/** Colour fields: [key, label]. Values are hex text. */
export const COLOR_FIELDS = Object.freeze([
  ["sun", "Sun colour"], ["skyTop", "Sky top"], ["skyHorizon", "Horizon"], ["fog", "Fog colour"], ["glow", "Glow colour"],
]);

/**
 * Pure function. A fresh default scene.
 *
 * @param {string} [type] - Formula key for formula A
 * @returns {object}
 *
 * @example defaultScene().a // "mandelbulb"
 * @example defaultScene("menger").n.iterations // 6
 */
export function defaultScene(type = "mandelbulb") {
  const n = Object.fromEntries(Object.entries(NUMBER_DEFS).map(([key, def]) => [key, def.def]));
  const scene = {
    version: SCENE_VERSION, name: "Untitled",
    a: type, b: "mandelbox", pa: defaultParams(type), pb: defaultParams("mandelbox"),
    hybridMode: 0, deMode: 0, juliaOn: false,
    palette: "ember", trap: "mix", lighting: "studio",
    colors: {...LIGHTING.studio.colors},
    n: {...n, ...LIGHTING.studio.n},
    camera: {pos: [0, 0, 4], quat: [0, 0, 0, 1], mode: "orbit", pivot: 4},
  };
  scene.n.iterations = FORMULAS[type].iterations;
  return scene;
}

/**
 * Pure function. Switches the formula in slot "a" or "b" and resets that slot's parameters (and iterations for "a").
 *
 * @param {object} scene - Scene to copy
 * @param {"a"|"b"} slot - Which formula slot
 * @param {string} type - Formula key
 * @returns {object} new scene
 *
 * @example setFormula(defaultScene(), "a", "menger").pa.scale // 3
 */
export function setFormula(scene, slot, type) {
  const next = structuredClone(scene);
  next[slot] = type;
  next[slot === "a" ? "pa" : "pb"] = defaultParams(type);
  if (slot === "a") next.n.iterations = FORMULAS[type].iterations;
  return next;
}

/**
 * Pure function. Every animatable number of a scene in one flat object: scene.n, then "a.key" and "b.key" for the
 * formula parameters.
 *
 * @param {object} scene
 * @returns {Object<string, number>}
 *
 * @example snapshotNumbers(defaultScene())["a.power"] // 8
 */
export function snapshotNumbers(scene) {
  const out = {...scene.n};
  for (const [key, value] of Object.entries(scene.pa)) out[`a.${key}`] = value;
  for (const [key, value] of Object.entries(scene.pb)) out[`b.${key}`] = value;
  return out;
}

/**
 * Pure function. Writes a flat snapshot back into a copy of the scene. Keys that do not belong to the scene's
 * current formulas are ignored, so a keyframe made with another formula cannot add stray numbers.
 *
 * @param {object} scene
 * @param {Object<string, number>} numbers - Flat snapshot from snapshotNumbers
 * @returns {object} new scene
 *
 * @example applyNumbers(defaultScene(), {"a.power": 3}).pa.power // 3
 */
export function applyNumbers(scene, numbers) {
  const next = structuredClone(scene);
  for (const [key, value] of Object.entries(numbers)) {
    if (key.startsWith("a.")) { if (key.slice(2) in next.pa) next.pa[key.slice(2)] = value; }
    else if (key.startsWith("b.")) { if (key.slice(2) in next.pb) next.pb[key.slice(2)] = value; }
    else if (key in next.n) next.n[key] = value;
  }
  return next;
}

/**
 * Pure function. Hex colour text to linear-light RGB in 0..1.
 *
 * @param {string} hex - "#rrggbb"
 * @returns {number[]}
 *
 * @example hexToLinear("#ffffff") // [1, 1, 1]
 * @example hexToLinear("#000000") // [0, 0, 0]
 */
export function hexToLinear(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255].map(v => Math.pow(v / 255, 2.2));
}

/**
 * Pure function. Direction towards the sun from azimuth and elevation in degrees (+Y is up).
 *
 * @param {number} az - Degrees about the up axis
 * @param {number} el - Degrees above the horizon
 * @returns {number[]} unit [x, y, z]
 *
 * @example sunDirection(0, 90).map(v => +v.toFixed(3)) // [0, 1, 0]
 */
export function sunDirection(az, el) {
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}

/**
 * Pure function. Rotation matrix columns for the per-step turn (Z, then Y, then X), as three vec3.
 *
 * @param {number} x - Radians about X
 * @param {number} y - Radians about Y
 * @param {number} z - Radians about Z
 * @returns {number[][]} three columns [c0, c1, c2]
 *
 * @example turnColumns(0, 0, 0) // [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
 */
export function turnColumns(x, y, z) {
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(x), Math.cos(x), Math.sin(y), Math.cos(y), Math.sin(z), Math.cos(z)];
  // R = Rx * Ry * Rz, written out; columns are the images of the unit axes.
  return [
    [cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz],
    [-cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz],
    [sy, -sx * cy, cx * cy],
  ];
}

/**
 * Query. Packs a scene into the uniform buffer both shader backends read.
 *
 * @param {object} scene - The scene
 * @param {object} view - {width, height: size of the image this pass renders; tileX, tileY: pixel offset of the tile in it;
 *   sample: 0-based sample number (0 means unjittered); seed; mode: 0 render, 1 probe; probe: [x, y] pixel for the probe;
 *   fast: true while moving; settings: {maxSteps, shadowSteps, aoSteps, detail, stepScale, maxDist}; focus: focus distance override}
 * @param {Float32Array} [out] - Buffer to fill (SLOT_COUNT * 4 floats)
 * @returns {Float32Array}
 */
export function packUniforms(scene, view, out = new Float32Array(SLOT_COUNT * 4)) {
  const {n} = scene, s = view.settings;
  const {right, up, fwd} = basis(normalizeQuat(scene.camera.quat));
  const tanHalf = Math.tan(n.fov * Math.PI / 360);
  const focus = view.focus ?? n.focus;
  const set = (name, value) => setField(out, name, value);
  const type = FORMULAS[scene.a];
  const sun = hexToLinear(scene.colors.sun).map(v => v * n.sunPower);
  const trap = TRAP_PRESETS.find(preset => preset.value === scene.trap) ?? TRAP_PRESETS[0];
  const palette = PALETTES[scene.palette];
  const [c0, c1, c2] = turnColumns(n.rotX, n.rotY, n.rotZ);

  set("camPos", scene.camera.pos); set("tanHalf", tanHalf);
  set("camRight", right); set("lens", n.aperture * focus * LENS_PER_APERTURE);
  set("camUp", up); set("focus", focus);
  set("camFwd", fwd); set("pixelAngle", 2 * tanHalf / view.height);
  set("res", [view.width, view.height]); set("tileOff", [view.tileX ?? 0, view.tileY ?? 0]);
  set("sampleIndex", view.sample); set("seed", view.seed ?? 0); set("mode", view.mode ?? 0); set("maxSteps", s.maxSteps);
  set("formulaA", FORMULAS[scene.a].id); set("formulaB", FORMULAS[scene.b].id);
  set("hybridMode", scene.hybridMode); set("hybridBlock", n.hybridBlock);
  set("iterations", n.iterations); set("bailout", n.bailout); set("deMode", scene.deMode); set("juliaOn", scene.juliaOn ? 1 : 0);
  set("juliaC", [n.juliaX, n.juliaY, n.juliaZ]); set("boundRadius", type.boundRadius);
  set("rotC0", c0); set("detail", s.detail);
  set("rotC1", c1); set("stepScale", s.stepScale);
  set("rotC2", c2); set("maxDist", s.maxDist);
  out.set(packParams(scene.a, scene.pa), PARAM_SLOT_A * 4);
  out.set(packParams(scene.b, scene.pb), PARAM_SLOT_B * 4);
  set("sunDir", sunDirection(n.sunAz, n.sunEl)); set("shadowK", n.shadowSoft);
  set("sunColor", sun); set("shadowSteps", s.shadowSteps);
  set("skyTop", hexToLinear(scene.colors.skyTop)); set("aoStrength", n.aoStrength);
  set("skyHorizon", hexToLinear(scene.colors.skyHorizon)); set("aoDist", n.aoDist);
  set("fogColor", hexToLinear(scene.colors.fog)); set("fogDensity", n.fogDensity);
  set("glowColor", hexToLinear(scene.colors.glow)); set("glowStrength", n.glowStrength);
  set("palA", palette.a); set("colorScale", n.colorScale);
  set("palB", palette.b); set("colorOffset", n.colorOffset);
  set("palC", palette.c); set("iterWeight", trap.iter);
  set("palD", palette.d); set("glowWidth", n.glowWidth);
  set("trapW", trap.weights);
  set("ambient", n.ambient); set("specular", n.specular); set("shininess", n.shininess); set("rim", n.rim);
  set("exposure", n.exposure); set("contrast", n.contrast); set("saturation", n.saturation); set("vignette", n.vignette);
  set("probeXY", view.probe ?? [0, 0]); set("fast", view.fast ? 1 : 0); set("aoSteps", s.aoSteps);
  return out;
}

/** Lens radius as a fraction of the focus distance at aperture 1: about a wide-open portrait lens. */
export const LENS_PER_APERTURE = 0.05;

/**
 * Pure function. A camera looking at the origin from `distance` along a direction.
 *
 * @param {number[]} direction - Direction from the origin to the camera
 * @param {number} distance - Distance from the origin
 * @returns {{pos: number[], quat: number[], mode: string, pivot: number}}
 *
 * @example cameraFacingOrigin([0, 0, 1], 4).pos // [0, 0, 4]
 */
export function cameraFacingOrigin(direction, distance) {
  const len = Math.hypot(...direction);
  const pos = direction.map(v => v / len * distance);
  return {pos, quat: lookAt(pos, [0, 0, 0]), mode: "orbit", pivot: distance};
}

