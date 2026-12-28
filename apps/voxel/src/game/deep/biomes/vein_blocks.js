/**
 * Blocks of the Vein Terraces (deep/biomes/vein_terraces.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `vein294`).
 *
 *  - Gold Ore and Silver Ore: the two rich strata at the bottom of the pit. A copper pick cuts them.
 *  - Gold Block: what the giant nugget in the Motherlode is made of. It gleams (it gives a little light), so the nugget shows from far across the pit.
 */

/** Light (0 to 15) of the gold ore's flecks, of the silver ore's and of a gold block. The rich strata and the nugget are what the eye finds first in a black pit. */
const GOLD_GLEAM = 4, SILVER_GLEAM = 3, BLOCK_GLEAM = 10;
/** Pick strength (blocks.js tier) of the ores and of the gold block: copper cuts the ores, iron the block. */
const ORE_TIER = 2, BLOCK_TIER = 3;
/** Chance that a gold ore gives a second nugget. */
const SECOND_NUGGET = 0.5;

export const VEIN_BLOCKS = [
  ["gold_ore", "Gold Ore", "gold_ore", {hardness: 3.2, drop: "gold_nugget", bonusDrop: ["gold_nugget", SECOND_NUGGET], tool: "pick", tier: ORE_TIER, sound: "stone", color: "#e9b93f", lightColor: "#ffd36a", light: GOLD_GLEAM, cat: "ores",
    desc: "Stone shot through with gold. It gleams a little in the dark."}],
  ["silver_ore", "Silver Ore", "silver_ore", {hardness: 3, drop: "silver_lump", tool: "pick", tier: ORE_TIER, sound: "stone", color: "#c9d2de", lightColor: "#dfe9ff", light: SILVER_GLEAM, cat: "ores",
    desc: "Stone with bright white metal in it. It gleams faintly."}],
  ["gold_block", "Gold Block", "gold_block", {hardness: 4, tool: "pick", tier: BLOCK_TIER, sound: "stone", color: "#f0bf3c", lightColor: "#ffd36a", light: BLOCK_GLEAM, cat: "build",
    desc: "Solid gold. It gleams, and it gives a little light."}],
];
