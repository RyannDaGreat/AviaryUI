/** Materials and small textures for the 3D view. */
import * as THREE from "three";

const GRID_CELLS = 5;  // the floor texture holds this many cells per side; one cell is one world unit
const GRID_PIXELS = 64;  // texture pixels per cell: a crisp line at any distance once mipmapped
const SKY_PIXELS = 256;  // height of the sky gradient strip

/**
 * Command. A tile material: instanced, with a per-tile "face" colour on the -Z side (the side that faces the sky after
 * the fall), a thin divider line across both big faces, and a selection glow. Needs the `aFace` (vec3) and `aSel`
 * (float) instanced attributes on the geometry.
 *
 * @param {number} opacity - below 1 makes a see-through ghost
 */
export function dominoMaterial(opacity = 1) {
  const material = new THREE.MeshStandardMaterial({roughness: 0.4, metalness: 0.02, transparent: opacity < 1, opacity, depthWrite: opacity >= 1});
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aFace; attribute float aSel; varying vec3 vFace; varying float vSel; varying vec3 vLocalNormal; varying vec3 vLocalPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFace = aFace; vSel = aSel; vLocalNormal = normal; vLocalPos = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFace; varying float vSel; varying vec3 vLocalNormal; varying vec3 vLocalPos;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float onBack = step(0.5, -vLocalNormal.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vFace, onBack);
        float divider = (1.0 - smoothstep(0.012, 0.03, abs(vLocalPos.y))) * step(0.5, abs(vLocalNormal.z));
        diffuseColor.rgb *= 1.0 - 0.3 * divider;`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vSel * vec3(0.5, 0.32, 0.04);");
  };
  return material;
}

/**
 * Command. A repeating floor texture: faint cell lines with a stronger line at the cell border, in the given colours.
 *
 * @param {string} ground - CSS colour of the floor
 * @param {string} line - CSS colour of the grid lines
 * @returns {THREE.CanvasTexture}
 */
export function gridTexture(ground, line) {
  const size = GRID_CELLS * GRID_PIXELS, canvas = Object.assign(document.createElement("canvas"), {width: size, height: size});
  const g = canvas.getContext("2d");
  g.fillStyle = ground; g.fillRect(0, 0, size, size);
  g.strokeStyle = line; g.globalAlpha = 0.35; g.lineWidth = 2;
  for (let i = 1; i < GRID_CELLS; i++) { g.beginPath(); g.moveTo(i * GRID_PIXELS, 0); g.lineTo(i * GRID_PIXELS, size); g.moveTo(0, i * GRID_PIXELS); g.lineTo(size, i * GRID_PIXELS); g.stroke(); }
  g.globalAlpha = 0.8; g.lineWidth = 3;
  g.strokeRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  Object.assign(texture, {wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.SRGBColorSpace, anisotropy: 8});
  return texture;
}

/** Command. A vertical sky gradient texture, top colour to horizon colour. */
export function skyTexture(top, horizon) {
  const canvas = Object.assign(document.createElement("canvas"), {width: 2, height: SKY_PIXELS});
  const g = canvas.getContext("2d"), gradient = g.createLinearGradient(0, 0, 0, SKY_PIXELS);
  gradient.addColorStop(0, top); gradient.addColorStop(1, horizon);
  g.fillStyle = gradient; g.fillRect(0, 0, 2, SKY_PIXELS);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Pure function. A 0xRRGGBB integer as a linear-space [r, g, b] triple (what a shader attribute needs).
 *
 * @example linearRGB(0xff0000) // [1, 0, 0]
 */
export function linearRGB(hex) {
  let rgb = linearCache.get(hex);
  if (!rgb) { const c = new THREE.Color().setHex(hex); rgb = [c.r, c.g, c.b]; linearCache.set(hex, rgb); }
  return rgb;
}
const linearCache = new Map();  // pictures reuse a few hundred colours across thousands of tiles
