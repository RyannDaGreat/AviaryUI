/**
 * Loot tables of the dungeon chests (blockdefs.js CHESTS), plugged into loot.js. Deeper is better (agents/plans/dungeons.md section 6): an Old
 * Chest (levels of danger 1 to 2) holds supplies and some metal, a Gilded Chest (danger 3 to 4) good gear, a Relic Chest (danger 5 and the
 * treasure chambers) rare guns, gems and trinkets. A row is [item key, least, most, weight]; a table is a list of rolls (see loot.js TABLES).
 */

const SUPPLIES = [["torch", 6, 14, 5], ["trail_loaf", 2, 4, 4], ["rope", 3, 8, 3], ["glow_stick", 2, 6, 3], ["bandage", 1, 3, 2], ["pebble", 8, 20, 2], ["bolt", 6, 14, 2]];
/** The key chest holds plain provisions only. */
const KEY_SUPPLIES = [["torch", 6, 14, 5], ["trail_loaf", 2, 4, 4], ["rope", 3, 8, 3], ["glow_stick", 2, 6, 3], ["bandage", 1, 3, 2]];
const METAL = [["copper_ingot", 2, 6, 4], ["iron_ingot", 2, 5, 3], ["gnome_coin", 4, 12, 5], ["glow_dust", 2, 6, 2]];
/** Stones, for the deeper chests (a tier 3 find). */
const STONES = [["sunstone", 1, 2, 1], ["frostgem", 1, 2, 1]];
const GEAR = [
  ["iron_pickaxe", 1, 1, 2], ["iron_sword", 1, 1, 2], ["iron_spade", 1, 1, 1], ["copper_vest", 1, 1, 1.5], ["iron_boots", 1, 1, 1], ["hand_lantern", 1, 1, 1.5],
  ["reel_hook", 1, 1, 1.2], ["leaf_glider", 1, 1, 1], ["bolt_slinger", 1, 1, 0.8],
];
/** A step above (the Gilded Chest): the lamp cap joins. */
const GEAR_GILDED = [...GEAR, ["lamp_cap", 1, 1, 1]];
const TRINKETS = [["lumen_pearl", 1, 1, 1], ["glass_acorn", 1, 1, 1], ["salt_idol", 1, 1, 1], ["moth_brooch", 1, 1, 0.8], ["old_compass", 1, 1, 0.6], ["map_scrap", 1, 1, 1]];
export const RARE = [["zap_coil", 1, 1, 1], ["frost_spitter", 1, 1, 1], ["cinder_cannon", 1, 1, 0.8], ["glimmer_wand", 1, 1, 1], ["sunstone", 2, 4, 1.5], ["frostgem", 2, 4, 1.5]];
/** The Gilded Chest's one rare find: a wand or a stone (the relic arms are for the Relic Chest). */
const RARE_GILDED = [["glimmer_wand", 1, 1, 1], ["sunstone", 2, 4, 1.5], ["frostgem", 2, 4, 1.5]];

/**
 * What a boss leaves besides its own drops, by boss id (enemies/delve.js): a piece that belongs to it (a forge warden a cinder cannon, a rime stag frost). Other bosses use RARE.
 * Rows are [item key, least, most, weight].
 */
export const BOSS_RARE = {
  moss_colossus: [["glimmer_wand", 1, 1, 1], ["sunstone", 1, 2, 2]],
  scarab_matriarch: [["sunstone", 2, 4, 3], ["glimmer_wand", 1, 1, 1]],
  drowned_matron: [["frostgem", 1, 3, 2], ["glimmer_wand", 1, 1, 1]],
  forge_warden: [["cinder_cannon", 1, 1, 2], ["sunstone", 1, 3, 1]],
  gale_herald: [["frost_spitter", 1, 1, 2], ["frostgem", 2, 4, 1]],
  rime_stag: [["frost_spitter", 1, 1, 1], ["frostgem", 2, 4, 2]],
  ore_maw: [["sunstone", 2, 4, 2], ["frostgem", 1, 2, 1]],
  bastion_marshal: [["zap_coil", 1, 1, 2], ["sunstone", 1, 2, 1]],
  culvert_behemoth: [["zap_coil", 1, 1, 1], ["glimmer_wand", 1, 1, 1]],
};

/** Tables by name (the `loot` field of the chest blocks). */
export const DUNGEON_TABLES = {
  dungeon_1: [{rows: SUPPLIES, least: 2, spread: 2}, {rows: METAL, least: 1, spread: 2}, {rows: GEAR, least: 1, spread: 1, chance: 0.35}, {rows: TRINKETS, least: 1, spread: 1, chance: 0.3}],
  dungeon_2: [{rows: SUPPLIES, least: 1, spread: 2}, {rows: METAL, least: 2, spread: 3}, {rows: GEAR_GILDED, least: 1, spread: 2}, {rows: TRINKETS, least: 1, spread: 2, chance: 0.6}, {rows: RARE_GILDED, least: 1, spread: 1, chance: 0.15}],
  dungeon_key: [{rows: [["dg_key", 1, 1, 1]], least: 1, spread: 1}, {rows: KEY_SUPPLIES, least: 1, spread: 2}],
  dungeon_3: [{rows: METAL, least: 2, spread: 2}, {rows: STONES, least: 1, spread: 1}, {rows: GEAR_GILDED, least: 1, spread: 2}, {rows: TRINKETS, least: 2, spread: 2}, {rows: RARE, least: 1, spread: 1, chance: 0.6}],
};

/**
 * Pure function. A weighted pick of a loot row.
 *
 * @param {Array<[string, number, number, number]>} rows - [item key, least, most, weight]
 * @param {number} u - a random number in [0, 1)
 * @returns {[string, number, number, number]}
 * @example pickRow([["a", 1, 1, 1], ["b", 1, 1, 3]], 0.1)[0] // "a"
 * @example pickRow([["a", 1, 1, 1], ["b", 1, 1, 3]], 0.5)[0] // "b"
 */
export function pickRow(rows, u) {
  let at = u * rows.reduce((t, r) => t + r[3], 0);
  for (const r of rows) if ((at -= r[3]) < 0) return r;
  return rows[rows.length - 1];
}
