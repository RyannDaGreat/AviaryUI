/**
 * The Glider Rack block of the summit's launch ramp (landmarks/summit.js): a crate that holds Hang Gliders (loot table `glider_rack`, loot.js). `registerGliderRack`
 * runs once at the very end of blocks.js, so no older block id moves. The rack is also an item you craft (`registerGliderRackItem`, called at the end of items.js, so no
 * older item id moves): one you put down yourself starts empty (interact.js clears the loot of a placed container), so only the summit's rack holds free wings.
 */

/** Tiles reused for the rack: a crate. */
const RACK_TILES = {top: "crate_top", bottom: "crate_top", side: "crate_side"};

/**
 * Command. Defines the Glider Rack block (appends to the registry).
 *
 * @param {Function} def - blocks.js `def`
 */
export function registerGliderRack(def) {
  def("glider_rack", "Glider Rack", RACK_TILES, {late: true, noItem: true, hardness: 1.5, tool: "axe", sound: "wood", color: "#b05a3c", cat: "function",
    container: 27, loot: "glider_rack", desc: "A rack of folded wings, left for whoever climbs up."});
}

/**
 * Command. Registers the Glider Rack item and its recipe (a rack of planks and sticks, lashed with rope).
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerGliderRackItem(item, R, blocks) {
  const rack = blocks.find(b => b.key === "glider_rack");
  item("glider_rack", rack.name, "block", {block: rack.id, cat: rack.cat, desc: "Stores wings. Put it down, right click to open it."});
  R("glider_rack", 1, [["#plank", 6], ["stick", 4], ["rope", 2]], "bench");
}
