/**
 * Per-tile-layer shader info: one RGBA texel per layer of the tile texture array.
 *   R: wind sway amount 0..1 (scaled by MAX_SWAY_BLOCKS in the vertex shader), 0 = rigid
 *   G: which part sways: 1 = top of the quad (plants on the floor), 0.5 = bottom (hanging vines), 0 = the whole quad (leaves)
 *   B: glow strength 0..1 (light-emitting blocks: bright texels of the tile are drawn unlit)
 *   A: shine 0..1 (glass: sky reflection, edge highlight and sun glint, set by the world's `shiny` block flag). A tile with a material mask
 *      (textures/materials.js: metal plates, ore flecks, polished stone) and no shine of its own carries MATERIAL_SHINE, a value below the wet rock band,
 *      which tells the chunk shader to read the tile's material texels. Matt tiles stay 0 and read nothing.
 * A second row (SEASON_ROW) of the texture has one texel per layer too: R is 1 for the leaves of a tree that turns colour and drops its leaves with the
 * season clock (seasons.js), 0 for everything else. Only the chunk shader reads it.
 * A third row (METAL_ROW, textures/metals.js): the kind of metal of the tile, four bytes (weather, brush and weather type, mirror, scratch). Zero for a tile with no kind.
 * Only a tile flagged with a material reads it (shaders/material.js metalFinish).
 */
import {blocks, FACE_TILE, TILES} from "../blocks.js";
import {variantLayout} from "../textures/variants.js";
import {METAL_ROW, metalBytes, metalKindOf} from "../textures/metals.js";
import {TILE_CELL_GLSL, tileArrayCount} from "../textures/tilearrays.js";

/** Sway amounts: leaves barely move, floor plants and vines move a lot. */
const LEAF_SWAY = 0.12, PLANT_SWAY = 0.65, HANGING_SWAY = 0.4;
/** Blocks that sway more than this (plants, vines) cast no shadow; leaves (less) do. */
export const SHADOW_MAX_SWAY = 0.2;
/** A block glows when its light level is at least this (torches, lanterns, lamps, crystals; ore and kilns at 8 and below do not). */
const GLOW_MIN_LIGHT = 9;
/** Maximum block light level. */
const MAX_LIGHT = 15;
const BYTE = 255;
/** The row of the layer info texture that flags the leaves of the season clock, and how many rows the texture has. */
export const SEASON_ROW = 1, INFO_ROWS = 3; // row 2 is METAL_ROW (textures/metals.js)
/**
 * How many tile arrays the shaders are written for: the number of arrays the registry's layers need (textures/tilearrays.js). Read once when a
 * shader module loads; render.js throws if the layout it builds ever needs another count.
 */
export const TILE_ARRAYS = tileArrayCount(variantLayout(TILES).total);
/**
 * GLSL. `uniform sampler2D uInfo` and `vec4 infoAt(float layer, int row)`: the info texel of a tile layer (row 0: sway, glow, shine; row
 * SEASON_ROW: season). The texture is wrapped (textures/tilearrays.js wrapTable) so it is never wider than a tile array is deep; this hides that.
 * Also defines `layerCell`, which the variety shader reads too. Include it once in each shader stage that reads the info.
 */
export const INFO_GLSL = `
uniform sampler2D uInfo;
${TILE_CELL_GLSL}
vec4 infoAt(float layer, int row) { return texelFetch(uInfo, layerCell(layer, row, ${INFO_ROWS}), 0); }
`;
/** Leaf kinds (block `leaf`) that are deciduous, and the leaf blocks of those kinds that stay green all year anyway (tropical trees, kelp fronds). */
const DECIDUOUS_KINDS = new Set(["oak", "cloud"]);
const EVERGREEN_LEAVES = new Set(["palm_leaves", "lt_kelp_frond", "acacia_leaves", "baobab_leaves", "willow_leaves"]);

/**
 * Pure function. Whether a block's leaves turn and fall with the season clock.
 *
 * @example deciduousOf({leaf: "oak", key: "oak_leaves"}) // true
 * @example deciduousOf({leaf: "pine", key: "pine_leaves"}) // false
 * @example deciduousOf({leaf: "oak", key: "palm_leaves"}) // false
 * @example deciduousOf({key: "stone"}) // false
 */
