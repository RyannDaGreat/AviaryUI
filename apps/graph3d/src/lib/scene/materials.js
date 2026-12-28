// Surface material (physical look + GPU value colouring + GPU contour lines) and the floor-contour material.
//
// Both read a per-vertex `value` attribute. Value colours come from a 256x1 colormap texture and contours
// are fwidth-based lines on `value`, so changing the colormap, value range or contour levels only touches
// uniforms: no buffer rebuild, no CPU contouring, and lines stay one pixel crisp at every zoom.
import * as THREE from "three";

/** The clearcoat over a gently rough base gives the soft sheen of a printed model rather than plastic or chrome. */
const SURFACE_LOOK = {roughness: 0.6, metalness: 0, specularIntensity: 0.4, clearcoat: 0.12, clearcoatRoughness: 0.55};
/** Back faces are multiplied by this so the inside of an open surface reads as "inside" (slightly darker, cooler). */
const BACK_TINT = [0.62, 0.66, 0.78];
/** On-surface contour lines are the surface colour multiplied by this (dark ink lines). */
const CONTOUR_INK = 0.28;
/** Texels in the colormap lookup texture; 256 steps are below the visible banding threshold for 8-bit colour. */
export const COLORMAP_TEXELS = 256;

/**
 * Command (allocates a GPU texture). Builds the 256x1 sRGB lookup texture of a colormap.
 *
 * @param {(t: number) => number[]} sample - t in [0, 1] -> [r, g, b] in [0, 1] sRGB
 * @returns {THREE.DataTexture}
 */
export function colormapTexture(sample) {
  const data = new Uint8Array(COLORMAP_TEXELS * 4);
  for (let i = 0; i < COLORMAP_TEXELS; i++) {
    const rgb = sample(i / (COLORMAP_TEXELS - 1));
    for (let c = 0; c < 3; c++) data[4 * i + c] = Math.round(255 * Math.min(1, Math.max(0, rgb[c])));
    data[4 * i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, COLORMAP_TEXELS, 1, THREE.RGBAFormat);
  Object.assign(texture, {colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true});
  return texture;
}

/**
 * Command (allocates uniform objects). The uniforms shared by an item's surface and floor-contour materials;
 * View mutates their .value fields to restyle without recompiling.
 *
 * @returns {object} three.js uniform map
 */
export function contourUniforms() {
  return {
    uColormap: {value: null},
    uValueRange: {value: new THREE.Vector2(0, 1)},
    uContourStart: {value: 0}, // value of one contour level; levels are uContourStart + k * uContourStep
    uContourStep: {value: 1},
    uContourRange: {value: new THREE.Vector2(0, 1)}, // only levels inside this range are drawn
    uContourWidth: {value: 1.5}, // line width in drawing-buffer pixels
    uFloorZ: {value: 0}, // math z of the floor the projected contours lie on
    uOpacity: {value: 1},
  };
}

// GLSL shared by both materials: distance (in pixels) to the nearest contour level, and that level.
const CONTOUR_GLSL = /* glsl */ `
uniform float uContourStart, uContourStep, uContourWidth;
uniform vec2 uContourRange;
float contourAlpha(float v, out float level) {
  float d = (v - uContourStart) / uContourStep;
  float k = floor(d + 0.5);
  level = uContourStart + k * uContourStep;
  float px = abs(d - k) / max(fwidth(d), 1e-6);
  float inside = step(uContourRange.x - 1e-4 * uContourStep, level) * step(level, uContourRange.y + 1e-4 * uContourStep);
  float half_width = 0.5 * uContourWidth;
  return inside * (1.0 - smoothstep(half_width - 0.5, half_width + 0.5, px));
}
uniform sampler2D uColormap;
uniform vec2 uValueRange;
vec3 colormapAt(float v) {
  float t = clamp((v - uValueRange.x) / max(uValueRange.y - uValueRange.x, 1e-30), 0.0, 1.0);
  return texture2D(uColormap, vec2(t, 0.5)).rgb;
}
`;

/**
 * Command (allocates a material). Double-sided physical surface material reading the `value` attribute.
 * Toggle features with setSurfaceFeatures; restyle via the shared uniforms.
 *
 * @param {object} uniforms - from contourUniforms()
 * @returns {THREE.MeshPhysicalMaterial}
 */
export function createSurfaceMaterial(uniforms) {
  const material = new THREE.MeshPhysicalMaterial({
    ...SURFACE_LOOK,
    side: THREE.DoubleSide,
    // Pushed back a little so grid lines and wireframes drawn on the surface win the depth test.
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float value;\nvarying float vValue;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvValue = value;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vValue;\n${CONTOUR_GLSL}`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        #ifdef USE_VALUE_COLOR
          diffuseColor.rgb = colormapAt(vValue);
        #endif
        #ifdef USE_CONTOURS
          float level;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * ${CONTOUR_INK.toFixed(3)}, contourAlpha(vValue, level));
        #endif
        if (!gl_FrontFacing) diffuseColor.rgb *= vec3(${BACK_TINT.map((x) => x.toFixed(3)).join(", ")});`);
  };
  return material;
}

/**
 * Command (mutates material.defines, flags a recompile only when something changed).
 *
 * @param {THREE.Material} material
 * @param {{valueColor: boolean, contours: boolean}} features
 */
export function setSurfaceFeatures(material, {valueColor, contours}) {
  const defines = {...(valueColor ? {USE_VALUE_COLOR: ""} : {}), ...(contours ? {USE_CONTOURS: ""} : {})};
  if (JSON.stringify(defines) === JSON.stringify(material.defines || {})) return;
  material.defines = defines;
  material.needsUpdate = true;
}

/**
 * Command (allocates a material). Draws only the contour lines of the mesh, flattened onto the plane
 * z = uFloorZ in math coordinates (the mesh must sit in the math group), each line coloured by its level.
 *
 * @param {object} uniforms - from contourUniforms(), shared with the surface material
 * @returns {THREE.ShaderMaterial}
 */
export function createFloorContourMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    clipping: true,
    toneMapped: false,
    vertexShader: /* glsl */ `
      #include <common>
      #include <clipping_planes_pars_vertex>
      attribute float value;
      varying float vValue;
      uniform float uFloorZ;
      void main() {
        vValue = value;
        vec4 mvPosition = modelViewMatrix * vec4(position.xy, uFloorZ, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <clipping_planes_pars_fragment>
      varying float vValue;
      uniform float uOpacity;
      ${CONTOUR_GLSL}
      void main() {
        #include <clipping_planes_fragment>
        float level;
        float alpha = contourAlpha(vValue, level);
        if (alpha <= 0.0) discard;
        gl_FragColor = vec4(colormapAt(level), alpha * uOpacity);
        #include <colorspace_fragment>
      }`,
  });
}
