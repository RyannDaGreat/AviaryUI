/**
 * The fog of the world: ONE function (`fogAmount`, GLSL) for every surface. The terrain, the creatures and the far land call it from shaders/lighting.js
 * (applyFog); everything that three.js draws with its own materials (props, drops, vehicles, flags, figures, signs) gets it through the fog chunks of
 * three.js, which `installSceneFog` replaces, so a lamp post, a boat and the grass beside it fade the same way: distance fog in the place's own scale, the
 * aerial haze, the valley mist, the cloud white-out, and the medium (water, lava).
 *
 * Custom shaders opt in with `withSceneFog(material)` (a ShaderMaterial that has its own program), and a material with its own `onBeforeCompile` calls
 * `bindFog(shader)` there. tests/fog_audit.mjs lists every material of the game that does neither.
 */
import * as THREE from "three";
import {CLOUD_FOG_DENSITY} from "../clouds/cells.js";
import {FOG_RISE} from "../alive/placefog.js";

/** Sky light share where the sky haze and the valley mist start and reach full strength: caves, rooms and the test facility have none. */
export const HAZE_SKY_FROM = 0.15, HAZE_SKY_TO = 0.6;
/** Aerial haze per block of distance, and the valley mist: per block of distance, per block above the mist level, and its strongest share. */
const HAZE_DENSITY = 0.0035, MIST_DENSITY = 0.02, MIST_FALLOFF = 0.09, MIST_MAX = 0.8;
/** The haze and the valley mist are tuned for the 2.1 view (fog end about 175 blocks); with a longer fog end (far view) it thins in proportion, so land 500 blocks away still shows by day and the near view looks as before. */
const HAZE_REACH = 175;
/** GLSL. The share of the haze and mist density kept at fog end `uFogFar`: all of it up to HAZE_REACH, thinner in proportion beyond (a 1500 block view is not under 20 times the mist of a 175 block one). */
const REACH_SCALE_GLSL = `min(1.0, ${HAZE_REACH.toFixed(1)} / uFogFar)`;

/** The renderer's uniforms that `fogAmount` reads (render.js `uniforms`). */
export const FOG_UNIFORM_NAMES = ["uFogNear", "uFogFar", "uUnder", "uFogDensity", "uMist", "uMistLevel", "uCloudFog", "uPlaceFog", "uFogFloor", "uEyeY"];

/** GLSL. The uniforms of `fogAmount`. */
export const FOG_UNIFORMS_GLSL = `
uniform float uFogNear, uFogFar, uUnder, uFogDensity, uMist, uMistLevel, uCloudFog;
uniform float uPlaceFog, uFogFloor, uEyeY; // place fog (alive/placefog.js): its scale, floor, and the eye height whose share uFogNear/uFogFar already hold
`;

/**
 * GLSL. `fogAmount(dist, py, open)`: how much of a point is fog, 0 (clear) .. 1 (all fog). dist: distance to the eye, py: the point's height, open: how
 * open the sky is over it (0 caves and rooms, 1 open air; haze and mist need open sky). Under water or lava the medium's own fog; in the air distance
 * fog in the place's scale, aerial haze, valley mist and the white-out inside a cloud of the cloud layer (clouds/layer.js). The Q define (quality)
 * switches the mist; a program without it (three.js materials) has the mist.
 */
export const FOG_AMOUNT_GLSL = `
float fogAmount(float dist, float py, float open) {
  if (uUnder > 0.5) return 1.0 - exp(-dist * uFogDensity);
  float placeAt = mix(uPlaceFog, 1.0, smoothstep(uFogFloor, uFogFloor + ${FOG_RISE.toFixed(1)}, min(py, uEyeY))); // place fog thins with height
  float placeEye = mix(uPlaceFog, 1.0, smoothstep(uFogFloor, uFogFloor + ${FOG_RISE.toFixed(1)}, uEyeY));
  float f = smoothstep(uFogNear, uFogFar, dist * placeEye / placeAt);
  f = 1.0 - (1.0 - f) * (1.0 - (1.0 - exp(-dist * ${HAZE_DENSITY.toFixed(4)} * ${REACH_SCALE_GLSL})) * open);
#if !defined(Q) || Q >= 1
  float mist = uMist * (1.0 - exp(-dist * ${MIST_DENSITY.toFixed(3)} * ${REACH_SCALE_GLSL})) * exp(-max(py - uMistLevel, 0.0) * ${MIST_FALLOFF.toFixed(3)}) * open;
  f = 1.0 - (1.0 - f) * (1.0 - ${MIST_MAX.toFixed(2)} * mist);
#endif
  return 1.0 - (1.0 - f) * (1.0 - uCloudFog * (1.0 - exp(-dist * ${CLOUD_FOG_DENSITY.toFixed(2)})));
}
`;

