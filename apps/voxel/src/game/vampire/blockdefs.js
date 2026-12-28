/**
 * The vampire castle's one new block: the Coffin, a container that holds what the sleeper left (loot table `vampire_crypt`, loot.js). It reuses
 * the dark bog planks and the keep's tile for its faces, so it adds no texture. blocks.js calls `registerVampireBlocks(def)` once, at its end, so no
 * older block id moves; the block is `late` and `noItem` (as the giants' blocks are), so no item is made for it in the middle of the item list; vampire/items.js makes it at the end.
 */

/** Hit points of the lid in digging time: a coffin is wood, like a chest. */
const COFFIN_HARDNESS = 1.5;
/** A coffin's box inside its cell, in 16ths: a little inset so a row of them shows its seams. */
const COFFIN_BOX = [[1, 0, 1, 15, 11, 15]];

/**
 * Command. Registers the vampire blocks.
 * @param {Function} def - blocks.js `def(key, name, tiles, options)`
 */
export function registerVampireBlocks(def) {
  def("coffin", "Coffin", {top: "keep_tile", bottom: "bog_planks", side: "bog_planks"}, {hardness: COFFIN_HARDNESS, tool: "axe", sound: "wood", cat: "function", late: true, noItem: true, shape: "box",
    opaque: false, lightBlock: 0, boxes: COFFIN_BOX, container: 27, loot: "vampire_crypt", color: "#3a2a24", desc: "A coffin. Whoever slept in it left things behind."});
}
