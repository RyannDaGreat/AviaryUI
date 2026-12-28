/**
 * Where the lights are found. A chest of a table may hold one extra light, rolled from the world seed and the chest position (the same chest always holds the same
 * thing until someone takes it). Only worlds of ERA_LIGHTS or later have these finds: a chest of an older world holds exactly what it always held.
 *
 * Two kinds of rows: by TABLE (the loot table of the chest, loot.js) and by WILD PLACE (the type of the wild place the chest stands in, wild/loot.js), because an
 * abandoned mine and a ruin field share one table. The chances are the owner-facing "where do I find one": rare, and near the place that fits the light (the Miner's
 * Flashlight in mines and diggers' crates, the Sun Lens on the high alpine huts and summit racks, the Magma Lantern in deep dungeons and the Cinderlands, the Mushroom
 * Lamp in the Spore Maze, the Prism Spotlight in offices, depots, the clock hall and crashed ships). Lighthouses and observatories hold no chest, so they hold no light.
 * The rules of the loot tests (loot/rules.js) apply to the tables in loot.js; these rows are a separate layer and carry their own tests (tests/flashlights.mjs).
 */
import {hash3, rand01, seedToInt} from "../noise.js";
import {ITEM, items} from "../items.js";
import {atLeast, ERA_LIGHTS} from "../world/era.js";

/** A found light with a tank has this share of it (the same as every found tool, loot.js FOUND_DURABILITY_SHARE). */
const FOUND_TANK_SHARE = 0.6;
/** Salt of the roll for a light find (far from the salts the table rolls use, so no other roll moves). */
const FIND_SALT = 977;
/** Chests in a container, same as loot.js CRATE_SLOTS (the 27 slots of the crate screen). */
const CRATE_SLOTS = 27;

/** [item key, chance] by loot table. */
export const FINDS_BY_TABLE = {
  dig_site: [["miner_flashlight", 0.2]],
  depot: [["miner_flashlight", 0.06], ["prism_spotlight", 0.05]],
  desk: [["prism_spotlight", 0.06]],
  clockwork_vault: [["prism_spotlight", 0.12]],
  wild_ship: [["prism_spotlight", 0.15]],
  glider_rack: [["sun_lens", 0.25]],
  dungeon_2: [["magma_lantern", 0.06]],
  dungeon_3: [["magma_lantern", 0.2]],
  hoard: [["magma_lantern", 0.07]],
  cinder_keep: [["magma_lantern", 0.15]],
  maze_cache: [["mushroom_lamp", 0.2]],
  cult: [["mushroom_lamp", 0.05]],
};

/** [item key, chance] by wild place type (wild/loot.js TABLE_OF_TYPE has the place types). */
export const FINDS_BY_PLACE = {
  abandoned_mine: [["miner_flashlight", 0.45]],
  alpine_hut: [["sun_lens", 0.35]],
  monastery: [["sun_lens", 0.08]],
  watch_line: [["prism_spotlight", 0.08]],
};

/**
 * Pure function. The light a chest holds on top of its table, or null. The place rows come first, then the table rows; one roll chooses among them, so a chest holds at most one light.
 *
 * @param {string|number} seed - world seed
 * @param {string} table - the loot table of the chest (loot.js)
 * @param {string|null} place - the wild place type the chest stands in, or null
 * @param {number} x @param {number} y @param {number} z - chest position
 * @returns {string|null} an item key
 *
 * @example lightFindOf("penguin", "maze_cache", null, 3, 40, 9) // "mushroom_lamp" or null (always the same for these arguments)
 * @example lightFindOf("penguin", "crate", null, 3, 40, 9) // null (a plain crate never holds one)
 */
export function lightFindOf(seed, table, place, x, y, z) {
  const rows = [...(FINDS_BY_PLACE[place] ?? []), ...(FINDS_BY_TABLE[table] ?? [])];
  if (!rows.length) return null;
  let r = rand01(hash3(seedToInt(seed), x * 64 + FIND_SALT, y, z));
  for (const [key, chance] of rows) { if (r < chance) return key; r -= chance; }
  return null;
}

/**
 * Command. Adds the light find of a chest to its slots (into a free slot, from a position that depends on the chest), in worlds of ERA_LIGHTS or later; it changes nothing otherwise.
 *
 * @param {Array<{id: number, n: number, dur?: number}|null>} slots - the chest's 27 slots, from lootFor
 * @param {{seed: string|number, terrain: {era: number}, table: string, place: string|null, x: number, y: number, z: number}} at
 * @returns {Array} the same slots
 */
export function addLightFind(slots, {seed, terrain, table, place, x, y, z}) {
  if (!atLeast(terrain, ERA_LIGHTS)) return slots;
  const key = lightFindOf(seed, table, place, x, y, z);
  if (!key) return slots;
  const id = ITEM[key], full = items[id].dur, start = Math.floor(rand01(hash3(seedToInt(seed), x * 64 + FIND_SALT + 1, y, z)) * CRATE_SLOTS);
  let free = slots.findIndex((s, i) => !s && i >= start);
  if (free < 0) free = slots.findIndex(s => !s);
  if (free < 0) return slots; // the chest is full (CRATE_SLOTS, the crate screen): the find is lost, not placed over another stack
  slots[free] = full ? {id, n: 1, dur: Math.ceil(full * FOUND_TANK_SHARE)} : {id, n: 1};
  return slots;
}
