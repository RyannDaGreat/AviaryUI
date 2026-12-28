/**
 * Kyoto: the blocks and small drawing helpers every Kyoto drawer shares. No new block is made: everything is an existing block (a rule of the release: the
 * tile layers are used up), looked up by name so a missing one throws at once instead of drawing air.
 */
import {ID} from "../blocks.js";
import {stairId, slabId} from "../structures/kit.js";

/**
 * Pure function. The id of a block by key; throws for an unknown key.
 *
 * @param {string} key
 * @returns {number}
 * @example blockOf("gravel") === ID.gravel // true
 */
export function blockOf(key) {
  if (ID[key] === undefined) throw new Error(`kyoto: no block "${key}"`);
  return ID[key];
}

/** The palette: what each part of the town is made of. Vermilion posts and beams, black lintels, white plaster, dark timber, grey tile, a green moss, gravel. */
export const P = Object.fromEntries(Object.entries({
  vermilion: "plaster_red", vermilionSlab: "plaster_red_slab", black: "plaster_black", blackSlab: "plaster_black_slab", white: "plaster_white", whiteSlab: "plaster_white_slab",
  timber: "bog_planks", timberLight: "pine_planks", timberRed: "redwood_log", frame: "halftimber_white", tile: "slate_tile", tileSlab: "slate_tile_slab", tileSlabTop: "slate_tile_slab_top",
  stone: "stone_brick", stoneSlab: "stone_brick_slab", mossy: "mossy_brick", moss: "mossstone", cobble: "rubble_brick", flag: "flagstone", gravel: "gravel", sand: "sand", pebbles: "pebbles",
  path: "garden_path", lattice: "fence", tatami: "carpet_green", cushion: "cushion_red", redLamp: "lantern_paper_red", warmLamp: "lantern_paper_warm", hangLamp: "hang_lantern",
  water: "water_8", lily: "lily_pad", grass: "grass", dirt: "dirt", bamboo: "bamboo", bambooLeaf: "bamboo_leaf", maple: "leaves_red", maple2: "leaves_amber", cherry: "blossom_leaves",
  cherry2: "blossom_white_leaves", pineLeaves: "pine_leaves", pineLog: "pine_log", cherryLog: "cherry_log", oakLog: "oak_log", oakLeaves: "oak_leaves", shoji: "pane_red",
  wall: "stone_wall", bridge: "bridge_plank", gold: "lantern_brass", barrel: "barrel", crate: "crate", bench: "bench_oak", table: "table_coffee_oak", note: "story_note", bell: "bell",
  pillarStone: "pillar_basalt_brick", pillarRed: "pillar_red_brick", glass: "glass", hay: "thatch", petals: "petals_white", tealPlaster: "plaster_teal", flowerPot: "flower_pot",
}).map(([k, v]) => [k, blockOf(v)]));

/** Pure function. The id of a stair or slab of a family, looked up by name. @example stair("slate_tile", 0) === ID.slate_tile_stair_n // true */
export const stair = (family, facing) => stairId(family, facing);
/** Pure function. A slab of a family; `top` for the upper half. @example slab("slate_tile") === ID.slate_tile_slab // true */
export const slab = (family, top = false) => slabId(family, top);

/**
 * Pure function. A hash in [0, 1) of integers, for the small variety of the town (which roof, which colour).
 *
 * @param {...number} ns
 * @returns {number}
 * @example roll(1, 2, 3) === roll(1, 2, 3) // true
 */
export function roll(...ns) {
  let h = 2166136261;
  for (const n of ns) { h ^= (n | 0) + 0x9e3779b9; h = Math.imul(h, 16777619); h ^= h >>> 15; }
  return ((h >>> 0) % 100000) / 100000;
}

/**
 * Command. A plain gable roof of tile stairs over a box: the ridge runs along u, the eaves are at v0 and v1 (local), `y` is the first roof layer (the eave).
 * The roof rises one block per block (a stair a step), overhangs by `over` cells and gets triangular gable ends filled with `gable` (the plaster under the roof).
 *
 * @param {object} f - frame @param {number} u0 @param {number} u1 - ridge ends (inclusive) @param {number} v0 @param {number} v1 - eaves (inclusive)
 * @param {number} y - height of the eave layer @param {{family?: string, over?: number, gable?: number|null}} [o]
 * @returns {number} y of the ridge layer
 */
export function gableRoof(f, u0, u1, v0, v1, y, {family = "slate_tile", over = 1, gable = P.white} = {}) {
  let a = v0 - over, b = v1 + over, h = y;
  for (; a < b; a++, b--, h++) {
    f.fill(u0 - over, h, a, u1 + over, h, a, stair(family, 2)); // the north slope climbs toward the south
    f.fill(u0 - over, h, b, u1 + over, h, b, stair(family, 0)); // the south slope climbs toward the north
    if (gable !== null && b - a > 1) for (const u of [u0, u1]) f.fill(u, h, a + 1, u, h, b - 1, gable);
  }
  if (a === b) { f.fill(u0 - over, h, a, u1 + over, h, a, ID[family]); return h; } // an odd span: one ridge row of whole tiles
  return h - 1;
}
