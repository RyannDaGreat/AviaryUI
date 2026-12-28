/**
 * The items and recipes of the arcade cabinets: one item per game, made at the bench. `registerCabinetItems(item, R, blocks)` runs once at the very end
 * of items.js, so saved item ids never move.
 */

/** What one cabinet costs: a frame of planks, iron for the machine, glass for the screen, copper for the wiring. */
const COST = [["#plank", 6], ["iron_ingot", 2], ["glass", 2], ["copper_ingot", 1]];

/**
 * Command. Registers the cabinet items and their recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerCabinetItems(item, R, blocks) {
  for (const b of blocks) {
    if (!b.cabinet || b.facing !== 0) continue;
    item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
    R(b.key, 1, COST, "bench");
  }
}
