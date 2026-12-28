/**
 * Items of the vampire castle: the Coffin's block item and the Vampire Fang a vampire drops. items.js calls `registerVampireItems(item, blocks)` at its
 * end, so no older item id moves.
 */

/** What a collector pays for a fang, in brass coins (a trinket is worth 2 to 5; a fang is the trophy of a fight in the dark). */
const FANG_VALUE = 6;

/**
 * Command. Registers the vampire items.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Array<object>} blocks - the block registry
 */
export function registerVampireItems(item, blocks) {
  const coffin = blocks.find(b => b.key === "coffin");
  item("coffin", coffin.name, "block", {block: coffin.id, cat: coffin.cat, desc: coffin.desc});
  item("vampire_fang", "Vampire Fang", "material", {icon: {kind: "bone", c1: "#efe6e0"}, value: FANG_VALUE, desc: "A long white fang. Vampires keep to the dark."});
}
