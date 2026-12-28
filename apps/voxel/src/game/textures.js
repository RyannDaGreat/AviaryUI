/**
 * Procedural block art for Penguin Voxel. paintTiles() returns all the tiles as RGBA bytes: one 16x16 layer per
 * name in TILES (blocks.js), layer-major, each layer row-major with the top row first. (The renderer cuts the layers into tile arrays
 * of 2048 for the GPU, textures/tilearrays.js; a new tile name needs only a recipe here and a block that uses it.) Nothing is loaded from disk and
 * nothing is random: every tile is seeded by its own name, so the output is identical on every run.
 *
 * The painters live in textures/ (ground.js, wood.js, ...). The style rules they follow:
 *  - calm fills: about 60% of a tile is its base tone, the rest are dark and light clumps; no ordered dither, no salt-and-pepper;
 *  - one palette (textures/palette.js) and shade ramps built in OKLab with cool shadows and warm lights (textures/color.js);
 *  - light from the top left, no shadows painted into the block (the game adds ambient occlusion and face shading);
 *  - every tile wraps at 16 px, because greedy meshing repeats one tile over big merged quads;
 *  - alpha: leaves, plants and other cutouts are exactly 0 or 255; glass, ice, crystal, glimmer plank and water may be partly
 *    clear with one constant alpha per material; everything else is opaque.
 */
import {TILES} from "./blocks.js";
import {baseColor} from "./textures/palette.js";
import {CLEAR, OPAQUE, Pixmap, TILE_BYTES, TILE_SIZE, hashString, makeRng} from "./textures/core.js";
import {darken, hex, lighten, mix, ramp} from "./textures/color.js";
import {CRACK_STAGES, paintCracks} from "./textures/cracks.js";
import {buildRecipes} from "./textures/recipes.js";
import {NATURE_BLEND, NATURE_CUTOUT} from "./nature/tiles.js";
import {FURN_BLEND, FURN_CUTOUT} from "./furniture/tiles.js";
import {DOOR_BLEND, DOOR_CUTOUT} from "./doors/tiles.js";
import {MAT_BLEND} from "./doors/materials.js";
import {B2_BLEND, B2_CUTOUT} from "./biomes2/tiles.js";
import {RAIL_CUTOUT} from "./rails/tiles.js";
import {LOWTIDE_CUTOUT, LOWTIDE_BLEND} from "./worlds/lowtide/tiles.js";
import {CINDER_CUTOUT, CINDER_BLEND} from "./worlds/cinder/tiles.js";
import {AMATERIA_CUTOUT, AMATERIA_BLEND} from "./worlds/amateria/tiles.js";
import {AGE_CUTOUT} from "./ages/tiles.js";
import {SPACE_CUTOUT, SPACE_BLEND} from "./space/tiles.js";
import {MILITARY_CUTOUT} from "./military/tiles.js";
import {PRODUCE_CUTOUT} from "./produce/tiles.js";
import {SUNDRY_CUTOUT, SUNDRY_BLEND} from "./sundries/tiles.js";
import {LAB_CUTOUT, LAB_BLEND} from "./testlab/tiles.js";
import {SIGNAL_CUTOUT} from "./signals/tiles.js";
import {DEEP_CUTOUT, DEEP_BLEND} from "./deep/tiles.js";
import {FOSSIL_CUTOUT} from "./deep/biomes/fossil_tiles.js";
import {LIMINAL_CUTOUT, LIMINAL_BLEND} from "./liminal/tiles.js";
import {DUNGEON_CUTOUT, DUNGEON_BLEND} from "./dungeons/tiles.js";
import {LARDER_CUTOUT} from "./gaps/larder/tiles.js";
import {GIANT_CUTOUT} from "./giants/tiles.js";
import {GARDEN_CUTOUT} from "./garden/tiles.js";
import {ELEVATOR_CUTOUT, ELEVATOR_BLEND} from "./elevator/tiles.js";
import {variantLayout, variantSeedName} from "./textures/variants.js";
import {MATERIAL_CHANNELS, resolveMaterial, tileMaterial} from "./textures/materials.js";

