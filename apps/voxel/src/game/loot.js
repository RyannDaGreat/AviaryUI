/**
 * Loot for crates that structures generate. The contents are a pure function of the world seed and the crate position,
 * so the same crate always holds the same things until someone takes them.
 */
import {hash3, rand01, seedToInt} from "./noise.js";
import {ITEM, items} from "./items.js";
import {packTarget} from "./finds/registry.js";
import {PLACES, needRolls} from "./loot/places.js";
import {SHELF_TABLES} from "./shelves/tables.js"; // the bookshelves: one table per place (shelves/place.js)
import {HOUSEHOLD_TABLE, PANTRY_TABLE, FLATPACK_TABLE} from "./furniture/household.js";
import {BIOMES2_TABLES} from "./biomes2/loot.js";
import {MILITARY_TABLES} from "./military/loot.js";
import {DUNGEON_TABLES} from "./dungeons/loot.js";
import {LUNAR_CACHE_TABLE} from "./space/tubeblocks.js";
import {MOON_TABLES} from "./space/moonloot.js";
import {PIRATE_TABLES} from "./space/piratesloot.js";
import {VAMPIRE_TABLES} from "./vampire/loot.js";
import {CINDER_TABLES} from "./worlds/cinder/loot.js";
import {HOARD_TABLES} from "./deep/biomes/hoard_loot.js";
import {CAMP_TABLES} from "./deep/biomes/camp_loot.js";
import {DIG_TABLES_LOOT} from "./deep/biomes/dig_loot.js";
import {SILK_TABLES} from "./deep/biomes/silk_loot.js";
import {HALL_TABLES} from "./deep/biomes/hall_loot.js";
import {MAZE_TABLES} from "./deep/biomes/spore_loot.js";
import {MOON_TABLES as MEADOW_TABLES} from "./deep/biomes/moon_loot.js";
import {CLAY_TABLES} from "./deep/biomes/clay_loot.js";
import {FRONT_TABLES} from "./front/loot.js";
import {STORY_TABLES} from "./loot/stories.js"; // the story chests (loot/chests.js)
import {scaledCount} from "./smart/tiers.js"; // a hostile site's chests hold more the higher its threat tier (smart/tiers.js TABLE_THREAT)
import {SURVEY_TABLES} from "./liminal/survey/loot.js"; // what the Backrooms survey left in its boxes (liminal/survey/sites.js names the table by position)
import {GIANT_SEAT_TABLES} from "./giantseats/loot.js"; // what lies down the side of a giant's seat (trail.js names the table by position)
import {WILD_TABLES} from "./wild/tables.js"; // chests of the wild places (wild/loot.js names the table of each)

/*
 * What a container holds follows who owns the place (agents/reports/loot295_rules.md): every table has a row in loot/places.js (themes, tier, size, needs), every item has tags in
 * loot/itemthemes.js, and tests/loot_rules.mjs fails when a table holds an item that does not belong. A row is [item key, min, max, weight].
 */
