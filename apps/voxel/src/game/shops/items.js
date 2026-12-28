/**
 * The goods the new shops need and the world did not have (owner msg 278): honey and sugar, sweets, a few meals and drinks, potions, paper and ink,
 * books, pet food and a candle. Registered last in items.js so saved item ids never move. Each one has a recipe, so the player can make it too.
 *
 * Potions are food-kind items with a `potion` field; `shops/potions.js` does what each one does. Sweets and meals are plain food.
 */

/** Sweets: [key, name, hunger, icon colour, description]. */
const SWEETS = [
  ["lollipop_red", "Red Lollipop", 2, "#d8384a", "Cherry sugar on a stick. It lasts a good while."],
  ["lollipop_lime", "Lime Lollipop", 2, "#6cc04a", "Lime sugar on a stick."],
  ["lollipop_blue", "Blue Lollipop", 2, "#4a7ad8", "Blueberry sugar on a stick."],
  ["rock_candy", "Rock Candy", 3, "#f0e8f8", "A clear crystal of boiled sugar."],
  ["honey_drop", "Honey Drop", 2, "#e8a820", "A small amber sweet that tastes of flowers."],
  ["toffee", "Toffee", 3, "#a86a2a", "Sticky and sweet. Mind your teeth."],
];
/** Meals and drinks: [key, name, hunger, icon colour, description]. */
const MEALS = [
  ["honey", "Honey Jar", 3, "#e0a020", "A jar of honey from the hives."],
  ["meat_pie", "Meat Pie", 8, "#b8803a", "A hot pie of chop and wheat. A proper meal."],
  ["fruit_tart", "Fruit Tart", 5, "#d8586a", "Berries and honey on a crisp base."],
  ["smoked_fish", "Smoked Fish", 6, "#a8784a", "Fish hung over coal smoke. It keeps."],
  ["sausage", "Sausage", 6, "#c0583a", "Chop, ground and spiced."],
  ["cider", "Cider", 2, "#d8a040", "Pressed apples. Cold from the cellar."],
  ["herbal_tea", "Herbal Tea", 1, "#7aa05a", "Fern and honey in hot water. It calms you down."],
];
/** Potions: [key, name, effect, icon colours, description]. */
export const POTIONS = [
  ["potion_heal", "Healing Draught", "heal", ["#e0506a", "#ffd8e0"], "Drink it to heal at once."],
  ["potion_antidote", "Antidote", "antidote", ["#6ac06a", "#e0ffe0"], "Drink it to shake off slowness and sickness."],
  ["potion_night", "Night Vision Draught", "night", ["#4a58d8", "#d8e0ff"], "Drink it and the dark is brighter for a few minutes."],
  ["potion_swift", "Swift Draught", "swift", ["#e8c040", "#fff6d0"], "Drink it to run faster for a minute and a half."],
];

/**
 * Command. Registers the shop items and their recipes.
 *
 * @param {{item: Function, R: Function}} reg - items.js `item(key, name, kind, o)` and recipe adder `R(out, n, ins, station)`
 */
export function registerShopItems({item, R}) {
  for (const [key, name, hunger, c1, desc] of [...SWEETS, ...MEALS]) item(key, name, "food", {hunger, icon: {kind: "food", c1}, desc});
  for (const [key, name, potion, [c1, c2], desc] of POTIONS) item(key, name, "food", {hunger: 0, potion, stack: 8, icon: {kind: "jump_bottle", c1, c2}, desc});
  item("sugar", "Sugar", "material", {icon: {kind: "tuft", c1: "#f6f2ea"}, desc: "White sugar. Sweets and baking."});
  item("paper", "Paper", "material", {icon: {kind: "b2_page", c1: "#efe6c8"}, desc: "A pressed sheet for writing."});
  item("ink", "Ink", "material", {icon: {kind: "dye", c1: "#2a2a48"}, desc: "Dark ink for pens and presses."});
  item("wax", "Wax", "material", {icon: {kind: "tuft", c1: "#f0e0a0"}, desc: "Beeswax, for candles."});
  item("candle", "Candle", "material", {icon: {kind: "bone", c1: "#f6ecc8"}, desc: "A little wax candle. Soft light on a table."});
  for (const [key, name, c1, c2, desc] of [
    ["field_guide", "Field Guide", "#4a7a3a", "#e8dcb0", "Plants, birds and tracks, drawn by hand."],
    ["almanac", "Almanac", "#7a4a2a", "#e8c870", "Weather, tides and the best day to plant."],
    ["songbook", "Songbook", "#3a4a7a", "#e8d8b0", "Tunes for a whistle or a box."],
  ]) item(key, name, "gadget", {stack: 16, icon: {kind: "shop_book", c1, c2}, desc});
  item("pet_treat", "Pet Treat", "food", {hunger: 1, icon: {kind: "food", c1: "#b8844a"}, desc: "A crunchy biscuit. Pets and Buddies like it."});
  item("buddy_feed", "Buddy Feed", "material", {icon: {kind: "seeds", c1: "#d8b860", c2: "#a87a3a"}, desc: "A bag of grain, berries and honey for Buddies."});

  R("sugar", 2, [["carrot", 2]], "kiln");
  R("paper", 3, [["fiber", 4]], "bench");
  R("ink", 2, [["coal", 1], ["berries", 1]], "bench");
  R("honey", 1, [["flower_sunpoppy", 3], ["flower_marigold", 3]], "kiln");
  R("wax", 2, [["honey", 1]], "kiln");
  R("candle", 4, [["wax", 1], ["string", 1]], "bench");
  R("honey_drop", 4, [["honey", 1], ["sugar", 1]], "kiln");
  R("rock_candy", 2, [["sugar", 3]], "kiln");
  R("toffee", 3, [["sugar", 2], ["honey", 1]], "kiln");
  for (const [key, dye] of [["lollipop_red", "dye_red"], ["lollipop_lime", "dye_green"], ["lollipop_blue", "dye_blue"]]) R(key, 2, [["sugar", 2], [dye, 1], ["stick", 1]], "kiln");
  R("meat_pie", 1, [["wheat", 2], ["chop", 1]], "kiln");
  R("fruit_tart", 1, [["wheat", 1], ["berries", 2], ["honey", 1]], "kiln");
  R("smoked_fish", 1, [["raw_fish", 1], ["coal", 1]], "kiln");
  R("sausage", 2, [["chop", 1], ["fiber", 1]], "kiln");
  R("cider", 1, [["apple", 3]], "kiln");
  R("herbal_tea", 1, [["fern", 2], ["honey", 1]], "kiln");
  R("potion_heal", 1, [["glass", 1], ["berries", 2], ["glowcap", 1]], "kiln");
  R("potion_antidote", 1, [["glass", 1], ["fern", 2], ["spore", 1]], "kiln");
  R("potion_night", 1, [["glass", 1], ["glowcap", 2], ["glow_dust", 1]], "kiln");
  R("potion_swift", 1, [["glass", 1], ["honey", 1], ["feather", 1]], "kiln");
  R("field_guide", 1, [["paper", 4], ["ink", 1]], "bench");
  R("almanac", 1, [["paper", 3], ["ink", 1], ["flower_sunpoppy", 1]], "bench");
  R("songbook", 1, [["paper", 3], ["ink", 1], ["feather", 1]], "bench");
  R("pet_treat", 4, [["chop", 1], ["wheat", 1]], "kiln");
  R("buddy_feed", 1, [["wheat", 2], ["berries", 2], ["honey", 1]], "bench");
}
