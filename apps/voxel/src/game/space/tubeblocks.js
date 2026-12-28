/**
 * The Moon's lava tube cache (lavatubes.js puts one against the wall of about a quarter of the tubes): a dark supply box that opens like a chest and
 * holds the `lunar_cache` loot table. The block is `late` (registered after every older block, so no saved id moves) and has no item of its own: it is
 * a find, not something to build with.
 */

/**
 * Plain data. The loot of a cache, as rolls for loot.js (rows are [item key, min, max, weight]): moon finds, some of the radiation gear, tools for the
 * dark, and very rarely a block of moon cheese.
 */
export const LUNAR_CACHE_TABLE = [
  {rows: [["torch", 6, 14, 4], ["glow_stick", 3, 6, 4], ["iron_lump", 2, 6, 3], ["iron_ingot", 2, 4, 2], ["coal", 3, 8, 2]], least: 2, spread: 2},
  {rows: [["lunar_ice", 3, 8, 4], ["moon_glass", 2, 6, 3], ["frostgem", 1, 3, 3], ["star_marble", 2, 5, 2], ["sunstone", 1, 2, 1]], least: 1, spread: 3},
  {rows: [["radiation_shield", 1, 3, 4], ["shield_visor", 1, 1, 1]], least: 1, spread: 1, chance: 0.6},
  {rows: [["moon_cheese", 1, 2, 1]], least: 1, spread: 1, chance: 0.08},
];

/**
 * Command. Registers the cache block.
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerTubeBlocks(def) {
  def("moon_cache", "Lunar Cache", {top: "hull_dark", bottom: "hull_dark", side: "hull_panel"}, {late: true, noItem: true, hardness: 1.5, tool: "pick", sound: "metal", color: "#4a5058", cat: "function",
    container: 27, loot: "lunar_cache", desc: "A dark supply box, left in the tube long ago."});
}
