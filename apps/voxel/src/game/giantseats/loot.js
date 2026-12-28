/**
 * What lies down the side of a giant's seat. A giant's pockets empty into the cushion as they sit: a coin that rolled out, crumbs of bread, the end of a
 * thread, a pencil stub (a stick to us), a torn page, a bead. At our size every one of them is a find. These are plain items that already exist: the
 * "giant" things are the story the notes tell, not new item ids. A row is [item key, least, most, weight] (loot.js).
 *
 * giant_rest    the rest seat (a hall giant's pocket: small things, tier 2). Chests of the seats are ordinary vault chests: trail.js `seatTableAt` names the table by position.
 * giant_throne  the old ones' seat (what the old ones left and the young ones keep adding: richer, with maps and a magic bean, tier 3)
 */

const REST = [
  ["gnome_coin", 8, 20, 5], ["trail_loaf", 2, 5, 4], ["berries", 3, 6, 2], ["fiber", 3, 8, 3], ["stick", 2, 6, 3], ["rope", 2, 5, 2],
  ["loose_page", 1, 2, 3], ["glass_acorn", 1, 1, 1.2], ["brass_whistle", 1, 1, 1], ["map_scrap", 1, 1, 1.5],
];
const THRONE = [
  ["gnome_coin", 15, 30, 5], ["trail_loaf", 3, 6, 2], ["loose_page", 1, 3, 3], ["map_scrap", 1, 1, 2], ["wayfarer_map", 1, 1, 1],
  ["lumen_pearl", 1, 1, 1.5], ["glass_acorn", 1, 1, 1.4], ["salt_idol", 1, 1, 1], ["magic_bean", 1, 1, 0.8],
];

/** Loot tables by name (merged into loot.js TABLES; loot/places.js and universe/profiles.js name them). */
export const GIANT_SEAT_TABLES = {
  giant_rest: [{rows: REST, least: 3, spread: 2}],
  giant_throne: [{rows: THRONE, least: 3, spread: 3}],
};
