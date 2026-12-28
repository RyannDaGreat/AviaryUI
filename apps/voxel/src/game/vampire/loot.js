/**
 * Loot of the vampire castle, plugged into loot.js. A coffin (block `coffin`, loot `vampire_crypt`) holds what a sleeper kept: coins, old trinkets,
 * bones and a little light (a visitor of the castle needs it). The Lord's vault uses the dungeons' Relic Chests and the Vault Chests, which already hold
 * rare finds. A row is [item key, least, most, weight]; a table is a list of rolls (see loot.js TABLES).
 */

const KEEPSAKES = [["gnome_coin", 4, 12, 6], ["lumen_pearl", 1, 1, 1], ["moth_brooch", 1, 1, 1.2], ["old_compass", 1, 1, 0.8], ["salt_idol", 1, 1, 0.8], ["map_scrap", 1, 1, 1.2], ["tide_coin", 1, 3, 1.5]];
const REMAINS = [["bone", 2, 6, 5], ["vampire_fang", 1, 2, 2.5], ["hide", 1, 3, 1.5]];
const ARMS = [["iron_sword", 1, 1, 1.5], ["iron_vest", 1, 1, 1], ["iron_cap", 1, 1, 1], ["copper_sword", 1, 1, 2], ["hand_lantern", 1, 1, 1]];

/** Tables by name (the `loot` field of the Coffin). */
export const VAMPIRE_TABLES = {
  vampire_crypt: [{rows: REMAINS, least: 1, spread: 2}, {rows: KEEPSAKES, least: 1, spread: 3}, {rows: ARMS, least: 1, spread: 1, chance: 0.35}],
};
