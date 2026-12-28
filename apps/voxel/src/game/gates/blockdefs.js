/**
 * Blocks, items and recipes of the ring gates. blocks.js calls `registerGateBlocks(def, registerTile)` once at its end and items.js
 * `registerGateItems(item, R, blocks)` once at its end, so no older id moves. Every block here is `late` and `noItem` for the block-item loop of items.js; the
 * two pieces get their items in registerGateItems (from the `gateItem` flag).
 *
 *   Gate Ring    a steel block with a pale inlay. Thirteen of them make the ring (gates/frame.js: two uprights of five and a lintel of three, on solid ground).
 *   Gate Dialer  a waist-high pedestal. Right click it within six blocks of a ring: pick a destination, and the horizon opens.
 */
import {STEEL} from "./tiles.js";

/** Item keys of the two pieces. */
export const KEYS = {ring: "gate_ring", dialer: "gate_dialer"};
/** Block colour (particles, map) of the pieces, as a hex string. */
const COLOUR = "#" + STEEL.map(v => v.toString(16).padStart(2, "0")).join("");
/** The dialer is a pedestal 12 sixteenths square and 12 tall (boxes are [x0, y0, z0, x1, y1, z1] in sixteenths). */
const DIALER_BOX = [2, 0, 2, 14, 12, 14];
/** Light the dialer's panel gives. */
const DIALER_LIGHT = 4;

/** What one crafting makes and costs (at the forge: it takes sunstone and lenses, so a gate is a mid-game build). */
const RECIPES = [
  [KEYS.ring, 2, [["iron_ingot", 2], ["stone_brick", 2], ["sunstone", 1]]],
  [KEYS.dialer, 1, [["iron_ingot", 3], ["lens", 2], ["sunstone", 2], ["copper_ingot", 1]]],
];

/**
 * Command. Registers the two gate blocks (appends to the registry).
 *
 * @param {Function} def - blocks.js `def`
 * @param {Function} registerTile - blocks.js `registerTile`
 */
export function registerGateBlocks(def, registerTile) {
  for (const tile of ["gate_ring_side", "gate_ring_face", "gate_dialer_top", "gate_dialer_side"]) registerTile(tile, COLOUR);
  const own = {late: true, noItem: true, gateItem: true, hardness: 3, tool: "pick", sound: "metal", cat: "function", color: COLOUR};
  def(KEYS.ring, "Gate Ring", {top: "gate_ring_side", bottom: "gate_ring_side", side: "gate_ring_face"}, {...own, gate: "ring",
    desc: "Ring block of a gate. Build an arch 3 wide, 5 tall."});
  def(KEYS.dialer, "Gate Dialer", {top: "gate_dialer_top", bottom: "gate_dialer_side", side: "gate_dialer_side"}, {...own, gate: "dialer", shape: "box", boxes: [DIALER_BOX], opaque: false, lightBlock: 0, light: DIALER_LIGHT,
    desc: "Right click within six blocks of a ring to dial."});
}

/**
 * Command. Registers the items of the two pieces and their forge recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerGateItems(item, R, blocks) {
  for (const b of blocks) if (b.gateItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  for (const [key, count, ingredients] of RECIPES) R(key, count, ingredients, "forge");
}
