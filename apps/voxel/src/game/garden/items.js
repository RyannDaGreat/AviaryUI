/**
 * Items and recipes of the garden blocks (garden/blocks.js): railings, hedges and their topiary shapes, lattice, path edging, flower beds, the birdbath
 * and lamp posts. `registerGardenItems(item, R, blocks)` runs once at the very end of items.js, so saved item ids never move. Every recipe is made at the
 * bench; a hedge is also cut into shapes with shears, so no shape is only found in a village.
 */

/** Pieces per craft. */
const FENCES_PER_CRAFT = 6, HEDGES_PER_CRAFT = 3, TRELLIS_PER_CRAFT = 4, EDGING_PER_CRAFT = 6, POLES_PER_CRAFT = 3, BEDS_PER_CRAFT = 2;
/** Grass fiber one craft of hedges takes. */
const HEDGE_FIBER = 6;

/**
 * Command. Registers the garden's items and recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerGardenItems(item, R, blocks) {
  for (const b of blocks) if (b.gardenItem && !b.wet) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  R("iron_fence", FENCES_PER_CRAFT, [["iron_ingot", 3]], "bench");
  R("iron_fence_white", 2, [["iron_fence", 2], ["plaster_white", 1]], "bench");
  R("hedge", HEDGES_PER_CRAFT, [["fiber", HEDGE_FIBER], ["stick", 1]], "bench"); // leaves never drop as items, so the hedge is bound from grass fiber and a stick
  for (const shape of ["hedge_ball", "hedge_cone", "hedge_tiered"]) R(shape, 1, [["hedge", 2], ["stone", 1]], "bench");
  R("trellis", TRELLIS_PER_CRAFT, [["stick", 6]], "bench");
  R("trellis_ivy", 1, [["trellis", 1], ["fiber", 2]], "bench");
  R("edging_brick", EDGING_PER_CRAFT, [["red_brick", 2]], "bench");
  R("edging_stone", EDGING_PER_CRAFT, [["stone_brick", 2]], "bench");
  R("flower_bed_pink", BEDS_PER_CRAFT, [["flower_pinkwhorl", 3], ["stone", 2]], "bench");
  R("flower_bed_yellow", BEDS_PER_CRAFT, [["flower_sunpoppy", 3], ["stone", 2]], "bench");
  R("flower_bed_blue", BEDS_PER_CRAFT, [["flower_bluebell", 3], ["stone", 2]], "bench");
  R("flower_bed_mixed", BEDS_PER_CRAFT, [["flower_pinkwhorl", 1], ["flower_sunpoppy", 1], ["flower_bluebell", 1], ["stone", 2]], "bench");
  R("birdbath", 1, [["stone", 5]], "bench");
  R("lamp_post", POLES_PER_CRAFT, [["iron_ingot", 2]], "bench");
  R("lamp_post_head", 1, [["lantern", 1], ["iron_ingot", 2]], "bench");
  R("lamp_post_low", 1, [["lantern", 1], ["iron_ingot", 1]], "bench");
}
