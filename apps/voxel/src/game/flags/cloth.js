/**
 * Flag cloth: one instanced mesh draws every flag near the player in a single draw call. Each instance is a grid of CLOTH_SEGMENTS cells
 * (uv = (s along the length from the pole, t down from the top edge)); the vertex shader shapes it, so the CPU only places the instances.
 *
 * The shape, from the wind field (wind/index.js) at the pole: `local` = strength x (GUST_BASE + GUST_GAIN x gust here), 0..1.
 *   - Droop: the top edge curls down from the pole top with a bend that grows along the cloth (angle droop x s), droop going from DROOP_LIMP in
 *     still air to DROOP_TAUT in a gale, so a calm flag hangs and a gale holds it out flat downwind. The hoist edge stays upright on the pole.
 *   - Ripples: a wave runs from the pole to the free end (wavelength RIPPLE_LENGTH blocks, slanted down the hoist by RIPPLE_SLANT), its phase the
 *     shared uFlap (faster in strong wind) plus a phase of each flag, its size growing from nothing at the pole to RIPPLE_CALM..RIPPLE_GAIN of the
 *     hoist at the free end. The slope of the wave shades the cloth (SHADE), so the ripples read in flat light too.
 * Light: the instance colour is the light at the flag block (sky light by day, lamp light), like the decor pictures; distance fog as the terrain.
 * The pictures are pixel crisp (nearest filtering): every design sits in one atlas texture, a band of rows per design.
 */
import {FRAME_GLSL} from "../shaders/frame.js";
import * as THREE from "three";
import {FLAG_DESIGNS, flagPixels} from "./designs.js";
import {WIND_GLSL} from "../wind/index.js";
import {bindFog} from "../shaders/fog.js";

/** Grid cells of the cloth: along the length, down the hoist (enough for two ripples to bend smoothly). */
export const CLOTH_SEGMENTS = [12, 4];
/** Local wind at a flag: strength times this, plus this times the gust at the pole. */
const GUST_BASE = 0.75, GUST_GAIN = 0.6;
/** Droop (radians the top edge has turned down at the free end): still air, full gale. Must stay above 0 (the curl divides by it). */
const DROOP_LIMP = 1.35, DROOP_TAUT = 0.08;
/** Ripples: wavelength along the cloth (blocks), slant down the hoist (radians per hoist), size at the free end (share of the hoist) in still air and added at full wind. */
const RIPPLE_LENGTH = 0.9, RIPPLE_SLANT = 1.2, RIPPLE_CALM = 0.05, RIPPLE_GAIN = 0.16;
/** Brightness swing from the ripple slope (share), and its share at the pole (the free end gets all of it). */
const SHADE = 0.22, SHADE_POLE = 0.3;
/** Inset of the atlas lookups from a design's edge, in texels (nearest filtering must never reach the next design). */
const ATLAS_INSET = 0.01;

/**
 * Pure function. The cloth grid: uv per vertex (s, t) and two triangles per cell.
 *
 * @param {number} segS - cells along the length
 * @param {number} segT - cells down the hoist
 * @returns {{uv: Float32Array, index: Uint16Array}}
 *
 * @example clothGrid(1, 1).uv // Float32Array [0, 0, 1, 0, 0, 1, 1, 1]
 * @example clothGrid(1, 1).index // Uint16Array [0, 2, 1, 1, 2, 3]
 * @example clothGrid(12, 4).index.length // 288 (48 cells x 6)
 */
export function clothGrid(segS, segT) {
  const uv = new Float32Array((segS + 1) * (segT + 1) * 2), index = new Uint16Array(segS * segT * 6);
  for (let j = 0; j <= segT; j++) for (let i = 0; i <= segS; i++) uv.set([i / segS, j / segT], (j * (segS + 1) + i) * 2);
  let k = 0;
  for (let j = 0; j < segT; j++) for (let i = 0; i < segS; i++) {
    const a = j * (segS + 1) + i, b = a + 1, c = a + segS + 1, d = c + 1;
    index.set([a, c, b, b, c, d], k); k += 6;
  }
  return {uv, index};
}

/**
 * Pure function. Where each design sits in the atlas: one band of `cellH` rows per design, top of the band = top of the flag. Texture row 0 is
 * v = 0 (DataTexture, no flip), so a design's top edge has the larger v.
 *
 * @param {{w: number, h: number}[]} designs
 * @returns {{width: number, height: number, cells: {vTop: number, uSpan: number, vSpan: number}[]}}
 *
 * @example atlasLayout([{w: 30, h: 20}, {w: 40, h: 10}]).width // 40
 * @example atlasLayout([{w: 30, h: 20}, {w: 40, h: 10}]).cells[1] // {vTop: ~0.75, uSpan: ~1, vSpan: ~0.25}
 */
export function atlasLayout(designs) {
  const width = Math.max(...designs.map(d => d.w)), cellH = Math.max(...designs.map(d => d.h)), height = cellH * designs.length;
  const cells = designs.map((d, i) => ({vTop: (i * cellH + d.h - ATLAS_INSET) / height, uSpan: (d.w - ATLAS_INSET) / width, vSpan: (d.h - 2 * ATLAS_INSET) / height}));
  return {width, height, cells};
}

