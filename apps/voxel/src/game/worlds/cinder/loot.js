/**
 * Loot of the Cinder Keep, plugged into loot.js. A Reliquary (block `cn_reliquary`, loot `cinder_keep`) holds what the keep's people stored: the world's metals and
 * shards, food that keeps, a few keepsakes and, now and then, a finished tool. A row is [item key, least, most, weight]; a table is a list of rolls (see loot.js TABLES).
 */

const METALS = [["cn_cinder_chunk", 2, 5, 5], ["cn_ember_shard", 2, 6, 5], ["cn_cinder_ingot", 1, 3, 2.5], ["iron_ingot", 1, 3, 3], ["coal", 3, 8, 4]];
const STORES = [["cn_glowcap", 3, 8, 5], ["trail_loaf", 1, 3, 2], ["cn_frame", 2, 4, 1.5], ["torch", 4, 10, 2]];
const KEEPSAKES = [["gnome_coin", 4, 12, 6], ["lumen_pearl", 1, 1, 1], ["old_compass", 1, 1, 0.8], ["map_scrap", 1, 1, 1.2], ["bone", 2, 5, 2]];
const TOOLS = [["cn_pickaxe", 1, 1, 1], ["cn_sword", 1, 1, 1], ["iron_sword", 1, 1, 1.5], ["iron_vest", 1, 1, 1], ["flint_steel", 1, 1, 2]];

/** Tables by name (the `loot` field of the Reliquary). */
export const CINDER_TABLES = {
  cinder_keep: [{rows: METALS, least: 1, spread: 2}, {rows: STORES, least: 1, spread: 2}, {rows: KEEPSAKES, least: 0, spread: 2, chance: 0.7}, {rows: TOOLS, least: 1, spread: 1, chance: 0.35}],
};