export {Pixmap, TILE_SIZE, CRACK_STAGES, hashString, makeRng, hex, mix, lighten, darken, ramp, paintCracks};
/** Layer i of paintTiles() is TILES[i]; layer i of paintCracks() is break stage i (0 faint .. 9 heavy). */

const RECIPES = buildRecipes();

/** Tiles whose alpha is exactly 0 or 255 (alpha-tested in the shader). */
const CUTOUT = new Set(["tallgrass", "fern", "reed", "dry_brush", "flower_sunpoppy", "flower_bluebell", "flower_pinkwhorl", "flower_frostbloom", "flower_emberlily",
  "toadcap", "glowcap", "berry_bush", "bogbulb", "sprout_a", "sprout_b", "dangler", "hangvine", "web", "rope", "ladder", "door", "cage_bars", "stalactite",
  "oak_leaves", "pine_leaves", "cloud_leaves", "bog_leaves", "ember_leaves", "blossom_leaves", "spike_amber", "spike_teal", "spike_rose", ...NATURE_CUTOUT, ...B2_CUTOUT, ...FURN_CUTOUT, ...DOOR_CUTOUT, ...RAIL_CUTOUT, ...MILITARY_CUTOUT, ...PRODUCE_CUTOUT, ...AGE_CUTOUT, ...LAB_CUTOUT, ...SIGNAL_CUTOUT, ...SPACE_CUTOUT, ...LOWTIDE_CUTOUT, ...CINDER_CUTOUT, ...AMATERIA_CUTOUT, ...DUNGEON_CUTOUT, ...LIMINAL_CUTOUT]);
/** Tiles that may be partly clear (alpha-blended). */
const BLEND = new Set(["glass", "glass_red", "glass_blue", "glass_green", "glass_amber", "ice", "crystal_amber", "crystal_teal", "crystal_rose", "glimmer_plank", "water", ...NATURE_BLEND, ...B2_BLEND, ...FURN_BLEND, ...DOOR_BLEND, ...MAT_BLEND, ...LAB_BLEND, ...SPACE_BLEND, ...LOWTIDE_BLEND, ...CINDER_BLEND, ...AMATERIA_BLEND, ...DUNGEON_BLEND, ...LIMINAL_BLEND]);
for (const n of DEEP_CUTOUT) CUTOUT.add(n); // the deep plants (deep/tiles.js)
for (const n of FOSSIL_CUTOUT) CUTOUT.add(n); // the dig tools (deep/biomes/fossil_tiles.js)
for (const n of DEEP_BLEND) BLEND.add(n); // the light shaft (deep/tiles.js)
for (const n of LARDER_CUTOUT) CUTOUT.add(n); // the larder's carrot and potato plants (gaps/larder/tiles.js)
for (const n of GIANT_CUTOUT) CUTOUT.add(n); // the beanstalk's vine, leaf and sprouts (giants/tiles.js)
for (const n of GARDEN_CUTOUT) CUTOUT.add(n); // the garden's railings and lattice (garden/tiles.js)
for (const n of ELEVATOR_CUTOUT) CUTOUT.add(n); // the brass folding gate of the old lift (elevator/tiles.js)
for (const n of ELEVATOR_BLEND) BLEND.add(n); // the glass lift's door leaf and wall (elevator/tiles.js)
for (const n of SUNDRY_CUTOUT) CUTOUT.add(n); // the sundries' cutout and blended tiles (sundries/tiles.js)
for (const n of SUNDRY_BLEND) BLEND.add(n);

/**
 * Command. Checks one painted tile against its alpha class and, for cutouts, gives clear pixels the average colour of the
 * solid ones (so mip-mapping and filtering do not pull dark fringes into the leaves).
 *
 * @throws {Error} when an opaque tile has a clear pixel, or a cutout has an alpha that is not 0 or 255
 */
