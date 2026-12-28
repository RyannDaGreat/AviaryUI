/**
 * The Moon's late blocks and items: lunar ice (the resource in the dark floor of Shackleton Crater) and moon cheese (the one easter egg, a single
 * block in that crater). They are registered apart from space/blocks.js because the registries only ever grow at their ends: every block and item
 * id from blocks.js `registerSpaceBlocks` on is already in saved games, so these come last (blocks.js and items.js call them at their very end).
 * Both blocks are `late` and `noItem`: their items are made in `registerMoonItems`, never by the block-item loop.
 */

/** Light of the ice and of the cheese (0..15): a faint glint, enough to find them in a dark crater from a few blocks away. */
const ICE_LIGHT = 2, CHEESE_LIGHT = 3;
/** Hunger points (20 is a full bar) that a piece of moon cheese restores. */
const CHEESE_HUNGER = 8;

/**
 * Command. Registers the Moon's late blocks.
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerMoonBlocks(def) {
  const own = {late: true, noItem: true};
  def("lunar_ice", "Lunar Ice", "space_lunar_ice", {...own, hardness: 1, tool: "any", sound: "glass", color: "#cfe6f0", light: ICE_LIGHT, cat: "nature", desc: "Dust frozen hard, from a crater floor the sun never reaches."});
  def("moon_cheese", "Moon Cheese", "space_moon_cheese", {...own, hardness: 0.5, tool: "any", sound: "gravel", color: "#f2c94c", light: CHEESE_LIGHT, cat: "nature", drop: "moon_cheese", desc: "Pale, holey and unreasonable. Eat it."});
}

/**
 * Command. Registers the Moon's late items: lunar ice as a block item, and moon cheese as food.
 *
 * @param {Function} item - the registry's item(key, name, kind, options)
 * @param {object[]} blocks - the block registry
 */
export function registerMoonItems(item, blocks) {
  const ice = blocks.find(b => b.key === "lunar_ice");
  if (!ice) throw new Error("moon: the lunar_ice block is not registered");
  item("lunar_ice", ice.name, "block", {block: ice.id, cat: ice.cat, desc: ice.desc});
  item("moon_cheese", "Moon Cheese", "food", {hunger: CHEESE_HUNGER, icon: {kind: "food", c1: "#f2c94c"}, desc: "Pale, holey and unreasonable. Eat it."});
}