/** The plain Storage Crate (a prop in camps, mines, shops, ships): everyday supplies, always 2 stacks. */
const SUPPLIES = [
  ["torch", 6, 16, 5], ["rope", 3, 8, 4], ["coal", 4, 10, 5], ["trail_loaf", 2, 4, 3], ["berries", 3, 8, 3], ["pebble", 10, 24, 3],
  ["glow_stick", 2, 5, 2], ["fiber", 6, 14, 2], ["hide", 2, 4, 1.5], ["bridge_roll", 1, 2, 1], ["pail", 1, 1, 1],
];
/** Raw metal and a coin or two: 1 to 3 stacks of a plain crate. */
const MATERIALS = [["copper_ingot", 2, 5, 4], ["copper_lump", 3, 6, 3], ["iron_lump", 2, 6, 3], ["gnome_coin", 3, 8, 4], ["glow_dust", 3, 6, 2], ["flint_steel", 1, 1, 1]];
/** Plain hand tools and hide gear, one piece found at about 60% durability, in a third of the crates. */
const GEAR = [
  ["copper_pickaxe", 1, 1, 3], ["copper_hatchet", 1, 1, 2], ["copper_sword", 1, 1, 2], ["hide_vest", 1, 1, 2], ["hide_cap", 1, 1, 2], ["hide_boots", 1, 1, 2], ["copper_vest", 1, 1, 1], ["copper_cap", 1, 1, 1],
];
/** The old chest of a house, maze or ruin with no story of its own (blocks with `loot: "vault"`): a purse, a lamp and the keepsakes someone put away. */
const VAULT_CHANGE = [["gnome_coin", 3, 9, 5], ["torch", 4, 10, 2], ["glow_stick", 2, 5, 2], ["salt_lamp", 1, 2, 1]];
const VAULT_KEEPSAKES = [
  ["lumen_pearl", 1, 1, 1.4], ["glass_acorn", 1, 1, 1.6], ["brass_whistle", 1, 1, 1.6], ["salt_idol", 1, 1, 1.4], ["tide_coin", 1, 3, 1.6], ["moth_brooch", 1, 1, 1],
  ["old_compass", 1, 1, 0.8], ["map_scrap", 1, 1, 2.4], ["wayfarer_map", 1, 1, 0.7], ["moon_glass", 2, 4, 1.2], ["star_marble", 2, 4, 1.2],
];
/** Old urns (blocks with `loot: "urn"`): small things people left behind. */
const URN_TABLE = [
  ["gnome_coin", 1, 4, 6], ["glass_acorn", 1, 1, 1], ["tide_coin", 1, 2, 1], ["brass_whistle", 1, 1, 0.8], ["glow_dust", 2, 5, 3], ["map_scrap", 1, 1, 0.8],
];
/** Treasure maps (finds/treasure.js): the chest buried at an X. Coins always, keepsakes and stones, now and then a map to the next one. */
const TREASURE_COINS = [["gnome_coin", 10, 24, 1]];
const TREASURE_TRINKETS = [
  ["lumen_pearl", 1, 2, 2], ["glass_acorn", 1, 2, 2], ["brass_whistle", 1, 1, 1.6], ["salt_idol", 1, 1, 1.6], ["tide_coin", 2, 5, 2], ["moth_brooch", 1, 1, 1.2],
  ["old_compass", 1, 1, 1], ["sunstone", 1, 3, 2], ["frostgem", 1, 3, 2], ["map_scrap", 1, 1, 1], ["shard_rose", 1, 2, 0.8], ["shard_amber", 1, 2, 0.8], ["shard_azure", 1, 2, 0.8],
];
const TREASURE_NEXT = [["treasure_map", 1, 1, 1], ["wayfarer_map", 1, 1, 1]];
/**
 * Tables by name. Each is a list of rolls {rows, stacks: [least, spread], chance}: a roll adds `least` to `least + spread - 1` stacks
 * from its rows, and happens with probability `chance` (default always).
 */
