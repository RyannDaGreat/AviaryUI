/**
 * The Rowboat item (boats/): craft it at a bench from planks and sticks, right click water with it to put a boat on the surface, hit an empty boat
 * to take it back. Registered last in items.js, so saved item ids never move.
 */

/**
 * Command. Registers the rowboat item and its recipe.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 */
export function registerBoatItems(item, R) {
  item("rowboat", "Boat", "gadget", {stack: 1, icon: {kind: "rowboat", c1: "#8a6038", c2: "#c8b080"}, desc: "Place on water. Right click to sit. WASD rows. Shift leaves."});
  R("rowboat", 1, [["#plank", 5], ["stick", 2]], "bench");
}
