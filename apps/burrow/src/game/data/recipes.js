/**
 * Recipes and crafting stations. Most recipes are written next to their item (items/*.js) and arrive through `ITEM_RECIPES`;
 * this file adds the extra routes (conversions, upgrades, alternate brews) and exports `RECIPES`, `recipesFor` and `STATIONS`.
 *
 * Bootstrap path: wood by hand -> workbench (10 wood) -> torches, platforms, chest, door, chair, table -> furnace (stone + torches)
 * -> copper bars -> copper tools at the workbench -> ferrite bars -> anvil (5 ferrite bars) -> ferrite tools and everything else.
 * An ingredient written `tag:wood` stands for any item whose tile has the tag `wood`.
 */
import {ITEM_RECIPES, METALS, TOOL_GRADES} from "./items.js";
import {KEY_MAT} from "./items/materials.js";

/**
 * Crafting stations. `tile` is the placeable object, `requires` the station needed to build that object,
 * `covers` the lower stations this one also counts as (an anvil also counts as a workbench).
 */
export const STATIONS = [
  {key: "hand", name: "By Hand", tile: null, requires: null, covers: []},
  {key: "workbench", name: "Workbench", tile: "workbench", requires: "hand", covers: []},
  {key: "furnace", name: "Furnace", tile: "furnace", requires: "workbench", covers: []},
  {key: "anvil", name: "Anvil", tile: "anvil", requires: "workbench", covers: ["workbench"]},
  {key: "alchemy", name: "Alchemy Bench", tile: "alchemy_bench", requires: "workbench", covers: []},
  {key: "sawmill", name: "Sawmill", tile: "sawmill", requires: "workbench", covers: ["workbench"]},
  {key: "loom", name: "Loom", tile: "loom", requires: "workbench", covers: []},
  {key: "arcane", name: "Arcane Desk", tile: "arcane_desk", requires: "anvil", covers: ["workbench"]},
  {key: "cogwright", name: "Cogwright Table", tile: "cogwright", requires: "anvil", covers: ["anvil", "workbench"]},
  {key: "ember_forge", name: "Ember Forge", tile: "ember_forge", requires: "cogwright", covers: ["cogwright", "anvil", "workbench", "furnace"]},
];

/** A recipe record. */
const recipe = (out, inn, station, n = 1) => ({out, n, in: inn, station});

const W = "tag:wood";

/** Four walls make one block back (wall item -> block item), the reverse of the wall recipes in tileitems.js. */
const WALL_BLOCKS = {
  dirt_wall: "dirt", stone_wall: "stone", sandstone_wall: "sandstone", snow_wall: "snow", ice_wall: "ice", mud_wall: "mud", hive_wall: "hivecomb", ash_wall: "ash",
  deep_wall: "deepstone", glowcap_wall: "glowcap_mud", cloud_wall: "cloud", hazel_wall: "hazel_wood", rimefir_wall: "rimefir_wood", mire_wall: "mirewood",
  stone_brick_wall: "stone_brick", clay_brick_wall: "clay_brick", ember_brick_wall: "ember_brick", vault_blue_wall: "vault_blue", vault_green_wall: "vault_green",
  vault_rose_wall: "vault_rose", glass_wall: "glass", sky_wall: "skywood", basalt_wall: "basalt",
};
const WALLS_PER_BLOCK = 4;
const wallToBlock = Object.entries(WALL_BLOCKS).map(([wall, block]) => recipe(block, {[wall]: WALLS_PER_BLOCK}, "workbench"));

/** Metal block -> its bars again (the block is five bars). */
const BLOCK_BARS = [
  ["copper_block", "copper_bar", "workbench"], ["ferrite_block", "ferrite_bar", "anvil"], ["silvane_block", "silvane_bar", "anvil"], ["aurel_block", "aurel_bar", "anvil"],
  ["gloom_plate", "gloomite_bar", "anvil"], ["rimesteel_plate", "rimesteel_bar", "anvil"], ["cog_plate", "cogmetal_bar", "cogwright"],
  ["ember_plate", "emberite_bar", "ember_forge"], ["null_plate", "nullstone_bar", "ember_forge"],
  ["amethyst_block", "amethyst_gem", "workbench"], ["diamond_block", "diamond_gem", "workbench"], ["ruby_block", "ruby_gem", "workbench"],
];
const GEMS_PER_BLOCK = 5;
const blockToBars = BLOCK_BARS.map(([block, bar, station]) => recipe(bar, {[block]: 1}, station, GEMS_PER_BLOCK));

