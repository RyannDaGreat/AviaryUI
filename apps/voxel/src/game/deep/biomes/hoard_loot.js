/**
 * What a hoard chest holds (the chest of a nook lair, deep/biomes/nooks.js `lair`). Rows are [item key, min, max, weight] (loot.js). Coins always, trinkets and gems, a piece of
 * gear most of the time, now and then something rare, and, one time in three, a blank Treasure Map: read below ground it points at a nook (finds/treasure.js).
 */
const HOARD_COINS = [["gnome_coin", 14, 30, 1]];
const HOARD_TRINKETS = [
  ["lumen_pearl", 1, 2, 2], ["glass_acorn", 1, 2, 2], ["brass_whistle", 1, 1, 1.4], ["salt_idol", 1, 1, 1.4], ["tide_coin", 2, 5, 2], ["moth_brooch", 1, 1, 1.2],
  ["old_compass", 1, 1, 1], ["sunstone", 1, 3, 2], ["frostgem", 1, 3, 2], ["moon_glass", 2, 5, 1], ["star_marble", 2, 5, 1],
];
const HOARD_GEAR = [
  ["iron_pickaxe", 1, 1, 2], ["iron_sword", 1, 1, 2], ["iron_spade", 1, 1, 1], ["copper_vest", 1, 1, 1.5], ["iron_boots", 1, 1, 1], ["bolt_slinger", 1, 1, 1.5],
  ["hand_lantern", 1, 1, 1.5], ["reel_hook", 1, 1, 1], ["leaf_glider", 1, 1, 1],
];
const HOARD_RARE = [["lamp_cap", 1, 1, 2], ["glimmer_wand", 1, 1, 2]];
const HOARD_MAP = [["treasure_map", 1, 1, 1]];

/** Chance that a hoard holds a blank Treasure Map. */
export const HOARD_MAP_CHANCE = 1 / 3;

export const HOARD_TABLES = {
  hoard: [
    {rows: HOARD_COINS, least: 1, spread: 1},
    {rows: HOARD_TRINKETS, least: 3, spread: 3},
    {rows: HOARD_GEAR, least: 1, spread: 1, chance: 0.8},
    {rows: HOARD_RARE, least: 1, spread: 1, chance: 0.45},
    {rows: HOARD_MAP, least: 1, spread: 1, chance: HOARD_MAP_CHANCE},
  ],
};
