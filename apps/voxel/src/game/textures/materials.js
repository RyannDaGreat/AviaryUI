/**
 * Per-texel materials: every texel of every tile layer carries two numbers next to its colour, how METALLIC it is and how SMOOTH it is.
 * Basic ones, no more: the shader (shaders/material.js) turns them into a sun highlight (Blinn-Phong) and a sky reflection, tinted by
 * the texel's own colour on metal. Anything with zero of both is matt and costs nothing: hay, grass, leaves, dirt, wood, cloth and
 * stone have none, so they never glint at any angle.
 *
 * Bytes of one texel in the material array (one 16 x 16 layer for every layer of the colour array, like the relief array):
 *   R: metal 0..255 (0 = not a metal, 255 = bare metal)
 *   G: smooth 0..255 (0 = matt, no highlight; 255 = mirror-sharp highlight; metal reads it as how brushed the surface is)
 * Where a texel's material comes from: the tile painter, when it calls `Pixmap.material` / `materialWhere` / `materialAll` (core.js): ore flecks, rails,
 * the frame of a lantern; otherwise the tile name through `tileMaterial` below (a whole plate of iron, a slab of polished stone).
 * The material array is CPU side only. On the GPU a texel's two numbers ride in the ALPHA of its colour texel (packMaterial), for the tile layers that
 * have a material and are not alpha-blended; the layer info (shaders/layers.js) flags those layers so the shader unpacks only them. No texture unit
 * and no extra fetch: matt blocks (hay, grass, stone, wood) keep alpha 255 and cost nothing. Blended tiles (ice, glass, water) cannot lend their
 * alpha, so their masks are painted but not uploaded: their glint stays on the shiny-block path of the chunk shader.
 */
import {PX} from "./core.js";
import {metalKindOf, kindMaterial} from "./metals.js"; // which metal a tile is made of (the kind table); the name patterns live there

/** Bytes per texel of the material array. */
export const MATERIAL_CHANNELS = 2;
/**
 * Alpha packing of a texel's (metal, smooth): alpha = PACK_ALPHA_BASE + (metal ? PACK_ALPHA_LEVELS : 0) + round(smooth * (PACK_ALPHA_LEVELS - 1)), so a flagged
 * texel's alpha runs 128..255. The base is above the opaque alpha test (0.45 = 115 in render.js) so every other shader that alpha-tests the tile array
 * (shadow maps, light parts) still sees a solid texel. A hole (alpha 0 of a cut-out) is left alone. One byte holds both numbers because a metal is
 * either metal or not and smoothness needs only 64 steps; metal does not blend with dielectric, mip levels that average the two codes just give a far glint.
 */
export const PACK_ALPHA_BASE = 128, PACK_ALPHA_LEVELS = 64;
/** Polished or glazed dielectrics by name: stone, marble, glaze, ceramic tile. Smooth, never metallic. */
const POLISH_NAME = /^(polished|age_marble|fs_marble|mat_marble_dark|keep_tile|lim_pool_tile)|^(mat_tile|fc_tile|glazed)_/;
/** Default material of polished stone and glaze: smooth enough for a sharp highlight, never metallic. */
export const POLISH_SMOOTH = 0.85;

/**
 * Pure function. The whole-tile material a tile gets from its name when its painter paints no mask of its own (metal kinds: textures/metals.js).
 *
 * @param {string} name - tile name
 * @returns {[number, number]} [metal, smooth], each 0..1; [0, 0] is matt
 *
 * @example tileMaterial("age_iron") // [1, 0.3] (iron: dull)
 * @example tileMaterial("age_gold") // [1, 0.7]
 * @example tileMaterial("polished") // [0, 0.85]
 * @example tileMaterial("hay_side") // [0, 0]
 * @example tileMaterial("iron_ore") // [0, 0] (an ore tile paints its own flecks)
 */
export function tileMaterial(name) {
  const kind = metalKindOf(name);
  if (kind) return kindMaterial(kind);
  if (POLISH_NAME.test(name)) return [0, POLISH_SMOOTH];
  return [0, 0];
}

/**
 * Pure function. Whether a layer of the material array has any metal or smoothness at all (the shader only fetches those).
 *
 * @param {Uint8Array} materials - the material array
 * @param {number} layer - layer index
 * @example hasMaterial(new Uint8Array(512), 0) // false
 * @example hasMaterial(Uint8Array.from({length: 512}, (_, i) => i === 3 ? 9 : 0), 0) // true
 */
export function hasMaterial(materials, layer) {
  const from = layer * PX * MATERIAL_CHANNELS;
  for (let i = from; i < from + PX * MATERIAL_CHANNELS; i++) if (materials[i]) return true;
  return false;
}

/**
 * Pure function. The alpha byte that carries a texel's material.
 *
 * @param {number} metal - 0..1 (anything above 0.5 counts as a metal)
 * @param {number} smooth - 0..1
 * @returns {number} 128..255
 *
 * @example packMaterial(0, 0) // 128 (matt rock in a flagged tile)
 * @example packMaterial(1, 0.6) // 232
 * @example packMaterial(0, 1) // 191 (polished stone)
 */