function checkAlpha(name, t) {
  const kind = CUTOUT.has(name) ? "cutout" : BLEND.has(name) ? "blend" : "opaque";
  if (kind === "blend") return;
  const clear = [];
  for (let i = 3; i < TILE_BYTES; i += 4) {
    const a = t.d[i];
    if (kind === "opaque" && a !== OPAQUE) throw new Error(`tile ${name}: pixel ${(i - 3) / 4} has alpha ${a}, an opaque tile must be 255`);
    if (kind === "cutout" && a !== OPAQUE && a !== CLEAR) throw new Error(`tile ${name}: pixel ${(i - 3) / 4} has alpha ${a}, a cutout must be 0 or 255`);
    if (a === CLEAR) clear.push(i - 3);
  }
  if (!clear.length) return;
  const m = t.mean();
  for (const i of clear) { t.d[i] = m[0]; t.d[i + 1] = m[1]; t.d[i + 2] = m[2]; }
}

/** Bytes of one layer of the material array (16 x 16 texels, MATERIAL_CHANNELS each). */
const MATERIAL_BYTES = TILE_SIZE * TILE_SIZE * MATERIAL_CHANNELS;

/**
 * Command. Paints one tile layer: the recipe of `name` seeded by the variant's own text, then the alpha check.
 *
 * @param {Uint8Array} data - the tile array
 * @param {Uint8Array} materials - the material array (textures/materials.js), MATERIAL_BYTES per layer: gets the painter's mask, or the name's default
 * @param {number} layer - layer to write
 * @param {string} name - tile name (picks the recipe and the base colour)
 * @param {number} k - variant number, 0 for the base tile
 */
function paintLayer(data, materials, layer, name, k) {
  const paint = RECIPES[name];
  if (!paint) throw new Error(`textures.js: no recipe for tile "${name}"`);
  const t = new Pixmap(new Uint8ClampedArray(data.buffer, layer * TILE_BYTES, TILE_BYTES), true);
  paint(t, baseColor(name), makeRng(hashString(variantSeedName(name, k))), name);
  checkAlpha(name, t);
  if (!BLEND.has(name)) materials.set(resolveMaterial(t.m ?? null, tileMaterial(name)), layer * MATERIAL_BYTES); // a blended tile's alpha is its own: no room for a material (textures/materials.js)
}

/**
 * Command (allocates). Paints one tile by name, base variant: for tests that compare a tile with its alias (textures/aliases.js), which has no layer of its own.
 *
 * @param {string} name - tile name with a recipe
 * @returns {{colour: Uint8Array, material: Uint8Array}} 16 x 16 RGBA bytes (rows top to bottom) and 16 x 16 x MATERIAL_CHANNELS material bytes
 */
export function paintNamedTile(name) {
  const colour = new Uint8Array(TILE_BYTES), material = new Uint8Array(MATERIAL_BYTES);
  paintLayer(colour, material, 0, name, 0);
  return {colour, material};
}

/**
 * Command (allocates). Paints every tile of the block registry.
 *
 * @returns {Uint8Array} TILES.length * 16 * 16 * 4 RGBA bytes; layer i is TILES[i], rows top to bottom
 * @throws {Error} for a tile name that has no recipe, so a new block shows up at once
 */
export function paintTiles() {
  const data = new Uint8Array(TILES.length * TILE_BYTES), materials = new Uint8Array(TILES.length * MATERIAL_BYTES);
  TILES.forEach((name, i) => paintLayer(data, materials, i, name, 0));
  return data;
}

/**
 * Command (allocates). Paints the whole tile array of the renderer: the base tiles (identical to paintTiles(), the first TILES.length
 * layers), then the extra variants of block variety (textures/variants.js), each painted by its tile's recipe with another seed.
 *
 * @returns {{data: Uint8Array, layout: ReturnType<typeof variantLayout>, materials: Uint8Array}} layout.total layers of 16 x 16 RGBA bytes, and
 *   the material array of the same layers (16 x 16 x MATERIAL_CHANNELS bytes each, textures/materials.js)
 */
export function paintTileArray() {
  const layout = variantLayout(TILES), data = new Uint8Array(layout.total * TILE_BYTES), materials = new Uint8Array(layout.total * MATERIAL_BYTES);
  TILES.forEach((name, i) => paintLayer(data, materials, i, name, 0)); // the same pixels paintTiles() makes
  for (const v of layout.variants) paintLayer(data, materials, v.layer, v.name, v.k);
  return {data, layout, materials};
}
