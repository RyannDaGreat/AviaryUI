/**
 * Loot tables of the chests in wild places (data only, so loot.js can import it without loading the planners). A row is [item key, min, max, weight] (see loot.js).
 * The chests are plain vault chests in the world; wild/loot.js wildTableAt names the table of the one at a position.
 */

/** Camp: a trapper's stores. */
const CAMP = [
  ["trail_loaf", 2, 5, 4], ["berries", 3, 8, 3], ["hide", 2, 6, 4], ["fiber", 4, 10, 3], ["rope", 3, 8, 3], ["torch", 4, 10, 3], ["coal", 3, 8, 2], ["pebble", 8, 20, 2],
  ["bolt", 4, 10, 2], ["copper_hatchet", 1, 1, 1.2], ["hide_vest", 1, 1, 1], ["hide_boots", 1, 1, 1], ["hand_lantern", 1, 1, 0.5], ["old_compass", 1, 1, 0.5],
];
/** Wreck: what a crew left in the hold. */
const WRECK = [
  ["gnome_coin", 4, 12, 5], ["tide_coin", 1, 3, 3], ["brass_whistle", 1, 1, 1.4], ["rope", 4, 10, 3], ["powder_shell", 3, 7, 2], ["old_compass", 1, 1, 1.2],
  ["map_scrap", 1, 1, 2], ["salt_idol", 1, 1, 1], ["lumen_pearl", 1, 1, 0.8], ["bridge_roll", 1, 2, 1.5],
];
/** Old foundations: small things left under the stones. */
const RUIN = [
  ["gnome_coin", 3, 8, 5], ["glass_acorn", 1, 1, 1.4], ["moth_brooch", 1, 1, 1], ["glow_dust", 2, 5, 2.5], ["map_scrap", 1, 1, 1.5],
  ["spore", 2, 4, 1.5], ["copper_pickaxe", 1, 1, 0.8], ["wayfarer_map", 1, 1, 0.5],
];
/** Crashed ship: salvage. */
const SHIP = [
  ["copper_ingot", 3, 8, 4], ["iron_ingot", 2, 6, 3], ["slag_chunk", 2, 6, 2], ["lens", 1, 2, 2], ["glow_stick", 3, 7, 3], ["zap_coil", 1, 1, 1.4], ["hand_lantern", 1, 1, 1],
  ["lamp_cap", 1, 1, 0.8], ["pointer", 1, 1, 1], ["portal_gun", 1, 1, 0.3],
];

/** Loot tables by name (merged into loot.js TABLES). */
export const WILD_TABLES = {
  wild_camp: [{rows: CAMP, least: 4, spread: 3}],
  wild_wreck: [{rows: WRECK, least: 4, spread: 3}],
  wild_ruin: [{rows: RUIN, least: 3, spread: 3}],
  wild_ship: [{rows: SHIP, least: 4, spread: 3}],
};
