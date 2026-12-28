/**
 * Fishing (owner msg 191: what people would be sad to find missing): String, the Fishing Rod, Bait, two raw fish and the two cooked ones.
 * Registered last in items.js (through gaps/index.js), so saved item ids never move. The Boat is not here: boats/ has it.
 */

/** Uses of a Fishing Rod: one per fish landed (junk and finds too). */
const ROD_USES = 64;
/** Chance that digging dirt or grass turns up a worm (blocks.js `bonusDrop`, game.js dropBlock). */
export const WORM_CHANCE = 0.06;
/** Hunger points (of 20) a cooked fish restores, and a cooked salmon: a little less than the grilled chop, which is a whole cut of meat. */
const COOKED_FISH_HUNGER = 6, COOKED_SALMON_HUNGER = 8;

/**
 * Command. Registers the fishing items and their recipes.
 *
 * @param {object} reg
 * @param {Function} reg.item - items.js `item(key, name, kind, o)`
 * @param {Function} reg.R - items.js recipe adder `R(out, n, ins, station)`
 */
export function registerFishingItems({item, R}) {
  item("string", "String", "material", {icon: {kind: "string", c1: "#e6dcc4"}, aliases: ["thread", "twine"], desc: "Plant strands twisted tight. Makes fishing rods."});
  R("string", 2, [["fiber", 3]], "hand");
  item("fishing_rod", "Fishing Rod", "gadget", {stack: 1, dur: ROD_USES, hold: "wand", icon: {kind: "fishing_rod", c1: "#a0723e", c2: "#e6dcc4"}, aliases: ["rod", "fishing pole", "pole"],
    desc: "Right click water to cast. Right click again to reel in."});
  R("fishing_rod", 1, [["stick", 3], ["string", 2]], "bench");
  item("bait", "Bait", "material", {icon: {kind: "bait", c1: "#d98a8a"}, aliases: ["worm", "lure"], desc: "A wriggling worm. Dig dirt to find them. Fish bite sooner."});
  R("bait", 3, [["chop", 1]], "hand");
  item("raw_fish", "Fish", "material", {icon: {kind: "fish", c1: "#8e9c7a", c2: "#dcd6b8"}, aliases: ["raw fish", "cod", "bass", "trout"], desc: "A raw fish. Cook it in a furnace to eat it."});
  item("raw_salmon", "Salmon", "material", {icon: {kind: "fish", c1: "#e08a6e", c2: "#f4c8b0", style: "salmon"}, aliases: ["raw salmon"], desc: "A raw salmon. Cook it in a furnace to eat it."});
  item("cooked_fish", "Cooked Fish", "food", {hunger: COOKED_FISH_HUNGER, icon: {kind: "cooked_fish", c1: "#c8a064", c2: "#8a5a30"}, aliases: ["cooked cod", "grilled fish"], desc: "Flaky, hot fish. A decent meal."});
  R("cooked_fish", 1, [["raw_fish", 1]], "kiln");
  item("cooked_salmon", "Cooked Salmon", "food", {hunger: COOKED_SALMON_HUNGER, icon: {kind: "cooked_fish", c1: "#d98462", c2: "#8a4a30", style: "salmon"}, desc: "Rich, hot salmon. A filling meal."});
  R("cooked_salmon", 1, [["raw_salmon", 1]], "kiln");
}
