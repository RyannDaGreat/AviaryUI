/**
 * Kiln blocks: the lit kiln, the baker's oven and the lit oven, plus the burnt loaf a tray holds (actor/kilnheat.js). The dough a tray holds is the existing "dough" item (light/blockdefs.js).
 * blocks.js calls `registerKilnBlocks(def)` after every other registration and summon/register.js calls `registerKilnItems` after every other
 * item, so no saved block or item id moves. Nothing in the world places these on its own: worlds generate as before.
 */
/** Light a burning kiln or oven gives (the same as a kiln grate, ages/blocks.js). Invented from real-world ranges; not approved by the owner. */
export const FIRE_LIGHT = 13;

const OVEN_RECIPE = [["rubble", 48], ["iron_ingot", 8]];
const KILN_TILES = {top: "kiln_top", bottom: "stone", side: "kiln_side"};
const LIT_TILES = {top: "kiln_top", bottom: "stone", side: "age_kiln_hot"};
const BASE = {hardness: 2, sound: "stone", cat: "function", station: "kiln"};

/**
 * Command. Registers kiln_lit, oven and oven_lit (appends to the registry). A lit block drops what its cold twin drops and is a
 * kiln or oven station too; only the oven has an item of its own (registerKilnItems).
 *
 * @param {Function} def - blocks.js `def(key, name, tiles, options)`
 */
export function registerKilnBlocks(def) {
  def("kiln_lit", "Burning Kiln", LIT_TILES, {...BASE, color: "#e0823a", light: FIRE_LIGHT, drop: "kiln", late: true, noItem: true});
  def("oven", "Oven", KILN_TILES, {...BASE, color: "#8a5a4a", late: true, noItem: true, desc: "A baker's oven: heats slowly, holds a hundred loaves."});
  def("oven_lit", "Burning Oven", LIT_TILES, {...BASE, color: "#e0823a", light: FIRE_LIGHT, drop: "oven", late: true, noItem: true});
}

/**
 * Command. Registers the oven's block item and its recipe (a bench), and the burnt loaf item.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {object[]} blocks - the block registry
 */
export function registerKilnItems(item, R, blocks) {
  const oven = blocks.find(b => b.key === "oven");
  item("oven", oven.name, "block", {block: oven.id, cat: oven.cat, desc: oven.desc});
  R("oven", 1, OVEN_RECIPE, "bench");
  item("burnt_loaf", "Burnt Loaf", "material", {icon: {kind: "loaf", c1: "#2a2420"}, desc: "A loaf left too long in the fire. Not food."});
}
