/**
 * Chests with a story of their own. The generic Hoard Chest and Vault Chest stand in many places; a place whose owner would keep different things gets its own chest block that
 * names its own loot table (loot/places.js). The blocks look like the Hoard Chest (same tiles: no new tile layers) and are appended after every other block so no id moves.
 * A broken chest spills its contents and drops nothing else, like the Hoard Chest.
 *
 * Row: [block key, name, loot table, description].
 */
export const CHEST_VARIANTS = [
  ["brass_chest", "Brass Chest", "clockwork_vault", "A chest of riveted brass from the clock hall. It ticks faintly."],
  ["reliquary_chest", "Reliquary Chest", "cathedral_relics", "A small iron-bound chest that kept the cathedral's relics."],
  ["salt_chest", "Salt Chest", "chapel_offerings", "A chest crusted white. The salt chapel's offerings were left in it."],
  ["bone_chest", "Bone Chest", "ossuary_hoard", "A chest lined with bone. Whoever ruled here kept their spoils in it."],
];

/** Tiles of the Hoard Chest (reused; the block tile array is full). */
const HOARD_TILES = {top: "hoard_chest_top", bottom: "hoard_chest_top", side: "hoard_chest_side"};

/**
 * Command. Registers the story chests (blocks.js calls it after every other registration).
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerLootChests(def) {
  for (const [key, name, loot, desc] of CHEST_VARIANTS) {
    def(key, name, HOARD_TILES, {hardness: 1.5, tool: "axe", sound: "wood", color: "#4a3a30", cat: "function", container: 27, loot, late: true, noItem: true, desc});
  }
}
