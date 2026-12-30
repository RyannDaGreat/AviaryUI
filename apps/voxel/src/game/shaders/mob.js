/**
 * The creature material: box models (mobs, animals, enemies, vignette props) lit like the blocks around them. The sun or moon with a lambert
 * term and the sun shadow map, sky ambient, block light in its lamp's colour at the creature's cell (dark in caves, warm by a torch, white
 * under a lab lamp), dynamic lights, the light engine's coloured volume, the colour grade and the fog, all from shaders/lighting.js.
 *
 * One program for every creature: each model gets its own small material (its cell light and tint), but every material has the same source
 * and defines, so three.js compiles the program once and the shared uniform objects (the renderer's) are set once per frame.
 *
 * Per material:
 *   `uCell` = (sky light 0..1, block light 0..1 (its brightest channel), least light): the light of the creature's cell, written each frame by its owner (mobs.js).
 *   `uCellBlock` = the cell's red, green and blue block light levels 0..1 (rgblight.js), written with `uCell` (`cellLight` sets both).
 *     The owner writes the light of the cell it stands in as often as it likes and only sets a TARGET; `stepCellLights` (the renderer, once a frame) eases the
 *     uniforms toward it (creaturelight.js easeToward), so a creature that crosses cell borders, or is carried into torch light, never pops.
 *     A sky value below 0 means the owner writes a light level into `color` instead (the prop manager of the world finds does).
 *   `color` (`uTint`) = a colour multiplier (the hurt flash, a tell flash), or in the light-level mode above the light level itself.
 *
 * Skins (skins/index.js): a box with a `skin` attribute takes its albedo from the shared skin atlas (`uSkinAtlas`, one texture for every
 * creature), fading to its face colour where a texel is smaller than a pixel; a box without one keeps its vertex colour.
 * Materials: the alpha of a skin texel carries its metal and smoothness (textures/materials.js skinMaterialByte; 255 = matt, the old alpha). A texel that
 * has them gets the blocks' highlight and reflection (shaders/material.js materialSpecular), with the screen-space march at "Reflections: Screen-space".
 */
import * as THREE from "three";
import {NOISE_GLSL, SKY_GLSL} from "./common.js";
import {FRAME_GLSL} from "./frame.js"; // RENDER ORIGIN: vWorld is a frame position (origin.js)
import {LIGHTING_GLSL} from "./lighting.js";
import {SHADOW_GLSL} from "./shadow.js";
import {SKIN_UNIFORM, SKIN_DECODE_GLSL, SKIN_ALBEDO_GLSL} from "../skins/index.js";
import {easeAll} from "./creaturelight.js";
import {MATERIAL_GLSL, METAL_SSR_GLSL, METAL_DIFFUSE_KEEP} from "./material.js"; // METAL KINDS: the same material path as the blocks (textures/materials.js)

/** Light-level mode (cell sky below 0): faces turned down keep LEVEL_DOWN of the light, faces toward the sun gain up to LEVEL_SUN more. */
const LEVEL_DOWN = 0.62, LEVEL_SUN = 0.3;