export const deciduousOf = def => DECIDUOUS_KINDS.has(def.leaf) && !EVERGREEN_LEAVES.has(def.key);
/** Shine value that flags a tile layer as "has a material mask" (any value above 0 and below the wet rock band, WET_SHINE_FROM = 0.2 in chunk.js). */
export const MATERIAL_SHINE = 0.1;

/**
 * Pure function. Sway amount and part for a block definition.
 *
 * @param {object} def - block definition from blocks.js
 * @returns {[number, number]} [amount, part] as in the texel (R, G), or [0, 0] when the block is rigid
 *
 * @example swayOf({leaf: "oak"}) // [0.12, 0]
 * @example swayOf({cat: "plants", shape: "cross", attached: "floor"}) // [0.65, 1]
 * @example swayOf({cat: "build", shape: "cube"}) // [0, 0]
 */
export function swayOf(def) {
  if (def.leaf) return [LEAF_SWAY, 0];
  if (def.shape !== "cross") return [0, 0];
  if (def.attached === "ceiling") return [HANGING_SWAY, 0.5];
  if (def.cat === "plants") return [PLANT_SWAY, 1];
  return [0, 0];
}

/**
 * Pure function. Glow strength 0..1 for a block definition.
 *
 * @example glowOf({light: 14, liquid: null}) // 14 / 15
 * @example glowOf({light: 5, liquid: null}) // 0
 */
export function glowOf(def) {
  return def.light >= GLOW_MIN_LIGHT && !def.liquid ? def.light / MAX_LIGHT : 0;
}

/**
 * Pure function. Shine 0..1 for a block definition: `shiny: true` is 1 (glass), a number is that value (0.75 ice and crystal: shine plus refraction,
 * 0.4 wet rock: a glisten only; the chunk shader reads the bands), else 0.
 *
 * @example shineOf({shiny: true}) // 1
 * @example shineOf({shiny: 0.75}) // 0.75
 * @example shineOf({}) // 0
 */
export function shineOf(def) {
  return typeof def.shiny === "number" ? def.shiny : def.shiny ? 1 : 0;
}

/**
 * Query. Tile layers that some block without light uses (liquids do not count). Glow is stored per tile, so a glowing block that shares its
 * tile with ordinary blocks (a salt lamp on the salt crust tile) would make all of them glow; such tiles get no glow until the glowing block has a tile of its own.
 *
 * @returns {Set<number>} tile layer indices
 */
export function dullTileSet() {
  const dull = new Set();
  blocks.forEach((def, id) => {
    if (def.liquid || glowOf(def) > 0) return;
    for (let face = 0; face < 6; face++) dull.add(FACE_TILE[id * 6 + face]);
  });
  return dull;
}

/**
 * Query. The info texels for every tile layer (reads the block registry).
 *
 * @param {Iterable<number>} materialLayers - base tile layers that have a material mask (textures/materials.js hasMaterial)
 * @returns {Uint8Array} TILES.length * 4 * INFO_ROWS bytes: RGBA per layer, then the season row, then the metal row
 */
export function buildLayerInfo(materialLayers = []) {
  const data = new Uint8Array(TILES.length * 4 * INFO_ROWS);
  const dullTiles = dullTileSet();
  blocks.forEach((def, id) => {
    if (deciduousOf(def)) for (let face = 0; face < 6; face++) data[(SEASON_ROW * TILES.length + FACE_TILE[id * 6 + face]) * 4] = BYTE;
    const [amount, part] = swayOf(def), shine = shineOf(def);
    for (let face = 0; face < 6; face++) {
      const tile = FACE_TILE[id * 6 + face], o = tile * 4;
      // a tile that a block without light also uses never glows: the glow is per tile, so the dull block would glow too
      const glow = dullTiles.has(tile) ? 0 : glowOf(def);
      if (!amount && !glow && !shine) continue;
      data[o + 3] = Math.max(data[o + 3], Math.round(shine * BYTE));
      if (!amount && !glow) continue;
      if (amount > data[o] / BYTE) { data[o] = Math.round(amount * BYTE); data[o + 1] = Math.round(part * BYTE); }
      data[o + 2] = Math.max(data[o + 2], Math.round(glow * BYTE));
    }
  });
  for (const layer of materialLayers) {
    if (!data[layer * 4 + 3]) data[layer * 4 + 3] = Math.round(MATERIAL_SHINE * BYTE);
    data.set(metalBytes(metalKindOf(TILES[layer])), (METAL_ROW * TILES.length + layer) * 4);
  }
  return data;
}
