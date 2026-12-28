/**
 * The Lucky Mile demo, for demos.js to list: a forced district in the demo world on the sample world's ground (a natural one stands only in some worlds, in dunes or mesa), starting on the Strip's south
 * sidewalk in front of Grand Tick, looking east along the Strip. The ground level and the start are the plan's (forcedLuckyMile takes the ground at the middle when there is no survey).
 */
import {WALK_OUTER, PLATEAU, BLEND} from "./layout.js";
import {ERA_LUCKY_MILE} from "../world/era.js";

/** The visitor carries Gnome Coins and a torch (the games come later). */
const KIT = [["gnome_coin", 40], ["trail_loaf", 4], ["torch", 8]];
/** The site in the demo world: the middle of the Strip (x, z) and the ground level there. Evening, when the neon shows. */
const SITE = {x: 3000, z: 3000, L: 36}, EVENING = 0.7;
/** Reach of the forced plan along x or z (blocks): the plateau, its blend and a margin. */
const REACH_MARGIN = 6, REACH = Math.max(PLATEAU[2], PLATEAU[3]) + BLEND + REACH_MARGIN;
/** The pitch of the look along the Strip, how far (blocks) the subject is along it, and how close the start must be to it. */
const START_PITCH = 0.04, SUBJECT_AHEAD = 20, SUBJECT_WITHIN = 60;

export const LUCKY_DEMOS = [{
  id: "lucky_mile", name: "Las Vegas", icon: "mdi:slot-machine",
  blurb: "Las Vegas: a desert strip of neon and palms: a wide boulevard with a median, crosswalks and footbridges, and the Grand Tick Hotel and Casino with its clock tower, lobby, casino floor, theatre, buffet, kitchens and a nine floor hotel with a lift. The hotel and the slogans are invented names, not approved by the owner.",
  spec: {name: "Las Vegas", seed: "penguin", era: ERA_LUCKY_MILE, mode: "survival", time: EVENING, give: KIT, extras: [{kind: "luckymile", x: SITE.x, z: SITE.z, reach: REACH}], player: {x: SITE.x - 30 + 0.5, y: SITE.L + 1, z: SITE.z + WALK_OUTER - 3 + 0.5, yaw: -Math.PI / 2, pitch: START_PITCH}},
  subject: {at: [SITE.x + SUBJECT_AHEAD + 0.5, SITE.L + 2, SITE.z + 14.5], within: SUBJECT_WITHIN},
}];
