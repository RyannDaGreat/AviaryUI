/**
 * Block variety, the cure for a grid look. A big field of one tile shows its repeat. Terraria-style fix: terrain-heavy blocks get a few
 * tiling variants (same painter, other seed), and the chunk shader picks one per block position by a hash, so the pick is stable
 * and costs the mesher nothing (greedy quads keep merging; one quad can hold many variants). The tile array is laid out as
 *   layers 0 .. TILES.length - 1                the base tile of every name (what the mesher writes, what icons and the hand read)
 *   layers TILES.length .. total - 1            the extra variants, tile by tile, in TILES order
 * and a small table texture (`uVariants`, one RGBA texel per base layer) tells the shader where a tile's variants are:
 *   R: extra variant count (0 = none), G and B: first variant layer (low byte, high byte), A: 255 when a random 90 degree turn or mirror is allowed.
 *
 * A turn or mirror shows nothing on isotropic ground (grass top, sand, stone, dirt, snow, leaves) and would show on anything with a direction
 * (planks, bark, bricks, strata, the grass side), so only the first kind is rotatable.
 */

/** Extra variants per tile name (a tile with 3 has 4 looks counting the base). */
const EXTRA_BY_NAME = {
  grass_top: 3, dirt: 3, stone: 3, sand: 2, redsand: 2, snow: 2, gravel: 2, rubble: 2, grass_side: 2, mud: 1, peat: 1, clay: 1, deepstone: 2,
  sporeturf_top: 2, glowturf_top: 1, snowdirt_side: 1, packedsnow: 1, chalk: 1,
  turf_lush_top: 3, turf_dry_top: 2, turf_cool_top: 2, humus_top: 2, needle_floor_top: 2, turf_lush_side: 2,
};
/** Extra variants by name pattern, for the families that grow (every new leaf and plank tile joins). */
const EXTRA_BY_PATTERN = [[/leaves/, 2], [/_planks$/, 2]];
/** Tiles with no direction: a random quarter turn and mirror cannot be seen. */
const ROTATABLE_NAMES = new Set(["grass_top", "sporeturf_top", "glowturf_top", "dirt", "mud", "clay", "peat", "stone", "deepstone", "bedrock", "sand", "redsand",
  "snow", "gravel", "chalk", "turf_lush_top", "turf_dry_top", "turf_cool_top", "humus_top", "needle_floor_top"]);
const ROTATABLE_PATTERNS = [/leaves/];
/** The layer index of a variant fits in the two table bytes. */
const MAX_LAYER = 0xffff;

/**
 * Pure function. How many extra variants a tile name has.
 *
 * @example extraVariants("grass_top") // 3
 * @example extraVariants("oak_leaves_lime") // 2
 * @example extraVariants("coal_ore") // 0
 */
export function extraVariants(name) {
  if (name in EXTRA_BY_NAME) return EXTRA_BY_NAME[name];
  return EXTRA_BY_PATTERN.find(([re]) => re.test(name))?.[1] ?? 0;
}

/**
 * Pure function. Whether a tile may be turned and mirrored per block.
 *
 * @example isRotatable("sand") // true
 * @example isRotatable("oak_planks") // false (the grain has a direction)
 */
export const isRotatable = name => ROTATABLE_NAMES.has(name) || ROTATABLE_PATTERNS.some(re => re.test(name));

/**
 * Pure function. The variant layout for a list of base tile names.
 *
 * @param {string[]} names - tile names, layer order (TILES)
 * @returns {{extra: number[], first: number[], rotate: boolean[], total: number, variants: Array<{name: string, base: number, k: number, layer: number}>}}
 *   per base layer: extra count, first variant layer, rotatable; `total` layers in all; `variants` lists every extra layer (k is 1-based)
 *
 * @example variantLayout(["a", "grass_top", "oak_leaves"]).total // 3 + 3 + 2 = 8
 * @example variantLayout(["a", "grass_top"]).first // [2, 2] (tile "a" has no variants; grass_top's start right after the 2 base layers)
 * @example variantLayout(["stone"]).rotate // [true]
 */
export function variantLayout(names) {
  const extra = names.map(extraVariants), rotate = names.map(isRotatable), first = [], variants = [];
  let next = names.length;
  names.forEach((name, base) => {
    first.push(next);
    for (let k = 1; k <= extra[base]; k++) variants.push({name, base, k, layer: next++});
  });
  if (next - 1 > MAX_LAYER) throw new Error(`variants: ${next} tile layers do not fit the 16 bit layer index`);
  return {extra, first, rotate, total: next, variants};
}

/**
 * Pure function. The `uVariants` table texture bytes for a layout: RGBA per base layer (see the file comment).
 *
 * @param {ReturnType<typeof variantLayout>} layout
 * @returns {Uint8Array} 4 bytes per base layer
 *
 * @example Array.from(variantTable(variantLayout(["stone"]))) // [3, 1, 0, 255]
 */
export function variantTable(layout) {
  const out = new Uint8Array(layout.extra.length * 4);
  layout.extra.forEach((n, i) => {
    out[i * 4] = n; out[i * 4 + 1] = layout.first[i] & 0xff; out[i * 4 + 2] = layout.first[i] >> 8; out[i * 4 + 3] = layout.rotate[i] ? 255 : 0;
  });
  return out;
}

/**
 * Pure function. The seed text of one variant (k = 0 is the base tile, whose seed is its plain name, so base tiles never change).
 *
 * @example variantSeedName("stone", 0) // "stone"
 * @example variantSeedName("stone", 2) // "stone#2"
 */
export const variantSeedName = (name, k) => (k === 0 ? name : `${name}#${k}`);
