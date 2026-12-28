/**
 * Blocks of the Silk Warren (deep/biomes/silk_warren.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `silk294`). Silk is thin and you walk through it:
 * the sheets slow you, the cable can be climbed, the cocoons hold loot, and an egg sac hatches when it is broken or stepped on (deep/biomes/silk_watch.js).
 */

/** Boxes (sixteenths of a block) of the three sheets: a pane in the middle of the cell, flat in y, in x or in z. */
const SHEET_BOXES = {y: [[0, 7, 0, 16, 9, 16]], x: [[7, 0, 0, 9, 16, 16]], z: [[0, 0, 7, 16, 16, 9]]};
/** How much a sheet slows the player (a share of the walking speed, as the web does) and the cable (a climb is slow already). */
const SHEET_SLOW = 0.25, CABLE_SLOW = 0.7;
/** The silk keys, for code that must know whether a block is silk (the creatures that crawl on it, the alarm when you touch it). */
export const SILK_KEYS = ["web", "silk_sheet_y", "silk_sheet_x", "silk_sheet_z", "silk_cable"];
/** The silk blocks you can feel through: touching one of these sends a tremor to the spiders (silk_watch.js). The cable is a thread of the web too. */
export const TREMOR_KEYS = SILK_KEYS;

const sheet = (axis, first) => [`silk_sheet_${axis}`, "Silk Sheet", "silk_sheet", {
  shape: "box", boxes: SHEET_BOXES[axis], solid: false, opaque: false, alpha: "cutout", hardness: 0.4, tool: "any", cutBy: "weapon", sound: "cloth", color: "#dfe3ea", cat: "build", slow: SHEET_SLOW, drop: "string",
  hideItem: !first, desc: "Spider silk sheet. It sticks and slows you. Cut through it.",
}];

export const SILK_BLOCKS = [
  sheet("y", true), sheet("x", false), sheet("z", false),
  ["silk_cable", "Silk Cable", "silk_cable", {shape: "box", boxes: [[4, 4, 4, 12, 12, 12]], solid: false, opaque: false, alpha: "cutout", hardness: 0.7, tool: "any", cutBy: "weapon", sound: "cloth", color: "#e6e0cc", cat: "build",
    climb: true, slow: CABLE_SLOW, drop: "string", dropMin: 1, dropMax: 2, desc: "A silk cable as thick as an arm. Climb it."}],
  ["silk_cocoon", "Silk Cocoon", {top: "cocoon_end", bottom: "cocoon_end", side: "cocoon_side"}, {shape: "box", boxes: [[3, 0, 3, 13, 16, 13]], opaque: false, hardness: 0.8, tool: "any", cutBy: "weapon", sound: "cloth", color: "#d8d2bc", cat: "function",
    container: 9, loot: "cocoon", desc: "A bundle wrapped in silk. Cut it open to see inside."}],
  ["silk_victim", "Cocooned Traveler", {top: "cocoon_end", bottom: "cocoon_end", side: "victim_side"}, {shape: "box", boxes: [[2, 0, 2, 14, 16, 14]], opaque: false, hardness: 1, tool: "any", cutBy: "weapon", sound: "cloth", color: "#d8d2bc", cat: "function",
    container: 18, loot: "cocoon_victim", desc: "Somebody walked in and never left. Their pack is still on them."}],
  ["egg_sac", "Spider Egg Sac", "egg_sac", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0.2, tool: "any", sound: "cloth", color: "#e8d8c8", cat: "nature", attached: "floor", replaceable: false,
    boxes: [[2, 0, 2, 14, 11, 14]], drop: "string", hatch: {kind: "spiderling", count: 3}, desc: "Spider eggs in silk. Break or step on it and they hatch."}],
];
