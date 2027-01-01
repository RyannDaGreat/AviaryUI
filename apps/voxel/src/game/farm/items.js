/**
 * Items of the farm (farm/): the Saddle, Shears, Lead, Name Tag, the Milk Bucket, wheat, wool in three colours, eggs and the fried egg, with their
 * recipes. Registered last in items.js, so saved item ids never move.
 */

import {ROAST_CHICKEN_HUNGER} from "./numbers.js";
/** Hunger points (20 = full bar) of a bucket of milk and a fried egg. */
export const HUNGER = {milk_pail: 4, fried_egg: 5};
/** Uses one pair of Shears gives (the same as an iron tool of the same weight, items.js TIERS). */
const SHEARS_USES = 240;
/** Pieces of a stack that fit one pack slot for the items you carry many of. */
const LEAD_STACK = 16, TAG_STACK = 16;
/** The wool colours: sheep look key (animals.js LOOKS.sheep), display name, icon colour, and the fluff block one piece makes. */
export const WOOLS = [["white", "White", "#efece4", "fluff_white"], ["cream", "Cream", "#e0cfae", "fluff_white"], ["charcoal", "Charcoal", "#6a665e", "fluff_gray"]];

/**
 * Command. Registers the farm items and their recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 */
export function registerFarmItems(item, R) {
  item("saddle", "Saddle", "gadget", {stack: 1, icon: {kind: "saddle", c1: "#8a4a22", c2: "#c4c8cc"}, desc: "Put it on a horse, then right click the horse to ride."});
  item("shears", "Shears", "gadget", {stack: 1, dur: SHEARS_USES, icon: {kind: "shears", c1: "#c4c8cc", c2: "#c4452f"}, desc: "Right click a sheep to take its wool. It grows back."});
  item("lead", "Lead", "gadget", {stack: LEAD_STACK, icon: {kind: "lead", c1: "#b8975a", c2: "#c4c8cc"}, desc: "Lead an animal. Right click a fence to tie it."});
  item("name_tag", "Name Tag", "gadget", {stack: TAG_STACK, icon: {kind: "name_tag", c1: "#e8dcb8", c2: "#b8975a"}, desc: "Right click an animal to give it a name."});
  item("milk_pail", "Milk Bucket", "food", {stack: 1, hunger: HUNGER.milk_pail, leaves: "pail", icon: {kind: "pail", c1: "#c4c8cc", c2: "#f4f2ea"}, desc: "Fresh milk. Drink it for food and keep the bucket."}); // the key stays milk_pail like pail; its name is the standard one (itemnames.js)
  item("wheat", "Wheat", "material", {icon: {kind: "wheat", c1: "#e0b84a", c2: "#a89a4a"}, desc: "Feed it to sheep, goats and horses so they breed."});
  for (const [look, name, c1] of WOOLS) item(`wool_${look}`, `${name} Wool`, "material", {icon: {kind: "wool", c1}, desc: "Soft wool from a sheep. Makes a wool block."});
  item("egg", "Egg", "material", {icon: {kind: "egg", c1: "#efe3c8"}, desc: "Laid by birds. Cook it in a furnace."});
  item("fried_egg", "Fried Egg", "food", {hunger: HUNGER.fried_egg, icon: {kind: "fried_egg", c1: "#f2b21c"}, desc: "Cooked egg. Fills the hunger bar."});

  R("saddle", 1, [["hide", 5], ["fiber", 2], ["iron_ingot", 1]], "bench");
  R("shears", 1, [["iron_ingot", 2]], "bench");
  R("lead", 2, [["fiber", 4], ["jelly", 1]]);
  R("name_tag", 1, [["hide", 1], ["fiber", 1], ["stick", 1]], "bench");
  R("fiber", 1, [["wheat", 1]]);
  for (const [look, , , fluff] of WOOLS) R(fluff, 1, [[`wool_${look}`, 1]]);
  R("fried_egg", 1, [["egg", 1]], "kiln");
}

/**
 * Command. Registers the items of keeping birds (farm1): the fertile egg, raw chicken and roast chicken, with the kiln recipe. Called at the very end of items.js so no older item id moves.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 */
export function registerHusbandryItems(item, R) {
  item("fertile_egg", "Fertile Egg", "material", {icon: {kind: "egg", c1: "#e6c48a"}, desc: "From a hen with a rooster near. Kept under a hen, it hatches."});
  item("raw_chicken", "Raw Chicken", "material", {icon: {kind: "chop", c1: "#eab8a8"}, desc: "Plucked bird meat. Cook it at a kiln."});
  item("roast_chicken", "Roast Chicken", "food", {hunger: ROAST_CHICKEN_HUNGER, icon: {kind: "roast_chop", c1: "#c98a3a"}, desc: "A roasted bird. Fills the hunger bar well."});
  R("roast_chicken", 1, [["raw_chicken", 1]], "kiln");
}
