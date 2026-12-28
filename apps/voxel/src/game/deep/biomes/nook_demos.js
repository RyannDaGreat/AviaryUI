/**
 * Demos of the nooks (deep/biomes/nooks.js), one each. Every start is the Places spot of its biome in the sample world (deep/places.js `findBiomeSpot`);
 * tests/caves290_nooks.mjs checks that it still is. A change to a nook's placement or shape can move the spot: run the test and copy the spot it prints.
 */
import {tierSet} from "../../armor/catalog.js";

/** The sample world's seed (demos.js SAMPLE_SEED; not imported, demos.js imports this file). */
const SAMPLE_SEED = "penguin";
/** Where to start in each nook: [x, y, z, yaw]; y is the first free block above the floor. */
const STARTS = {
  fossil_gallery: [80.5, -292, 83.5, 0], rime_hollows: [451.5, -142, -209.5, 0], ossuary: [123.5, -651, 382.5, 1.571],
  buried_halls: [-133.5, -174, 124.5, 1.571], silk_warren: [126.5, -546, -166.5, 0.5728264101715316], magma_chamber: [-242.5, -753, 343.5, 1.571],
};
/** A little above level. */
const PITCH = 0.1;
/** What a visitor wears: a lamp cap with iron. */
const WEAR = ["lamp_cap", ...tierSet("iron").slice(1)];
/** The basics of a visit: a sword, a pick, light, food, bandages; a spade and stone for a stair or a wall. */
export const BASICS = [["iron_sword", 1], ["iron_pickaxe", 1], ["iron_spade", 1], ["torch", 32], ["trail_loaf", 8], ["bandage", 6], ["hand_lantern", 1], ["stone", 32]];
/** The magma chamber adds two pails of water for the shore and the Ash Mantle for the heat. */
const MAGMA_KIT = [...BASICS, ["water_pail", 2], ["ash_mantle", 1]];
/** The ice cave adds the Fur Parka (swap it for the iron chest piece to stop the cold) and a campfire. */
const RIME_KIT = [...BASICS, ["fur_parka", 1], ["campfire", 1]];

/** Pure function. A demo row at a nook's start. @example nookDemo("ossuary", "Ossuary", "mdi:skull", "...", []).spec.player.x // 89.5 */
export const demoAt = (starts, id, name, icon, blurb, give) => {
  const [x, y, z, yaw] = starts[id];
  return {id, name, icon, blurb, spec: {name, seed: SAMPLE_SEED, mode: "survival", time: 0.3, give, wear: WEAR, player: {x, y, z, yaw, pitch: PITCH}}, subject: {open: true}};
};
const nookDemo = (...row) => demoAt(STARTS, ...row);

export const NOOK_STARTS = STARTS;
export const NOOK_DEMOS = [
  nookDemo("fossil_gallery", "Fossil Gallery", "mdi:bone", "A dinosaur dig site: a whole skeleton lying in an excavation pit, with a plank walkway, a bridge over the bones, lanterns, crates and dig tools. Brush the buried fossils with the Dig Brush, find the amber with a beetle in it, and watch the chest in the pit.", [...BASICS, ["dig_brush", 1]]),
  nookDemo("rime_hollows", "Rime Hollows Ice Cave", "mdi:snowflake", "An ice cave under a high dome: a glowing blue glacier lake, a frozen waterfall, and a woolly mammoth frozen standing in a wall of ice. The floors are slippery and the cold drains your health. Put on the Fur Parka, or light a fire.", RIME_KIT),
  nookDemo("ossuary", "Ossuary", "mdi:skull", "A catacomb: a maze of bone-walled corridors round a vast round hall built of skulls, with a bone throne on a dais. Skeletons rise from the floor, a necromancer holds the throne, and a hoard chest in a dead end wakes the dead when you take from it. Look for the teal fire.", BASICS),
  nookDemo("buried_halls", "Buried Halls", "mdi:castle", "A lost city under the rock. You stand on its avenue: the great gate is behind you, the Great Hall of pillars ahead, then a throne hall with a king that fire protects, a forge with a lava trough, and a vault that wants his key. Break the four fires round the throne first.", BASICS),
  nookDemo("silk_warren", "Silk Warren, Spider Web Cave", "mdi:spider-web", "A giant spider web cave: a huge cavern roofed with silk, cables between the rock pillars, cocoons hanging from the roof, egg sacs along the walls, and a great web dome in the middle where the Silk Matron guards her hoard. Webs slow you and a sword cuts them. Touch a web and the spiders feel it.", BASICS),
  nookDemo("magma_chamber", "Magma Chamber", "mdi:volcano-outline", "A volcano heart: a dome the size of a village, a lava lake with obsidian bridges, a crater cone in the middle, lava falls on the walls and a working forge on the ring road. Wear the Ash Mantle and keep the water close.", MAGMA_KIT),
];
