/**
 * What the cocoons of the Silk Warren hold (silk_blocks.js). Rows are [item key, min, max, weight] (loot.js). A plain cocoon is a spider's pantry: string, bones, a few coins.
 * A cocooned traveler still has a pack: coins, a tool or a piece of gear, food and bandages, now and then something rare.
 */
const PANTRY = [["string", 2, 5, 3], ["bone", 1, 3, 2], ["bandage", 1, 2, 1.5], ["trail_loaf", 1, 2, 1.5], ["torch", 2, 6, 2], ["rope", 1, 3, 1.5]];
const PANTRY_COINS = [["gnome_coin", 2, 8, 1]];
const PACK_COINS = [["gnome_coin", 10, 26, 1]];
const PACK_GOODS = [["bandage", 2, 4, 2], ["trail_loaf", 2, 4, 2], ["torch", 6, 14, 2], ["rope", 3, 6, 1.5], ["hand_lantern", 1, 1, 1], ["old_compass", 1, 1, 1], ["sunstone", 1, 2, 1.2]];
const PACK_GEAR = [["iron_sword", 1, 1, 2], ["iron_pickaxe", 1, 1, 2], ["iron_boots", 1, 1, 1], ["copper_vest", 1, 1, 1.5], ["bolt_slinger", 1, 1, 1], ["reel_hook", 1, 1, 1]];
const PACK_RARE = [["lamp_cap", 1, 1, 2], ["glimmer_wand", 1, 1, 2], ["treasure_map", 1, 1, 1.5]];

export const SILK_TABLES = {
  cocoon: [
    {rows: PANTRY, least: 1, spread: 3},
    {rows: PANTRY_COINS, least: 1, spread: 1, chance: 0.5},
  ],
  cocoon_victim: [
    {rows: PACK_COINS, least: 1, spread: 1},
    {rows: PACK_GOODS, least: 2, spread: 3},
    {rows: PACK_GEAR, least: 1, spread: 1, chance: 0.7},
    {rows: PACK_RARE, least: 1, spread: 1, chance: 0.3},
  ],
};
