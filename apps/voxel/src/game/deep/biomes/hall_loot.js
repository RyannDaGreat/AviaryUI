/**
 * What the sarcophagus of the Column Hall holds (hall_blocks.js, table `pharaoh`). Rows are [item key, min, max, weight] (loot.js). The Sun Crown is always there (it is the relic: taking
 * anything out wakes the guardians, deep/biomes/hall_watch.js); the rest is gold, gems and now and then a good tool.
 */
const RELIC = [["sun_crown", 1, 1, 1]];
const GOLD = [["gnome_coin", 24, 48, 1]];
const GEMS = [["sunstone", 2, 4, 3], ["frostgem", 1, 3, 2]];
const TREASURE = [["slag_steel", 2, 4, 2], ["iron_pickaxe", 1, 1, 1], ["glimmer_wand", 1, 1, 1], ["treasure_map", 1, 1, 1]];

export const HALL_TABLES = {
  pharaoh: [
    {rows: RELIC, least: 1, spread: 1},
    {rows: GOLD, least: 1, spread: 1},
    {rows: GEMS, least: 1, spread: 2},
    {rows: TREASURE, least: 1, spread: 1, chance: 0.6},
  ],
};