export const packMaterial = (metal, smooth) => PACK_ALPHA_BASE + (metal > 0.5 ? PACK_ALPHA_LEVELS : 0) + Math.round(smooth * (PACK_ALPHA_LEVELS - 1));

/**
 * Pure function. The (metal, smooth) a packed alpha byte stands for (the shader's unpackMaterial).
 *
 * @example unpackMaterial(128) // [0, 0]
 * @example unpackMaterial(packMaterial(1, 1)) // [1, 1]
 * @example unpackMaterial(packMaterial(0, 1)) // [0, 1]
 */
export function unpackMaterial(alpha) {
  const code = alpha - PACK_ALPHA_BASE, metal = code >= PACK_ALPHA_LEVELS ? 1 : 0;
  return [metal, (code - metal * PACK_ALPHA_LEVELS) / (PACK_ALPHA_LEVELS - 1)];
}

/**
 * Command (allocates). The colour array as the GPU gets it: a copy where every texel of a flagged layer carries its material in its alpha
 * (holes stay 0). A variant layer is packed when its base tile is, so the flag in the layer info holds for it too.
 *
 * @param {Uint8Array} colour - RGBA bytes of every layer (paintTileArray().data); not changed
 * @param {Uint8Array} materials - the material array (paintTileArray().materials)
 * @param {{total: number, variants: Array<{base: number, layer: number}>}} layout - the variant layout (textures/variants.js)
 * @param {number} baseCount - number of base tile layers (TILES.length)
 * @returns {{data: Uint8Array, layers: number[]}} the packed copy, and the base layers that are flagged
 */
export function packMaterialAlpha(colour, materials, layout, baseCount) {
  const layers = Array.from({length: baseCount}, (_, layer) => layer).filter(layer => hasMaterial(materials, layer));
  const flagged = new Set(layers), data = colour.slice(), packed = new Uint8Array(layout.total);
  for (const layer of layers) packed[layer] = 1;
  for (const v of layout.variants) if (flagged.has(v.base)) packed[v.layer] = 1;
  for (let layer = 0; layer < layout.total; layer++) {
    if (!packed[layer]) continue;
    for (let i = 0; i < PX; i++) {
      const a = layer * PX * 4 + i * 4 + 3, m = layer * PX * MATERIAL_CHANNELS + i * MATERIAL_CHANNELS;
      if (data[a]) data[a] = packMaterial(materials[m] / 255, materials[m + 1] / 255);
    }
  }
  return {data, layers};
}

/**
 * Pure function. A tile's material bytes: the mask its painter painted, else its name's default on every texel (cleared cutout texels are discarded by the shader anyway).
 *
 * @param {Uint8Array|null} painted - 512 bytes of the painter's mask, or null when it painted none
 * @param {[number, number]} byName - tileMaterial(name)
 * @returns {Uint8Array} 512 bytes, (metal, smooth) per texel row-major
 *
 * @example resolveMaterial(null, [1, 0.5])[0] // 255
 * @example resolveMaterial(null, [1, 0.5])[1] // 128
 * @example resolveMaterial(Uint8Array.from({length: 512}, () => 7), [1, 1])[0] // 7 (the painter's mask wins)
 * @example resolveMaterial(null, [0, 0]).every(v => v === 0) // true
 */
export function resolveMaterial(painted, byName) {
  if (painted) return painted;
  const out = new Uint8Array(PX * MATERIAL_CHANNELS), metal = Math.round(byName[0] * 255), smooth = Math.round(byName[1] * 255);
  for (let i = 0; i < PX; i++) { out[i * 2] = metal; out[i * 2 + 1] = smooth; }
  return out;
}

/**
 * Pure function. The alpha byte that carries a texel's material in the SKIN atlas (creatures, vehicles: skins/atlas.js). The atlas alpha is 255 for every
 * texel that has none, so a matt texel must pack to 255: this is packMaterial turned upside down (255 - code), and a matt (0, 0) is 255.
 *
 * @param {number} metal - 0..1
 * @param {number} smooth - 0..1
 * @returns {number} 255 for matt, lower for a material
 *
 * @example skinMaterialByte(0, 0) // 255
 * @example skinMaterialByte(1, 0.6) // 255 - (64 + 38) = 153
 * @example unpackSkinMaterial(skinMaterialByte(1, 1)) // [1, 1]
 */
export const skinMaterialByte = (metal, smooth) => 255 - (packMaterial(metal, smooth) - PACK_ALPHA_BASE);

/**
 * Pure function. The (metal, smooth) a skin atlas alpha byte stands for.
 *
 * @example unpackSkinMaterial(255) // [0, 0]
 * @example unpackSkinMaterial(skinMaterialByte(0, 1)) // [0, 1]
 */
export const unpackSkinMaterial = alpha => unpackMaterial(PACK_ALPHA_BASE + 255 - alpha);
