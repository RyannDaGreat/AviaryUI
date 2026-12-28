/**
 * Blocks of the deep layers. Every other layer is built from blocks that already exist (PALETTE DISCIPLINE); the underworld needed two:
 * its dark islands are cinder glass (lava cooled glassy and black) under a skin of ash. Both belong to the underworld palette only:
 * black and violet-black glass, ash grey, with the orange of lava and magma rock as the accent.
 * blocks.js calls `registerDeepBlocks(def)` once, after the last register call before the derived arrays, so no older block id moves.
 */

/**
 * Command. Registers the deep blocks (appends to the registry).
 *
 * @param {Function} def - blocks.js `def`
 */
export function registerDeepBlocks(def) {
  def("cinder_glass", "Cinder Glass", "cinder_glass", {hardness: 2.8, tier: 1, sound: "glass", color: "#2b2633", cat: "stone",
    desc: "Black glass from cooled lava, with sharp curved edges."});
  def("ash", "Ash", "ash", {hardness: 0.5, tool: "spade", sound: "sand", color: "#8d8a86", cat: "nature",
    desc: "Soft grey ash from the underworld. It puffs at every step."});
}