/** GLSL (fragment). The fog of a three.js material at its fragment: `fogF`, from the view-space position the vertex shader passed on (vFogView). */
const FOG_FACTOR_GLSL = `
  float fogF = fogAmount(length(vFogView), (cameraPosition + transpose(mat3(viewMatrix)) * vFogView).y, 1.0);`;

/** The three.js fog chunks, as the game wants them. Every one is empty unless the material has fog and the scene has fog (USE_FOG). */
const CHUNKS = {
  fog_pars_vertex: "#ifdef USE_FOG\nvarying vec3 vFogView;\n#endif",
  fog_vertex: "#ifdef USE_FOG\nvFogView = mvPosition.xyz;\n#endif",
  fog_pars_fragment: `#ifdef USE_FOG\nuniform vec3 fogColor;\nvarying vec3 vFogView;\n${FOG_UNIFORMS_GLSL}\n${FOG_AMOUNT_GLSL}\n#endif`,
  fog_fragment: `#ifdef USE_FOG\n${FOG_FACTOR_GLSL}\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogF);\n#endif`,
  /** For additive glow (it adds light, so fog takes it away instead of mixing in a colour). */
  fog_fade_fragment: `#ifdef USE_FOG\n${FOG_FACTOR_GLSL}\n  gl_FragColor.rgb *= 1.0 - fogF;\n#endif`,
};

/** The renderer's uniforms, once installed. */
let shared = null;

/**
 * Command. Binds the shared fog uniforms into a program that is being compiled (`shader.uniforms`). A material with its own `onBeforeCompile` calls this
 * first; every other material gets it from Material.prototype (installSceneFog).
 *
 * @param {{uniforms: Record<string, {value: any}>}} shader - the argument of onBeforeCompile
 */
export function bindFog(shader) {
  if (!shared) throw new Error("bindFog: installSceneFog has not run yet (render.js makes the renderer before any material compiles)");
  for (const name of FOG_UNIFORM_NAMES) shader.uniforms[name] = shared[name];
}

/**
 * Command. Replaces the fog chunks of three.js with the game's fog, and binds the fog uniforms into every material that compiles. Call once, before the
 * first render. Mutates THREE.ShaderChunk and THREE.Material.prototype (global to the page).
 *
 * @param {Record<string, {value: any}>} uniforms - the renderer's `uniforms`; it must hold FOG_UNIFORM_NAMES
 */
export function installSceneFog(uniforms) {
  for (const name of FOG_UNIFORM_NAMES) if (!uniforms[name]) throw new Error(`installSceneFog: the renderer has no uniform ${name}`);
  shared = uniforms;
  Object.assign(THREE.ShaderChunk, CHUNKS);
  THREE.Material.prototype.onBeforeCompile = bindFog;
}

/**
 * Pure function. A shader source with `head` at the top and `tail` before the closing brace of its last function (main).
 *
 * @example wrapMain("void main() { a(); }", "int h;", "b();") // "int h;\nvoid main() { a(); \nb();}" (the tail starts a line, so it may hold #include)
 */
export const wrapMain = (source, head, tail) => `${head}\n${source.slice(0, source.lastIndexOf("}"))}\n${tail}}`;

/**
 * Command. Gives a ShaderMaterial the scene fog: its vertex shader passes the view-space position on, its fragment shader ends with the fog (a colour mixed
 * in; for additive materials the colour is faded out instead). The fragment shader must write gl_FragColor (three.js makes it the output of a GLSL3
 * material too) and `main` must be the last function of both sources. Mutates the material.
 *
 * @param {THREE.ShaderMaterial} material
 * @returns {THREE.ShaderMaterial} the same material
 */
export function withSceneFog(material) {
  const fade = material.blending === THREE.AdditiveBlending;
  material.fog = true;
  material.uniforms = {...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...material.uniforms};
  // the view-space position from the clip-space one (a perspective camera): depth is w, x and y undo the projection scale
  material.vertexShader = wrapMain(material.vertexShader, "#include <fog_pars_vertex>",
    "  { vec4 mvPosition = vec4(gl_Position.x / projectionMatrix[0][0], gl_Position.y / projectionMatrix[1][1], -gl_Position.w, 1.0);\n#include <fog_vertex>\n  }\n");
  material.fragmentShader = wrapMain(material.fragmentShader, "#include <fog_pars_fragment>", `#include <${fade ? "fog_fade_fragment" : "fog_fragment"}>\n`);
  return material;
}
