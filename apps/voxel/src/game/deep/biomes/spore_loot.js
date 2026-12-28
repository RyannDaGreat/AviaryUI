/**
 * What a Spore Cache holds (spore_blocks.js): a dead end of the Spore Maze is a small reward for the wrong turn. Rows are [item key, min, max, weight] (loot.js). A few coins, light and food,
 * now and then something for the way (a glow stick to mark a turn, a rope) and, rarely, something good.
 */
const CACHE_COINS = [["gnome_coin", 3, 9, 1]];
const CACHE_GOODS = [["glow_stick", 3, 8, 3], ["torch", 4, 10, 2], ["trail_loaf", 1, 3, 2], ["bandage", 1, 3, 2], ["rope", 2, 6, 1.5], ["moon_spore", 1, 3, 1.5], ["lumen_resin", 1, 2, 1]];
const CACHE_RARE = [["hand_lantern", 1, 1, 1.5], ["lamp_cap", 1, 1, 1], ["old_compass", 1, 1, 1.5], ["treasure_map", 1, 1, 1]];

export const MAZE_TABLES = {
  maze_cache: [
    {rows: CACHE_COINS, least: 1, spread: 1},
    {rows: CACHE_GOODS, least: 1, spread: 2},
    {rows: CACHE_RARE, least: 1, spread: 1, chance: 0.18},
  ],
};
