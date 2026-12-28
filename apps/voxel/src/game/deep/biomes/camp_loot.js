/**
 * What the chests of the hostile camps hold (deep/biomes/camps2.js): the Bandit Strongbox, the Smuggler Cache and the Cult Altar. Rows are [item key, min, max, weight] (loot.js).
 * Less than a hoard (a camp is easier to find than a lair), and each has its own flavour: a bandit's take, a smuggler's small goods, a cult's offerings.
 */
const BANDIT_TAKE = [["gnome_coin", 6, 14, 1]];
const BANDIT_GOODS = [["rope", 1, 3, 2], ["trail_loaf", 1, 3, 2], ["pebble", 4, 10, 2], ["tide_coin", 1, 3, 1.5], ["old_compass", 1, 1, 1], ["sunstone", 1, 2, 1.5]];
const BANDIT_GEAR = [["iron_sword", 1, 1, 2], ["iron_boots", 1, 1, 1.5], ["bolt_slinger", 1, 1, 1.5], ["hand_lantern", 1, 1, 1.5], ["pocket_pistol", 1, 1, 1]];

const SMUGGLER_TAKE = [["gnome_coin", 8, 20, 1]];
const SMUGGLER_GOODS = [["tide_coin", 2, 6, 2], ["lumen_pearl", 1, 2, 1.5], ["glass_acorn", 1, 2, 1.5], ["brass_whistle", 1, 1, 1], ["salt_idol", 1, 1, 1], ["moon_glass", 1, 4, 1], ["star_marble", 1, 4, 1], ["rope", 2, 5, 1.5]];
const SMUGGLER_MAP = [["treasure_map", 1, 1, 1]];

const CULT_TAKE = [["gnome_coin", 6, 16, 1]];
const CULT_OFFERINGS = [["bone", 2, 6, 2], ["moth_brooch", 1, 1, 1.2], ["salt_idol", 1, 1, 1.2], ["frostgem", 1, 3, 1.5], ["sunstone", 1, 3, 1.5], ["star_marble", 1, 3, 1]];
const CULT_RARE = [["glimmer_wand", 1, 1, 2], ["lamp_cap", 1, 1, 2]];

export const CAMP_TABLES = {
  bandit_stash: [
    {rows: BANDIT_TAKE, least: 1, spread: 1},
    {rows: BANDIT_GOODS, least: 2, spread: 2},
    {rows: BANDIT_GEAR, least: 1, spread: 1, chance: 0.5},
  ],
  smuggler: [
    {rows: SMUGGLER_TAKE, least: 1, spread: 1},
    {rows: SMUGGLER_GOODS, least: 2, spread: 3},
    {rows: SMUGGLER_MAP, least: 1, spread: 1, chance: 0.25},
  ],
  cult: [
    {rows: CULT_TAKE, least: 1, spread: 1},
    {rows: CULT_OFFERINGS, least: 2, spread: 2},
    {rows: CULT_RARE, least: 1, spread: 1, chance: 0.3},
  ],
};
