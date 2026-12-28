/**
 * Items of the biomes-and-enemies work: spores and crystal shards, creature drops, the two keys, boss relics, a stew and the recipes of the crystals.
 * items.js calls `registerBiomes2Items(item, R)` at the very end, so saved item ids never move.
 */

/** Crystal shards: [colour key, display name, icon colour]. The six colours match the six hue bins of the light engine. */
export const SHARDS = [["rose", "Rose", "#ff6fae"], ["amber", "Amber", "#ffb43a"], ["jade", "Jade", "#5ae08a"], ["teal", "Teal", "#3fe0c8"], ["azure", "Azure", "#4a8cff"], ["violet", "Violet", "#9a5cf0"]];
/** Plain materials dropped by creatures and found in the keep: [key, display name, icon kind, colour]. */
const MATERIALS = [
  ["moon_spore", "Moon Spore", "spore", "#6a74ff"], ["agate_chip", "Agate Chip", "b2_chip", "#b8a8cc"], ["snail_shell", "Glow Snail Shell", "b2_shell", "#9a8ae8"],
  ["bat_wing", "Bat Wing", "feather", "#5a4a7a"], ["wisp_dust", "Wisp Dust", "glow_dust", "#c8d8ff"], ["loose_page", "Loose Page", "b2_page", "#e8dcc0"],
  ["plate_scrap", "Plate Scrap", "b2_plate", "#8a8ea0"], ["iron_link", "Iron Link", "b2_ring", "#9aa0aa"], ["cinder_scale", "Cinder Scale", "b2_chip", "#ff7a3a"],
  ["eel_skin", "Eel Skin", "hide", "#3a8aa8"], ["frost_fang", "Frost Fang", "bone", "#cfe8f4"], ["grub_oil", "Grub Oil", "jelly", "#d8c858"],
  ["prism_eye", "Prism Eye", "b2_eye", "#9ff0ff"], ["heart_prism", "Heart Prism", "b2_heart", "#ff6fae"], ["spore_heart", "Spore Heart", "b2_heart", "#4fd6c0"], ["regent_ring", "Regent Ring", "b2_ring", "#c8a455"],
];

/**
 * Command. Registers the items and recipes.
 *
 * @param {Function} item - items.js `item`
 * @param {Function} R - items.js recipe function (out, count, [[ingredient, n]], station)
 */
export function registerBiomes2Items(item, R) {
  for (const [key, name, kind, c1] of MATERIALS) item(key, name, "material", {icon: {kind, c1}});
  for (const [k, n, c1] of SHARDS) item(`shard_${k}`, `${n} Shard`, "material", {icon: {kind: "frostgem", c1}});
  item("brass_key", "Brass Key", "material", {stack: 8, icon: {kind: "b2_key", c1: "#d8ac48"}});
  item("regent_key", "Regent Key", "material", {stack: 8, icon: {kind: "b2_key", c1: "#a86af0"}});
  item("moon_stew", "Moon Stew", "food", {hunger: 8, glow: 90, icon: {kind: "food", c1: "#6a74ff"}});
  item("regent_crown", "Regent Crown", "armor", {slot: "head", defense: 4, glow: 12, icon: {kind: "helmet", c1: "#c8a455", c2: "#c8a8ff"}});
  item("sporecap_hat", "Sporecap Hat", "armor", {slot: "head", defense: 3, glow: 10, icon: {kind: "helmet", c1: "#4a7aff", c2: "#8ad8ff"}});

  R("moon_stew", 2, [["moon_spore", 2], ["berries", 1], ["glowcap", 1]], "hand");
  for (const [k] of SHARDS) R(`crystal_${k}`, 2, [[`shard_${k}`, 4]], "hand");
  R("sporecap_hat", 1, [["moon_spore", 6], ["spore_heart", 1], ["hide", 2]], "bench");
}
