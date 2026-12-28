/**
 * The Treasure Map item and its recipe (finds/treasure.js has what it does). Called at the very end of items.js, so saved item ids never move.
 */

/**
 * Command. Registers the Treasure Map and its recipe at the Cartography Table (the `maps` station).
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 */
export function registerTreasureItems(item, R) {
  item("treasure_map", "Treasure Map", "gadget", {stack: 1, icon: {kind: "find"}, desc: "Right click to read it and mark an X. Hold right click to see the X on the map. Read it in a cave: it points to a cave nook."});
  R("treasure_map", 1, [["paper", 1], ["ink", 1], ["gnome_coin", 3]], "maps");
}
