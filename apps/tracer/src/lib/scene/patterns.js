/**
 * Procedural textures for materials. Patterns live one per file in ./patterns/*.js and are picked up automatically.
 * Each file default-exports
 *   {name, label, params: {...defaults}, paint({size, base, params}) -> {color?, roughness?, height?}}
 * where each result is a canvas of size x size: color is sRGB, roughness is grey (white = rough), height is grey
 * (white = raised, turned into a normal map here). The texture repeats params.scale times across the object's UVs.
 * A material uses one with pattern: {name, scale, ...overrides}.
 */
import * as THREE from "three";

export const PATTERN_SIZE = 1024;  // the path tracer packs every texture into a 1024 x 1024 array layer; larger is resampled away

const modules = import.meta.glob("./patterns/*.js", {eager: true});
/** name -> pattern, from ./patterns/*.js. */
export const PATTERNS = Object.fromEntries(Object.values(modules).map(module => [module.default.name, module.default]));

const cache = new Map();  // key -> {map, roughnessMap, normalMap}

/**
 * Near-pure function (allocates a canvas). Turns a grey height canvas into a tangent-space normal map canvas.
 *
 * Args:
 *   height (HTMLCanvasElement): grey, white = raised; (size, size)
 *   strength (number): slope gain; 1 = one texel of full height rises one texel
 *
 * Returns:
 *   HTMLCanvasElement: RGB normal map (size, size)
 *
 * Examples:
 *   >>> // heightToNormal(flatGrey, 4) -> canvas filled with rgb(128, 128, 255)
 */
export function heightToNormal(height, strength) {
  const size = height.width;
  const source = height.getContext("2d").getImageData(0, 0, size, size).data;
  const out = new ImageData(size, size);
  const at = (x, y) => source[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;  // wraps: the texture repeats
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const length = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
      out.data[i] = (-dx / length * 0.5 + 0.5) * 255;
      out.data[i + 1] = (dy / length * 0.5 + 0.5) * 255;  // canvas y runs down, texture v runs up
      out.data[i + 2] = (1 / length * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  }
  const canvas = makeCanvas(size);
  canvas.getContext("2d").putImageData(out, 0, 0);
  return canvas;
}

/**
 * Near-pure function (allocates). A square canvas.
 *
 * Examples:
 *   >>> // makeCanvas(256).width -> 256
 */
export function makeCanvas(size) {
  return Object.assign(document.createElement("canvas"), {width: size, height: size});
}

/**
 * Near-pure function (allocates a texture). A repeating texture from a canvas.
 *
 * Examples:
 *   >>> // repeatingTexture(canvas, 8, true).repeat -> Vector2(8, 8)
 */
function repeatingTexture(canvas, scale, srgb) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(scale, scale);
  texture.anisotropy = 8;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Query (reads and fills a module cache). The textures of a material's pattern, or null when it has none.
 *
 * Args:
 *   material (object): document Material with pattern {name, scale, ...}
 *
 * Returns:
 *   {map?, roughnessMap?, normalMap?} | null
 *
 * Examples:
 *   >>> // patternTextures({color: "#ffffff", pattern: {name: "checker", scale: 8}}).map.repeat.x -> 8
 */
export function patternTextures(material) {
  if (!material.pattern) return null;
  const pattern = PATTERNS[material.pattern.name];
  if (!pattern) throw new Error(`Unknown pattern "${material.pattern.name}"`);
  const params = {...pattern.params, ...material.pattern};
  const key = JSON.stringify([material.color, params]);
  if (!cache.has(key)) {
    const painted = pattern.paint({size: PATTERN_SIZE, base: material.color, params});
    cache.set(key, {
      map: painted.color && repeatingTexture(painted.color, params.scale, true),
      roughnessMap: painted.roughness && repeatingTexture(painted.roughness, params.scale, false),
      normalMap: painted.height && repeatingTexture(heightToNormal(painted.height, params.bump ?? 2), params.scale, false),
    });
  }
  return cache.get(key);
}
