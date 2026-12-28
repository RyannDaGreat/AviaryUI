/**
 * Loot tables of the furniture containers (loot.js merges them): what people keep in wardrobes, kitchens and flat-pack parcels. Rows are
 * [item key, min, max, weight].
 */
import {CATALOG} from "./catalog.js";

/** Wardrobes, dressers, nightstands, chests: cloth, small tools and a few coins. */
export const HOUSEHOLD_TABLE = [
  ["tuft", 2, 8, 5], ["fiber", 2, 8, 4], ["feather", 1, 4, 3], ["gnome_coin", 1, 3, 3], ["dye_blue", 1, 2, 1.5], ["dye_red", 1, 2, 1.5], ["dye_yellow", 1, 2, 1.5],
  ["torch", 2, 6, 2], ["stick", 3, 8, 2], ["rope", 1, 3, 1.5], ["hide_cap", 1, 1, 0.3], ["gnome_hat", 1, 1, 0.5], ["fluff_white", 1, 3, 1.5], ["fluff_blue", 1, 3, 1],
];
/** Kitchens and fridges: food. */
export const PANTRY_TABLE = [
  ["trail_loaf", 1, 3, 5], ["berries", 2, 8, 5], ["jelly_pop", 1, 3, 3], ["grilled_chop", 1, 2, 2], ["roasted_cap", 1, 2, 1.5], ["glow_stew", 1, 1, 0.8], ["gnome_coin", 1, 2, 1.5],
  ["carrot", 2, 5, 2.5], ["potato", 2, 5, 2.5], ["cookie", 1, 4, 1.5], ["baked_potato", 1, 2, 1.5], ["wheat_seeds", 2, 6, 1.5], // the larder (gaps/larder/)
];
/** Flat-pack parcels in the warehouse: one flat-pack piece each. */
export const FLATPACK_TABLE = CATALOG.filter(p => p.recipe && !p.wall && !p.ceiling && p.solid).map(p => [p.key, 1, 1, 1]);
