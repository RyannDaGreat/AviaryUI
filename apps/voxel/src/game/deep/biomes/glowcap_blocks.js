/**
 * Blocks of the Glowcap Forest (deep/biomes/glowcap_forest.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `glowcap294`):
 *  - Shelf Step: a half-height step of shelf fungus. Spirals of them wind up the stalks of the giant mushrooms (the top half twin carries the next step of the spiral).
 *  - Spring Cap: a springy mushroom cap. Land on it and it throws you back up higher than you fell; a few hops reach the first caps.
 *  - Spore Cloud: a soft drifting cloud of spores. You walk through it, a little slower.
 *  - Glow Silt: river bed that glows teal. It lights the river from under the water.
 */

/** Boxes (sixteenths of a block) of the two step halves: the bottom half and the top half of a cell. */
const STEP_LOW = [[0, 0, 0, 16, 8, 16]], STEP_HIGH = [[0, 8, 0, 16, 16, 16]];
/** A spore cloud slows the player to this share of the walking speed. */
const CLOUD_SLOW = 0.8;
/** A spring cap throws a landing player back at this share of the landing speed (player.js: a bounce block; the Spring Pad is 1.25). */
const SPRING_BOUNCE = 1.5;

const step = (key, boxes, extra) => [key, "Shelf Step", "cap_shelf", {shape: "box", boxes, opaque: false, hardness: 0.7, tool: "axe", sound: "wood", color: "#d89a5a", light: 4, lightColor: "#ffb870", cat: "build",
  desc: "A half-height step of shelf fungus. It spirals up giant mushroom stalks.", ...extra}];

export const GLOWCAP_BLOCKS = [
  step("cap_step", STEP_LOW, {}),
  step("cap_step_hi", STEP_HIGH, {item: "cap_step", hideItem: true}),
  ["spring_cap", "Spring Cap", {top: "spring_cap_top", bottom: "spring_cap_side", side: "spring_cap_side"}, {hardness: 0.5, tool: "axe", sound: "cloth", color: "#e0508c", light: 5, lightColor: "#ff6fae", cat: "function", bounce: SPRING_BOUNCE, cushion: true,
    desc: "A springy mushroom cap. It throws you up higher than you fell."}],
  ["spore_cloud", "Spore Cloud", "spore_cloud", {shape: "cube", solid: false, opaque: false, alpha: "blend", lightBlock: 0, light: 4, lightColor: "#7fe6ff", hardness: 0, tool: "any", drop: null, sound: "cloth", color: "#6fd8e8",
    replaceable: true, slow: CLOUD_SLOW, cat: "nature", desc: "A soft glowing cloud of spores. It slows you down."}],
  ["glow_silt", "Glow Silt", "glow_silt", {hardness: 0.5, tool: "spade", sound: "sand", color: "#2a9c92", light: 9, lightColor: "#35e0c8", cat: "nature",
    desc: "Wet silt full of glowing algae. It lights rivers from below."}],
];
