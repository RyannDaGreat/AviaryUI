/**
 * Sculpt materials: matcap (MeshMatcapMaterial) or PBR (MeshPhysicalMaterial), both with vertex paint and a
 * per-vertex `mask` attribute (0..1) drawn as a dark desaturated overlay, like Blender's sculpt mask.
 * Geometry attributes: position, normal, color (vec3, linear), mask (float).
 */
import * as THREE from 'three';
import { matcapTexture } from './matcaps.js';

const MASK_PROGRAM_KEY = 'penguin-sculpt-mask-v1';   // bump when the shader patch changes
const MASK_FLOOR = 0.04;    // linear grey every masked pixel lifts to: masks still read on black materials
const SHEEN_ROUGHNESS = 0.5;   // PBR sheen spread: a soft velvet rim, neither satin-tight nor flat
const MASK_SHADE = 0.12;    // fraction of the original luminance kept under the mask (white → ~16% linear, a mid grey)

const DEFAULT_OPTIONS = {
  kind: 'matcap',          // 'matcap' | 'pbr'
  matcap: 'red-clay',      // MATCAPS id (matcap kind)
  color: [1, 1, 1],        // linear base colour; multiplies the matcap or is the PBR albedo
  roughness: 0.5,          // PBR only
  metalness: 0,            // PBR only
  clearcoat: 0,            // PBR only
  clearcoatRoughness: 0.1, // PBR only
  sheen: 0,                // PBR only: soft velvet rim, 0..1
  vertexColors: true,      // vertex paint multiplies the base colour
  flatShading: false,
  maskOpacity: 0.75,       // 0 hides the mask overlay, 1 is the full overlay
};

/**
 * Pure function. Fill defaults and validate sculpt material options.
 *
 * @param {object} options - partial options (see DEFAULT_OPTIONS)
 * @returns {object} complete options
 *
 * @example resolveMaterialOptions({ kind: 'pbr' }).roughness // 0.5
 * @example resolveMaterialOptions({ kind: 'glass' }) // throws Error: unknown kind
 */
export function resolveMaterialOptions(options) {
  const unknown = Object.keys(options).filter((key) => !(key in DEFAULT_OPTIONS));
  if (unknown.length) throw new Error(`Sculpt material: unknown options ${unknown.join(', ')}`);
  const full = { ...DEFAULT_OPTIONS, ...options };
  if (full.kind !== 'matcap' && full.kind !== 'pbr') throw new Error(`Sculpt material: unknown kind "${full.kind}" (use 'matcap' or 'pbr')`);
  if (!(Array.isArray(full.color) && full.color.length === 3)) throw new Error(`Sculpt material: color must be [r, g, b], got ${JSON.stringify(full.color)}`);
  return full;
}

/**
 * Pure function. GLSL source with `anchor` replaced by `replacement`; throws if three's shader lacks the anchor
 * (a three.js upgrade renamed a chunk), instead of silently dropping the mask.
 *
 * @param {string} source - shader source
 * @param {string} anchor - text to find, e.g. '#include <common>'
 * @param {string} replacement
 * @returns {string}
 *
 * @example patchShader('a\n#include <common>\nb', '#include <common>', 'X') // 'a\nX\nb'
 */
export function patchShader(source, anchor, replacement) {
  if (!source.includes(anchor)) throw new Error(`Sculpt material: shader chunk "${anchor}" not found; three.js changed`);
  return source.replace(anchor, replacement);
}

/**
 * Command. Install the mask overlay on material: onBeforeCompile patch, shared uniform, program cache key.
 * The uniform object lives in material.userData, so maskOpacity changes need no recompile.
 *
 * @param {THREE.Material} material - MeshMatcapMaterial or MeshPhysicalMaterial (mutated)
 */
function installMask(material) {
  const uniforms = { uMaskOpacity: { value: DEFAULT_OPTIONS.maskOpacity } };
  material.userData.maskUniforms = uniforms;
  material.customProgramCacheKey = () => MASK_PROGRAM_KEY;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMaskOpacity = uniforms.uMaskOpacity;
    shader.vertexShader = patchShader(shader.vertexShader, '#include <common>', 'attribute float mask;\nvarying float vMask;\n#include <common>');
    shader.vertexShader = patchShader(shader.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\nvMask = mask;');
    shader.fragmentShader = patchShader(shader.fragmentShader, '#include <common>', 'uniform float uMaskOpacity;\nvarying float vMask;\n#include <common>');
    shader.fragmentShader = patchShader(shader.fragmentShader, '#include <opaque_fragment>', `#include <opaque_fragment>
      {
        float maskAmount = clamp( vMask, 0.0, 1.0 ) * uMaskOpacity;
        float maskLuma = dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); // Rec. 709 luminance
        gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( ${MASK_FLOOR.toFixed(4)} + maskLuma * ${MASK_SHADE.toFixed(4)} ), maskAmount );
      }`);
  };
}

/**
 * Command. Create the sculpt mesh material.
 * matcap kind: MeshMatcapMaterial, toneMapped = false so matcaps look exactly as authored under any renderer
 * tone mapping. pbr kind: MeshPhysicalMaterial lit by scene.environment (see environments.js).
 *
 * @param {object} [options] - see DEFAULT_OPTIONS
 * @returns {THREE.MeshMatcapMaterial | THREE.MeshPhysicalMaterial}
 */
export function createSculptMaterial(options = {}) {
  const full = resolveMaterialOptions(options);
  const material = full.kind === 'matcap'
    ? new THREE.MeshMatcapMaterial({ toneMapped: false })
    : new THREE.MeshPhysicalMaterial({ sheenColor: new THREE.Color(1, 1, 1), sheenRoughness: SHEEN_ROUGHNESS });
  material.userData.sculptKind = full.kind;
  installMask(material);
  updateSculptMaterial(material, full);
  return material;
}

/**
 * Command. Apply options to a material made by createSculptMaterial (mutates it). Changing `kind` needs a new
 * material, so it throws. flatShading / vertexColors changes trigger a recompile; everything else is uniforms.
 *
 * @param {THREE.Material} material - from createSculptMaterial
 * @param {object} options - partial options; missing fields take DEFAULT_OPTIONS, not the material's current values
 * @returns {THREE.Material} the same material
 */
export function updateSculptMaterial(material, options) {
  const full = resolveMaterialOptions(options);
  if (material.userData.sculptKind !== full.kind) {
    throw new Error(`updateSculptMaterial: material is '${material.userData.sculptKind}', options ask for '${full.kind}'; create a new material`);
  }
  if (material.flatShading !== full.flatShading || material.vertexColors !== full.vertexColors) material.needsUpdate = true;
  material.flatShading = full.flatShading;
  material.vertexColors = full.vertexColors;
  material.color.setRGB(...full.color, THREE.LinearSRGBColorSpace);
  material.userData.maskUniforms.uMaskOpacity.value = full.maskOpacity;
  if (full.kind === 'matcap') {
    material.matcap = matcapTexture(full.matcap);
  } else {
    material.roughness = full.roughness;
    material.metalness = full.metalness;
    material.clearcoat = full.clearcoat;
    material.clearcoatRoughness = full.clearcoatRoughness;
    material.sheen = full.sheen;
  }
  return material;
}
