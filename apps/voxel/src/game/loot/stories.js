/**
 * Loot tables of the story chests (loot/chests.js): the clock hall's Brass Chest, the cathedral's Reliquary Chest, the salt chapel's Salt Chest and the ossuary's Bone Chest. Rows are
 * [item key, min, max, weight]; a table is a list of rolls {rows, least, spread, chance} (loot.js). What each place's owner would keep is in loot/places.js.
 */

/** The clock hall: brass and iron from its works, and the tools of whoever kept the machine going. */
const WORKS = [["copper_ingot", 2, 5, 4], ["iron_ingot", 2, 5, 4], ["slag_steel", 1, 3, 2], ["iron_link", 2, 5, 2], ["plate_scrap", 2, 4, 2]];
const WORKS_COINS = [["gnome_coin", 4, 12, 1]];
const MECHANIC_TOOLS = [["iron_pickaxe", 1, 1, 1.5], ["iron_spade", 1, 1, 1], ["hand_lantern", 1, 1, 1.5], ["fuse_lighter", 1, 1, 1.5], ["reel_hook", 1, 1, 1]];

/** The cathedral: relics, offerings and pages of the cloister. */
const CATHEDRAL_COINS = [["gnome_coin", 4, 12, 1]];
const RELICS = [["salt_idol", 1, 1, 1.5], ["lumen_pearl", 1, 1, 1.5], ["moth_brooch", 1, 1, 1.2], ["glass_acorn", 1, 1, 1.5], ["tide_coin", 1, 3, 2], ["old_compass", 1, 1, 0.8]];
const CLOISTER_PAGES = [["loose_page", 1, 3, 3], ["map_scrap", 1, 1, 1]];

/** The salt chapel: small offerings of the salt road. */
const CHAPEL_COINS = [["gnome_coin", 2, 6, 1]];
const OFFERINGS = [["salt_idol", 1, 1, 2], ["salt_lamp", 1, 2, 2], ["lumen_pearl", 1, 1, 1], ["glass_acorn", 1, 1, 1], ["moon_glass", 2, 4, 1.5], ["tide_coin", 1, 2, 1.5]];

/** The ossuary: what a bone king gathered. */
const OSSUARY_COINS = [["gnome_coin", 6, 16, 1]];
const REMAINS = [["bone", 3, 6, 5], ["vampire_fang", 1, 2, 2]];
const OLD_ARMS = [["iron_sword", 1, 1, 2], ["iron_vest", 1, 1, 1], ["iron_cap", 1, 1, 1], ["plate_scrap", 2, 4, 1.5]];
const OSSUARY_KEEPSAKES = [["loose_page", 1, 2, 1.5], ["moth_brooch", 1, 1, 1], ["salt_idol", 1, 1, 1]];

export const STORY_TABLES = {
  clockwork_vault: [{rows: WORKS, least: 2, spread: 2}, {rows: WORKS_COINS, least: 1, spread: 1}, {rows: MECHANIC_TOOLS, least: 1, spread: 1, chance: 0.5}],
  cathedral_relics: [{rows: CATHEDRAL_COINS, least: 1, spread: 1}, {rows: RELICS, least: 2, spread: 2}, {rows: CLOISTER_PAGES, least: 1, spread: 1, chance: 0.6}],
  chapel_offerings: [{rows: CHAPEL_COINS, least: 1, spread: 1}, {rows: OFFERINGS, least: 1, spread: 3}],
  ossuary_hoard: [{rows: OSSUARY_COINS, least: 1, spread: 1}, {rows: REMAINS, least: 1, spread: 2}, {rows: OLD_ARMS, least: 1, spread: 1, chance: 0.5}, {rows: OSSUARY_KEEPSAKES, least: 1, spread: 2}],
};
