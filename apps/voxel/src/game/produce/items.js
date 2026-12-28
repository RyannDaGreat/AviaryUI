/**
 * Items of the produce module: a melon slice and a pumpkin pie (food). The watermelon, pumpkin and hay bale are block items made by the late block-item loop.
 * Registered at the very end of items.js, so saved item ids never move.
 */

/** Hunger points (20 = full bar) of a melon slice and a pumpkin pie. */
export const HUNGER = {melon_slice: 3, pumpkin_pie: 8};
/** Slices one watermelon cuts into. */
const SLICES_PER_MELON = 4;

/**
 * Command. Registers the produce items and their recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function
 */
export function registerProduceItems(item, R) {
  item("melon_slice", "Melon Slice", "food", {hunger: HUNGER.melon_slice, desc: "A wedge of red melon. Sweet and wet.", icon: {kind: "food", c1: "#d8404a"}});
  item("pumpkin_pie", "Pumpkin Pie", "food", {hunger: HUNGER.pumpkin_pie, desc: "A baked pie of pumpkin.", icon: {kind: "food", c1: "#e08a32"}});
  R("melon_slice", SLICES_PER_MELON, [["watermelon", 1]]);
  R("pumpkin_pie", 1, [["pumpkin", 1], ["fiber", 2]], "kiln");
}
