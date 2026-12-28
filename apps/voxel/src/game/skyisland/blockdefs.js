/**
 * Blocks of assemblies, sky islands and the airship. Registered at the end of blocks.js (ids of older blocks never move). Tiles are reused, so
 * the texture painters need nothing new.
 */

/**
 * Command. Registers the blocks.
 * @param {(key: string, name: string, tiles: string|object, o?: object) => number} def - the block registry's `def`
 */
export function registerSkyBlocks(def) {
  // the ground anchor of a tether chain: a stone plinth banded with iron; breaking it snaps the chain
  def("sky_anchor", "Anchor Stone", {top: "deep_brick", bottom: "deep_brick", side: "basalt_brick"}, {
    hardness: 6, tier: 2, sound: "metal", color: "#4a4e5a", cat: "build", anchor: true, drop: "sky_anchor",
    desc: "Holds a sky island's chain to the ground.",
  });
  // stand-in for a chain link while it is aimed at and mined (links are not blocks; sky.chain gives them a hardness and sounds)
  def("sky_chain", "Chain Link", {top: "forge_top", bottom: "forge_top", side: "forge_top"}, {
    hardness: 5, tier: 2, sound: "metal", color: "#6d7482", cat: "build", noItem: true, drop: null, desc: "A huge iron link of a sky island's chain.",
  });
  // the wheel of an airship: right click to take the helm
  def("ship_helm", "Ship Helm", {top: "oak_planks", bottom: "oak_planks", side: "workbench_side"}, {
    shape: "box", boxes: [[6, 0, 6, 10, 11, 10], [1, 11, 6, 15, 15, 10]], opaque: false, hardness: 1.5, tool: "axe", sound: "wood", color: "#a0723e", cat: "function", helm: true,
    desc: "Steers ships. In a hull on water, right click to launch it.",
  });
}
