/**
 * Loot tables of Vesper Keep, merged into loot.js `TABLES`. A row is [item key, min, max, weight]; a roll adds `least` to `least + spread - 1` stacks.
 * - keep: chests lying about the keep: coins, metal, light, a little gear.
 * - keep_key: a chest that holds the brass key (always) and a few supplies.
 * - keep_treasure: the treasury under the boss hall: coins, gems, shards, the better gear.
 */
const KEEP_ROWS = [
  ["gnome_coin", 3, 9, 5], ["iron_ingot", 1, 3, 3], ["plate_scrap", 1, 3, 3], ["iron_link", 1, 2, 2], ["torch", 6, 14, 3], ["coal", 3, 8, 3],
  ["trail_loaf", 2, 4, 2], ["glow_stick", 2, 4, 2], ["loose_page", 1, 3, 2], ["iron_sword", 1, 1, 0.5], ["iron_cap", 1, 1, 0.6],
];
const TREASURE_ROWS = [
  ["gnome_coin", 12, 24, 5], ["iron_ingot", 3, 6, 3], ["sunstone", 2, 4, 2], ["frostgem", 2, 4, 2], ["shard_rose", 1, 3, 1.5],
  ["shard_amber", 1, 3, 1.5], ["shard_jade", 1, 3, 1.5], ["shard_teal", 1, 3, 1.5], ["shard_azure", 1, 3, 1.5], ["shard_violet", 1, 3, 1.5],
  ["iron_vest", 1, 1, 1], ["iron_boots", 1, 1, 1], ["bolt_slinger", 1, 1, 0.8], ["moon_stew", 2, 4, 1.5],
];

export const BIOMES2_TABLES = {
  keep: [{rows: KEEP_ROWS, least: 2, spread: 3}],
  keep_key: [{rows: [["brass_key", 1, 1, 1]], least: 1, spread: 1}, {rows: KEEP_ROWS, least: 1, spread: 2}],
  keep_treasure: [{rows: TREASURE_ROWS, least: 5, spread: 3}],
};
