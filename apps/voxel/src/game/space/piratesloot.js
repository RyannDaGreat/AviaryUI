/**
 * Loot table of a wrecked raider's salvage canister, in the format of loot.js (`{rows, least, spread, chance}`; a row is [item key, min, max, weight]). Salvage is coins, metal and
 * ammunition; most wrecks also give something taken from other ships; now and then one holds a real prize. Plain data (loot.js imports it).
 */

/** Always: coins, metal, ammunition, a lens. */
const SALVAGE = [["gnome_coin", 6, 18, 6], ["copper_ingot", 2, 6, 3], ["iron_ingot", 2, 5, 3], ["glow_dust", 3, 8, 2], ["bolt", 6, 16, 2], ["powder_shell", 3, 8, 2], ["lens", 1, 2, 1.5]];
/** Half the wrecks: loot the raiders took from others. */
const TAKEN = [["sunstone", 1, 2, 2], ["frostgem", 1, 2, 2], ["lens_fragment", 1, 2, 1.5], ["zap_coil", 1, 1, 1], ["bolt_slinger", 1, 1, 0.8], ["hand_lantern", 1, 1, 1]];
/** One wreck in twelve: a prize. */
const PRIZE = [["cinder_cannon", 1, 1, 2], ["frost_spitter", 1, 1, 2], ["portal_gun", 1, 1, 0.5]];

export const PIRATE_TABLES = {pirate_haul: [{rows: SALVAGE, least: 2, spread: 3}, {rows: TAKEN, least: 1, spread: 2, chance: 0.5}, {rows: PRIZE, least: 1, spread: 1, chance: 0.08}]};
