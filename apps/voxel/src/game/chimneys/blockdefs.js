/**
 * Chimney blocks: the Smokestack and the Boiler Vent. They are what the world's chimneys, workshop stacks and boiler vents are made of, and
 * what the player builds the same with. blocks.js calls `registerChimneyBlocks(def)` at its very end and items.js calls
 * `registerChimneyItems(item, R, blocks)` at its very end, so no saved block or item id moves. The smoke itself is an effect site
 * (effects/sites.js STACK) drawn by effects/air.js when chimneys/heat.js finds a fire below.
 */
/** Kinds: [key, name, tile of the sides, colour, plume, recipe, description]. plume is "smoke" (grey, slow, tall) or "steam" (white, quick, short). */
const KINDS = [
  ["smokestack", "Smokestack", "red_brick", "#a4503a", "smoke", [["red_brick", 4]],
    "Smokes when a fire burns below it in a clear shaft."],
  ["boiler_vent", "Boiler Vent", "age_brass", "#be9248", "steam", [["copper_ingot", 3], ["iron_ingot", 1]],
    "Puffs steam when a fire burns below it in a clear shaft."],
];

/**
 * Command. Registers the chimney blocks (appends to the registry). Every block is `late` and `noItem`: items.js makes block items in the order
 * of the blocks, so a new block's item would move every later item id; `registerChimneyItems` makes these items at the very end instead.
 *
 * @param {Function} def - blocks.js `def`
 */
export function registerChimneyBlocks(def) {
  for (const [key, name, side, color, plume, , desc] of KINDS) {
    def(key, name, {top: "kiln_top", bottom: side, side}, {hardness: 1.8, sound: "stone", color, cat: "build", late: true, noItem: true, chimneyItem: true, chimney: plume, desc});
  }
}

/**
 * Command. Registers the chimney items and their recipes (a bench).
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {object[]} blocks - the block registry (blocks.js; passed in because blocks.js imports this file)
 */
export function registerChimneyItems(item, R, blocks) {
  for (const b of blocks) if (b.chimneyItem) item(b.item, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  for (const [key, , , , , recipe] of KINDS) R(key, 1, recipe, "bench");
}
