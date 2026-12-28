/**
 * Blocks of the Ember Orchard (deep/biomes/ember_orchard.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `orchard294`):
 *  - Charred Log: the wood of the burning trees. Black bark with glowing cracks.
 *  - Ember Bud and Ember Fruit: the fruit. A bud ripens into a fruit (`ripens`, sim.js) and a picked fruit leaves a bud behind (`regrows`, interact.js), so an orchard can be picked again and again.
 *  - Ember Flame: the flames on the crown of a burning tree. It burns whoever stands in it.
 * The leaves of a burning tree are the older Ember Leaves.
 */

/** Light levels (0 to 15): a flame, a ripe fruit, a bud. */
const FLAME_LIGHT = 13, FRUIT_LIGHT = 9, BUD_LIGHT = 3;
/** Seconds a bud takes to ripen: [least, spread] (the larder's crops take 30 to 60 per stage). */
const RIPEN_SECONDS = [60, 60];
/** Burn of one flame tick (half hearts); the tick is the player's environment damage period. */
const FLAME_DAMAGE = 1;

export const ORCHARD_KEYS = ["charred_log", "ember_bud", "ember_fruit", "ember_flame", "ember_leaves", "barrel", "lantern_paper_red"];

export const ORCHARD_BLOCKS = [
  ["charred_log", "Charred Log", {top: "charred_log_top", bottom: "charred_log_top", side: "charred_log_side"}, {hardness: 1.6, tool: "axe", sound: "wood", color: "#2e2622", cat: "wood",
    desc: "Wood from a burning tree that never burns up. Glowing cracks."}],
  ["ember_bud", "Ember Bud", "ember_bud", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#8a3a22", lightColor: "#ff6a2a", light: BUD_LIGHT,
    cat: "plants", attached: "ceiling", replaceable: true, ripens: "ember_fruit", ripenIn: RIPEN_SECONDS, drop: null, hideItem: true, boxes: [[5, 6, 5, 11, 16, 11]],
    desc: "A closed bud on a burning branch. It ripens into a fruit."}],
  ["ember_fruit", "Ember Fruit", "ember_fruit", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0.1, tool: "any", sound: "grass", color: "#ff8a2a", lightColor: "#ff9a3a", light: FRUIT_LIGHT,
    cat: "plants", attached: "ceiling", replaceable: true, regrows: "ember_bud", drop: "ember_fruit", hideItem: true, boxes: [[4, 2, 4, 12, 16, 12]],
    desc: "A fruit that glows like a coal. Pick it. A new bud grows where it hung."}],
  ["ember_flame", "Ember Flame", "ember_flame", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#ff7a22", lightColor: "#ff8a2a", light: FLAME_LIGHT,
    cat: "light", replaceable: true, damage: FLAME_DAMAGE, drop: null, hideItem: true, boxes: [[2, 0, 2, 14, 14, 14]],
    desc: "A flame on a burning tree. It burns whoever stands in it."}],
];