/**
 * Pure function. The atlas pixels (RGBA bytes, row 0 at the bottom) for the designs laid out by atlasLayout.
 *
 * @example atlasPixels([{w: 1, h: 1, paint: () => "#ff0000"}]) // Uint8Array [255, 0, 0, 255]
 */
export function atlasPixels(designs) {
  const {width, height} = atlasLayout(designs), cellH = height / designs.length, out = new Uint8Array(width * height * 4);
  designs.forEach((d, i) => {
    const px = flagPixels(d);
    for (let y = 0; y < d.h; y++) out.set(px.subarray(y * d.w * 4, (y + 1) * d.w * 4), ((i * cellH + d.h - 1 - y) * width) * 4);
  });
  return out;
}

const f = v => v.toFixed(3);

/** GLSL added to the top of the vertex shader. */
const VERT_HEAD = `
${FRAME_GLSL}
uniform float uTime, uFlap;
uniform vec2 uWindDir;
${WIND_GLSL}
attribute vec4 aFlag; // atlas v of the top edge, u span, v span, ripple phase of this flag (radians)
attribute vec2 aSize; // length, hoist height (blocks)
varying float vShade;`;

/** GLSL that replaces `#include <begin_vertex>`: the cloth point in the instance's space (the instance matrix only moves it to the pole top). */
const VERT_CLOTH = `
  vec3 pole = frameFromView((modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz); // the pole top's frame position: the mesh sits at an anchor, the instance matrices are offsets from it (runtime.js)
  float s = uv.x, t = uv.y, L = aSize.x, H = aSize.y;
  float local = clamp(uWindStrength * (${f(GUST_BASE)} + ${f(GUST_GAIN)} * gustAt(pole.xz)), 0.0, 1.0);
  float droop = mix(${f(DROOP_LIMP)}, ${f(DROOP_TAUT)}, sqrt(local)), a = droop * s;
  vec3 dir = vec3(uWindDir.x, 0.0, uWindDir.y), up = vec3(0.0, 1.0, 0.0), across = vec3(-uWindDir.y, 0.0, uWindDir.x);
  vec3 edge = (dir * sin(a) - up * (1.0 - cos(a))) * (L / droop);
  vec3 down = -up * cos(a) - dir * sin(a);
  float ph = 6.2831853 * s * L / ${f(RIPPLE_LENGTH)} - uFlap + aFlag.w + t * ${f(RIPPLE_SLANT)};
  float amp = s * (${f(RIPPLE_CALM)} + ${f(RIPPLE_GAIN)} * local) * H;
  vec3 transformed = edge + down * (t * H) + across * (amp * sin(ph));
  vShade = 1.0 - ${f(SHADE)} * cos(ph) * (${f(SHADE_POLE)} + ${f(1 - SHADE_POLE)} * s);`;

/** GLSL after `#include <uv_vertex>`: the design's band of the atlas. */
const VERT_UV = `
  vMapUv = vec2(aFlag.y * uv.x, aFlag.x - aFlag.z * uv.y);`;

/**
 * Command (allocates). The atlas texture of every design.
 *
 * @returns {THREE.DataTexture}
 */
export function clothAtlas() {
  const {width, height} = atlasLayout(FLAG_DESIGNS);
  const tex = new THREE.DataTexture(atlasPixels(FLAG_DESIGNS), width, height, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Command (allocates). The cloth geometry (positions are placeholders: the shader makes them from uv).
 *
 * @returns {THREE.BufferGeometry}
 */
export function clothGeometry() {
  const {uv, index} = clothGrid(...CLOTH_SEGMENTS), geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(uv.length / 2 * 3), 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}

/**
 * Command (allocates). The cloth material: a basic material (lit by the instance colour) whose vertex shader shapes the cloth.
 *
 * @param {THREE.Texture} atlas - clothAtlas()
 * @param {Record<string, {value: any}>} shared - the renderer's uniforms (time, wind field, fog), read live
 * @returns {THREE.MeshBasicMaterial}
 */
export function clothMaterial(atlas, shared) {
  const mat = new THREE.MeshBasicMaterial({map: atlas, side: THREE.DoubleSide});
  const names = ["uTime", "uFlap", "uWindDir", "uWindStrength", "uGustDrift", "uCamLocal", "uOrigin"];
  for (const n of names) if (!shared[n]) throw new Error(`flags: renderer uniform ${n} is missing (the wind field makes the wind ones, wind/index.js)`);
  mat.onBeforeCompile = shader => {
    bindFog(shader);
    for (const n of names) shader.uniforms[n] = shared[n];
    shader.vertexShader = VERT_HEAD + "\n" + shader.vertexShader
      .replace("#include <begin_vertex>", VERT_CLOTH)
      .replace("#include <uv_vertex>", `#include <uv_vertex>${VERT_UV}`);
    shader.fragmentShader = "varying float vShade;\n" + shader.fragmentShader
      .replace("#include <map_fragment>", "#include <map_fragment>\n  diffuseColor.rgb *= vShade;");
  };
  mat.customProgramCacheKey = () => "flag-cloth";
  return mat;
}
