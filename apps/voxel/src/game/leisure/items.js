/**
 * Items and recipes of the alley's blocks (leisure/bowlblocks.js, leisure/poolblocks.js). `registerLeisureItems(item, R, blocks)` runs once at the very end of
 * items.js, so saved item ids never move. Every recipe is made at the bench from planks, stone, hide, wool and iron. A pool table is two crafts, one per half.
 */

/** Lane blocks per craft. */
const LANES_PER_CRAFT = 3;

/**
 * Command. Registers the items of the alley and their recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)` @param {Function} R - items.js recipe function `R(out, n, inputs, station)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerLeisureItems(item, R, blocks) {
  for (const key of ["pin_deck", "bowling_lane", "ball_rack", "pool_right", "pool_left"]) {
    const b = blocks.find(block => block.key === key);
    item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  }
  R("bowling_lane", LANES_PER_CRAFT, [["#plank", 6], ["stone", 1]], "bench");
  R("pin_deck", 1, [["#plank", 6], ["hide", 2], ["iron_ingot", 2]], "bench");
  R("ball_rack", 1, [["#plank", 2], ["stone", 3]], "bench");
  for (const half of ["pool_right", "pool_left"]) R(half, 1, [["#plank", 4], ["#fluff", 3], ["hide", 1], ["iron_ingot", 1]], "bench");
}
