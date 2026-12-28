/**
 * Blocks of the underground biomes (see agents/.scratchpad/voxel2/changes2.md, "underground biome map"): the old mine and the lattice station.
 * blocks.js calls `registerDepthsBlocks(def)` once, at the very end of the register calls, so no older block id moves.
 * Palettes: mine = dark oak timber, iron rail, lantern amber, grey rock; lattice = graphite and steel hull, one cyan accent (lit strips, consoles, the core).
 */

/** Light level of a hull light strip, a console screen and the reactor core. */
const STRIP_LIGHT = 13, SCREEN_LIGHT = 8, CORE_LIGHT = 15;
/** Rail carpet height (16ths) and the cart body box (16ths). */
const RAIL_HEIGHT = 2, CART_BOX = [[1, 0, 2, 15, 10, 14]];

/**
 * Command. Registers the mine and lattice blocks (appends to the registry).
 *
 * @param {Function} def - blocks.js `def`
 */
export function registerDepthsBlocks(def) {
  const rail = key => def(key, "Mine Rail", key, {shape: "carpet", solid: false, opaque: false, alpha: "cutout", boxes: [[0, 0, 0, 16, RAIL_HEIGHT, 16]], hardness: 0.4, tool: "any", sound: "metal", cat: "build", replaceable: true, attached: "floor", color: "#96989f", item: "mine_rail_x", drop: "mine_rail_x"});
  rail("mine_rail_x"); rail("mine_rail_z");
  def("mine_cart", "Ore Cart", {top: "mine_cart_top", bottom: "mine_cart_side", side: "mine_cart_side"}, {shape: "box", boxes: CART_BOX, opaque: false, hardness: 1, tool: "any", sound: "metal", cat: "build", color: "#6a6e7c"});

  const hull = (key, name, tile, o = {}) => def(key, name, tile ?? key, {hardness: 3, sound: "metal", cat: "build", ...o});
  hull("hull_plate", "Hull Plate", null, {color: "#4c586a"});
  hull("hull_dark", "Dark Hull", null, {color: "#2c323e"});
  hull("hull_floor", "Hull Grating", null, {color: "#3c4450"});
  hull("hull_panel", "Hull Panel", null, {color: "#445064"});
  hull("hull_lit", "Hull Light", null, {color: "#9ee8ff", light: STRIP_LIGHT, cat: "light"});
  hull("hull_console", "Control Console", null, {color: "#2a4a5e", light: SCREEN_LIGHT, cat: "light"});
  hull("core_glow", "Reactor Core", null, {color: "#78e0ff", light: CORE_LIGHT, hardness: -1, cat: "light"});
}