const VERT = `
in vec4 skin;
out vec3 vWorld; out vec3 vN; out vec3 vCol; out float vDist; out vec4 vSkin;
${FRAME_GLSL}
void main() {
  vSkin = skin;
  vec4 mv = modelViewMatrix * vec4(position, 1.0); // built in float64 on the CPU: camera-relative, exact far from the origin
  vWorld = frameFromView(mv.xyz); // a frame position (shaders/frame.js)
  vN = normalize(mat3(modelMatrix) * normal);
  vCol = color;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
precision highp float; precision highp sampler3D; precision highp sampler2DShadow;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform float uTime;
uniform vec3 uCell, uTint, uCellBlock;
uniform sampler2D uSkinAtlas;
in vec3 vWorld; in vec3 vN; in vec3 vCol; in float vDist; in vec4 vSkin;
${FRAME_GLSL}
${SKIN_DECODE_GLSL}
${SKIN_ALBEDO_GLSL}
${NOISE_GLSL}
${SKY_GLSL}
${LIGHTING_GLSL}
${MATERIAL_GLSL}
#if SSR
uniform sampler2D uSceneCol;
${METAL_SSR_GLSL}
#endif
#if SHADOWS > 0
${SHADOW_GLSL}
#endif
void main() {
  vec3 N = normalize(vN), V = (uCamLocal - vWorld) / max(vDist, 0.0001);
  float skinK = skinFade(vSkin); // derivatives: outside any branch
  vec3 albedo = albedoCeiling(skinAlbedo(vSkin, vCol, skinK));
  float ndl = clamp(dot(N, uLightDir), 0.0, 1.0);
  float lightOn = step(0.02, uLightColor.r + uLightColor.g + uLightColor.b);
  vec3 light; float s, vis = 0.0; // vis: how much of the sun reaches this point (the material highlight)
  if (uCell.x < 0.0) {
    // light-level mode: the owner wrote the light level into the tint; the faces are shaded around it
    s = 1.0;
    light = uTint * mix(${LEVEL_DOWN.toFixed(2)}, 1.0, N.y * 0.5 + 0.5) * (1.0 + ${LEVEL_SUN.toFixed(2)} * ndl * lightOn);
  } else {
    s = uCell.x;
    float sky = s * s, gate = smoothstep(0.2, 0.55, s), shadow = 1.0;
    vec3 blk = blockCurve(uCellBlock);
#if SHADOWS > 0
    if (gate > 0.0 && ndl > 0.0 && lightOn > 0.0) shadow = sunShadow(vWorld, N, ndl, 1.0);
#endif
    light = ambientLight(vWorld, N, N, sky, blk, 1.0) + uLightColor * ndl * gate * shadow;
    light = max(ambientFloor(light), vec3(uCell.z)) * uTint; // uCell.z: least light of a fish (grey, so a per-channel max is fine)
    vis = gate * shadow;
  }
  vec3 col = albedo * light * uBrightness;
#if REFL > 0
  if (uCell.x >= 0.0 && vSkin.z > 0.5) {
    float a = texelFetch(uSkinAtlas, ivec2(vSkin.xy), 0).a;
    if (a < 0.999) { // a texel with a material; far away (the skin has faded to its mean colour) it is matt: a far glint would only shimmer
      vec2 m = unpackSkinMaterial(a) * (1.0 - skinK);
      float mirror = m.y * m.y; // creatures have no kind table: the smoother, the more it mirrors
      col *= 1.0 - (1.0 - mix(${METAL_DIFFUSE_KEEP.toFixed(2)}, 0.08, mirror)) * m.x;
      vec4 screen = vec4(0.0);
#if SSR
      if (wantsScreenReflection(m, mirror)) screen = metalReflection(vWorld, reflect(-V, N), 1.0 - m.y);
#endif
      col += materialSpecular(m, albedo, N, V, uLightDir, uLightColor, vis, s * s, mirror, screen);
    }
  }
#endif
  outColor = vec4(applyFog(gradeColour(col), vWorld, V, vDist, s), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/** The renderer's shared uniforms and the current defines (set by `installMobShading`), and the live materials (their defines follow the graphics options). */
const shared = {uniforms: null, defines: null};
const live = new Set();

/**
 * Query. The renderer's shared uniform objects (set by `installMobShading`); basic materials with metal (shaders/metalbasic.js) read the sky and light from them.
 *
 * @returns {object}
 * @throws {Error} before the renderer installed them
 */
export function sharedUniforms() {
  if (!shared.uniforms) throw new Error("sharedUniforms: the renderer has not installed the shared uniforms yet (installMobShading)");
  return shared.uniforms;
}

/**
 * Command. Called by the renderer: the shared uniform objects every creature material reads, and the defines of the current graphics options.
 * Materials already built recompile with the new defines.
 *
 * @param {object} uniforms - the renderer's `uniforms`
 * @param {{Q: number, LCOUNT: number, SHADOWS: number, SSR: number, REFL: number}} defines
 */
export function installMobShading(uniforms, defines) {
  shared.uniforms = uniforms;
  shared.defines = {Q: defines.Q, LCOUNT: defines.LCOUNT, SHADOWS: defines.SHADOWS, SSR: defines.SSR, REFL: defines.REFL};
  for (const m of live) { m.defines = shared.defines; m.needsUpdate = true; }
}

/**
 * Command. A creature material (vertex colours as the albedo). Its `uniforms.uCell.value` takes the cell light each frame; `color` is the tint.
 *
 * @returns {THREE.ShaderMaterial & {color: THREE.Color}}
 */
export function mobMaterial() {
  const material = litMaterial({vertexShader: VERT, fragmentShader: FRAG, vertexColors: true}, {uCell: {value: new THREE.Vector3(1, 0, 0)}, uCellBlock: {value: new THREE.Vector3(0, 0, 0)}, uTint: {value: new THREE.Color(1, 1, 1)}, uSkinAtlas: SKIN_UNIFORM});
  material.color = material.uniforms.uTint.value;
  material.defaultAttributeValues = {...material.defaultAttributeValues, skin: [0, 0, 0, 1]}; // boxes without a skin (props, balls) read flag 0: plain vertex colour
  return material;
}

/** Numbers of a cell light: sky, block, least, red, green, blue. */
const CELL_NUMBERS = 6;

/** Command. Writes the six numbers of a cell light into a material's uniforms. */
function writeCell(material, v) {
  const u = material.uniforms;
  u.uCell.value.set(v[0], v[1], v[2]);
  u.uCellBlock.value.set(v[3], v[4], v[5]);
}

/**
 * Command. Eases the cell light of every creature material toward its target. Called once a frame by the renderer. Walks the live materials (a few hundred at most) and
 * does 6 multiplies and one exp per material.
 *
 * @param {number} dt - seconds since the last frame
 */
export function stepCellLights(dt) {
  const now = new Float32Array(CELL_NUMBERS);
  for (const m of live) {
    const target = m.userData.cellTarget;
    if (!target) continue; // level-mode materials and boats write their own uniforms
    const u = m.uniforms;
    now[0] = u.uCell.value.x; now[1] = u.uCell.value.y; now[2] = u.uCell.value.z; now[3] = u.uCellBlock.value.x; now[4] = u.uCellBlock.value.y; now[5] = u.uCellBlock.value.z;
    writeCell(m, easeAll(now, target, dt));
  }
}

/**
 * Command. Reads the light of the world cell at a point and sets it as the cell light of a creature material (the way mobs.js lights a creature).
 *
 * @param {THREE.ShaderMaterial} material - a mobMaterial
 * @param {{getLight: (x: number, y: number, z: number) => {sky: number, block: number, r: number, g: number, b: number}}} world
 * @param {number} x @param {number} y @param {number} z - world position (blocks); the cell of the point is read
 * @param {number} [least] - least light (linear grey)
 */
export function cellLightAt(material, world, x, y, z, least = 0) {
  cellLight(material, world.getLight(Math.floor(x), Math.floor(y), Math.floor(z)), least);
}

/**
 * Query. The sky light (0..1) of the cell a creature material is lit for (what its owner last wrote): the blob shadow's direct light follows it.
 * @param {THREE.ShaderMaterial} material - a mobMaterial
 * @returns {number} 1 before the owner wrote any
 */
export const cellSky = material => material.userData.cellTarget?.[0] ?? 1;

/**
 * Command. Copies the cell light of one creature material to another (two materials of one prop: the cart and the miner beside it).
 * @param {THREE.ShaderMaterial} to @param {THREE.ShaderMaterial} from
 */
export function copyCellLight(to, from) {
  const target = from.userData.cellTarget;
  if (!target) return;
  (to.userData.cellTarget ??= new Float32Array(CELL_NUMBERS)).set(target);
  if (to.userData.cellSnapped) return;
  to.userData.cellSnapped = true;
  writeCell(to, target);
}

/**
 * Command. Lights any figure material from the world at a point, whichever kind it is: a creature material in cell mode gets the cell light of the point; a light-level
 * material (levelMaterial) or an unlit one (a sky ship, the avatars) gets `scalar`, the brightness the caller worked out the old way.
 *
 * @param {THREE.Material & {color: THREE.Color}} material
 * @param {object} world - has getLight
 * @param {number} x @param {number} y @param {number} z
 * @param {number} scalar - 0..1 light for the materials that take one number
 */
export function lightFigure(material, world, x, y, z, scalar) {
  if (material.uniforms?.uCell && !material.userData.level) cellLightAt(material, world, x, y, z);
  else material.color.setScalar(scalar);
}

/**
 * Command. The material of a scenery figure (a person, a wagon, a prop built from boxes): the creature material, so a figure is lit exactly like a creature and the blocks
 * beside it (face shading from the sun and the sky, block light in its colour, the sun shadow map, the grade and the fog). Its owner writes the light of the cell with
 * `cellLightAt`. Geometry for it must not carry baked face shade (skinGeometry with shade false): the shader shades the faces.
 *
 * @returns {THREE.ShaderMaterial & {color: THREE.Color}}
 */
export function figureMaterial() { return mobMaterial(); }

/**
 * Command. Writes a world light reading (World.getLight: sky, r, g, b levels 0..15) into a creature material's cell light: `uCell` (with the
 * least light) and `uCellBlock`. Mutates the material's uniforms.
 *
 * @param {THREE.ShaderMaterial} material - a mobMaterial
 * @param {{sky: number, block: number, r: number, g: number, b: number}} l - the light of the creature's cell
 * @param {number} least - least light (linear grey; 0 for none)
 */
export function cellLight(material, l, least) {
  const target = material.userData.cellTarget ??= new Float32Array(CELL_NUMBERS);
  target[0] = l.sky / 15; target[1] = l.block / 15; target[2] = least; target[3] = l.r / 15; target[4] = l.g / 15; target[5] = l.b / 15;
  if (material.userData.cellSnapped) return;
  material.userData.cellSnapped = true; // the first reading is taken as it is: a creature that appears in a cave starts dark, not dark after a fade from full light
  writeCell(material, target);
}

/**
 * Command. A GLSL3 shader material that reads the renderer's shared uniforms (shaders/lighting.js) and follows the graphics defines
 * (Q, LCOUNT, SHADOWS): the creature material and the footprint material are built with it.
 *
 * @param {object} params - ShaderMaterial parameters (vertexShader, fragmentShader, ...), without uniforms and defines
 * @param {object} [own] - uniforms of this material only
 * @returns {THREE.ShaderMaterial}
 */
export function litMaterial(params, own = {}) {
  if (!shared.uniforms) throw new Error("litMaterial: the renderer has not installed the shared uniforms yet (installMobShading)");
  const material = new THREE.ShaderMaterial({glslVersion: THREE.GLSL3, ...params, defines: shared.defines, uniforms: {...shared.uniforms, ...own}});
  live.add(material);
  material.addEventListener("dispose", () => live.delete(material));
  return material;
}

/**
 * Command. A creature material in light-level mode: the owner writes a light level 0..1 into `color` (as with a plain unlit material),
 * the shader adds the face shading, the sun side, the grade and the fog.
 *
 * @returns {THREE.ShaderMaterial & {color: THREE.Color}}
 */
export function levelMaterial() {
  const material = mobMaterial();
  material.uniforms.uCell.value.set(-1, 0, 0);
  material.userData.level = true; // lightFigure writes a scalar into `color`
  return material;
}
