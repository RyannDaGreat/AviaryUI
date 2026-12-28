/**
 * Items and recipes of the beanstalk: the Magic Bean (a rare find that you plant) and the Golden Egg (what the golden goose lays), the block items of
 * giants/blocks.js, and recipes for every block the giants' halls and the cloud realm are made of that has none elsewhere, so a player can build the same.
 * `registerGiantItems(item, R, blocks)` runs once at the very end of items.js, so saved item ids never move.
 */

/** Stem, vines, leaves and cloud per craft, and the harp's price. Cheap on purpose: a stalk is a hundred blocks tall. */
const STEMS_PER_CRAFT = 2, VINES_PER_CRAFT = 4, LEAVES_PER_CRAFT = 3, CLOUDS_PER_CRAFT = 4;

/**
 * Command. Registers the giants' items and recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerGiantItems(item, R, blocks) {
  for (const b of blocks) if (b.giantItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  item("magic_bean", "Magic Bean", "material", {stack: 16, bean: "bean_sprout", icon: {kind: "giantitem"}, desc: "Plant it in soil. A beanstalk grows in a minute."});
  item("golden_egg", "Golden Egg", "material", {stack: 16, icon: {kind: "giantitem"}, desc: "A heavy golden egg from the cloud goose."});
  R("bean_stem", STEMS_PER_CRAFT, [["#plank", 2], ["fiber", 3]], "bench");
  R("bean_vine", VINES_PER_CRAFT, [["fiber", 4]], "bench");
  R("bean_leaf", LEAVES_PER_CRAFT, [["fiber", 6], ["stick", 1]], "bench");
  R("cloud_block", CLOUDS_PER_CRAFT, [["fluff_white", 4], ["glow_dust", 1]], "bench");
  R("giant_harp", 1, [["#plank", 4], ["copper_ingot", 4], ["rope", 4]], "bench");
}
