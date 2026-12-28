/**
 * Recipes of the rail pieces. The items themselves are block items (the base block of each kind, see blockdefs.js).
 * Everything is made at the bench from iron and sticks, so rails need the forge before the first cart ride in survival.
 */

/**
 * Command. Adds the rail recipes.
 * @param {Function} R - items.js recipe function (output, count, ingredients, station)
 */
export function registerRailRecipes(R) {
  R("track_x", 8, [["iron_ingot", 3], ["stick", 2]], "bench");
  R("track_cross", 1, [["track_x", 3], ["stick", 1]], "bench");
  R("track_boost_n", 2, [["track_x", 2], ["copper_ingot", 1]], "bench");
  R("track_brake_x", 2, [["track_x", 2], ["coal", 1]], "bench");
  R("track_station_x", 1, [["track_x", 2], ["copper_ingot", 1], ["stick", 1]], "bench");
  R("track_detect_x", 1, [["track_x", 2], ["pebble", 2]], "bench");
}
