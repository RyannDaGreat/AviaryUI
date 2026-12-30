/**
 * Metal on unlit parts. Armour, tools in the hand and the vehicles of the Ages are MeshBasicMaterial boxes with baked shade, not the lit creature material
 * (shaders/mob.js), so they get the same material path (shaders/material.js materialSpecular) through a patch of the basic shader: a Schlick fresnel
 * reflection of the sky and ground (a mirror keeps the horizon sharp), and the sun's highlight, scaled by one uniform per material, `uMetalMat`:
 *   x: smoothness 0..1 (0 = matt: the shader adds nothing and costs one compare), y: mirror 0..1, z: how much light there is 0..1 (the owner scales it
 *   with the same light that tints the part, so a metal glows no brighter than its surroundings at night).
 * Tier 1 only (the sky and the sun): these parts are small and move, and a screen-space march per pixel on a held tool is not worth its cost.
 */
import {NOISE_GLSL, SKY_GLSL} from "./common.js";
import {MATERIAL_GLSL} from "./material.js";
import {FRAME_GLSL} from "./frame.js"; // RENDER ORIGIN: vMetalW is a frame position (origin.js)
import {sharedUniforms} from "./mob.js";
import {bindFog} from "./fog.js";
import {KINDS} from "../textures/metals.js";

const VERT_HEAD = `varying vec3 vMetalN; varying vec3 vMetalW;
${FRAME_GLSL}
void main() {
  vMetalN = normalize(mat3(modelMatrix) * normal);
  vMetalW = frameFromView((modelViewMatrix * vec4(position, 1.0)).xyz);`; // camera-relative from the float64 modelViewMatrix, then the frame position
const FRAG_HEAD = `uniform vec3 uLightDir, uLightColor;
uniform vec3 uMetalMat;
varying vec3 vMetalN; varying vec3 vMetalW;
${FRAME_GLSL}
${NOISE_GLSL}
${SKY_GLSL}
${MATERIAL_GLSL}
void main() {`;
/** The part of the colour a metal keeps from its own baked shade (the rest is the reflection). */
const KEEP = 0.6;
const FRAG_APPLY = `if (uMetalMat.x > 0.0) {
    vec3 Nm = normalize(vMetalN), Vm = normalize(uCamLocal - vMetalW);
    vec3 spec = materialSpecular(vec2(1.0, uMetalMat.x), diffuseColor.rgb, Nm, Vm, uLightDir, uLightColor, 1.0, 1.0, uMetalMat.y, vec4(0.0));
    outgoingLight = outgoingLight * ${KEEP.toFixed(2)} + spec * uMetalMat.z;
  }
  #include <opaque_fragment>`;

/**
 * Command. Patches a MeshBasicMaterial so it can show metal; it starts matt. The uniform lives on `material.userData.metal`.
 *
 * @param {THREE.MeshBasicMaterial} material
 * @returns {THREE.MeshBasicMaterial} the same material
 */
export function metalizeBasic(material) {
  const uMetalMat = {value: {x: 0, y: 0, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; }, isVector3: true}};
  material.userData.metal = uMetalMat.value;
  material.onBeforeCompile = shader => {
    bindFog(shader); // this onBeforeCompile replaces the prototype's, which binds the fog uniforms: without this the metal parts would draw with no fog
    const shared = sharedUniforms(); // at compile time, when the renderer exists (a model may be built before it)
    for (const k of ["uHorizon", "uZenith", "uSunDir", "uSunColor", "uDusk", "uNight", "uLightDir", "uLightColor"]) shader.uniforms[k] = shared[k];
    shader.uniforms.uMetalMat = uMetalMat; shader.uniforms.uCamLocal = shared.uCamLocal; shader.uniforms.uOrigin = shared.uOrigin;
    shader.vertexShader = shader.vertexShader.replace("void main() {", VERT_HEAD);
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", FRAG_HEAD).replace("#include <opaque_fragment>", FRAG_APPLY);
  };
  material.customProgramCacheKey = () => "metal-basic";
  return material;
}

/**
 * Command. Sets a metalized material to a kind of metal (textures/metals.js KINDS), or back to matt with null. Mutates the material's uniform.
 *
 * @param {THREE.MeshBasicMaterial} material - from metalizeBasic
 * @param {string|null} kind - a key of KINDS
 * @param {number} [light] - 0..1 how much light the part gets
 */
export function setBasicMetal(material, kind, light = 1) {
  const k = KINDS[kind];
  material.userData.metal.set(k ? k.smooth : 0, k ? k.mirror : 0, light);
}
