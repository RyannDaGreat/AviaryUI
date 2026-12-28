/**
 * The Kyoto demo row, for demos.js to list in "Big structures". It starts in the Kyoto district of the sample world at the first Kyoto
 * plan of seed "penguin" (found by node scan: tests/kyoto.mjs checks that a plan stands there), on the street at the south end, looking
 * north up the lane to the hill of a thousand gates.
 */
import {ERA_KYOTO} from "../world/era.js";

/** The sample world's seed (demos.js SAMPLE_SEED). */
const SEED = "penguin";
/** Where the sample world's Kyoto plan stands: world x, z of its local origin, and the ground height there (kyoto/plan.js plan.spec: tests/kyoto.mjs keeps these true). */
const SITE = {x: 3845, z: 5071, L: 53};
/** The arrival, in local metres from the plan origin: on the south street, eye on the ground and a little up (kyoto/plan.js makePlan `view`). */
const ARRIVAL = {du: 0.5, dv: 30.5, yaw: 0, pitch: 0.12};
/** What a visitor carries: a torch and food for the long climb. */
const KIT = [["torch", 8], ["trail_loaf", 6]];
/** Late afternoon: the paper lanterns come on while the light is still golden. */
const DUSK = 0.62;
/** How far the subject, the first canal bridge, may be from the start (the checker's `within`). */
const SUBJECT_WITHIN = 30;

/** Kyoto demos, for demos.js to list after its own. */
export const KYOTO_DEMOS = [{
  id: "kyoto", name: "Kyoto: The Thousand Gates", icon: "mdi:temple-buddhist",
  blurb: "An old Kyoto-style district: lantern-lit lanes of wooden townhouses and tea houses, a market street, a canal with arched bridges, a shrine with a water basin, a garden pond with stepping stones, a bamboo grove and a stone-walled castle, with a few geisha in the tea-house streets. Behind the town a hill of a thousand vermilion gates climbs in twenty switchback rows, with a thousand people walking and standing among them (many as couples), up to a temple, a wooden stage terrace and a five-storey pagoda.",
  spec: {name: "Kyoto: The Thousand Gates", seed: SEED, era: ERA_KYOTO, mode: "survival", time: DUSK, give: KIT, player: {x: SITE.x + ARRIVAL.du, y: SITE.L + 1, z: SITE.z + ARRIVAL.dv, yaw: ARRIVAL.yaw, pitch: ARRIVAL.pitch}},
  subject: {at: [SITE.x, SITE.L + 2, SITE.z + 14], within: SUBJECT_WITHIN}, // the first arched bridge over the canal, 16 blocks up the street
}];