/** Carpentry: any wood becomes any common wood at a small loss (4 in, 3 out), so every furniture style can be built from what the trees give you. Ashwood stays Cinderdeep only. */
const WOODS = ["hazel_wood", "rimefir_wood", "mirewood", "spindlewood", "skywood"];
const woodSwaps = WOODS.map(wood => recipe(wood, {[W]: 4}, "workbench", 3));

/** Upgrade recipes: a tool of the next grade from the previous grade tool plus bars (cheaper than building from scratch). */
const UPGRADE_BARS = 6;
const toolUpgrades = TOOL_GRADES.flatMap(([id, , tier, , station, metal], i) => {
  if (i === 0) return [];
  const prev = TOOL_GRADES[i - 1][0];
  const bar = METALS.find(m => m.id === metal).bar;
  return ["pick", "axe", "hammer"].map(kind => recipe(`${id}_${kind}`, {[`${prev}_${kind}`]: 1, [bar]: UPGRADE_BARS, ...(tier >= 2 && kind === "pick" ? {[KEY_MAT[tier]]: 1} : {})}, station));
});

/** Alternate brews and meals: the same potion from other herbs, so a missing plant never blocks a recipe. */
const ALT = [
  ["lesser_heal", {moonbloom: 2, dew_gel: 2}], ["heal_potion", {sunpetal: 4, cairn_core: 1}], ["greater_heal", {sunpetal: 3, drone_wing: 2, royal_jelly: 1}],
  ["lesser_mana", {glowcap: 2}], ["mana_potion", {glowcap: 2, moonbloom: 2}], ["regen_potion", {sunpetal: 3, leech_ooze: 1}],
  ["swift_potion", {moonbloom: 1, finch_feather: 1}], ["ironskin_potion", {ferrite_bar: 1, bogcap: 1}], ["mining_potion", {coal: 2, sunpetal: 1}],
  ["night_vision_potion", {glow_dust: 2, moonbloom: 1}], ["archery_potion", {finch_feather: 2, moonbloom: 1}], ["magic_power_potion", {moonbloom: 2, sapphire_gem: 1}],
  ["featherfall_potion", {puff_down: 3}], ["gills_potion", {seashell: 3}], ["shine_potion", {glow_dust: 3}], ["heartreach_potion", {sunpetal: 2, topaz_gem: 1}],
  ["recall_potion", {gale_essence: 2, glow_dust: 1}], ["lifeforce_potion", {sunpetal: 4, ruby_gem: 1, spore_cap: 1}], ["leaping_potion", {finch_feather: 2, dew_gel: 2}],
  ["builder_potion", {sunpetal: 2, hare_pelt: 1}],
].map(([out, ing]) => recipe(out, {bottle: 1, ...ing}, "alchemy", 2));
const ALT_FOOD = [
  ["roast_acorns", {acorn: 6, sunpetal: 1}], ["sunpetal_tea", {sunpetal: 3, snow: 2}], ["shell_chowder", {seashell: 4, bogcap: 1, clay: 1}],
  ["glowcap_soup", {glowcap: 2, hare_haunch: 1, clay: 1}], ["honeyed_loaf", {royal_jelly: 1, moonbloom: 4, acorn: 4}], ["frostbell_sorbet", {frostbell: 3, ice: 2}],
].map(([out, ing]) => recipe(out, ing, "workbench"));

/** Small extra routes for the early game. */
const EXTRA = [
  recipe("torch", {[W]: 1, coal: 1}, "hand", 3),
  recipe("cloth", {cobweb: 8}, "loom"),
  recipe("rope", {cloth: 1}, "hand", 6),
  recipe("bottle", {sand: 2}, "furnace", 2),
  recipe("wood_arrow", {[W]: 1, puff_down: 1}, "workbench", 12),
];

/** All recipes. */
export const RECIPES = [...ITEM_RECIPES, ...wallToBlock, ...blockToBars, ...woodSwaps, ...toolUpgrades, ...ALT, ...ALT_FOOD, ...EXTRA];

/**
 * Query. All recipes that make an item.
 *
 * @example recipesFor("anvil")[0].in // {ferrite_bar: 5}
 */
export const recipesFor = itemKey => RECIPES.filter(r => r.out === itemKey);

/**
 * Query. All recipes that use an item as an ingredient (tag ingredients are not expanded).
 *
 * @example recipesUsing("flint").length > 0 // true
 */
export const recipesUsing = itemKey => RECIPES.filter(r => itemKey in r.in);
