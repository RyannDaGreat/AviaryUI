/**
 * What the Field Crates of the Fossil Gallery hold (block `fo_crate`, loot "dig_site"): a fossil hunter's own supplies, rows [item key, least, most, weight] (loot.js).
 * A Dig Brush is in most of them (the way to the buried fossils), light and rope for the dark, bread and bandages, and now and then a find or a tool for the work.
 */
const DIG_SUPPLIES = [["dig_brush", 1, 1, 4], ["torch", 6, 14, 3], ["rope", 3, 8, 3], ["trail_loaf", 2, 4, 3], ["bandage", 1, 3, 2], ["bridge_roll", 1, 2, 1.5]];
const DIG_FINDS = [["fossil_bone", 1, 3, 3], ["ammonite_shell", 1, 2, 2], ["giant_tooth", 1, 1, 1.5], ["gnome_coin", 3, 8, 2], ["fo_amber_beetle", 1, 1, 0.6]];
const DIG_TOOLS = [["iron_pickaxe", 1, 1, 1.5], ["iron_spade", 1, 1, 1.5], ["hand_lantern", 1, 1, 1], ["copper_pickaxe", 1, 1, 2]];

export const DIG_TABLES_LOOT = {
  dig_site: [
    {rows: DIG_SUPPLIES, least: 2, spread: 2},
    {rows: DIG_FINDS, least: 1, spread: 2},
    {rows: DIG_TOOLS, least: 1, spread: 1, chance: 0.35},
  ],
};