export const TABLES = {
  crate: [{rows: SUPPLIES, least: 2, spread: 1}, {rows: MATERIALS, least: 1, spread: 3}, {rows: GEAR, least: 1, spread: 1, chance: 0.35}],
  vault: [{rows: VAULT_CHANGE, least: 2, spread: 2}, {rows: VAULT_KEEPSAKES, least: 2, spread: 3}],
  urn: [{rows: URN_TABLE, least: 1, spread: 3}],
  treasure: [{rows: TREASURE_COINS, least: 1, spread: 1}, {rows: TREASURE_TRINKETS, least: 3, spread: 3}, {rows: TREASURE_NEXT, least: 1, spread: 1, chance: 0.4}],
  household: [{rows: HOUSEHOLD_TABLE, least: 1, spread: 3}],
  pantry: [{rows: PANTRY_TABLE, least: 1, spread: 3}],
  flatpack: [{rows: FLATPACK_TABLE, least: 1, spread: 2}],
  none: [], // storage the player builds starts empty: Barrel, Mailbox, Armor Stand, Piggy Bank (gaps/keeps/)
  ...BIOMES2_TABLES,
  ...MILITARY_TABLES,
  ...DUNGEON_TABLES,
  lunar_cache: LUNAR_CACHE_TABLE,
  glider_rack: [{rows: [["hang_glider", 1, 1, 1]], least: 3, spread: 1}], // three folded wings on the summit rack (landmarks/gliderrack.js)
  ...MOON_TABLES,
  ...PIRATE_TABLES,
  ...VAMPIRE_TABLES,
  ...CINDER_TABLES,
  ...HOARD_TABLES,
  ...CAMP_TABLES,
  ...DIG_TABLES_LOOT,
  ...SILK_TABLES,
  ...HALL_TABLES,
  ...MAZE_TABLES,
  ...MEADOW_TABLES,
  ...CLAY_TABLES,
  ...FRONT_TABLES,
  ...WILD_TABLES,
  ...GIANT_SEAT_TABLES,
  ...SURVEY_TABLES,
  ...STORY_TABLES,
  ...SHELF_TABLES,
};
/** Query. Item keys that some loot table can hold. @example lootKeys().has("torch") // true */
export const lootKeys = () => new Set(Object.values(TABLES).flat().flatMap(roll => roll.rows.map(row => row[0])));
/** Slots in a crate (block flag `container`). */
const CRATE_SLOTS = 27;
/** The salt of the roll that rounds a threat tier's stack count (far from the salts `next` uses, so it moves no other roll). */
const SCALE_SALT = 100000;
/** A tool or gun found in a crate has this share of its full durability (so a find is not a full-power item). */
const FOUND_DURABILITY_SHARE = 0.6;

/**
 * Pure function. Stacks in a generated crate (27 slots, nulls for empty): the table's rolls, then the basics its place guarantees (loot/places.js `needs`).
 *
 * @param {string|number} seed
 * @param {number} x @param {number} y @param {number} z - crate position
 * @param {"crate"|"vault"|"urn"} [table] - which loot table (the `loot` field of the block, default the plain crate)
 * @returns {Array<{id: number, n: number, dur?: number}|null>}
 *
 * @example lootFor("penguin", 1, 40, 2).filter(Boolean).length >= 3 // true
 */
export function lootFor(seed, x, y, z, table = "crate") {
  const s = seedToInt(seed);
  const roll = salt => rand01(hash3(s, x * 64 + salt, y, z));
  const slots = Array(CRATE_SLOTS).fill(null);
  if (!TABLES[table]) throw new Error(`unknown loot table "${table}"`);
  let salt = 1;
  const next = () => roll(salt++);
  for (const {rows, least, spread, chance = 1} of [...TABLES[table], ...needRolls(PLACES[table]?.needs)]) { // the place's guaranteed basics come last (loot/places.js)
    if (next() >= chance) continue;
    const total = rows.reduce((sum, r) => sum + r[3], 0);
    const count = scaledCount(table, least + Math.floor(next() * spread), roll(SCALE_SALT)); // its own roll: the rolls of every other table are unchanged
    for (let i = 0; i < count; i++) {
      let r = next() * total, row = rows[0];
      for (const t of rows) { r -= t[3]; if (r <= 0) { row = t; break; } }
      const n = row[1] + Math.floor(next() * (row[2] - row[1] + 1));
      const start = Math.floor(next() * CRATE_SLOTS);
      let free = slots.findIndex((v, k) => !v && k >= start);
      if (free < 0) free = slots.findIndex(v => !v);
      if (free < 0) break; // the container is full (CRATE_SLOTS): a hard limit of the container block
      const id = ITEM[row[0]], full = items[id].dur;
      if (row[0] === "map_scrap") slots[free] = {id, n: 1, dur: packTarget(x, z)}; // the scrap remembers where it was found; see finds/registry.js scrapTarget
      else if (full && items[id].stack === 1) slots[free] = {id, n: 1, dur: Math.ceil(full * FOUND_DURABILITY_SHARE)};
      else slots[free] = {id, n};
    }
  }
  return slots;
}
