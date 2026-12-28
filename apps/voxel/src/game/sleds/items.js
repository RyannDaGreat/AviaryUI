/**
 * The Sled and Toboggan items (sleds/): craft it at a bench from planks, sticks and rope, right click the top of a block to put it down, right click it to sit, hit an
 * empty sled to take it back. Registered last in items.js, so saved item ids never move. (Ice Skates are movement gear: gaps/movegear/.)
 */

/**
 * Command. Registers the sled item and its recipe.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 */
export function registerSledItems(item, R) {
  item("sled", "Sled", "gadget", {stack: 1, icon: {kind: "sled", c1: "#a8794a", c2: "#6c727a"}, aliases: ["sledge", "snow sled"],
    desc: "Put it on the ground and sit. Slides downhill, fastest on ice."});
  R("sled", 1, [["#plank", 4], ["stick", 3], ["rope", 1]], "bench");
}

/**
 * Command. Registers the Toboggan item and its recipe. A later registration than the Sled's (items.js calls it at the very end), so no saved item id moves.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 */
export function registerTobogganItem(item, R) {
  item("toboggan", "Toboggan", "gadget", {stack: 1, icon: {kind: "toboggan", c1: "#b88a52", c2: "#a8794a"}, aliases: ["two-seat sled", "double sled"],
    desc: "A sled for two. A following dog or wolf rides behind you."});
  R("toboggan", 1, [["#plank", 7], ["stick", 4], ["rope", 2]], "bench");
}
