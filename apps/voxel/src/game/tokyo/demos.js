/**
 * The Tokyo demo row, for demos.js to list in "Big structures". It starts in the Tokyo district of the sample world beside its first Kyoto (found by node scan: tests/tokyo.mjs
 * checks that a plan stands there), on the avenue south of the scramble crossing, looking north at the crowd and the lattice tower beyond it.
 */
import {ERA_TOKYO} from "../world/era.js";
import {viewOf} from "./layout.js";

/** The sample world's seed (demos.js SAMPLE_SEED). */
const SEED = "penguin";
/** Where the sample world's Tokyo plan stands: world x, z of its local origin (the middle of the crossing), and the ground height there (tokyo/plan.js plan.spec: tests/tokyo.mjs keeps these true). */
const SITE = {x: 3427, z: 5312, rot: 3, L: 53};
/** The arrival: on the avenue south of the crossing, turned with the district (layout.js viewOf, the plan's own `view`). */
const ARRIVAL = viewOf(SITE.x, SITE.z, SITE.rot, SITE.L);
/** What a visitor carries: a torch and food. */
const KIT = [["torch", 8], ["trail_loaf", 6]];
/** After dark, so the signs and screens glow. */
const NIGHT = 0.66;
/** How far the subject, the middle of the crossing, may be from the start (the checker's `within`). */
const SUBJECT_WITHIN = 36;

/** Tokyo demos, for demos.js to list after its own. */
export const TOKYO_DEMOS = [{
  id: "tokyo", name: "Tokyo", icon: "mdi:city-variant",
  blurb: "A dense neon district beside Kyoto: the big scramble crossing with a crowd of ordinary people, towers with neon signs and big screens, a konbini, vending machines, a rail line on a viaduct with a station and trains, a lantern alley of tiny bars, a small shrine hidden between two towers and a red-and-white lattice tower. Climb the ladders inside the towers to the roofs.",
  spec: {name: "Tokyo", seed: SEED, era: ERA_TOKYO, mode: "survival", time: NIGHT, give: KIT, player: ARRIVAL},
  subject: {at: [SITE.x, SITE.L + 2, SITE.z], within: SUBJECT_WITHIN}, // the middle of the crossing, 31 blocks up the avenue
}];
