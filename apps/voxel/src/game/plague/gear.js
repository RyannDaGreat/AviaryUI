/**
 * Gear of the plague, registered at the very end of blocks.js and items.js (after the 2.3.12 source, so no saved id moves; tests/registry_ids.mjs):
 *  - the Hazmat set (Gas Mask, Hazmat Suit, Hazmat Leggings, Hazmat Boots): each worn piece takes a share off the chance that a carrier's touch makes the player sick;
 *  - six Plague Samples, one for each kind of zombie, that the clinic's research asks for (clinic.js);
 *  - the Plague Serum, the reward of the research: a creature given it cannot catch the plague for good;
 *  - the Quarantine Barricade, a block to fence off patients and the turned.
 * Every key starts with `pl_` or `hazmat_` or `sample_`.
 */

/** The share of the infection chance each hazmat piece takes off (head, chest, legs, feet); worn together they take 90 percent: a full set is not an immunity. */
export const HAZMAT_SHARES = [0.27, 0.31, 0.18, 0.14];
/** Armour points and wear of the pieces (a little under hide), and the colours of the set. */
const HAZMAT = {names: ["Gas Mask", "Hazmat Suit", "Hazmat Leggings", "Hazmat Boots"], keys: ["hazmat_mask", "hazmat_suit", "hazmat_legs", "hazmat_boots"], slots: ["head", "chest", "legs", "feet"],
  points: [1, 3, 2, 1], wear: 200, c1: "#e8c93e", c2: "#3a3f45", icons: ["helmet", "vest", "legs", "boots"],
  cost: [["glass", 2, "hide", 2], ["hide", 8, "jelly", 2], ["hide", 6, "jelly", 1], ["hide", 4, "jelly", 1]]};
/** The zombie kinds that leave a sample (the keys of zombies, plague/zombies.js and enemies/night.js) and the name of each sample. */
export const SAMPLE_KINDS = ["zombie", "runner", "brute", "spitter", "bloater", "armored"];
/** Chance that a killed zombie of one of those kinds leaves its sample. */
export const SAMPLE_CHANCE = 0.35;
/** Colour of the sample vials (rgb hex) by kind, so the six read apart in the pack. */
const SAMPLE_COLOUR = {zombie: "#8aa65a", runner: "#d8a23a", brute: "#a8563a", spitter: "#7ad84a", bloater: "#c8d86a", armored: "#8a94a0"};
/** Hardness of a barricade: wood, a little tougher than planks. */
const BARRICADE_HARDNESS = 1.4;

/** Pure function. The key of a kind's sample. @example sampleKey("runner") // "sample_runner" */
export const sampleKey = kind => `sample_${kind}`;

/**
 * Pure function. The share (0..1) a set of worn pieces takes off the infection chance: the sum of their `plague` fields.
 *
 * @param {Array<{plague?: number}|null>} defs - item definitions of the worn pieces (null for an empty slot)
 * @returns {number}
 *
 * @example protection([{plague: 0.27}, {plague: 0.31}, null, {plague: 0.14}]) // 0.72
 * @example protection([null, null, null, null]) // 0
 */
export const protection = defs => Math.min(1, defs.reduce((sum, d) => sum + (d?.plague ?? 0), 0));

/**
 * Command. Registers the Quarantine Barricade late and without an automatic item (it is made in `registerPlagueGear`).
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerPlagueBlocks(def) {
  def("pl_barricade", "Quarantine Barricade", "pl_barricade", {late: true, noItem: true, plGear: true, hardness: BARRICADE_HARDNESS, tool: "axe", sound: "wood", color: "#c8a23a", cat: "build",
    desc: "Fences in the sick. Stack two: mobs jump one block."});
}

/**
 * Command. Registers the items of the plague gear and their recipes.
 *
 * @param {Function} item - items.js item(key, name, kind, options) @param {Function} R - recipe function R(out, n, ins, station) @param {object[]} blocks - the block registry
 */
export function registerPlagueGear(item, R, blocks) {
  for (const b of blocks) if (b.plGear) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  HAZMAT.keys.forEach((key, i) => {
    item(key, HAZMAT.names[i], "armor", {slot: HAZMAT.slots[i], defense: HAZMAT.points[i], dur: HAZMAT.wear, stack: 1, plague: HAZMAT_SHARES[i], icon: {kind: HAZMAT.icons[i], c1: HAZMAT.c1, c2: HAZMAT.c2},
      desc: i === 0 ? "Cuts the chance of catching the plague." : "Part of the hazmat set against the plague."});
    const [a, an, b, bn] = HAZMAT.cost[i];
    R(key, 1, [[a, an], [b, bn]], "bench");
  });
  for (const kind of SAMPLE_KINDS) item(sampleKey(kind), `${kind[0].toUpperCase()}${kind.slice(1)} Sample`, "material", {stack: 16, icon: {kind: "dye", c1: SAMPLE_COLOUR[kind]}, desc: "A vial of rot from a zombie. The clinic wants it."});
  item("plague_serum", "Plague Serum", "material", {stack: 4, icon: {kind: "dye", c1: "#f2f6a8"}, desc: "Makes a creature immune to the plague for ten days."});
  R("pl_barricade", 4, [["#plank", 4], ["rope", 1]], "bench");
}
