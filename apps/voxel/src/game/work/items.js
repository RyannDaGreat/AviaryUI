/**
 * Item and recipe of the Beehive (work/blocks.js), registered at the very end of items.js so saved item ids never move.
 */

/**
 * Command. Registers the Beehive block item and its recipe.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, inputs, station)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerWorkItems(item, R, blocks) {
  const hive = blocks.find(b => b.key === "beehive");
  item(hive.key, hive.name, "block", {block: hive.id, cat: hive.cat, desc: hive.desc});
  R("beehive", 1, [["hay_bale", 1], ["#plank", 2], ["stick", 2]], "bench");
}
