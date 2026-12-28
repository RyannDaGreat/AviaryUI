/**
 * Camo for the held gun. A hand material (MeshBasicMaterial with vertex colours) gets one extra shader chunk: after the vertex colours are applied, the surface
 * takes a colour from a pattern drawn in the model's own space (so it wraps any gun, extruded icon or voxel model, without UVs) and keeps the model's light
 * and dark parts (the barrel stays darker than the stock). The pattern kinds are listed in weapons/skins.js `CAMO_KINDS`. No skin: kind 0, the branch is skipped.
 */
import * as THREE from "three";
import {bindFog} from "../shaders/fog.js";

/** Pattern cells per model unit: a gun is about 0.6 to 1 unit long, so a blotch is a few cells across. */
const PATTERN_SCALE = 22;
/** The model's own light and dark parts (a dark barrel, a lighter stock) scale the camo by DETAIL_BASE + DETAIL_GAIN * lightness, so the pattern stays bright on a gun whose colours are dark. */
const DETAIL_BASE = 0.1, DETAIL_GAIN = 1.8;
/** Brightest the detail scale gets (a little over 1 keeps a pale accent bright on a lit gun). */
const MAX_DETAIL = 1.3;
/** Per-gun offsets of the pattern are this many cells apart in each axis, so two guns with one skin differ. */
const SEED_STRIDE = [37.1, 11.7, 23.9];

/** Uniform names of the three camo colours, ground first. */
const CAMO_UNIFORMS = ["uCamoA", "uCamoB", "uCamoC"];

const GLSL_COMMON = `
varying vec3 vCamoPos;
uniform vec3 uCamoA;
uniform vec3 uCamoB;
uniform vec3 uCamoC;
uniform float uCamoKind;
uniform float uCamoSeed;`;

const GLSL_PATTERN = `
float camoHash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float camoNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(camoHash(i), camoHash(i + vec3(1, 0, 0)), f.x), mix(camoHash(i + vec3(0, 1, 0)), camoHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(camoHash(i + vec3(0, 0, 1)), camoHash(i + vec3(1, 0, 1)), f.x), mix(camoHash(i + vec3(0, 1, 1)), camoHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 camoColor(vec3 q) {
  vec3 p = q * ${PATTERN_SCALE.toFixed(1)} + uCamoSeed * vec3(${SEED_STRIDE.map(v => v.toFixed(1)).join(", ")});
  if (uCamoKind < 1.5) { // blotch
    float n = camoNoise(p * 0.45) * 0.65 + camoNoise(p * 1.1) * 0.35;
    return n < 0.42 ? uCamoA : (n < 0.58 ? uCamoB : uCamoC);
  }
  if (uCamoKind < 2.5) { // digital: square pixels over a slow noise
    float n = camoNoise(p * 0.25) * 0.6 + camoHash(floor(p * 1.5)) * 0.4;
    return n < 0.4 ? uCamoA : (n < 0.62 ? uCamoB : uCamoC);
  }
  if (uCamoKind < 3.5) { // stripe: bands that wobble
    float s = fract((p.y * 0.35 + p.x * 0.12 + camoNoise(p * 0.3) * 1.6) * 0.9);
    return s < 0.46 ? uCamoA : (s < 0.62 ? uCamoC : uCamoB);
  }
  if (uCamoKind < 4.5) { // splinter: angular shards
    float h = camoHash(floor(vec3(p.x + p.y * 0.5, p.y - p.x * 0.5, p.z) * 0.6));
    return h < 0.45 ? uCamoA : (h < 0.8 ? uCamoB : uCamoC);
  }
  if (uCamoKind < 5.5) { // vein: bright thin lines on a dark ground
    float v = abs(camoNoise(p * 0.4) * 2.0 - 1.0);
    return v < 0.07 ? uCamoC : (v < 0.4 ? uCamoB : uCamoA);
  }
  float f = camoHash(floor(p * 1.2)); // fleck: bright specks on a two-tone ground
  return f > 0.93 ? uCamoC : (camoNoise(p * 0.3) < 0.5 ? uCamoA : uCamoB);
}`;

/**
 * Command. Gives a material the camo chunk (once; later calls change nothing). The uniforms live in `material.userData.camo`.
 *
 * @param {THREE.MeshBasicMaterial} material - a hand material with vertex colours
 * @returns {Record<string, {value: any}>} its camo uniforms
 */
export function enableCamo(material) {
  if (material.userData.camo) return material.userData.camo;
  const uniforms = {uCamoA: {value: new THREE.Color()}, uCamoB: {value: new THREE.Color()}, uCamoC: {value: new THREE.Color()}, uCamoKind: {value: 0}, uCamoSeed: {value: 0}};
  material.userData.camo = uniforms;
  material.onBeforeCompile = shader => {
    bindFog(shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vCamoPos;`).replace("#include <begin_vertex>", "#include <begin_vertex>\nvCamoPos = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>${GLSL_COMMON}${GLSL_PATTERN}`).replace("#include <color_fragment>", `#include <color_fragment>
      if (uCamoKind > 0.5) { float lightness = dot(diffuseColor.rgb, vec3(0.3333)) / max(diffuse.r, 0.001); diffuseColor.rgb = camoColor(vCamoPos) * diffuse * min(${DETAIL_BASE.toFixed(2)} + lightness * ${DETAIL_GAIN.toFixed(1)}, ${MAX_DETAIL.toFixed(2)}); }`);
  };
  material.customProgramCacheKey = () => "camo";
  material.needsUpdate = true;
  return uniforms;
}

/**
 * Command. Paints a material with a skin look (weapons/skins.js `skinLook`), or clears the paint (null). Compiles the camo shader the first time a skin shows.
 *
 * @param {THREE.MeshBasicMaterial} material
 * @param {{kind: number, colors: number[][], seed: number}|null} look (colors are sRGB 0..1)
 */
export function setCamo(material, look) {
  const uniforms = look ? enableCamo(material) : material.userData.camo;
  if (!uniforms) return;
  uniforms.uCamoKind.value = look ? look.kind : 0;
  if (!look) return;
  look.colors.forEach((c, i) => uniforms[CAMO_UNIFORMS[i]].value.setRGB(...c, THREE.SRGBColorSpace));
  uniforms.uCamoSeed.value = look.seed;
}
