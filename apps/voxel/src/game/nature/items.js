/**
 * Nature items and recipes: nuts and fruit from trees (acorn, pine cone, coconut, apple, cherries), berries, food made from them,
 * and what the new woods, flowers and snow craft into. Registered by items.js after everything else, so no older item id moves.
 * A seed item carries `plants`: the sapling block the item grows into when planted on soil (see interact.js `plantSeedling`).
 */

/** Seeds: [key, name, sapling block key, description]. */
const SEEDS = [
  ["acorn", "Acorn", "sapling_oak", "Plant on grass for an oak. Roast it to eat."],
  ["pine_cone", "Pine Cone", "sapling_pine", "Plant on grass for a pine. Shake out pine nuts."],
  ["coconut", "Coconut", "sapling_palm", "Plant on sand or grass for a palm. Split it for meat."],
];
/** Foods: [key, name, hunger, description]. Hunger 20 is a full bar. */
const FOODS = [
  ["apple", "Apple", 4, "Fresh fruit. Restores a little hunger."],
  ["cherries", "Cherries", 3, "Sweet red fruit from blossom trees."],
  ["blueberries", "Blueberries", 2, "Small berries from wild bushes."],
  ["roasted_acorn", "Roasted Acorn", 4, "A warm nut snack."],
  ["pine_nuts", "Pine Nuts", 3, "Small seeds from pine cones."],
  ["coconut_meat", "Coconut Meat", 5, "White flesh of a split coconut."],
  ["dried_kelp", "Dried Kelp", 3, "Chewy sea snack. Dry kelp in a furnace."],
  ["forager_mix", "Forager Mix", 9, "Berries and nuts. A full snack for the trail."],
];
/** Which of the four older plank types each new wood makes: reds to oak, pales to cloud, greys to bog. */
const PLANKS_OF = {redwood: "oak", cherry: "oak", juniper: "pine", acacia: "pine", palm: "cloud", baobab: "cloud", willow: "bog", cypress: "bog", snag: "bog"};
/** Flowers and the dye each presses into. */
const DYES_OF = {flower_poppy: "red", flower_tulip: "pink", flower_foxglove: "pink", flower_lavender: "purple", flower_allium: "purple", flower_marigold: "orange", flower_violet: "blue"};
/** Snow layers in one snow block. */
const LAYERS_PER_BLOCK = 8;

/**
 * Command. Registers the item of every nature block, then the nature items.
 *
 * @param {(key: string, name: string, kind: string, o?: object) => object} item - the registrar from items.js
 * @param {Array<object>} blocks - the block registry
 * @param {Record<string, number>} ITEM - item key to id (read to skip items that exist)
 */
export function registerNatureItems(item, blocks, ITEM) {
  for (const b of blocks) if (b.late && !b.noItem && ITEM[b.item] === undefined) item(b.item, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  for (const [key, name, plants, desc] of SEEDS) item(key, name, "material", {icon: {kind: "nature"}, plants, desc});
  for (const [key, name, hunger, desc] of FOODS) item(key, name, "food", {hunger, icon: {kind: "nature"}, desc});
}

/**
 * Command. Registers the nature recipes.
 *
 * @param {(out: string, n: number, ins: Array<[string, number]>, station?: string) => void} R - items.js recipe function
 */
export function registerNatureRecipes(R) {
  for (const [wood, planks] of Object.entries(PLANKS_OF)) R(`${planks}_planks`, 4, [[`${wood}_log`, 1]]);
  for (const [flower, dye] of Object.entries(DYES_OF)) R(`dye_${dye}`, 2, [[flower, 1]]);
  R("stick", 2, [["bamboo", 1]]);
  R("torch", 3, [["cattail", 1], ["stick", 1]]);
  R("pine_nuts", 3, [["pine_cone", 1]]);
  R("coconut_meat", 2, [["coconut", 1]]);
  R("roasted_acorn", 1, [["acorn", 2]], "kiln");
  R("dried_kelp", 2, [["kelp", 2]], "kiln");
  R("forager_mix", 2, [["blueberries", 2], ["pine_nuts", 2], ["roasted_acorn", 1]]);
  R("snow", 1, [["snow_layer", LAYERS_PER_BLOCK]]);
  R("snow_layer", LAYERS_PER_BLOCK, [["snow", 1]]);
}
