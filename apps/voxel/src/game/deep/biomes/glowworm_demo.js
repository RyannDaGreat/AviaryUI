/**
 * The Glowworm Cave demo (deep/biomes/glowworm_cave.js): starts on the bank at the mouth of the river cave in the sample world, facing down the river, with a rowboat in the pack.
 * The start comes from deep/places.js `findBiomeSpot`; tests/deep_glowworm.mjs checks that it is still the Places spot (run agents/.scratchpad/glowworm294/probe_gw.mjs to find a new one).
 */
import {tierSet} from "../../armor/catalog.js";

/** The sample world's seed (demos.js SAMPLE_SEED; not imported, demos.js imports this file). */
const SAMPLE_SEED = "penguin";
/** Where to start: [x, y, z, yaw]; y is the first free block above the bank. */
const START = [-339.5, -165, -488.5, -1.6563016204731014];
/** Kit: a rowboat for the river, a sword and a hunting bow for the queen, food and bandages. No lamp: the dark is the point, a torch is there for the ones who want it. */
const KIT = [["rowboat", 1], ["iron_sword", 1], ["hunting_bow", 1], ["rnd_arrow", 24], ["torch", 8], ["trail_loaf", 8], ["bandage", 4]];

const [x, y, z, yaw] = START;

export const GLOWWORM_DEMO = {
  id: "glowworm_cave", name: "Glowworm Cave", icon: "mdi:creation",
  blurb: "A river cave in the dark. Put the boat in and row in under thousands of glowing threads, over water as still as glass. Past the flowstone cathedral the threads hang down to the water and tangle you and the boat, and at the end the Glowworm Queen hangs over a hoard on her own line. Keep quiet.",
  spec: {name: "Glowworm Cave", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: KIT, wear: ["lamp_cap", ...tierSet("iron").slice(1)], player: {x, y, z, yaw, pitch: 0.1}},
  subject: {open: true},
};
