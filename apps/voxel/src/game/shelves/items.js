/**
 * The one item the shelves added: a Blank Book (bound pages with nothing written in them). Registered last in items.js so saved item ids never move.
 * Nothing in the game writes into books yet, so it is only for keeping, selling and filling shelves; it is not a writing system.
 */

/**
 * Command. Registers the Blank Book and its recipe.
 *
 * @param {Function} item - the registry's `item(key, name, kind, options)`
 * @param {Function} R - the registry's recipe function
 */
export function registerShelfItems(item, R) {
  item("blank_book", "Blank Book", "material", {stack: 16, icon: {kind: "shop_book", c1: "#7a6a4a", c2: "#efe6c8"}, desc: "A bound book with empty pages."});
  R("blank_book", 1, [["paper", 3], ["hide", 1]], "bench");
}
